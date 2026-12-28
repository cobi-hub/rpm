import { assignFaces } from "./faces.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDays, autoFill, type LaborTemplate, type LocalDate, type StaffMember } from "@rpm/core";
import { Talk, useAssistant } from "./Assistant.js";
import { Budget } from "./Budget.js";
import { useClaude } from "./claude.js";
import { Home } from "./Home.js";
import { ImportTeam } from "./Import.js";
import { asLogo, type Logo } from "./logo.js";
import { SCREENS, type Screen } from "./intents.js";
import {
  EMPTY_WEEK, HOUSE_ID, PLAN_NAMES, WORKBOOK, carryOver, dayDate, hrs, houseFor, localToday, mondayOf, nextMonday, planPath, roleName, usd, viewWeek, weekPath,
  type Company, type PlanId, type Setup, type Week,
} from "./model.js";
import { SAMPLE_TEAM } from "./sample.js";
import { Schedule, type Selection } from "./Schedule.js";
import { host, useData, type Doc } from "./store.js";
import { BLANK_PERSON, PersonForm, Team, draftOf, type PersonDraft } from "./Team.js";
import { Person, PersonCard, withPayHistory, type PersonFile } from "./Person.js";
import { PositionsForm, toRows, type PositionRow } from "./Positions.js";
import { BLANK_BUDGET, DEFAULT_POSITIONS, averageRates, fitTemplate, openShifts, setPositions, type Position } from "./positions.js";
import { demoWeek, type Act, type Demo } from "./demo.js";
import { Cases } from "./Cases.js";
import { Hiring } from "./Hiring.js";
import { Inbox, type RealItem } from "./Inbox.js";
import { Menu } from "./Menu.js";
import { Owner } from "./Owner.js";
import { StaffApp } from "./StaffApp.js";
import { Tonight } from "./Tonight.js";
import { Payday } from "./Payday.js";
import { lastFullWeek, withSample } from "./pos.js";
import { Practices } from "./Practices.js";
import { NO_SALES, project, type Sales } from "./sales.js";
import { Opening } from "./Opening.js";
import { Icon, Panel } from "./ui.js";
import { CompanyForm, companyDraft, type CompanyDraft } from "./Welcome.js";
import { Writeups, blankWriteup, waiting, stateOf, type Writeup, type WriteupDraft } from "./Writeups.js";

const COLLECTIONS = ["setup", "company", "people", "plans", "weeks", "writeups"] as const;
const TABS = [
  { id: "home", label: "Home", icon: "home" },
  { id: "schedule", label: "Schedule", icon: "calendar" },
  { id: "team", label: "Team", icon: "people" },
  { id: "budget", label: "Budget", icon: "dollar" },
] as const;
/** Screens without a tab of their own light up the tab they belong to. */
const UNDER: Partial<Record<Screen, Screen>> = { writeups: "team", import: "team", company: "home", positions: "team", payday: "home", inbox: "home", tonight: "home", owner: "home", hiring: "team", cases: "team", staffapp: "team" };
const screenFromHash = (): Screen => SCREENS.find((s) => s === location.hash.slice(1).split("/")[0]) ?? "home";
/** "#team/abc" is one person's file. */
const personFromHash = () => /^#team\/([\w-]+)$/.exec(location.hash)?.[1] ?? null;
const DEFAULT_SETUP: Setup = { companyName: "", restaurant: "", place: "la", step: "team" };

export interface UiState {
  weekStart: LocalDate;
  by: "position" | "person";
  day: number;
  planId: PlanId;
  draft: PersonDraft | null;
  writeup: WriteupDraft | null;
  company: CompanyDraft | null;
  /** Positions being edited, before they are saved. */
  positions: PositionRow[] | null;
  /** Where setup is up to. null once it is finished, or before it has been opened. */
  stage: Stage | null;
}
type Stage = "opening" | "details" | "positions" | "team";
const VISITED = "rpm-visited";
/** Someone new lands on the black opening, so the page starts black for them and white for everyone else. */
const beenHere = () => { try { return localStorage.getItem(VISITED) === "1"; } catch { return false; } };
const rememberVisit = () => { try { localStorage.setItem(VISITED, "1"); } catch { /* only a preference */ } };
export const newId = () => crypto.randomUUID().slice(0, 12);

interface Change {
  path: string;
  before: Doc | null;
}

export function App({ saved }: { saved: Partial<UiState> }) {
  const data = useData(COLLECTIONS);
  const claude = useClaude();
  const [tab, setTab] = useState<Screen>(screenFromHash);
  const [personId, setPersonId] = useState(personFromHash);
  const [card, setCard] = useState<string | null>(null);
  const [startingOver, setStartingOver] = useState(false);
  const [talking, setTalking] = useState(false);
  const [ideas, setIdeas] = useState(false);
  const [ui, setUi] = useState<UiState>({ weekStart: nextMonday(localToday()), by: "position", day: 0, planId: "current", draft: null, writeup: null, company: null, positions: null, stage: null, ...saved });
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
  const template = week.status === "set" && week.budget ? week.budget : plan(week.planId);
  const view = useMemo(() => viewWeek(house, ui.weekStart, week, template, staff), [house, ui.weekStart, week, template, staff, positions]);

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
    const { budget: _old, ...rest } = week;
    commit(label, [{ path: weekPath(ui.weekStart), data: { ...rest, status: "draft", ...next } }]);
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
    const list = [...mine.map((p) => (DEFAULT_POSITIONS.some((d) => d.id === p.id) ? { ...p, removed: false } : p)), ...DEFAULT_POSITIONS.filter((d) => !mine.some((p) => p.id === d.id))];
    commit("Sample team added", [
      { path: "setup/positions", data: { list } },
      ...(planDoc("current") ? [] : [{ path: planPath("current"), data: openShifts(WORKBOOK.current) }]),
      ...SAMPLE_TEAM.map((p) => ({ path: `people/${p.id}`, data: p })),
    ]);
  };
  const startOver = () => {
    commit("Everything cleared", COLLECTIONS.flatMap((c) => Object.keys(data.docs[c] ?? {}).map((id) => ({ path: `${c}/${id}`, data: null }))));
    setStartingOver(false);
    setSelection(null);
    patch({ draft: null, writeup: null, company: null, positions: null, planId: "current", stage: "opening" });
    location.hash = "#home";
  };
  const savePerson = (p: PersonFile, isNew: boolean) => commit(
    isNew ? `${p.name} added to the team` : p.active ? `${p.name} updated` : `${p.name} removed from the team`,
    [{ path: `people/${p.id}`, data: withPayHistory(staff.find((x) => x.id === p.id), p, localToday(), newId) }],
  );
  const savePositions = (list: Position[]) => {
    commit("Positions saved", [{ path: "setup/positions", data: { list } }]);
    patch({ positions: null });
  };
  const rows = ui.positions ?? toRows(positions ?? (staff.some((p) => p.active) ? DEFAULT_POSITIONS : []));
  const inUse = (id: string) => staff.filter((p) => p.active && p.roles.some((r) => r.roleId === id)).length;

  const people = staff.filter((p) => p.active);
  const go = (s: Screen) => {
    if (s !== tab || personFromHash()) location.hash = `#${s}`;
  };
  const openWriteup = (d: Partial<WriteupDraft>) => {
    patch({ writeup: blankWriteup(d) });
    go("writeups");
  };
  const fill = (): string => {
    const none = (text: string) => {
      setToast({ text, undoable: false });
      return text;
    };
    if (week.status === "set") return none("That week is already set. Reopen it first.");
    const r = autoFill(view.ctx, week.shifts, newId);
    if (!r.filled) return none(people.length ? "There was nothing left that could be filled without overtime." : "Add your team first.");
    const text = r.unfilled ? `Filled ${r.filled}. ${r.unfilled} still open` : `Filled all ${r.filled}`;
    saveWeek(text, { shifts: r.shifts });
    return text;
  };
  const lastWeek = weekOf(addDays(ui.weekStart, -7));
  /** Puts last week's names on the same days, in place of anything already here. */
  const duplicate = (): string => {
    const none = (text: string) => {
      setToast({ text, undoable: false });
      return text;
    };
    if (week.status === "set") return none("That week is already set. Reopen it first.");
    const next = carryOver(lastWeek, staff, newId);
    if (!next.length) return none("Nobody was scheduled last week, so there's nothing to duplicate.");
    const left = lastWeek.shifts.length - next.length;
    const text = `Duplicated last week, ${next.length} ${next.length === 1 ? "shift" : "shifts"}${left ? `. ${left} belonged to people who left` : ""}`;
    saveWeek(text, { shifts: next });
    return text;
  };
  const demo = (data.docs["company"]?.["demo"] as unknown as Demo | undefined) ?? {};
  const saveDemo = (d: Partial<Demo>, label: string) => commit(label, [{ path: "company/demo", data: { ...demo, ...d } }]);
  /** Settles one sample item, or reopens it with null. */
  /** The night Hours and tips opens on, when the inbox sends you there. */
  const [payNight, setPayNight] = useState<number | null>(null);
  useEffect(() => { if (tab !== "payday") setPayNight(null); }, [tab]);
  const act: Act = (id, value, label) => {
    const { [id]: _old, ...rest } = demo.done ?? {};
    saveDemo({ done: value === null ? rest : { ...rest, [id]: value } }, label);
  };
  /** What is really waiting in this restaurant, for the top of the inbox. */
  const waitingHere = (): RealItem[] => [
    ...writeups.filter(waiting).map((w) => ({ title: `${w.name}'s write-up`, body: `${stateOf(w)}. ${w.reason}, ${dayDate(w.date)}.`, action: "Open", who: ["gm", "hr"] as const, go: () => { patch({ writeup: w }); go("writeups"); } })),
    ...(people.length && week.status !== "set" ? [{ title: "Next week's schedule isn't set", body: view.noBudget ? "Say how many people each day needs first." : `${view.open.length} open ${view.open.length === 1 ? "shift" : "shifts"}.`, action: view.noBudget ? "Create a budget" : "Open", who: ["gm"] as const, go: () => go(view.noBudget ? "budget" : "schedule") }] : []),
    ...(view.overtimeIds.size ? [{ title: "Overtime on the schedule", body: [...view.overtimeIds].map((id) => people.find((p) => p.id === id)?.name).filter(Boolean).join(", "), action: "Fix it", who: ["gm"] as const, go: () => go("schedule") }] : []),
  ];
  const saveCompany = (s: Omit<Setup, "step">, c: Company) => {
    data.save("company/main", { ...c });
    data.save("setup/main", { ...s, step: setup?.step ?? "team" });
    patch({ company: null });
  };
  const editPerson = staff.find((p) => p.id === personId) as PersonFile | undefined;
  const cardPerson = staff.find((p) => p.id === card) as PersonFile | undefined;
  const addPositions = (made: Position[]) => {
    const list = [...(positions ?? DEFAULT_POSITIONS), ...made];
    setPositions(list);
    commit("Added. Check which are tipped, under Positions", [{ path: "setup/positions", data: { list } }]);
  };
  const setLogo = (l: Logo | null) => commit(l ? "Logo added" : "Logo removed", [{ path: "setup/logo", data: l }]);
  const finishSetup = () => {
    if (setup) data.save("setup/main", { ...setup, step: "done" });
    patch({ stage: null });
    scrollTo(0, 0);
    location.hash = "#home";
  };
  const addPeople = (list: StaffMember[], label = `Added ${list.length} to your team`) => commit(label, list.map((p) => ({ path: `people/${p.id}`, data: p })));

  const facts = () => {
    if (!setup || stage === "details") return "The manager is setting up. This screen takes a document upload, or the restaurant name, address and EIN. The address sets the wage rules and pay schedule by itself. Next they set positions and hourly rates, then build or import their team, then reach the home screen.";
    const lines = [
      `Restaurant: ${setup.restaurant}. Setup ${stage ? "in progress: adding the team" : "finished"}.${company?.payEvery ? ` Staff are paid every ${company.payEvery}.`.replace("every twice", "twice") : ""} Current screen: ${tab}. The screens inbox, tonight, payday, hiring, cases, owner and staffapp run on made-up sample data; never present anything on them as real.`,
      `Team (${people.length}): ${people.map((p) => `${p.name} (${p.roles.map((r) => roleName(r.roleId)).join(", ")}${view.minutes.has(p.id) ? `, ${hrs(view.minutes.get(p.id)!.worked)}h this week` : ""})`).join("; ") || "nobody yet"}`,
      `Week being viewed starts ${view.ctx.weekStart}, status ${week.status}, ${view.noBudget ? "with no staffing budget yet" : hasSecond ? `using the ${PLAN_NAMES[week.planId]}` : "with one staffing budget"}. ${week.shifts.length} of ${view.slots} shifts filled. Budget ${usd(view.budgetCents)}, projected ${usd(view.projectedCents)}.`,
      `Sales${sampleSales.size ? " (sample figures, the register isn't connected yet; say so if you quote them)" : ""}: last weeks ${Object.entries(sales.weeks).sort().slice(-4).map(([w, c]) => `week of ${w} ${usd(c)}`).join(", ") || "none"}. Projected for the week being viewed: ${(() => { const p = project(sales, ui.weekStart); return p ? `${usd(p.cents)}, from ${p.base.from}` : "unknown"; })()}.`,
      `Openers and closers this week: ${week.shifts.filter((s) => s.part).map((s) => `${people.find((p) => p.id === s.employeeId)?.name ?? "someone who left"} ${s.part === "open" ? "opens" : "closes"} ${dayDate(s.start.slice(0, 10) as LocalDate)}`).join(", ") || "none marked"}.`,
      `Overtime: ${[...view.overtimeIds].map((id) => `${people.find((p) => p.id === id)?.name} ${hrs(view.minutes.get(id)!.overtime)}h`).join(", ") || "none"}.`,
      `Open shifts: ${Object.entries(view.open.reduce<Record<string, number>>((m, o) => { const k = `${roleName(o.roleId)} on ${dayDate(o.start.slice(0, 10) as LocalDate)}`; m[k] = (m[k] ?? 0) + 1; return m; }, {})).map(([k, n]) => `${n} ${k}`).join(", ") || "none"}.`,
      `Write-ups: ${writeups.slice(0, 20).map((w) => `${w.name} ${w.date} ${w.reason}, ${stateOf(w).toLowerCase()}`).join("; ") || "none"}.`,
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
    copyWeek: !stage ? () => { go("schedule"); return duplicate(); } : null,
    fillWeek: !stage ? () => { go("schedule"); return fill(); } : null,
    fillCompany: stage === "details" ? (d) => setUi((u) => ({ ...u, company: { ...(u.company ?? companyDraft(setup, company)), ...d } })) : null,
    facts,
    moved: (text) => {
      setTalking(false);
      if (tab !== "home" || screenFromHash() !== "home") setToast((t) => (t?.undoable ? t : { text, undoable: false }));
    },
  });

  const status =
    data.lost ? "Can't open this restaurant's data. Reload, or ask the owner for access."
    : data.saveState === "failed" ? "That change didn't save."
    : !data.ready && data.slow ? "Still trying to reach your data."
    : null;

  return (
    <div className="app">
      {data.ready && stage !== "opening" && <header className="top">
        <div className="wrap bar">
          {!stage && <Menu current={tab} startOver={() => setStartingOver(true)} />}
          <a className="brand" href="#home" aria-label="RPM, go to home">
            <b>RPM<i className="stop" /></b>
            {logo ? <img className={logo.onBlack ? "on-black" : ""} src={logo.src} alt={setup?.restaurant ?? "Your logo"} /> : setup && !stage && <small>{setup.restaurant}</small>}
          </a>
          {!stage && <nav aria-label="Main">
            {TABS.map((t) => (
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
          <CompanyForm logo={logo} setLogo={setLogo} draft={details} setDraft={(d) => patch({ company: d })} claude={claude} submitLabel="Continue" onSubmit={(s, c) => { saveCompany(s, c); patch({ stage: "positions" }); scrollTo(0, 0); }} />
        </main>
      ) : stage === "positions" ? (
        <main className="wrap narrow setup">
          <h1>Positions and pay. <span>Use your own names.</span></h1>
          <PositionsForm rows={rows} setRows={(positions) => patch({ positions })} before={positions ?? []} inUse={inUse} submitLabel="Continue"
            onSubmit={(list) => { savePositions(list); patch({ stage: "team" }); scrollTo(0, 0); }}
            onBack={() => { patch({ stage: "details" }); scrollTo(0, 0); }} onSkip={() => { patch({ stage: "team" }); scrollTo(0, 0); }} />
        </main>
      ) : stage === "team" || !setup ? (
        <TeamStep
          restaurant={setup?.restaurant ?? "your restaurant"} staff={people} claude={claude} addPeople={addPeople} addPositions={addPositions}
          addOne={() => patch({ draft: BLANK_PERSON })} loadSample={loadSample} done={finishSetup} back={() => { patch({ stage: "positions" }); scrollTo(0, 0); }}
        />
      ) : tab === "home" ? (
        <Home
          it={it} view={view} people={people.length} nextWeek={ui.weekStart}
          writeups={{ total: writeups.length, waiting: writeups.filter(waiting).length }}
        />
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
        <Inbox real={waitingHere()} week={demoWeek(lastFullWeek(), house, demo)} openNight={(n) => { setPayNight(n); go("payday"); }} go={go} demo={demo} act={act} actAll={(done, label) => saveDemo({ done: { ...demo.done, ...done } }, label)} />
      ) : tab === "tonight" ? (
        <Tonight demo={demo} act={act} />
      ) : tab === "hiring" ? (
        <Hiring demo={demo} act={act} />
      ) : tab === "cases" ? (
        <Cases demo={demo} act={act} writeUp={() => openWriteup({})} />
      ) : tab === "owner" ? (
        <Owner demo={demo} act={act} />
      ) : tab === "staffapp" ? (
        <StaffApp demo={demo} act={act} />
      ) : tab === "import" ? (
        <>
          <section className="hero slim"><div className="wrap narrow"><h1>Import your team</h1><p>You'll check every name before it's added.</p></div></section>
          <main className="wrap narrow"><ImportTeam staff={staff} claude={claude} addPositions={addPositions} add={(list) => { addPeople(list); go("team"); }} /></main>
        </>
      ) : tab === "positions" ? (
        <>
          <section className="hero slim"><div className="wrap narrow"><h1>Positions and pay</h1><p>Use your own names. A new person starts at the rate you set here. People already on the team keep theirs.</p></div></section>
          <main className="wrap narrow"><PositionsForm rows={rows} setRows={(positions) => patch({ positions })} before={positions ?? DEFAULT_POSITIONS} inUse={inUse} submitLabel="Save" onSubmit={(list) => { savePositions(list); history.length > 1 ? history.back() : go("team"); }} /></main>
        </>
      ) : tab === "company" ? (
        <>
          <section className="hero slim"><div className="wrap narrow"><h1>Company details</h1></div></section>
          <main className="wrap narrow"><CompanyForm
            full logo={logo} setLogo={setLogo} draft={details} setDraft={(d) => patch({ company: d })} claude={claude} submitLabel="Save"
            onSubmit={(s, c) => { saveCompany(s, c); setToast({ text: "Company details saved", undoable: false }); go("home"); }}
          />
          <button className="link" onClick={() => patch({ stage: "opening" })}>Go through setup again</button> <button className="link bad" onClick={() => setStartingOver(true)}>Start over from scratch</button></main>
        </>
      ) : tab === "team" && editPerson ? (
        <Person
          key={editPerson.id} p={editPerson} view={view} writeups={writeups.filter((w) => w.personId === editPerson.id)}
          edit={() => patch({ draft: draftOf(editPerson) })} save={(p, label) => commit(label, [{ path: `people/${p.id}`, data: p }])}
          writeUp={() => openWriteup({ name: editPerson.name, personId: editPerson.id })}
          openWriteup={(w) => { patch({ writeup: w }); go("writeups"); }}
        />
      ) : tab === "team" ? (
        <Team
          staff={staff} view={view} draft={ui.draft} setDraft={(draft) => patch({ draft })} loadSample={loadSample}
          save={savePerson}
        />
      ) : tab === "budget" ? (
        <Budget
          planId={ui.planId} setPlanId={(planId) => patch({ planId })} plan={plan} hasSecond={hasSecond} weekStart={ui.weekStart} staff={staff} openCard={setCard}
          sales={sales} saved={savedSales} sample={sampleSales} saveSales={(s, label) => commit(label, [{ path: "company/sales", data: s }])}
          save={(id, t, label) => commit(label, [{ path: planPath(id), data: t }])}
          remove={(id) => commit(`${PLAN_NAMES[id]} removed`, [{ path: planPath(id), data: null }])}
        />
      ) : (
        <Schedule
          twoPlans={hasSecond} openCard={setCard}
          view={view} by={ui.by} setBy={(by) => patch({ by })} day={ui.day} setDay={(day) => patch({ day })}
          goTo={(weekStart) => { patch({ weekStart }); setSelection(null); }}
          previous={lastWeek} duplicate={duplicate}
          selection={selection} select={setSelection}
          saveWeek={saveWeek}
          setWeek={() => { saveWeek("Schedule set", { status: "set", budget: template }); setSelection(null); }}
          fill={fill}
          loadSample={loadSample}
          say={(text) => setToast({ text, undoable: false })}
        />
      )}

      {data.ready && !stage && tab === "team" && editPerson && ui.draft && (
        <div className="over"><PersonForm draft={ui.draft} setDraft={(draft) => patch({ draft })} staff={staff} house={house} save={(p, isNew) => { savePerson(p, isNew); if (!p.active) go("team"); }} /></div>
      )}
      {cardPerson && !stage && <PersonCard p={cardPerson} view={view} onClose={() => setCard(null)} />}
      {ideas && !stage && <Practices screen={tab} view={view} go={() => go("schedule")} onClose={() => setIdeas(false)} />}
      {startingOver && (
        <div className="over"><Panel title="Start over from scratch?" onClose={() => setStartingOver(false)} foot={<><button className="secondary" onClick={() => setStartingOver(false)}>Keep everything</button><button className="danger" onClick={startOver}>Clear it all</button></>}>
          <p>This clears the restaurant's details, logo, positions, team, schedules, budget, sales and write-ups, then takes you back to the welcome screen.</p>
          <p className="note">You can undo it until you close or reload the app.</p>
        </Panel></div>
      )}
      {data.ready && stage === "team" && ui.draft && (
        <div className="over"><PersonForm draft={ui.draft} setDraft={(draft) => patch({ draft })} staff={staff} house={house} save={(p) => addPeople([p], `${p.name} added to the team`)} /></div>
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
    </div>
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
