import type { Cents } from "./money.js";
import type { LocalDate } from "./time.js";

/**
 * Wage-and-hour rules by jurisdiction. Every figure carries its source.
 * Source of record: the Littler guides in My Drive/RPM (2026 editions).
 * Rates change every January 1 (NY, CA) and July 1 (City of LA) — use
 * jurisdictionOn(code, date) wherever a rate matters, so a change applies from its own day.
 */
export type JurisdictionCode = "US-FED" | "US-NY-NYC" | "US-NY-REST" | "US-CA";

export interface OvertimeRules {
  /** Overtime (1.5x) after this many minutes in the workweek. */
  weeklyOtAfterMinutes: number;
  /** Daily overtime (1.5x) after this many minutes in a workday. */
  dailyOtAfterMinutes?: number;
  /** Daily double time (2x) after this many minutes in a workday. */
  dailyDtAfterMinutes?: number;
  /**
   * California seventh-day rule: on the 7th consecutive day worked in one workweek,
   * first 8 hours at 1.5x, beyond 8 at 2x.
   */
  seventhConsecutiveDay?: boolean;
}

export interface TipCreditRule {
  /** Maximum hourly tip credit. */
  creditCents: Cents;
  /** Minimum cash wage paid by the employer. */
  cashWageCents: Cents;
  /** Average hourly tips an employee must receive before the credit is allowed. */
  tipThresholdCents?: Cents;
}

export interface Jurisdiction {
  code: JurisdictionCode;
  name: string;
  effectiveDate: string;
  minimumWageCents: Cents;
  overtime: OvertimeRules;
  /**
   * NY Hospitality Industry Wage Order: one extra hour at minimum wage when the workday spread
   * (first start to last end, breaks included) exceeds 10 hours, regardless of rate.
   */
  spreadOfHours?: { thresholdMinutes: number };
  /**
   * CA split-shift premium: one hour at minimum wage, reduced by any amount the day's
   * pay already exceeds minimum wage for hours worked. Meal breaks of one hour or less
   * do not create a split.
   */
  splitShiftPremium?: { maxMealBreakMinutes: number };
  /** Undefined = no tip credit allowed in this jurisdiction. */
  tipCredit?: { serviceEmployee?: TipCreditRule; foodServiceWorker?: TipCreditRule };
  sources: string[];
}

export const JURISDICTIONS: Readonly<Record<JurisdictionCode, Jurisdiction>> = {
  "US-FED": {
    code: "US-FED",
    name: "Federal (FLSA)",
    effectiveDate: "2009-07-24",
    minimumWageCents: 725,
    overtime: { weeklyOtAfterMinutes: 40 * 60 },
    tipCredit: { foodServiceWorker: { creditCents: 512, cashWageCents: 213 } },
    sources: ["Littler on Federal Wage and Hour Obligations (2026), §1.4(c)"],
  },
  "US-NY-NYC": {
    code: "US-NY-NYC",
    name: "New York — NYC, Nassau, Suffolk, Westchester",
    effectiveDate: "2026-01-01",
    minimumWageCents: 1700,
    overtime: { weeklyOtAfterMinutes: 40 * 60 },
    spreadOfHours: { thresholdMinutes: 10 * 60 },
    tipCredit: {
      serviceEmployee: { creditCents: 285, cashWageCents: 1415, tipThresholdCents: 365 },
      foodServiceWorker: { creditCents: 565, cashWageCents: 1135 },
    },
    sources: [
      "Littler on New York (2026), Table 9 (minimum wage)",
      "Littler on New York (2026), Tables 10 & 12 (tip credits)",
      "Littler on New York (2026), §3.5(b)(iii) (spread of hours, Hospitality Industry Wage Order)",
    ],
  },
  "US-NY-REST": {
    code: "US-NY-REST",
    name: "New York — remainder of state",
    effectiveDate: "2026-01-01",
    minimumWageCents: 1600,
    overtime: { weeklyOtAfterMinutes: 40 * 60 },
    spreadOfHours: { thresholdMinutes: 10 * 60 },
    tipCredit: {
      serviceEmployee: { creditCents: 270, cashWageCents: 1330, tipThresholdCents: 340 },
      foodServiceWorker: { creditCents: 530, cashWageCents: 1070 },
    },
    sources: ["Littler on New York (2026), Tables 9, 11 & 13; §3.5(b)(iii)"],
  },
  "US-CA": {
    code: "US-CA",
    name: "California",
    effectiveDate: "2026-01-01",
    minimumWageCents: 1690,
    overtime: {
      weeklyOtAfterMinutes: 40 * 60,
      dailyOtAfterMinutes: 8 * 60,
      dailyDtAfterMinutes: 12 * 60,
      seventhConsecutiveDay: true,
    },
    splitShiftPremium: { maxMealBreakMinutes: 60 },
    // California does not allow a tip credit.
    sources: [
      "Littler on California (2026), §3.3(b)(i) (state minimum wage $16.90)",
      "Littler on California (2026), Table 10 (City of Los Angeles $18.42, adjusts July 1)",
      "Littler on California (2026), §3.3(c) (daily/weekly/seventh-day overtime)",
      "Littler on California (2026), §3.5(b)(iii) (split shifts)",
    ],
  },
};

/** Known changes, by the first day they apply. Only rates that are already law go in here. */
const CHANGES: Partial<Record<JurisdictionCode, readonly { from: LocalDate; minimumWageCents: Cents }[]>> = {
  "US-CA": [{ from: "2027-01-01", minimumWageCents: 1740 }],
};
/** The rules as they stand on one day. A week that crosses January 1 has two sets of rates. */
export function jurisdictionOn(code: JurisdictionCode, date: LocalDate): Jurisdiction {
  const j = JURISDICTIONS[code];
  const now = CHANGES[code]?.filter((c) => c.from <= date).at(-1);
  return now ? { ...j, effectiveDate: now.from, minimumWageCents: now.minimumWageCents } : j;
}

/** Local minimum wage ordinances referenced by locations. */
export const LOCAL_MINIMUM_WAGES = {
  CITY_OF_LOS_ANGELES: 1842,
} as const satisfies Record<string, Cents>;

export function minimumWageFor(j: Jurisdiction, localOverrideCents?: Cents): Cents {
  return Math.max(j.minimumWageCents, localOverrideCents ?? 0);
}
