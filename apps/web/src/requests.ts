import { addDays, type LocalDate, type Weekday } from "@rpm/core";
import { swapProblems, swapWaits, type HouseRules } from "./houserules.js";
import { mondayOf } from "./model.js";

/** What the page and its kinds are called. Cobi may still rename coverage. */
export const KINDS = [{ id: "coverage", label: "Coverage" }, { id: "timeoff", label: "Time off" }, { id: "days", label: "Availability" }] as const;
export type Kind = (typeof KINDS)[number]["id"];

interface Asked { id: string; roleId: string; /** Days ago it was sent. */ ago: number }
export interface Coverage extends Asked {
  kind: "coverage"; from: string; /** The teammate who said yes. */ to?: string; date: LocalDate; start: string; end: string;
  overtimeHours: number; restHours: number; samePosition: boolean;
  /** Everyone asked to take it. */ offers: readonly { name: string; answer: "waiting" | "yes" | "no" }[];
}
export interface TimeOff extends Asked { kind: "timeoff"; who: string; first: LocalDate; last: LocalDate; type: string; hours: number; left: number; note: string; alsoOff: readonly string[]; settled?: "yes" }
export type DayState = "best" | "yes" | "no";
export interface NewDays extends Asked { kind: "days"; who: string; personId: string; from: LocalDate; now: readonly DayState[]; next: readonly DayState[] }
export type Request = Coverage | TimeOff | NewDays;

const days = (s: string) => [...s].map((c): DayState => (c === "P" ? "best" : c === "Y" ? "yes" : "no"));

/** SAMPLE. Made-up requests on dates near today, until staff can send their own. */
export function sampleRequests(today: LocalDate): Request[] {
  const next = addDays(mondayOf(today), 7);
  const on = (n: number) => addDays(next, n);
  return [
    { id: "inbox:swap", kind: "coverage", roleId: "bartender", ago: 1, from: "Rui C.", to: "Kai S.", date: on(5), start: "17:00", end: "23:30", overtimeHours: 0, restHours: 14, samePosition: true, offers: [{ name: "Kai S.", answer: "yes" }] },
    { id: "inbox:swap2", kind: "coverage", roleId: "captain", ago: 0, from: "Nora B.", to: "Sam L.", date: on(6), start: "16:00", end: "23:00", overtimeHours: 3, restHours: 15, samePosition: true, offers: [{ name: "Sam L.", answer: "yes" }, { name: "Ana R.", answer: "no" }] },
    { id: "req:cover3", kind: "coverage", roleId: "oven", ago: 1, from: "Dario R.", to: "Owen P.", date: on(3), start: "15:00", end: "23:00", overtimeHours: 0, restHours: 8, samePosition: true, offers: [{ name: "Owen P.", answer: "yes" }] },
    { id: "req:cover4", kind: "coverage", roleId: "host", ago: 0, from: "Mia F.", date: on(4), start: "16:30", end: "22:30", overtimeHours: 0, restHours: 12, samePosition: true, offers: [{ name: "Jen A.", answer: "waiting" }] },
    { id: "req:cover5", kind: "coverage", roleId: "prepcook", ago: 2, from: "Ruth A.", date: on(1), start: "09:00", end: "16:00", overtimeHours: 0, restHours: 12, samePosition: true, offers: [{ name: "Tomas J.", answer: "no" }, { name: "Hugo W.", answer: "waiting" }, { name: "Lila N.", answer: "waiting" }] },
    { id: "inbox:off", kind: "timeoff", roleId: "bartender", ago: 1, who: "Cam V.", first: on(8), last: on(10), type: "Personal", hours: 24, left: 40, note: "Family visiting.", alsoOff: ["Marco T.", "Ivy N."] },
    { id: "req:off2", kind: "timeoff", roleId: "garde", ago: 3, who: "Pia L.", first: on(15), last: on(15), type: "Sick and safe", hours: 8, left: 32, note: "Appointment.", alsoOff: [] },
    { id: "req:off3", kind: "timeoff", roleId: "captain", ago: 12, who: "Luis G.", first: on(4), last: on(5), type: "Personal", hours: 16, left: 24, note: "", alsoOff: [], settled: "yes" },
    { id: "req:off4", kind: "timeoff", roleId: "prepcook", ago: 30, who: "Elena B.", first: addDays(next, -18), last: addDays(next, -17), type: "Personal", hours: 16, left: 24, note: "", alsoOff: [], settled: "yes" },
    { id: "req:days1", kind: "days", roleId: "captain", ago: 1, who: "Theo K.", personId: "sample-theok", from: on(7), now: days("YYNYYYY"), next: days("NYNYPPY") },
    { id: "req:days2", kind: "days", roleId: "bartender", ago: 4, who: "Marco T.", personId: "sample-marcot", from: on(14), now: days("NNNYYYY"), next: days("NNYYPPY") },
  ];
}

export type Where = "you" | "mates" | "yes" | "no";
/** Who it's waiting for, or how it ended. A swap that meets the house rules never comes to the manager. */
export function whereIs(r: Request, house: HouseRules, answer: string | undefined): Where {
  if (answer) return /^(no|say no)$/i.test(answer) ? "no" : "yes";
  if (r.kind === "timeoff" && r.settled) return r.settled;
  if (r.kind !== "coverage") return "you";
  return !r.to ? "mates" : swapWaits(house, { ...r, who: r.to, when: "" }) ? "you" : "yes";
}
/** What to know before saying yes to a swap. Overtime always shows, whatever the rules are. */
export const cautions = (r: Coverage, house: HouseRules): string[] => {
  if (!r.to) return [];
  const why = swapProblems(house, { ...r, who: r.to, when: "" });
  return r.overtimeHours > 0 && !why.some((w) => w.includes("overtime")) ? [...why, `It puts ${r.to} ${r.overtimeHours} hours into overtime`] : why;
};
export const waiting = (r: Coverage) => r.offers.filter((o) => o.answer === "waiting").length;
export const changed = (r: NewDays) => r.now.flatMap((s, day) => (s === r.next[day] ? [] : [{ day, was: s, now: r.next[day]! }]));
export const canWork = (states: readonly DayState[]): Weekday[] => states.flatMap((s, i) => (s === "no" ? [] : [i as Weekday]));
