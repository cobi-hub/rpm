import { describe, expect, it } from "vitest";
import { parseTable } from "./files.js";
import { formatEin } from "./model.js";
import { peopleFromTable, toRow, toStaff } from "./people.js";

let n = 0;
const id = () => `p${++n}`;
const load = (text: string) => peopleFromTable(parseTable(text))?.map((p, i) => toRow(p, i, [])) ?? null;

describe("importing a team", () => {
  it("reads a payroll export with a title row, split names and quoted commas", () => {
    const rows = load('Employee list\nFirst Name,Last Name,Job Title,Pay Rate\nAna,Ruiz,Captain,$21.00\nKai,"Sun, Jr",Busser,"21.50"\nTotal,,,\n')!;
    expect(rows.map((r) => [r.roleId, r.rate, r.include])).toEqual([["captain", "21", true], ["asst", "21.5", true]]);
    expect(rows[0]!.name).toBe("Ana Ruiz");
  });
  it("turns Last, First around and tells captain assistants from captains", () => {
    const rows = load("Name\tPosition\tRate\nRuiz, Ana\tCaptain Asst\t21\n")!;
    expect(rows[0]).toMatchObject({ name: "Ana Ruiz", roleId: "asst" });
  });
  it("leaves jobs it can't place for a person to decide", () => {
    const rows = load("Name,Position\nSam,Server\nRafa,Line Cook\n")!;
    expect(rows.map((r) => [r.roleId, r.include])).toEqual([["", false], ["", false]]);
  });
  it("accepts pasted lines with no header, and refuses a table it doesn't understand", () => {
    expect(load("Ana R, captain, 21\nLee M, bartender")!.map((r) => r.roleId)).toEqual(["captain", "bartender"]);
    expect(load("Week,Sales\n1,100")).toBeNull();
  });
  it("merges one person's two jobs", () => {
    const staff = toStaff(load("Name,Position,Rate\nDev N,Captain,21\nDev N,Sommelier,24\n")!, id);
    expect(staff).toHaveLength(1);
    expect(staff[0]!.roles).toEqual([{ roleId: "captain", rateCents: 2100 }, { roleId: "somm", rateCents: 2400 }]);
  });
  it("formats an EIN as it is typed", () => {
    expect([formatEin("1"), formatEin("123"), formatEin("12-34567890")]).toEqual(["1", "12-3", "12-3456789"]);
  });
});
