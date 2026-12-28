import { isLate, sampleArrivals } from "./timeliness.js";
import { addDays, type LocalDate } from "@rpm/core";
import type { FileRecord } from "./Person.js";
import type { Writeup } from "./Writeups.js";

/** The usual steps, mildest first. A house can skip one. Jen (HR) still has to confirm them. */
export const LEVELS = ["Verbal warning", "Written warning", "Final warning", "Suspension", "Termination"] as const;
export type Level = (typeof LEVELS)[number];
/** Steps older than this don't count toward the next one. */
const COUNTS_FOR = 365;

/** The next step for the same reason. Suggests no further than a final warning: anything past that is a person's decision. */
export function nextLevel(earlier: readonly Writeup[], reason: string, date: LocalDate): Level {
  const same = earlier.filter((w) => w.reason === reason && w.date <= date && w.date > addDays(date, -COUNTS_FOR));
  const reached = same.map((w) => (w.level ? LEVELS.indexOf(w.level) : 0));
  return LEVELS[Math.min(Math.max(-1, ...reached) + 1, 2)]!;
}
export const ifAgain = (level: Level): string => ({ "Verbal warning": "The next step could be a written warning.", "Written warning": "The next step could be a final warning.", "Final warning": "The next step could be suspension or losing the job.", Suspension: "The next step could be losing the job.", Termination: "" })[level];

const OPINION = /\b(lazy|always|never|stupid|dumb|idiot|useless|careless|sloppy|rude|crazy|attitude|disrespectful|unprofessional|terrible|awful|worst|incompetent|clearly|obviously|doesn'?t care|don'?t care)\b/gi;
const PROTECTED = /\b(sick|ill|doctor|hospital|medical|medication|surgery|injur\w*|pregnan\w*|disab\w*|depress\w*|anxiety|jury duty|leave of absence|family leave|religio\w*|pray\w*|union|complain\w*|reported|whistle\w*|immigra\w*|visa|accent|too old)\b/gi;
export interface WordingNote { kind: "opinion" | "protected"; words: string[] }
/** Words worth a second look. It only points them out: it can miss things, and a flagged word can be fine. */
export function checkWording(text: string): WordingNote[] {
  const found = (re: RegExp) => [...new Set((text.match(re) ?? []).map((w) => w.toLowerCase()))];
  const out: WordingNote[] = [{ kind: "opinion", words: found(OPINION) }, { kind: "protected", words: found(PROTECTED) }];
  return out.filter((n) => n.words.length);
}

/** Excused time and time off can't be held against anyone, so it is never offered. */
const excused = (r: FileRecord) => r.kind === "leave" || (/excus|sick/i.test(r.what) && !/no excuse|unexcused/i.test(r.what));
/** Attendance from the last 90 days that can back up a write-up, and how much was left out because it was excused. */
export function onRecord(records: readonly FileRecord[], date: LocalDate): { lines: string[]; leftOut: number } {
  const recent = records.filter((r) => (r.kind === "attendance" || r.kind === "leave") && r.date <= date && r.date > addDays(date, -90)).sort((a, b) => b.date.localeCompare(a.date));
  return { lines: recent.filter((r) => !excused(r)).map((r) => `${r.what}, ${when(r.date)}`), leftOut: recent.filter(excused).length };
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const when = (d: LocalDate) => `${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8)}`;
/** Made-up late clock-ins, for the made-up team only, until a time clock is connected. The same ones Timeliness shows. */
export const samplePunches = (personId: string | null, date: LocalDate, today: LocalDate): string[] =>
  sampleArrivals(personId ?? "", today).filter((a) => a.date <= date && isLate(a)).slice(-3).map((a) => `Clocked in ${a.late} minutes late, ${when(a.date)} (sample)`);
