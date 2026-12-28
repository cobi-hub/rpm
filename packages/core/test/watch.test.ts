import { describe, expect, it } from "vitest";
import { addDays, albaLAFohCurrent, albaLA, autoFill, bestWatchFix, foHRoles, rankCandidates, watchWeek, type AssignedShift, type StaffMember, type StaffingContext } from "../src/index.js";

const WEEK = "2026-12-28";
const person = (id: string, roles = ["captain"], extra: Partial<StaffMember> = {}): StaffMember => ({ id, name: id, roles: roles.map((roleId) => ({ roleId })), availableDays: [0, 1, 2, 3, 4, 5, 6], maxWeeklyHours: 40, active: true, ...extra });
const ctx = (staff: StaffMember[], extra: Partial<StaffingContext> = {}): StaffingContext => ({ location: { ...albaLA, jurisdiction: "US-NY-NYC" }, weekStart: WEEK, roles: foHRoles, staff, template: albaLAFohCurrent, ...extra });
/** Day 0 is Monday. An end at or before the start is the next morning. */
const on = (employeeId: string, day: number, start: string, end: string, roleId = "captain"): AssignedShift => {
  const d = addDays(WEEK, day);
  return { id: `${employeeId}${day}${start}`, locationId: albaLA.id, daypartId: "MON", roleId, employeeId, start: `${d}T${start}`, end: `${end <= start ? addDays(d, 1) : d}T${end}` };
};
const kinds = (c: StaffingContext, s: AssignedShift[]) => watchWeek(c, s).map((w) => w.kind);

describe("the bad weeks that used to pass", () => {
  it("closing at 2 am and opening at 8 am", () => {
    const s = [on("a", 0, "18:00", "02:00"), on("a", 1, "08:00", "14:00")];
    expect(watchWeek(ctx([person("a")]), s)).toEqual([{ kind: "short_rest", employeeId: "a", shiftIds: [s[1]!.id, s[0]!.id], from: "2026-12-29T02:00", to: "2026-12-29T08:00", restMinutes: 360 }]);
  });
  it("seven days in a row at 5 hours a day", () => {
    const s = [0, 1, 2, 3, 4, 5, 6].map((d) => on("a", d, "17:00", "22:00"));
    expect(watchWeek(ctx([person("a")]), s)).toMatchObject([{ kind: "long_run", days: 7, first: WEEK, last: "2027-01-03" }]);
    expect(kinds(ctx([person("a")]), s.slice(1))).toEqual([]);
  });
  it("a day they can't work", () => expect(kinds(ctx([person("a", ["captain"], { availableDays: [1, 2] })]), [on("a", 0, "17:00", "22:00")])).toEqual(["day_off"]));
  it("a host on as bartender", () => expect(kinds(ctx([person("a", ["host"])]), [on("a", 0, "17:00", "22:00", "bartender")])).toEqual(["wrong_role"]));
  it("40 hours for someone who agreed to 32", () => {
    const s = [0, 1, 2, 3, 4].map((d) => on("a", d, "16:00", "00:00"));
    expect(watchWeek(ctx([person("a", ["captain"], { maxWeeklyHours: 32 })]), s)).toMatchObject([{ kind: "over_max", workedMinutes: 2400, maxMinutes: 1920 }]);
    expect(kinds(ctx([person("a")]), s)).toEqual([]);
  });
});

describe("what is left alone", () => {
  it("exactly ten hours of rest, and a split day", () => {
    expect(kinds(ctx([person("a")]), [on("a", 0, "16:00", "00:00"), on("a", 1, "10:00", "14:00"), on("a", 1, "17:00", "22:00")])).toEqual([]);
  });
  it("overtime already has its own warning, unless they agreed to less than a full week", () => {
    const s = [0, 1, 2, 3, 4, 5].map((d) => on("a", d, "16:00", "00:00"));
    expect(kinds(ctx([person("a")]), s)).toEqual([]);
    expect(kinds(ctx([person("a", ["captain"], { maxWeeklyHours: 32 })]), s)).toEqual(["over_max"]);
  });
});

describe("across weeks", () => {
  it("sees a Sunday close before a Monday open, and a run that started last week", () => {
    const nearby = [on("a", -1, "18:00", "02:00")];
    expect(kinds(ctx([person("a")], { nearby }), [on("a", 0, "09:00", "14:00")])).toEqual(["short_rest"]);
    const run = [-4, -3, -2, -1].map((d) => on("a", d, "17:00", "22:00"));
    expect(kinds(ctx([person("a")], { nearby: run }), [0, 1, 2].map((d) => on("a", d, "17:00", "22:00")))).toEqual(["long_run"]);
  });
});

describe("fixing and preventing", () => {
  it("offers a trained person who is free, and it clears the warning", () => {
    const c = ctx([person("a"), person("b"), person("h", ["host"])]);
    const s = [on("a", 0, "18:00", "02:00"), on("a", 1, "08:00", "14:00")];
    const m = bestWatchFix(c, s, watchWeek(c, s)[0]!)!;
    expect(m).toEqual({ shiftId: s[1]!.id, toEmployeeId: "b" });
    expect(kinds(c, s.map((x) => (x.id === m.shiftId ? { ...x, employeeId: m.toEmployeeId } : x)))).toEqual([]);
  });
  it("puts someone short on rest behind everyone who isn't", () => {
    const s = [on("a", 0, "18:00", "02:00")];
    const got = rankCandidates(ctx([person("a"), person("b")]), on("x", 1, "08:00", "14:00"), s).map((c) => [c.employeeId, c.status]);
    expect(got).toEqual([["b", "ok"], ["a", "short_rest"]]);
  });
  it("auto-fill never creates one", () => {
    const c = ctx(Array.from({ length: 8 }, (_, i) => person(`c${i}`, ["captain", "host"])));
    let n = 0;
    expect(watchWeek(c, autoFill(c, [], () => `n${++n}`).shifts)).toEqual([]);
  });
});
