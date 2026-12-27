import type { BenchmarkHistory } from "@folioma/shared-types";

/**
 * Aligns a benchmark's daily closes against the given portfolio dates and
 * returns a series of percent changes from the first available close on/after
 * `dates[0]`. Result length matches `dates.length`; missing days are filled
 * forward (the index simply didn't trade that day).
 *
 * Returns null entries for dates before the benchmark's baseline.
 */
export function alignBenchmarkToPercent(
  benchmark: BenchmarkHistory,
  dates: string[],
): (number | null)[] {
  if (dates.length === 0 || benchmark.points.length === 0) {
    return dates.map(() => null);
  }

  const firstDate = dates[0];

  // Find first benchmark close on/after the portfolio's start date.
  const baselinePoint = benchmark.points.find((p) => p.date >= firstDate);
  if (!baselinePoint) return dates.map(() => null);
  const baseline = baselinePoint.close;
  if (baseline <= 0) return dates.map(() => null);

  // Build a lookup by date.
  const byDate = new Map<string, number>();
  for (const p of benchmark.points) byDate.set(p.date, p.close);

  const sortedDates = benchmark.points.map((p) => p.date);

  const out: (number | null)[] = [];
  let lastClose: number | null = null;
  let cursor = 0;

  for (const d of dates) {
    if (d < baselinePoint.date) {
      out.push(null);
      continue;
    }

    const exact = byDate.get(d);
    if (exact !== undefined) {
      lastClose = exact;
    } else {
      // Walk forward through sortedDates to find the most recent <= d.
      while (cursor < sortedDates.length && sortedDates[cursor] <= d) {
        lastClose = byDate.get(sortedDates[cursor])!;
        cursor++;
      }
    }

    if (lastClose === null) {
      out.push(null);
    } else {
      out.push(((lastClose - baseline) / baseline) * 100);
    }
  }

  return out;
}
