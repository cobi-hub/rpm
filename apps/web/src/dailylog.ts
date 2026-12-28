import { addDays, type LocalDate } from "@rpm/core";
import { byDay, coversByDay, SKIES } from "./DayAhead.js";
import { mondayOf } from "./model.js";
import { project, type Sales } from "./sales.js";

/** What the closing manager writes down. One a night. */
export interface ShiftNotes { recap: string; broke: string; /** What broke has been fixed since. */ fixed?: boolean; other: string; by: string; /** When it was last saved. */ at: string }
export const NO_NOTES: ShiftNotes = { recap: "", broke: "", other: "", by: "", at: "" };

export interface DayFigures { sales: number; labor: number; checks: number; covers: number; missed: number; short: number; tasks: number; worked: number; scheduled: number }

const roll = (key: string) => {
  let h = [...key].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619), 2166136261);
  h = Math.imul(h ^ (h >>> 15), h | 1);
  return ((h ^ (h >>> 13)) >>> 0) / 2 ** 32;
};
const weekdayOf = (d: LocalDate) => Math.round((Date.parse(d) - Date.parse(mondayOf(d))) / 86_400_000);

/**
 * SAMPLE. A day's figures, the same every time it's opened. The week's sales are the ones Budget shows, shared out over
 * the days. The rest is made up until the register and the time clock are connected.
 */
export function dayFigures(date: LocalDate, sales: Sales): DayFigures | null {
  const week = mondayOf(date);
  const cents = sales.weeks[week] ?? project(sales, week)?.cents;
  if (!cents) return null;
  const day = weekdayOf(date);
  const r = (what: string) => roll(`${date}${what}`);
  const sold = Math.round((byDay(cents)[day]! * (0.95 + r("sales") * 0.1)) / 100) * 100;
  const covers = Math.round(coversByDay(cents / 12_000_000)[day]! * (0.95 + r("covers") * 0.1));
  const labor = Math.round((sold * (0.26 + r("labor") * 0.07)) / 100) * 100;
  const worked = Math.round(labor / 2_400);
  return { sales: sold, labor, covers, checks: Math.max(1, Math.round(covers / 2.4)), missed: Math.floor(r("missed") * 3), short: Math.floor(r("short") * 3), tasks: 82 + Math.floor(r("tasks") * 19), worked, scheduled: Math.round(worked * (0.96 + r("plan") * 0.07)) };
}

/** SAMPLE. This week and later match the forecast on Budget. */
export function weatherOn(date: LocalDate, today: LocalDate): { sky: "Sun" | "Cloud" | "Rain"; high: number; low: number } {
  const past = mondayOf(date) < mondayOf(today);
  const base = SKIES[weekdayOf(date)]!;
  const high = past ? base.high - 6 + Math.floor(roll(`${date}high`) * 11) : base.high;
  const sky = past ? (["Sun", "Sun", "Cloud", "Cloud", "Rain"] as const)[Math.floor(roll(`${date}sky`) * 5)]! : base.sky;
  return { sky, high, low: high - 8 - Math.floor(roll(`${date}low`) * 5) };
}

/** Before late afternoon, the night worth looking at is last night. */
export const openingDay = (today: LocalDate, hour: number): LocalDate => (hour < 16 ? addDays(today, -1) : today);
export const written = (n: ShiftNotes | undefined) => !!n && [n.recap, n.broke, n.other].some((t) => t.trim());
/** Broken things nobody has marked fixed, newest first, from the last 60 days. */
export const stillBroken = (logs: Readonly<Record<string, ShiftNotes>>, today: LocalDate): { date: LocalDate; what: string }[] =>
  Object.entries(logs).filter(([d, n]) => n.broke?.trim() && !n.fixed && d > addDays(today, -60)).sort(([a], [b]) => b.localeCompare(a)).map(([date, n]) => ({ date, what: n.broke.trim() }));

/** The night as an email, in the order managers already write it. */
export const asEmail = (n: ShiftNotes): string =>
  [n.recap && `RECAP\n${n.recap.trim()}`, n.broke && `BROKEN\n${n.broke.trim()}${n.fixed ? " (fixed)" : ""}`, n.other && `ALSO OF NOTE\n${n.other.trim()}`, n.by.trim()].filter(Boolean).join("\n\n");
