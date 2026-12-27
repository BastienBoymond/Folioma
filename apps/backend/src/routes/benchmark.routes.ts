import { Router } from "express";
import { getBenchmarkHistory } from "../services/benchmark.service.js";
import type { BenchmarkId } from "@folioma/shared-types";

const VALID_IDS: BenchmarkId[] = ["MSCI", "CAC40", "SP500", "BTC"];

export const benchmarkRoutes = Router();

benchmarkRoutes.get("/:id", async (req, res) => {
  const id = req.params.id as BenchmarkId;
  if (!VALID_IDS.includes(id)) {
    res.status(400).json({ error: "Benchmark inconnu" });
    return;
  }
  try {
    const data = await getBenchmarkHistory(id);
    res.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[benchmark] ${id} failed:`, message);
    res.status(502).json({ error: "Indice indisponible", detail: message });
  }
});
