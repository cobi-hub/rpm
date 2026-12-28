import { templateCost } from "@rpm/core";
import { afterEach, describe, expect, it } from "vitest";
import { BLANK_BUDGET, DEFAULT_POSITIONS, ROLES, WORKBOOK } from "./model.js";
import { ALL_ROLES, fitTemplate, hasLunch, isBlank, matchRole, averageRates, openShifts, roleName, setPositions, positionId, sharedRate, withLunch, withPositions, withoutLunch, type Position } from "./positions.js";

const own: Position[] = [
  { id: "server", name: "Front Waiter", rateCents: 1700, tipped: true },
  { id: "x1", name: "Pasta Maker", rateCents: 2600, tipped: false, kitchen: true },
  { id: "captain", name: "Captain", rateCents: 2100, tipped: true, removed: true },
];
afterEach(() => setPositions(DEFAULT_POSITIONS));

describe("a restaurant's own positions", () => {
  it("offers the current ones and still names removed ones", () => {
    setPositions(own);
    expect(ROLES.map((r) => r.name)).toEqual(["Front Waiter", "Pasta Maker"]);
    expect(roleName("captain")).toBe("Captain");
    // The person form tells current positions from removed ones by comparing the two lists.
    expect(ALL_ROLES.filter((r) => ROLES.includes(r))).toHaveLength(2);
  });
  it("matches imported jobs to the names they use", () => {
    setPositions(own);
    expect(["front waiters", "Server", "pasta maker", "Captain", "Busser"].map(matchRole)).toEqual(["server", "server", "x1", "", ""]);
  });
  it("budgets exactly those positions at their rates", () => {
    setPositions(own);
    const t = fitTemplate(WORKBOOK.current);
    expect(t.lines.map((l) => [l.roleId, l.rateCents])).toEqual([["server", 1700], ["x1", 2600]]);
    expect(isBlank(t)).toBe(true);
  });
  it("budgets a position at the average pay of the people in it", () => {
    const person = (id: string, active: boolean, rateCents?: number) => ({ id, name: id, active, maxWeeklyHours: 40, availableDays: [], roles: [{ roleId: "captain", ...(rateCents ? { rateCents } : {}) }] });
    // One at the position's own $21, one at $24, and one who has left.
    const t = fitTemplate(BLANK_BUDGET, averageRates([person("a", true), person("b", true, 2400), person("c", false, 9000)]));
    expect(t.lines.find((l) => l.roleId === "captain")?.rateCents).toBe(2250);
    expect(t.lines.find((l) => l.roleId === "host")?.rateCents).toBe(3000);
  });
  it("adds a position when someone first holds it, and brings back a removed one", () => {
    setPositions(own);
    expect(withPositions(own, [{ id: "server", name: "Front Waiter" }])).toBeNull();
    const next = withPositions(own, [{ id: "captain", name: "Captain" }, { id: "n1", name: "Door", rateCents: 2500, tipped: false }])!;
    expect(next.find((p) => p.id === "captain")).toEqual({ id: "captain", name: "Captain", rateCents: 2100, tipped: true });
    expect(next.at(-1)).toMatchObject({ id: "n1", name: "Door", rateCents: 2500, tipped: false });
    expect([positionId("pasta maker", () => "new"), positionId("Door", () => "new")]).toEqual(["x1", "new"]);
  });
  it("fills in pay only when everyone tipped in the position earns the same", () => {
    const p = (id: string, rateCents: number, tipped: boolean) => ({ id, name: id, active: true, maxWeeklyHours: 40, availableDays: [], roles: [{ roleId: "captain", rateCents, tipped }] });
    expect(sharedRate("captain", [p("a", 2100, true), p("b", 2100, true)])).toBe(2100);
    expect(sharedRate("captain", [p("a", 2100, true), p("b", 2400, true)])).toBeNull();
    expect(sharedRate("captain", [p("a", 2100, false), p("b", 2100, false)])).toBeNull();
    expect(sharedRate("captain", [p("a", 2100, true)])).toBeNull();
  });
  it("costs the same without the empty daytime shifts", () => {
    expect(templateCost(openShifts(fitTemplate(WORKBOOK.current))).hourlyCents).toBe(1_600_800);
  });
  it("leaves the workbook budget as it was", () => {
    expect(templateCost(fitTemplate(WORKBOOK.current)).hourlyCents).toBe(1_600_800);
  });
});

it("adds and removes lunch without touching dinner", () => {
  const b = { ...fitTemplate(BLANK_BUDGET) };
  expect(isBlank(b)).toBe(true);
  const l = withLunch(b);
  expect(l.dayparts).toHaveLength(14);
  expect(hasLunch(l)).toBe(true);
  expect(withoutLunch(l)).toEqual(b);
});
