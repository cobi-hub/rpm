import { addDays, type JurisdictionCode, type LocalDate } from "@rpm/core";
import type { PersonFile } from "./Person.js";

/** A shift counts as 8 hours when hours are said as days. */
export const DAY_HOURS = 8;
export const asDays = (hours: number) => `${Number((hours / DAY_HOURS).toFixed(1))} ${hours === DAY_HOURS ? "day" : "days"}`;

export type BankId = "sick" | "unpaid" | "given";
export interface Bank {
  id: BankId;
  name: string;
  hours: number;
  used: number;
  /** The first day it can be used, when the law allows a wait. */
  from?: LocalDate;
}

/**
 * What the law gives everyone the day they start, given all at once. Checked Dec 27, 2026:
 * New York State and City: 40 paid hours, 56 with 100 or more employees. City: 32 unpaid hours on top, from day one
 * (nyc.gov, Protected Time Off FAQs). California: 40 hours or 5 days (dir.ca.gov, paid sick leave FAQ).
 * City of Los Angeles: 48 hours (wagesla.lacity.gov, 2026 notice). In California it can be used from the 90th day.
 */
export function legalHours(code: JurisdictionCode, cityOfLA: boolean, employees: number): { sick: number; unpaid: number; wait: number } {
  if (code === "US-CA") return { sick: cityOfLA ? 48 : 40, unpaid: 0, wait: 89 };
  if (code === "US-FED") return { sick: 0, unpaid: 0, wait: 0 };
  return { sick: employees >= 100 ? 56 : 40, unpaid: code === "US-NY-NYC" ? 32 : 0, wait: 0 };
}

/** When the current bank started: January 1 in New York, the work anniversary in California. */
export function yearStart(code: JurisdictionCode, started: LocalDate | "" | undefined, today: LocalDate): LocalDate {
  const jan = `${today.slice(0, 4)}-01-01`;
  if (code !== "US-CA" || !started) return jan;
  if (started > today) return started;
  const day = started.slice(5) === "02-29" ? "03-01" : started.slice(5);
  const this_ = `${today.slice(0, 4)}-${day}`;
  return this_ <= today ? this_ : `${+today.slice(0, 4) - 1}-${day}`;
}

const MANAGER = /\b(manager|director|chef|gm|agm)\b/i;
export const isManager = (p: PersonFile, positions: readonly string[]) => p.manager ?? positions.some((n) => MANAGER.test(n));

/** Everything counts down from here. Nothing is typed except the days a manager is given. */
export function banks(p: PersonFile, manager: boolean, code: JurisdictionCode, cityOfLA: boolean, employees: number, today: LocalDate): Bank[] {
  const law = legalHours(code, cityOfLA, employees);
  const since = yearStart(code, p.started, today);
  const until = `${+since.slice(0, 4) + 1}${since.slice(4)}`;
  const used = (id: BankId) => (p.records ?? []).reduce((n, r) => n + (r.kind === "leave" && r.group === id && r.date >= since && r.date < until ? r.hours ?? 0 : 0), 0);
  const ready = p.started && law.wait ? addDays(p.started, law.wait) : undefined;
  const out: Bank[] = [];
  if (manager && p.daysGiven !== undefined) out.push({ id: "given", name: "Days off", hours: p.daysGiven * DAY_HOURS, used: used("given") });
  if (law.sick) out.push({ id: "sick", name: "Paid sick and safe days", hours: law.sick, used: used("sick"), ...(ready && ready > today ? { from: ready } : {}) });
  if (law.unpaid) out.push({ id: "unpaid", name: "Unpaid days", hours: law.unpaid, used: used("unpaid") });
  return out;
}
