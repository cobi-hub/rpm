import { expect, it } from "vitest";
import { asLogo, measure } from "./logo.js";

const picture = (bg: number[], dot: number[]) => {
  const data = new Uint8ClampedArray(10 * 10 * 4);
  for (let i = 0; i < 100; i++) data.set(i % 10 >= 3 && i % 10 <= 5 && i >= 40 && i < 60 ? dot : bg, i * 4);
  return { data, width: 10, height: 10 };
};
it("trims the margin and spots pale artwork with no background", () => {
  expect(measure(picture([0, 0, 0, 0], [255, 255, 255, 255]))).toEqual({ x: 3, y: 4, w: 3, h: 2, onBlack: true });
  expect(measure(picture([0, 0, 0, 0], [20, 20, 20, 255]))?.onBlack).toBe(false);
  expect(measure(picture([0, 0, 0, 255], [255, 255, 255, 255]))?.onBlack).toBe(false);
  expect(measure(picture([255, 255, 255, 255], [255, 255, 255, 255]))).toBeNull();
});
it("draws only pictures the app made", () => {
  expect(asLogo({ src: "https://example.com/x.png" })).toBeNull();
  expect(asLogo({ src: "data:image/png;base64,AA" })).toEqual({ src: "data:image/png;base64,AA", onBlack: false });
});
