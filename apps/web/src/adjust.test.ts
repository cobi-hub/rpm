import { expect, it } from "vitest";
import { templateCost, type LaborTemplate } from "@rpm/core";
import { advise, applyChanges, pace } from "./adjust.js";

const t = {
  id: "t", locationId: "m", name: "T", dayparts: [{ id: "TUE", day: 1, label: "Tue", hours: 8, start: "16:00" }, { id: "FRI", day: 4, label: "Fri", hours: 8, start: "16:00" }],
  lines: [{ roleId: "captain", rateCents: 2000, headcount: { TUE: 4, FRI: 4 } }, { roleId: "host", rateCents: 2000, headcount: { TUE: 1, FRI: 1 } }],
} as unknown as LaborTemplate;
const usualCents = templateCost(t).hourlyCents; // $1,600
const base = { template: t, usualCents, costCents: usualCents, sales: 800_000, byDay: [0, 200_000, 0, 0, 600_000, 0, 0], pace: 1, target: 30 };

it("says nothing on a usual week inside the target", () => expect(advise(base)).toBeNull());
it("cuts from the day that costs most against its sales, and never the last person", () => {
  const a = advise({ ...base, pace: 0.8, sales: 640_000 })!;
  expect(a.why).toBe("slow");
  expect(a.list[0]).toMatchObject({ daypartId: "TUE", roleId: "captain", by: -1, cents: 16_000 });
  expect(a.list.every((x) => x.roleId !== "host")).toBe(true);
});
it("cuts when the week is over the target, even at the usual pace", () => {
  expect(advise({ ...base, target: 18 })).toMatchObject({ why: "target", list: [{ daypartId: "TUE" }] });
  expect(advise({ ...base, target: 0 })).toBeNull();
});
it("adds on a busy week, but not past the target", () => {
  expect(advise({ ...base, pace: 1.2, sales: 960_000 })).toMatchObject({ why: "busy", list: [{ daypartId: "FRI", by: 1 }, {}] });
  expect(advise({ ...base, pace: 1.2, sales: 960_000, target: 17 })).toBeNull();
});
it("doesn't bring up another one after a no", () => {
  const all = advise({ ...base, target: 18 })!.list.map((x) => x.key);
  expect(advise({ ...base, target: 18, skipped: all })).toBeNull();
});
it("doesn't bring up the same shift twice", () => {
  const a = advise({ ...base, target: 10, made: { "TUE|captain": -1 } })!;
  expect(a.list.map((x) => x.daypartId)).toEqual(["FRI"]);
});
it("changes one week's budget and stops at zero", () => {
  const c = applyChanges(t, { "TUE|captain": -1, "FRI|host": -3 });
  expect(c.lines[0]!.headcount).toMatchObject({ TUE: 3, FRI: 4 });
  expect(c.lines[1]!.headcount["FRI"]).toBe(0);
});
it("compares with the last four weeks", () => expect(pace({ weeks: { "2026-12-07": 100, "2026-12-14": 100, "2027-02-01": 900 } }, "2027-01-04", 80)).toBeCloseTo(0.8));
