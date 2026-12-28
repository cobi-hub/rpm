import type { Department, StaffMember } from "@rpm/core";
import { ALL_ROLES, ROLES } from "./positions.js";

/** The two halves of the restaurant. Everyone is on one schedule, and each half can be built by its own manager. */
export type Side = "FOH" | "BOH";
export const SIDES: readonly Side[] = ["FOH", "BOH"];
export const SIDE_NAMES: Record<Side, string> = { FOH: "Front of house", BOH: "Back of house" };
export type Shown = Side | "all";

const of = (d: Department | undefined): Side => (d === "BOH" ? "BOH" : "FOH");
export const sideOf = (roleId: string): Side => of(ALL_ROLES.find((r) => r.id === roleId)?.department);
/** Someone who works both sides is listed under their first position. */
export const sideOfPerson = (p: StaffMember): Side => sideOf(p.roles[0]?.roleId ?? "");
export const onSide = (roleId: string, shown: Shown) => shown === "all" || sideOf(roleId) === shown;

/** What a list is narrowed down to: a side, and positions in it. No positions means all of them. */
export interface Focus { side: Shown; roles: readonly string[] }
export const EVERYONE: Focus = { side: "all", roles: [] };
export const focused = (f: Focus) => f.side !== "all" || f.roles.length > 0;
export const inFocus = (roleId: string, f: Focus) => onSide(roleId, f.side) && (!f.roles.length || f.roles.includes(roleId));
export const holdsIn = (p: StaffMember, f: Focus) => !focused(f) || p.roles.some((r) => inFocus(r.roleId, f));
export const focusName = (f: Focus): string =>
  f.roles.length ? rolesOn(f.side).filter((r) => f.roles.includes(r.id)).map((r) => r.name).join(", ") : f.side === "all" ? "Everyone" : SIDE_NAMES[f.side];
/** The part of what's on screen this person may change, or null when they can only look. */
export function changeable(f: Focus, changes: readonly Side[]): Focus | null {
  if (f.roles.length) {
    const roles = f.roles.filter((r) => changes.includes(sideOf(r)));
    return roles.length ? { ...f, roles } : null;
  }
  if (f.side === "all") return changes.length > 1 ? f : changes[0] ? { side: changes[0], roles: [] } : null;
  return changes.includes(f.side) ? f : null;
}
export const rolesOn = (shown: Shown) => ROLES.filter((r) => onSide(r.id, shown));
