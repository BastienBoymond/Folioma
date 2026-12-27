import type { UserStock } from "@folioma/shared-types";
import { holdingIsin } from "./company-identities.js";

// Unofficial public CDN keyed by ISIN or crypto ticker; unknown assets return 404 and the UI falls back to the monogram.
const LOGO_CDN = "https://assets.parqet.com/logos";

export type HoldingLogoSource = Pick<UserStock, "code" | "assetType"> & { isin?: string };

export function holdingLogoUrl(stock: HoldingLogoSource): string | null {
  if (stock.assetType === "crypto") return `${LOGO_CDN}/crypto/${encodeURIComponent(stock.code.trim().toUpperCase())}?format=png`;
  const isin = holdingIsin(stock);
  return isin ? `${LOGO_CDN}/isin/${isin}?format=png` : null;
}

export function holdingMonogram(name: string): string {
  return name.slice(0, 2).toUpperCase();
}
