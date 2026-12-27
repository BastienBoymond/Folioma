"use client";

import { useState } from "react";
import { holdingLogoUrl, holdingMonogram } from "@folioma/core";
import type { HoldingLogoSource } from "@folioma/core";

interface Props {
  stock: HoldingLogoSource;
  name: string;
}

export function HoldingLogo({ stock, name }: Props) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = holdingLogoUrl(stock);
  if (!url || failedUrl === url) return <span className="portfolio-monogram" aria-hidden="true">{holdingMonogram(name)}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="portfolio-monogram portfolio-logo" src={url} alt="" loading="lazy" decoding="async" onError={() => setFailedUrl(url)} />;
}
