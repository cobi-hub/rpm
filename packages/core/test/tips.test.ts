import { describe, expect, it } from "vitest";
import { TipPoolError, allocateByWeight, allocateTipPool, sumTipShares } from "../src/index.js";
import { foHRoles } from "./fixtures/alba-la.js";

describe("allocateByWeight", () => {
  it("always sums to the total", () => {
    for (const total of [0, 1, 99, 100, 101, 123_457, 999_999]) {
      const m = allocateByWeight(total, [
        { key: "a", weight: 1 },
        { key: "b", weight: 1 },
        { key: "c", weight: 1 },
      ]);
      expect([...m.values()].reduce((x, y) => x + y, 0)).toBe(total);
    }
  });

  it("breaks ties deterministically by key", () => {
    const m = allocateByWeight(100, [
      { key: "b", weight: 1 },
      { key: "a", weight: 1 },
      { key: "c", weight: 1 },
    ]);
    expect(Object.fromEntries(m)).toEqual({ a: 34, b: 33, c: 33 });
  });
});

describe("tip pool", () => {
  const participants = [
    { employeeId: "judith", roleId: "captain", minutes: 8 * 60 },
    { employeeId: "kevin", roleId: "captain", minutes: 6 * 60 },
    { employeeId: "briana", roleId: "asst", minutes: 8 * 60 },
    { employeeId: "jp", roleId: "runner", minutes: 8 * 60 },
  ];

  it("points x hours, CC and cash each reconcile to the cent", () => {
    const r = allocateTipPool({ poolId: "mon-pm", ccTipsCents: 412_377, cashTipsCents: 38_500, method: "points_x_hours", participants, roles: foHRoles });
    expect(r.shares.reduce((a, s) => a + s.ccCents, 0)).toBe(412_377);
    expect(r.shares.reduce((a, s) => a + s.cashCents, 0)).toBe(38_500);
    // weights: 480, 360, 360 (0.75 x 480), 288 (0.6 x 480) -> total 1488
    const judith = r.shares.find((s) => s.employeeId === "judith")!;
    expect(judith.weight).toBe(480);
    expect(judith.ccCents).toBe(Math.round((412_377 * 480) / 1488));
    const kevin = r.shares.find((s) => s.employeeId === "kevin")!;
    const briana = r.shares.find((s) => s.employeeId === "briana")!;
    expect(Math.abs(kevin.totalCents - briana.totalCents)).toBeLessThanOrEqual(2);
  });

  it("hours-only split ignores points", () => {
    const r = allocateTipPool({ poolId: "x", ccTipsCents: 3_000, cashTipsCents: 0, method: "hours", participants: participants.slice(0, 2), roles: foHRoles });
    expect(r.shares.map((s) => s.ccCents)).toEqual([1714, 1286]);
  });

  it("per-person point override (trainee at half points)", () => {
    const r = allocateTipPool({
      poolId: "x", ccTipsCents: 3_000, cashTipsCents: 0, method: "points_x_hours", roles: foHRoles,
      participants: [
        { employeeId: "judith", roleId: "captain", minutes: 480 },
        { employeeId: "trainee", roleId: "captain", minutes: 480, points: 0.5 },
      ],
    });
    expect(r.shares.map((s) => s.ccCents)).toEqual([2000, 1000]);
  });

  it("refuses non-eligible roles, duplicates, and tips with nobody to receive them", () => {
    const base = { poolId: "x", ccTipsCents: 1000, cashTipsCents: 0, method: "points_x_hours" as const, roles: foHRoles };
    expect(() => allocateTipPool({ ...base, participants: [{ employeeId: "d1", roleId: "dish", minutes: 480 }] })).toThrow(TipPoolError);
    expect(() =>
      allocateTipPool({ ...base, participants: [{ employeeId: "a", roleId: "captain", minutes: 1 }, { employeeId: "a", roleId: "captain", minutes: 1 }] }),
    ).toThrow(/twice/);
    expect(() => allocateTipPool({ ...base, participants: [{ employeeId: "a", roleId: "captain", minutes: 0 }] })).toThrow(/no one/);
  });

  it("rolls AM and PM pools up per employee", () => {
    const am = allocateTipPool({ poolId: "am", ccTipsCents: 1000, cashTipsCents: 0, method: "hours", participants: participants.slice(0, 1), roles: foHRoles });
    const pm = allocateTipPool({ poolId: "pm", ccTipsCents: 2000, cashTipsCents: 500, method: "hours", participants: participants.slice(0, 2), roles: foHRoles });
    expect(sumTipShares([am, pm]).get("judith")).toEqual({ ccCents: 1000 + 1143, cashCents: 286, minutes: 960 });
  });
});
