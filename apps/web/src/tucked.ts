import { useState } from "react";

/** What Schedule keeps out of the way until someone asks for it. Remembered on this device. */
export type Part = "money" | "todo" | "sales" | "events";
interface Saved { open: Partial<Record<Part, boolean>>; /** Positions folded down to a count. */ folded: string[]; /** To-dos put away, by week and what they are about. */ away: string[] }
const KEY = "rpm-schedule-view";
const load = (): Saved => {
  const none: Saved = { open: {}, folded: [], away: [] };
  try { return { ...none, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved>) }; } catch { return none; }
};
export function useTucked() {
  const [saved, setSaved] = useState(load);
  const save = (next: Partial<Saved>) => {
    const all = { ...saved, ...next };
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* only a preference */ }
    setSaved(all);
  };
  return { ...saved, save, show: (part: Part, on: boolean) => save({ open: { ...saved.open, [part]: on } }) };
}
export type Tucked = ReturnType<typeof useTucked>;
