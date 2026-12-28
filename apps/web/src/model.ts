import {
  LOCAL_MINIMUM_WAGES, addDays, albaLAFohCurrent, albaLAFohNew, at, bestOvertimeFix, bestWatchFix, evaluateSchedule, openSlots, rankCandidates, templateCost, watchWeek, weekdayOf,
  type AssignedShift, type Daypart, type Flag, type JurisdictionCode, type LaborTemplate, type LocalDate, type Location, type OpenSlot, type ShiftPart, type StaffingContext, type StaffMember, type Watch,
} from "@rpm/core";
import { ALL_ROLES, isBlank, roleName } from "./positions.js";
import { HOUSE_RULES } from "./houserules.js";
import { eventKey, eventsIn, roomDay, staffOn, type PrivateEvent, type Room } from "./events.js";
import { EVERYONE, inFocus, rolesOn, type Focus, type Side } from "./sides.js";

/** One restaurant for now. Paths already carry its id, so a second one is a new id, not a new layout. */
export const HOUSE_ID = "main";

/** Where the restaurant is decides which wage rules the schedule is checked against. */
export const PLACES = [
  { id: "la", rules: "City of Los Angeles", jurisdiction: "US-CA", minimumWageCents: LOCAL_MINIMUM_WAGES.CITY_OF_LOS_ANGELES },
  { id: "ca", rules: "California", jurisdiction: "US-CA" },
  { id: "nyc", rules: "New York City area", jurisdiction: "US-NY-NYC" },
  { id: "ny", rules: "New York State", jurisdiction: "US-NY-REST" },
  { id: "us", rules: "Federal", jurisdiction: "US-FED" },
] as const satisfies readonly { id: string; rules: string; jurisdiction: JurisdictionCode; minimumWageCents?: number }[];
export type PlaceId = (typeof PLACES)[number]["id"];

/** What every screen needs to know. Anyone the app is shared with can read it. */
export interface Setup {
  companyName: string;
  restaurant: string;
  place: PlaceId;
  /** "team" until they have built, imported or skipped the team step. */
  step: "team" | "done";
}
/** Kept in its own document so only the owner and editors can read it. */
export interface Company {
  ein: string;
  address: string;
  payEvery: "week" | "two weeks" | "twice a month";
  /** True when someone overrode the preset. */
  payChosen?: boolean;
}

export function houseFor(setup: Setup): Location {
  const p = PLACES.find((x) => x.id === setup.place) ?? PLACES[0];
  return {
    id: HOUSE_ID, name: setup.restaurant, jurisdiction: p.jurisdiction, workweekStartsOn: "monday",
    ...("minimumWageCents" in p ? { minimumWageCents: p.minimumWageCents } : {}),
  };
}

/** "123456789" -> "12-3456789" */
export function formatEin(text: string): string {
  const d = text.replace(/\D/g, "").slice(0, 9);
  return d.length > 2 ? `${d.slice(0, 2)}-${d.slice(2)}` : d;
}

export { ALL_ROLES, BLANK_BUDGET, DEFAULT_POSITIONS, ROLES, roleName } from "./positions.js";

export type PlanId = "current" | "new";
export const PLAN_NAMES: Record<PlanId, string> = { current: "Current plan", new: "New plan" };
export const WORKBOOK: Record<PlanId, LaborTemplate> = { current: albaLAFohCurrent, new: albaLAFohNew };

export interface Week {
  planId: PlanId;
  status: "draft" | "set";
  shifts: AssignedShift[];
  /** The budget as it stood when the week was set, so later budget edits don't rewrite history. */
  budget?: LaborTemplate;
  /** Warnings the manager looked at and is fine with, by `watchKey`. */
  okayed?: string[];
  /** Sides whose manager says they are done. Changing that side takes it back. */
  ready?: Side[];
  /** How this week differs from the budget: "daypart|position" to more or fewer people. */
  changes?: Record<string, number>;
  /** Past the house limits and waiting for a yes: what it goes past. */
  asked?: string;
}
export const EMPTY_WEEK: Week = { planId: "current", status: "draft", shifts: [] };
export const weekPath = (weekStart: LocalDate) => `weeks/${HOUSE_ID}_${weekStart}`;
export const planPath = (id: PlanId) => `plans/${HOUSE_ID}_${id}`;

export const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const shortDate = (d: LocalDate) => `${MONTH[+d.slice(5, 7) - 1]} ${+d.slice(8)}`;
export const dayDate = (d: LocalDate) => `${DAY[weekdayOf(d)]}, ${shortDate(d)}`;

export function localToday(now = new Date()): LocalDate {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
export const mondayOf = (d: LocalDate) => addDays(d, -weekdayOf(d));
/** Managers build ahead: open on the next week that hasn't started. */
export const nextMonday = (d: LocalDate) => addDays(mondayOf(d), 7);

/** "16:00" -> "4p", "16:30" -> "4:30p" */
export function clock(t: string): string {
  const [h, m] = t.slice(-5).split(":").map(Number) as [number, number];
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "a" : "p"}`;
}
export const span = (s: { start: string; end: string }) => `${clock(s.start)}–${clock(s.end)}`;
/** As short as it can be said: 4–11p, 10a–4p. */
export const shortSpan = (s: { start: string; end: string }) => {
  const [a, b] = [clock(s.start), clock(s.end)];
  return `${a.at(-1) === b.at(-1) ? a.slice(0, -1) : a}–${b}`;
};
export const usd = (cents: number) => `${cents < 0 ? "−" : ""}$${Math.round(Math.abs(cents) / 100).toLocaleString("en-US")}`;
export const hrs = (minutes: number) => `${Math.round(minutes / 6) / 10}`;

export const PART_NAMES: Record<ShiftPart, string> = { open: "Opener", close: "Closer" };
/**
 * When an opener or closer works: the same hours as everyone else, an hour earlier or later,
 * unless this week already has one on that shift pattern. Then it copies those times.
 */
export function partTimes(part: ShiftPart | undefined, usual: { start: string; end: string }, usualStart: (daypartId: string) => string | undefined, shifts: readonly AssignedShift[]): { start: string; end: string } {
  if (!part) return usual;
  const like = shifts.filter((s) => s.part === part && usualStart(s.daypartId) === usual.start).at(-1);
  if (like) return { start: like.start.slice(11), end: like.end.slice(11) };
  const by = part === "open" ? -60 : 60;
  const move = (t: string) => {
    const m = (+t.slice(0, 2) * 60 + +t.slice(3) + by + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  };
  return { start: move(usual.start), end: move(usual.end) };
}

/** When a shift pattern is over. */
export function endOf(d: Daypart): string {
  const t = (+(d.start ?? "16:00").slice(0, 2) * 60 + +(d.start ?? "16:00").slice(3) + Math.round(d.hours * 60)) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** A shift that ends at or before it starts runs into the next morning. */
export function shiftTimes(date: LocalDate, start: string, end: string) {
  return { start: at(date, start), end: at(end <= start ? addDays(date, 1) : date, end) };
}

export type Fix =
  | { kind: "event"; key: string; event: PrivateEvent }
  | { kind: "overlap"; key: string; who: string; date: LocalDate; shiftId: string }
  | { kind: "left"; key: string; who: string; shiftIds: string[] }
  | { kind: "overtime"; key: string; who: string; minutes: number; costCents: number; move: { shiftId: string; to: string; toId: string; date: LocalDate; savesCents: number } | null }
  | { kind: "watch"; key: string; who: string; watch: Watch; move: { shiftId: string; to: string; toId: string; date: LocalDate } | null }
  | { kind: "split"; key: string; who: string; date: LocalDate; costCents: number }
  | { kind: "spread"; key: string; who: string; date: LocalDate; costCents: number }
  | { kind: "extra"; key: string; roleId: string; daypartId: string; date: LocalDate; have: number; need: number }
  | { kind: "over"; key: string; byCents: number }
  | { kind: "open"; key: string; count: number; fillable: boolean; byRole: { roleId: string; count: number }[] };

export interface WeekView {
  ctx: StaffingContext;
  week: Week;
  open: OpenSlot[];
  events: PrivateEvent[];
  /** Dining rooms with their own line. */
  rooms: Room[];
  /** Everything someone can be put on: the events, and each room on its other days. */
  places: PrivateEvent[];
  slots: number;
  budgetCents: number;
  /** Nobody has said yet how many people a day needs. */
  noBudget: boolean;
  budgetByDay: number[];
  /** Named shifts only. */
  namedCents: number;
  /** Named shifts plus open slots at the budget rate. */
  projectedCents: number;
  minutes: Map<string, { worked: number; overtime: number; cents: number }>;
  overtimeIds: Set<string>;
  /** What to look at on a single shift, by shift id. */
  notes: Map<string, string[]>;
  /** Warnings the manager said are fine. */
  accepted: number;
  blocked: boolean;
  flags: Flag[];
  fixes: Fix[];
}

/** Days in a row and weekly hours belong to the person, not to one shift. */
const SHIFT_NOTE: Partial<Record<Watch["kind"], string>> = { short_rest: "Short rest", day_off: "Can't work this day", wrong_role: "Not their position" };

/** Names the facts behind a warning, so saying it's fine stops counting once they change. */
export function watchKey(w: Watch): string {
  const facts = w.kind === "short_rest" ? [w.from, w.to] : w.kind === "long_run" ? [w.first, w.last] : w.kind === "over_max" ? [w.workedMinutes, w.maxMinutes] : w.kind === "wrong_role" ? [w.roleId, ...w.shiftIds] : w.shiftIds;
  return [w.kind, w.employeeId, ...facts].join("|");
}

/** "Monday", "Monday and Tuesday" */
const andList = (list: readonly string[]) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0] ?? "");
/** A warning in plain words: what it is, then what is behind it. */
export function watchText(who: string, w: Watch, house: Location): { tag: string; title: string; body: string; /** For a list that is skimmed. */ short: string } {
  switch (w.kind) {
    case "short_rest": return { tag: "Short rest", title: `${who} gets ${hrs(w.restMinutes)} hours between shifts.`, short: `${who}: ${hrs(w.restMinutes)} hours, back ${dayDate(w.to.slice(0, 10))}`, body: `Off at ${clock(w.from)} on ${dayDate(w.from.slice(0, 10))}, back at ${clock(w.to)}${w.from.slice(0, 10) === w.to.slice(0, 10) ? " the same day" : ` on ${dayDate(w.to.slice(0, 10))}`}.` };
    case "long_run": return { tag: "No day off", title: `${who} works ${w.days} days in a row.`, short: `${who}: ${w.days} days in a row`, body: `${dayDate(w.first)} to ${dayDate(w.last)}.${house.jurisdiction.startsWith("US-NY") ? " New York may require a full day off each week. Ask your lawyer." : ""}` };
    case "day_off": return { tag: "Not available", title: `${who} is on ${andList(w.dates.map(dayDate))}, but can't work then.`, short: `${who}: ${andList(w.dates.map(dayDate))}`, body: "" };
    case "wrong_role": return { tag: "Not their position", title: `${who} is on as ${roleName(w.roleId).toLowerCase()}, not their position.`, short: `${who}: on as ${roleName(w.roleId).toLowerCase()}`, body: "It isn't on their file. If they're trained for it, add it there." };
    case "over_max": return { tag: "Past their hours", title: `${who} has ${hrs(w.workedMinutes)} hours and agreed to ${hrs(w.maxMinutes)}.`, short: `${who}: ${hrs(w.workedMinutes)} hours, agreed to ${hrs(w.maxMinutes)}`, body: "" };
  }
}

export function viewWeek(house: Location, weekStart: LocalDate, week: Week, template: LaborTemplate, staff: readonly StaffMember[], nearby: readonly AssignedShift[] = [], restHours = HOUSE_RULES.restHours, allRooms: readonly Room[] = []): WeekView {
  const ctx: StaffingContext = { location: house, weekStart, roles: ALL_ROLES, staff, template, nearby, minRestMinutes: restHours * 60 };
  const { shifts } = week;
  const open = openSlots(template, weekStart, shifts);
  const cost = templateCost(template);
  const run = (list: Parameters<typeof evaluateSchedule>[0]["shifts"]) =>
    evaluateSchedule({ location: house, weekStart, roles: ALL_ROLES, employees: staff, shifts: list, budgetCents: cost.hourlyCents });
  const all = run([...shifts, ...open]);
  const named = run(shifts);
  const name = (id: string) => staff.find((p) => p.id === id)?.name ?? "Someone who left";
  const dateOfShift = (id: string) => shifts.find((s) => s.id === id)!.start.slice(0, 10);

  const fixes: Fix[] = [];
  for (const f of all.flags) {
    if (f.kind === "OVERLAP") fixes.push({ kind: "overlap", key: `ov${f.shiftIds[1]}`, who: name(f.employeeId), date: dateOfShift(f.shiftIds[1]), shiftId: f.shiftIds[1] });
  }
  const gone = new Set(shifts.map((s) => s.employeeId).filter((id) => !staff.some((p) => p.id === id && p.active)));
  for (const id of gone) fixes.push({ kind: "left", key: `left${id}`, who: name(id), shiftIds: shifts.filter((s) => s.employeeId === id).map((s) => s.id) });
  for (const f of all.flags) {
    if (f.kind === "OVERTIME") {
      const m = bestOvertimeFix(ctx, shifts, f.employeeId);
      fixes.push({
        kind: "overtime", key: `ot${f.employeeId}`, who: name(f.employeeId), minutes: f.overtimeMinutes + f.doubleTimeMinutes, costCents: f.premiumCents,
        move: m && { shiftId: m.shiftId, to: name(m.toEmployeeId), toId: m.toEmployeeId, date: dateOfShift(m.shiftId), savesCents: m.savesCents },
      });
    }
    if (f.kind === "SPREAD_OF_HOURS") fixes.push({ kind: "spread", key: `sh${f.employeeId}${f.date}`, who: name(f.employeeId), date: f.date, costCents: f.premiumCents });
    if (f.kind === "SPLIT_SHIFT" && f.premiumCents > 0) fixes.push({ kind: "split", key: `sp${f.employeeId}${f.date}`, who: name(f.employeeId), date: f.date, costCents: f.premiumCents });
  }
  const okayed = new Set(week.okayed);
  const found = watchWeek(ctx, shifts);
  const watches = found.filter((w) => !okayed.has(watchKey(w)));
  const notes = new Map<string, string[]>();
  for (const w of watches) {
    const m = bestWatchFix(ctx, shifts, w);
    fixes.push({ kind: "watch", key: watchKey(w), who: name(w.employeeId), watch: w, move: m && { shiftId: m.shiftId, to: name(m.toEmployeeId), toId: m.toEmployeeId, date: dateOfShift(m.shiftId) } });
    const note = SHIFT_NOTE[w.kind];
    // Short rest is about the shift that starts too soon. Both are named on the card.
    if (!note) continue;
    for (const id of w.kind === "short_rest" ? w.shiftIds.slice(0, 1) : w.shiftIds) notes.set(id, [...(notes.get(id) ?? []), note]);
  }
  const noBudget = isBlank(template);
  for (const line of noBudget ? [] : template.lines) {
    for (const dp of template.dayparts) {
      const need = dp.hours > 0 ? line.headcount[dp.id] ?? 0 : 0;
      const have = shifts.filter((s) => s.daypartId === dp.id && s.roleId === line.roleId && !s.event).length;
      if (have > need) fixes.push({ kind: "extra", key: `ex${dp.id}${line.roleId}`, roleId: line.roleId, daypartId: dp.id, date: addDays(weekStart, dp.day), have, need });
    }
  }
  // Only where there is a day to put someone on.
  const events = eventsIn(weekStart, allRooms).filter((e) => template.dayparts.some((d) => d.day === e.day));
  const rooms = allRooms.filter((r) => r.staff);
  const places = [...events, ...rooms.flatMap((r) => [0, 1, 2, 3, 4, 5, 6].flatMap((day) => {
    const dp = template.dayparts.filter((d) => d.day === day && d.hours > 0).at(-1);
    return dp && !events.some((e) => e.day === day && e.room === r.name) ? [roomDay(r, weekStart, day, { start: dp.start ?? "16:00", end: endOf(dp) })] : [];
  }))];
  const unstaffed = events.filter((e) => !staffOn(e, shifts).length);
  for (const e of unstaffed) if (!okayed.has(eventKey(e))) fixes.push({ kind: "event", key: eventKey(e), event: e });
  const over = all.scheduledCents - cost.hourlyCents;
  if (over > 0 && !noBudget) fixes.push({ kind: "over", key: "over", byCents: over });
  if (open.length) {
    const groups = new Map(open.map((s) => [`${s.daypartId}|${s.roleId}`, s]));
    fixes.push({
      kind: "open", key: "open", count: open.length,
      fillable: [...groups.values()].some((s) => rankCandidates(ctx, s, shifts)[0]?.status === "ok"),
      byRole: template.lines.map((l) => ({ roleId: l.roleId, count: open.filter((s) => s.roleId === l.roleId).length })).filter((r) => r.count),
    });
  }

  return {
    ctx, week, open, fixes, noBudget, notes, events, rooms, places, accepted: found.length - watches.length + unstaffed.filter((e) => okayed.has(eventKey(e))).length,
    slots: open.length + shifts.length,
    budgetCents: cost.hourlyCents,
    budgetByDay: cost.byDay,
    namedCents: named.scheduledCents,
    projectedCents: all.scheduledCents,
    minutes: new Map(all.byEmployee.map((w) => [w.employeeId, { worked: w.workedMinutes, overtime: w.overtimeMinutes + w.doubleTimeMinutes, cents: w.totalCents }])),
    overtimeIds: new Set(all.byEmployee.filter((w) => w.overtimeMinutes + w.doubleTimeMinutes > 0).map((w) => w.employeeId)),
    blocked: all.flags.some((f) => f.severity === "block"),
    flags: all.flags,
  };
}

/** The positions a card on the schedule is about, so each side sees only its own. */
export function fixRoles(f: Fix, v: WeekView): string[] {
  const of = (ids: readonly string[]) => v.week.shifts.filter((s) => ids.includes(s.id)).map((s) => s.roleId);
  switch (f.kind) {
    case "overlap": return of([f.shiftId]);
    case "left": return of(f.shiftIds);
    case "watch": return of(f.watch.shiftIds);
    case "extra": return [f.roleId];
    case "open": return f.byRole.map((r) => r.roleId);
    case "over": return [];
    case "event": return rolesOn("FOH").map((r) => r.id);
    default: return v.week.shifts.filter((s) => v.ctx.staff.find((p) => p.id === s.employeeId)?.name === f.who).map((s) => s.roleId);
  }
}

/** Last week's names on the same days, for anyone still on the team. */
export function carryOver(from: Week, staff: readonly StaffMember[], newId: () => string): AssignedShift[] {
  return from.shifts
    .filter((s) => staff.some((p) => p.id === s.employeeId && p.active))
    .map(({ event: _lastWeeks, ...s }) => ({ ...s, id: newId(), start: addDays(s.start.slice(0, 10), 7) + s.start.slice(10), end: addDays(s.end.slice(0, 10), 7) + s.end.slice(10) }));
}

/** For pasting into a text. Staff see "until cut" where the restaurant wants that. */
export const staffTime = (s: { start: string; end: string; part?: ShiftPart }, untilCut: boolean) => (untilCut ? `${clock(s.start)} ${s.part === "close" ? "to close" : "until cut"}` : span(s));
export function scheduleText(v: WeekView, untilCut: boolean, shown: Focus = EVERYONE): string {
  const lines = [`${v.ctx.location.name}, week of ${shortDate(v.ctx.weekStart)}`];
  for (let d = 0; d < 7; d++) {
    const date = addDays(v.ctx.weekStart, d);
    const day = v.week.shifts.filter((s) => s.start.startsWith(date));
    if (!day.length) continue;
    lines.push("", dayDate(date));
    for (const r of rolesOn(shown.side).filter((x) => inFocus(x.id, shown))) {
      const who = day.filter((s) => s.roleId === r.id).map((s) => `${v.ctx.staff.find((p) => p.id === s.employeeId)?.name ?? "?"} ${staffTime(s, untilCut)}${s.part && !(untilCut && s.part === "close") ? ` (${PART_NAMES[s.part].toLowerCase()})` : ""}${s.event ? ` (${v.places.find((e) => e.id === s.event)?.name ?? "private event"})` : ""}`);
      if (who.length) lines.push(`${r.name}: ${who.join(", ")}`);
    }
  }
  return lines.join("\n");
}
