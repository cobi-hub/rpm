import type { Cents } from "./money.js";
import type { Shift } from "./types.js";
import { at, addDays, type LocalDate, type Weekday } from "./time.js";

/**
 * Budget-first scheduling. A labor template is the week the owner expects to run:
 * headcount per role per daypart, hours per daypart, rate per role. It mirrors the
 * ALBA LA 7 Day Schedule workbook (role rows x M-F / Sa AM-PM / Su AM-PM columns).
 * Managers then fill names into the open slots it generates.
 */
export interface Daypart {
  id: string;
  day: Weekday;
  label: string;
  /** Paid hours per person in this daypart. 0 = closed. */
  hours: number;
  /** Start time, needed to generate real shifts from the template. */
  start?: string;
}

export interface BudgetLine {
  roleId: string;
  rateCents: Cents;
  /** People needed per daypart id. Missing = 0. */
  headcount: Readonly<Record<string, number>>;
}

/** Salaried or flat weekly amounts (e.g. shift leaders) that sit outside the hourly grid. */
export interface FixedLine {
  label: string;
  weeklyCents: Cents;
}

export interface LaborTemplate {
  id: string;
  locationId: string;
  name: string;
  dayparts: ReadonlyArray<Daypart>;
  lines: ReadonlyArray<BudgetLine>;
  fixed?: ReadonlyArray<FixedLine>;
}

export interface TemplateCost {
  totalCents: Cents;
  hourlyCents: Cents;
  fixedCents: Cents;
  byRole: Record<string, Cents>;
  /** Hourly cost by weekday, Monday first. Fixed lines are not spread across days. */
  byDay: Cents[];
  byDaypart: Record<string, Cents>;
  hoursByRole: Record<string, number>;
}

export function templateCost(t: LaborTemplate): TemplateCost {
  const byRole: Record<string, Cents> = {};
  const hoursByRole: Record<string, number> = {};
  const byDay: Cents[] = [0, 0, 0, 0, 0, 0, 0];
  const byDaypart: Record<string, Cents> = {};
  let hourly = 0;

  for (const line of t.lines) {
    for (const dp of t.dayparts) {
      const n = line.headcount[dp.id] ?? 0;
      if (n === 0 || dp.hours === 0) continue;
      const hours = n * dp.hours;
      const cost = Math.round(hours * line.rateCents);
      byRole[line.roleId] = (byRole[line.roleId] ?? 0) + cost;
      hoursByRole[line.roleId] = (hoursByRole[line.roleId] ?? 0) + hours;
      byDay[dp.day] = (byDay[dp.day] ?? 0) + cost;
      byDaypart[dp.id] = (byDaypart[dp.id] ?? 0) + cost;
      hourly += cost;
    }
  }
  const fixed = (t.fixed ?? []).reduce((s, f) => s + f.weeklyCents, 0);
  return { totalCents: hourly + fixed, hourlyCents: hourly, fixedCents: fixed, byRole, byDay, byDaypart, hoursByRole };
}

/**
 * Turn the template into open (unassigned) shifts for a given week.
 * Shift ids are deterministic: `${templateId}:${date}:${daypartId}:${roleId}:${n}`.
 */
export function expandTemplate(t: LaborTemplate, weekStart: LocalDate): Shift[] {
  const shifts: Shift[] = [];
  for (const dp of t.dayparts) {
    if (dp.hours === 0) continue;
    if (!dp.start) throw new Error(`Daypart ${dp.id} needs a start time to generate shifts`);
    const date = addDays(weekStart, dp.day);
    const [hh, mm] = dp.start.split(":").map(Number) as [number, number];
    const endTotal = hh * 60 + mm + Math.round(dp.hours * 60);
    const endDate = addDays(date, Math.floor(endTotal / 1440));
    const endClock = `${String(Math.floor((endTotal % 1440) / 60)).padStart(2, "0")}:${String(endTotal % 60).padStart(2, "0")}`;
    for (const line of t.lines) {
      const n = line.headcount[dp.id] ?? 0;
      for (let i = 1; i <= n; i++) {
        shifts.push({
          id: `${t.id}:${date}:${dp.id}:${line.roleId}:${i}`,
          locationId: t.locationId,
          roleId: line.roleId,
          start: at(date, dp.start),
          end: at(endDate, endClock),
          rateCents: line.rateCents,
        });
      }
    }
  }
  return shifts;
}

export interface Variance {
  deltaCents: Cents;
  /** (value - reference) / reference. Null when the reference is 0. */
  pct: number | null;
}

export function variance(value: Cents, reference: Cents): Variance {
  return { deltaCents: value - reference, pct: reference === 0 ? null : (value - reference) / reference };
}

/**
 * Where you thought you'd be (budget), where you are (actual), and the gap.
 * Same three-way comparison as the weekly payroll report PSH buys from Ingest today.
 */
export interface LaborWeekSummary {
  budgetCents: Cents;
  scheduledCents: Cents;
  actualCents: Cents;
  actualVsScheduled: Variance;
  actualVsBudget: Variance;
  scheduledVsBudget: Variance;
}

export function summarizeLaborWeek(budgetCents: Cents, scheduledCents: Cents, actualCents: Cents): LaborWeekSummary {
  return {
    budgetCents,
    scheduledCents,
    actualCents,
    actualVsScheduled: variance(actualCents, scheduledCents),
    actualVsBudget: variance(actualCents, budgetCents),
    scheduledVsBudget: variance(scheduledCents, budgetCents),
  };
}
