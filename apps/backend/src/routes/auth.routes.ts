import { Router } from "express";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { registerSchema, loginSchema, googleAuthSchema, refreshSchema } from "../schemas/auth.schema.js";
import * as authService from "../services/auth.service.js";

export const authRoutes = Router();

authRoutes.post("/register", validate(registerSchema), async (req, res, next) => {
  try {
    const result = await authService.register(req.body.email, req.body.password, req.body.deviceLabel, req.body.analytics, req.get("user-agent"));
    res.status(201).json(result);
  } catch (err: any) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

authRoutes.post("/login", validate(loginSchema), async (req, res, next) => {
  try {
    const result = await authService.login(req.body.email, req.body.password, req.body.deviceLabel, req.body.analytics, req.get("user-agent"));
    res.json(result);
  } catch (err: any) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

authRoutes.post("/google", validate(googleAuthSchema), async (req, res, next) => {
  try {
    const result = await authService.googleAuth(req.body.idToken, req.body.deviceLabel, req.body.analytics, req.get("user-agent"));
    res.json(result);
  } catch (err: any) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

authRoutes.post("/refresh", validate(refreshSchema), async (req, res, next) => {
  try {
    const result = await authService.refreshAccessToken(req.body.refreshToken);
    res.json(result);
  } catch (err: any) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

authRoutes.post("/logout", requireAuth, async (req, res, next) => {
  try {
    await authService.logout(req.user!.userId, req.body?.refreshToken);
    res.json({ ok: true });
  } catch (err: any) {
    next(err);
  }
});

authRoutes.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await authService.getMe(req.user!.userId);
    res.json(user);
  } catch (err: any) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});
