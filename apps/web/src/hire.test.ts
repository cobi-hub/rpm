import { expect, it } from "vitest";
import { dateOf, weekdayOf, type LaborTemplate, type Location, type Weekday } from "@rpm/core";
import { asPerson, checkBy, current, firstDays, firstPayday, firstShifts, hiresIn, newCarmen, noticesFor, payOf, personIdOf, trialDays, type Hire } from "./hire.js";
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
const h: Hire = { ...newCarmen("es"), trial: { at: "2026-12-31T16:00", with: "Sam L." }, step: "interview" };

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
const nyc = { id: "here", name: "Here", jurisdiction: "US-NY-NYC", workweekStartsOn: "monday" } as Location;
it("works out the wireframe's pay notice in New York, and takes no tip credit in California", () => {
  expect(payOf(nyc, true, "2026-11-09", 1135)).toEqual({ min: 1700, least: 1135, credit: 565, overtime: 1985 });
  expect(payOf({ ...nyc, jurisdiction: "US-CA" }, true, "2026-11-09", 2100)).toMatchObject({ credit: 0, overtime: 3150 });
  expect(payOf({ ...nyc, jurisdiction: "US-CA" }, true, "2026-11-09", 0).least).toBe(1690);
});
it("has the wireframe's nine notices in New York City", () => expect(noticesFor("US-NY-NYC")).toHaveLength(9));
it("carries on a hire saved at a step that is gone", () => {
  expect(current({ ...h, step: "times" as never }).step).toBe("applied");
  expect(current({ ...h, step: "tried" as never }).step).toBe("interview");
});
it("gives a lunch only to someone who can work lunch", () => {
  const lunch = { ...plan, dayparts: plan.dayparts.map((d) => ({ ...d, start: "10:00" })) } as LaborTemplate;
  const got = firstShifts(h, { rateCents: 2250, firstDay: "2027-01-07", hours: 32 }, week, lunch, ids());
  expect(got.map((s) => dateOf(s.start))).toEqual(["2027-01-07"]);
});
