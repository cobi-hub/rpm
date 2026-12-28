import { describe, expect, it } from "vitest";
import type { StaffMember } from "@rpm/core";
import { can, levelOf, levelsHere } from "./access.js";
import { HOUSE_RULES, pastLimits, swapProblems, swapWaits, type Swap } from "./houserules.js";
import type { PersonFile } from "./Person.js";
import { salesLines } from "./SalesStrip.js";
import { EVERYONE, changeable, focusName, holdsIn, inFocus } from "./sides.js";

const swap: Swap = { who: "Kai S.", from: "Rui C.", when: "Saturday", samePosition: true, overtimeHours: 0, restHours: 14 };

describe("house rules", () => {
  it("lets a like for like swap through with no overtime, and stops the rest", () => {
    expect(swapWaits(HOUSE_RULES, swap)).toBe(false);
    expect(swapWaits(HOUSE_RULES, { ...swap, overtimeHours: 3 })).toBe(true);
    expect(swapWaits(HOUSE_RULES, { ...swap, samePosition: false })).toBe(true);
    expect(swapWaits({ ...HOUSE_RULES, swapAlone: false }, swap)).toBe(true);
    expect(swapProblems({ ...HOUSE_RULES, swapNoOvertime: false }, { ...swap, overtimeHours: 3 })).toEqual([]);
  });
  it("asks only when a schedule is past a limit", () => {
    expect(pastLimits(HOUSE_RULES, { overCents: 50000, overtimeMinutes: 300 })).toEqual([]);
    expect(pastLimits(HOUSE_RULES, { overCents: 60000, overtimeMinutes: 360 })).toEqual(["$600 over budget", "6 hours of overtime"]);
    expect(pastLimits({ ...HOUSE_RULES, overBudgetCents: null, overtimeHours: null }, { overCents: 9e6, overtimeMinutes: 9000 })).toEqual([]);
  });
});

describe("who runs the restaurant", () => {
  const chef = { id: "c", name: "C", active: true, maxWeeklyHours: 50, availableDays: [], roles: [{ roleId: "chef" }] } as unknown as PersonFile;
  it("gives a chef what a general manager gets only where the chef runs it", () => {
    expect(levelOf({ lead: "chef" }, chef, ["Chef"])).toBe("gm");
    expect(levelOf({}, chef, ["Chef"])).not.toBe("gm");
  });
  it("sends everything to the owner when nobody else runs it", () => {
    expect(levelsHere({ lead: "none" })).not.toContain("gm");
    expect(can({ lead: "none" }, "owner", "inRaises") && can({ lead: "none" }, "owner", "inPayroll")).toBe(true);
  });
});

describe("front and back of house", () => {
  const p = { roles: [{ roleId: "captain" }] } as unknown as StaffMember;
  it("narrows by side and by position", () => {
    expect(holdsIn(p, EVERYONE)).toBe(true);
    expect(holdsIn(p, { side: "BOH", roles: [] })).toBe(false);
    expect(inFocus("captain", { side: "FOH", roles: ["captain"] })).toBe(true);
    expect(inFocus("runner", { side: "FOH", roles: ["captain"] })).toBe(false);
    expect(focusName({ side: "BOH", roles: [] })).toBe("Back of house");
  });
  it("never offers changes to a side someone can only look at", () => {
    expect(changeable(EVERYONE, ["BOH"])).toEqual({ side: "BOH", roles: [] });
    expect(changeable({ side: "FOH", roles: ["captain"] }, ["BOH"])).toBeNull();
    expect(changeable(EVERYONE, ["FOH", "BOH"])).toEqual(EVERYONE);
  });
});

it("puts a full week of dollars and covers under the days", () => {
  const lines = salesLines({ weeks: { "2026-12-21": 12_000_000, "2025-12-29": 10_000_000 } }, "2026-12-28");
  expect(lines.map((l) => [l.cents.length, l.covers.length])).toEqual([[7, 7], [7, 7]]);
  expect(lines[0]!.cents.reduce((a, b) => a + b, 0)).toBe(10_000_000);
});
