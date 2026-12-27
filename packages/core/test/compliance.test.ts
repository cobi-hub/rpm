import { describe, expect, it } from "vitest";
import { evaluateSchedule, type Employee, type Location, type Shift } from "../src/index.js";
import { albaLA, foHRoles } from "./fixtures/alba-la.js";

const albaNY: Location = { id: "alba-ny", name: "Cucina Alba", jurisdiction: "US-NY-NYC", workweekStartsOn: "monday" };
const employees: Employee[] = [
  { id: "judith", name: "Judith", roles: [{ roleId: "captain", rateCents: 2100 }] },
  { id: "kevin", name: "Kevin", roles: [{ roleId: "captain" }, { roleId: "bartender", rateCents: 2400 }] },
];
const s = (id: string, employeeId: string | undefined, start: string, end: string, roleId = "captain", locationId = "alba-ny"): Shift =>
  employeeId === undefined ? { id, locationId, roleId, start, end } : { id, locationId, roleId, employeeId, start, end };

describe("schedule evaluation", () => {
  it("NY: flags spread of hours over 10 and adds one hour at minimum wage", () => {
    // Littler NY example: 10:00-14:00 and 16:00-21:00 -> 11h spread
    const r = evaluateSchedule({
      location: albaNY,
      weekStart: "2026-11-02",
      roles: foHRoles,
      employees,
      shifts: [s("a", "judith", "2026-11-02T10:00", "2026-11-02T14:00"), s("b", "judith", "2026-11-02T16:00", "2026-11-02T21:00")],
    });
    const f = r.flags.find((x) => x.kind === "SPREAD_OF_HOURS");
    expect(f).toMatchObject({ employeeId: "judith", spreadMinutes: 660, premiumCents: 1700 });
    expect(r.scheduledCents).toBe(9 * 2100 + 1700);
    expect(r.flags.some((x) => x.kind === "SPLIT_SHIFT")).toBe(false); // no split-shift premium in NY hospitality
  });

  it("NY: exactly 10h spread is not flagged", () => {
    const r = evaluateSchedule({
      location: albaNY, weekStart: "2026-11-02", roles: foHRoles, employees,
      shifts: [s("a", "judith", "2026-11-02T12:00", "2026-11-02T22:00")],
    });
    expect(r.flags.some((x) => x.kind === "SPREAD_OF_HOURS")).toBe(false);
  });

  it("CA: split shift premium tops the day up to (hours + 1) x local minimum wage", () => {
    // 9-1 and 5-9 at $18.50 in City of LA ($18.42 min): floor 9 x 18.42 = 165.78, earned 8 x 18.50 = 148.00
    const r = evaluateSchedule({
      location: albaLA, weekStart: "2026-11-02", roles: foHRoles,
      employees: [{ id: "alex", name: "Alex", roles: [{ roleId: "runner", rateCents: 1850 }] }],
      shifts: [
        s("a", "alex", "2026-11-02T09:00", "2026-11-02T13:00", "runner", "alba-la"),
        s("b", "alex", "2026-11-02T17:00", "2026-11-02T21:00", "runner", "alba-la"),
      ],
    });
    expect(r.flags.find((x) => x.kind === "SPLIT_SHIFT")).toMatchObject({ gapMinutes: 240, premiumCents: 1778 });
  });

  it("CA: no split-shift premium owed when pay already clears the floor", () => {
    const r = evaluateSchedule({
      location: albaLA, weekStart: "2026-11-02", roles: foHRoles, employees,
      shifts: [
        s("a", "judith", "2026-11-02T09:00", "2026-11-02T13:00", "captain", "alba-la"),
        s("b", "judith", "2026-11-02T17:00", "2026-11-02T21:00", "captain", "alba-la"),
      ],
    });
    expect(r.flags.find((x) => x.kind === "SPLIT_SHIFT")).toMatchObject({ premiumCents: 0, severity: "info" });
  });

  it("flags double-booking, roles not held, open slots, overtime and over-budget", () => {
    const shifts: Shift[] = [
      s("a", "kevin", "2026-11-03T16:00", "2026-11-04T00:00"),
      s("b", "kevin", "2026-11-03T23:00", "2026-11-04T02:00", "bartender"),
      s("c", "judith", "2026-11-04T16:00", "2026-11-05T00:00", "somm"),
      s("d", undefined, "2026-11-05T16:00", "2026-11-06T00:00"),
      ...[0, 1, 2, 3, 4, 5].map((i) => s(`j${i}`, "judith", `2026-11-0${2 + i}T08:00`, `2026-11-0${2 + i}T15:00`)),
    ];
    const r = evaluateSchedule({ location: albaNY, weekStart: "2026-11-02", roles: foHRoles, employees, shifts, budgetCents: 50_000 });
    const kinds = r.flags.map((f) => f.kind);
    expect(kinds).toContain("OVERLAP");
    expect(kinds).toContain("ROLE_NOT_HELD");
    expect(kinds).toContain("OPEN_SLOT");
    expect(kinds).toContain("OVERTIME");
    expect(kinds).toContain("OVER_BUDGET");
    const ot = r.flags.find((f) => f.kind === "OVERTIME");
    expect(ot).toMatchObject({ employeeId: "judith", overtimeMinutes: 10 * 60 }); // 42h + 8h somm = 50h
  });
});
