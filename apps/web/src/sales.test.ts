import { describe, expect, it } from "vitest";
import { explain, holidaysIn, periodOf, project, timeOfYear, type Sales } from "./sales.js";

const la: Sales = { weeks: {}, history: "alba-la" };

describe("projected sales", () => {
  it("knows the period", () => {
    expect(periodOf("2025-12-29")).toEqual({ year: 2026, period: 0 });
    expect(periodOf("2026-12-21")).toEqual({ year: 2026, period: 11 });
    expect(periodOf("2026-12-28")).toEqual({ year: 2027, period: 0 });
    expect(periodOf("2025-12-22")).toEqual({ year: 2025, period: 11 });
  });
  it("uses last year where it happened and the plan where it didn't", () => {
    expect(timeOfYear(la, "2026-12-21")?.cents).toBe(20_810_100);
    expect(timeOfYear(la, "2026-12-28")?.cents).toBe(16_000_000);
    expect(timeOfYear({ ...la, history: "alba-ny" }, "2026-12-21")?.cents).toBe(16_000_000);
    expect(timeOfYear({ weeks: { "2025-12-22": 500 } }, "2026-12-21")).toEqual({ cents: 500, from: "same week last year" });
  });
  it("follows how recent weeks ran, then the manager's adjustment", () => {
    const s: Sales = { ...la, weeks: { "2026-12-21": 22_891_110 } };
    expect(project(s, "2026-12-28")).toMatchObject({ cents: 17_600_000, trendWeeks: 1 });
    expect(project({ ...s, adjust: { "2026-12-28": -10 } }, "2026-12-28")?.cents).toBe(15_840_000);
  });
  it("averages recent weeks with no history, and says nothing with no sales", () => {
    expect(project({ weeks: { "2026-12-14": 10_000_000, "2026-12-21": 12_000_000 } }, "2026-12-28")?.cents).toBe(11_000_000);
    expect(project({ weeks: {} }, "2026-12-28")).toBeNull();
  });
  it("explains the forecast as a sum that adds up", () => {
    const s: Sales = { ...la, weeks: { "2026-06-01": 20_000_000, "2026-06-08": 22_000_000 }, adjust: { "2026-06-15": 10 } };
    const x = explain(s, "2026-06-15")!;
    expect(x.average).toBe(21_000_000);
    expect(Math.abs(x.average! * (1 + x.season!) * 1.1 - x.cents)).toBeLessThanOrEqual(5_000);
    expect(explain({ weeks: { "2026-06-08": 100_000_00 } }, "2026-06-15")).toMatchObject({ season: null, weeks: 1 });
  });
  it("puts holidays in the right week", () => {
    const names = (w: string) => holidaysIn(w).map((h) => `${h.date} ${h.name}`);
    expect(names("2026-12-28")).toEqual(["2026-12-31 New Year's Eve", "2027-01-01 New Year's Day"]);
    expect(names("2026-11-23")).toEqual(["2026-11-25 Night before Thanksgiving", "2026-11-26 Thanksgiving"]);
    expect(names("2027-03-22")).toEqual(["2027-03-28 Easter"]);
    expect(names("2027-05-31")).toEqual(["2027-05-31 Memorial Day"]);
  });
});
