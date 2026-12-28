import { describe, expect, it } from "vitest";
import { evaluateSchedule, jurisdictionOn, type Location, type Role, type Shift } from "../src/index.js";

// Worked examples from the rules document, with the guide's own numbers.
const WEEK = "2026-12-07";
const nyc: Location = { id: "n", name: "N", jurisdiction: "US-NY-NYC", workweekStartsOn: "monday" };
const ca: Location = { ...nyc, jurisdiction: "US-CA" };
const roles: Role[] = [{ id: "captain", name: "Captain", department: "FOH", defaultRateCents: 1135, tipEligible: true }, { id: "cook", name: "Cook", department: "BOH", defaultRateCents: 1700, tipEligible: false }];
const shift = (day: number, from: string, to: string, more: Partial<Shift> = {}): Shift => ({ id: `${day}${from}`, locationId: "n", roleId: "captain", employeeId: "e", start: `2026-12-${String(7 + day).padStart(2, "0")}T${from}`, end: `2026-12-${String(7 + day).padStart(2, "0")}T${to}`, ...more });
const run = (location: Location, shifts: Shift[], other = 0) => evaluateSchedule({ location, weekStart: WEEK, shifts, roles, employees: [], otherWagesCents: { e: other } });

describe("New York regular rate", () => {
  it("counts the tip credit in tipped overtime: 43 hours at $11.35 is $513.55", () => {
    const e = run(nyc, [0, 1, 2, 3].map((d) => shift(d, "13:00", "22:00")).concat(shift(4, "13:00", "20:00")));
    expect(e.byEmployee[0]).toMatchObject({ workedMinutes: 43 * 60, regularRateCents: 1700, premiumCents: 2550, totalCents: 51_355 });
  });
  it("takes no credit from people who aren't tipped, or who are paid the minimum anyway", () => {
    expect(run(nyc, [shift(0, "13:00", "21:00", { roleId: "cook", rateCents: 1500 })]).byEmployee[0]!.tipCreditCents).toBe(0);
    expect(run(nyc, [shift(0, "13:00", "21:00", { rateCents: 2100 })]).byEmployee[0]!.tipCreditCents).toBe(0);
    expect(run(ca, [shift(0, "13:00", "21:00", { rateCents: 1500 })]).byEmployee[0]!.tipCreditCents).toBe(0);
  });
  it("blends two rates: 23.5 hours at $17 and 25.5 at $19", () => {
    const at = (rateCents: number) => ({ roleId: "cook", rateCents });
    const e = run(nyc, [shift(0, "12:00", "20:00", at(1700)), shift(1, "12:00", "20:00", at(1700)), shift(2, "12:00", "19:30", at(1700)), shift(3, "12:00", "20:30", at(1900)), shift(4, "12:00", "20:30", at(1900)), shift(5, "12:00", "20:30", at(1900))]);
    expect(e.byEmployee[0]!.totalCents / 100).toBeCloseTo(965.18, 1);
  });
  it("raises the overtime rate with a service charge paid as wages: 45 hours at $20 and $700", () => {
    const e = run(nyc, [0, 1, 2, 3, 4].map((d) => shift(d, "13:00", "22:00", { rateCents: 2000 })), 70_000);
    expect(e.byEmployee[0]!.totalCents).toBe(168_889);
  });
  it("adds spread of hours to the person, outside the regular rate", () => {
    const e = run(nyc, [shift(0, "10:00", "14:00", { rateCents: 3000 }), shift(0, "16:00", "21:00", { rateCents: 3000 })]);
    expect(e.byEmployee[0]!.totalCents).toBe(27_000);
    expect(e.extraPayCents).toEqual({ e: 1700 });
    expect(run(nyc, [shift(0, "12:00", "22:00")]).extraPayCents).toEqual({});
  });
});

describe("rates by date", () => {
  it("moves California to $17.40 on January 1, 2027 and leaves New York alone", () => {
    expect(jurisdictionOn("US-CA", "2026-12-31").minimumWageCents).toBe(1690);
    expect(jurisdictionOn("US-CA", "2027-01-01").minimumWageCents).toBe(1740);
    expect(jurisdictionOn("US-NY-NYC", "2027-01-01").minimumWageCents).toBe(1700);
  });
});
