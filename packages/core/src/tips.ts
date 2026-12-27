import type { Cents } from "./money.js";
import { allocateByWeight } from "./money.js";
import type { Role } from "./types.js";

/**
 * Tip pool allocation. Input is the shift's tip totals (credit card and cash) from Toast,
 * plus who worked and for how long from the clock-in — no per-server tips needed.
 *
 * Credit-card and cash tips are split separately so payroll (CC) and the cash envelope
 * each reconcile to the cent.
 */
export type TipMethod = "points_x_hours" | "hours" | "points";

export interface TipParticipant {
  employeeId: string;
  roleId: string;
  /** Minutes worked inside this pool's shift. */
  minutes: number;
  /** Override the role's points for this person (e.g. a trainee at half points). */
  points?: number;
}

export interface TipPoolInput {
  poolId: string;
  ccTipsCents: Cents;
  cashTipsCents: Cents;
  method: TipMethod;
  participants: ReadonlyArray<TipParticipant>;
  roles: ReadonlyArray<Role>;
}

export interface TipShare {
  employeeId: string;
  roleId: string;
  minutes: number;
  points: number;
  weight: number;
  ccCents: Cents;
  cashCents: Cents;
  totalCents: Cents;
  /** Tips per hour worked in this pool, for the employee-facing view. */
  tipsPerHourCents: number;
}

export interface TipPoolResult {
  poolId: string;
  shares: TipShare[];
  ccTipsCents: Cents;
  cashTipsCents: Cents;
}

export class TipPoolError extends Error {}

export function allocateTipPool(input: TipPoolInput): TipPoolResult {
  const { roles, method } = input;
  const seen = new Set<string>();

  const rows = input.participants.map((p) => {
    if (seen.has(p.employeeId)) throw new TipPoolError(`${p.employeeId} appears twice in pool ${input.poolId}; merge their minutes first`);
    seen.add(p.employeeId);
    const role = roles.find((r) => r.id === p.roleId);
    if (!role) throw new TipPoolError(`Unknown role ${p.roleId}`);
    if (!role.tipEligible) throw new TipPoolError(`${role.name} is not tip-eligible; ${p.employeeId} cannot share in pool ${input.poolId}`);
    if (p.minutes < 0) throw new TipPoolError(`Negative minutes for ${p.employeeId}`);
    const points = p.points ?? role.tipPoints ?? 0;
    if (method !== "hours" && points <= 0) throw new TipPoolError(`${role.name} has no tip points set`);
    const weight = method === "hours" ? p.minutes : method === "points" ? points : points * p.minutes;
    return { p, points, weight };
  });

  const active = rows.filter((r) => r.weight > 0);
  if (active.length === 0 && input.ccTipsCents + input.cashTipsCents > 0) {
    throw new TipPoolError(`Pool ${input.poolId} has tips but no one with hours/points to receive them`);
  }
  const weights = active.map((r) => ({ key: r.p.employeeId, weight: r.weight }));
  const cc = active.length ? allocateByWeight(input.ccTipsCents, weights) : new Map<string, Cents>();
  const cash = active.length ? allocateByWeight(input.cashTipsCents, weights) : new Map<string, Cents>();

  const shares: TipShare[] = rows.map(({ p, points, weight }) => {
    const ccCents = cc.get(p.employeeId) ?? 0;
    const cashCents = cash.get(p.employeeId) ?? 0;
    const total = ccCents + cashCents;
    return {
      employeeId: p.employeeId,
      roleId: p.roleId,
      minutes: p.minutes,
      points,
      weight,
      ccCents,
      cashCents,
      totalCents: total,
      tipsPerHourCents: p.minutes > 0 ? (total * 60) / p.minutes : 0,
    };
  });

  return { poolId: input.poolId, shares, ccTipsCents: input.ccTipsCents, cashTipsCents: input.cashTipsCents };
}

/** Roll pool results (e.g. every AM and PM pool in a week) up to one line per employee. */
export function sumTipShares(results: ReadonlyArray<TipPoolResult>): Map<string, { ccCents: Cents; cashCents: Cents; minutes: number }> {
  const out = new Map<string, { ccCents: Cents; cashCents: Cents; minutes: number }>();
  for (const r of results) {
    for (const s of r.shares) {
      const cur = out.get(s.employeeId) ?? { ccCents: 0, cashCents: 0, minutes: 0 };
      out.set(s.employeeId, { ccCents: cur.ccCents + s.ccCents, cashCents: cur.cashCents + s.cashCents, minutes: cur.minutes + s.minutes });
    }
  }
  return out;
}
