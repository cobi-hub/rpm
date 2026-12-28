import type { StaffingContext, AssignedShift, StaffMember } from "./staffing.js";
import { computeEmployeeWeek, workedMinutes } from "./hours.js";
import { JURISDICTIONS } from "./jurisdictions.js";
import { addDays, dateOf, toMinutes, weekDates, weekdayOf, type LocalDate } from "./time.js";

/** Less rest than this between one day's last shift and the next day's first gets a warning. A house choice, not a law, so `minRestMinutes` can change it. */
export const MIN_REST_MINUTES = 10 * 60;
/** This many days in a row gets a warning. */
export const MAX_RUN_DAYS = 7;

/** Something about one person's week a manager should look at. None of these stop a schedule from being set. */
export type Watch =
  | { kind: "short_rest"; employeeId: string; shiftIds: string[]; from: string; to: string; restMinutes: number }
  | { kind: "long_run"; employeeId: string; shiftIds: string[]; first: LocalDate; last: LocalDate; days: number }
  | { kind: "day_off"; employeeId: string; shiftIds: string[]; dates: LocalDate[] }
  | { kind: "wrong_role"; employeeId: string; shiftIds: string[]; roleId: string }
  | { kind: "over_max"; employeeId: string; shiftIds: string[]; workedMinutes: number; maxMinutes: number };

const byStart = (a: AssignedShift, b: AssignedShift) => toMinutes(a.start) - toMinutes(b.start);

/** Back-to-back days with too little rest between them. A break inside one day is a split shift, not short rest. */
export function shortRests(shifts: ReadonlyArray<AssignedShift>, minRest = MIN_REST_MINUTES): { before: AssignedShift; after: AssignedShift; restMinutes: number }[] {
  const mine = [...shifts].sort(byStart);
  return mine.slice(1).flatMap((after, i) => {
    const before = mine[i]!;
    const restMinutes = toMinutes(after.start) - toMinutes(before.end);
    return dateOf(before.start) !== dateOf(after.start) && restMinutes >= 0 && restMinutes < minRest ? [{ before, after, restMinutes }] : [];
  });
}

/** Unbroken runs of worked days long enough to warn about. */
export function longRuns(shifts: ReadonlyArray<AssignedShift>): { first: LocalDate; last: LocalDate; days: number }[] {
  const dates = [...new Set(shifts.map((s) => dateOf(s.start)))].sort();
  const runs: { first: LocalDate; last: LocalDate; days: number }[] = [];
  for (const d of dates) {
    const run = runs.at(-1);
    if (run && addDays(run.last, 1) === d) {
      run.last = d;
      run.days++;
    } else runs.push({ first: d, last: d, days: 1 });
  }
  return runs.filter((r) => r.days >= MAX_RUN_DAYS);
}

/** Everyone still on the team, checked against rest, days in a row, their days, their positions and their hours. */
export function watchWeek(ctx: StaffingContext, assigned: ReadonlyArray<AssignedShift>): Watch[] {
  return ctx.staff.filter((p) => p.active).flatMap((p) => watchPerson(ctx, p, assigned));
}

export function watchPerson(ctx: StaffingContext, p: StaffMember, assigned: ReadonlyArray<AssignedShift>): Watch[] {
  const mine = assigned.filter((s) => s.employeeId === p.id).sort(byStart);
  if (!mine.length) return [];
  const employeeId = p.id;
  const week = weekDates(ctx.weekStart);
  const here = (s: AssignedShift) => mine.includes(s);
  const around = [...mine, ...(ctx.nearby ?? []).filter((s) => s.employeeId === p.id)];
  const out: Watch[] = [];

  for (const r of shortRests(around, ctx.minRestMinutes)) {
    const shiftIds = [r.after, r.before].filter(here).map((s) => s.id);
    if (shiftIds.length) out.push({ kind: "short_rest", employeeId, shiftIds, from: r.before.end, to: r.after.start, restMinutes: r.restMinutes });
  }
  for (const r of longRuns(around)) {
    const shiftIds = mine.filter((s) => dateOf(s.start) >= r.first && dateOf(s.start) <= r.last).map((s) => s.id);
    if (shiftIds.length) out.push({ kind: "long_run", employeeId, shiftIds, ...r });
  }

  const off = mine.filter((s) => !p.availableDays.includes(weekdayOf(dateOf(s.start))));
  if (off.length) out.push({ kind: "day_off", employeeId, shiftIds: off.map((s) => s.id), dates: week.filter((d) => off.some((s) => dateOf(s.start) === d)) });

  for (const roleId of new Set(mine.map((s) => s.roleId))) {
    if (!p.roles.some((r) => r.roleId === roleId)) out.push({ kind: "wrong_role", employeeId, shiftIds: mine.filter((s) => s.roleId === roleId).map((s) => s.id), roleId });
  }

  const worked = mine.reduce((n, s) => n + workedMinutes(s), 0);
  const maxMinutes = p.maxWeeklyHours * 60;
  // Someone who agreed to a full week and lands in overtime already has an overtime warning. One is enough.
  const rules = JURISDICTIONS[ctx.location.jurisdiction].overtime;
  const overtime = () => {
    const w = computeEmployeeWeek({ employeeId, weekStart: ctx.weekStart, shifts: mine, rules, rateFor: () => 0 });
    return w.overtimeMinutes + w.doubleTimeMinutes > 0;
  };
  if (worked > maxMinutes && !(maxMinutes >= rules.weeklyOtAfterMinutes && overtime())) {
    out.push({ kind: "over_max", employeeId, shiftIds: mine.map((s) => s.id), workedMinutes: worked, maxMinutes });
  }
  return out;
}
