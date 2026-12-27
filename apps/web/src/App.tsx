import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDays, autoFill, type LaborTemplate, type LocalDate, type StaffMember } from "@rpm/core";
import { Talk, useAssistant } from "./Assistant.js";
import { Budget } from "./Budget.js";
import { useClaude } from "./claude.js";
import { Home } from "./Home.js";
import { ImportTeam } from "./Import.js";
import { SCREENS, type Screen } from "./intents.js";
import {
  EMPTY_WEEK, HOUSE_ID, PLAN_NAMES, WORKBOOK, carryOver, dayDate, hrs, houseFor, localToday, nextMonday, planPath, roleName, usd, viewWeek, weekPath,
  type Company, type PlanId, type Setup, type Week,
} from "./model.js";
import { SAMPLE_TEAM } from "./sample.js";
import { Schedule, type Selection } from "./Schedule.js";
import { host, useData, type Doc } from "./store.js";
import { BLANK_PERSON, PersonForm, Team, type PersonDraft } from "./Team.js";
import { Icon, Panel } from "./ui.js";
import { BLANK_COMPANY, CompanyForm, type CompanyDraft } from "./Welcome.js";
import { Writeups, blankWriteup, type Writeup, type WriteupDraft } from "./Writeups.js";

const COLLECTIONS = ["setup", "company", "people", "plans", "weeks", "writeups"] as const;
const TABS = [
  { id: "home", label: "Home", icon: "home" },
  { id: "schedule", label: "Schedule", icon: "calendar" },
  { id: "team", label: "Team", icon: "people" },
  { id: "budget", label: "Budget", icon: "dollar" },
] as const;
/** Screens without a tab of their own light up the tab they belong to. */
const UNDER: Partial<Record<Screen, Screen>> = { writeups: "team", import: "team", company: "home" };
const screenFromHash = (): Screen => SCREENS.find((s) => `#${s}` === location.hash) ?? "home";
const DEFAULT_SETUP: Setup = { companyName: "", restaurant: "", place: "la", step: "team" };

export interface UiState {
  weekStart: LocalDate;
  by: "position" | "person";
  day: number;
  planId: PlanId;
  draft: PersonDraft | null;
  writeup: WriteupDraft | null;
  company: CompanyDraft | null;
}
export const newId = () => crypto.randomUUID().slice(0, 12);

interface Change {
  path: string;
  before: Doc | null;
}

export function App({ saved }: { saved: Partial<UiState> }) {
  const data = useData(COLLECTIONS);
  const claude = useClaude();
  const [tab, setTab] = useState<Screen>(screenFromHash);
  const [talking, setTalking] = useState(false);
  const [ui, setUi] = useState<UiState>({ weekStart: nextMonday(localToday()), by: "position", day: 0, planId: "current", draft: null, writeup: null, company: null, ...saved });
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
      setSelection(null);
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
  const plan = useCallback((id: PlanId): LaborTemplate => (data.docs["plans"]?.[`${HOUSE_ID}_${id}`] as unknown as LaborTemplate) ?? WORKBOOK[id], [data.docs]);
  const weekOf = useCallback((start: LocalDate): Week => (data.docs["weeks"]?.[`${HOUSE_ID}_${start}`] as unknown as Week) ?? EMPTY_WEEK, [data.docs]);
  const setup = data.docs["setup"]?.["main"] as unknown as Setup | undefined;
  const company = data.docs["company"]?.["main"] as unknown as Company | undefined;
  const house = useMemo(() => houseFor(setup ?? DEFAULT_SETUP), [setup]);
  const writeups = useMemo(() => (Object.values(data.docs["writeups"] ?? {}) as unknown as Writeup[]).sort((a, b) => b.date.localeCompare(a.date)), [data.docs]);
  const week = weekOf(ui.weekStart);
  const template = week.status === "set" && week.budget ? week.budget : plan(week.planId);
  const view = useMemo(() => viewWeek(house, ui.weekStart, week, template, staff), [house, ui.weekStart, week, template, staff]);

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
  const loadSample = () => commit("Sample team added", SAMPLE_TEAM.map((p) => ({ path: `people/${p.id}`, data: p })));


  const people = staff.filter((p) => p.active);
  const go = (s: Screen) => {
    if (s !== tab) location.hash = `#${s}`;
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
  const saveCompany = (s: Omit<Setup, "step">, c: Company) => {
    data.save("company/main", { ...c });
    data.save("setup/main", { ...s, step: setup?.step ?? "team" });
    patch({ company: null });
    scrollTo(0, 0);
  };
  const finishSetup = () => {
    if (setup) data.save("setup/main", { ...setup, step: "done" });
    location.hash = "#home";
  };
  const addPeople = (list: StaffMember[], label = `Added ${list.length} to your team`) => commit(label, list.map((p) => ({ path: `people/${p.id}`, data: p })));

  const facts = () => {
    if (!setup) return "The manager is on the welcome screen, entering company name, EIN, restaurant name, location, pay schedule and address. Next they build or import their team, then reach the home screen.";
    const lines = [
      `Restaurant: ${setup.restaurant}. Setup ${setup.step === "done" ? "finished" : "in progress: adding the team"}. Current screen: ${tab}.`,
      `Team (${people.length}): ${people.map((p) => `${p.name} (${p.roles.map((r) => roleName(r.roleId)).join(", ")}${view.minutes.has(p.id) ? `, ${hrs(view.minutes.get(p.id)!.worked)}h this week` : ""})`).join("; ") || "nobody yet"}`,
      `Week being viewed starts ${view.ctx.weekStart}, status ${week.status}, using the ${PLAN_NAMES[week.planId]}. ${week.shifts.length} of ${view.slots} shifts filled. Budget ${usd(view.budgetCents)}, projected ${usd(view.projectedCents)}.`,
      `Overtime: ${[...view.overtimeIds].map((id) => `${people.find((p) => p.id === id)?.name} ${hrs(view.minutes.get(id)!.overtime)}h`).join(", ") || "none"}.`,
      `Open shifts: ${Object.entries(view.open.reduce<Record<string, number>>((m, o) => { const k = `${roleName(o.roleId)} on ${dayDate(o.start.slice(0, 10) as LocalDate)}`; m[k] = (m[k] ?? 0) + 1; return m; }, {})).map(([k, n]) => `${n} ${k}`).join(", ") || "none"}.`,
      `Write-ups: ${writeups.slice(0, 20).map((w) => `${w.name} ${w.date} ${w.reason}`).join("; ") || "none"}.`,
    ];
    return lines.join("\n");
  };
  const it = useAssistant(claude, {
    staff,
    go,
    openWriteup,
    openPerson: (d) => {
      patch({ draft: { ...BLANK_PERSON, ...d } });
      if (setup?.step === "done") go("team");
    },
    fillWeek: setup ? () => { go("schedule"); return fill(); } : null,
    fillCompany: setup ? null : (d) => setUi((u) => ({ ...u, company: { ...(u.company ?? BLANK_COMPANY), ...d } })),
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
      <header className="top">
        <div className="wrap bar">
          <a className="brand" href="#home" aria-label="RPM, go to home">
            <span className="mark" aria-hidden="true">R</span>
            <span>
              <b>RPM</b>
              <small>{setup?.restaurant ?? "Restaurant people management"}</small>
            </span>
          </a>
          {setup?.step === "done" && <nav aria-label="Main">
            {TABS.map((t) => (
              <a key={t.id} href={`#${t.id}`} aria-current={(UNDER[tab] ?? tab) === t.id ? "page" : undefined}>
                <Icon name={t.icon} />
                {t.label}
              </a>
            ))}
          </nav>}
          <div className="tools">
            <span className="saved" aria-live="polite">{!data.ready ? "" : data.saveState === "saving" ? "Saving…" : data.kind === "browser" ? "Saved on this device" : "Saved"}</span>
            {data.ready && !(tab === "home" && setup?.step === "done") && (
              <button className="ghost" onClick={() => { setTalking(true); if (it.voice.canListen) it.voice.listen(); }} aria-label="Ask for what you need"><Icon name="mic" /><span className="wide">Ask</span></button>
            )}
            <button className="ghost" onClick={undoLast} disabled={!undo.length} aria-label="Undo last change">
              <Icon name="undo" />
              <span className="wide">Undo</span>
            </button>
          </div>
        </div>
      </header>

      {status && (
        <div className="alert" role="alert">
          {status}
          {data.saveState === "failed" && !data.lost && <button className="link" onClick={data.retry}>Try again</button>}
        </div>
      )}

      {!data.ready ? (
        <Loading />
      ) : !setup ? (
        <>
          <section className="hero slim"><div className="wrap narrow"><h1>Welcome. Let's set up your restaurant.</h1><p>One screen, once. Then we'll add your team.</p></div></section>
          <main className="wrap narrow"><CompanyForm draft={ui.company ?? BLANK_COMPANY} setDraft={(company) => patch({ company })} claude={claude} submitLabel="Continue" onSubmit={saveCompany} /></main>
        </>
      ) : setup.step === "team" ? (
        <TeamStep
          restaurant={setup.restaurant} staff={people} claude={claude} addPeople={addPeople}
          addOne={() => patch({ draft: BLANK_PERSON })} loadSample={loadSample} done={finishSetup} back={() => data.save("setup/main", null)}
        />
      ) : tab === "home" ? (
        <Home
          it={it} view={view} people={people.length} nextWeek={ui.weekStart}
          writeups={{ total: writeups.length, waiting: writeups.filter((w) => !w.given).length }}
          fillWeek={() => { go("schedule"); fill(); }}
          canCopy={week.status !== "set" && !week.shifts.length && weekOf(addDays(ui.weekStart, -7)).shifts.length > 0}
          copyWeek={() => { saveWeek("Last week copied", { shifts: carryOver(weekOf(addDays(ui.weekStart, -7)), staff, newId) }); go("schedule"); }}
          usePlan={() => { const planId = week.planId === "new" ? "current" : "new"; saveWeek(`Using the ${PLAN_NAMES[planId].toLowerCase()}`, { planId }); go("schedule"); }}
          newWriteup={() => openWriteup({})}
        />
      ) : tab === "writeups" ? (
        <Writeups
          staff={staff} all={writeups} draft={ui.writeup} setDraft={(writeup) => patch({ writeup })} claude={claude} restaurant={setup.restaurant}
          save={(w) => { commit(`Write-up for ${w.name} saved`, [{ path: `writeups/${w.id}`, data: w }]); patch({ writeup: null }); }}
          remove={(w) => { commit("Write-up deleted", [{ path: `writeups/${w.id}`, data: null }]); patch({ writeup: null }); }}
          say={(text) => setToast({ text, undoable: false })}
        />
      ) : tab === "import" ? (
        <>
          <section className="hero slim"><div className="wrap narrow"><h1>Import your team</h1><p>You'll check every name before it's added.</p></div></section>
          <main className="wrap narrow"><ImportTeam staff={staff} claude={claude} add={(list) => { addPeople(list); go("team"); }} /></main>
        </>
      ) : tab === "company" ? (
        <>
          <section className="hero slim"><div className="wrap narrow"><h1>Company details</h1></div></section>
          <main className="wrap narrow"><CompanyForm
            draft={ui.company ?? { ...BLANK_COMPANY, ...company, companyName: setup.companyName, restaurant: setup.restaurant, place: setup.place }}
            setDraft={(d) => patch({ company: d })} claude={claude} submitLabel="Save"
            onSubmit={(s, c) => { saveCompany(s, c); setToast({ text: "Company details saved", undoable: false }); go("home"); }}
          /></main>
        </>
      ) : tab === "team" ? (
        <Team
          staff={staff} view={view} draft={ui.draft} setDraft={(draft) => patch({ draft })} loadSample={loadSample}
          writeUp={(p) => { patch({ draft: null }); openWriteup({ name: p.name, personId: p.id }); }}
          save={(p, isNew) => commit(isNew ? `${p.name} added to the team` : `${p.name} updated`, [{ path: `people/${p.id}`, data: p }])}
        />
      ) : tab === "budget" ? (
        <Budget
          planId={ui.planId} setPlanId={(planId) => patch({ planId })} plan={plan}
          save={(id, t, label) => commit(label, [{ path: planPath(id), data: t }])}
          reset={(id) => commit("Back to the workbook numbers", [{ path: planPath(id), data: null }])}
        />
      ) : (
        <Schedule
          view={view} by={ui.by} setBy={(by) => patch({ by })} day={ui.day} setDay={(day) => patch({ day })}
          goTo={(weekStart) => { patch({ weekStart }); setSelection(null); }}
          previous={weekOf(addDays(ui.weekStart, -7))}
          selection={selection} select={setSelection}
          saveWeek={saveWeek}
          setWeek={() => { saveWeek("Schedule set", { status: "set", budget: template }); setSelection(null); }}
          fill={fill}
          loadSample={loadSample}
          say={(text) => setToast({ text, undoable: false })}
        />
      )}

      {data.ready && setup?.step === "team" && ui.draft && (
        <div className="over"><PersonForm draft={ui.draft} setDraft={(draft) => patch({ draft })} staff={staff} house={house} save={(p) => addPeople([p], `${p.name} added to the team`)} /></div>
      )}
      {talking && (
        <div className="over"><Panel title="What do you need?" onClose={() => { setTalking(false); it.voice.finish(); }}><Talk it={it} hint={setup ? "Tap and say it. “Write up Juan.” “Who's in overtime?”" : "Tap and ask, or tell me your company name."} /></Panel></div>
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
  return (
    <main className="wrap" aria-busy="true" aria-label="Loading">
      <div className="skeleton tall" />
      <div className="skeleton" />
      <div className="skeleton" />
    </main>
  );
}

/** Second and last step of setup: build the team by hand, import it, or both. */
function TeamStep({ restaurant, staff, claude, addPeople, addOne, loadSample, done, back }: {
  restaurant: string; staff: StaffMember[]; claude: ReturnType<typeof useClaude>; addPeople: (l: StaffMember[]) => void; addOne: () => void; loadSample: () => void; done: () => void; back: () => void;
}) {
  const [importing, setImporting] = useState(false);
  return (
    <>
      <section className="hero slim"><div className="wrap narrow"><h1>Now, who works at {restaurant}?</h1><p>Build your team one by one, or import it. You can do both.</p></div></section>
      <main className="wrap narrow">
        <div className="choices">
          <button className="card tile" onClick={addOne}><span className="avatar"><Icon name="plus" /></span><span><b>Build your team</b><small>Add people one at a time</small></span></button>
          <button className="card tile" aria-expanded={importing} onClick={() => setImporting(!importing)}><span className="avatar"><Icon name="file" /></span><span><b>Import your team</b><small>Spreadsheet, PDF{claude?.images ? ", photo" : ""} or pasted list</small></span></button>
        </div>
        {importing && <ImportTeam staff={staff} claude={claude} add={(l) => { addPeople(l); setImporting(false); }} />}
        {staff.length > 0 && <p className="card names"><b>{staff.length} on the team</b> {staff.slice(0, 12).map((p) => p.name).join(", ")}{staff.length > 12 && ` and ${staff.length - 12} more`}</p>}
        <div className="row">
          <button className="secondary" onClick={back}>Back</button>
          <button className={staff.length ? "primary" : "secondary"} onClick={done}>{staff.length ? "Finish" : "Skip for now"}</button>
        </div>
        {!staff.length && <button className="link" onClick={loadSample}>Try it with made-up people</button>}
      </main>
    </>
  );
}
