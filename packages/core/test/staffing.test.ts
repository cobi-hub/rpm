import { describe, expect, it } from "vitest";
import {
  albaLA, albaLAFohCurrent, albaLAFohNew, assign, autoFill, bestOvertimeFix, evaluateSchedule, foHRoles, openSlots, rankCandidates, templateCost,
  type AssignedShift, type StaffMember, type StaffingContext, type Weekday,
} from "../src/index.js";

const WEEK = "2026-12-28";
const ALL: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const person = (id: string, roleIds: string[], extra: Partial<StaffMember> = {}): StaffMember => ({
  id, name: id, roles: roleIds.map((roleId) => ({ roleId })), availableDays: ALL, maxWeeklyHours: 40, active: true, ...extra,
});
const ctx = (staff: StaffMember[], template = albaLAFohCurrent): StaffingContext => ({ location: albaLA, weekStart: WEEK, roles: foHRoles, staff, template });
let n = 0;
const newId = () => `t${++n}`;
const captainSlots = (assigned: AssignedShift[] = []) => openSlots(albaLAFohCurrent, WEEK, assigned).filter((s) => s.roleId === "captain");
/** Puts someone on captain for the first `count` nights they are needed. */
const captainWeek = (id: string, days: string[]) => days.map((d) => assign(captainSlots().find((s) => s.daypartId === d)!, id, newId()));

describe("open slots", () => {
  it("matches the workbook's new plan total of $19,128", () => {
    expect(templateCost(albaLAFohNew).hourlyCents).toBe(1_912_800);
  });

  it("drops one slot per name, and none go negative when a day is overstaffed", () => {
    expect(captainSlots()).toHaveLength(28);
    const mondayFour = ["a", "b", "c", "d"].flatMap((id) => captainWeek(id, ["MON"])); // budget is 3
    expect(captainSlots(mondayFour)).toHaveLength(25);
    expect(captainSlots(mondayFour).some((s) => s.daypartId === "MON")).toBe(false);
  });

  it("costs an assigned shift at the person's rate, not the budget rate", () => {
    const shifts = captainWeek("ana", ["MON"]);
    const r = evaluateSchedule({ location: albaLA, weekStart: WEEK, roles: foHRoles, employees: [person("ana", [], { roles: [{ roleId: "captain", rateCents: 2500 }] })], shifts });
    expect(r.scheduledCents).toBe(8 * 2500);
  });
});

describe("ranking candidates", () => {
  it("orders free people by hours and explains everyone else", () => {
    const staff = [
      person("busy", ["captain"]),
      person("ot", ["captain"]),
      person("off", ["captain"], { availableDays: [0, 1] }),
      person("capped", ["captain"], { maxWeeklyHours: 8 }),
      person("fresh", ["captain"]),
      person("some", ["captain"]),
      person("gone", ["captain"], { active: false }),
      person("runner", ["runner"]),
    ];
    const assigned = [
      ...captainWeek("busy", ["SUN_PM"]),
      ...captainWeek("ot", ["MON", "TUE", "WED", "THU", "FRI"]),
      ...captainWeek("capped", ["MON"]),
      ...captainWeek("some", ["MON"]),
    ];
    const slot = captainSlots(assigned).find((s) => s.daypartId === "SUN_PM")!;
    const got = rankCandidates(ctx(staff), slot, assigned).map((c) => [c.employeeId, c.status]);
    expect(got).toEqual([["fresh", "ok"], ["some", "ok"], ["capped", "over_max"], ["ot", "overtime"], ["off", "day_off"], ["busy", "booked"]]);
    const ot = rankCandidates(ctx(staff), slot, assigned).find((c) => c.employeeId === "ot")!;
    expect(ot).toMatchObject({ minutesBefore: 2400, minutesAfter: 2880, addedPremiumCents: 8400, addedCents: 25200 });
  });
});

describe("auto-fill", () => {
  it("fills what it can with no overtime and never on a day off", () => {
    const staff = [
      ...["c1", "c2", "c3", "c4", "c5"].map((id) => person(id, ["captain"])),
      person("weekdays", ["captain"], { availableDays: [0, 1, 2, 3] }),
      person("bar", ["bartender", "captain"]),
    ];
    const r = autoFill(ctx(staff), [], newId);
    const e = evaluateSchedule({ location: albaLA, weekStart: WEEK, roles: foHRoles, employees: staff, shifts: r.shifts });
    expect(e.flags.filter((f) => f.kind !== "OPEN_SLOT")).toEqual([]);
    expect(r.shifts.filter((s) => s.employeeId === "weekdays" && ["FRI", "SAT_PM", "SUN_PM"].includes(s.daypartId))).toEqual([]);
    expect(r.filled + r.unfilled).toBe(94);
    expect(r.filled).toBe(33); // every one of the 28 captain slots, plus the 5 nights the one bartender can work
  });

  it("keeps names already on the schedule", () => {
    const kept = captainWeek("c1", ["FRI"]);
    expect(autoFill(ctx([person("c1", ["captain"])]), kept, newId).shifts[0]).toEqual(kept[0]);
  });
});

describe("overtime fix", () => {
  it("hands one shift to someone free and reports the exact saving", () => {
    const staff = [person("lee", ["captain"]), person("cam", ["captain"])];
    const assigned = captainWeek("lee", ["MON", "TUE", "WED", "THU", "FRI", "SAT_PM"]);
    const fix = bestOvertimeFix(ctx(staff), assigned, "lee");
    expect(fix).toMatchObject({ fromEmployeeId: "lee", toEmployeeId: "cam", savesCents: 8 * 1050 });
  });

  it("returns null when nobody can take the shift", () => {
    expect(bestOvertimeFix(ctx([person("lee", ["captain"])]), captainWeek("lee", ["MON", "TUE", "WED", "THU", "FRI", "SAT_PM"]), "lee")).toBeNull();
  });
});
