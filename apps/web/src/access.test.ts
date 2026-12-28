import { describe, expect, it } from "vitest";
import { can, canOpen, canSetPay, levelOf, nobody, offered, setBox, whoSetsPay, LEVELS } from "./access.js";
import type { PersonFile } from "./Person.js";

const person = (x: Partial<PersonFile> = {}) => ({ id: "a", name: "A", roles: [], availableDays: [], maxWeeklyHours: 40, active: true, ...x }) as PersonFile;

describe("access levels", () => {
  it("starts the way Cobi's restaurants work", () => {
    expect(can({}, "gm", "seePay")).toBe(true);
    expect(canSetPay({}, "gm", "employee")).toBe(true);
    expect(canSetPay({}, "gm", "gm")).toBe(false);
    expect(LEVELS.filter((l) => canSetPay({}, l, "gm"))).toEqual(["owner"]);
    expect(can({}, "gm", "inRaises") && can({}, "gm", "inPayroll")).toBe(true);
    expect(can({}, "owner", "inRaises") || can({}, "owner", "inPayroll")).toBe(false);
    expect(can({}, "owner", "inGmPay")).toBe(true);
    expect(can({}, "manager", "seePay")).toBe(false);
  });
  it("lets another company hand the general manager's pay to HR", () => {
    const r = setBox({}, "hr", "gmPay", true);
    expect(canSetPay(r, "hr", "gm")).toBe(true);
    expect(whoSetsPay(r, "gm")).toBe("the owner or HR");
  });
  it("never lets anyone below an owner change their own level's pay", () => {
    const all = LEVELS.reduce((r, l) => offered(l).reduce((x, b) => setBox(x, l, b.id, true), r), {});
    for (const l of ["hr", "gm", "manager", "employee"] as const) expect(canSetPay(all, l, l)).toBe(false);
    expect(canSetPay(setBox({}, "gm", "gmPay", true), "gm", "gm")).toBe(false);
  });
  it("ticks what a box depends on, and switches off what depended on it", () => {
    const on = setBox({}, "manager", "payroll", true);
    expect(can(on, "manager", "seePay")).toBe(true);
    expect(can(setBox({}, "gm", "seePay", false), "gm", "changePay")).toBe(false);
    expect(can(setBox({}, "gm", "changePay", false), "gm", "inRaises")).toBe(false);
  });
  it("keeps the access screen with the owner and staff in their own app", () => {
    expect(LEVELS.filter((l) => canOpen({}, l, "access"))).toEqual(["owner"]);
    expect(canOpen({}, "employee", "home")).toBe(false);
    expect(canOpen({}, "employee", "staffapp")).toBe(true);
    expect(canOpen({}, "gm", "cases")).toBe(false);
  });
  it("points out what nobody can do", () => {
    expect(nobody({})).toEqual([]);
    expect(nobody(setBox({}, "owner", "gmPay", false)).map((p) => p.id)).toEqual(["gmPay"]);
  });
  it("reads a level from the position until the owner sets one", () => {
    expect(levelOf({}, person(), ["General Manager"])).toBe("gm");
    expect(levelOf({}, person(), ["Floor manager"])).toBe("manager");
    expect(levelOf({}, person(), ["Runner"])).toBe("employee");
    expect(levelOf({}, person({ level: "hr" }), ["Runner"])).toBe("hr");
  });
});
