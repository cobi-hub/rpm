import { expect, it } from "vitest";
import { arrivals, sampleArrivals, timing, type Arrival } from "./timeliness.js";
import type { PersonFile } from "./Person.js";

const today = "2026-12-28";
const run = (...late: (number | null)[]): Arrival[] => late.map((l, i) => ({ date: `2026-12-${String(10 + i).padStart(2, "0")}`, late: l }));
const person = (x: Partial<PersonFile>) => ({ id: "a", name: "A", roles: [], availableDays: [], maxWeeklyHours: 40, active: true, ...x }) as unknown as PersonFile;

it("sorts people into on time, tardy and mostly tardy, by the last 30 days", () => {
  expect(timing(run(0, 0, 4), today)).toMatchObject({ standing: "ontime", streak: 3, late: 0 });
  expect(timing(run(0, 12, 0, 0), today)).toMatchObject({ standing: "tardy", streak: 2, late: 1, shifts: 4 });
  expect(timing(run(9, 0, 12, 5), today)).toMatchObject({ standing: "mostly", streak: 0, late: 3 });
  expect(timing([{ date: "2026-10-01", late: 20 }], today)).toBeNull();
});
it("lets a streak run back past the 30 days", () => {
  expect(timing([{ date: "2026-10-20", late: 0 }, ...run(0)], today)!.streak).toBe(2);
});
it("never makes up a clock-in for a real person, but counts what's in their file", () => {
  expect(sampleArrivals("a", today)).toEqual([]);
  expect(arrivals(person({}), today)).toEqual([]);
  const p = person({ records: [{ id: "1", kind: "attendance", what: "Late", date: "2026-12-20" }, { id: "2", kind: "attendance", what: "Called out, excused", date: "2026-12-21" }] });
  expect(arrivals(p, today)).toEqual([{ date: "2026-12-20", late: null }]);
});
