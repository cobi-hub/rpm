import { expect, it } from "vitest";
import { byQuarter, enough, ownStays, sampleStays, stayed, type Stay } from "./retention.js";
import type { PersonFile } from "./Person.js";

const today = "2026-12-28";
const s = (hired: string, left?: string): Stay => ({ roleId: "host", hired, ...(left ? { left } : {}) });

it("counts who was still here at each mark, and leaves out anyone hired too recently", () => {
  const list = [s("2025-06-01"), s("2025-06-01", "2025-06-20"), s("2025-06-01", "2025-08-01"), s("2026-12-10"), s("2026-12-10", "2026-12-15")];
  expect(stayed(list, 30, today)).toEqual({ counted: 3, stayed: 2, percent: 67 });
  expect(stayed(list, 90, today)).toEqual({ counted: 3, stayed: 1, percent: 33 });
  expect(stayed([s("2026-12-10")], 30, today).percent).toBeNull();
});
it("counts someone who left on the day itself as having made it", () => {
  expect(stayed([s("2026-01-01", "2026-01-31")], 30, today).stayed).toBe(1);
  expect(stayed([s("2026-01-01", "2026-01-30")], 30, today).stayed).toBe(0);
});
it("groups by the quarter people were hired in", () => {
  const q = byQuarter([s("2026-01-15"), s("2026-03-31", "2026-04-05"), s("2026-11-01")], 90, today);
  expect(q).toHaveLength(8);
  expect(q[4]).toMatchObject({ label: "Jan to Mar", year: "2026", hired: 2, percent: 50 });
  expect(q[7]).toMatchObject({ label: "Oct to Dec", hired: 1, percent: null });
});
it("uses the team's own dates only once someone's last day is on file", () => {
  const p = (x: Partial<PersonFile>) => ({ id: "a", name: "A", roles: [{ roleId: "host", rateCents: 2000 }], availableDays: [], maxWeeklyHours: 40, active: true, ...x }) as unknown as PersonFile;
  const here = Array.from({ length: 10 }, () => p({ started: "2026-01-01" }));
  expect(enough(ownStays(here))).toBe(false);
  expect(enough(ownStays([...here, p({ started: "2026-01-01", active: false, left: "2026-02-01" })]))).toBe(true);
  expect(ownStays([p({ started: "2026-01-01", active: false }), p({})])).toEqual([]);
});
it("makes the same sample every time, with nobody leaving in the future", () => {
  const a = sampleStays(["host", "server"], today);
  expect(a).toEqual(sampleStays(["host", "server"], today));
  expect(a.every((x) => x.hired <= today && (!x.left || (x.left >= x.hired && x.left <= today)))).toBe(true);
});
