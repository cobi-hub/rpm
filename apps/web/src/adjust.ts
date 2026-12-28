import { templateCost, type LaborTemplate } from "@rpm/core";
import type { Sales } from "./sales.js";

/** What share of sales hourly staff should cost, until the restaurant says otherwise. 0 = no target. */
export const START_TARGET = 30;
export const targetOf = (s: Sales) => s.target ?? START_TARGET;

/** One week's changes to the budget: "daypart|position" to how many more or fewer. */
export type Changes = Readonly<Record<string, number>>;
export const applyChanges = (t: LaborTemplate, changes: Changes = {}): LaborTemplate => ({
  ...t,
  lines: t.lines.map((l) => ({ ...l, headcount: Object.fromEntries([...new Set([...Object.keys(l.headcount), ...t.dayparts.map((d) => d.id)])].map((id) => [id, Math.max(0, (l.headcount[id] ?? 0) + (changes[`${id}|${l.roleId}`] ?? 0))])) })),
});

/** Next week against the average of the last four that are in. 0.8 = 20% slower. */
export function pace(s: Sales, week: string, projected: number): number {
  const last = Object.keys(s.weeks).filter((w) => w < week && s.weeks[w]! > 0).sort().slice(-4).map((w) => s.weeks[w]!);
  return last.length ? projected / (last.reduce((a, b) => a + b, 0) / last.length) : 1;
}

export interface Suggestion { key: string; daypartId: string; roleId: string; day: number; by: 1 | -1; cents: number }
export interface Advice { why: "slow" | "busy" | "target"; pace: number; list: Suggestion[] }

/** A week has to be this far from usual before it counts as slow or busy. */
const NOTICE = 0.1;
/** More than this at once is a new budget, not an adjustment. */
const MOST = 8;

/**
 * Which positions to change so staff cost follows sales. Cuts come from the day that costs most against its sales,
 * and adds go to the day that costs least. Nobody's last person is ever cut, and each shift changes by one at a time.
 */
export function advise(o: { template: LaborTemplate; /** The budget before this week's changes. */ usualCents: number; costCents: number; sales: number; byDay: readonly number[]; pace: number; target: number; skipped?: readonly string[]; /** Already made this week. The same shift isn't brought up twice. */ made?: Changes }): Advice | null {
  if (!o.sales || !o.usualCents) return null;
  const atTarget = o.target ? (o.sales * o.target) / 100 : Infinity;
  const slow = o.pace <= 1 - NOTICE + 1e-9;
  const busy = o.pace >= 1 + NOTICE - 1e-9;
  const most = Math.min(atTarget, slow ? o.usualCents * o.pace : Infinity);
  const cutting = o.costCents > most;
  const aim = cutting ? most : busy ? Math.min(atTarget, o.usualCents * o.pace) : o.costCents;
  let left = Math.abs(aim - o.costCents);
  const day = [...templateCost(o.template).byDay];
  const share = (d: number) => (o.byDay[d] ? day[d]! / o.byDay[d]! : 0);
  const options = o.template.lines.flatMap((l) => o.template.dayparts.flatMap((dp) => {
    const need = l.headcount[dp.id] ?? 0;
    return dp.hours > 0 && l.rateCents && need >= 2 && !o.made?.[`${dp.id}|${l.roleId}`] ? [{ daypartId: dp.id, roleId: l.roleId, day: dp.day as number, need, cents: Math.round(l.rateCents * dp.hours) }] : [];
  }));
  const list: Suggestion[] = [];
  while (options.length && list.length < MOST) {
    options.sort((a, b) => (cutting ? share(b.day) - share(a.day) : share(a.day) - share(b.day)) || b.need - a.need);
    const pick = options.shift()!;
    // A cut may land a little under. An add never goes past the aim.
    if (cutting ? left <= pick.cents / 2 : left < pick.cents) break;
    const by = cutting ? -1 : 1;
    left -= pick.cents;
    day[pick.day]! += by * pick.cents;
    list.push({ key: `change|${pick.daypartId}|${pick.roleId}|${by}`, daypartId: pick.daypartId, roleId: pick.roleId, day: pick.day, by, cents: pick.cents });
  }
  // Skipped ones still count as handled, so saying no doesn't bring up another.
  const shown = list.filter((x) => !o.skipped?.includes(x.key));
  return shown.length ? { why: cutting ? (slow ? "slow" : "target") : "busy", pace: o.pace, list: shown } : null;
}
