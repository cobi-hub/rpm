import { describe, expect, it } from "vitest";
import { byPosition, demoWeek, nightClosed, forgotClockOut, nightLeft, payrollText, type Demo } from "./demo.js";
import { houseFor } from "./model.js";

const week = "2026-12-21";
const house = (place: "nyc" | "la") => houseFor({ companyName: "", restaurant: "X", place, step: "done" });
describe("sample hours and tips", () => {
  it("splits every night's tips to the cent", () => {
    for (const method of ["points_x_hours", "hours", "points"] as const)
      for (const n of demoWeek(week, house("nyc"), { method }).nights) expect(n.shares.reduce((s, x) => s + x.totalCents, 0)).toBe(n.cardCents + n.cashCents);
  });
  it("keeps parties and lunch apart without losing a cent", () => {
    const d = demoWeek(week, house("la"), { events: true, meals: true });
    for (const n of d.nights) expect(n.shares.reduce((s, x) => s + x.totalCents, 0)).toBe(n.cardCents + n.cashCents);
    expect(d.nights[3]!.pools.map((p) => p.name)).toEqual(["Dinner", "Private party"]);
    expect(d.nights[3]!.shares.filter((s) => ["demo-sam", "demo-rui"].includes(s.employeeId)).reduce((n, s) => n + s.totalCents, 0)).toBe(64_000);
    expect(d.nights[5]!.pools.map((p) => [p.name, p.people])).toEqual([["Dinner", 8], ["Lunch", 1]]);
    expect(d.nights[5]!.shares.filter((s) => s.employeeId === "demo-lee")).toHaveLength(1);
    expect(d.nights[0]!.pools).toEqual([]);
  });
  it("pays people exactly what the week's total says, with every kind of pay in the payroll copy", () => {
    for (const place of ["nyc", "la"] as const) {
      const d = demoWeek(week, house(place), {});
      expect(d.people.reduce((n, p) => n + p.wagesCents, 0)).toBe(d.laborCents);
      for (const p of d.people) expect(p.hourlyCents + p.overtimeCents + p.extraCents + p.chargeCents).toBe(p.wagesCents);
      const [head, ...rows] = payrollText(d).split("\n").slice(1).map((r) => r.split("\t"));
      expect(head).toContain(d.extraName);
      for (const r of rows) expect(r.slice(3, -1).reduce((n, x) => n + Number(x), 0)).toBeCloseTo(Number(r.at(-1)), 5);
    }
  });
  it("pays a New York party's service charge as wages, never as tips", () => {
    const d = demoWeek(week, house("nyc"), {});
    expect(d.people.reduce((n, p) => n + p.chargeCents, 0)).toBe(64_000);
    expect(d.nights[3]!.cardCents).toBe(demoWeek(week, house("la"), {}).nights[3]!.cardCents - 64_000);
  });
  it("takes a manager out of the pool and shares their part with everyone else", () => {
    const d = demoWeek(week, house("nyc"), { done: { [`${week}:manager`]: "out" } });
    expect(d.people.find((p) => p.id === "demo-dev")!.tipsCents).toBe(0);
    for (const n of d.nights) expect(n.shares.reduce((s, x) => s + x.totalCents, 0)).toBe(n.cardCents + n.cashCents);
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
  it("treats a punch that ran until the clock reset as a missed clock-out, not twelve hours of work", () => {
    expect(forgotClockOut("2026-12-22T15:00", "2026-12-23T04:00")).toBe(true);
    expect(forgotClockOut("2026-12-22T10:00", "2026-12-23T01:00")).toBe(true);
    expect(forgotClockOut("2026-12-22T15:00", "2026-12-23T02:00")).toBe(false);
    const cam = (d: ReturnType<typeof demoWeek>) => d.people.find((p) => p.id === "demo-cam")!;
    const d = demoWeek(week, house("la"), {});
    expect(d.open.some((i) => i.personId === "demo-cam" && i.title === "Probably forgot to clock out")).toBe(true);
    expect(cam(d).worked).toBe(cam(d).scheduled);
    expect(cam(demoWeek(week, house("la"), { done: { [`${week}:cam`]: "2315" } })).worked).toBe(cam(d).scheduled + 15);
  });
  it("takes a typed clock-out, including after midnight, and pays for it", () => {
    const base = demoWeek(week, house("nyc"), {});
    const issue = base.issues.find((i) => i.timeAfter)!;
    const fixed = demoWeek(week, house("nyc"), { done: { [issue.id]: "0030" } });
    const of = (d: typeof base) => d.people.find((p) => p.id === issue.personId)!;
    expect(fixed.open.some((i) => i.id === issue.id)).toBe(false);
    expect(of(fixed).worked - of(base).worked).toBe(90);
  });
  it("adds the positions up to the week, and averages 40 hours of tips", () => {
    const d = demoWeek(week, house("nyc"), {});
    const all = byPosition(d);
    const sum = (f: (r: (typeof all)[number]) => number) => all.reduce((n, r) => n + f(r), 0);
    expect(sum((r) => r.tipsCents)).toBe(d.nights.reduce((n, x) => n + x.cardCents + x.cashCents, 0));
    expect(sum((r) => r.minutes)).toBe(d.workedMinutes);
    expect(sum((r) => r.wagesCents)).toBe(d.people.reduce((n, p) => n + p.wagesCents, 0));
    const host = all.find((r) => r.id === "host")!;
    expect(host.fullTips / 40).toBeCloseTo(host.tipsCents / (host.minutes / 60));
  });
  it("tips out support staff without losing a cent", () => {
    const own = demoWeek(week, house("nyc"), { direct: true });
    const out = demoWeek(week, house("nyc"), { direct: true, tipOut: true });
    const total = (d: typeof own) => d.nights.map((n) => n.shares.reduce((sum, s) => sum + s.totalCents, 0));
    expect(total(out)).toEqual(total(own));
    expect(out.nights.map((n) => n.shares)).not.toEqual(own.nights.map((n) => n.shares));
  });
  it("keeps each person's own tips when the house doesn't pool", () => {
    const d = demoWeek(week, house("nyc"), { direct: true });
    for (const n of d.nights) expect(n.shares.reduce((s, x) => s + x.totalCents, 0)).toBe(n.cardCents + n.cashCents);
    for (const x of d.nights.flatMap((n) => n.shares)) expect(x.totalCents > 0).toBe(["captain", "bartender", "somm"].includes(x.roleId));
    // Moving Ana's checks back takes them from Theo and nobody else.
    const ana = d.issues.find((i) => i.personId === "demo-ana")!;
    const fixed = demoWeek(week, house("nyc"), { direct: true, done: { [ana.id]: "add" } });
    const tips = (x: typeof d, id: string) => x.people.find((p) => p.id === id)!.tipsCents;
    expect(tips(fixed, "demo-ana") - tips(d, "demo-ana")).toBe(tips(d, "demo-theo") - tips(fixed, "demo-theo"));
    expect(tips(fixed, "demo-sam")).toBe(tips(d, "demo-sam"));
  });
});
