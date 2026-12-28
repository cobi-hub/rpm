import { describe, expect, it } from "vitest";
import { checkWording, nextLevel, onRecord, samplePunches } from "./fair.js";
import type { FileRecord } from "./Person.js";
import type { Writeup } from "./Writeups.js";

const w = (x: Partial<Writeup>): Writeup => ({ id: "a", personId: "p", name: "Juan", date: "2026-12-01", reason: "No-show", what: "", expect: "", ...x });
const r = (what: string, date = "2026-12-20", kind: FileRecord["kind"] = "attendance"): FileRecord => ({ id: what, kind, what, date });
describe("write-up fairness", () => {
  it("moves one step at a time, for the same reason, within a year, and never past a final warning", () => {
    expect(nextLevel([], "No-show", "2026-12-28")).toBe("Verbal warning");
    expect(nextLevel([w({})], "No-show", "2026-12-28")).toBe("Written warning");
    expect(nextLevel([w({ level: "Written warning" })], "No-show", "2026-12-28")).toBe("Final warning");
    expect(nextLevel([w({ level: "Suspension" })], "No-show", "2026-12-28")).toBe("Final warning");
    expect(nextLevel([w({ level: "Written warning" })], "Conduct", "2026-12-28")).toBe("Verbal warning");
    expect(nextLevel([w({ level: "Written warning", date: "2025-12-01" })], "No-show", "2026-12-28")).toBe("Verbal warning");
  });
  it("points out opinions and protected subjects, and leaves plain facts alone", () => {
    expect(checkWording("Marco is lazy and always late. Was sick on Oct 22.")).toEqual([{ kind: "opinion", words: ["lazy", "always"] }, { kind: "protected", words: ["sick"] }]);
    expect(checkWording("Scheduled 4:00 pm. Clocked in 4:38 pm.")).toEqual([]);
  });
  it("never offers excused time or time off as backup", () => {
    const got = onRecord([r("Late"), r("Called out, excused"), r("Called out, no excuse", "2026-12-10"), r("Paid sick leave", "2026-12-11", "leave"), r("Late", "2026-06-01")], "2026-12-28");
    expect(got).toEqual({ lines: ["Late, Dec 20", "Called out, no excuse, Dec 10"], leftOut: 2 });
  });
  it("makes up punches only for the made-up team", () => {
    expect(samplePunches("juan", "2026-12-28", "2026-12-28")).toEqual([]);
    const late = ["sample-ana", "sample-bo", "sample-cy", "sample-di", "sample-ed", "sample-flo"].flatMap((id) => samplePunches(id, "2026-12-28", "2026-12-28"));
    expect(late.length).toBeGreaterThan(0);
    expect(late.every((l) => /^Clocked in \d+ minutes late, \w{3} \d+ \(sample\)$/.test(l))).toBe(true);
  });
});
