import { describe, expect, it } from "vitest";
import { asDays, banks, isManager, legalHours, yearStart } from "./leave.js";
import type { PersonFile } from "./Person.js";

const p = (x: Partial<PersonFile> = {}): PersonFile => ({ id: "a", name: "A", active: true, maxWeeklyHours: 40, availableDays: [], roles: [], ...x });
const off = (group: string, date: string, hours: number) => ({ id: date, kind: "leave" as const, what: "Off", date, group, hours });

describe("time off", () => {
  it("banks what each place requires", () => {
    expect(legalHours("US-NY-NYC", false, 30)).toMatchObject({ sick: 40, unpaid: 32 });
    expect(legalHours("US-NY-REST", false, 100)).toMatchObject({ sick: 56, unpaid: 0 });
    expect(legalHours("US-CA", true, 30).sick).toBe(48);
    expect(legalHours("US-CA", false, 30).sick).toBe(40);
  });
  it("counts down only this year's days, from the right kind", () => {
    const who = p({ started: "2025-03-10", records: [off("sick", "2026-05-01", 8), off("sick", "2025-12-30", 8), off("unpaid", "2026-06-01", 4)] });
    expect(banks(who, false, "US-NY-NYC", false, 30, "2026-12-27").map((b) => [b.id, b.hours - b.used])).toEqual([["sick", 32], ["unpaid", 28]]);
  });
  it("starts the year on the anniversary in California, and waits for the 90th day", () => {
    expect(yearStart("US-CA", "2025-03-10", "2026-03-09")).toBe("2025-03-10");
    expect(yearStart("US-CA", "2025-03-10", "2026-03-10")).toBe("2026-03-10");
    expect(banks(p({ started: "2026-12-01" }), false, "US-CA", true, 30, "2026-12-27")[0]!.from).toBe("2027-02-28");
    expect(banks(p({ started: "2026-01-01" }), false, "US-CA", true, 30, "2026-12-27")[0]!.from).toBeUndefined();
  });
  it("only gives typed days to managers", () => {
    expect([isManager(p(), ["Floor Manager"]), isManager(p(), ["Captain"]), isManager(p({ manager: true }), ["Captain"])]).toEqual([true, false, true]);
    expect(banks(p({ daysGiven: 15 }), true, "US-NY-REST", false, 30, "2026-12-27")[0]).toMatchObject({ id: "given", hours: 120 });
    expect(banks(p(), true, "US-NY-REST", false, 30, "2026-12-27").map((b) => b.id)).toEqual(["sick"]);
    expect([asDays(8), asDays(36), asDays(0)]).toEqual(["1 day", "4.5 days", "0 days"]);
  });
});
