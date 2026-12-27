import { describe, expect, it } from "vitest";
import { expandTemplate, summarizeLaborWeek, templateCost } from "../src/index.js";
import { albaLAFohCurrent } from "./fixtures/alba-la.js";

describe("labor template", () => {
  it("reproduces the ALBA LA FOH workbook total of $16,008", () => {
    const c = templateCost(albaLAFohCurrent);
    expect(c.hourlyCents).toBe(1_600_800);
    expect(c.byRole["host"]).toBe(72_000);
    expect(c.byRole["bartender"]).toBe(252_000);
    expect(c.byRole["captain"]).toBe(470_400);
    expect(c.byRole["asst"]).toBe(352_800);
    expect(c.byRole["runner"]).toBe(235_200);
    expect(c.byRole["polisher"]).toBe(84_000);
    expect(c.byRole["somm"]).toBe(134_400);
    expect(c.fixedCents).toBe(40_000);
    expect(c.totalCents).toBe(1_640_800);
  });

  it("daily totals include host hours (workbook row 21 counts host at $30, not $30 x 8h)", () => {
    const c = templateCost(albaLAFohCurrent);
    // Monday: 1 host x 8h x $30 + 7 others x 8h x $21 = $240 + $1,176
    expect(c.byDay[0]).toBe(141_600);
    expect(c.byDay.reduce((a, b) => a + b, 0)).toBe(c.hourlyCents);
  });

  it("expands into one open slot per person per daypart", () => {
    const shifts = expandTemplate(albaLAFohCurrent, "2026-11-02");
    const hours = templateCost(albaLAFohCurrent).hoursByRole;
    const totalHeads = Object.values(hours).reduce((a, h) => a + h, 0) / 8;
    expect(shifts).toHaveLength(totalHeads);
    expect(shifts.every((s) => s.employeeId === undefined)).toBe(true);
    const mondayCaptains = shifts.filter((s) => s.roleId === "captain" && s.start.startsWith("2026-11-02"));
    expect(mondayCaptains).toHaveLength(3);
    expect(mondayCaptains[0]).toMatchObject({ start: "2026-11-02T16:00", end: "2026-11-03T00:00" });
  });

  it("summarizes budget vs scheduled vs actual like the weekly payroll report", () => {
    // ALBA LA, week of 2026-10-26: actual $26,764, scheduled $27,537, budget $29,385
    const s = summarizeLaborWeek(2_938_500, 2_753_700, 2_676_400);
    expect(s.actualVsScheduled.pct).toBeCloseTo(-0.028, 3);
    expect(s.actualVsBudget.pct).toBeCloseTo(-0.089, 3);
  });
});
