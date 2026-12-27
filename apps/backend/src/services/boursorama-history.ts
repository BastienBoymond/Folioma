// Boursorama removed its JSON EOD endpoint (GetTicksEOD now returns HTTP 410).
// Historical daily/weekly closes are now only available as paginated HTML at
// /_formulaire-periode, which we scrape here. Shared by the benchmark service
// (index history) and the stock-history backfill migration.

const BASE_URL = "https://www.boursorama.com";

// The endpoint only answers when it looks like the in-page XHR (User-Agent +
// X-Requested-With + a same-origin Referer). No cookies are required.
const HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
  "X-Requested-With": "XMLHttpRequest",
  Referer: `${BASE_URL}/`,
  Accept: "text/html, */*; q=0.01",
  "Accept-Language": "fr-FR,fr;q=0.9",
};

export type HistoryPeriod = "daily" | "weekly" | "monthly";
const PERIOD_CODE: Record<HistoryPeriod, string> = { daily: "1", weekly: "7", monthly: "30" };

export interface HistoryRow {
  date: string; // ISO YYYY-MM-DD
  close: number; // native currency
}

// "8 460,50" → 8460.5 ; "74,42" → 74.42 (French formatting: space thousands, comma decimal)
function parseFrNumber(s: string): number {
  return parseFloat(s.replace(/\s/g, "").replace(",", "."));
}

// "16/06/2023" → "2023-06-16"
function frDateToISO(s: string): string {
  const [d, m, y] = s.split("/");
  return `${y}-${m}-${d}`;
}

function parseRows(htmlPage: string): HistoryRow[] {
  const rows: HistoryRow[] = [];
  const trRe = /<tr[^>]*c-table__row[^>]*>([\s\S]*?)<\/tr>/g;
  let tr: RegExpExecArray | null;
  while ((tr = trRe.exec(htmlPage)) !== null) {
    const cells: string[] = [];
    const cellRe = /c-table__cell[^>]*>([\s\S]*?)<\/td>/g;
    let c: RegExpExecArray | null;
    while ((c = cellRe.exec(tr[1])) !== null) {
      cells.push(c[1].replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim());
    }
    // Columns are [date, close, var, high, low, open]
    const clean = cells.filter((x) => x !== "");
    if (clean.length < 2) continue;
    const date = clean[0];
    const close = parseFrNumber(clean[1]);
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(date) && Number.isFinite(close)) {
      rows.push({ date: frDateToISO(date), close });
    }
  }
  return rows;
}

function maxPages(htmlPage: string): number {
  const re = /c-pagination__content[^>]*>\s*(\d+)/g;
  let m: RegExpExecArray | null;
  let max = 1;
  while ((m = re.exec(htmlPage)) !== null) max = Math.max(max, parseInt(m[1], 10));
  return max;
}

async function fetchPage(
  symbol: string,
  duration: string,
  periodCode: string,
  page: number,
): Promise<string> {
  const url =
    `${BASE_URL}/_formulaire-periode/page-${page}` +
    `?symbol=${encodeURIComponent(symbol)}` +
    `&historic_search%5Bduration%5D=${duration}` +
    `&historic_search%5Bperiod%5D=${periodCode}` +
    `&orderBy=date&orderAsc=1`;
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`Boursorama history HTTP ${res.status} for ${symbol}`);
  return res.text();
}

/**
 * Scrape daily/weekly/monthly close history for a Boursorama symbol.
 * `duration` ∈ 1M..12M, 1Y, 2Y, 3Y (the form caps at 3Y; longer values return nothing).
 * Returns rows de-duplicated by date and sorted ascending.
 */
export async function fetchBoursoramaHistory(
  symbol: string,
  duration: string,
  period: HistoryPeriod = "weekly",
): Promise<HistoryRow[]> {
  const periodCode = PERIOD_CODE[period];
  const first = await fetchPage(symbol, duration, periodCode, 1);
  const pages = maxPages(first);
  const all: HistoryRow[] = parseRows(first);

  for (let p = 2; p <= pages; p++) {
    const html = await fetchPage(symbol, duration, periodCode, p);
    all.push(...parseRows(html));
    await new Promise((r) => setTimeout(r, 200)); // be gentle with Boursorama
  }

  const byDate = new Map<string, number>();
  for (const r of all) byDate.set(r.date, r.close);
  return Array.from(byDate, ([date, close]) => ({ date, close })).sort((a, b) =>
    a.date < b.date ? -1 : 1,
  );
}
