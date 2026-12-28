import { addDays, assign, dateOf, openSlots, weekdayOf, type AssignedShift, type LaborTemplate, type LocalDate, type Weekday } from "@rpm/core";
import { endOf, mondayOf, nextMonday, shiftTimes, type Week } from "./model.js";
import type { PersonFile } from "./Person.js";
import type { Lang } from "./words/index.js";

/**
 * SAMPLE. One made-up person followed from the application to the first shift. No real applicant is stored here:
 * nothing is typed, and no ID, Social Security number or signature is asked for or kept.
 */
export type Step =
  | "applied" // you offer times to meet
  | "times" // they pick one
  | "interview" // you meet, then book a trial shift
  | "trial" // they say yes to it
  | "tried" // you write the offer
  | "offered" // they answer it
  | "paper" // they do the paperwork on the iPad
  | "hired"
  | "closed";
/** Who has to do something next. */
export const TURN: Record<Step, "you" | "them" | "done"> = { applied: "you", times: "them", interview: "you", trial: "them", tried: "you", offered: "them", paper: "them", hired: "done", closed: "done" };

export const STAGES = ["Applied", "Interview", "Trial shift", "Offer", "Paperwork", "First shift"] as const;
const STAGE: Record<Step, number> = { applied: 0, times: 1, interview: 1, trial: 2, tried: 2, offered: 3, paper: 4, hired: 5, closed: 0 };
export const stageOf = (h: Hire) => STAGE[h.step];

export interface Job { role: string; months: number }
export interface Offer { rateCents: number; firstDay: LocalDate; hours: number }
export type Topic = "pay" | "days" | "job";
export interface Hire {
  id: string;
  name: string;
  roleId: string;
  lang: Lang;
  days: readonly Weekday[];
  hours: number;
  jobs: readonly Job[];
  /** They said their last job may be asked about them. */
  mayAsk: boolean;
  step: Step;
  /** Times to meet, as "2026-12-29T14:00". */
  slots?: string[];
  interview?: string;
  trial?: { at: string; with: string };
  /** They couldn't make the trial shift, so it needs another day. */
  cant?: boolean;
  reference?: "asked";
  offer?: Offer;
  /** What they asked about the offer, until you answer. */
  question?: Topic;
  /** They turned the offer down. */
  declined?: boolean;
  /** What they chose on the iPad, by screen. Choices only, never the answers a real form holds. */
  paper?: Record<string, string>;
  /** The team member this became. */
  personId?: string;
  /** Their first shift, or none when the restaurant has no open days yet. */
  shiftId?: string;
  /** You looked at their original documents. */
  checked?: boolean;
  /** They said they'll be at the first shift. */
  coming?: boolean;
}

export const STORY = "carmen";
/** The person the story follows. They are on nobody's list until they apply on the iPad. */
export const newCarmen = (lang: Lang): Hire => ({ id: STORY, name: "Carmen V.", roleId: "runner", lang, days: [3, 4, 5, 6, 0], hours: 32, jobs: [{ role: "runner", months: 31 }, { role: "busser", months: 20 }], mayAsk: true, step: "applied" });
/** Others already on the list, so it doesn't look empty. */
export const OTHERS = (today: LocalDate): Hire[] => [
  { id: "priya", name: "Priya D.", roleId: "runner", lang: "en", days: [0, 1, 2, 3, 4, 5, 6], hours: 32, jobs: [{ role: "runner", months: 40 }, { role: "host", months: 34 }], mayAsk: true, step: "interview", interview: `${addDays(today, 1)}T15:00` },
  { id: "john", name: "John S.", roleId: "runner", lang: "en", days: [4, 5, 6], hours: 20, jobs: [{ role: "runner", months: 21 }], mayAsk: false, step: "applied" },
  { id: "dana", name: "Dana W.", roleId: "bartender", lang: "en", days: [1, 2, 3, 4, 5], hours: 32, jobs: [{ role: "bartender", months: 26 }, { role: "barback", months: 30 }], mayAsk: true, step: "times", slots: slotsFrom(today).slice(0, 3) },
  { id: "rae", name: "Rae T.", roleId: "bartender", lang: "en", days: [0, 1, 2, 3, 4, 5, 6], hours: 40, jobs: [{ role: "bartender", months: 7 }, { role: "server", months: 8 }], mayAsk: true, step: "applied" },
];
export const hiresIn = (saved: Readonly<Record<string, Hire>> | undefined, today: LocalDate): Hire[] =>
  [...(saved?.[STORY] ? [saved[STORY]] : []), ...OTHERS(today).map((h) => saved?.[h.id] ?? h)];

/** Times to meet: the next two days, before service. */
export function slotsFrom(today: LocalDate): string[] {
  return [1, 2].flatMap((d) => ["14:00", "15:00", "16:00"].map((t) => `${addDays(today, d)}T${t}`));
}
/** Days a trial shift can be, among the days they can work. */
export const trialDays = (h: Hire, today: LocalDate): LocalDate[] => [2, 3, 4, 5, 6, 7, 8].map((n) => addDays(today, n)).filter((d) => h.days.includes(weekdayOf(d))).slice(0, 3);
/** First days on offer: the first full week after the trial, on days they can work and the restaurant is open. */
export function firstDays(h: Hire, today: LocalDate, plan: LaborTemplate): LocalDate[] {
  const from = nextMonday(h.trial ? dateOf(h.trial.at) > today ? dateOf(h.trial.at) : today : today);
  const week = [0, 1, 2, 3, 4, 5, 6].map((d) => addDays(from, d)).filter((d) => h.days.includes(weekdayOf(d)));
  const open = week.filter((d) => plan.dayparts.some((p) => p.day === weekdayOf(d) && p.hours > 0));
  return open.length ? open : week;
}

export const personIdOf = (h: Hire) => `hire-${h.id}`;
/**
 * Their shifts in the first week: open slots in their position on days they can work, up to the hours agreed.
 * If their first day has no open slot, they join it as one extra, so they always have a first shift.
 * A week that is already set only gains that first shift.
 */
export function firstShifts(h: Hire, offer: Offer, week: Week, plan: LaborTemplate, newId: () => string): AssignedShift[] {
  const start = mondayOf(offer.firstDay);
  const who = personIdOf(h);
  const own = plan.dayparts.filter((d) => d.day === weekdayOf(offer.firstDay) && d.hours > 0).at(-1);
  if (!own) return [];
  const mine: AssignedShift[] = [];
  const taken = new Set<LocalDate>();
  const slots = openSlots(plan, start, week.shifts).filter((s) => s.roleId === h.roleId && dateOf(s.start) >= offer.firstDay && h.days.includes(weekdayOf(dateOf(s.start)))).sort((a, b) => a.start.localeCompare(b.start));
  if (!slots.some((s) => dateOf(s.start) === offer.firstDay)) {
    mine.push({ id: newId(), employeeId: who, daypartId: own.id, roleId: h.roleId, locationId: plan.locationId, ...shiftTimes(offer.firstDay, own.start ?? "16:00", endOf(own)) });
    taken.add(offer.firstDay);
  }
  for (const s of slots) {
    const day = dateOf(s.start);
    if (taken.has(day) || (week.status === "set" && mine.length) || (minutes(mine) + long(s)) > Math.max(offer.hours * 60, long(s))) continue;
    mine.push(assign(s, who, newId()));
    taken.add(day);
  }
  return mine;
}
const long = (s: { start: string; end: string }) => (Date.parse(`${s.end}Z`) - Date.parse(`${s.start}Z`)) / 60_000;
const minutes = (list: readonly AssignedShift[]) => list.reduce((n, s) => n + long(s), 0);

/** The team member they become once the paperwork is done. */
export function asPerson(h: Hire, offer: Offer, today: LocalDate): PersonFile {
  const docs = ["Offer letter", "I-9", "W-4", "Pay notice"];
  return {
    id: personIdOf(h), name: h.name, roles: [{ roleId: h.roleId, rateCents: offer.rateCents }], availableDays: [...h.days], maxWeeklyHours: Math.max(offer.hours, 1), active: true,
    started: offer.firstDay, wants: h.hours, preferredLanguage: h.lang, notes: "Sample hire. Not a real person.",
    records: docs.map((what) => ({ id: `${personIdOf(h)}-${what}`, kind: "document" as const, what: `${what} (sample)`, date: today, status: "Complete" })),
  };
}

/** Three business days after the first day: when your part of Form I-9 is due. Weekends don't count. */
export function checkBy(firstDay: LocalDate): LocalDate {
  let d = firstDay;
  for (let left = 3; left > 0;) { d = addDays(d, 1); if (weekdayOf(d) < 5) left--; }
  return d;
}
/** Weekly pay: the Friday after the work week ends. */
export const firstPayday = (firstDay: LocalDate): LocalDate => addDays(mondayOf(firstDay), 11);
