import { expect, it } from "vitest";
import { HOUSE_RULES } from "./houserules.js";
import { canWork, cautions, changed, sampleRequests, whereIs, type Coverage, type NewDays } from "./requests.js";
import { isMadeUp } from "./madeup.js";
import { SAMPLE_TEAM } from "./sample.js";

const all = sampleRequests("2026-12-28");
const get = <T>(id: string) => all.find((r) => r.id === id) as T;

it("keeps a swap that meets the rules away from the manager, unless every swap needs a yes", () => {
  const swap = get<Coverage>("inbox:swap");
  expect(whereIs(swap, HOUSE_RULES, undefined)).toBe("yes");
  expect(whereIs(swap, { ...HOUSE_RULES, swapAlone: false }, undefined)).toBe("you");
  expect(whereIs(get<Coverage>("inbox:swap2"), HOUSE_RULES, undefined)).toBe("you");
});
it("waits on teammates until one says yes, and follows the answer after that", () => {
  expect(whereIs(get<Coverage>("req:cover4"), { ...HOUSE_RULES, swapAlone: false }, undefined)).toBe("mates");
  expect(whereIs(get<Coverage>("inbox:swap2"), HOUSE_RULES, "No")).toBe("no");
  expect(whereIs(get<Coverage>("inbox:swap2"), HOUSE_RULES, "Yes")).toBe("yes");
});
it("shows overtime even when the rules let it through", () => {
  expect(cautions(get<Coverage>("inbox:swap2"), { ...HOUSE_RULES, swapNoOvertime: false })).toEqual(["It puts Sam L. 3 hours into overtime"]);
});
it("starts from the days on the made-up person's own file", () => {
  for (const r of all.filter((x): x is NewDays => x.kind === "days")) {
    expect(canWork(r.now)).toEqual(SAMPLE_TEAM.find((p) => p.id === r.personId)!.availableDays);
    expect(changed(r).length).toBeGreaterThan(0);
  }
});
it("stops treating someone as made up once a real name is on the file", () => {
  expect(isMadeUp(SAMPLE_TEAM[0]!)).toBe(true);
  expect(isMadeUp({ ...SAMPLE_TEAM[0]!, name: "Real Person" })).toBe(false);
});
