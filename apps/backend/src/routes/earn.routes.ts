import { Router } from "express";

export const earnRoutes = Router();

const FLEXIBLE_URL =
  "https://www.binance.com/bapi/earn/v1/friendly/lending/daily/product/list";
const STAKING_URL =
  "https://www.binance.com/bapi/earn/v1/friendly/pos/union";

const CACHE_TTL_MS = 60 * 60 * 1000; // 1h

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "application/json",
};

// ── Types ──────────────────────────────────────────────────────────

export interface StakingOption {
  duration: number;   // days (0 = flexible)
  apy: number;        // annual rate as decimal (e.g. 0.025)
  soldOut: boolean;
}

export interface AssetEarnRates {
  flexible: number | null;
  staking: StakingOption[];  // sorted by duration asc
}

// ── Cache ──────────────────────────────────────────────────────────

let cachedRates: Record<string, AssetEarnRates> | null = null;
let cacheTimestamp = 0;

// ── Fetchers ───────────────────────────────────────────────────────

async function fetchFlexible(): Promise<Record<string, number>> {
  const res = await fetch(FLEXIBLE_URL, { headers: HEADERS });
  if (!res.ok) return {};
  const json = await res.json() as { data?: Array<{ asset: string; latestAnnualInterestRate: string }> };
  const map: Record<string, number> = {};
  for (const p of json.data ?? []) {
    const apy = parseFloat(p.latestAnnualInterestRate);
    if (p.asset && !isNaN(apy)) {
      if (!map[p.asset] || apy > map[p.asset]) map[p.asset] = apy;
    }
  }
  return map;
}

type StakingApiEntry = {
  asset: string;
  annualInterestRate?: string;
  projects?: Array<{
    asset: string;
    duration: string;
    status: string;
    sellOut?: boolean;
    display?: boolean;
    config?: { annualInterestRate: string };
  }>;
};

async function fetchStakingPage(pageIndex: number): Promise<{ entries: StakingApiEntry[]; total: number }> {
  const url = `${STAKING_URL}?pageIndex=${pageIndex}&pageSize=50`;
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) return { entries: [], total: 0 };
  const json = await res.json() as { data?: StakingApiEntry[]; total?: number };
  return { entries: json.data ?? [], total: json.total ?? 0 };
}

async function fetchStaking(): Promise<Record<string, StakingOption[]>> {
  // Fetch all pages
  const first = await fetchStakingPage(1);
  const allEntries: StakingApiEntry[] = [...first.entries];
  const total = first.total;
  const pages = Math.ceil(total / 50);
  if (pages > 1) {
    const rest = await Promise.all(
      Array.from({ length: pages - 1 }, (_, i) => fetchStakingPage(i + 2))
    );
    for (const page of rest) allEntries.push(...page.entries);
  }

  const json = { data: allEntries };

  const map: Record<string, StakingOption[]> = {};
  for (const entry of json.data ?? []) {
    // Top-level annualInterestRate = flexible staking rate (duration 0)
    const flexApy = parseFloat(entry.annualInterestRate ?? "");
    if (entry.asset && !isNaN(flexApy) && flexApy > 0) {
      if (!map[entry.asset]) map[entry.asset] = [];
      map[entry.asset].push({ duration: 0, apy: flexApy, soldOut: false });
    }

    for (const project of entry.projects ?? []) {
      if (project.display === false) continue;
      const asset = project.asset || entry.asset;
      const duration = parseInt(project.duration, 10);
      const apy = parseFloat(project.config?.annualInterestRate ?? "");
      if (!asset || isNaN(duration) || isNaN(apy)) continue;

      if (!map[asset]) map[asset] = [];
      // Deduplicate by duration — keep highest APY
      const existing = map[asset].find((o) => o.duration === duration);
      if (!existing) {
        map[asset].push({ duration, apy, soldOut: project.sellOut ?? project.status === "SOLD_OUT" });
      } else if (apy > existing.apy) {
        existing.apy = apy;
        existing.soldOut = project.sellOut ?? project.status === "SOLD_OUT";
      }
    }
  }
  // Sort each asset's options by duration
  for (const asset of Object.keys(map)) {
    map[asset].sort((a, b) => a.duration - b.duration);
  }
  return map;
}

async function getEarnRates(): Promise<Record<string, AssetEarnRates>> {
  const now = Date.now();
  if (cachedRates && now - cacheTimestamp < CACHE_TTL_MS) return cachedRates;

  try {
    const [flexible, staking] = await Promise.all([fetchFlexible(), fetchStaking()]);
    const allAssets = new Set([...Object.keys(flexible), ...Object.keys(staking)]);
    const result: Record<string, AssetEarnRates> = {};
    for (const asset of allAssets) {
      result[asset] = {
        flexible: flexible[asset] ?? null,
        staking: staking[asset] ?? [],
      };
    }
    cachedRates = result;
    cacheTimestamp = now;
    return result;
  } catch {
    return cachedRates ?? {};
  }
}

// ── Route ──────────────────────────────────────────────────────────

// GET /earn/rates?symbols=BTC,ETH,SOL
earnRoutes.get("/rates", async (req, res, next) => {
  try {
    const symbolsParam = req.query.symbols as string | undefined;
    const allRates = await getEarnRates();

    if (symbolsParam) {
      const symbols = symbolsParam.split(",").map((s) => s.trim().toUpperCase());
      const filtered: Record<string, AssetEarnRates> = {};
      for (const sym of symbols) {
        filtered[sym] = allRates[sym] ?? { flexible: null, staking: [] };
      }
      res.json({ rates: filtered });
    } else {
      res.json({ rates: allRates });
    }
  } catch (err: any) {
    if (err.status) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    next(err);
  }
});
