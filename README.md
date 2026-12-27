# RPM — Restaurant People Management

Hiring, scheduling, tips and payroll for restaurant groups, built first for Prince Street Hospitality's houses (Toast POS, Paycom clock-in today).

Every screen answers three things: where you planned to be (budget), where you are (actual), and what to do about the gap.

## What's here

| Path | What it is |
|---|---|
| `packages/core` | The domain engine. Pure TypeScript, no I/O, no framework. Labor templates, schedule costing, overtime by jurisdiction, compliance flags, tip pool allocation. |
| `docs/ARCHITECTURE.md` | System shape and the build order. |
| `docs/COMPLIANCE.md` | Every wage-and-hour rule the engine applies, with its Littler source, plus open questions for counsel. |
| `docs/DECISIONS.md` | Decisions log. |

## Run it

Requires Node 22+.

```sh
npm install
npm run check   # typecheck + tests
```

## Engine at a glance

- **Labor template** (`budget.ts`): headcount per role per daypart, hours, rate — the same grid as the ALBA LA 7 Day Schedule workbook. `templateCost` prices it; `expandTemplate` turns it into open slots managers fill with names.
- **Hours** (`hours.ts`): regular / OT / double time per employee-week. Weekly OT for NY and federal; daily, weekly and seventh-day rules for California. Premiums use the weighted-average regular rate for people who work two roles.
- **Compliance** (`compliance.ts`): `evaluateSchedule` runs when a schedule is set — cost vs budget, projected OT, NY spread of hours, CA split shifts, double-booking, role not held, open slots.
- **Tips** (`tips.ts`): shift CC and cash totals split by points x hours, hours, or points. Largest-remainder rounding so CC and cash each reconcile to the cent. Non-eligible roles are refused.

Money is integer cents. Time is the location's local wall clock (`YYYY-MM-DDTHH:mm`).

## The app

`apps/web` is the manager app: company setup, team, schedule, budget, write-ups and the talking assistant.

```
npm install
npm run dev     # opens on this computer, data stays in the browser
npm run check   # types and tests
npm run build   # apps/web/dist
```

Listening uses Claude's dictation, or the browser's own speech recognition where that is missing. Claude's answers need the hosted version.
