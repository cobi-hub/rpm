import { expect, it } from "vitest";
import { openSlots, type AssignedShift, type LaborTemplate } from "@rpm/core";
import { couldMove, eventsIn, staffOn, staffTimes } from "./events.js";
import { carryOver } from "./model.js";

const week = "2026-12-28";
const [dinner] = eventsIn(week);
const template = { id: "t", locationId: "main", name: "T", dayparts: [{ id: "WED", label: "Wed", day: 2, hours: 8, start: "16:00" }], lines: [{ roleId: "captain", rateCents: 2000, headcount: { WED: 1 } }] } as unknown as LaborTemplate;
const shift: AssignedShift = { id: "s", employeeId: "a", locationId: "main", roleId: "captain", daypartId: "WED", start: `${dinner!.date}T16:00`, end: `2026-12-31T00:00` } as AssignedShift;

it("has staff in before the guests and out after them", () => {
  expect(staffTimes(dinner!)).toEqual({ start: "17:30", end: "22:30" });
  expect(staffTimes({ ...dinner!, end: "23:45" }).end).toBe("00:15");
});
it("counts someone on an event as extra, so the floor slot opens up", () => {
  expect(openSlots(template, week, [shift])).toHaveLength(0);
  expect(couldMove(dinner!, [shift])).toHaveLength(1);
  const moved = { ...shift, event: dinner!.id };
  expect(openSlots(template, week, [moved])).toHaveLength(1);
  expect(staffOn(dinner!, [moved])).toHaveLength(1);
  expect(couldMove(dinner!, [moved])).toHaveLength(0);
});
it("doesn't carry an event into next week", () => {
  const staff = [{ id: "a", active: true }] as never;
  expect(carryOver({ shifts: [{ ...shift, event: dinner!.id }] } as never, staff, () => "n")[0]).not.toHaveProperty("event");
});
