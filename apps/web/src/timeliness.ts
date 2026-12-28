import { isMadeUp } from "./madeup.js";
import { addDays, type LocalDate } from "@rpm/core";
import type { PersonFile } from "./Person.js";

/** One shift worked, and how many minutes late they clocked in. null: marked late by hand, with no minutes. */
export interface Arrival { date: LocalDate; late: number | null }

/** Under this many minutes still counts as on time. */
export const GRACE = 5;
export const isLate = (a: Arrival) => a.late === null || a.late >= GRACE;
/** Standing goes by the last 30 days. Streaks can run back 90. */
const RECENT = 30;
const KEPT = 90;

export type Standing = "ontime" | "tardy" | "mostly";
export const STANDINGS: readonly { id: Standing; label: string }[] = [
  { id: "ontime", label: "On time" },
  { id: "tardy", label: "Tardy" },
  { id: "mostly", label: "Mostly tardy" },
];
export interface Timing { standing: Standing; /** Shifts on time in a row, up to today. */ streak: number; shifts: number; late: number; /** The last ten shifts, oldest first. */ last: Arrival[] }

const seeded = (key: string) => {
  let seed = [...key].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
};

/** SAMPLE. Made-up clock-ins, only ever for the made-up team, until a time clock is connected. */
export function sampleArrivals(personId: string, today: LocalDate): Arrival[] {
  if (!personId.startsWith("sample-")) return [];
  const next = seeded(personId);
  const kind = next();
  const chance = kind < 0.45 ? 0.01 : kind < 0.82 ? 0.14 : 0.62;
  const out: Arrival[] = [];
  for (let back = KEPT; back >= 1; back--) {
    const [works, slips, by] = [next(), next(), next()];
    if (works < 0.66) out.push({ date: addDays(today, -back), late: slips < chance ? GRACE + 1 + Math.floor(by * 28) : 0 });
  }
  return out;
}

const markedLate = (p: PersonFile) => (p.records ?? []).filter((r) => r.kind === "attendance" && /^late/i.test(r.what)).map((r) => r.date);

/** Clock-ins from the last 90 days, with anything marked late in the person's file counted too. */
export function arrivals(p: PersonFile, today: LocalDate): Arrival[] {
  const marked = markedLate(p).filter((d) => d > addDays(today, -KEPT) && d <= today);
  return [...(isMadeUp(p) ? sampleArrivals(p.id, today) : []).filter((a) => !marked.includes(a.date)), ...marked.map((date) => ({ date, late: null }))].sort((a, b) => a.date.localeCompare(b.date));
}

/** null when nothing was worked in the last 30 days, so there's nothing to say about them. */
export function timing(list: readonly Arrival[], today: LocalDate): Timing | null {
  const recent = list.filter((a) => a.date > addDays(today, -RECENT));
  if (!recent.length) return null;
  const late = recent.filter(isLate).length;
  const lastLate = list.map(isLate).lastIndexOf(true);
  return { standing: !late ? "ontime" : late * 2 >= recent.length ? "mostly" : "tardy", streak: list.length - 1 - lastLate, shifts: recent.length, late, last: list.slice(-10) };
}
