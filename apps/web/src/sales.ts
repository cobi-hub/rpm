import { addDays, type LocalDate } from "@rpm/core";

export type HistoryId = "alba-la" | "alba-ny";
/** Weekly gross sales in dollars for each of the 12 accounting periods (4, 4, 5 weeks), from the two "2026 Projected" workbooks. */
interface History {
  name: string;
  /** 2025 as it happened. null where the workbook has no weekly figure: ALBA LA opened during period 2. */
  actual2025: readonly (number | null)[];
  plan2026: readonly number[];
}
export const HISTORY: Record<HistoryId, History> = {
  "alba-la": {
    name: "ALBA LA",
    actual2025: [null, null, 191_364, 215_120, 219_384, 220_012, 178_748, 194_329, 193_288, 221_658, 216_177, 208_101],
    plan2026: [160_000, 185_000, 185_000, 190_000, 210_000, 210_000, 210_000, 180_000, 200_000, 200_000, 200_000, 220_000],
  },
  "alba-ny": {
    name: "Alba NY",
    actual2025: Array.from({ length: 12 }, () => null),
    plan2026: [105_000, 125_000, 160_000, 160_000, 160_000, 160_000, 140_000, 125_000, 160_000, 160_000, 160_000, 160_000],
  },
};

export interface Sales {
  /** Monday to what was sold that week, in cents. */
  weeks: Record<LocalDate, number>;
  /** Which register the sales come from. */
  pos?: string;
  history?: HistoryId;
  /** Hourly staff cost to stay under, as a percent of sales. 0 = no target. */
  target?: number;
  /** What the manager expects the market to do that week, as a percent. */
  adjust?: Record<LocalDate, number>;
}
export const NO_SALES: Sales = { weeks: {} };

const FY2026: LocalDate = "2025-12-29";
const WEEKS = [4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4, 5];
const days = (a: LocalDate, b: LocalDate) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** Which fiscal year and period a Monday falls in. */
export function periodOf(week: LocalDate): { year: number; period: number } {
  const n = Math.floor(days(FY2026, week) / 7);
  const year = Math.floor(n / 52);
  let left = n - year * 52;
  let period = 0;
  while (left >= WEEKS[period]!) left -= WEEKS[period++]!;
  return { year: 2026 + year, period };
}

export interface Anchor {
  cents: number;
  from: string;
}
/** What this time of year usually does: the same week last year if we have it, then the workbook. */
export function timeOfYear(s: Sales, week: LocalDate): Anchor | null {
  const last = s.weeks[addDays(week, -364)];
  if (last) return { cents: last, from: "same week last year" };
  const h = s.history && HISTORY[s.history];
  if (!h) return null;
  const { year, period } = periodOf(week);
  const actual = year === 2026 ? h.actual2025[period] : null;
  return actual ? { cents: actual * 100, from: `${h.name}, this time in 2025` } : { cents: h.plan2026[period]! * 100, from: `${h.name} 2026 plan, this time of year` };
}

/** What the same week last year took in, in cents, or null when nobody has told us. */
export function lastYear(s: Sales, week: LocalDate): number | null {
  const known = s.weeks[addDays(week, -364)];
  if (known) return known;
  const { year, period } = periodOf(week);
  const actual = s.history && year === 2026 ? HISTORY[s.history].actual2025[period] : null;
  return actual ? actual * 100 : null;
}

export interface Projection {
  cents: number;
  base: Anchor;
  /** Recent weeks against what those weeks usually do. 1.05 = running 5% ahead. */
  trend: number;
  trendWeeks: number;
  adjust: number;
}
const recentWeeks = (s: Sales, week: LocalDate) => Object.keys(s.weeks).filter((w) => w < week && w >= addDays(week, -84) && s.weeks[w]! > 0).sort().slice(-4);
/** Time of year, times how the last few weeks have run, times what the manager expects. null when there is nothing to go on. */
export function project(s: Sales, week: LocalDate): Projection | null {
  const before = recentWeeks(s, week);
  const adjust = s.adjust?.[week] ?? 0;
  const known = timeOfYear(s, week);
  const ratios = known ? before.flatMap((w) => { const a = timeOfYear(s, w); return a ? [s.weeks[w]! / a.cents] : []; }) : [];
  const base = known ?? (before.length ? { cents: before.reduce((n, w) => n + s.weeks[w]!, 0) / before.length, from: before.length > 1 ? `average of your last ${before.length} weeks` : "last week" } : null);
  if (!base) return null;
  const trend = ratios.length ? Math.min(1.4, Math.max(0.6, ratios.reduce((a, b) => a + b, 0) / ratios.length)) : 1;
  return { cents: Math.round((base.cents * trend * (1 + adjust / 100)) / 10_000) * 10_000, base, trend, trendWeeks: ratios.length, adjust };
}

/** The forecast as a sum a manager can follow: average week, time of year, what they expect. */
export function explain(s: Sales, week: LocalDate): { cents: number; average: number | null; weeks: number; /** This time of year against recent weeks, or null with nothing to compare. */ season: number | null; from: Anchor; adjust: number } | null {
  const p = project(s, week);
  if (!p) return null;
  const before = recentWeeks(s, week);
  const average = before.length ? before.reduce((n, w) => n + s.weeks[w]!, 0) / before.length : null;
  return { cents: p.cents, average, weeks: before.length, season: timeOfYear(s, week) ? (average ? (p.base.cents * p.trend) / average - 1 : 0) : null, from: p.base, adjust: p.adjust };
}

const nth = (y: number, month: number, weekday: number, n: number): LocalDate => {
  const first = new Date(Date.UTC(y, month, 1)).getUTCDay();
  return iso(y, month, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
};
const iso = (y: number, m: number, d: number): LocalDate => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
function easter(y: number): LocalDate {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return iso(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}
function holidays(y: number): [LocalDate, string][] {
  const memorial = addDays(nth(y, 5, 1, 1), -7);
  const thanks = nth(y, 10, 4, 4);
  return [
    [iso(y, 0, 1), "New Year's Day"], [nth(y, 0, 1, 3), "MLK Day"], [iso(y, 1, 14), "Valentine's Day"], [nth(y, 1, 1, 3), "Presidents' Day"],
    [easter(y), "Easter"], [nth(y, 4, 0, 2), "Mother's Day"], [memorial, "Memorial Day"], [nth(y, 5, 0, 3), "Father's Day"], [iso(y, 6, 4), "July 4th"],
    [nth(y, 8, 1, 1), "Labor Day"], [iso(y, 9, 31), "Halloween"], [addDays(thanks, -1), "Night before Thanksgiving"], [thanks, "Thanksgiving"],
    [iso(y, 11, 24), "Christmas Eve"], [iso(y, 11, 25), "Christmas"], [iso(y, 11, 31), "New Year's Eve"],
  ];
}
/** Dates that move restaurant sales, with the day each one lands on. */
export function holidaysIn(week: LocalDate): { date: LocalDate; name: string }[] {
  const end = addDays(week, 6);
  return [+week.slice(0, 4), +week.slice(0, 4) + 1].flatMap(holidays).filter(([d]) => d >= week && d <= end).map(([date, name]) => ({ date, name }));
}
