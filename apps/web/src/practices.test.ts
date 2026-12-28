import { describe, expect, it } from "vitest";
import { withSample } from "./pos.js";
import { NO_SALES } from "./sales.js";
import { practicesFor } from "./practices.js";

describe("sales from the register", () => {
  it("fills recent weeks with sample figures and never touches real ones", () => {
    const r = withSample({ ...NO_SALES, weeks: { "2026-12-21": 5_000_000 } }, "2026-12-30");
    expect(r.sales.weeks["2026-12-21"]).toBe(5_000_000);
    expect(r.sample.has("2026-12-21")).toBe(false);
    expect(r.sample.size).toBe(11);
    expect(withSample(NO_SALES, "2026-12-30").sales).toEqual(withSample(NO_SALES, "2026-12-30").sales);
  });
});
describe("best practices", () => {
  it("puts the screen's own ideas first", () => {
    expect(practicesFor("writeups")[0]!.on).toContain("writeups");
    expect(practicesFor("budget")).toHaveLength(practicesFor("home").length);
  });
});
