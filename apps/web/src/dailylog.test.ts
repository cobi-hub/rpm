import { expect, it } from "vitest";
import { asEmail, dayFigures, NO_NOTES, openingDay, stillBroken, weatherOn, written } from "./dailylog.js";

const sales = { weeks: { "2026-12-21": 14_000_000 } };
it("makes the same figures for a day every time, that add up to about the week", () => {
  const days = Array.from({ length: 7 }, (_, i) => dayFigures(`2026-12-${21 + i}`, sales)!);
  expect(days[3]).toEqual(dayFigures("2026-12-24", sales));
  const total = days.reduce((n, d) => n + d.sales, 0);
  expect(total / 14_000_000).toBeGreaterThan(0.93);
  expect(total / 14_000_000).toBeLessThan(1.07);
  expect(days.every((d) => d.labor / d.sales > 0.25 && d.labor / d.sales < 0.34 && d.tasks <= 100)).toBe(true);
  expect(dayFigures("2026-12-24", { weeks: {} })).toBeNull();
});
it("opens on last night until the afternoon", () => {
  expect(openingDay("2026-12-28", 7)).toBe("2026-12-27");
  expect(openingDay("2026-12-28", 17)).toBe("2026-12-28");
});
it("keeps something broken on the list until it's marked fixed", () => {
  const logs = { "2026-12-26": { ...NO_NOTES, broke: "Ice machine" }, "2026-12-27": { ...NO_NOTES, broke: "Restroom light", fixed: true }, "2026-12-20": { ...NO_NOTES, broke: "Oven door" }, "2026-12-19": { ...NO_NOTES, recap: "Quiet" } };
  expect(stillBroken(logs, "2026-12-28").map((x) => x.what)).toEqual(["Ice machine", "Oven door"]);
  expect(written(NO_NOTES)).toBe(false);
});
it("writes the email in the managers' own order, leaving out what's empty", () => {
  expect(asEmail({ ...NO_NOTES, recap: "Steady night.", other: "One call-out.", by: "Pat" })).toBe("RECAP\nSteady night.\n\nALSO OF NOTE\nOne call-out.\n\nPat");
});
it("shows this week's weather as forecast", () => {
  expect(weatherOn("2026-12-28", "2026-12-28").high).toBe(58);
  expect(weatherOn("2026-12-22", "2026-12-28")).toEqual(weatherOn("2026-12-22", "2026-12-28"));
});
