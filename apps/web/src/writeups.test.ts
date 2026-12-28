import { areaFor, camerasFor, whereabouts } from "./cameras.js";
import { describe, expect, it } from "vitest";
import { webLink } from "./backup.js";
import { longEnough, safePath, toPath } from "./signature.js";
import { stateOf, waiting, writeupText, type Writeup } from "./Writeups.js";

const w: Writeup = { id: "a", personId: "p", name: "Juan P.", date: "2026-12-20", reason: "No-show", what: "Did not come in.", expect: "" };
const sig = { name: "Rita K.", at: "2026-12-21T17:05:00", path: "M1 2L3 4" };
describe("write-up signatures", () => {
  it("waits until the employee signs or a refusal is witnessed", () => {
    expect([w, { ...w, manager: sig }].map(waiting)).toEqual([true, true]);
    expect([{ ...w, manager: sig, employee: sig }, { ...w, manager: sig, refused: { witness: "Theo", at: sig.at } }, { ...w, given: true }].map(waiting)).toEqual([false, false, false]);
    expect(stateOf({ ...w, manager: sig })).toBe("Needs employee signature");
  });
  it("prints who signed and leaves a line for who hasn't", () => {
    const t = writeupText({ ...w, manager: sig }, "Alba");
    expect(t).toContain("Manager signature: Rita K., signed Dec 21, 2026 at 5:05 pm");
    expect(t).toContain("Employee signature: ____");
  });
  it("needs more than a tap, and draws only its own paths", () => {
    expect(longEnough([[[5, 5]]])).toBe(false);
    expect(longEnough([[[5, 5], [90, 40]]])).toBe(true);
    expect(safePath(toPath([[[5.4, 5], [90, 40]]]))).toBe("M5 5L90 40");
    expect(safePath('M1 1" onload="x')).toBe("");
  });
  it("only takes web links as backup", () => {
    expect(webLink("drive.example.com/clip")).toBe("https://drive.example.com/clip");
    expect(["javascript:alert(1)", "http://a.com", "hello", "two words.com", ""].map(webLink)).toEqual([null, null, null, null, null]);
  });
  it("suggests cameras from the schedule, then the usual position", () => {
    expect(camerasFor(areaFor("bartender"))).toEqual([2, 4]);
    const shifts = [{ employeeId: "a", roleId: "host", start: "2026-12-28T16:00" }];
    expect(whereabouts("Ann", "2026-12-28", "bartender", shifts, "a").area).toBe("Front door");
    expect(whereabouts("Ann", "2026-12-29", "bartender", shifts, "a").area).toBe("Bar");
    expect(whereabouts("Ann", "2026-12-29", undefined, [], "a")).toEqual({ area: "", because: "" });
  });
});
