import type { LaborTemplate } from "../budget.js";
import { LOCAL_MINIMUM_WAGES } from "../jurisdictions.js";
import type { Location, Role } from "../types.js";

/**
 * ALBA LA FOH, "current" block of the ALBA LA 7 Day Schedule workbook (FOH tab, rows 13-20).
 * Columns: M T W R F (8h), Sa AM (0h) / Sa PM (8h), Su AM (0h) / Su PM (8h).
 * Workbook total for the hourly grid: $16,008. Shift leaders Emma + JP: $25 x 8h x 1 shift each.
 */
export const albaLA: Location = {
  id: "alba-la",
  name: "ALBA Los Angeles",
  jurisdiction: "US-CA",
  minimumWageCents: LOCAL_MINIMUM_WAGES.CITY_OF_LOS_ANGELES,
  workweekStartsOn: "monday",
};

export const foHRoles: Role[] = [
  { id: "host", name: "Host", department: "FOH", defaultRateCents: 3000, tipEligible: true, tipPoints: 0.5 },
  { id: "bartender", name: "Bartender", department: "FOH", defaultRateCents: 2100, tipEligible: true, tipPoints: 1 },
  { id: "captain", name: "Captain", department: "FOH", defaultRateCents: 2100, tipEligible: true, tipPoints: 1 },
  { id: "asst", name: "Captain Assistant", department: "FOH", defaultRateCents: 2100, tipEligible: true, tipPoints: 0.75 },
  { id: "runner", name: "Runner", department: "FOH", defaultRateCents: 2100, tipEligible: true, tipPoints: 0.6 },
  { id: "polisher", name: "Polisher", department: "FOH", defaultRateCents: 2100, tipEligible: true, tipPoints: 0.4 },
  { id: "somm", name: "Sommelier", department: "FOH", defaultRateCents: 2100, tipEligible: true, tipPoints: 1 },
  { id: "dish", name: "Dishwasher", department: "BOH", defaultRateCents: 2200, tipEligible: false },
];

const row = (m: number, t: number, w: number, r: number, f: number, saAm: number, saPm: number, suAm: number, suPm: number) => ({
  MON: m, TUE: t, WED: w, THU: r, FRI: f, SAT_AM: saAm, SAT_PM: saPm, SUN_AM: suAm, SUN_PM: suPm,
});

export const albaLAFohCurrent: LaborTemplate = {
  id: "alba-la-foh-current",
  locationId: "alba-la",
  name: "ALBA LA FOH — current",
  dayparts: [
    { id: "MON", day: 0, label: "Mon", hours: 8, start: "16:00" },
    { id: "TUE", day: 1, label: "Tue", hours: 8, start: "16:00" },
    { id: "WED", day: 2, label: "Wed", hours: 8, start: "16:00" },
    { id: "THU", day: 3, label: "Thu", hours: 8, start: "16:00" },
    { id: "FRI", day: 4, label: "Fri", hours: 8, start: "16:00" },
    { id: "SAT_AM", day: 5, label: "Sat AM", hours: 0, start: "10:00" },
    { id: "SAT_PM", day: 5, label: "Sat PM", hours: 8, start: "16:00" },
    { id: "SUN_AM", day: 6, label: "Sun AM", hours: 0, start: "10:00" },
    { id: "SUN_PM", day: 6, label: "Sun PM", hours: 8, start: "16:00" },
  ],
  lines: [
    { roleId: "host", rateCents: 3000, headcount: row(1, 1, 0, 0, 0, 0, 1, 0, 0) },
    { roleId: "bartender", rateCents: 2100, headcount: row(1, 2, 2, 3, 3, 0, 3, 0, 1) },
    { roleId: "captain", rateCents: 2100, headcount: row(3, 4, 4, 4, 5, 0, 5, 0, 3) },
    { roleId: "asst", rateCents: 2100, headcount: row(2, 3, 3, 3, 4, 0, 4, 0, 2) },
    { roleId: "runner", rateCents: 2100, headcount: row(1, 2, 2, 2, 3, 0, 3, 0, 1) },
    { roleId: "polisher", rateCents: 2100, headcount: row(0, 1, 1, 1, 1, 0, 1, 0, 0) },
    { roleId: "somm", rateCents: 2100, headcount: row(0, 1, 1, 2, 2, 0, 2, 0, 0) },
  ],
  fixed: [
    { label: "Shift leader — Emma", weeklyCents: 2500 * 8 },
    { label: "Shift leader — JP", weeklyCents: 2500 * 8 },
  ],
};

/** The "NEW" block of the same workbook (FOH tab, rows 36-43). Hourly grid total: $19,128. */
export const albaLAFohNew: LaborTemplate = {
  ...albaLAFohCurrent,
  id: "alba-la-foh-new",
  name: "ALBA LA FOH — new",
  lines: [
    { roleId: "host", rateCents: 3000, headcount: row(1, 1, 2, 2, 2, 0, 1, 0, 0) },
    { roleId: "bartender", rateCents: 2100, headcount: row(1, 2, 2, 3, 3, 0, 3, 0, 1) },
    { roleId: "captain", rateCents: 2100, headcount: row(4, 4, 4, 5, 5, 0, 5, 0, 4) },
    { roleId: "asst", rateCents: 2100, headcount: row(4, 4, 4, 5, 5, 0, 5, 0, 4) },
    { roleId: "runner", rateCents: 2100, headcount: row(1, 2, 2, 2, 3, 0, 3, 0, 1) },
    { roleId: "polisher", rateCents: 2100, headcount: row(0, 1, 1, 1, 1, 0, 1, 0, 0) },
    { roleId: "somm", rateCents: 2100, headcount: row(0, 1, 1, 1, 1, 0, 1, 0, 0) },
  ],
};
