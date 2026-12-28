import type { LocalDate } from "@rpm/core";
import { ALL_ROLES, roleName } from "./positions.js";

/**
 * SAMPLE DATA. No camera system is connected, so this layout and every still are made up.
 * With a real one, each restaurant sets which cameras cover which area, and a still and playback link come from the vendor.
 */
export const AREAS: readonly { name: string; cameras: readonly number[] }[] = [
  { name: "Bar", cameras: [2, 4] },
  { name: "Dining room", cameras: [3, 5] },
  { name: "Front door", cameras: [1] },
  { name: "Kitchen", cameras: [6, 7] },
  { name: "Back door", cameras: [8] },
];
export const camerasFor = (area: string) => AREAS.find((a) => a.name === area)?.cameras ?? [];

/** Where someone in this position usually is. */
export function areaFor(roleId: string | undefined): string {
  if (!roleId) return "";
  if (ALL_ROLES.find((r) => r.id === roleId)?.department === "BOH") return "Kitchen";
  const name = roleName(roleId);
  if (/^bar(tender|back)?\b/i.test(name)) return "Bar";
  if (/host|coat|ma[iî]tre|door/i.test(name)) return "Front door";
  return "Dining room";
}

export interface Whereabouts {
  area: string;
  /** Why we think so, to show beside the choice. */
  because: string;
}
/** The schedule for that day wins. Without a shift, their usual position is the best guess. */
export function whereabouts(name: string, date: LocalDate, usual: string | undefined, shifts: readonly { employeeId: string; roleId: string; start: string }[], personId: string | null): Whereabouts {
  const shift = shifts.find((s) => s.employeeId === personId && s.start.slice(0, 10) === date);
  const roleId = shift?.roleId ?? usual;
  return { area: areaFor(roleId), because: !roleId ? "" : shift ? `${name} was on the schedule as ${roleName(roleId)} that day.` : `${name} usually works as ${roleName(roleId)}.` };
}
