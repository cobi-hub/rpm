import { expect, it } from "vitest";
import { looksOff } from "./odd.js";

it("asks about 30 among 3s and 4s", () => {
  expect(looksOff(30, [3, 4, 4, 5, 0], 15)).toBe(true);
  expect(looksOff(33, [3, 4, 4, 5, 0], 15)).toBe(true);
  expect(looksOff(11, [1, 1], 15)).toBe(true);
});
it("leaves a busy night alone", () => {
  expect(looksOff(8, [3, 4, 5], 15)).toBe(false);
  expect(looksOff(3, [1, 1], 15)).toBe(false);
  expect(looksOff(0, [3, 4], 15)).toBe(false);
});
it("with an empty row, only asks about a very big number", () => {
  expect(looksOff(6, [0, 0], 15)).toBe(false);
  expect(looksOff(30, [], 15)).toBe(true);
});
