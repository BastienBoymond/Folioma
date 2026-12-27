import type { StockQuote, DailyPerformance } from "@folioma/shared-types";

export interface PriceReference { price: number; at: string | null; sessionDate?: string }

// Provider and host clocks can differ slightly; keep their original timestamps.
const MAX_QUOTE_CLOCK_SKEW_MS = 5_000;

export function dayStart(value: string | undefined, now: number): string {
  if (value === undefined) return new Date(now).toISOString().slice(0, 10) + "T00:00:00.000Z";
  const stamp = Date.parse(value);
  // Local midnight can be 25 hours ago on a DST transition, but never in the future.
  if (!Number.isFinite(stamp) || stamp > now || now - stamp > 26 * 3_600_000 || stamp % 60_000 !== 0) {
    throw new Error("Début de journée invalide");
  }
  return new Date(stamp).toISOString();
}

export function unavailableDaily(dayStartAt: string): DailyPerformance {
  return { dayStartAt, referencePrice: null, referenceAt: null, value: null, percent: null, status: "unavailable" };
}

export function withDaily(quote: StockQuote, dayStartAt: string, reference?: PriceReference): StockQuote {
  const unknown = { ...quote, daily: unavailableDaily(dayStartAt) };
  if (quote.status !== "fresh" || !quote.quotedAt || !quote.fetchedAt) return unknown;
  const fetched = Date.parse(quote.fetchedAt);
  const observation = Date.parse(quote.quotedAt);
  if (!Number.isFinite(fetched) || fetched < Date.parse(dayStartAt) || !Number.isFinite(observation) || observation > fetched + MAX_QUOTE_CLOCK_SKEW_MS) return unknown;
  // A newly retrieved quote confirms the last observation is still before midnight.
  const base = parsePriceReference(observation <= Date.parse(dayStartAt) ? { price: quote.today.current, at: quote.quotedAt } : reference, dayStartAt);
  if (!base) return unknown;
  const value = quote.today.current - base.price;
  return { ...quote, daily: { dayStartAt, referencePrice: base.price, referenceAt: base.at, ...(base.sessionDate ? { referenceSessionDate: base.sessionDate } : {}), status: "available", value, percent: value / base.price * 100 } };
}

const paris = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function wallTime(at: number): number {
  const parts = Object.fromEntries(paris.formatToParts(at).map((p) => [p.type, p.value]));
  return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
}

/** Boursorama encodes YYMMDD followed by four digits of minutes since Paris midnight, not HHMM. */
export function boursoramaTime(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value)) return;
  const encoded = String(value);
  if (!/^\d{10}$/.test(encoded)) return;
  const year = 2000 + Number(encoded.slice(0, 2)), month = Number(encoded.slice(2, 4)), day = Number(encoded.slice(4, 6)), minute = Number(encoded.slice(6));
  if (minute >= 1440 || month < 1 || month > 12 || day < 1 || day > 31) return;
  const target = Date.UTC(year, month - 1, day, 0, minute);
  const date = new Date(target);
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return;
  let at = target;
  for (let i = 0; i < 3; i++) at += target - wallTime(at);
  // Reject nonexistent and ambiguous wall times instead of guessing an offset.
  if (wallTime(at) !== target || wallTime(at - 3_600_000) === target || wallTime(at + 3_600_000) === target) return;
  return at;
}

/** A date-only close is certainly complete once that entire Paris date has ended. */
function sessionEnd(date: string): number | undefined {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(date)) return;
  const at = Date.parse(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== date) return;
  const nextDate = new Date(at + 86_400_000).toISOString().slice(2, 10).replaceAll("-", "");
  return boursoramaTime(Number(`${nextDate}0000`));
}

export function parsePriceReference(value: unknown, dayStartAt: string): PriceReference | undefined {
  if (!value || typeof value !== "object" || !("price" in value) || typeof value.price !== "number" || !Number.isFinite(value.price) || value.price <= 0 || !("at" in value)) return;
  const sessionDate = "sessionDate" in value && typeof value.sessionDate === "string" ? value.sessionDate : undefined;
  const end = typeof value.at === "string" ? Date.parse(value.at) : value.at === null && sessionDate ? sessionEnd(sessionDate) : undefined;
  if (end === undefined || !Number.isFinite(end) || !Number.isFinite(Date.parse(dayStartAt)) || end > Date.parse(dayStartAt)) return;
  return typeof value.at === "string" ? { price: value.price, at: value.at } : { price: value.price, at: null, sessionDate };
}

export function boursoramaReference(raw: unknown, dayStartAt: string, symbol?: string): PriceReference | undefined {
  if (!raw || typeof raw !== "object" || !("d" in raw) || !raw.d || typeof raw.d !== "object" || !("QuoteTab" in raw.d) || !Array.isArray(raw.d.QuoteTab)) return;
  if (symbol && "SymbolId" in raw.d && raw.d.SymbolId !== symbol) return;
  if ("Xperiod" in raw.d && String(raw.d.Xperiod) !== "-1") return;
  const boundary = Date.parse(dayStartAt);
  let result: PriceReference | undefined;
  let latest = -Infinity;
  let reachesBoundary = false;
  for (const value of raw.d.QuoteTab as unknown[]) {
    if (!value || typeof value !== "object") continue;
    const row = value as Record<string, unknown>;
    const at = boursoramaTime(row.d);
    if (at === undefined) continue;
    const valid = typeof row.c === "number" && Number.isFinite(row.c) && row.c > 0;
    if (at >= boundary && valid) reachesBoundary = true;
    // Intraday candles are stamped at their start: exclude a candle containing midnight.
    if (at + 60_000 > boundary || at < latest) continue;
    latest = at;
    result = valid ? { price: row.c as number, at: new Date(at + 60_000).toISOString() } : undefined;
  }
  return reachesBoundary ? result : undefined;
}

/** The one-session feed pairs its complete intraday series with the preceding dated close. */
export function boursoramaSessionReference(raw: unknown, dayStartAt: string, quote: StockQuote): PriceReference | undefined {
  if (!raw || typeof raw !== "object" || !("d" in raw) || !raw.d || typeof raw.d !== "object") return;
  const data = raw.d as Record<string, unknown>;
  if (data.SymbolId !== quote.symbol || String(data.Xperiod) !== "-1" || !Array.isArray(data.QuoteTab) || !data.QuoteTab.length) return;
  if (!data.qv || typeof data.qv !== "object" || !data.qd || typeof data.qd !== "object") return;
  const previous = data.qv as Record<string, unknown>, current = data.qd as Record<string, unknown>;
  // Session dates use days since the Unix epoch; intraday dates use Paris minutes.
  const date = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= Date.UTC(2000, 0, 1) / 86_400_000 && value < Date.UTC(2100, 0, 1) / 86_400_000
    ? new Date(value * 86_400_000).toISOString().slice(0, 10) : undefined;
  const previousDate = date(previous.d), currentDate = date(current.d);
  if (!previousDate || !currentDate || previousDate >= currentDate || currentDate !== quote.sessionDate) return;
  const close = previous.c;
  if (typeof close !== "number" || !Number.isFinite(close) || close <= 0 || !Number.isFinite(quote.previousClose) || Math.abs(close - quote.previousClose) > close * 1e-10) return;
  const first = data.QuoteTab[0];
  if (!first || typeof first !== "object") return;
  const firstAt = boursoramaTime(first.d);
  const firstDate = firstAt === undefined ? undefined : new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(firstAt);
  // Midnight must precede this session's opening, not fall inside it or a truncated series.
  if (firstAt === undefined || firstDate !== currentDate || firstAt < Date.parse(dayStartAt) || !quote.quotedAt || firstAt > Date.parse(quote.quotedAt)) return;
  if (typeof first.o !== "number" || !Number.isFinite(first.o) || first.o <= 0 || first.o !== current.o || typeof first.c !== "number" || !Number.isFinite(first.c) || first.c <= 0) return;
  return parsePriceReference({ price: close, at: null, sessionDate: previousDate }, dayStartAt);
}
