import { addDays, assign, dateOf, jurisdictionOn, minimumWageFor, openSlots, weekdayOf, type Location, type AssignedShift, type LaborTemplate, type LocalDate, type Weekday } from "@rpm/core";
import { endOf, mondayOf, nextMonday, shiftTimes, type Week } from "./model.js";
import type { PersonFile } from "./Person.js";
import type { Lang } from "./words/index.js";

/**
 * SAMPLE. One made-up person followed from the application to the first shift. No real applicant is stored here:
 * nothing is typed, and no ID, Social Security number or signature is asked for or kept.
 */
export type Step =
  | "applied" // you book the interview
  | "interview" // you meet, then write the offer
  | "offered" // they answer it on the iPad
  | "paper" // they do the paperwork on the iPad
  | "hired"
  | "closed";
/** Who has to do something next. */
export const TURN: Record<Step, "you" | "them" | "done"> = { applied: "you", interview: "you", offered: "them", paper: "them", hired: "done", closed: "done" };

export const STAGES = ["Applied", "Interview", "Offer", "Paperwork", "First shift"] as const;
const STAGE: Record<Step, number> = { applied: 0, interview: 1, offered: 2, paper: 3, hired: 4, closed: 0 };
export const stageOf = (h: Hire) => STAGE[h.step];

export interface Job { role: string; months: number; /** The restaurant, and "2024-03" to "2026-10". */ at?: string; from?: string; to?: string; verified?: boolean }
export interface Offer { rateCents: number; firstDay: LocalDate; hours: number; /** When the first day starts, as "16:00". */ time?: string }
export interface Hire {
  id: string;
  name: string;
  roleId: string;
  lang: Lang;
  days: readonly Weekday[];
  /** Meals they can work, as "5L" and "5D". Left out when only the days are known. */
  meals?: readonly string[];
  hours: number;
  jobs: readonly Job[];
  /** They agreed to share their verified titles and dates. */
  mayAsk: boolean;
  step: Step;
  applied?: LocalDate;
  /** "2026-12-29T14:00" */
  interview?: string;
  trial?: { at: string; with: string };
  reference?: "asked";
  offer?: Offer;
  /** They tapped "Ask a question", until you talk. */
  question?: string;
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
/** Who hires them in the sample, as in the wireframes. */
export const MANAGER = "Rita K.";
export const daysOf = (meals: readonly string[]) => [...new Set(meals.map((m) => Number(m[0]) as Weekday))].sort();
const MEALS = ["0D", "1D", "3D", "4D", "5L", "5D", "6L", "6D"];
/** The person the story follows. They are on nobody's list until they apply on the iPad. */
export const newCarmen = (lang: Lang): Hire => ({
  id: STORY, name: "Carmen V.", roleId: "runner", lang, days: daysOf(MEALS), meals: MEALS, hours: 32, mayAsk: true, step: "applied",
  jobs: [{ role: "runner", months: 31, at: "TAO Downtown", from: "2024-03", to: "2026-10", verified: true }, { role: "busser", months: 20, at: "Carbone", from: "2022-06", to: "2024-02" }],
});
/** Others already on the list, so it doesn't look empty. */
export const OTHERS = (today: LocalDate): Hire[] => [
  { id: "priya", name: "Priya D.", roleId: "runner", lang: "en", days: [0, 1, 2, 3, 4, 5, 6], hours: 32, jobs: [{ role: "runner", months: 40 }, { role: "host", months: 34 }], mayAsk: true, step: "interview", interview: `${addDays(today, 1)}T15:00` },
  { id: "john", name: "John S.", roleId: "runner", lang: "en", days: [4, 5, 6], hours: 20, jobs: [{ role: "runner", months: 21 }], mayAsk: false, step: "applied" },
  { id: "dana", name: "Dana W.", roleId: "bartender", lang: "en", days: [1, 2, 3, 4, 5], hours: 32, jobs: [{ role: "bartender", months: 26 }, { role: "barback", months: 30 }], mayAsk: true, step: "interview", interview: `${addDays(today, 2)}T14:00` },
  { id: "rae", name: "Rae T.", roleId: "bartender", lang: "en", days: [0, 1, 2, 3, 4, 5, 6], hours: 40, jobs: [{ role: "bartender", months: 7 }, { role: "server", months: 8 }], mayAsk: true, step: "applied" },
];
/** Hires saved by an earlier version waited on a time to meet or a trial shift. They carry on from the nearest step there is now. */
const OLD: Record<string, Step> = { times: "applied", trial: "interview", tried: "interview" };
export const current = (h: Hire): Hire => (OLD[h.step] ? { ...h, step: OLD[h.step]! } : h);
export const hiresIn = (saved: Readonly<Record<string, Hire>> | undefined, today: LocalDate): Hire[] =>
  [...(saved?.[STORY] ? [current(saved[STORY])] : []), ...OTHERS(today).map((h) => (saved?.[h.id] ? current(saved[h.id]!) : h))];

/** Times to meet: the next two days, before service. */
export function slotsFrom(today: LocalDate): string[] {
  return [1, 2].flatMap((d) => ["14:00", "15:00", "16:00"].map((t) => `${addDays(today, d)}T${t}`));
}

/** What they'd earn: the wage, the tip credit that fills it up to the minimum where a state allows one, and overtime. */
export function payOf(house: Location, tipped: boolean, day: LocalDate, rateCents: number) {
  const j = jurisdictionOn(house.jurisdiction, day);
  const min = minimumWageFor(j, house.minimumWageCents);
  const rule = tipped && house.jurisdiction.startsWith("US-NY") ? j.tipCredit?.foodServiceWorker : undefined;
  const least = rule ? min - rule.creditCents : min;
  const credit = Math.max(0, Math.min(min - rateCents, rule?.creditCents ?? 0));
  return { min, least, credit, overtime: Math.round((rateCents + credit) * 1.5) - credit };
}

export type Notice = "harass" | "sickNyc" | "sick" | "rights" | "pay" | "monitor" | "airborne" | "lactation" | "pfl" | "comp" | "handbook";
/** The nine in New York City are the wireframe's. Jen confirms what each state needs. */
export function noticesFor(j: Location["jurisdiction"]): readonly (readonly [Notice, "sign" | "read"])[] {
  if (j === "US-NY-NYC") return [["harass", "sign"], ["sickNyc", "sign"], ["rights", "sign"], ["pay", "sign"], ["monitor", "sign"], ["airborne", "read"], ["lactation", "read"], ["pfl", "read"], ["handbook", "sign"]];
  if (j === "US-NY-REST") return [["harass", "sign"], ["sick", "sign"], ["pay", "sign"], ["monitor", "sign"], ["airborne", "read"], ["lactation", "read"], ["pfl", "read"], ["handbook", "sign"]];
  if (j === "US-CA") return [["harass", "sign"], ["sick", "sign"], ["pay", "sign"], ["comp", "read"], ["lactation", "read"], ["pfl", "read"], ["handbook", "sign"]];
  return [["harass", "sign"], ["pay", "sign"], ["handbook", "sign"]];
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
  const slots = openSlots(plan, start, week.shifts).filter((s) => s.roleId === h.roleId && dateOf(s.start) >= offer.firstDay && canWork(h, s.start)).sort((a, b) => a.start.localeCompare(b.start));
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
/** Before 3 pm counts as lunch. */
const canWork = (h: Hire, start: string) => { const d = weekdayOf(dateOf(start)); return h.meals ? h.meals.includes(`${d}${start.slice(11) < "15:00" ? "L" : "D"}`) : h.days.includes(d); };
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
