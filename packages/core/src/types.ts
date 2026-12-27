import type { Cents } from "./money.js";
import type { LocalDate, LocalDateTime } from "./time.js";
import type { JurisdictionCode } from "./jurisdictions.js";

export type Department = "FOH" | "BOH" | "MGMT";

export interface Role {
  id: string;
  name: string;
  department: Department;
  /** Default hourly rate for budgeting. Individual employees can carry their own rate. */
  defaultRateCents: Cents;
  /** Whether people in this role may receive a share of a tip pool. Set per house with counsel. */
  tipEligible: boolean;
  /** Weight in a points-based tip pool (e.g. captain 1.0, assistant 0.75). Undefined = not in the pool. */
  tipPoints?: number;
}

export interface Location {
  id: string;
  name: string;
  jurisdiction: JurisdictionCode;
  /**
   * Local minimum wage override when a city/county ordinance beats the state rate
   * (e.g. City of Los Angeles). Leave undefined to use the jurisdiction default.
   */
  minimumWageCents?: Cents;
  /** First day of the workweek. PSH: Monday (pay week closes Sunday). */
  workweekStartsOn: "monday";
  /** Weekly labor budget, the number the owner cares about. */
  weeklyLaborBudgetCents?: Cents;
}

export interface Employee {
  id: string;
  name: string;
  /** Roles this person can work, with optional per-person rate and tipped status. Both default to the role's. */
  roles: ReadonlyArray<{ roleId: string; rateCents?: Cents; tipped?: boolean }>;
  preferredLanguage?: string;
}

/**
 * One scheduled or worked shift. A scheduled slot with no employeeId is an open slot
 * the manager still has to fill ("four captains Tuesday, names TBD").
 */
export interface Shift {
  id: string;
  locationId: string;
  roleId: string;
  employeeId?: string;
  start: LocalDateTime;
  end: LocalDateTime;
  /** Unpaid meal break inside this shift, in minutes. */
  unpaidBreakMinutes?: number;
  /** Rate for this shift. Falls back to employee rate for the role, then role default. */
  rateCents?: Cents;
}

export interface Workweek {
  locationId: string;
  weekStart: LocalDate;
}
