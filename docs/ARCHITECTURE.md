# Architecture

## Shape

```
apps/
  web/        Manager + owner app (schedule, budget, tips, people, hiring)      — next
  mobile/     Employee app (availability, swaps, pay, onboarding in their language) — later
  api/        HTTP API, auth, org/role permissions, alerts                     — next
packages/
  core/       Domain engine — pure functions, fully tested                     — built
  db/         Postgres schema + migrations                                     — next
  integrations/
    toast/    Sales, tip totals, last KDS/check activity per employee          — next
    paycom/   Punch import, employee roster, payroll export                    — next
```

`core` holds every rule that costs money or creates legal exposure. The app layers call it; they never re-implement a calculation. That keeps the numbers on the schedule screen, the end-of-week report and the payroll export identical.

## Stack

- **TypeScript end to end.** One language across engine, API, web and mobile; one set of types for a shift, a punch, a tip share.
- **Postgres** for the system of record. Shifts, punches, tip pools and approvals are relational and auditable.
- **Node 22**, npm workspaces, Vitest.
- Web and mobile frameworks get picked when the first screens are built from the wireframes.

## Core concepts

| Concept | Meaning |
|---|---|
| Location | One house. Carries jurisdiction, local minimum wage override, weekly labor budget. |
| Role | Captain, runner, line cook. Default rate, department, tip eligibility, tip points. |
| Labor template | The week the owner expects to run, by role and daypart. The budget. |
| Shift | Scheduled or worked block. No `employeeId` = open slot. |
| Workweek | Monday–Sunday at PSH. All OT math runs per employee-week. |
| Tip pool | One shift's CC + cash tips and who shares in them. |
| Flag | Anything a manager or owner must see: over budget, OT, spread of hours, split shift, overlap. |

## Build order

1. **Core engine** — labor template, schedule costing, OT, compliance flags, tip pools. *Done.*
2. **Data model + Paycom/Toast import** — load real punches and tip totals for one PSH house; reproduce last week's Ingest report from raw data.
3. **Tip sheet** — replace the weekly tip sheet for one house end to end.
4. **Budget-first scheduling** — template → open slots → managers fill names → `evaluateSchedule` on set → approval routing.
5. **Real-time week view + end-of-week report** — budget / scheduled / actual by role, live.
6. **Punch verification** — clock-out vs last Toast activity, out-of-pattern shifts, next-morning confirmation.
7. **People record, hiring, onboarding.**
