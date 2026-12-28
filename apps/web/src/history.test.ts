import { expect, it } from "vitest";
import { byDay } from "./DayAhead.js";
import { othersPay, reliability, samplePay, sinceRaise } from "./history.js";
import type { PersonFile } from "./Person.js";

const p = (id: string, x: Partial<PersonFile> = {}): PersonFile => ({ id, name: id, roles: [{ roleId: "captain", rateCents: 2100 }], availableDays: [0], maxWeeklyHours: 40, active: true, ...x });
const today = "2026-12-28";
it("counts months from the last pay change, or the start", () => {
  expect(sinceRaise(p("a"), today)).toBeNull();
  expect(sinceRaise(p("a", { started: "2024-07-15" }), today)).toBe(29);
  expect(sinceRaise(p("a", { started: "2024-07-15", records: [{ id: "1", kind: "pay", what: "x", date: "2025-10-01" }] }), today)).toBe(14);
});
it("compares only with others in the position, and never counts excused days", () => {
  const me = p("a", { records: ["Late", "Called out, excused", "Called out, no excuse"].map((what) => ({ id: what, kind: "attendance", what, date: "2026-12-01" })) });
  const team = [me, p("b", { roles: [{ roleId: "captain", rateCents: 2300 }] }), p("c", { roles: [{ roleId: "host", rateCents: 9900 }] }), p("d", { active: false, roles: [{ roleId: "captain", rateCents: 9900 }] })];
  expect(othersPay(me, team)).toEqual({ cents: 2300, count: 1 });
  expect(reliability(me, team, today)).toEqual({ own: 2, others: 0 });
});
it("makes up pay only for the made-up team", () => {
  expect(samplePay(p("juan"))).toBeNull();
  expect(samplePay(p("sample-anar", { name: "Real Person" }))).toBeNull();
  expect(samplePay(p("sample-anar", { name: "Ana R." }))).toHaveLength(3);
});
it("splits a week's projection by day without losing any", () => {
  expect(byDay(12_345_600).reduce((a, b) => a + b, 0)).toBe(12_345_600);
});
