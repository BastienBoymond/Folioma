import { Router } from "express";
import { getRates } from "../services/market-data.service.js";

export const exchangeRatesRoutes = Router();
exchangeRatesRoutes.get("/", async (_req, res, next) => {
  try { res.json(await getRates()); } catch (error) { next(error); }
});
