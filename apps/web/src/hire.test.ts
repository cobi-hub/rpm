import { expect, it } from "vitest";
import { dateOf, weekdayOf, type LaborTemplate, type Weekday } from "@rpm/core";
import { asPerson, checkBy, firstDays, firstPayday, firstShifts, hiresIn, newCarmen, personIdOf, trialDays, type Hire } from "./hire.js";
import type { Week } from "./model.js";

const today = "2026-12-28"; // a Monday
const plan = {
  id: "plan",
  name: "Plan",
  locationId: "here",
  dayparts: [2, 3, 4, 5].map((day) => ({ id: `d${day}`, day: day as Weekday, label: "Dinner", hours: 7, start: "16:00" })),
  lines: [{ roleId: "runner", rateCents: 2250, headcount: { d4: 1 } }],
} as LaborTemplate;
const week = { shifts: [], status: "draft" } as unknown as Week;
const ids = () => { let n = 0; return () => `s${++n}`; };
const h: Hire = { ...newCarmen("es"), trial: { at: "2026-12-31T16:00", with: "Sam L." }, step: "tried" };

it("lists the person in the story only once they apply", () => {
  expect(hiresIn(undefined, today).some((x) => x.id === "carmen")).toBe(false);
  expect(hiresIn({ carmen: h }, today)[0]!.id).toBe("carmen");
});
it("offers only days they can work, and first days the restaurant is open", () => {
  for (const d of trialDays(h, today)) expect(h.days).toContain(weekdayOf(d));
  expect(firstDays(h, today, plan)).toEqual(["2027-01-07", "2027-01-08", "2027-01-09"]);
});
it("always gives them a shift on the first day, open slot or not", () => {
  for (const firstDay of ["2027-01-07", "2027-01-08"] as const) {
    const got = firstShifts(h, { rateCents: 2250, firstDay, hours: 32 }, week, plan, ids());
    expect(got.some((s) => dateOf(s.start) === firstDay)).toBe(true);
    expect(got.every((s) => s.employeeId === personIdOf(h) && s.roleId === "runner")).toBe(true);
    expect(new Set(got.map((s) => dateOf(s.start))).size).toBe(got.length);
  }
});
it("adds one shift to a week that is already set, and none when the restaurant is closed", () => {
  const offer = { rateCents: 2250, firstDay: "2027-01-07", hours: 40 } as const;
  expect(firstShifts(h, offer, { ...week, status: "set" } as Week, plan, ids())).toHaveLength(1);
  expect(firstShifts(h, { ...offer, firstDay: "2027-01-04" }, week, plan, ids())).toEqual([]);
});
it("becomes a team member at the pay in the offer, reading the language they chose", () => {
  const p = asPerson(h, { rateCents: 2250, firstDay: "2027-01-07", hours: 32 }, today);
  expect(p).toMatchObject({ roles: [{ roleId: "runner", rateCents: 2250 }], preferredLanguage: "es", started: "2027-01-07", active: true });
});
it("counts business days for the I-9 and pays the Friday after the work week", () => {
  expect(checkBy("2027-01-07")).toBe("2027-01-12");
  expect(firstPayday("2027-01-07")).toBe("2027-01-15");
});
