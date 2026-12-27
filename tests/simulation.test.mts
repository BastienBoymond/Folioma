import test from "node:test";
import assert from "node:assert/strict";
import {
  computeCompoundInterest, createSimulationDraft, validateSimulationDraft, buildSimulationCapital,
  simulationMonth, simulationHorizon, simulationDateLabel, simulationContributionMonths,
  simulationTargetLabel, parseSimulationNumber, enrichStock,
} from "@folioma/core";
import type { CompoundInterestParams, CurrencyState, ContributionRecord, UserStock, StockQuote } from "@folioma/shared-types";

const now = new Date(2026, 8, 30, 12);
const base: CompoundInterestParams = {
  currentCapitalStocks: 10000, currentCapitalCrypto: 2000,
  monthlyContributionStocks: 100, monthlyContributionCrypto: 50,
  annualRateStocks: 0, annualRateCrypto: 0, targetDate: "2027-09-01",
};
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);

test("new simulations expose explicit defaults without deriving historical returns", () => {
  const draft = createSimulationDraft(null, now);
  assert.equal(draft.targetDate, "2036-09");
  assert.equal(draft.monthlyContributionStocks, "0");
  assert.equal(draft.annualRateOverrideStocks, "7");
  assert.equal(draft.annualRateOverrideCrypto, "12");
  const { goal, errors } = validateSimulationDraft(draft, now);
  assert.deepEqual(errors, {});
  assert.equal(goal?.annualRateOverrideCrypto, 12);
});

test("saved zero, negative rates and optional targets round-trip through the existing API shape", () => {
  const saved = { monthlyContributionStocks: 100, monthlyContributionCrypto: 50, annualRateOverrideStocks: 0, annualRateOverrideCrypto: -5, targetAmountStocks: 50000, targetAmountCrypto: 0, targetDate: "2036-09-01" };
  const draft = createSimulationDraft(saved, now);
  assert.equal(draft.annualRateOverrideStocks, "0");
  assert.deepEqual(JSON.parse(JSON.stringify(validateSimulationDraft(draft, now).goal)), saved);
  assert.equal(createSimulationDraft({ monthlyContributionStocks: 1, monthlyContributionCrypto: 2 }, now).annualRateOverrideStocks, "7");
  const cleared = validateSimulationDraft({ ...draft, targetAmountStocks: "", targetAmountCrypto: "" }, now).goal!;
  assert.equal(JSON.parse(JSON.stringify(cleared)).targetAmountStocks, undefined);
});

test("zero rates reconcile capital, future contributions, chart and total exactly", () => {
  const result = computeCompoundInterest(base, now);
  assert.equal(result.months, 12);
  assert.equal(result.initialCapital, 12000);
  assert.equal(result.futureContributions, 1800);
  assert.equal(result.finalAmount, 13800);
  assert.equal(result.totalGains, 0);
  assert.equal(result.totalContributed, 13800);
  assert.equal(result.monthlyProjections.length, 13);
  assert.deepEqual(result.yearlyProjections.map(point => point.elapsedMonths), [0, 12]);
  for (const point of result.monthlyProjections) close(point.totalValue, point.totalContributed + point.totalGains);
});

test("monthly compounding retains end-of-month payments and handles negative returns", () => {
  const result = computeCompoundInterest({ ...base, annualRateStocks: 12, annualRateCrypto: -12 }, now);
  close(result.monthlyProjections[1]!.stocksValue, 10200);
  close(result.monthlyProjections[1]!.cryptoValue, 2030);
  close(result.finalStocks, 10000 * 1.01 ** 12 + 100 * (1.01 ** 12 - 1) / .01);
  close(result.finalCrypto, 2000 * .99 ** 12 + 50 * (.99 ** 12 - 1) / -.01);
  const loss = computeCompoundInterest({ ...base, annualRateStocks: -10, annualRateCrypto: -10, monthlyContributionStocks: 0, monthlyContributionCrypto: 0 }, now);
  assert.ok(loss.totalGains < 0);
  close(loss.finalAmount, loss.totalContributed + loss.totalGains);
});

test("calendar months, month-end, leap years and final points agree across time zones", () => {
  const previous = process.env.TZ;
  try {
    for (const zone of ["UTC", "America/Los_Angeles", "Europe/Paris", "Pacific/Auckland"]) {
      process.env.TZ = zone;
      for (const date of [new Date(2026, 8, 30, 23, 59), new Date(2028, 0, 31, 23, 59), new Date(2028, 1, 29, 12)]) {
        const result = computeCompoundInterest({ ...base, targetDate: `${date.getFullYear() + 1}-${String(date.getMonth() + 1).padStart(2, "0")}-01` }, date);
        assert.equal(result.months, 12);
        assert.equal(result.monthlyProjections[0]!.date, simulationMonth(date));
        assert.equal(result.monthlyProjections.at(-1)!.date, simulationHorizon(1, date));
      }
      const result = computeCompoundInterest({ ...base, targetDate: "2029-11-01" }, new Date(2026, 8, 30, 12));
      assert.equal(result.months, 38);
      assert.equal(result.yearlyProjections.at(-1)!.date, "2029-11");
      assert.deepEqual(result.yearlyProjections.map(point => point.elapsedMonths), [0, 12, 24, 36, 38]);
      assert.equal(simulationDateLabel("2029-11"), "novembre 2029");
    }
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
});

test("invalid inputs stop calculation instead of becoming zero or NaN", () => {
  const draft = createSimulationDraft(null, now);
  for (const value of ["", "foo", "NaN", "Infinity", "1e8", "3,2,1", "0x10"]) {
    assert.ok(validateSimulationDraft({ ...draft, annualRateOverrideStocks: value }, now).errors.annualRateOverrideStocks);
  }
  assert.equal(parseSimulationNumber("2,5"), 2.5);
  assert.equal(validateSimulationDraft({ ...draft, annualRateOverrideStocks: "-5" }, now).goal?.annualRateOverrideStocks, -5);
  assert.ok(validateSimulationDraft({ ...draft, annualRateOverrideStocks: "-101" }, now).errors.annualRateOverrideStocks);
  assert.ok(validateSimulationDraft({ ...draft, monthlyContributionStocks: "-1" }, now).errors.monthlyContributionStocks);
  assert.ok(validateSimulationDraft({ ...draft, targetAmountStocks: "bad" }, now).errors.targetAmountStocks);
  for (const targetDate of ["", "2026-09", "2020-01", "2027-13", "2057-01"]) assert.ok(validateSimulationDraft({ ...draft, targetDate }, now).errors.targetDate);
  assert.throws(() => computeCompoundInterest({ ...base, targetDate: "2026-09-01" }, now), RangeError);
  assert.throws(() => computeCompoundInterest({ ...base, annualRateStocks: 1e100, targetDate: "2056-09-01" }, now), RangeError);
});

const holding: UserStock = { id: "usd", code: "TEST", shares: 2, costBasis: 40, costBasisCurrency: "USD" };
const quote: StockQuote = { name: "Test", symbol: "TEST", currency: "USD", today: { current: 55, open: 55, low: 55, high: 55, volume: 10 }, previousClose: 55, change: { value: 0, percent: 0 }, ticks: [], status: "fresh" };
const rates = { EUR: 1, USD: 1.1, GBP: .8 };
const stock = enrichStock(holding, quote, undefined, rates);
const currency = (displayCurrency: string): CurrencyState => ({ rates, status: "fresh", displayCurrency, convert: () => { throw new Error("Simulation must not use display-currency conversion"); }, fmt: () => "", fmtChange: () => "" });

test("capital always uses EUR independently of the dashboard currency and splits by holding type", () => {
  for (const display of ["EUR", "USD", "GBP"]) {
    const value = buildSimulationCapital([holding], [stock], currency(display));
    close(value.stocks, 100);
    assert.equal(value.crypto, 0);
    assert.equal(value.available, true);
  }
  const crypto = { ...holding, id: "crypto", assetType: "crypto" as const };
  const value = buildSimulationCapital([holding, crypto], [stock, { ...stock, ...crypto }], currency("USD"));
  close(value.stocks, 100); close(value.crypto, 100);
});

test("empty balances are valid; missing, nonfinite or out-of-date quantities never become zero forecasts", () => {
  assert.equal(buildSimulationCapital([], [], currency("EUR")).available, true);
  assert.equal(buildSimulationCapital([], [], currency("EUR"), true).available, false);
  assert.equal(buildSimulationCapital([holding], [], currency("EUR")).available, false);
  assert.equal(buildSimulationCapital([holding], [{ ...stock, shares: 3 }], currency("EUR")).available, false);
  assert.equal(buildSimulationCapital([holding], [{ ...stock, totalValue: NaN }], currency("EUR")).available, false);
  assert.equal(buildSimulationCapital([holding], [stock], { ...currency("EUR"), rates: { EUR: 1 } }).available, false);
  const stale = buildSimulationCapital([holding], [{ ...stock, quoteStatus: "stale" }], currency("EUR"));
  assert.equal(stale.available, true); assert.ok(stale.notice);
  const empty = computeCompoundInterest({ ...base, currentCapitalStocks: 0, currentCapitalCrypto: 0 }, now);
  assert.equal(empty.finalAmount, 1800);
});

test("targets explain shortfalls, surpluses and equality without changing projections", () => {
  assert.equal(simulationTargetLabel(100, undefined), null);
  assert.match(simulationTargetLabel(90, 100)!, /sous l’objectif/);
  assert.match(simulationTargetLabel(110, 100)!, /au-dessus de l’objectif/);
  assert.match(simulationTargetLabel(100, 100)!, /atteint/);
});

test("contribution calendar retains old entries, hides dismissed months and includes the current month", () => {
  const record = (yearMonth: string, dismissed = false): ContributionRecord => ({ yearMonth, dismissed, amountStocks: 10, amountCrypto: 0, isManualOverride: false, met: true });
  const normal = simulationContributionMonths([], now);
  assert.equal(normal.length, 12); assert.equal(normal[0], "2026-09");
  const months = simulationContributionMonths([record("2024-01"), record("2026-08", true)], now);
  assert.equal(months.at(-1), "2024-01"); assert.ok(!months.includes("2026-08"));
});
