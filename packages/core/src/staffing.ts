import type { Cents } from "./money.js";
import type { Employee, Location, Role, Shift } from "./types.js";
import { JURISDICTIONS } from "./jurisdictions.js";
import { computeEmployeeWeek, type EmployeeWeekPay } from "./hours.js";
import { evaluateSchedule, resolveRate, resolveTipCredit } from "./compliance.js";
import { expandTemplate, type LaborTemplate } from "./budget.js";
import { longRuns, shortRests, watchPerson, type Watch } from "./watch.js";
import { dateOf, toMinutes, weekdayOf, type LocalDate, type Weekday } from "./time.js";

/** An employee plus what a manager needs to know to schedule them. */
export interface StaffMember extends Employee {
  /** Days this person can work. */
  availableDays: ReadonlyArray<Weekday>;
  /** Hours a week they have agreed to. Going past it is allowed by hand, never by auto-fill. */
  maxWeeklyHours: number;
  /** False once they leave. Kept so past schedules still show a name. */
  active: boolean;
}

/** A shift with a name on it, tied to the budget daypart it covers. */
export interface AssignedShift extends Shift {
  employeeId: string;
  daypartId: string;
  /** Comes in early to open, or stays late to close. Missing = the usual shift. */
  part?: ShiftPart;
  /** The private event this person looks after. They are extra to the budgeted slots. */
  event?: string;
}
export type ShiftPart = "open" | "close";

export interface OpenSlot extends Shift {
  employeeId?: never;
  daypartId: string;
}

export interface StaffingContext {
  location: Location;
  weekStart: LocalDate;
  roles: ReadonlyArray<Role>;
  staff: ReadonlyArray<StaffMember>;
  template: LaborTemplate;
  /** Shifts in the weeks either side, so a Sunday close and a Monday open are seen together. */
  nearby?: ReadonlyArray<AssignedShift>;
  /** How much rest this restaurant wants between days. 0 turns the warning off. */
  minRestMinutes?: number;
}

/** Budgeted slots that have no name yet. More names than the budget calls for yields none, never a negative. */
export function openSlots(template: LaborTemplate, weekStart: LocalDate, assigned: ReadonlyArray<AssignedShift>): OpenSlot[] {
  const filled = new Map<string, number>();
  const key = (daypartId: string, roleId: string) => `${daypartId}|${roleId}`;
  for (const s of assigned) if (!s.event) filled.set(key(s.daypartId, s.roleId), (filled.get(key(s.daypartId, s.roleId)) ?? 0) + 1);

  return expandTemplate(template, weekStart).flatMap((s) => {
    const daypartId = s.id.split(":")[2]!;
    const k = key(daypartId, s.roleId);
    const left = filled.get(k) ?? 0;
    if (left > 0) {
      filled.set(k, left - 1);
      return [];
    }
    return [{ ...s, daypartId } as OpenSlot];
  });
}

/**
 * Put a person on a slot. The budget rate is dropped so the person's own rate is what gets costed.
 */
export function assign(slot: Shift & { daypartId: string; part?: ShiftPart; event?: string }, employeeId: string, id: string): AssignedShift {
  const { rateCents: _budgetRate, ...rest } = slot;
  return { ...rest, id, employeeId };
}

export type CandidateStatus =
  | "ok"
  | "over_max" // past the hours they agreed to, still no overtime
  | "overtime"
  | "second_shift" // already works that day, no overlap
  | "short_rest" // too little rest before or after
  | "long_run" // would make seven or more days in a row
  | "day_off"
  | "booked"; // overlaps a shift they already have

export interface Candidate {
  employeeId: string;
  status: CandidateStatus;
  minutesBefore: number;
  minutesAfter: number;
  /** What adding this shift costs, overtime included. */
  addedCents: Cents;
  /** The overtime part of addedCents. */
  addedPremiumCents: Cents;
}

const STATUS_ORDER: Record<CandidateStatus, number> = { ok: 0, over_max: 1, second_shift: 2, long_run: 3, short_rest: 4, overtime: 5, day_off: 6, booked: 7 };

function weekFor(ctx: StaffingContext, employeeId: string, shifts: ReadonlyArray<Shift>): EmployeeWeekPay {
  return computeEmployeeWeek({
    employeeId,
    weekStart: ctx.weekStart,
    shifts,
    rules: JURISDICTIONS[ctx.location.jurisdiction].overtime,
    rateFor: (s) => resolveRate(s, ctx.roles, ctx.staff),
    tipCreditFor: (s) => resolveTipCredit(s, ctx.location, ctx.roles, ctx.staff),
  });
}

/** Everyone trained for the slot's role, best pick first: free, no overtime, fewest hours so far. */
export function rankCandidates(
  ctx: StaffingContext,
  slot: Shift & { daypartId: string },
  assigned: ReadonlyArray<AssignedShift>,
): Candidate[] {
  const others = assigned.filter((s) => s.id !== slot.id);
  const date = dateOf(slot.start);
  const start = toMinutes(slot.start);
  const end = toMinutes(slot.end);

  return ctx.staff
    .filter((p) => p.active && p.roles.some((r) => r.roleId === slot.roleId))
    .map((p): Candidate => {
      const mine = others.filter((s) => s.employeeId === p.id);
      const before = weekFor(ctx, p.id, mine);
      const added = assign(slot, p.id, slot.id);
      const after = weekFor(ctx, p.id, [...mine, added]);
      const around = [...mine, ...(ctx.nearby ?? []).filter((s) => s.employeeId === p.id), added];
      const overlaps = mine.some((s) => toMinutes(s.start) < end && start < toMinutes(s.end));
      const addedPremiumCents = after.premiumCents - before.premiumCents;
      const premiumMinutes = (w: EmployeeWeekPay) => w.overtimeMinutes + w.doubleTimeMinutes;

      let status: CandidateStatus = "ok";
      if (overlaps) status = "booked";
      else if (!p.availableDays.includes(weekdayOf(date))) status = "day_off";
      else if (premiumMinutes(after) > premiumMinutes(before)) status = "overtime";
      else if (shortRests(around, ctx.minRestMinutes).some((r) => r.before === added || r.after === added)) status = "short_rest";
      else if (longRuns(around).some((r) => r.first <= date && date <= r.last)) status = "long_run";
      else if (mine.some((s) => dateOf(s.start) === date)) status = "second_shift";
      else if (after.workedMinutes > p.maxWeeklyHours * 60) status = "over_max";

      return {
        employeeId: p.id,
        status,
        minutesBefore: before.workedMinutes,
        minutesAfter: after.workedMinutes,
        addedCents: after.totalCents - before.totalCents,
        addedPremiumCents,
      };
    })
    .sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
        a.minutesBefore - b.minutesBefore ||
        a.addedCents - b.addedCents ||
        (a.employeeId < b.employeeId ? -1 : 1),
    );
}

/**
 * Fill open slots without creating overtime, second shifts, short rest, seven days in a row, or days people can't work.
 * Always takes the slot with the fewest people who could work it next, so scarce roles
 * are not starved by easy ones. Slots nobody can cover are left open for the manager.
 */
export function autoFill(
  ctx: StaffingContext,
  assigned: ReadonlyArray<AssignedShift>,
  newId: () => string,
): { shifts: AssignedShift[]; filled: number; unfilled: number } {
  const shifts = [...assigned];
  let open = openSlots(ctx.template, ctx.weekStart, shifts);
  let filled = 0;
  let unfilled = 0;

  while (open.length > 0) {
    // Slots for the same role and daypart are interchangeable: rank each group once.
    const groups = new Map<string, { slot: OpenSlot; free: Candidate[]; need: number }>();
    for (const slot of open) {
      const k = `${slot.daypartId}|${slot.roleId}`;
      const g = groups.get(k);
      if (g) g.need++;
      else groups.set(k, { slot, need: 1, free: rankCandidates(ctx, slot, shifts).filter((c) => c.status === "ok") });
    }
    const next = [...groups.values()].sort((a, b) => a.free.length - a.need - (b.free.length - b.need))[0]!;
    open = open.filter((s) => s.id !== next.slot.id);
    const pick = next.free[0];
    if (pick) {
      shifts.push(assign(next.slot, pick.employeeId, newId()));
      filled++;
    } else {
      unfilled++;
    }
  }
  return { shifts, filled, unfilled };
}

export interface MoveFix {
  shiftId: string;
  fromEmployeeId: string;
  toEmployeeId: string;
  savesCents: Cents;
}

/** The single hand-off that saves the most for someone in overtime, or null when nobody else can take a shift. */
export function bestOvertimeFix(ctx: StaffingContext, assigned: ReadonlyArray<AssignedShift>, employeeId: string): MoveFix | null {
  const cost = (shifts: ReadonlyArray<AssignedShift>) =>
    evaluateSchedule({ location: ctx.location, weekStart: ctx.weekStart, roles: ctx.roles, employees: ctx.staff, shifts }).scheduledCents;
  const now = cost(assigned);
  let best: MoveFix | null = null;
  for (const shift of assigned.filter((s) => s.employeeId === employeeId)) {
    const to = rankCandidates(ctx, shift, assigned).find((c) => c.status === "ok" && c.employeeId !== employeeId);
    if (!to) continue;
    const moved = assigned.map((s) => (s.id === shift.id ? assign(s, to.employeeId, s.id) : s));
    const savesCents = now - cost(moved);
    if (savesCents > 0 && (!best || savesCents > best.savesCents)) {
      best = { shiftId: shift.id, fromEmployeeId: employeeId, toEmployeeId: to.employeeId, savesCents };
    }
  }
  return best;
}

/** Someone free to take one of the shifts behind a warning, where that clears it, or at least leaves fewer hours over. */
export function bestWatchFix(ctx: StaffingContext, assigned: ReadonlyArray<AssignedShift>, w: Watch): { shiftId: string; toEmployeeId: string } | null {
  const person = ctx.staff.find((p) => p.id === w.employeeId);
  if (!person) return null;
  for (const id of w.shiftIds) {
    const shift = assigned.find((s) => s.id === id)!;
    const to = rankCandidates(ctx, shift, assigned).find((c) => c.status === "ok" && c.employeeId !== w.employeeId);
    if (!to) continue;
    const moved = assigned.map((s) => (s.id === id ? assign(s, to.employeeId, s.id) : s));
    const left = watchPerson(ctx, person, moved).filter((x) => x.kind === w.kind);
    const clears = w.kind === "over_max" || w.kind === "day_off" || w.kind === "wrong_role" || !left.some((x) => x.shiftIds.some((s) => w.shiftIds.includes(s)));
    if (clears) return { shiftId: id, toEmployeeId: to.employeeId };
  }
  return null;
}
