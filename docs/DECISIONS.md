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

## Positions, people files and budget (Dec 27, 2026, from Cobi)

- The logo is optional, on the first white setup screen, and shows in the top bar.
- (Replaced, see "No positions page" below.) Positions and rates used to come before the team.
- Adding a person: position, then the rate fills in, then "Are they tipped?".
- From Team, a click opens the person's full file. From the schedule and budget, a click opens a quick card (photo, days, hours, pay), and one more opens the full file.
- The file follows the wireframes. Hours worked, tips, pay statements and on-time record are left out until there is a time clock and payroll. Documents are tracked, not stored.
- The budget is "Create a budget" and starts blank. The ALBA LA workbook numbers are one click away.
- "Start over" on home clears everything, after a confirmation, and can be undone.
- Sales are never typed in. They come from Toast or whichever register the restaurant picks. Until one is connected, `pos.ts` fills recent weeks with sample figures, marked as samples. Toast: read-only "standard API access" credentials come from Toast Web and need Restaurant Management Suite Essentials or higher (doc.toasttab.com). Projection (`sales.ts`): the same week last year if entered, else the ALBA LA 2025 actuals, else the 2026 plan; times the recent trend; times the manager's own percentage for market factors. Holidays are flagged, not priced in. Both projection workbooks hold Cucina Alba LA's 2025 actuals, so Alba NY has a plan only.
- The file does not show which days someone can work: it took too much room and changes often. It stays on the quick card, the Team list and Edit.
- "Equipment" is "Loaned company property", grouped as Computers, Uniform, Keys and Equipment.
- Everyone has a drawn stand-in (`faces.png`, made from the Notionists set by Zoish, CC0) until a real photo is added.
- The budget prices each position at the average pay of the active people who hold it, and at the position's own rate until someone does.
- Openers and closers are part of the schedule, not the budget. An opener or closer works the usual hours an hour earlier or later, or copies the times already used that week.
- A budget headcount far above the rest of its row (more than double, and at least 4 more) flashes red and asks before it saves (`odd.ts`).
- "Duplicate last week" sits beside "Fill with no overtime" on the schedule. It replaces any names already in the week and can be undone. Also on Home and by voice.

## Write-ups (Cobi, Dec 27 voice call)

- The person comes from a drop-down of the team. Reasons come from a fixed list and nobody can write their own.
- The reasons are a placeholder. Jen still has to say which are acceptable in each state, and whether both signatures are required. `reasonsFor(place)` is where each state's list goes.
- The manager signs, then the employee. If the employee won't sign, a witness is recorded. Editing clears the signatures. Backup can still be added after signing, marked with when.
- Backup is photos, PDFs, MP4 videos and links. Files are stored with the app, not in the database.
- Cameras are a dummy until there is an API or partner. The camera layout and stills in `cameras.ts` and `CameraStill.tsx` are made up and always marked as samples. The likely cameras come from the person's shift that day, or their usual position.

## Best practices (Cobi, Dec 27 voice call)

- A "Best practices" button at the top right opens a panel on the right, or a sheet on iPhone. Ideas for the current screen come first. Add more in `practices.ts`.
- With overtime in the week being viewed, the panel says what is causing it for each person and what to try.

## Screens on sample data (Dec 27, 2026)

Cobi asked for the original wireframes to be worked into the app, with dummy information where nothing is connected yet.

- Hours and tips, Inbox, Tonight, Hiring (with first-day paperwork), HR cases, All restaurants and Your staff's app use made-up people and numbers. Each says so at the top, and what it is waiting for.
- Choices made on them are kept in `company/demo`, apart from real records. Nothing on them is sent to anyone.
- The inbox also lists real items first: unsigned write-ups, a schedule that isn't set, and overtime.
- Hiring lists people by how far along they are. It never scores or ranks them.
- First-day paperwork doesn't collect dates of birth, Social Security numbers, document numbers, tax forms or bank details until there is a secure place to keep them.
- HR cases name who should and shouldn't see a case. That is not enforced until people have their own sign-ins.

## Homepage menu and the new hire's iPad (Dec 27, 2026)

- Cobi: the extra screens go in a menu at the top left, not stacked at the bottom of the homepage. The homepage keeps the voice button and four tiles.
- Cobi: first-day paperwork opens on an iPad for the new hire, not on the manager's dashboard. The new hire's side shows no menus or notices from ours. The manager's own part, looking at the I-9 documents, stays on the dashboard.
- Until new hires have their own way in, a Mac shows that screen drawn as an iPad, and an iPad shows it full screen. It is not locked: anyone holding it can go back to the dashboard.
- Continue is never greyed out in the paperwork. It says what is missing instead.

## Inbox by role (Dec 27, 2026)

- Cobi: the inbox follows who is signed in. The owner gets only the owner's items, a general manager theirs, HR theirs, set by each person's permission.
- Until people have sign-ins, a "See it as" switch shows each one. It is a view, not a lock.
- Cobi: nobody can just mark tips closed. The inbox has no such button. A night leaves the inbox only when every issue is settled and the night is locked in Hours and tips, and taking back an answer opens it again.

## No positions page (Dec 27, 2026)

- Cobi: remove "Positions and pay" entirely. People in one position earn different amounts, so one rate per position is wrong. Pay belongs to the person and shows on the Team roster.
- A position exists because someone holds it or the budget uses it. Pick a usual name or type your own when adding a person, or on the budget.
- A new person's rate is blank, unless at least two tipped people already hold that position at the same rate.
- `setup/positions` is still stored. Its rates are only an estimate for the budget until someone holds the position.

## Hours and tips (Dec 27, 2026)

- Cobi: no "a point" figure. Problems such as a missed clock-out show in red, on the list and in the person's week, with a Fix button that asks what happened.
- Overtime and state extra pay are approvals, not mistakes, so they stay black.
- Cobi: "Close" is called "Open to approve", with a red count of what needs a look. The menu shows the same count.
- Cobi: the week ends with totals by position and "A captain who works 5 days, 40 hours makes about X in tips": the position's tips for the week, divided by its hours, times 40.
- Cobi: a switch turns the pool off for houses where tips are direct. Then each person keeps the tips from their own checks. Tipping out support staff in such a house is not built.
- Cobi: attendance says "Create action", not "Log a day".

## Time off and reviews on the person's file (Dec 27, 2026)

- Cobi: time off is a countdown. Days are banked the minute someone is hired, automatically. Only managers' days are typed in.
- Automatic means the paid sick and safe leave the location requires, given all at once (`leave.ts`, with sources). New York City also adds 32 unpaid hours. A shift is counted as 8 hours.
- A manager is anyone whose position name says so (manager, director, chef), or who is marked as one on their file. They keep the legal days too.
- Open for Jen: the amounts, carrying unused days into the next year (not built), and head count across all restaurants (the app only counts this team, which matters at 100 employees in New York).
- Cobi: reviews are two things. Guest ratings come from surveys in the reservation system, mostly for captains and servers. Manager reviews record who sat down with them, what they were told and what to work on.
- Only the made-up team shows a made-up guest rating. Real people show nothing until a reservation system is connected.

## What the wireframes had (Dec 28, 2026)

Cobi asked for the original wireframes to be pulled in. These were missing or cut down, and are now in.

- Write-ups have a step: verbal, written, final, suspension, termination. The app suggests the next one from write-ups for the same reason in the last year, and never suggests past a final warning (`fair.ts`). Jen has to confirm the steps.
- Attendance from the last 90 days can be attached. Excused days and time off are never offered. The wording check points at opinions and protected subjects. It only points, it never blocks, and it can miss things.
- Staff reach HR by video, phone or in writing. A call is recorded only if everyone agrees, in every state. Captions, translation and the list of who opened a case are samples.
- Look ahead shows the week by day. Holidays, projected sales and staff cost come from the app. Weather, bookings, events and each day's part of the week are samples.
- The person's file compares pay and late days only with others in the same position, and says when pay hasn't changed in 12 months. Hours and tips over time are samples for the made-up team only.
- Tips: private parties and lunch can each have their own pool. Both are off until switched on.
- Hiring shows made-up nearby pay, and has the application on the iPad. Nothing typed, photographed or scanned there is kept. Candidates are still never ranked. The nine notices follow the New York wireframe, and Jen has to confirm them for each state.
- Still not built: general manager sign-off on a write-up, real explainer videos, chasing a past employer for a reference.

## Schedule warnings and clock-outs (Dec 28, 2026)

- Cobi: fix the bad weeks the scheduler let through. It now warns about short rest, seven days in a row, a day the person can't work, a position they don't hold, and more hours than they agreed to (`watch.ts` in core). Rest and days in a row are checked across the week before and after.
- Cobi: closing at 2 am and being back the next day can really happen. Warnings never block. "It's fine" keeps the shift and quiets the warning until the facts behind it change.
- "Fill with no overtime" and the suggested person never create one of these.
- Short rest is under 10 hours, my suggestion. Cobi hasn't picked a number. Whether New York requires a day off each week is open for Carolyn.
- Cobi: a punch that runs until the clock resets is someone who forgot to clock out. It is treated as a missed clock-out, and only the scheduled hours count until it is fixed. The sample clock resets at 4 am, and anything over 14 hours is treated the same way.

## Who can see what (Dec 28, 2026)

- Cobi: five levels to start, owner, HR, general manager, manager and employee, easy to change later. What each can do is tick boxes, because some owners are more hands-on than others. All of it is in `apps/web/src/access.ts`.
- Cobi: the general manager handles payroll problems and raises. The general manager's own pay goes to HR or an owner. At Cobi's restaurants only the owner can change it, which is the starting answer.
- Nobody below an owner can change pay at their own level, which covers their own. No tick box turns that on.
- Being allowed to do something and getting it in the inbox are separate ticks. An owner can keep the power to give a raise without being asked about every one.
- My starting answers, not Cobi's: a manager builds the schedule and writes people up but doesn't see pay. HR cases go to HR and the owner.
- "See the app as" shows any level. It is a view, not a lock. Real locks need sign-ins and our own server, because the artifact's database only knows its owner and editors and can't hide one person's pay from another.
- Cobi: guest ratings come from Resy and Bilt.
- Cobi: staff clock in on a shared iPad at the restaurant, never on a phone. A restaurant that clocks in on its POS can keep doing that and RPM reads the hours. The staff app has no clock-in button.

## House rules, sides of the house and the roster (Dec 28, 2026)

From Cobi on a call unless marked as ours.

- **Toggles over fixed answers.** How a restaurant runs is a setting on House rules (`houserules.ts`). What the law requires has no switch. Starting values for rest (10 hours), deadlines, and approval limits ($500 over, 5 hours of overtime) are ours.
- **Swaps.** Same position and no overtime goes through alone. Anything else, or everything when approval is on, comes as a yes or no.
- **Who runs it.** A general manager, a chef (ROMY) or the owner. A chef who runs it gets what a general manager gets. That only the owner changes that chef's pay is ours.
- **Front and back of house.** One schedule, each side can be built by its own manager. Seeing or changing the other side is a tick box.
- **Team is only a roster.** Sort by name or position, pick a side, clear. Availability and hours live in Schedule.
- **Messages.** To one person or a group. RPM can't send yet, so it opens the phone's or Mac's own Messages or Mail. Group mail uses bcc so nobody sees anyone else's address.
- **Narrowing by position** in Schedule and Budget never changes the totals at the top, so it can't hide a week that is over.
- **Sales under the days.** Same week last year and projected, in dollars and covers, plus bookings and private events. Can be hidden. Daily splits, covers, bookings and events are samples until connected. Seeing them is a tick box, on for managers (ours).
- **Tipping out with no pool** is a toggle, off to start. Cobi doesn't know the answer yet.
- **Next: sign-in with Face ID** on people's own devices, where the device checks the face and RPM never holds it. No face matching on the shared iPad until Carolyn answers.

## Kitchen, short labels, events and dining rooms (Dec 28)

- Back of house comes from the BOH tab of the ALBA LA 7 Day Schedule workbook: positions, rates and headcounts. The names in the workbook look real, so every person in the app is made up, and their pay averages to the workbook's rate. The two managers with no rate, and Pizza (nobody scheduled), are left out. The workbook costs the two weekend day dishwashers at 8 hours but heads the column 6, so the app is $88 lower.
- Schedule uses shorthand: SWLY, Projected, Booked, "Sample". Cards say who, what and when. The explanation is under Details. At most four cards show until "Show more".
- Dining rooms are added in setup or Company details. A room flagged "Schedule staff for it" gets its own line under the days, and someone can be put in it any day. They are extra to the budgeted slots.
- Private events are samples in the first flagged room. An event with nobody on it gives a heads-up that never blocks the schedule.

## Labor target and suggested changes (Dec 28)

- Budget has a labor target: hourly staff cost as a percent of projected sales. It starts at 30% (our starting number, not Cobi's), the restaurant changes it, and 0 turns it off.
- Suggested changes live on Schedule, as Cobi asked, not on Budget. They show when the week is over the target, or projected 10% or more slower or busier than the last four weeks.
- Each one changes one position by one person on one day. "Do it" changes that week only (`Week.changes`), never the usual budget. If every spot is taken, the person with the most hours comes off, and the card names them first. "Skip" hides it for the week.
- Nobody's last person is ever cut, and at most eight show.

## Dashboard, daily log and schedule views (Dec 28)

- **Home** keeps its four buttons. Under them: an outstanding checklist of real open items (each opens where it gets fixed), then the week's weather and what's coming up.
- **Messages and Alerts** sit at the top right of every management screen with counts. They open the inbox.
- **Retention** is the share of new hires still here after 30 days, 90 days and a year, by position. People hired too recently to have reached a mark are left out of it. Removing someone now saves their last day, so real numbers can replace the sample.
- **Timeliness**: late is more than 5 minutes after the start (ours). Mostly tardy is a label for a pattern, never a score. No mood or happiness measure, by Cobi's choice.
- **Daily log** covers what Kronto's does, in our own layout and words. Figures are samples until the register and time clock are connected. Shift notes ask three things: how was service, did anything break, anything else to log. One set per night, in `logs/<date>`. Something broken stays on the home checklist until it's marked fixed.
- **Tapping a name** opens a quick card. "See more" opens the full file.
- **Schedule** switches between shifts by position, people by position, and people by front or back of house.
- We match what a competitor's page does, never its screen, wording, graphics or code.

## Dec 28: requests, budget figures, a quieter Schedule
- Schedule opens on the schedule. To-dos, money, sales and events sit in one line above it, closed until asked for, and stay as the person left them (kept per device). A brand new week or team starts with To do open, because the first step lives there. Asked for by Cobi: "I can just look at the schedule and I don't have to scroll through all of this stuff."
- Every to-do can be hidden. Hidden ones are counted under To do and can come back, and a hidden warning still shows in "Set this schedule?". A day with a private event keeps a small Event mark, red while nobody is on it.
- Every name shows its hours ("Jen A. 4p–12a"). Positions fold down to a count.
- Side and positions are one small dropdown everywhere a list can be narrowed (Schedule, Budget, Requests, Retention, Timeliness, messages).
- Requests: coverage, time off and availability, split into waiting on you and waiting on teammates. Same ground as Kronto, own look and wording. Swaps that meet the house rules skip the manager. All sample requests.
- Budget leads with sales forecast, target labor, budgeted hours and budgeted dollars. Budgeted dollars is forecast times target, kept apart from what the plan costs. The forecast opens by day with average week, seasonality and week forecast, and is the same number as Projected on Schedule.
- Made-up history (tardiness, pay, reviews) only shows for made-up people: a sample person renamed to a real name loses it.
- Mac navigation is a slim strip of icons down the left that opens over the page on hover or keyboard focus, with every other screen under the main four. iPhone keeps its tabs and menu, and so does an iPad, which has no hover.

## Dec 28: overtime, spread of hours and tips follow the guides
- The regular rate is everything earned for the hours worked (cash wages, tip credit taken, a service charge paid as wages) over the hours. New York tipped overtime at $11.35 for 43 hours is $513.55, not $505.08. Schedule's overtime estimates use the same math.
- Spread-of-hours and split-shift pay belongs to the person who earned it, and has its own column in the payroll copy, as do overtime and party service charges. People now add up to the week's total.
- New York: a party's service charge is wages for the people who worked it. California is unchanged until counsel answers.
- Overtime and spread of hours lead the page, with hours or days and dollars. Approving means "seen". It never decides whether it's paid.
- A manager in the tip pool is a red problem with a Fix. In New York a position off the state's list says to ask a lawyer first.
- What needs real punches says "Not checked yet": side work, short tips, breaks, people sent home early.
- Minimum wage goes by date: California is $17.40 from January 1, 2027. The New York proposal for March 2027 isn't law, so it isn't in.
- Not built: the card fee setting, hours added up across related restaurants, and the manager check on the restaurant's own team. The last two need sign-ins and one person linked between restaurants.

## One hire, from application to first shift (Dec 28, 2026)

- Cobi wants to show the team "a proper hiring from A to Z". One made-up person, Carmen V., is followed through every step: applies on the iPad, picks a time to meet, trial shift, offer, paperwork, first shift. Each step has the manager's side and the new hire's side, with a clear way back. "Start this hire over" clears the person, their shifts and their answers.
- Finishing the paperwork adds them to Team and Schedule in one step that one Undo takes back. Nobody is scheduled before the paperwork is done. If the first day has no open slot, they join as one extra.
- Nothing personal is stored: only which button was tapped. No ID, Social Security number or signature. Nothing is sent to anyone.
- Employee screens: language first, one thing per screen, big buttons with a picture and a word, and a read-aloud button (Cobi: many staff don't speak English, so it must explain itself).
- English and Spanish to start; French, Creole and others later. All staff wording lives in `apps/web/src/words`, one file per language.
- Our Spanish is our own wording and needs a Spanish speaker's check. Form I-9 stays in English; the app never says which documents to bring.
- Waiting: offer letter and rejection wording (Jen), confidentiality agreement and trial-shift pay and paperwork (Carolyn).
- Schedule: to-dos, budget, sales and events are rows beside "Fold all", closed by default. Shift times sit under the name.

## The new hire's screens follow the wireframes (Dec 29, 2026)

- Cobi, on questions Claude had written for the application: "this is not what we discussed", and "Whatever we had in the wireframe, I think was correct." **Don't invent questions for staff screens.** The source is the "iPad onboarding" set in Restaurant People App Wireframes.
- The iPad has the wireframes' eight screens in their order: language, apply, offer, photo and ID, Form I-9, tax and pay, notices, done. This replaces the one-question-at-a-time version above, and the phone screens for picking a time and answering a trial shift. The manager books the interview, and can hold a trail shift.
- Later decisions kept over the wireframes: English and Spanish only for now; no face match between the ID and the photo, and no signing or bank sharing by face, until Carolyn answers.
- California swaps in its own forms (DE 4), notices and no tip credit. The wireframes only cover New York.
