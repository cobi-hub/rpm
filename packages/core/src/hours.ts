import type { Cents } from "./money.js";
import { rateTimesMinutes } from "./money.js";
import type { OvertimeRules } from "./jurisdictions.js";
import type { Shift } from "./types.js";
import { dateOf, toMinutes, weekDates, type LocalDate } from "./time.js";

export interface DayHours {
  date: LocalDate;
  workedMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  doubleTimeMinutes: number;
}

export interface EmployeeWeekPay {
  employeeId: string;
  days: DayHours[];
  workedMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  doubleTimeMinutes: number;
  /** Sum of minutes x rate for every hour worked. */
  straightTimeCents: Cents;
  /** Tip credit taken. Never paid out, but it counts in the regular rate. */
  tipCreditCents: Cents;
  /** Other pay for hours worked, like a party's service charge paid as wages. */
  otherWagesCents: Cents;
  /** Everything earned for the hours worked, tip credit included, over the hours (cents/hour). */
  regularRateCents: number;
  /** Extra 0.5x on OT minutes and 1.0x on DT minutes, at the regular rate. */
  premiumCents: Cents;
  totalCents: Cents;
}

export function workedMinutes(shift: Shift): number {
  const m = toMinutes(shift.end) - toMinutes(shift.start) - (shift.unpaidBreakMinutes ?? 0);
  if (m < 0) throw new Error(`Shift ${shift.id} ends before it starts`);
  return m;
}

/**
 * Regular / overtime / double-time split for one employee's workweek.
 *
 * A shift belongs to the workday it starts on. Daily thresholds apply first, then weekly
 * overtime applies to regular minutes beyond the weekly threshold. Premium pay uses the regular
 * rate: straight wages, the tip credit taken and other wages, over all hours worked. So two rates,
 * a tipped cash wage and a service charge paid as wages all come out right. Spread of hours,
 * split-shift and call-in pay stay out of it.
 *
 * Out of scope here, handled by payroll before this is used for real pay: non-discretionary
 * bonuses in the regular rate, alternative workweek schedules.
 */
export function computeEmployeeWeek(params: {
  employeeId: string;
  weekStart: LocalDate;
  shifts: ReadonlyArray<Shift>;
  rules: OvertimeRules;
  rateFor: (shift: Shift) => Cents;
  /** Tip credit an hour on this shift. Leave out where none is taken. */
  tipCreditFor?: (shift: Shift) => Cents;
  otherWagesCents?: Cents;
}): EmployeeWeekPay {
  const { employeeId, weekStart, rules, rateFor } = params;
  const dates = weekDates(weekStart);
  const mine = params.shifts.filter((s) => s.employeeId === employeeId);

  const outside = mine.find((s) => !dates.includes(dateOf(s.start)));
  if (outside) throw new Error(`Shift ${outside.id} starts outside the workweek of ${weekStart}`);

  const minutesByDate = new Map<LocalDate, number>();
  let straight = 0;
  let credit = 0;
  const other = params.otherWagesCents ?? 0;
  for (const s of mine) {
    const w = workedMinutes(s);
    minutesByDate.set(dateOf(s.start), (minutesByDate.get(dateOf(s.start)) ?? 0) + w);
    straight += rateTimesMinutes(rateFor(s), w);
    credit += rateTimesMinutes(params.tipCreditFor?.(s) ?? 0, w);
  }

  const workedAllSeven = rules.seventhConsecutiveDay === true && dates.every((d) => (minutesByDate.get(d) ?? 0) > 0);
  const dailyOt = rules.dailyOtAfterMinutes ?? Infinity;
  const dailyDt = rules.dailyDtAfterMinutes ?? Infinity;

  let cumulativeRegular = 0;
  const days: DayHours[] = dates.map((date, i) => {
    const worked = minutesByDate.get(date) ?? 0;
    let regular: number;
    let ot: number;
    let dt: number;
    if (workedAllSeven && i === 6) {
      regular = 0;
      ot = Math.min(worked, 8 * 60);
      dt = Math.max(0, worked - 8 * 60);
    } else {
      regular = Math.min(worked, dailyOt);
      dt = Math.max(0, worked - dailyDt);
      ot = worked - regular - dt;
    }
    const room = Math.max(0, rules.weeklyOtAfterMinutes - cumulativeRegular);
    if (regular > room) {
      ot += regular - room;
      regular = room;
    }
    cumulativeRegular += regular;
    return { date, workedMinutes: worked, regularMinutes: regular, overtimeMinutes: ot, doubleTimeMinutes: dt };
  });

  const sum = (k: keyof Omit<DayHours, "date">) => days.reduce((a, d) => a + d[k], 0);
  const worked = sum("workedMinutes");
  const otMin = sum("overtimeMinutes");
  const dtMin = sum("doubleTimeMinutes");
  const regularRate = worked > 0 ? ((straight + credit + other) * 60) / worked : 0;
  const premium = rateTimesMinutes(regularRate, otMin) * 0.5 + rateTimesMinutes(regularRate, dtMin);

  return {
    employeeId,
    days,
    workedMinutes: worked,
    regularMinutes: sum("regularMinutes"),
    overtimeMinutes: otMin,
    doubleTimeMinutes: dtMin,
    straightTimeCents: Math.round(straight),
    tipCreditCents: Math.round(credit),
    otherWagesCents: other,
    regularRateCents: regularRate,
    premiumCents: Math.round(premium),
    totalCents: Math.round(straight + premium + other),
  };
}
