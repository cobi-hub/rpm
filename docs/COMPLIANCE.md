# Compliance rules in the engine

Source of record: the Littler guides in My Drive/RPM (2026 editions). Every rule below is implemented in `packages/core/src/jurisdictions.ts`, `hours.ts` and `compliance.ts` and covered by tests.

## Minimum wage (2026)

| Jurisdiction | Rate | Source |
|---|---|---|
| NYC, Nassau, Suffolk, Westchester | $17.00 | Littler on New York, Table 9 |
| NY remainder of state | $16.00 | Littler on New York, Table 9 |
| California | $16.90 | Littler on California, §3.3(b)(i) |
| City of Los Angeles | $18.42 (adjusts July 1) | Littler on California, Table 10 |
| Federal | $7.25 | Littler on Federal Wage and Hour |

NY and CA adjust every January 1; City of LA every July 1. Rate tables must be versioned by effective date before they drive real payroll.

## Overtime

- **NY and federal:** 1.5x after 40 hours in the workweek. No daily overtime.
- **California:** 1.5x after 8 hours in a day or 40 in a week; 2x after 12 in a day. Seventh consecutive day worked in one workweek: first 8 hours at 1.5x, beyond 8 at 2x. Daily OT hours do not count toward the weekly 40. (Littler on California, §3.3(c))
- Premiums use the weighted-average regular rate when someone works more than one rate in a week.

## New York spread of hours

Hospitality employees get one extra hour at the basic minimum wage on any day whose spread — first start to last end, breaks included — exceeds 10 hours, regardless of their rate. Example from Littler: 10:00–14:00 plus 16:00–21:00 is an 11-hour spread and earns the premium. NY hospitality has no split-shift premium. (Littler on New York, §3.5(b)(iii))

## California split shift

A split shift is a workday interrupted by an unpaid, non-working period set by the employer, other than a meal break of one hour or less. Premium: (hours worked + 1) x minimum wage (local rate if higher), minus what the employee already earned that day, floored at zero. (Littler on California, §3.5(b)(iii))

## NY tip credit (2026)

| | Min wage | Tip credit | Cash wage | Tip threshold |
|---|---|---|---|---|
| Service employee, NYC area | $17.00 | $2.85 | $14.15 | $3.65/hr |
| Food service worker, NYC area | $17.00 | $5.65 | $11.35 | — |

Requires written notice before employment and weekly recording of the allowance. California allows no tip credit. (Littler on New York, Tables 10 & 12)

## Not yet in the engine

- Tip-credit overtime math for NY tipped employees.
- Non-discretionary bonuses in the regular rate.
- CA meal and rest period premiums.
- CA reporting-time pay.
- NYC Fair Workweek (predictive scheduling) — applies to fast food and retail; confirm it does not reach full-service houses.
- LA hotel worker minimum wage, if any house sits in a hotel.

## Questions for counsel

1. Tip pool eligibility by state: which PSH roles may share (polishers, reservationists, barbacks, expo, shift leaders)? The Littler guides do not cover NY or CA tip-pool participant rules.
2. Can CC processing fees be deducted from CC tips before the pool is split, in NY and CA?
3. Cash tip distribution: may cash be paid out in whole dollars with the remainder carried to the next pool, or must every pool reconcile to the cent?
4. NY spread of hours: does a shift that starts one day and ends past midnight count toward that day's spread?
5. What records must RPM retain, for how long, to defend a wage-and-hour claim (punch edits, schedule changes, tip sheets, approvals)?

## Waiting for Jen

- Which write-up reasons are acceptable in each state. The list in the app is a placeholder.
- Whether both the manager and the employee must sign a write-up. The app asks for both, or a note that the employee declined.
- What notice staff need before a tip pool changes.
- Whether an offer has to say how many hours a person will get, and what happens if they get fewer. The sample offer shows about 32 a week.
