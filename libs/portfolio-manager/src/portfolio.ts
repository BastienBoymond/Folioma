import type { UserStock, PortfolioMeta, PortfolioEntry, ManualAsset, ManualAssetInput, WealthData } from "@folioma/shared-types";
import type { StorageAdapter } from "./storage-adapter.js";

const META_KEY = "portfolioMeta";

/** UUID generator that works in both browser and Hermes (React Native). */
function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createPortfolioManager(storage: StorageAdapter) {
  // Guest assets stay separate from authenticated account data.
  const assetsKey = "manualAssets";
  let assetWrites = Promise.resolve();
  async function getManualAssets(): Promise<ManualAsset[]> {
    return (await storage.get<ManualAsset[]>(assetsKey)) ?? [];
  }
  function writeAssets<T>(operation: (assets: ManualAsset[]) => Promise<T>): Promise<T> {
    const result = assetWrites.then(async () => operation(await getManualAssets()));
    assetWrites = result.then(() => {}, () => {});
    return result;
  }
  async function getWealth(): Promise<WealthData> {
    const meta = await getPortfolioMeta();
    return { portfolios: await Promise.all(meta.portfolios.map(async portfolio => ({ ...portfolio, stocks: await getPortfolio(portfolio.id) }))), manualAssets: await getManualAssets() };
  }
  async function getSyncCollection<T>(getHistory: (id: string) => Promise<T>) {
    const meta = await getPortfolioMeta();
    const data = await getWealth();
    const histories = await Promise.all(data.portfolios.map(async portfolio => [portfolio.name, await getHistory(portfolio.id)] as const));
    return {
      portfolios: data.portfolios.map(portfolio => ({ name: portfolio.name, isActive: portfolio.id === meta.activeId, stocks: portfolio.stocks })),
      manualAssets: data.manualAssets,
      history: Object.fromEntries(histories),
    };
  }
  function addManualAsset(input: ManualAssetInput): Promise<ManualAsset> {
    return writeAssets(async assets => {
      const asset = { ...input, name: input.name.trim(), id: generateId(), updatedAt: new Date().toISOString() };
      await storage.set(assetsKey, [...assets, asset]);
      return asset;
    });
  }
  function updateManualAsset(id: string, input: ManualAssetInput): Promise<ManualAsset> {
    return writeAssets(async assets => {
      if (!assets.some(asset => asset.id === id)) throw new Error("Actif introuvable.");
      const asset = { ...input, name: input.name.trim(), id, updatedAt: new Date().toISOString() };
      await storage.set(assetsKey, assets.map(existing => existing.id === id ? asset : existing));
      return asset;
    });
  }
  function removeManualAsset(id: string): Promise<void> {
    return writeAssets(async assets => storage.set(assetsKey, assets.filter(asset => asset.id !== id)));
  }
  // ── Internal helpers ────────────────────────────────────────────────

  async function getPortfolioMeta(): Promise<PortfolioMeta> {
    return (await storage.get<PortfolioMeta>(META_KEY))!;
  }

  async function savePortfolioMeta(meta: PortfolioMeta): Promise<void> {
    await storage.set(META_KEY, meta);
  }

  async function getActiveId(): Promise<string> {
    const meta = await getPortfolioMeta();
    return meta.activeId;
  }

  async function getPortfolio(portfolioId?: string): Promise<UserStock[]> {
    const id = portfolioId ?? (await getActiveId());
    const key = `portfolio:${id}`;
    return (await storage.get<UserStock[]>(key)) ?? [];
  }

  async function savePortfolio(stocks: UserStock[], portfolioId?: string): Promise<void> {
    const id = portfolioId ?? (await getActiveId());
    await storage.set(`portfolio:${id}`, stocks);
  }

  // ── Migration from single-portfolio format ──────────────────────────

  async function migrateIfNeeded(): Promise<void> {
    const existing = await storage.get<PortfolioMeta>(META_KEY);
    if (existing) return;

    const oldStocks = (await storage.get<UserStock[]>("portfolio")) ?? [];
    const oldHistory = await storage.get("history");

    const id = generateId();
    const meta: PortfolioMeta = {
      portfolios: [{ id, name: "Mon portefeuille" }],
      activeId: id,
    };

    await storage.set(META_KEY, meta);

    if (oldStocks.length > 0) {
      await storage.set(`portfolio:${id}`, oldStocks);
    }
    if (oldHistory) {
      await storage.set(`history:${id}`, oldHistory);
    }

    await storage.remove(["portfolio", "history"]);
  }

  // ── Portfolio CRUD ──────────────────────────────────────────────────

  async function createPortfolio(name: string): Promise<PortfolioEntry> {
    const meta = await getPortfolioMeta();
    const entry: PortfolioEntry = { id: generateId(), name };
    meta.portfolios.push(entry);
    meta.activeId = entry.id;
    await savePortfolioMeta(meta);
    return entry;
  }

  async function renamePortfolio(id: string, name: string): Promise<void> {
    const meta = await getPortfolioMeta();
    const entry = meta.portfolios.find((p) => p.id === id);
    if (entry) {
      entry.name = name;
      await savePortfolioMeta(meta);
    }
  }

  async function deletePortfolio(id: string): Promise<void> {
    const meta = await getPortfolioMeta();
    meta.portfolios = meta.portfolios.filter((p) => p.id !== id);

    if (meta.activeId === id && meta.portfolios.length > 0) {
      meta.activeId = meta.portfolios[0].id;
    }

    await savePortfolioMeta(meta);
    await storage.remove([`portfolio:${id}`, `history:${id}`]);
  }

  async function setActivePortfolio(id: string): Promise<void> {
    const meta = await getPortfolioMeta();
    meta.activeId = id;
    await savePortfolioMeta(meta);
  }

  // ── Stock CRUD (per-portfolio) ──────────────────────────────────────

  async function addStock(
    code: string,
    shares: number,
    costBasis: number,
    assetType?: "stock" | "crypto",
    costBasisCurrency = "EUR",
    portfolioId?: string
  ): Promise<UserStock> {
    const stock: UserStock = {
      id: generateId(),
      code,
      shares,
      costBasis,
      costBasisCurrency,
      assetType,
    };
    const targetId = portfolioId ?? (await getActiveId());
    const portfolio = await getPortfolio(targetId);
    portfolio.push(stock);
    await savePortfolio(portfolio, targetId);
    return stock;
  }

  async function updateStock(
    id: string,
    data: Partial<Pick<UserStock, "code" | "shares" | "costBasis" | "costBasisCurrency">>,
    portfolioId?: string
  ): Promise<void> {
    const targetId = portfolioId ?? (await getActiveId());
    const portfolio = await getPortfolio(targetId);
    const idx = portfolio.findIndex((s) => s.id === id);
    if (idx === -1) return;
    Object.assign(portfolio[idx], Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)));
    await savePortfolio(portfolio, targetId);
  }

  async function removeStock(id: string, portfolioId?: string): Promise<void> {
    const targetId = portfolioId ?? (await getActiveId());
    const portfolio = await getPortfolio(targetId);
    await savePortfolio(portfolio.filter((s) => s.id !== id), targetId);
  }

  return {
    getWealth,
    getSyncCollection,
    getManualAssets,
    addManualAsset,
    updateManualAsset,
    removeManualAsset,
    getPortfolioMeta,
    migrateIfNeeded,
    createPortfolio,
    renamePortfolio,
    deletePortfolio,
    setActivePortfolio,
    getPortfolio,
    addStock,
    updateStock,
    removeStock,
  };
}
