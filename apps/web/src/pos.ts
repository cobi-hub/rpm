import { addDays, type LocalDate } from "@rpm/core";
import { localToday, mondayOf } from "./model.js";
import { timeOfYear, type Sales } from "./sales.js";

/** Registers a restaurant may use. Sales come from the one they pick. */
export const POS = ["Toast", "Square", "Clover", "Lightspeed", "SpotOn"] as const;
export type PosName = (typeof POS)[number];

/** On Sunday the week is all but done. Any other day, the last full week is the one before. */
export const lastFullWeek = (today = localToday()): LocalDate => (today === addDays(mondayOf(today), 6) ? mondayOf(today) : addDays(mondayOf(today), -7));

const WEEKS = 12;
const TYPICAL = 12_000_000;
/** The same week always gets the same number, a few percent either side of normal. */
const wobble = (week: LocalDate) => 0.94 + (([...week].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % 13) / 100);

/**
 * SAMPLE DATA. No register is connected, so recent weeks get made-up sales around what that time of year does.
 * A real connection writes `sales.weeks` instead, and this fills nothing. Weeks that already have a figure keep it.
 */
export function withSample(sales: Sales, today = localToday()): { sales: Sales; sample: ReadonlySet<LocalDate> } {
  const last = lastFullWeek(today);
  const weeks = { ...sales.weeks };
  const sample = new Set<LocalDate>();
  for (let i = 0; i < WEEKS; i++) {
    const w = addDays(last, -7 * i);
    if (weeks[w]) continue;
    weeks[w] = Math.round(((timeOfYear(sales, w)?.cents ?? TYPICAL) * wobble(w)) / 100) * 100;
    sample.add(w);
  }
  return { sales: { ...sales, weeks }, sample };
}
