import { describe, expect, it } from "vitest";
import { addDays, type AssignedShift, type StaffMember } from "@rpm/core";
import { BLANK_BUDGET, EMPTY_WEEK, houseFor, viewWeek, watchText, type Week } from "./model.js";

const WEEK = "2026-12-28";
const house = houseFor({ companyName: "", restaurant: "Old Room", place: "nyc", step: "done" });
const staff: StaffMember[] = [{ id: "a", name: "Ana R.", roles: [{ roleId: "captain", rateCents: 2200 }], availableDays: [0, 1, 2, 3, 4, 5, 6], maxWeeklyHours: 40, active: true }];
const shift = (id: string, start: string, end: string): AssignedShift => ({ id, locationId: house.id, daypartId: "MON", roleId: "captain", employeeId: "a", start, end });
const late = shift("s1", `${WEEK}T18:00`, `${addDays(WEEK, 1)}T02:00`);
const early = shift("s2", `${addDays(WEEK, 1)}T08:00`, `${addDays(WEEK, 1)}T14:00`);
const look = (w: Partial<Week>) => viewWeek(house, WEEK, { ...EMPTY_WEEK, ...w }, BLANK_BUDGET, staff);
const warnings = (w: Partial<Week>) => look(w).fixes.flatMap((f) => (f.kind === "watch" ? [f] : []));

describe("a close followed by an open", () => {
  it("is a heads-up in plain words that never blocks", () => {
    const v = look({ shifts: [late, early] });
    const [f] = warnings({ shifts: [late, early] });
    const t = watchText(f!.who, f!.watch, house);
    expect(`${t.title} ${t.body}`).toBe("Ana R. gets 6 hours between shifts. Off at 2a on Tue, Dec 29, back at 8a the same day.");
    expect(v.blocked).toBe(false);
    expect(v.notes.get("s2")).toEqual(["Short rest"]);
  });
  it("stays quiet once the manager says it's fine, until the times change", () => {
    const okayed = [warnings({ shifts: [late, early] })[0]!.key];
    expect(warnings({ shifts: [late, early], okayed })).toEqual([]);
    expect(look({ shifts: [late, early], okayed })).toMatchObject({ accepted: 1 });
    expect(warnings({ shifts: [late, shift("s2", `${addDays(WEEK, 1)}T07:00`, early.end)], okayed })).toHaveLength(1);
  });
});
