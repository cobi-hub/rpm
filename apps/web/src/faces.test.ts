import { expect, it } from "vitest";
import { assignFaces } from "./faces.js";

it("gives everyone a different face, the same one every time", () => {
  const ids = Array.from({ length: 27 }, (_, i) => `person-${i}`);
  const first = assignFaces(ids);
  expect(new Set(first.values()).size).toBe(27);
  expect([...assignFaces([...ids].reverse())]).toEqual([...first]);
});
it("still works for a team bigger than the set", () => {
  expect(assignFaces(Array.from({ length: 60 }, (_, i) => `p${i}`)).size).toBe(60);
});
