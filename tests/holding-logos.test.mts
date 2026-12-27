import test from "node:test";
import assert from "node:assert/strict";
import { holdingLogoUrl, holdingMonogram } from "@folioma/core";

const cdn = "https://assets.parqet.com/logos";

test("stock and ETF logos are keyed by ISIN, taken from the code or the quote", () => {
  assert.equal(holdingLogoUrl({ code: "FR0000120271", assetType: "stock" }), `${cdn}/isin/FR0000120271?format=png`);
  assert.equal(holdingLogoUrl({ code: "1rPTTE", assetType: "stock", isin: "FR0000120271" }), `${cdn}/isin/FR0000120271?format=png`);
  assert.equal(holdingLogoUrl({ code: "ie00b4nd3602" }), `${cdn}/isin/IE00B4ND3602?format=png`);
});

test("stocks without a known ISIN have no logo", () => {
  assert.equal(holdingLogoUrl({ code: "1rPTTE", assetType: "stock" }), null);
  assert.equal(holdingLogoUrl({ code: "1rPTTE", assetType: "stock", isin: "" }), null);
  assert.equal(holdingLogoUrl({ code: "UNAVAILABLE" }), null);
});

test("crypto logos are keyed by the upper-cased ticker, never by ISIN", () => {
  assert.equal(holdingLogoUrl({ code: "btc", assetType: "crypto" }), `${cdn}/crypto/BTC?format=png`);
  assert.equal(holdingLogoUrl({ code: " sol ", assetType: "crypto", isin: "" }), `${cdn}/crypto/SOL?format=png`);
});

test("monogram keeps the first two characters of the name", () => {
  assert.equal(holdingMonogram("Air Liquide"), "AI");
  assert.equal(holdingMonogram("BTC"), "BT");
  assert.equal(holdingMonogram("x"), "X");
});
