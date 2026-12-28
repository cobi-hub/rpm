import { expect, it } from "vitest";
import type { AssignedShift } from "@rpm/core";
import { partTimes } from "./model.js";

const usual = { start: "16:00", end: "00:00" };
const startOf = (id: string) => (id === "FRI" || id === "SAT" ? "16:00" : "11:00");
const opener = (daypartId: string, from: string, to: string): AssignedShift => ({ id: "s", locationId: "main", roleId: "captain", employeeId: "a", daypartId, part: "open", start: `2027-01-08T${from}` as AssignedShift["start"], end: `2027-01-08T${to}` as AssignedShift["end"] });

it("brings openers in an hour early and keeps closers an hour late, for the same hours", () => {
  expect(partTimes("open", usual, startOf, [])).toEqual({ start: "15:00", end: "23:00" });
  expect(partTimes("close", usual, startOf, [])).toEqual({ start: "17:00", end: "01:00" });
  expect(partTimes(undefined, usual, startOf, [])).toEqual(usual);
});
it("copies the opener times already used this week, but not lunch times for dinner", () => {
  expect(partTimes("open", usual, startOf, [opener("FRI", "14:30", "22:00")])).toEqual({ start: "14:30", end: "22:00" });
  expect(partTimes("open", usual, startOf, [opener("LUNCH", "09:00", "15:00")])).toEqual({ start: "15:00", end: "23:00" });
});
