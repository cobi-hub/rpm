import { describe, expect, it } from "vitest";
import { demoWeek, nightClosed, nightLeft, type Demo } from "./demo.js";
import { houseFor } from "./model.js";

const week = "2026-12-21";
const house = (place: "nyc" | "la") => houseFor({ companyName: "", restaurant: "X", place, step: "done" });
describe("sample hours and tips", () => {
  it("splits every night's tips to the cent", () => {
    for (const method of ["points_x_hours", "hours", "points"] as const)
      for (const n of demoWeek(week, house("nyc"), { method }).nights) expect(n.shares.reduce((s, x) => s + x.totalCents, 0)).toBe(n.cardCents + n.cashCents);
  });
  it("clears every issue in both states, and adds the missing person to the pool", () => {
    for (const place of ["nyc", "la"] as const) {
      let demo: Demo = {};
      expect(demoWeek(week, house(place), demo).nights[2]!.shares.some((s) => s.employeeId === "demo-ana")).toBe(false);
      for (let i = 0; i < 3; i++) for (const x of demoWeek(week, house(place), demo).open) demo = { done: { ...demo.done, [x.id]: x.options[0]!.value } };
      const d = demoWeek(week, house(place), demo);
      expect(d.open).toEqual([]);
      expect(d.nights[2]!.shares.some((s) => s.employeeId === "demo-ana")).toBe(true);
    }
  });
});

describe("closing a night", () => {
  const nyc = house("nyc");
  it("can't be locked while something is open, and opens again if an answer is taken back", () => {
    const first = demoWeek(week, nyc, {});
    const night = first.nights.find((n) => nightLeft(first, n.date).length)!;
    const lock = { [`${night.date}:locked`]: "yes" };
    expect(nightClosed(first, { done: lock }, night.date)).toBe(false);
    const done = { ...lock, ...Object.fromEntries(nightLeft(first, night.date).map((i) => [i.id, i.options[0]!.value])) };
    expect(nightClosed(demoWeek(week, nyc, { done }), { done }, night.date)).toBe(true);
  });
});
