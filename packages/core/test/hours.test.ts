import { describe, expect, it } from "vitest";
import { JURISDICTIONS, computeEmployeeWeek, type Shift } from "../src/index.js";

const WEEK = "2026-11-02"; // Monday
const day = (i: number) => `2026-11-0${2 + i}`;
const shift = (i: number, start: string, end: string, extra: Partial<Shift> = {}): Shift => ({
  id: `s${i}-${start}`,
  locationId: "x",
  roleId: "captain",
  employeeId: "e1",
  start: `${day(i)}T${start}`,
  end: end < start ? `${day(i + 1)}T${end}` : `${day(i)}T${end}`,
  ...extra,
});
const flat = (rate: number) => () => rate;

describe("overtime — New York (weekly only)", () => {
  const rules = JURISDICTIONS["US-NY-NYC"].overtime;

  it("45 hours = 40 regular + 5 OT", () => {
    const shifts = [0, 1, 2, 3, 4].map((i) => shift(i, "12:00", "21:00"));
    const w = computeEmployeeWeek({ employeeId: "e1", weekStart: WEEK, shifts, rules, rateFor: flat(2000) });
    expect(w.regularMinutes).toBe(40 * 60);
    expect(w.overtimeMinutes).toBe(5 * 60);
    expect(w.totalCents).toBe(45 * 2000 + 5 * 1000);
  });

  it("a 12-hour day is not daily overtime in NY", () => {
    const w = computeEmployeeWeek({ employeeId: "e1", weekStart: WEEK, shifts: [shift(0, "10:00", "22:00")], rules, rateFor: flat(2000) });
    expect(w.overtimeMinutes).toBe(0);
  });
});

describe("overtime — California (daily, weekly, seventh day)", () => {
  const rules = JURISDICTIONS["US-CA"].overtime;

  it("10-hour day = 8 regular + 2 OT", () => {
    const w = computeEmployeeWeek({ employeeId: "e1", weekStart: WEEK, shifts: [shift(0, "12:00", "22:00")], rules, rateFor: flat(2000) });
    expect([w.regularMinutes, w.overtimeMinutes, w.doubleTimeMinutes]).toEqual([480, 120, 0]);
  });

  it("13-hour day = 8 regular + 4 OT + 1 DT", () => {
    const w = computeEmployeeWeek({ employeeId: "e1", weekStart: WEEK, shifts: [shift(0, "10:00", "23:00")], rules, rateFor: flat(2000) });
    expect([w.regularMinutes, w.overtimeMinutes, w.doubleTimeMinutes]).toEqual([480, 240, 60]);
    expect(w.totalCents).toBe(13 * 2000 + 4 * 1000 + 1 * 2000);
  });

  it("five 9-hour days: daily OT does not double count toward the weekly 40", () => {
    const shifts = [0, 1, 2, 3, 4].map((i) => shift(i, "12:00", "21:00"));
    const w = computeEmployeeWeek({ employeeId: "e1", weekStart: WEEK, shifts, rules, rateFor: flat(2000) });
    expect(w.regularMinutes).toBe(40 * 60);
    expect(w.overtimeMinutes).toBe(5 * 60);
  });

  it("six 8-hour days: hours 41-48 are weekly OT", () => {
    const shifts = [0, 1, 2, 3, 4, 5].map((i) => shift(i, "14:00", "22:00"));
    const w = computeEmployeeWeek({ employeeId: "e1", weekStart: WEEK, shifts, rules, rateFor: flat(2000) });
    expect(w.regularMinutes).toBe(40 * 60);
    expect(w.overtimeMinutes).toBe(8 * 60);
  });

  it("seventh consecutive day: first 8h at 1.5x, beyond 8 at 2x", () => {
    const shifts = [0, 1, 2, 3, 4].map((i) => shift(i, "14:00", "21:00")); // 35h
    shifts.push(shift(5, "14:00", "19:00")); // 5h -> 40h
    shifts.push(shift(6, "10:00", "20:00")); // 10h on day 7
    const w = computeEmployeeWeek({ employeeId: "e1", weekStart: WEEK, shifts, rules, rateFor: flat(2000) });
    expect(w.days[6]).toMatchObject({ regularMinutes: 0, overtimeMinutes: 480, doubleTimeMinutes: 120 });
  });

  it("blended regular rate across two roles", () => {
    const shifts = [
      shift(0, "14:00", "22:00", { roleId: "captain" }),
      shift(1, "14:00", "22:00", { roleId: "captain" }),
      shift(2, "14:00", "22:00", { roleId: "captain" }),
      shift(3, "14:00", "22:00", { roleId: "captain" }),
      shift(4, "14:00", "22:00", { roleId: "bartender" }),
      shift(5, "14:00", "22:00", { roleId: "bartender" }),
    ];
    const rate = (s: Shift) => (s.roleId === "captain" ? 2100 : 3000);
    const w = computeEmployeeWeek({ employeeId: "e1", weekStart: WEEK, shifts, rules, rateFor: rate });
    const straight = 32 * 2100 + 16 * 3000;
    expect(w.straightTimeCents).toBe(straight);
    expect(w.regularRateCents).toBeCloseTo(straight / 48, 6);
    expect(w.premiumCents).toBe(Math.round(8 * (straight / 48) * 0.5));
  });

  it("rejects shifts outside the workweek", () => {
    expect(() =>
      computeEmployeeWeek({ employeeId: "e1", weekStart: "2026-11-09", shifts: [shift(0, "12:00", "20:00")], rules, rateFor: flat(2000) }),
    ).toThrow(/outside the workweek/);
  });
});
