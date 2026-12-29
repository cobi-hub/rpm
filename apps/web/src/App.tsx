import { isMadeUp } from "./madeup.js";
import { can, canOpen, levelWords, TOPICS, type Level, type Rules } from "./access.js";
import { Access, AccessContext } from "./Access.js";
import { HouseContext, HouseRules } from "./HouseRules.js";
import { HOUSE_RULES, dueOut, type HouseRules as Ways } from "./houserules.js";
import { SIDES, SIDE_NAMES, sideOf, sideOfPerson, type Side, inFocus, type Focus } from "./sides.js";
import { assignFaces } from "./faces.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDays, autoFill, type LaborTemplate, type LocalDate, type StaffMember, type AssignedShift } from "@rpm/core";
import { Talk, useAssistant } from "./Assistant.js";
import { Budget } from "./Budget.js";
import { useClaude } from "./claude.js";
import { Requests } from "./Requests.js";
import { canWork, type Request } from "./requests.js";
import { DailyLog } from "./DailyLog.js";
import { stillBroken, type ShiftNotes } from "./dailylog.js";
import { DashTabs, Home } from "./Home.js";
import { ImportTeam } from "./Import.js";
import { asLogo, type Logo } from "./logo.js";
import { SCREENS, type Screen } from "./intents.js";
import {
  EMPTY_WEEK, HOUSE_ID, PLAN_NAMES, WORKBOOK, carryOver, dayDate, hrs, houseFor, localToday, mondayOf, nextMonday, planPath, roleName, shortDate, usd, viewWeek, watchText, weekPath,
  type Company, type PlanId, type Setup, type Week,
} from "./model.js";
import { SAMPLE_TEAM } from "./sample.js";
import { Schedule, type Selection, type ScheduleBy } from "./Schedule.js";
import { host, useData, type Doc } from "./store.js";
import { BLANK_PERSON, PersonForm, Team, draftOf, type PersonDraft } from "./Team.js";
import { Person, PersonCard, withPayHistory, type PersonFile } from "./Person.js";
import { BLANK_BUDGET, DEFAULT_POSITIONS, averageRates, fitTemplate, openShifts, setPositions, withPositions, type Position } from "./positions.js";
import { demoWeek, type Act, type Demo } from "./demo.js";
import { Cases } from "./Cases.js";
import { Hiring } from "./Hiring.js";
import { asPerson, firstShifts, hiresIn, personIdOf, type Hire } from "./hire.js";
import { banks } from "./leave.js";
import { Inbox, sampleWork, waitingFor, type RealItem } from "./Inbox.js";
import { Outstanding, Upcoming, type HomeItem } from "./Outlook.js";
import { Retention } from "./Retention.js";
import { Timeliness } from "./Timeliness.js";
import { Menu, Rail } from "./Menu.js";
import { Owner } from "./Owner.js";
import { StaffApp, type NewHire } from "./StaffApp.js";
import { Tonight } from "./Tonight.js";
import { Payday } from "./Payday.js";
import { lastFullWeek, withSample } from "./pos.js";
import { Practices } from "./Practices.js";
import { applyChanges } from "./adjust.js";
import { staffOn, type Room } from "./events.js";
import { KITCHEN, KITCHEN_TEAM, withKitchen } from "./kitchen.js";
import { NO_SALES, project, type Sales } from "./sales.js";
import { Opening } from "./Opening.js";
import { Icon, Panel, useMedia } from "./ui.js";
import { CompanyForm, companyDraft, type CompanyDraft } from "./Welcome.js";
import { Writeups, blankWriteup, waiting, stateOf, type Writeup, type WriteupDraft } from "./Writeups.js";

const COLLECTIONS = ["setup", "company", "people", "plans", "weeks", "writeups", "logs"] as const;
const TABS = [
  { id: "home", label: "Home", icon: "home" },
  { id: "schedule", label: "Schedule", icon: "calendar" },
  { id: "team", label: "Team", icon: "people" },
  { id: "budget", label: "Budget", icon: "dollar" },
] as const;
/** Screens without a tab of their own light up the tab they belong to. */
const UNDER: Partial<Record<Screen, Screen>> = { writeups: "team", import: "team", company: "home", access: "home", rules: "home", payday: "home", inbox: "home", tonight: "home", owner: "home", retention: "home", timeliness: "home", log: "home", requests: "schedule", hiring: "team", cases: "team", staffapp: "team" };
const screenFromHash = (): Screen => {
  const at = location.hash.slice(1).split("/")[0];
  // The old positions page: everyone's pay is on Team now.
  return at === "positions" ? "team" : SCREENS.find((s) => s === at) ?? "home";
};
/** "#team/abc" is one person's file. */
const personFromHash = () => /^#team\/([\w-]+)$/.exec(location.hash)?.[1] ?? null;
/** "#inbox/messages" opens the inbox on its messages. */
const inboxFromHash = () => (location.hash === "#inbox/messages" ? "messages" : "open") as "messages" | "open";
const DEFAULT_SETUP: Setup = { companyName: "", restaurant: "", place: "la", step: "team" };

export interface UiState {
  weekStart: LocalDate;
  /** How Schedule is laid out. */
  view: ScheduleBy;
  day: number;
  planId: PlanId;
  draft: PersonDraft | null;
  writeup: WriteupDraft | null;
  company: CompanyDraft | null;
  /** Where setup is up to. null once it is finished, or before it has been opened. */
  stage: Stage | null;
}
type Stage = "opening" | "details" | "team";
const VISITED = "rpm-visited";
/** Someone new lands on the black opening, so the page starts black for them and white for everyone else. */
const beenHere = () => { try { return localStorage.getItem(VISITED) === "1"; } catch { return false; } };
const rememberVisit = () => { try { localStorage.setItem(VISITED, "1"); } catch { /* only a preference */ } };
export const newId = () => crypto.randomUUID().slice(0, 12);

/** Which halves of the house a change to the shifts touches. */
function sidesChanged(before: readonly AssignedShift[], after: readonly AssignedShift[]): Side[] {
  const was = new Map(before.map((s) => [s.id, s]));
  const now = new Map(after.map((s) => [s.id, s]));
  const moved = [...after.filter((s) => was.get(s.id) !== s), ...before.filter((s) => !now.has(s.id))];
  return [...new Set(moved.flatMap((s) => [s.roleId, was.get(s.id)?.roleId ?? s.roleId]).map(sideOf))];
}

interface Change {
  path: string;
  before: Doc | null;
}

export function App({ saved }: { saved: Partial<UiState> }) {
  const data = useData(COLLECTIONS);
  const claude = useClaude();
  const [tab, setTab] = useState<Screen>(screenFromHash);
  const [personId, setPersonId] = useState(personFromHash);
  const [inboxAt, setInboxAt] = useState(inboxFromHash);
  const [card, setCard] = useState<string | null>(null);
  const [startingOver, setStartingOver] = useState(false);
  const [talking, setTalking] = useState(false);
  const [ideas, setIdeas] = useState(false);
  /** Only the owner has the app today, so another level is something the owner is trying out. */
  const [level, setLevel] = useState<Level>("owner");
  /** Which half a manager runs. Real sign-ins will read it from their position. */
  const [side, setSide] = useState<Side>("FOH");
  const [ui, setUi] = useState<UiState>({ weekStart: nextMonday(localToday()), view: "shifts", day: 0, planId: "current", draft: null, writeup: null, company: null, stage: null, ...saved });
  const [selection, setSelection] = useState<Selection | null>(null);
  const [undo, setUndo] = useState<{ label: string; changes: Change[] }[]>([]);
  const [toast, setToast] = useState<{ text: string; undoable: boolean } | null>(null);
  const patch = useCallback((p: Partial<UiState>) => setUi((u) => ({ ...u, ...p })), []);

  const uiRef = useRef(ui);
  uiRef.current = ui;
  useEffect(() => host()?.hot?.snapshot?.(() => ({ ...uiRef.current, company: uiRef.current.company && { ...uiRef.current.company, ein: "" } })), []);
  useEffect(() => {
    const on = () => {
      setTab(screenFromHash());
      setPersonId(personFromHash());
      setInboxAt(inboxFromHash());
      setCard(null);
      setIdeas(false);
      setSelection(null);
      setUi((u) => (u.draft ? { ...u, draft: null } : u));
      scrollTo(0, 0);
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const staff = useMemo(
    () => (Object.values(data.docs["people"] ?? {}) as unknown as StaffMember[]).sort((a, b) => a.name.localeCompare(b.name)),
    [data.docs],
  );
  const positions = useMemo(() => (data.docs["setup"]?.["positions"] as unknown as { list: Position[] } | undefined)?.list ?? null, [data.docs]);
  // Both set during render, before anything below reads them.
  useMemo(() => assignFaces(staff.map((p) => p.id)), [staff]);
  setPositions(positions ?? DEFAULT_POSITIONS);
  const planDoc = (id: PlanId) => data.docs["plans"]?.[`${HOUSE_ID}_${id}`] as unknown as LaborTemplate | undefined;
  const hasSecond = !!planDoc("new");
  const plan = useCallback((id: PlanId): LaborTemplate => fitTemplate(planDoc(id) ?? planDoc("current") ?? BLANK_BUDGET, averageRates(staff)), [data.docs, positions, staff]);
  const savedSales = (data.docs["company"]?.["sales"] as unknown as Sales | undefined) ?? NO_SALES;
  const { sales, sample: sampleSales } = useMemo(() => withSample(savedSales), [savedSales]);
  const weekOf = useCallback((start: LocalDate): Week => (data.docs["weeks"]?.[`${HOUSE_ID}_${start}`] as unknown as Week) ?? EMPTY_WEEK, [data.docs]);
  const setup = data.docs["setup"]?.["main"] as unknown as Setup | undefined;
  const company = data.docs["company"]?.["main"] as unknown as Company | undefined;
  const rules = ((data.docs["setup"]?.["access"] as unknown as { rules?: Rules } | undefined)?.rules) ?? {};
  const ways: Ways = useMemo(() => ({ ...HOUSE_RULES, ...(data.docs["setup"]?.["house"] as unknown as Partial<Ways> | undefined) }), [data.docs]);
  const rooms = useMemo(() => (data.docs["setup"]?.["rooms"] as unknown as { list?: Room[] } | undefined)?.list ?? [], [data.docs]);
  /** The halves this person may change on the schedule. */
  const mine = SIDES.filter((s) => level !== "manager" || s === side || can(rules, level, "otherSide"));
  const open = (s: Screen) => canOpen(rules, level, s);
  const seeAs = (l: Level) => {
    setLevel(l);
    patch({ draft: null, writeup: null });
    setTalking(false);
    if (l === "employee") location.hash = "#staffapp";
    else if (!canOpen(rules, l, screenFromHash())) location.hash = "#home";
    scrollTo(0, 0);
  };
  const logo = useMemo(() => asLogo(data.docs["setup"]?.["logo"]), [data.docs]);
  const house = useMemo(() => houseFor(setup ?? DEFAULT_SETUP), [setup]);
  const settingUp = setup?.step !== "done" || ui.stage !== null;
  const stage = settingUp ? ui.stage ?? "opening" : null;
  const details = ui.company ?? companyDraft(setup, company);
  // The page behind the app follows it, so nothing flashes and iPhone overscroll matches.
  const tone = stage === "opening" && (data.ready || !beenHere()) ? "black" : "white";
  useEffect(() => { document.documentElement.dataset["tone"] = tone; }, [tone]);
  useEffect(() => { if (data.ready && !stage) rememberVisit(); }, [data.ready, stage]);
  const writeups = useMemo(() => (Object.values(data.docs["writeups"] ?? {}) as unknown as Writeup[]).sort((a, b) => b.date.localeCompare(a.date)), [data.docs]);
  const week = weekOf(ui.weekStart);
  const template = week.status === "set" && week.budget ? week.budget : applyChanges(plan(week.planId), week.changes);
  const nearby = useMemo(() => [-7, 7].flatMap((d) => weekOf(addDays(ui.weekStart, d)).shifts), [weekOf, ui.weekStart]);
  const view = useMemo(() => viewWeek(house, ui.weekStart, week, template, staff, nearby, ways.restHours, rooms), [house, ui.weekStart, week, template, staff, nearby, positions, ways.restHours, rooms]);

  /** Every change goes through here, so every change can be undone. */
  const commit = (label: string, writes: { path: string; data: object | null }[]) => {
    if (!data.ready || !writes.length) return;
    const changes = writes.map(({ path }) => {
      const [c, id] = path.split("/") as [string, string];
      return { path, before: data.docs[c]?.[id] ?? null };
    });
    for (const w of writes) data.save(w.path, w.data as Doc | null);
    setUndo((u) => [...u.slice(-49), { label, changes }]);
    setToast({ text: label, undoable: true });
  };
  const saveWeek = (label: string, next: Partial<Week>) => {
    const { budget: _old, asked: _asked, ready, ...rest } = week;
    const touched = next.shifts ? sidesChanged(week.shifts, next.shifts) : [];
    const theirs = touched.find((s) => !mine.includes(s));
    if (theirs) return setToast({ text: `You can't change ${SIDE_NAMES[theirs].toLowerCase()}`, undoable: false });
    const still = (ready ?? []).filter((s) => !touched.includes(s));
    commit(label, [{ path: weekPath(ui.weekStart), data: { ...rest, ...(still.length ? { ready: still } : {}), status: "draft", ...next } }]);
  };
  const undoLast = () => {
    const last = undo.at(-1);
    if (!last) return;
    for (const c of last.changes) data.save(c.path, c.before);
    setUndo((u) => u.slice(0, -1));
    setToast({ text: `Undid: ${last.label}`, undoable: false });
  };
  const loadSample = () => {
    // The made-up people hold the standard positions, so those come with them.
    const mine = positions ?? [];
    const list = [...mine.map((p) => (DEFAULT_POSITIONS.some((d) => d.id === p.id) ? { ...p, removed: false } : p)), ...[...DEFAULT_POSITIONS, ...KITCHEN].filter((d) => !mine.some((p) => p.id === d.id))];
    commit("Sample team added", [
      { path: "setup/positions", data: { list } },
      ...(planDoc("current") ? [] : [{ path: planPath("current"), data: withKitchen(openShifts(WORKBOOK.current)) }]),
      ...[...SAMPLE_TEAM, ...KITCHEN_TEAM].map((p) => ({ path: `people/${p.id}`, data: p })),
    ]);
  };
  const startOver = () => {
    commit("Everything cleared", COLLECTIONS.flatMap((c) => Object.keys(data.docs[c] ?? {}).map((id) => ({ path: `${c}/${id}`, data: null }))));
    setStartingOver(false);
    setSelection(null);
    patch({ draft: null, writeup: null, company: null, planId: "current", stage: "opening" });
    location.hash = "#home";
  };
  const list = positions ?? DEFAULT_POSITIONS;
  const savePerson = ({ left, ...rest }: PersonFile, isNew: boolean, names: Record<string, string> = {}) => {
    const p: PersonFile = rest.active ? rest : { ...rest, left: left ?? localToday() };
    const more = withPositions(list, p.active ? p.roles.map((r) => ({ id: r.roleId, name: names[r.roleId] ?? roleName(r.roleId), ...r })) : []);
    if (more) setPositions(more);
    commit(isNew ? `${p.name} added to the team` : p.active ? `${p.name} updated` : `${p.name} removed from the team`, [
      ...(more ? [{ path: "setup/positions", data: { list: more } }] : []),
      { path: `people/${p.id}`, data: withPayHistory(staff.find((x) => x.id === p.id), p, localToday(), newId) },
    ]);
  };
  const savePositions = (label: string, next: Position[]) => commit(label, [{ path: "setup/positions", data: { list: next } }]);

  const people = staff.filter((p) => p.active);
  const go = (s: Screen) => {
    if (s !== tab || personFromHash()) location.hash = `#${s}`;
  };
  const openWriteup = (d: Partial<WriteupDraft>) => {
    patch({ writeup: blankWriteup(d) });
    go("writeups");
  };
  const fill = (focus: Focus = { side: mine.length > 1 ? "all" : mine[0]!, roles: [] }): string => {
    const none = (text: string) => {
      setToast({ text, undoable: false });
      return text;
    };
    if (week.status === "set") return none("That week is already set. Reopen it first.");
    const r = autoFill({ ...view.ctx, template: { ...view.ctx.template, lines: view.ctx.template.lines.filter((l) => inFocus(l.roleId, focus)) } }, week.shifts, newId);
    if (!r.filled) return none(people.length ? "There was nothing left that could be filled without overtime." : "Add your team first.");
    const text = r.unfilled ? `Filled ${r.filled}. ${r.unfilled} still open` : `Filled all ${r.filled}`;
    saveWeek(text, { shifts: r.shifts });
    return text;
  };
  const lastWeek = weekOf(addDays(ui.weekStart, -7));
  /** Puts last week's names on the same days, in place of anything already here. */
  const duplicate = (focus: Focus = { side: mine.length > 1 ? "all" : mine[0]!, roles: [] }): string => {
    const none = (text: string) => {
      setToast({ text, undoable: false });
      return text;
    };
    if (week.status === "set") return none("That week is already set. Reopen it first.");
    const next = carryOver(lastWeek, staff, newId).filter((s) => inFocus(s.roleId, focus));
    if (!next.length) return none("Nobody was scheduled last week, so there's nothing to duplicate.");
    const left = lastWeek.shifts.filter((s) => inFocus(s.roleId, focus)).length - next.length;
    const text = `Duplicated last week, ${next.length} ${next.length === 1 ? "shift" : "shifts"}${left ? `. ${left} belonged to people who left` : ""}`;
    saveWeek(text, { shifts: [...week.shifts.filter((s) => !inFocus(s.roleId, focus)), ...next] });
    return text;
  };
  const demo = (data.docs["company"]?.["demo"] as unknown as Demo | undefined) ?? {};
  /** The staffing plan the week of a day runs on. */
  const planOf = (d: LocalDate): LaborTemplate => {
    const w = weekOf(mondayOf(d));
    return w.status === "set" && w.budget ? w.budget : applyChanges(plan(w.planId), w.changes);
  };
  const saveHire = (h: Hire, label: string) => saveDemo({ hires: { ...demo.hires, [h.id]: h } }, label);
  /** The paperwork is done: on the team, on the schedule and in their own app, in one step that one Undo takes back. */
  const finishHire = (h: Hire) => {
    if (!h.offer || h.personId) return;
    const today = localToday();
    const p = asPerson(h, h.offer, today);
    const start = mondayOf(h.offer.firstDay);
    const w = weekOf(start);
    const mine = firstShifts(h, h.offer, w, planOf(h.offer.firstDay), newId);
    const more = withPositions(list, [{ id: h.roleId, name: roleName(h.roleId), rateCents: h.offer.rateCents }]);
    if (more) setPositions(more);
    commit(`${h.name} is on the team and the schedule`, [
      ...(more ? [{ path: "setup/positions", data: { list: more } }] : []),
      { path: `people/${p.id}`, data: withPayHistory(undefined, p, today, newId) },
      ...(mine.length ? [{ path: weekPath(start), data: { ...w, shifts: [...w.shifts, ...mine] } }] : []),
      { path: "company/demo", data: { ...demo, hires: { ...demo.hires, [h.id]: { ...h, step: "hired", personId: p.id, ...(mine[0] ? { shiftId: mine[0].id } : {}) } } } },
    ]);
    patch({ weekStart: start, day: Math.round((Date.parse(h.offer.firstDay) - Date.parse(start)) / 86_400_000) });
  };
  /** Clears one made-up hire everywhere they turned up. */
  const restartHire = (h: Hire) => {
    const id = personIdOf(h);
    const { [h.id]: _gone, ...hires } = demo.hires ?? {};
    const done = Object.fromEntries(Object.entries(demo.done ?? {}).filter(([k]) => !k.startsWith(`new:${h.id}:`)));
    commit(`${h.name} starts over`, [
      { path: "company/demo", data: { ...demo, hires, done } },
      ...(staff.some((p) => p.id === id) ? [{ path: `people/${id}`, data: null }] : []),
      ...Object.entries(data.docs["weeks"] ?? {}).flatMap(([k, d]) => { const w = d as unknown as Week; return w.shifts?.some((s) => s.employeeId === id) ? [{ path: `weeks/${k}`, data: { ...w, shifts: w.shifts.filter((s) => s.employeeId !== id) } }] : []; }),
    ]);
  };
  /** Sample hires who are on the team now, with what their phone shows. */
  const joinedHires = (): NewHire[] => hiresIn(demo.hires, localToday()).flatMap((h) => {
    const p = staff.find((x) => x.id === h.personId && x.active) as PersonFile | undefined;
    if (!p || h.step !== "hired") return [];
    const all = (Object.values(data.docs["weeks"] ?? {}) as unknown as Week[]).flatMap((w) => w.shifts ?? []);
    const shifts = all.filter((s) => s.employeeId === p.id).sort((a, b) => a.start.localeCompare(b.start));
    const day = shifts[0]?.start.slice(0, 10);
    const mates = all.filter((s) => day && s.start.startsWith(day) && s.employeeId !== p.id && s.roleId === shifts[0]!.roleId).map((s) => staff.find((x) => x.id === s.employeeId)?.name).filter((x): x is string => !!x);
    const role = p.roles[0]!;
    const sick = banks(p, false, house.jurisdiction, setup?.place === "la", people.length, localToday()).find((b) => b.id === "sick");
    return [{ hire: h, shifts, mates: [...new Set(mates)].slice(0, 3), rateCents: role.rateCents ?? 0, tipped: role.tipped ?? list.find((x) => x.id === role.roleId)?.tipped ?? false, weekly: (company?.payEvery ?? "week") === "week", sick: sick ? { hours: sick.hours, ...(sick.from ? { from: sick.from } : {}) } : null }];
  });
  const saveDemo = (d: Partial<Demo>, label: string) => commit(label, [{ path: "company/demo", data: { ...demo, ...d } }]);
  /** The night Hours and tips opens on, when the inbox sends you there. */
  const [payNight, setPayNight] = useState<number | null>(null);
  useEffect(() => { if (tab !== "payday") setPayNight(null); }, [tab]);
  /** Settles one sample item, or reopens it with null. */
  const act: Act = (id, value, label) => {
    const { [id]: _old, ...rest } = demo.done ?? {};
    saveDemo({ done: value === null ? rest : { ...rest, [id]: value } }, label);
  };
  /** A yes to new days also changes the made-up person's file, so Schedule warns by the days they asked for. */
  const answerRequest = (r: Request, value: "Yes" | "No" | null, label: string) => {
    const { [r.id]: before, ...rest } = demo.done ?? {};
    const writes: Parameters<typeof commit>[1] = [{ path: "company/demo", data: { ...demo, done: value === null ? rest : { ...rest, [r.id]: value } } }];
    const p = r.kind === "days" ? staff.find((x) => x.id === r.personId && x.active && isMadeUp(x)) : undefined;
    if (p && r.kind === "days" && (value === "Yes" || (value === null && before === "Yes"))) writes.push({ path: `people/${p.id}`, data: { ...p, availableDays: canWork(value === "Yes" ? r.next : r.now) } });
    commit(label, writes);
  };
  const due = dueOut(ways, ui.weekStart);
  const late = (text: string) => (due && due < localToday() && ui.weekStart > localToday() ? `${text} It was due out ${dayDate(due)}.` : text);
  /** What is really waiting in this restaurant, for the top of the inbox. */
  const waitingHere = (): RealItem[] => [
    ...writeups.filter(waiting).map((w) => ({ title: `${w.name}'s write-up`, body: `${stateOf(w)}. ${w.reason}, ${dayDate(w.date)}.`, action: "Open", topic: "inWriteups" as const, go: () => { patch({ writeup: w }); go("writeups"); } })),
    ...Object.entries(data.docs["weeks"] ?? {}).flatMap(([id, w]) => { const asked = (w as unknown as Week).asked; const start = id.slice(HOUSE_ID.length + 1) as LocalDate; return asked ? [{ title: `The week of ${dayDate(start)} needs your OK`, body: `It has ${asked}.`, action: "Look at it", topic: "inBusiness" as const, go: () => { patch({ weekStart: start }); setSelection({ kind: "set" }); go("schedule"); } }] : []; }),
    ...(people.length && week.status !== "set" && !week.asked ? [{ title: `Set the week of ${shortDate(ui.weekStart)}`, body: late(view.noBudget ? "Say how many people each day needs first." : !view.open.length ? "Every shift is filled." : `${view.open.length} open ${view.open.length === 1 ? "shift" : "shifts"}.`), action: view.noBudget ? "Create a budget" : "Open", topic: "inSchedule" as const, go: () => go(view.noBudget ? "budget" : "schedule") }] : []),
    ...view.fixes.flatMap((f) => (f.kind === "event" ? [{ title: `Nobody on ${f.event.name}`, body: `${dayDate(f.event.date)}, ${f.event.guests} guests in ${f.event.room}. Sample event.`, action: "Assign someone", topic: "inSchedule" as const, go: () => { go("schedule"); setTimeout(() => setSelection({ kind: "event", id: f.event.id }), 60); } }] : [])),
    ...(view.overtimeIds.size ? [{ title: "Overtime on the schedule", body: [...view.overtimeIds].map((id) => people.find((p) => p.id === id)?.name).filter(Boolean).join(", "), action: "Fix it", topic: "inSchedule" as const, go: () => go("schedule") }] : []),
  ];
  const logs = (data.docs["logs"] ?? {}) as unknown as Readonly<Record<string, ShiftNotes>>;
  const lastPay = demoWeek(lastFullWeek(), house, demo);
  /** The home screen lists everything this person may deal with, not only what they asked to get in their inbox. */
  const outstanding = (): HomeItem[] => {
    const work = sampleWork(ways, demo, lastPay);
    const night = (n: number) => () => { setPayNight(n); go("payday"); };
    return [
      ...waitingHere().filter((i) => can(rules, level, TOPICS.find((t) => t.id === i.topic)!.needs)),
      ...(can(rules, level, "schedule") ? stillBroken(logs, localToday()).map((b) => ({ title: `Fix: ${b.what.length > 60 ? `${b.what.slice(0, 57)}…` : b.what}`, body: `From the shift notes, ${dayDate(b.date)}.`, go: () => go("log") })) : []),
      ...(can(rules, level, "payroll") ? [
        ...(work.stuck.length ? [{ title: `Fix ${work.stuck.length} ${work.stuck.length === 1 ? "night" : "nights"} of tips`, body: "Missing clock-ins or clock-outs.", sample: true, go: night(work.stuck[0]!.i) }] : []),
        ...(work.ready.length ? [{ title: `Approve ${work.ready.length} ${work.ready.length === 1 ? "night" : "nights"} of tips`, body: "Ready to lock.", sample: true, go: night(work.ready[0]!.i) }] : []),
      ] : []),
      ...(can(rules, level, "schedule") ? work.requests.map((s) => ({ title: s.title, body: s.body, sample: true, go: () => go("requests") })) : []),
    ];
  };
  const saveCompany = (s: Omit<Setup, "step">, c: Company) => {
    data.save("company/main", { ...c });
    data.save("setup/main", { ...s, step: setup?.step ?? "team" });
    patch({ company: null });
  };
  const editPerson = staff.find((p) => p.id === personId) as PersonFile | undefined;
  const cardPerson = staff.find((p) => p.id === card) as PersonFile | undefined;
  const addPositions = (made: Position[]) => {
    const next = [...list.filter((p) => !made.some((m) => m.id === p.id)), ...made];
    setPositions(next);
    savePositions(made.length === 1 ? `${made[0]!.name} included` : `${made.length} jobs included`, next);
  };
  const setRooms = (list: Room[], label: string) => commit(label, [{ path: "setup/rooms", data: { list } }]);
  const setLogo = (l: Logo | null) => commit(l ? "Logo added" : "Logo removed", [{ path: "setup/logo", data: l }]);
  const finishSetup = () => {
    if (setup) data.save("setup/main", { ...setup, step: "done" });
    patch({ stage: null });
    scrollTo(0, 0);
    location.hash = "#home";
  };
  const addPeople = (list: StaffMember[], label = `Added ${list.length} to your team`) => commit(label, list.map((p) => ({ path: `people/${p.id}`, data: p })));

  const facts = () => {
    if (!setup || stage === "details") return "The manager is setting up. This screen takes a document upload, or the restaurant name, address and EIN. The address sets the wage rules and pay schedule by itself. Next they build or import their team, then reach the home screen.";
    const lines = [
      `Restaurant: ${setup.restaurant}. Setup ${stage ? "in progress: adding the team" : "finished"}.${company?.payEvery ? ` Staff are paid every ${company.payEvery}.`.replace("every twice", "twice") : ""} Current screen: ${tab}. The screens inbox, tonight, payday, hiring, cases, owner and staffapp run on made-up sample data; never present anything on them as real.`,
      `Team (${people.length}): ${people.map((p) => `${p.name} (${p.roles.map((r) => roleName(r.roleId)).join(", ")}${view.minutes.has(p.id) ? `, ${hrs(view.minutes.get(p.id)!.worked)}h this week` : ""})`).join("; ") || "nobody yet"}`,
      `Week being viewed starts ${view.ctx.weekStart}, status ${week.status}, ${view.noBudget ? "with no staffing budget yet" : hasSecond ? `using the ${PLAN_NAMES[week.planId]}` : "with one staffing budget"}. ${week.shifts.length} of ${view.slots} shifts filled. Budget ${usd(view.budgetCents)}, projected ${usd(view.projectedCents)}.`,
      ...view.events.map((e) => `Private event (sample): ${e.name}, ${e.guests} guests, ${e.date} at ${e.start}, ${e.room}, ${staffOn(e, week.shifts).length || "nobody"} assigned`),
      ...view.fixes.flatMap((f) => { if (f.kind !== "watch") return []; const t = watchText(f.who, f.watch, house); return [`Schedule warning: ${t.title} ${t.body}`]; }),
      ...(!open("budget") ? [] : [`Sales${sampleSales.size ? " (sample figures, the register isn't connected yet; say so if you quote them)" : ""}: last weeks ${Object.entries(sales.weeks).sort().slice(-4).map(([w, c]) => `week of ${w} ${usd(c)}`).join(", ") || "none"}. Projected for the week being viewed: ${(() => { const p = project(sales, ui.weekStart); return p ? `${usd(p.cents)}, from ${p.base.from}` : "unknown"; })()}.`]),
      `Openers and closers this week: ${week.shifts.filter((s) => s.part).map((s) => `${people.find((p) => p.id === s.employeeId)?.name ?? "someone who left"} ${s.part === "open" ? "opens" : "closes"} ${dayDate(s.start.slice(0, 10) as LocalDate)}`).join(", ") || "none marked"}.`,
      `House rules: swaps ${ways.swapAlone ? "that meet the rules go through without a manager" : "always need a manager's yes"}; rest warning under ${ways.restHours} hours; schedule out ${ways.outDays} days ahead; days off asked for ${ways.askDays} days ahead. They are changed on the screen called House rules.`,
      `Overtime: ${[...view.overtimeIds].map((id) => `${people.find((p) => p.id === id)?.name} ${hrs(view.minutes.get(id)!.overtime)}h`).join(", ") || "none"}.`,
      `Open shifts: ${Object.entries(view.open.reduce<Record<string, number>>((m, o) => { const k = `${roleName(o.roleId)} on ${dayDate(o.start.slice(0, 10) as LocalDate)}`; m[k] = (m[k] ?? 0) + 1; return m; }, {})).map(([k, n]) => `${n} ${k}`).join(", ") || "none"}.`,
      ...(!open("writeups") ? [] : [`Write-ups: ${writeups.slice(0, 20).map((w) => `${w.name} ${w.date} ${w.reason}, ${stateOf(w).toLowerCase()}`).join("; ") || "none"}.`]),
      ...(level === "owner" ? [] : [`The person asking has the access of ${levelWords(rules, level)}.${can(rules, level, "seePay") ? "" : " They may not be told what anyone is paid."}`]),
    ];
    return lines.join("\n");
  };
  const it = useAssistant(claude, {
    staff,
    go,
    openWriteup,
    openPerson: (d) => {
      if (!stage) go("team");
      // After the screen change, which closes any open form.
      setTimeout(() => patch({ draft: { ...BLANK_PERSON, ...d } }), 60);
    },
    openFile: !stage ? (id) => { location.hash = `#team/${id}`; } : null,
    ready: !stage,
    copyWeek: !stage && open("schedule") ? () => { go("schedule"); return duplicate(); } : null,
    fillWeek: !stage && open("schedule") ? () => { go("schedule"); return fill(); } : null,
    fillCompany: stage === "details" ? (d) => setUi((u) => ({ ...u, company: { ...(u.company ?? companyDraft(setup, company)), ...d } })) : null,
    facts,
    moved: (text) => {
      setTalking(false);
      if (tab !== "home" || screenFromHash() !== "home") setToast((t) => (t?.undoable ? t : { text, undoable: false }));
    },
  });

  const railed = useMedia("(min-width: 820px) and (hover: hover)");
  const waits = stage || level === "employee" ? { alerts: 0, messages: 0 } : waitingFor((t) => can(rules, level, t), ways, demo, lastPay, waitingHere());
  const status =
    data.lost ? "Can't open this restaurant's data. Reload, or ask the owner for access."
    : data.saveState === "failed" ? "That change didn't save."
    : !data.ready && data.slow ? "Still trying to reach your data."
    : null;

  return (
    <AccessContext.Provider value={{ level, rules, side }}><HouseContext.Provider value={ways}><div className="app">
      {level !== "owner" && <div className="viewing" role="status"><span>You're seeing the app as {levelWords(rules, level)}</span>{level === "manager" && <span className="halves">{SIDES.map((s) => <button key={s} aria-pressed={s === side} onClick={() => { setSide(s); setSelection(null); }}>{SIDE_NAMES[s]}</button>)}</span>}<button onClick={() => { seeAs("owner"); if (level === "employee") location.hash = "#access"; }}>Back to owner</button></div>}
      {data.ready && !stage && level !== "employee" && railed && <Rail tabs={TABS.filter((t) => open(t.id))} current={tab} under={UNDER[tab] ?? tab} alerts={{ payday: lastPay.open.length }} startOver={() => setStartingOver(true)} />}
      {data.ready && stage !== "opening" && level !== "employee" && <header className="top">
        <div className="wrap bar">
          {!stage && !railed && <Menu current={tab} alerts={{ payday: lastPay.open.length }} startOver={() => setStartingOver(true)} />}
          <a className="brand" href="#home" aria-label="RPM, go to home">
            <b>RPM<i className="stop" /></b>
            {logo ? <img className={logo.onBlack ? "on-black" : ""} src={logo.src} alt={setup?.restaurant ?? "Your logo"} /> : setup && !stage && <small>{setup.restaurant}</small>}
          </a>
          {!stage && !railed && <nav aria-label="Main">
            {TABS.filter((t) => open(t.id)).map((t) => (
              <a key={t.id} href={`#${t.id}`} aria-current={(UNDER[tab] ?? tab) === t.id ? "page" : undefined}>
                <Icon name={t.icon} />
                {t.label}
              </a>
            ))}
          </nav>}
          <div className="tools">
            <span className="saved" aria-live="polite">{data.saveState === "saving" ? "Saving…" : data.kind === "browser" ? "Saved on this device" : "Saved"}</span>
            {!stage && <button className="ghost" onClick={() => setIdeas(true)} aria-label="Best practices"><Icon name="idea" /><span className="wide">Best practices</span></button>}
            {(stage || tab !== "home") && (
              <button className="ghost" onClick={() => { setTalking(true); if (it.voice.canListen) it.voice.listen(); }} aria-label="Ask for what you need"><Icon name="mic" /><span className="wide">Ask</span></button>
            )}
            {undo.length > 0 && <button className="ghost" onClick={undoLast} aria-label="Undo last change"><Icon name="undo" /><span className="wide">Undo</span></button>}
            {!stage && ([["Messages", "chat", "#inbox/messages", waits.messages], ["Alerts", "bell", "#inbox", waits.alerts]] as const).map(([name, icon, href, n]) => <a key={name} className="ghost badged" href={href} aria-label={n ? `${name}, ${n} waiting` : name} title={name}><Icon name={icon} />{n > 0 && <span className="attn">{n}</span>}</a>)}
          </div>
        </div>
      </header>}

      {status && (
        <div className="alert" role="alert">
          {status}
          {data.saveState === "failed" && !data.lost && <button className="link" onClick={data.retry}>Try again</button>}
        </div>
      )}

      {!data.ready ? (
        <Loading />
      ) : stage === "opening" ? (
        <Opening onDone={() => patch({ stage: "details" })} />
      ) : stage === "details" ? (
        <main className="wrap narrow setup">
          <h1>The basics. <span>You only do this once.</span></h1>
          <CompanyForm rooms={rooms} setRooms={setRooms} logo={logo} setLogo={setLogo} draft={details} setDraft={(d) => patch({ company: d })} claude={claude} submitLabel="Continue" onSubmit={(s, c) => { saveCompany(s, c); patch({ stage: "team" }); scrollTo(0, 0); }} />
        </main>
      ) : stage === "team" || !setup ? (
        <TeamStep
          restaurant={setup?.restaurant ?? "your restaurant"} staff={people} claude={claude} addPeople={addPeople} addPositions={addPositions}
          addOne={() => patch({ draft: BLANK_PERSON })} loadSample={loadSample} done={finishSetup} back={() => { patch({ stage: "details" }); scrollTo(0, 0); }}
        />
      ) : !open(tab) ? (
        level === "employee" ? <StaffApp demo={demo} act={act} joined={joinedHires()} save={saveHire} /> : <main className="wrap narrow"><h1>This isn't part of your access</h1><p className="note">Ask the owner if you need it.</p><a className="secondary" href="#home">Go home</a></main>
      ) : tab === "access" ? (
        <Access rules={rules} team={people as PersonFile[]} seeAs={seeAs} save={(r, label) => commit(label, [{ path: "setup/access", data: { rules: r } }])} />
      ) : tab === "rules" ? (
        <HouseRules save={(r, label) => commit(label, [{ path: "setup/house", data: r }])} />
      ) : tab === "home" ? (
        <Home
          it={it} view={view} people={people.length} nextWeek={ui.weekStart}
          writeups={{ total: writeups.length, waiting: writeups.filter(waiting).length }}
        >
          <Outstanding items={outstanding()} />
          <Upcoming today={localToday()} rooms={rooms} weekOf={weekOf} open={open("schedule") ? (date) => { patch({ weekStart: mondayOf(date), day: Math.round((Date.parse(date) - Date.parse(mondayOf(date))) / 86_400_000) }); go("schedule"); } : null} />
        </Home>
      ) : tab === "retention" || tab === "timeliness" || tab === "log" ? (
        <main className="wrap insights"><DashTabs at={tab} />{tab === "log" ? <DailyLog logs={logs} sales={sales} today={localToday()} staff={staff as PersonFile[]} rooms={rooms} save={(date, notes, label) => commit(label, [{ path: `logs/${date}`, data: { ...notes } }])} /> : tab === "retention" ? <Retention staff={staff as PersonFile[]} today={localToday()} /> : <Timeliness openCard={setCard} staff={staff as PersonFile[]} today={localToday()} />}</main>
      ) : tab === "writeups" ? (
        <Writeups
          staff={staff} all={writeups} draft={ui.writeup} setDraft={(writeup) => patch({ writeup })} claude={claude} restaurant={setup.restaurant} place={setup.place} shiftsOn={(d) => weekOf(mondayOf(d)).shifts}
          save={(w, label, writeup) => { commit(label, [{ path: `writeups/${w.id}`, data: w }]); patch({ writeup }); }}
          remove={(w) => { commit("Write-up deleted", [{ path: `writeups/${w.id}`, data: null }]); patch({ writeup: null }); }}
          say={(text) => setToast({ text, undoable: false })}
        />
      ) : tab === "payday" ? (
        <Payday week={lastFullWeek()} start={payNight} house={house} demo={demo} act={act} setRules={saveDemo} say={(text) => setToast({ text, undoable: false })} />
      ) : tab === "inbox" ? (
        <Inbox at={inboxAt} real={waitingHere()} week={lastPay} openNight={(n) => { setPayNight(n); go("payday"); }} go={go} demo={demo} act={act} seeAs={seeAs} actAll={(done, label) => saveDemo({ done: { ...demo.done, ...done } }, label)} />
      ) : tab === "requests" ? (
        <Requests demo={demo} today={localToday()} staff={staff as PersonFile[]} house={house} employees={people.length} answer={answerRequest} note={act} save={(p) => savePerson(p, false)} />
      ) : tab === "tonight" ? (
        <Tonight demo={demo} act={act} />
      ) : tab === "hiring" ? (
        <Hiring
          demo={demo} act={act} today={localToday()} house={house} team={people} planOf={planOf} restaurant={setup.restaurant || "the restaurant"} weekly={(company?.payEvery ?? "week") === "week"} save={saveHire} finish={finishHire} restart={restartHire} joined={joinedHires()}
          seeShift={(h) => { const start = mondayOf(h.offer!.firstDay); patch({ weekStart: start, view: "shifts", day: Math.round((Date.parse(h.offer!.firstDay) - Date.parse(start)) / 86_400_000) }); go("schedule"); setTimeout(() => setSelection(h.shiftId ? { kind: "shift", id: h.shiftId } : null), 60); setTimeout(() => document.querySelector('.chip[aria-pressed="true"]')?.scrollIntoView({ block: "center" }), 200); }}
        />
      ) : tab === "cases" ? (
        <Cases demo={demo} act={act} writeUp={() => openWriteup({})} />
      ) : tab === "owner" ? (
        <Owner demo={demo} act={act} />
      ) : tab === "staffapp" ? (
        <StaffApp demo={demo} act={act} joined={joinedHires()} save={saveHire} />
      ) : tab === "import" ? (
        <>
          <section className="hero slim"><div className="wrap narrow"><h1>Import your team</h1><p>You'll check every name before it's added.</p></div></section>
          <main className="wrap narrow"><ImportTeam staff={staff} claude={claude} addPositions={addPositions} add={(list) => { addPeople(list); go("team"); }} /></main>
        </>
      ) : tab === "company" ? (
        <>
          <section className="hero slim"><div className="wrap narrow"><h1>Company details</h1></div></section>
          <main className="wrap narrow"><CompanyForm
            full rooms={rooms} setRooms={setRooms} logo={logo} setLogo={setLogo} draft={details} setDraft={(d) => patch({ company: d })} claude={claude} submitLabel="Save"
            onSubmit={(s, c) => { saveCompany(s, c); setToast({ text: "Company details saved", undoable: false }); go("home"); }}
          />
          <button className="link" onClick={() => patch({ stage: "opening" })}>Go through setup again</button> <button className="link bad" onClick={() => setStartingOver(true)}>Start over from scratch</button></main>
        </>
      ) : tab === "team" && editPerson && (level !== "manager" || can(rules, level, "bothSides") || sideOfPerson(editPerson) === side) ? (
        <Person
          key={editPerson.id} p={editPerson} view={view} house={house} employees={people.length} team={people as PersonFile[]} writeups={writeups.filter((w) => w.personId === editPerson.id)}
          edit={() => patch({ draft: draftOf(editPerson) })} save={(p, label) => commit(label, [{ path: `people/${p.id}`, data: p }])}
          writeUp={() => openWriteup({ name: editPerson.name, personId: editPerson.id })}
          openWriteup={(w) => { patch({ writeup: w }); go("writeups"); }}
        />
      ) : tab === "team" ? (
        <Team
          staff={staff} view={view} draft={ui.draft} openCard={setCard} setDraft={(draft) => patch({ draft })} loadSample={loadSample}
          save={savePerson}
        />
      ) : tab === "budget" ? (
        <Budget
          planId={ui.planId} setPlanId={(planId) => patch({ planId })} plan={plan} hasSecond={hasSecond} weekStart={ui.weekStart} staff={staff} openCard={setCard}
          sales={sales} saved={savedSales} sample={sampleSales} saveSales={(s, label) => commit(label, [{ path: "company/sales", data: s }])}
          positions={list} savePositions={savePositions}
          save={(id, t, label) => commit(label, [{ path: planPath(id), data: t }])}
          remove={(id) => commit(`${PLAN_NAMES[id]} removed`, [{ path: planPath(id), data: null }])}
        />
      ) : (
        <Schedule
          twoPlans={hasSecond} openCard={setCard} sales={sales} usual={plan(week.planId)}
          sampleSales={sampleSales.size > 0} requests={sampleWork(ways, demo, lastPay).requests.length}
          view={view} by={ui.view} setBy={(v) => patch({ view: v })} day={ui.day} setDay={(day) => patch({ day })}
          goTo={(weekStart) => { patch({ weekStart }); setSelection(null); }}
          previous={lastWeek} duplicate={duplicate} key={`${level}${side}`}
          selection={selection} select={setSelection}
          saveWeek={saveWeek}
          setWeek={() => { saveWeek("Schedule set", { status: "set", budget: template }); setSelection(null); }}
          ask={(why, who) => { saveWeek(`Waiting for ${who} to approve`, { asked: why }); setSelection(null); }}
          sayReady={(s, on) => saveWeek(`${SIDE_NAMES[s]} ${on ? "is ready" : "isn't ready yet"}`, { ready: [...(week.ready ?? []).filter((x) => x !== s), ...(on ? [s] : [])] })}
          fill={fill}
          loadSample={loadSample}
          say={(text) => setToast({ text, undoable: false })}
        />
      )}

      {data.ready && !stage && tab === "team" && editPerson && ui.draft && can(rules, level, "people") && (
        <div className="over"><PersonForm draft={ui.draft} setDraft={(draft) => patch({ draft })} staff={staff} house={house} save={(p, isNew, names) => { savePerson(p, isNew, names); if (!p.active) go("team"); }} /></div>
      )}
      {cardPerson && !stage && <PersonCard p={cardPerson} view={view} employees={people.length} onClose={() => setCard(null)} />}
      {ideas && !stage && <Practices screen={tab} view={view} go={() => go("schedule")} onClose={() => setIdeas(false)} />}
      {startingOver && (
        <div className="over"><Panel title="Start over from scratch?" onClose={() => setStartingOver(false)} foot={<><button className="secondary" onClick={() => setStartingOver(false)}>Keep everything</button><button className="danger" onClick={startOver}>Clear it all</button></>}>
          <p>This clears the restaurant's details, logo, positions, team, schedules, budget, sales and write-ups, then takes you back to the welcome screen.</p>
          <p className="note">You can undo it until you close or reload the app.</p>
        </Panel></div>
      )}
      {data.ready && stage === "team" && ui.draft && (
        <div className="over"><PersonForm draft={ui.draft} setDraft={(draft) => patch({ draft })} staff={staff} house={house} save={(p, _new, names) => savePerson(p, true, names)} /></div>
      )}
      {talking && (
        <div className="over"><Panel title="What do you need?" onClose={() => { setTalking(false); it.voice.finish(); }}><Talk it={it} hint={stage === "details" ? "Tap and tell me your restaurant’s name and address." : "Tap and say it. “Write up Juan.” “Who’s in overtime?”"} /></Panel></div>
      )}

      {toast && (
        <div className="toast" role="status">
          {toast.text}
          {toast.undoable && <button onClick={undoLast}>Undo</button>}
        </div>
      )}
    </div></HouseContext.Provider></AccessContext.Provider>
  );
}

function Loading() {
  return <main className={`loading ${beenHere() ? "" : "black"}`} aria-busy="true" aria-label="Loading"><i className="pulse" /></main>;
}

/** Last step of setup: build the team by hand, import it, or both. */
function TeamStep({ restaurant, staff, claude, addPeople, addPositions, addOne, loadSample, done, back }: {
  restaurant: string; staff: StaffMember[]; claude: ReturnType<typeof useClaude>; addPeople: (l: StaffMember[]) => void; addPositions: (l: Position[]) => void; addOne: () => void; loadSample: () => void; done: () => void; back: () => void;
}) {
  const [importing, setImporting] = useState(false);
  return (
    <main className="wrap narrow setup">
      <h1>Your team. <span>Who works at {restaurant}?</span></h1>
      <div className="choices">
        <button onClick={addOne}><b>Build your team</b><small>Add people one at a time</small><Icon name="plus" /></button>
        <button aria-expanded={importing} onClick={() => setImporting(!importing)}><b>Import your team</b><small>Spreadsheet, PDF{claude?.images ? ", photo" : ""} or pasted list</small><Icon name="file" /></button>
      </div>
      {importing && <ImportTeam staff={staff} claude={claude} addPositions={addPositions} add={(l) => { addPeople(l); setImporting(false); }} />}
      {staff.length > 0 && <p className="names"><b>{staff.length} on the team</b> {staff.slice(0, 12).map((p) => p.name).join(", ")}{staff.length > 12 && ` and ${staff.length - 12} more`}</p>}
      <div className="row">
        {!staff.length && <button className="link" onClick={loadSample}>Try it with made-up people</button>}
        <button className="secondary" onClick={back}>Back</button>
        <button className={staff.length ? "primary" : "secondary"} onClick={done}>{staff.length ? "Finish" : "Skip for now"}</button>
      </div>
    </main>
  );
}
