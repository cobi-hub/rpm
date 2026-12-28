import type { Cents } from "./money.js";
import { rateTimesMinutes } from "./money.js";
import { jurisdictionOn, minimumWageFor } from "./jurisdictions.js";
import type { Employee, Location, Role, Shift } from "./types.js";
import { computeEmployeeWeek, workedMinutes, type EmployeeWeekPay } from "./hours.js";
import { dateOf, toMinutes, type LocalDate } from "./time.js";

export type FlagSeverity = "block" | "warn" | "info";

export type Flag =
  | { kind: "OVER_BUDGET"; severity: FlagSeverity; budgetCents: Cents; scheduledCents: Cents; overByCents: Cents }
  | { kind: "OVERTIME"; severity: FlagSeverity; employeeId: string; overtimeMinutes: number; doubleTimeMinutes: number; premiumCents: Cents }
  | { kind: "SPREAD_OF_HOURS"; severity: FlagSeverity; employeeId: string; date: LocalDate; spreadMinutes: number; premiumCents: Cents }
  | { kind: "SPLIT_SHIFT"; severity: FlagSeverity; employeeId: string; date: LocalDate; gapMinutes: number; premiumCents: Cents }
  | { kind: "OVERLAP"; severity: FlagSeverity; employeeId: string; shiftIds: [string, string] }
  | { kind: "ROLE_NOT_HELD"; severity: FlagSeverity; employeeId: string; shiftId: string; roleId: string }
  | { kind: "OPEN_SLOT"; severity: FlagSeverity; shiftId: string; roleId: string; start: string };

export interface ScheduleEvaluation {
  /** Straight time + OT/DT premiums + spread-of-hours and split-shift premiums. Open slots costed at their rate. */
  scheduledCents: Cents;
  premiumsCents: Cents;
  byEmployee: EmployeeWeekPay[];
  /** Spread-of-hours and split-shift pay by person, on top of their week. */
  extraPayCents: Readonly<Record<string, Cents>>;
  flags: Flag[];
}

export interface EvaluateInput {
  location: Location;
  weekStart: LocalDate;
  shifts: ReadonlyArray<Shift>;
  roles: ReadonlyArray<Role>;
  employees: ReadonlyArray<Employee>;
  /** Overrides location.weeklyLaborBudgetCents. */
  budgetCents?: Cents;
  /** Pay beyond the hourly rate that counts as wages for the week's hours, by employee. */
  otherWagesCents?: Readonly<Record<string, Cents>>;
}

export function resolveRate(shift: Shift, roles: ReadonlyArray<Role>, employees: ReadonlyArray<Employee>): Cents {
  if (shift.rateCents !== undefined) return shift.rateCents;
  const emp = employees.find((e) => e.id === shift.employeeId);
  const empRate = emp?.roles.find((r) => r.roleId === shift.roleId)?.rateCents;
  if (empRate !== undefined) return empRate;
  const role = roles.find((r) => r.id === shift.roleId);
  if (!role) throw new Error(`Unknown role ${shift.roleId} on shift ${shift.id}`);
  return role.defaultRateCents;
}

/** What the house may leave off the cash wage because of tips: only for tipped work paid under the minimum, and never more than the state allows. */
export function resolveTipCredit(shift: Shift, location: Location, roles: ReadonlyArray<Role>, employees: ReadonlyArray<Employee>): Cents {
  const j = jurisdictionOn(location.jurisdiction, dateOf(shift.start));
  const most = j.tipCredit?.foodServiceWorker?.creditCents;
  if (!most) return 0;
  const tipped = employees.find((e) => e.id === shift.employeeId)?.roles.find((r) => r.roleId === shift.roleId)?.tipped ?? roles.find((r) => r.id === shift.roleId)?.tipEligible;
  return tipped ? Math.min(most, Math.max(0, minimumWageFor(j, location.minimumWageCents) - resolveRate(shift, roles, employees))) : 0;
}

/**
 * Run every check on a proposed week. This is what fires when a manager hits "set schedule":
 * cost vs budget, projected OT, NY spread of hours, CA split shifts, double-booking, open slots.
 */
export function evaluateSchedule(input: EvaluateInput): ScheduleEvaluation {
  const { location, weekStart, shifts, roles, employees } = input;
  const j = jurisdictionOn(location.jurisdiction, weekStart);
  const minWageOn = (date: LocalDate) => minimumWageFor(jurisdictionOn(location.jurisdiction, date), location.minimumWageCents);
  const extraPay: Record<string, Cents> = {};
  const addExtra = (id: string, cents: Cents) => { extraPay[id] = (extraPay[id] ?? 0) + cents; };
  const rateFor = (s: Shift) => resolveRate(s, roles, employees);
  const flags: Flag[] = [];

  // Open slots: costed at their rate, no OT math possible until a name is attached.
  let openCents = 0;
  for (const s of shifts) {
    if (s.employeeId) continue;
    openCents += rateTimesMinutes(rateFor(s), workedMinutes(s));
    flags.push({ kind: "OPEN_SLOT", severity: "info", shiftId: s.id, roleId: s.roleId, start: s.start });
  }

  const employeeIds = [...new Set(shifts.map((s) => s.employeeId).filter((x): x is string => !!x))].sort();
  const byEmployee: EmployeeWeekPay[] = [];
  let premiums = 0;

  for (const eid of employeeIds) {
    const mine = shifts.filter((s) => s.employeeId === eid).sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
    const emp = employees.find((e) => e.id === eid);

    for (const s of mine) {
      if (emp && !emp.roles.some((r) => r.roleId === s.roleId)) {
        flags.push({ kind: "ROLE_NOT_HELD", severity: "warn", employeeId: eid, shiftId: s.id, roleId: s.roleId });
      }
    }
    for (let i = 1; i < mine.length; i++) {
      const prev = mine[i - 1]!;
      const cur = mine[i]!;
      if (toMinutes(cur.start) < toMinutes(prev.end)) {
        flags.push({ kind: "OVERLAP", severity: "block", employeeId: eid, shiftIds: [prev.id, cur.id] });
      }
    }

    const week = computeEmployeeWeek({ employeeId: eid, weekStart, shifts: mine, rules: j.overtime, rateFor, tipCreditFor: (s) => resolveTipCredit(s, location, roles, employees), otherWagesCents: input.otherWagesCents?.[eid] ?? 0 });
    byEmployee.push(week);
    if (week.overtimeMinutes > 0 || week.doubleTimeMinutes > 0) {
      flags.push({
        kind: "OVERTIME",
        severity: "warn",
        employeeId: eid,
        overtimeMinutes: week.overtimeMinutes,
        doubleTimeMinutes: week.doubleTimeMinutes,
        premiumCents: week.premiumCents,
      });
    }

    // Per-workday premiums.
    const byDate = new Map<LocalDate, Shift[]>();
    for (const s of mine) byDate.set(dateOf(s.start), [...(byDate.get(dateOf(s.start)) ?? []), s]);

    for (const [date, dayShifts] of byDate) {
      const firstStart = Math.min(...dayShifts.map((s) => toMinutes(s.start)));
      const lastEnd = Math.max(...dayShifts.map((s) => toMinutes(s.end)));
      const spread = lastEnd - firstStart;
      const minWage = minWageOn(date);

      if (j.spreadOfHours && spread > j.spreadOfHours.thresholdMinutes) {
        const premium = minWage; // one hour at the basic minimum wage, regardless of rate (hospitality)
        premiums += premium;
        addExtra(eid, premium);
        flags.push({ kind: "SPREAD_OF_HOURS", severity: "warn", employeeId: eid, date, spreadMinutes: spread, premiumCents: premium });
      }

      if (j.splitShiftPremium && dayShifts.length > 1) {
        let maxGap = 0;
        for (let i = 1; i < dayShifts.length; i++) {
          maxGap = Math.max(maxGap, toMinutes(dayShifts[i]!.start) - toMinutes(dayShifts[i - 1]!.end));
        }
        if (maxGap > j.splitShiftPremium.maxMealBreakMinutes) {
          const worked = dayShifts.reduce((a, s) => a + workedMinutes(s), 0);
          const earned = dayShifts.reduce((a, s) => a + rateTimesMinutes(rateFor(s), workedMinutes(s)), 0);
          const floor = rateTimesMinutes(minWage, worked + 60);
          const premium = Math.max(0, Math.round(floor - earned));
          premiums += premium;
          addExtra(eid, premium);
          flags.push({ kind: "SPLIT_SHIFT", severity: premium > 0 ? "warn" : "info", employeeId: eid, date, gapMinutes: maxGap, premiumCents: premium });
        }
      }
    }
  }

  const assignedCents = byEmployee.reduce((a, w) => a + w.totalCents, 0);
  const scheduled = Math.round(assignedCents + openCents + premiums);
  const budget = input.budgetCents ?? location.weeklyLaborBudgetCents;
  if (budget !== undefined && scheduled > budget) {
    flags.push({ kind: "OVER_BUDGET", severity: "warn", budgetCents: budget, scheduledCents: scheduled, overByCents: scheduled - budget });
  }

  return {
    scheduledCents: scheduled,
    premiumsCents: Math.round(premiums + byEmployee.reduce((a, w) => a + w.premiumCents, 0)),
    byEmployee,
    extraPayCents: extraPay,
    flags,
  };
}
