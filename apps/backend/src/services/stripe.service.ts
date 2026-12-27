import { recordPayment, recordSubscription } from "./analytics.service.js";
import Stripe from "stripe";
import { eq } from "drizzle-orm";
import { config } from "../config.js";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";

let client: Stripe | undefined;

function billing(): { stripe: Stripe; webhookSecret: string } {
  const { BILLING_ENABLED, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET } = config;
  if (!BILLING_ENABLED || !STRIPE_SECRET_KEY || !STRIPE_WEBHOOK_SECRET)
    throw Object.assign(new Error("Le paiement est désactivé sur cette instance."), { status: 404 });
  client ??= new Stripe(STRIPE_SECRET_KEY);
  return { stripe: client, webhookSecret: STRIPE_WEBHOOK_SECRET };
}

export async function createCheckoutSession(userId: string, email: string) {
  const { stripe } = billing();
  const uid = parseInt(userId);
  const [user] = await db.select().from(users).where(eq(users.id, uid)).limit(1);
  if (!user) throw Object.assign(new Error("Utilisateur introuvable"), { status: 404 });

  let stripeCustomerId = user.stripeCustomerId;

  if (!stripeCustomerId) {
    const customer = await stripe.customers.create({
      email,
      metadata: { userId },
    });
    stripeCustomerId = customer.id;
    await db.update(users).set({ stripeCustomerId }).where(eq(users.id, uid));
  }

  if (!config.STRIPE_PRICE_ID) {
    throw Object.assign(new Error("STRIPE_PRICE_ID non configuré"), { status: 500 });
  }

  const session = await stripe.checkout.sessions.create({
    customer: stripeCustomerId,
    mode: "subscription",
    line_items: [{ price: config.STRIPE_PRICE_ID, quantity: 1 }],
    success_url: `${config.FRONTEND_URL}/account`,
    cancel_url: `${config.FRONTEND_URL}/pricing`,
    client_reference_id: userId,
  });

  return { sessionUrl: session.url };
}

export async function handleWebhookEvent(rawBody: Buffer, signature: string) {
  const { stripe, webhookSecret } = billing();
  const event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = session.client_reference_id;
      if (!userId) break;
      await db
        .update(users)
        .set({
          tier: "paid",
          stripeSubscriptionId: session.subscription as string,
          stripeSubscriptionStatus: "active",
        })
        .where(eq(users.id, parseInt(userId)));
      if (typeof session.subscription === "string") await recordSubscription(Number(userId), session.subscription, new Date(session.created * 1000));
      break;
    }
    case "invoice.paid": {
      const invoice = event.data.object as Stripe.Invoice;
      const subscription = invoice.parent?.subscription_details?.subscription ?? ("subscription" in invoice ? invoice.subscription : undefined);
      const subscriptionId = typeof subscription === "string" ? subscription : subscription && typeof subscription === "object" && "id" in subscription && typeof subscription.id === "string" ? subscription.id : undefined;
      const customerId = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
      if (!invoice.id || !subscriptionId || !customerId || invoice.amount_paid <= 0 || !invoice.status_transitions.paid_at) break;
      const [owner] = await db.select({ id: users.id }).from(users).where(eq(users.stripeCustomerId, customerId)).limit(1);
      if (!owner) break;
      await recordPayment({ userId: owner.id, subscriptionId, invoiceId: invoice.id, amount: invoice.amount_paid, currency: invoice.currency, paidAt: new Date(invoice.status_transitions.paid_at * 1000) });
      break;
    }
    case "customer.subscription.updated": {
      const sub = event.data.object as Stripe.Subscription;
      const [user] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.stripeSubscriptionId, sub.id))
        .limit(1);
      if (!user) break;
      const tier = ["active", "trialing"].includes(sub.status) ? "paid" : "free";
      await db
        .update(users)
        .set({ stripeSubscriptionStatus: sub.status, tier })
        .where(eq(users.id, user.id));
      break;
    }
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      await db
        .update(users)
        .set({
          tier: "free",
          stripeSubscriptionId: null,
          stripeSubscriptionStatus: null,
        })
        .where(eq(users.stripeSubscriptionId, sub.id));
      break;
    }
  }
}

export async function getSubscription(userId: string) {
  if (!config.BILLING_ENABLED) return { tier: "paid" as const, stripeSubscriptionStatus: null, billingEnabled: false };
  return { ...(await syncSubscription(userId)), billingEnabled: true };
}

async function syncSubscription(userId: string) {
  const { stripe } = billing();
  const uid = parseInt(userId);
  const [user] = await db
    .select({
      email: users.email,
      tier: users.tier,
      stripeSubscriptionId: users.stripeSubscriptionId,
      stripeSubscriptionStatus: users.stripeSubscriptionStatus,
    })
    .from(users)
    .where(eq(users.id, uid))
    .limit(1);

  if (!user) throw Object.assign(new Error("Utilisateur introuvable"), { status: 404 });

  // Admin users always keep their tier — skip Stripe verification
  const adminEmails = config.ADMIN_EMAILS?.split(",").map((e) => e.trim().toLowerCase()) ?? [];
  if (adminEmails.includes(user.email.toLowerCase())) {
    return { tier: user.tier, stripeSubscriptionStatus: user.stripeSubscriptionStatus ?? null };
  }

  // Verify with Stripe if user has a subscription
  if (user.stripeSubscriptionId) {
    try {
      const sub = await stripe.subscriptions.retrieve(user.stripeSubscriptionId);
      const isActive = ["active", "trialing"].includes(sub.status);
      const newTier = isActive ? "paid" : "free";

      if (sub.status !== user.stripeSubscriptionStatus || newTier !== user.tier) {
        await db
          .update(users)
          .set({ stripeSubscriptionStatus: sub.status, tier: newTier })
          .where(eq(users.id, uid));
        return { tier: newTier, stripeSubscriptionStatus: sub.status };
      }
    } catch {
      // Subscription deleted or invalid — downgrade
      await db
        .update(users)
        .set({ tier: "free", stripeSubscriptionId: null, stripeSubscriptionStatus: null })
        .where(eq(users.id, uid));
      return { tier: "free", stripeSubscriptionStatus: null };
    }
  } else if (user.tier === "paid") {
    // Inconsistent state: "paid" but no subscription — downgrade
    await db
      .update(users)
      .set({ tier: "free", stripeSubscriptionStatus: null })
      .where(eq(users.id, uid));
    return { tier: "free", stripeSubscriptionStatus: null };
  }

  return {
    tier: user.tier,
    stripeSubscriptionStatus: user.stripeSubscriptionStatus ?? null,
  };
}

export async function createPortalSession(userId: string, email: string) {
  const { stripe } = billing();
  const uid = parseInt(userId);
  const [user] = await db
    .select({ stripeCustomerId: users.stripeCustomerId })
    .from(users)
    .where(eq(users.id, uid))
    .limit(1);

  if (!user) throw Object.assign(new Error("Utilisateur introuvable"), { status: 404 });

  let stripeCustomerId = user.stripeCustomerId;

  if (!stripeCustomerId) {
    const customer = await stripe.customers.create({
      email,
      metadata: { userId },
    });
    stripeCustomerId = customer.id;
    await db.update(users).set({ stripeCustomerId }).where(eq(users.id, uid));
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: stripeCustomerId,
    return_url: `${config.FRONTEND_URL}/account`,
  });

  return { portalUrl: session.url };
}
