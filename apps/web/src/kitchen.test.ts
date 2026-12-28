import { afterAll, expect, it } from "vitest";
import { autoFill, templateCost } from "@rpm/core";
import { roomDay } from "./events.js";
import { KITCHEN, KITCHEN_TEAM, withKitchen } from "./kitchen.js";
import { DEFAULT_POSITIONS, EMPTY_WEEK, WORKBOOK, houseFor, viewWeek } from "./model.js";
import { averageRates, fitTemplate, openShifts, setPositions } from "./positions.js";
import { SAMPLE_TEAM } from "./sample.js";

const week = "2027-01-04";
const house = houseFor({ companyName: "", restaurant: "T", place: "nyc", step: "done" });
const staff = [...SAMPLE_TEAM, ...KITCHEN_TEAM];
setPositions([...DEFAULT_POSITIONS, ...KITCHEN]);
afterAll(() => setPositions(DEFAULT_POSITIONS));

it("matches the workbook's kitchen: $15,784 of cooks and dishwashers plus $1,640 of shift leaders", () => {
  const base = openShifts(WORKBOOK.current);
  const both = withKitchen(base);
  // The workbook lists the two weekend day dishwashers at 6 hours but costs them at 8, which is $88 more.
  expect(templateCost(both).hourlyCents - templateCost(base).hourlyCents).toBe(1_578_400 + 164_000 - 8_800);
  expect(templateCost(fitTemplate(both, averageRates(KITCHEN_TEAM))).hourlyCents).toBe(templateCost(both).hourlyCents);
  expect(withKitchen(both)).toEqual(both);
});
it("has enough made-up people to fill the week without overtime or a warning", () => {
  const t = fitTemplate(withKitchen(openShifts(WORKBOOK.current)));
  let n = 0;
  const v = viewWeek(house, week, EMPTY_WEEK, t, staff);
  const r = autoFill(v.ctx, [], () => `s${n++}`);
  expect(r.unfilled).toBe(0);
  const done = viewWeek(house, week, { ...EMPTY_WEEK, shifts: r.shifts }, t, staff);
  expect(done.fixes.filter((f) => f.kind !== "event" && f.kind !== "over")).toEqual([]);
});
it("gives a flagged dining room a place every day, and puts the events in it", () => {
  const room = { id: "r", name: "Garden", staff: true };
  const v = viewWeek(house, week, EMPTY_WEEK, withKitchen(openShifts(WORKBOOK.current)), staff, [], 10, [room]);
  expect(v.events.map((e) => e.room)).toEqual(["Garden", "Garden"]);
  expect(v.places).toHaveLength(7);
  expect(v.places).toContainEqual(roomDay(room, week, 0, { start: "16:00", end: "00:00" }));
  expect(viewWeek(house, week, EMPTY_WEEK, v.ctx.template, staff, [], 10, [{ ...room, staff: false }]).places).toHaveLength(2);
});
