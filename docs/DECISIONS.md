# Decisions

| Date | Decision |
|---|---|
| 2026-11-04 | TypeScript monorepo (npm workspaces). Domain engine in `packages/core`, pure functions, no I/O. |
| 2026-11-04 | Money is integer cents. Time is local wall clock per location; zone conversion happens at import and display. |
| 2026-11-04 | Workweek is Monday–Sunday, matching PSH's Sunday pay-week close. |
| 2026-11-04 | Littler 2026 guides are the legal source of record. Every rule cites its section. |
| 2026-11-04 | Tip pools split CC and cash separately, largest-remainder rounding, so each reconciles to the cent. |
| 2026-11-04 | Git history lives on GitHub. My Drive/RPM/code holds a working copy without `.git` or `node_modules`; Google Drive sync corrupts git repositories. |

## December 27, 2026: first working app

- **Font is Helvetica Neue** everywhere, replacing Inter from the wireframes. iPhone and Mac both have it built in, and those are the first devices.
- **Web app first** (`apps/web`, React and Vite). One build runs on iPhone and Mac. A store app can come later on the same core.
- **Hosted as a private Claude artifact for now.** It gives us sign-in, shared data, speech and Claude with no servers or API keys. Screens only touch `Store`, `useClaude` and `useVoice`, so moving to our own API means replacing those three files.
- **Flow:** company details, build or import the team, then a home screen where you say what you need.
- **The assistant opens forms, it does not save them.** Write-ups and new people wait for a tap on Save. Anything it does change can be undone.
- **Simple requests never wait for Claude.** "Write up Juan" and "open the schedule" are read on the device (`intents.ts`). Questions and longer requests go to Claude.
- **Everything stored is limited to the owner and editors**, because it holds pay rates and write-ups. No Social Security or bank numbers are collected.

## Look and setup (Dec 27, 2026, from Cobi)

- The app should feel like buying from the Apple Store: clean and slick. White space, large Helvetica Neue, big choices, one clear action. Black is ink and buttons; orange only marks something to look at. We take the feel, none of Apple's assets or wording. Always light, whatever the device setting.
- Setup opens on a black screen with white words ("Welcome." then "Let's set up your restaurant."), which opens into a white screen: upload a document, or restaurant name, address and EIN.
- Never ask what an earlier answer already says. The address is required and decides the wage rules (`places.ts`), so there is no "Where is the restaurant?".
- Pay schedule is never asked. It is preset to weekly and can be overridden. Weekly is what New York generally requires for restaurant staff (dol.ny.gov/frequency-pay-faq) and always satisfies California's twice a month (dir.ca.gov/dlse/FAQ_PayDays.htm). An override that may break New York's rule shows a warning.
- Address lookup runs through the viewer's own Firecrawl connection, after a pause in typing. Without it, the full address can be typed.
