import { analyticsContextSchema } from "../schemas/analytics.schema.js";
import { updateAnalyticsIdentity } from "../services/analytics.service.js";
import { Router, type Request, type Response, type NextFunction } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import * as stripeService from "../services/stripe.service.js";

export const stripeRouter = Router();

// Create checkout session
stripeRouter.post("/create-checkout", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const analytics = analyticsContextSchema.optional().parse(req.body?.analytics);
    await updateAnalyticsIdentity(Number(req.user!.userId), analytics, req.get("user-agent"));
    const result = await stripeService.createCheckoutSession(req.user!.userId, req.user!.email);
    res.json(result);
  } catch (err: any) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

// Get subscription status
stripeRouter.get("/subscription", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await stripeService.getSubscription(req.user!.userId);
    res.json(result);
  } catch (err: any) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

// Create customer portal session
stripeRouter.post("/create-portal", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await stripeService.createPortalSession(req.user!.userId, req.user!.email);
    res.json(result);
  } catch (err: any) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

// Webhook handler (called from app.ts with raw body)
export async function stripeWebhook(req: Request, res: Response): Promise<void> {
  try {
    const sig = req.headers["stripe-signature"] as string;
    await stripeService.handleWebhookEvent(req.body as Buffer, sig);
    res.json({ received: true });
  } catch (err: any) {
    console.error("[Stripe Webhook] Error:", err.message);
    res.status(400).json({ error: err.message });
  }
}
