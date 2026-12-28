import { addDays, type LocalDate } from "@rpm/core";

/**
 * How this restaurant runs. Every rule here is the restaurant's own choice.
 * What the law requires (overtime pay, breaks, sick leave) lives in the core package and has no switch.
 */
export interface HouseRules {
  /** Swaps that meet the rules below go through on their own. Off: every swap waits for a yes. */
  swapAlone: boolean;
  swapSamePosition: boolean;
  swapNoOvertime: boolean;
  swapRest: boolean;
  /** Warn under this many hours between closing and opening. 0 = no warning. */
  restHours: number;
  /** Days before the week starts that the schedule should be out. 0 = no deadline. */
  outDays: number;
  /** Days ahead a day off has to be asked for. 0 = no deadline. */
  askDays: number;
  /** Staff see "until cut" and "to close" in place of an end time. */
  untilCut: boolean;
  /** How far past the budget a schedule can go before someone has to approve it. null = no limit. */
  overBudgetCents: number | null;
  overtimeHours: number | null;
  clock: "ipad" | "pos";
}
export const HOUSE_RULES: HouseRules = {
  swapAlone: true, swapSamePosition: true, swapNoOvertime: true, swapRest: true,
  restHours: 10, outDays: 10, askDays: 14, untilCut: true, overBudgetCents: 50000, overtimeHours: 5, clock: "ipad",
};

export interface Swap { who: string; from: string; when: string; samePosition: boolean; overtimeHours: number; restHours: number }
/** Why a swap can't go through on its own. Empty means it can. */
export function swapProblems(r: HouseRules, s: Swap): string[] {
  return [
    ...(r.swapSamePosition && !s.samePosition ? ["It's a different position"] : []),
    ...(r.swapNoOvertime && s.overtimeHours > 0 ? [`It puts ${s.who} ${s.overtimeHours} hours into overtime`] : []),
    ...(r.swapRest && r.restHours > 0 && s.restHours < r.restHours ? [`${s.who} would get ${s.restHours} hours of rest`] : []),
  ];
}
export const swapWaits = (r: HouseRules, s: Swap) => !r.swapAlone || swapProblems(r, s).length > 0;

/** What a schedule goes past, in words. Empty means whoever built it can set it. */
export function pastLimits(r: HouseRules, week: { overCents: number; overtimeMinutes: number }): string[] {
  const dollars = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
  const hours = Math.round(week.overtimeMinutes / 6) / 10;
  return [
    ...(r.overBudgetCents !== null && week.overCents > r.overBudgetCents ? [`${dollars(week.overCents)} over budget`] : []),
    ...(r.overtimeHours !== null && hours > r.overtimeHours ? [`${hours} hours of overtime`] : []),
  ];
}

export const dueOut = (r: HouseRules, weekStart: LocalDate): LocalDate | null => (r.outDays ? addDays(weekStart, -r.outDays) : null);
export const firstDayOff = (r: HouseRules, today: LocalDate): LocalDate => addDays(today, r.askDays || 1);
