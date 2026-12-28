import { addDays, allocateTipPool, at, dateOf, evaluateSchedule, toMinutes, type LocalDate, type Location, type Role, type StaffMember, type TipMethod, type TipShare } from "@rpm/core";
import { clock, dayDate, hrs } from "./model.js";

/**
 * SAMPLE DATA for the screens that need a time clock, a register or payroll. Every person and number here is made up,
 * and nothing uses the restaurant's own team. The pay rules and the tip split are the real ones from core.
 */
export interface Demo {
  /** What was chosen for each sample item, by the item's id. */
  done?: Record<string, string>;
  /** Some houses don't pool: everyone keeps the tips from their own checks. */
  direct?: boolean;
  /** With no pool, people who take checks still give a share to those who don't. */
  tipOut?: boolean;
  tipOutPct?: number;
  method?: TipMethod;
  /** A private party's service charge goes only to the people who worked it. */
  events?: boolean;
  /** Lunch and dinner each have their own pool. */
  meals?: boolean;
  points?: Record<string, number>;
}
export type Act = (id: string, value: string | null, label: string) => void;

export const DEMO_ROLES: readonly (Role & { tipPoints: number })[] = [
  { id: "captain", name: "Captain", tipPoints: 10 },
  { id: "bartender", name: "Bartender", tipPoints: 9 },
  { id: "somm", name: "Sommelier", tipPoints: 10 },
  { id: "runner", name: "Runner", tipPoints: 7 },
  { id: "host", name: "Host", tipPoints: 5 },
].map((r) => ({ ...r, department: "FOH", defaultRateCents: 2100, tipEligible: true }));
export const demoRole = (id: string) => DEMO_ROLES.find((r) => r.id === id)!.name;

const person = (id: string, name: string, roleId: string): StaffMember => ({ id: `demo-${id}`, name, roles: [{ roleId }], availableDays: [0, 1, 2, 3, 4, 5, 6], maxWeeklyHours: 40, active: true });
export const DEMO_PEOPLE: readonly StaffMember[] = [
  person("ana", "Ana R.", "captain"), person("theo", "Theo K.", "captain"), person("sam", "Sam L.", "captain"), person("nora", "Nora B.", "captain"),
  person("lee", "Lee M.", "bartender"), person("cam", "Cam V.", "bartender"), person("dev", "Dev N.", "somm"),
  person("kai", "Kai S.", "runner"), person("rui", "Rui C.", "runner"), person("mia", "Mia F.", "host"),
];
export const demoPerson = (id: string) => DEMO_PEOPLE.find((p) => p.id === id)!;

export interface Punch {
  id: string;
  personId: string;
  roleId: string;
  date: LocalDate;
  /** As scheduled. */
  from: string;
  to: string;
  start: string;
  /** null = never clocked out. */
  end: string | null;
  /** The clock closed this one itself when it reset for the day. */
  reset?: string;
}
/** Who worked which days, as "day" or "day:from-to" where it wasn't the usual 4 pm to 11 pm. */
const WORKED: Record<string, string> = {
  ana: "0:1600-2230 1:1630-2230 2:1600-2330 3:1630-2300 4", theo: "0 1 2 3 4 5:1600-2330", sam: "1 2:1600-2330 3:1600-2330 4:1600-2400 5:1600-2400 6:1600-2330", nora: "0 2 5 6",
  lee: "0 2 3 4:1600-2400 5:1100-1500 5:1700-2330", cam: "1 3 4:1600-2400 5 6", dev: "1 2 3 4 5", kai: "0 1 2 3 4", rui: "2 3 4 5 6", mia: "0:1630-2200 1:1630-2200 3:1630-2200 4:1630-2200 5:1630-2200",
};
/** When the time clock starts a new day and closes anything still open. */
const CLOCK_RESETS = "04:00";
/** A punch the clock closed at its reset, or one too long to be real, is most likely a forgotten clock-out. */
export const forgotClockOut = (start: string, end: string) => end.slice(11) === CLOCK_RESETS || toMinutes(end) - toMinutes(start) > 14 * 60;
const hhmm = (t: string) => `${t.slice(0, 2)}:${t.slice(2)}`;
export function punches(week: LocalDate): Punch[] {
  return Object.entries(WORKED).flatMap(([who, days]) => days.split(" ").map((d, i) => {
    const [day, times = "1600-2300"] = d.split(":") as [string, string?];
    const date = addDays(week, +day);
    const [a, b] = times.split("-") as [string, string];
    const from = at(date, hhmm(a));
    const to = b === "2400" ? at(addDays(date, 1), "00:00") : at(date, hhmm(b));
    const p = { id: `${who}${i}`, personId: `demo-${who}`, roleId: demoPerson(`demo-${who}`).roles[0]!.roleId, date, from, to, start: from, end: to as string | null };
    if (p.id === "theo2") p.end = null;
    if (p.id === "kai3") p.start = at(date, "15:22");
    if (p.id === "cam0") p.end = at(addDays(date, 1), CLOCK_RESETS);
    return p.end && forgotClockOut(p.start, p.end) ? { ...p, end: null, reset: p.end } : p;
  }));
}

/** Card and cash tips each night, in cents. */
const TIPS: readonly (readonly [number, number])[] = [[182_450, 8_200], [196_310, 7_450], [241_875, 10_120], [252_640, 9_815], [331_290, 13_140], [368_020, 14_630], [178_905, 6_240]];

export interface Issue {
  id: string;
  date: LocalDate;
  personId: string | null;
  title: string;
  seen: string;
  /** What can be done about it. The first is the suggestion. */
  options: readonly { value: string; label: string }[];
  /** Set when something is wrong and needs fixing, not only approving: what to ask the manager. */
  ask?: string;
  /** The answer can also be a clock-out time, after this moment. */
  timeAfter?: string;
}
/** A typed clock-out as a moment. Early hours belong to the morning after. */
export const clockOut = (date: LocalDate, hhmm: string) => at(hhmm < "10:00" ? addDays(date, 1) : date, hhmm);
/** Made up: Thursday had a private party, and Saturday was open for lunch. */
const PARTY = { day: 3, cents: 64_000, staff: ["demo-sam", "demo-rui"] };
const LUNCH = { day: 5, card: 21_800, cash: 900 };
export interface Pool { name: string; cents: number; people: number }
export interface DemoWeek {
  week: LocalDate;
  punches: Punch[];
  issues: Issue[];
  open: Issue[];
  nights: { date: LocalDate; cardCents: number; cashCents: number; shares: TipShare[]; /** More than one only when the house keeps separate pools. */ pools: Pool[]; open: number }[];
  people: { id: string; scheduled: number; worked: number; overtime: number; wagesCents: number; tipsCents: number; open: number }[];
  scheduledMinutes: number;
  workedMinutes: number;
  overtimeMinutes: number;
  laborCents: number;
}
/** A starting figure only. Cobi hasn't said how tipping out works without a pool. */
export const TIP_OUT_PCT = 10;
/** Who takes checks. Everyone else gets nothing when tips aren't pooled. */
const TAKES_CHECKS = new Set(["captain", "bartender", "somm"]);
/** Everyone who takes checks gives this share of their tips to the people who don't, split by hours. Every cent still lands somewhere. */
function tipOut(shares: TipShare[], pct: number): TipShare[] {
  const helpers = shares.filter((s) => !TAKES_CHECKS.has(s.roleId) && s.minutes > 0);
  if (!pct || !helpers.length) return shares;
  const minutes = helpers.reduce((n, s) => n + s.minutes, 0);
  const cut = (c: number) => Math.floor((c * pct) / 100);
  const given = shares.filter((s) => !helpers.includes(s)).reduce((n, s) => ({ cc: n.cc + cut(s.ccCents), cash: n.cash + cut(s.cashCents) }), { cc: 0, cash: 0 });
  let [doneMinutes, cc, cash] = [0, 0, 0];
  return shares.map((s) => {
    let next: { ccCents: number; cashCents: number };
    if (helpers.includes(s)) {
      doneMinutes += s.minutes;
      const upTo = (total: number) => Math.round((total * doneMinutes) / minutes);
      next = { ccCents: s.ccCents + upTo(given.cc) - cc, cashCents: s.cashCents + upTo(given.cash) - cash };
      [cc, cash] = [upTo(given.cc), upTo(given.cash)];
    } else next = { ccCents: s.ccCents - cut(s.ccCents), cashCents: s.cashCents - cut(s.cashCents) };
    const totalCents = next.ccCents + next.cashCents;
    return { ...s, ...next, totalCents, tipsPerHourCents: Math.round((totalCents * 60) / s.minutes) };
  });
}
/** No pool: each person's tips are what their own checks brought in. The sizes of the checks are made up. */
function ownTips(date: LocalDate, card: number, cash: number, minutes: Map<string, number>, anaUnderTheo: boolean, pct: number): TipShare[] {
  const who = [...minutes].map(([employeeId, m]) => ({ employeeId, roleId: demoPerson(employeeId).roles[0]!.roleId, minutes: m }));
  const sales = who.filter((p) => TAKES_CHECKS.has(p.roleId)).map((p, i) => ({ ...p, minutes: p.minutes * (85 + ((i * 17 + Number(date.slice(-2)) * 7) % 31)) }));
  const { shares } = allocateTipPool({ poolId: date, ccTipsCents: card, cashTipsCents: cash, method: "hours", roles: DEMO_ROLES, participants: sales });
  const own = who.map((p): TipShare => {
    const s = shares.find((x) => x.employeeId === p.employeeId);
    const total = s?.totalCents ?? 0;
    return { ...p, points: 0, weight: 0, ccCents: s?.ccCents ?? 0, cashCents: s?.cashCents ?? 0, totalCents: total, tipsPerHourCents: Math.round((total * 60) / p.minutes) };
  });
  if (!anaUnderTheo) return tipOut(own, pct);
  const ana = own.find((s) => s.employeeId === "demo-ana")!;
  return tipOut(own.filter((s) => s !== ana).map((s) => (s.employeeId === "demo-theo" ? { ...s, ccCents: s.ccCents + ana.ccCents, cashCents: s.cashCents + ana.cashCents, totalCents: s.totalCents + ana.totalCents } : s)), pct);
}

/** One line a person, even when they shared in two pools that day. */
function merged(shares: readonly TipShare[]): TipShare[] {
  const out = new Map<string, TipShare>();
  for (const s of shares) {
    const o = out.get(s.employeeId);
    const total = s.totalCents + (o?.totalCents ?? 0);
    const minutes = s.minutes + (o?.minutes ?? 0);
    out.set(s.employeeId, o ? { ...s, minutes, weight: s.weight + o.weight, ccCents: s.ccCents + o.ccCents, cashCents: s.cashCents + o.cashCents, totalCents: total, tipsPerHourCents: minutes ? Math.round((total * 60) / minutes) : 0 } : s);
  }
  return [...out.values()];
}

const between = (a: string, b: string) => toMinutes(b) - toMinutes(a);

export function demoWeek(week: LocalDate, house: Location, demo: Demo): DemoWeek {
  const key = (id: string) => `${week}:${id}`;
  const chosen = (id: string) => demo.done?.[key(id)];
  const wed = addDays(week, 2);
  const thu = addDays(week, 3);
  const list = punches(week).map((p) => {
    // Until someone settles it, a missing clock-out counts to the scheduled end.
    const left = p.id === "theo2" ? chosen("theo") : p.id === "cam0" ? chosen("cam") : undefined;
    if (left) return { ...p, end: clockOut(p.date, hhmm(left)) };
    if (p.id === "kai3" && chosen("kai") === "scheduled") return { ...p, start: p.from };
    return p;
  });
  const asShifts = list.map((p) => ({ id: p.id, locationId: house.id, roleId: p.roleId, employeeId: p.personId, start: p.start, end: p.end ?? p.to }));
  const run = (shifts: typeof asShifts) => evaluateSchedule({ location: house, weekStart: week, shifts, roles: DEMO_ROLES, employees: DEMO_PEOPLE });
  const actual = run(asShifts);
  const planned = run(list.map((p) => ({ id: p.id, locationId: house.id, roleId: p.roleId, employeeId: p.personId, start: p.from, end: p.to })));

  const issues: Issue[] = [
    { id: key("cam"), date: addDays(week, 1), personId: "demo-cam", title: "Probably forgot to clock out", ask: "When did Cam leave?", timeAfter: at(addDays(week, 1), "16:00"), seen: "The clock shows 4:00 pm to 4:00 am, when it resets for the day. Cam was scheduled to 11:00 pm and closed the last check at 11:08 pm. Only the scheduled hours count until this is fixed.", options: [{ value: "2315", label: "Clock out at 11:15 pm" }] },
    { id: key("theo"), date: wed, personId: "demo-theo", title: "No clock-out", ask: "When did Theo leave?", timeAfter: at(wed, "16:00"), seen: "The last check closed at 11:40 pm and the back door camera shows Theo leaving at 11:45 pm.", options: [{ value: "2345", label: "Clock out at 11:45 pm" }] },
    { id: key("ana"), date: wed, personId: "demo-ana", title: "Worked with no tips", ask: "Was Ana working the floor on Wednesday?", ...(demo.direct
      ? { seen: "Ana worked 7.5 hours as Captain, but Ana's checks were rung under Theo K.", options: [{ value: "add", label: "Yes, move the tips to Ana" }] }
      : { seen: "Ana worked 7.5 hours as Captain and isn't in Wednesday's pool. Adding Ana recalculates everyone's share.", options: [{ value: "add", label: "Yes, add to the pool" }] }) },
    { id: key("kai"), date: thu, personId: "demo-kai", title: "Clocked in 38 minutes early", ask: "Was Kai working before 4:00 pm?", seen: "Scheduled for 4:00 pm. Nothing on the register before 4:02 pm. If Kai was working, pay for the time.", options: [{ value: "worked", label: "Yes, pay from 3:22 pm" }, { value: "scheduled", label: "No, pay from 4:00 pm" }] },
    { id: key("cash"), date: addDays(week, 4), personId: null, title: "Cash tips not declared", ask: "Is $131.40 the right count for Friday?", seen: demo.direct ? "Cam V. clocked out Friday without declaring cash. The closing manager counted $131.40 for the whole house." : "Cam V. and Rui C. clocked out Friday without declaring cash. The closing manager counted $131.40 for the whole pool.", options: [{ value: "accept", label: "Yes, use the count" }] },
  ];
  for (const f of actual.flags) {
    if (f.kind === "OVERTIME") issues.push({ id: key(`ot-${f.employeeId}`), date: addDays(week, 6), personId: f.employeeId, title: `${hrs(f.overtimeMinutes + f.doubleTimeMinutes)} hours of overtime`, seen: "It was worked, so it has to be paid. Approving says you've seen it.", options: [{ value: "ok", label: `Approve $${(f.premiumCents / 100).toFixed(2)} extra` }] });
    if ((f.kind === "SPREAD_OF_HOURS" || f.kind === "SPLIT_SHIFT") && f.premiumCents > 0) {
      const day = list.filter((p) => p.personId === f.employeeId && p.date === f.date);
      issues.push({ id: key(`${f.kind}-${f.employeeId}-${f.date}`), date: f.date, personId: f.employeeId, title: f.kind === "SPLIT_SHIFT" ? "Split shift" : "Long day", seen: `On from ${clock(day[0]!.start.slice(11, 16))} to ${clock(day.at(-1)!.to.slice(11, 16))} with a break in between. The state adds extra pay for that.`, options: [{ value: "ok", label: `Confirm $${(f.premiumCents / 100).toFixed(2)}` }] });
    }
  }
  const open = issues.filter((i) => !demo.done?.[i.id]);
  const roles = DEMO_ROLES.map((r) => ({ ...r, tipPoints: demo.points?.[r.id] ?? r.tipPoints }));
  const nights = TIPS.map(([card, cash], n) => {
    const date = addDays(week, n);
    const minutes = new Map<string, number>();
    for (const p of list) if (p.date === date && !(p.id === "ana2" && !demo.direct && !chosen("ana"))) minutes.set(p.personId, (minutes.get(p.personId) ?? 0) + between(p.start, p.end ?? p.to));
    if (demo.direct) return { date, cardCents: card, cashCents: cash, shares: ownTips(date, card, cash, minutes, n === 2 && !chosen("ana"), demo.tipOut ? demo.tipOutPct ?? TIP_OUT_PCT : 0), pools: [], open: open.filter((i) => i.date === date).length };
    const split = (name: string, ccTipsCents: number, cashTipsCents: number, who: ReadonlyMap<string, number>) => ({ name, cents: ccTipsCents + cashTipsCents, people: who.size, ...allocateTipPool({
      poolId: `${date}-${name}`, ccTipsCents, cashTipsCents, method: demo.method ?? "points_x_hours", roles,
      participants: [...who].map(([employeeId, m]) => ({ employeeId, roleId: demoPerson(employeeId).roles[0]!.roleId, minutes: m })),
    }) });
    const pools: ReturnType<typeof split>[] = [];
    let [cardLeft, cashLeft] = [card, cash];
    if (demo.events && n === PARTY.day) {
      const party = new Map(PARTY.staff.map((id) => [id, minutes.get(id)!]));
      for (const id of PARTY.staff) minutes.delete(id);
      pools.push(split("Private party", PARTY.cents, 0, party));
      cardLeft -= PARTY.cents;
    }
    if (demo.meals && n === LUNCH.day) {
      const lunch = new Map<string, number>();
      for (const p of list) if (p.date === date && p.start.slice(11, 13) < "15") {
        const m = between(p.start, p.end ?? p.to);
        lunch.set(p.personId, (lunch.get(p.personId) ?? 0) + m);
        const rest = minutes.get(p.personId)! - m;
        if (rest > 0) minutes.set(p.personId, rest); else minutes.delete(p.personId);
      }
      pools.push(split("Lunch", LUNCH.card, LUNCH.cash, lunch));
      cardLeft -= LUNCH.card;
      cashLeft -= LUNCH.cash;
    }
    pools.unshift(split("Dinner", cardLeft, cashLeft, minutes));
    return { date, cardCents: card, cashCents: cash, shares: merged(pools.flatMap((p) => p.shares)), pools: pools.length > 1 ? pools.map(({ name, cents, people }) => ({ name, cents, people })) : [], open: open.filter((i) => i.date === date).length };
  });
  const people = DEMO_PEOPLE.map((p) => {
    const w = actual.byEmployee.find((x) => x.employeeId === p.id)!;
    return {
      id: p.id, scheduled: planned.byEmployee.find((x) => x.employeeId === p.id)!.workedMinutes, worked: w.workedMinutes, overtime: w.overtimeMinutes + w.doubleTimeMinutes, wagesCents: w.totalCents,
      tipsCents: nights.reduce((n, d) => n + (d.shares.find((s) => s.employeeId === p.id)?.totalCents ?? 0), 0), open: open.filter((i) => i.personId === p.id).length,
    };
  });
  const sum = (f: (p: (typeof people)[number]) => number) => people.reduce((n, p) => n + f(p), 0);
  return { week, punches: list, issues, open, nights, people, scheduledMinutes: sum((p) => p.scheduled), workedMinutes: sum((p) => p.worked), overtimeMinutes: sum((p) => p.overtime), laborCents: actual.scheduledCents };
}

export const cents = (n: number) => `$${(n / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Tab-separated, so it pastes into a spreadsheet. */
export function payrollText(d: DemoWeek): string {
  return [`Sample payroll, week of ${dayDate(d.week)}. Made-up people and numbers.`, ["Name", "Hours", "Overtime", "Wages", "Tips", "Total"].join("\t"),
    ...d.people.map((p) => [demoPerson(p.id).name, hrs(p.worked), hrs(p.overtime), (p.wagesCents / 100).toFixed(2), (p.tipsCents / 100).toFixed(2), ((p.wagesCents + p.tipsCents) / 100).toFixed(2)].join("\t"))].join("\n");
}

/** The week by position, and what 40 hours in it makes in tips: the position's whole share of the pools over its hours, times 40 (Cobi's rule). */
export const byPosition = (d: DemoWeek) => DEMO_ROLES.map((r) => {
  const held = d.people.filter((p) => demoPerson(p.id).roles[0]!.roleId === r.id && p.worked > 0);
  const total = (f: (p: (typeof held)[number]) => number) => held.reduce((n, p) => n + f(p), 0);
  const [minutes, tipsCents] = [total((p) => p.worked), total((p) => p.tipsCents)];
  return { id: r.id, name: r.name, count: held.length, minutes, wagesCents: total((p) => p.wagesCents), tipsCents, fullTips: minutes ? (tipsCents * 2400) / minutes : 0 };
});

/** What still has to be settled before one night's tips can be locked. Overtime is settled with the week. */
export const nightLeft = (d: DemoWeek, date: LocalDate) => d.open.filter((i) => i.date === date && !i.id.includes(":ot-"));
/** Closed only when everything is settled, so taking back an answer opens it again. */
export const weekClosed = (d: DemoWeek, demo: Demo) => !d.open.length && !!demo.done?.[`${d.week}:closed`];
export const nightClosed = (d: DemoWeek, demo: Demo, date: LocalDate) => !nightLeft(d, date).length && (!!demo.done?.[`${date}:locked`] || weekClosed(d, demo));
