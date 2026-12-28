import type { LocalDate } from "@rpm/core";
import { shortDate } from "./model.js";

/** Drawn as an SVG path on a 600 by 180 pad. An empty path means the name was typed as the signature. */
export interface Signature {
  name: string;
  at: string;
  path: string;
}
export const PAD = { w: 600, h: 180 };

/** Only ever put a path we could have drawn ourselves on the page. */
export const safePath = (s: string) => (/^[ML\d .]*$/.test(s) ? s : "");
export const toPath = (strokes: readonly (readonly [number, number])[][]) =>
  strokes.map((s) => s.map(([x, y], i) => `${i ? "L" : "M"}${Math.round(x)} ${Math.round(y)}`).join("")).join("");
/** A dot or a stray tap isn't a signature. */
export function longEnough(strokes: readonly (readonly [number, number])[][]): boolean {
  let n = 0;
  for (const s of strokes) for (let i = 1; i < s.length; i++) n += Math.hypot(s[i]![0] - s[i - 1]![0], s[i]![1] - s[i - 1]![1]);
  return n > 60;
}
export function signedAt(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` as LocalDate;
  return `${shortDate(day)}, ${d.getFullYear()} at ${d.getHours() % 12 || 12}:${p(d.getMinutes())} ${d.getHours() < 12 ? "am" : "pm"}`;
}
