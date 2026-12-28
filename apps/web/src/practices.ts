import { rankCandidates } from "@rpm/core";
import { dayDate, hrs, roleName, usd, type WeekView } from "./model.js";
import type { Screen } from "./intents.js";

export interface Practice {
  id: string;
  title: string;
  /** The idea in one line. */
  why: string;
  how: readonly string[];
  /** Screens it helps with. It is listed first there. */
  on: readonly Screen[];
}
/** Add an idea by adding an entry. Keep each to something a manager can do today. */
export const PRACTICES: readonly Practice[] = [
  { id: "open-close", title: "Schedule openers and closers", why: "Not everyone has to arrive at once or stay to the end.", on: ["schedule"],
    how: ["Give each position one opener who sets up, and one closer who breaks down.", "Bring everyone else in when guests do.", "Try not to have the same person close one night and open the next morning."] },
  { id: "overtime", title: "Stop overtime before it starts", why: "It's cheapest to fix while the schedule is still a draft.", on: ["schedule", "budget"],
    how: ["Fill the week with “Fill with no overtime” first, then make your changes.", "Move a shift to someone in the same position who still has hours.", "If the same position runs over every week, train or hire one more person for it."] },
  { id: "stagger", title: "Stagger start times", why: "The first hour is rarely the busy one.", on: ["schedule", "budget"],
    how: ["Start one person per position at opening.", "Bring the rest in 30 to 60 minutes apart as tables fill.", "Look at last week and see who was standing around early."] },
  { id: "cross-train", title: "Train people for a second position", why: "One call-out shouldn't mean overtime for somebody else.", on: ["team", "schedule"],
    how: ["Look for positions only one or two people can work.", "Pick someone with hours to spare and have them shadow a slow shift.", "Add the position to their file so the schedule can use them."] },
  { id: "budget-sales", title: "Build the budget from expected sales", why: "A slow week shouldn't be staffed like a busy one.", on: ["budget"],
    how: ["Check projected sales before you set the week.", "Watch hourly staff cost as a share of sales.", "Cut or add on the slowest and busiest days first."] },
  { id: "two-weeks", title: "Set the schedule early", why: "People plan their lives around it, and you get fewer call-outs.", on: ["schedule"],
    how: ["Duplicate last week, then change what's different.", "Collect time-off requests before you start.", "Some cities set how far ahead you must give notice. Check the rule where you are."] },
  { id: "write-facts", title: "Write what you saw", why: "Facts hold up. Opinions don't.", on: ["writeups"],
    how: ["Say what happened, when, and who was there.", "Leave out what you think they meant.", "Look at the footage or other backup before you decide anything."] },
  { id: "same-day", title: "Talk the same day", why: "A small problem is easier to fix while it's fresh.", on: ["writeups", "team"],
    how: ["Have a short private talk before it becomes a write-up.", "Say what needs to change and by when.", "Use the same standard for everyone."] },
];
export const practicesFor = (screen: Screen) => [...PRACTICES].sort((a, b) => Number(b.on.includes(screen)) - Number(a.on.includes(screen)));

export interface Finding {
  who: string;
  /** Why it is happening, most telling first. */
  why: string[];
  todo: string;
  costCents: number;
}
/** Looks at the week on the schedule and says what is behind each person's overtime. */
export function diagnose(view: WeekView, seePay = true): Finding[] {
  const { shifts } = view.week;
  const active = view.ctx.staff.filter((p) => p.active);
  return view.fixes.flatMap((f) => {
    if (f.kind !== "overtime") return [];
    const id = f.key.slice(2);
    const mine = shifts.filter((s) => s.employeeId === id);
    const roles = [...new Set(mine.map((s) => s.roleId))];
    const days = new Set(mine.map((s) => s.start.slice(0, 10))).size;
    const why: string[] = [];
    for (const r of roles) {
      const able = active.filter((p) => p.roles.some((x) => x.roleId === r));
      if (able.length < 3) why.push(able.length < 2 ? `Nobody else can work ${roleName(r)}.` : `Only ${able.length} people can work ${roleName(r)}.`);
    }
    const doubles = mine.length - days;
    if (doubles > 0) why.push(`${doubles === 1 ? "One day has" : `${doubles} days have`} two shifts.`);
    if (days >= 6) why.push(`On ${days} days this week.`);
    const p = active.find((x) => x.id === id);
    const worked = view.minutes.get(id)?.worked ?? 0;
    if (p && worked > p.maxWeeklyHours * 60) why.push(`${hrs(worked)} hours, and they agreed to ${p.maxWeeklyHours}.`);
    if (!why.length) why.push(`${hrs(worked)} hours over ${days} ${days === 1 ? "day" : "days"}.`);
    // Someone free on one of these shifts, even if the switch saves nothing after spread-of-hours and the like.
    const free = !f.move && mine.flatMap((s) => { const c = rankCandidates(view.ctx, s, shifts.filter((x) => x.id !== s.id)).find((x) => x.employeeId !== id && x.status === "ok"); return c ? [{ s, c }] : []; })[0];
    const todo = f.move ? `Move ${dayDate(f.move.date)} to ${f.move.to}${seePay ? ` and save ${usd(f.move.savesCents)}` : ""}.`
      : free ? `${active.find((x) => x.id === free.c.employeeId)?.name} could take ${dayDate(free.s.start.slice(0, 10))}.`
      : `Nobody else is free with hours left. Train or hire one more ${roleName(roles[0] ?? "")}.`;
    return [{ who: f.who, why, todo, costCents: f.costCents }];
  });
}
