import { addDays, type LocalDate, type StaffMember } from "@rpm/core";
import { inFocus, type Focus } from "./sides.js";

/** One time somebody was hired. No last day means they're still here. */
export interface Stay { roleId: string; hired: LocalDate; left?: LocalDate }

export const MARKS = [
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
] as const;
export type Mark = (typeof MARKS)[number]["days"];

export interface Share { /** Hired long enough ago to have reached the mark. */ counted: number; stayed: number; /** null when nobody has reached it yet. */ percent: number | null }

/** Of the people hired long enough ago, how many were still here at the mark. Newer hires are left out, not counted as leaving. */
export function stayed(stays: readonly Stay[], days: Mark, today: LocalDate): Share {
  const reached = stays.filter((s) => addDays(s.hired, days) <= today);
  const n = reached.filter((s) => !s.left || s.left >= addDays(s.hired, days)).length;
  return { counted: reached.length, stayed: n, percent: reached.length ? Math.round((n / reached.length) * 100) : null };
}

export interface Quarter extends Share { id: string; label: string; year: string; hired: number }
const MONTHS = ["Jan to Mar", "Apr to Jun", "Jul to Sep", "Oct to Dec"];
/** The last `count` quarters, oldest first, by when people were hired. */
export function byQuarter(stays: readonly Stay[], days: Mark, today: LocalDate, count = 8): Quarter[] {
  const quarterOf = (d: LocalDate) => Number(d.slice(0, 4)) * 4 + Math.floor((Number(d.slice(5, 7)) - 1) / 3);
  const last = quarterOf(today);
  return Array.from({ length: count }, (_, i) => {
    const q = last - count + 1 + i;
    const inIt = stays.filter((s) => quarterOf(s.hired) === q);
    return { id: String(q), label: MONTHS[q % 4]!, year: String(Math.floor(q / 4)), hired: inIt.length, ...stayed(inIt, days, today) };
  });
}

export const narrowed = (stays: readonly Stay[], f: Focus) => stays.filter((s) => inFocus(s.roleId, f));

/** From the team's own files: everyone with a start date. */
export const ownStays = (staff: readonly (StaffMember & { started?: LocalDate | ""; left?: LocalDate })[]): Stay[] =>
  staff.flatMap((p) => (p.started && p.roles[0] && (p.active || p.left) ? [{ roleId: p.roles[0].roleId, hired: p.started, ...(p.active ? {} : { left: p.left! }) }] : []));
/** Without anyone who left on file, retention would always read 100%. */
export const enough = (own: readonly Stay[]) => own.length >= 10 && own.some((s) => s.left);

/** SAMPLE. Made-up hires over about two years for each position, the same every time. */
export function sampleStays(roleIds: readonly string[], today: LocalDate): Stay[] {
  return roleIds.flatMap((roleId) => {
    let seed = [...roleId].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
    const next = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
    return Array.from({ length: 8 + Math.floor(next() * 5) }, () => {
      const hired = addDays(today, -Math.floor(next() * 725));
      const fate = next();
      const span = next();
      const stay = fate < 0.12 ? 3 + span * 26 : fate < 0.27 ? 31 + span * 58 : fate < 0.5 ? 91 + span * 270 : null;
      const left = stay === null ? null : addDays(hired, Math.floor(stay));
      return { roleId, hired, ...(left && left <= today ? { left } : {}) };
    });
  });
}
