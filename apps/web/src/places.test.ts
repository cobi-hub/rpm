import { describe, expect, it } from "vitest";
import { payWarning, placeOf, readFound } from "./places.js";

describe("placeOf", () => {
  it.each([
    ["205 E Houston St, New York, NY 10002", "nyc"],
    ["1 Main St, Garden City, NY 11530", "nyc"],
    ["1 Main St, White Plains, NY 10601", "nyc"],
    ["1 Main St, Brewster, NY 10509", "ny"],
    ["1 Main St, Buffalo, NY 14201", "ny"],
    ["12 Bedford Ave, Brooklyn NY", "nyc"],
    ["100 S Grand Ave, Los Angeles, CA 90012", "la"],
    ["100 Abbot Kinney Blvd, Venice, CA 90291", "la"],
    ["100 Ocean Ave, Santa Monica, CA 90401, USA", "ca"],
    ["1 Ocean Dr, Suite 4, Miami Beach, FL 33139", "us"],
  ])("%s", (address, place) => expect(placeOf(address)).toBe(place));
  it.each(["", "205 E Houston St", "205 E Houston St, New York", "Los Angeles, CA", "1 Main St, Springfield, ZZ 12345"])("needs more: %s", (a) => expect(placeOf(a)).toBeNull());
});

it("warns only when a pay schedule may break the state's rule", () => {
  expect(payWarning("nyc", "week")).toBeNull();
  expect(payWarning("nyc", "two weeks")).toMatch(/every week/);
  expect(payWarning("la", "twice a month")).toBeNull();
  expect(payWarning("us", "two weeks")).toMatch(/your state/);
});

it("finds results nested, as text, or not at all", () => {
  const results = [{ name: "Katz's", address: "205 E Houston St, New York, NY 10002" }, { name: "No address" }, null];
  const nested = { data: { alexandria: [{ data: { results } }] } };
  expect(readFound({ payload: nested })).toEqual([results[0]]);
  expect(readFound({ content: [{ type: "text", text: JSON.stringify(nested) }] })).toEqual([results[0]]);
  expect(readFound({ payload: "Something went wrong" })).toEqual([]);
});
