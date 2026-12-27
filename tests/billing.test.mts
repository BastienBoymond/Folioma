import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Request, Response } from "express";
import jwt from "jsonwebtoken";

const execute = promisify(execFile);

Object.assign(process.env, { JWT_SECRET: "billing-off-test", BILLING_ENABLED: "false" });
delete process.env.STRIPE_SECRET_KEY;
delete process.env.STRIPE_WEBHOOK_SECRET;

test("without billing every account gets Premium and Stripe is never reached", async () => {
  const { hasPremiumAccess, effectiveTier } = await import("../apps/backend/src/services/premium-access.service.ts");
  const { requirePaid } = await import("../apps/backend/src/middleware/tier.middleware.ts");
  const { getSubscription, createCheckoutSession, createPortalSession } = await import("../apps/backend/src/services/stripe.service.ts");

  assert.equal(hasPremiumAccess("free"), true);
  assert.equal(effectiveTier("free"), "paid");

  let passed = false;
  const user = jwt.verify(jwt.sign({ userId: "1", email: "free@example.test", tier: "free" }, process.env.JWT_SECRET!), process.env.JWT_SECRET!);
  requirePaid({ user } as Request, {} as Response, () => { passed = true; });
  assert.equal(passed, true);

  assert.deepEqual(await getSubscription("1"), { tier: "paid", stripeSubscriptionStatus: null, billingEnabled: false });
  for (const call of [() => createCheckoutSession("1", "free@example.test"), () => createPortalSession("1", "free@example.test")])
    await assert.rejects(call, (error: { status?: number }) => error.status === 404);
});

test("enabling billing requires the Stripe secrets", async () => {
  const run = (environment: Record<string, string>) =>
    execute(process.execPath, ["--import", "tsx", "--input-type=module", "-e", "await import('./apps/backend/src/config.ts')"], {
      env: { PATH: process.env.PATH, DOTENV_CONFIG_PATH: "/dev/null", JWT_SECRET: "fixture", ...environment },
    });
  await assert.rejects(run({ BILLING_ENABLED: "true" }), /STRIPE_SECRET_KEY est requis/);
  await run({ BILLING_ENABLED: "true", STRIPE_SECRET_KEY: "sk_test_fixture", STRIPE_WEBHOOK_SECRET: "whsec_fixture" });
  await run({});
});
