import { ForecastPanel } from "./Forecast.js";
import { Fragment, useMemo, useState } from "react";
import { addDays, assign, dateOf, rankCandidates, templateCost, weekdayOf, workedMinutes, type AssignedShift, type Candidate, type LaborTemplate, type LocalDate, type ShiftPart, type StaffMember } from "@rpm/core";
import { newId } from "./App.js";
import {
  DAY, PART_NAMES, PLAN_NAMES, clock, endOf, fixRoles, localToday, viewWeek, dayDate, hrs, partTimes, roleName, scheduleText, shiftTimes, shortDate, span, shortSpan, usd, watchText,
  type Fix, type PlanId, type Week, type WeekView,
} from "./model.js";
import { useAccess } from "./Access.js";
import { LEVELS, levelWords } from "./access.js";
import { useHouse } from "./HouseRules.js";
import { couldMove, staffOn, staffTimes, type PrivateEvent } from "./events.js";
import { dueOut, pastLimits } from "./houserules.js";
import { HouseFilter } from "./HouseFilter.js";
import { advise, pace, targetOf, type Suggestion } from "./adjust.js";
import { byDay } from "./DayAhead.js";
import { SalesDay, SalesRows, salesStrip, type Strip } from "./SalesStrip.js";
import { project, type Sales } from "./sales.js";
import { EVERYONE, SIDES, SIDE_NAMES, changeable, focusName, focused, inFocus, rolesOn, sideOf, type Focus, type Side } from "./sides.js";
import { useTucked, type Part as Tuck, type Tucked } from "./tucked.js";
import { Alert, Icon, Panel, Segmented, useMedia } from "./ui.js";

export type Selection = { kind: "new"; daypartId: string; roleId: string; /** The private event they are for. */ event?: string } | { kind: "event"; id: string } | { kind: "shift"; id: string } | { kind: "set" };

interface Props {
  view: WeekView;
  sales: Sales;
  /** Past sales are made up. */
  sampleSales: boolean;
  /** Requests waiting on this person. */
  requests: number;
  /** The budget this week starts from, before its own changes. */
  usual: LaborTemplate;
  /** There is a second budget to compare with. */
  twoPlans: boolean;
  openCard: (personId: string) => void;
  by: ScheduleBy;
  setBy: (by: ScheduleBy) => void;
  day: number;
  setDay: (d: number) => void;
  goTo: (weekStart: LocalDate) => void;
  previous: Week;
  duplicate: (focus?: Focus) => void;
  selection: Selection | null;
  select: (s: Selection | null) => void;
  saveWeek: (label: string, next: Partial<Week>) => void;
  setWeek: () => void;
  fill: (focus?: Focus) => void;
  /** Asks whoever can go past the limits. */
  ask: (why: string, who: string) => void;
  sayReady: (side: Side, on: boolean) => void;
  loadSample: () => void;
  say: (text: string) => void;
}

/** Something that folds away inside the schedule, in the same way as a position. */
interface Extra { id: Tuck; name: string; open: boolean; /** What it says while folded. */ says: React.ReactNode; /** Shown across the whole width. Sales and events line up under the days instead. */ body?: React.ReactNode }
interface Half { tucked: Tucked; extras: Extra[]; /** This week's projected sales, for whoever may see them. */ coming: number; strip: Strip | null; /** What is on screen. */ shown: Focus; /** What this person may change. */ changes: readonly Side[] }
type Part = Props & Half;

/** Each position's shifts, or each person's week with people listed under their position or their side of the house. */
export type ScheduleBy = "shifts" | "position" | "side";
const VIEWS: { id: ScheduleBy; label: string }[] = [{ id: "shifts", label: "Shifts by position" }, { id: "position", label: "People by position" }, { id: "side", label: "People by house" }];

export function Schedule(props: Props) {
  const { view, selection } = props;
  const { week, ctx } = view;
  const access = useAccess();
  const house = useHouse();
  const { sees, changes } = access;
  const strip = salesStrip(props.sales, ctx.weekStart, () => setForecast(true));
  const tucked = useTucked();
  const [forecast, setForecast] = useState(false);
  const [picked, setPicked] = useState<Focus>(EVERYONE);
  // A manager starts on their own side. Nobody lands on a side they can't see.
  const shown: Focus = sees.length < 2 ? { ...picked, side: sees[0]! } : picked;
  const blocked = (roleId: string) => !changes.includes(sideOf(roleId));
  const select = (s: Selection | null) => {
    const roleId = s?.kind === "new" ? s.roleId : s?.kind === "shift" ? week.shifts.find((x) => x.id === s.id)?.roleId : undefined;
    if (roleId && blocked(roleId)) return props.say(`You can look at ${SIDE_NAMES[sideOf(roleId)].toLowerCase()}, not change it`);
    props.select(s);
  };
  const p: Part = { ...props, select, shown, changes, tucked, extras: [], strip: access.can("sales") && strip.lines.length ? strip : null, coming: access.can("sales") ? project(props.sales, ctx.weekStart)?.cents ?? 0 : 0 };
  /** The money for part of the house. Saving always uses the whole week. */
  const only = (f: Focus) => (focused(f) ? viewWeek(ctx.location, ctx.weekStart, { ...week, shifts: week.shifts.filter((s) => inFocus(s.roleId, f)) }, { ...ctx.template, lines: ctx.template.lines.filter((l) => inFocus(l.roleId, f)) }, ctx.staff, ctx.nearby, house.restHours, view.rooms) : view);
  /** The figures at the top always cover everything this person can see, so narrowing the list never hides that the week is over. */
  const base: Focus = { side: sees.length < 2 ? sees[0]! : "all", roles: [] };
  const half = useMemo(() => only(base), [view, base.side, house.restHours]);
  const narrow = shown.roles.length > 0 || shown.side !== base.side;
  const part = useMemo(() => (narrow ? only(shown) : null), [view, narrow, shown.side, shown.roles, house.restHours]);
  const due = week.status === "draft" && ctx.weekStart > localToday() ? dueOut(house, ctx.weekStart) : null;
  const late = !!due && due < localToday();
  // Someone who runs one side says it's ready. Whoever has both sets the week.
  const whole = changes.length > 1 || !SIDES.some((s) => !changes.includes(s) && (rolesOn(s).length > 0 || week.shifts.some((x) => sideOf(x.roleId) === s)));
  const mine = changes[0]!;
  const ready = !!week.ready?.includes(mine);
  const phone = useMedia("(max-width: 819px)");
  const start = ctx.weekStart;
  const gap = half.budgetCents - half.projectedCents;
  const named = half.week.shifts.length;
  const pct = half.slots ? Math.round((named / half.slots) * 100) : 0;
  const noTeam = !ctx.staff.some((s) => s.active);
  // Someone just starting out needs the first step in front of them. After that it stays as they left it.
  const todoOpen = tucked.open.todo ?? (noTeam || view.noBudget || !named);
  const every = fixesHere(p);
  const adjusts = !!adviceHere(p)?.list.length;
  const todos = noTeam || view.noBudget ? 1 : every.filter((f) => !isAway(p, f.key)).length + (adjusts && !isAway(p, "adjust") ? 1 : 0);
  const hidden = noTeam || view.noBudget ? 0 : every.length + (adjusts ? 1 : 0) - todos + view.accepted;
  const figures = (
    <div className="figures">
      <div>
        <span>Budget</span>
        <b>{half.noBudget ? "Not set" : usd(half.budgetCents)}</b>
        <small>{half.noBudget ? <a className="link" href="#budget">Create a budget</a> : p.twoPlans ? PLAN_NAMES[week.planId] : "Week"}</small>
      </div>
      <div>
        <span>Scheduled</span>
        <b>{usd(half.namedCents)}</b>
        <small>{half.open.length ? `${usd(half.projectedCents)} when full` : "Full"}{p.coming > 0 && base.side === "all" && !view.noBudget ? `, ${((view.projectedCents / p.coming) * 100).toFixed(1)}% of sales` : ""}</small>
      </div>
      {!half.noBudget && <div className={gap < 0 ? "bad" : ""}>
        <span>{gap < 0 ? "Over budget" : "Room left"}</span>
        <b>{usd(Math.abs(gap))}</b>
        <small>{half.open.length ? "When full" : "Week"}</small>
      </div>}
      {!half.noBudget && <div className="fillbar">
        <span>Filled</span>
        <b>{named} <i>of {half.slots}</i></b>
        <div className="track" role="img" aria-label={`${pct}% filled`}><div style={{ width: `${pct}%` }} /></div>
      </div>}
    </div>
  );
  p.extras = [
    { id: "todo", name: "To do", open: todoOpen, says: todos ? <Alert n={todos} /> : hidden ? `${hidden} hidden` : "Nothing to fix", body: <Thinking {...p} noTeam={noTeam} /> },
    { id: "money", name: "Budget", open: !!tucked.open.money, says: half.noBudget ? "Not set" : <span className={gap < 0 ? "bad" : ""}>{usd(Math.abs(gap))} {gap < 0 ? "over" : "left"}</span>, body: figures },
    ...(p.strip ? [{ id: "sales" as const, name: "Sales", open: !!tucked.open.sales, says: p.coming > 0 ? `${usd(p.coming)} projected` : "" }] : []),
    ...(view.events.length || view.rooms.length ? [{ id: "events" as const, name: "Events", open: !!tucked.open.events, says: view.events.length || "None" }] : []),
  ];

  const copy = () => {
    navigator.clipboard.writeText(scheduleText(view, house.untilCut, shown)).then(
      () => p.say("Copied. Paste it into a text or email"),
      () => p.say("This browser blocked copying"),
    );
  };

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div className="hero-row">
            <div className="weeknav">
              <button className="round" onClick={() => p.goTo(addDays(start, -7))} aria-label="Previous week"><Icon name="left" /></button>
              <h1>
                Week of {shortDate(start)}
                <span className={`pill ${week.status}`}>{week.status === "set" ? "Set" : "Draft"}</span>
              </h1>
              <button className="round" onClick={() => p.goTo(addDays(start, 7))} aria-label="Next week"><Icon name="right" /></button>
              {(due || week.ready?.length) && <p className="due-line">{due && <span className={late ? "bad" : ""}>{late ? "Late, due" : "Due"} {dayDate(due)}</span>}{week.ready?.map((s) => <span key={s}>{SIDE_NAMES[s]} ready</span>)}</p>}
            </div>
            <div className="hero-actions">
              <a className="ghost" href="#requests">Requests{p.requests > 0 && <Alert n={p.requests} />}</a>
              <button className="ghost" aria-label="Copy the schedule" onClick={copy} disabled={!named}><Icon name="copy" /><span className="wide">Copy</span></button>
              {whole || week.status === "set" ? <button className="primary light" onClick={() => select({ kind: "set" })} disabled={!named || week.status === "set" || (!!week.asked && !access.can("overLimit"))}>
                {week.status === "set" ? "Schedule is set" : week.asked ? (access.can("overLimit") ? "Look and approve" : "Waiting for approval") : "Set schedule"}
              </button> : <button className="primary light" disabled={!named} onClick={() => p.sayReady(mine, !ready)}>{ready ? `${SIDE_NAMES[mine]} isn't ready` : `${SIDE_NAMES[mine]} is ready`}</button>}
            </div>
          </div>
          <div className="one-line">
            <HouseFilter value={shown} sees={sees} onChange={(f) => { props.select(null); setPicked(f); }} />
            <select className="drop" aria-label="View" value={p.by} onChange={(e) => p.setBy(e.target.value as ScheduleBy)}>{VIEWS.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select>
            {p.twoPlans && <select className="drop" aria-label="Staff to this plan" value={week.planId} onChange={(e) => p.saveWeek(`Now on the ${PLAN_NAMES[e.target.value as PlanId].toLowerCase()}`, { planId: e.target.value as PlanId })}>
              {(Object.keys(PLAN_NAMES) as PlanId[]).map((id) => <option key={id} value={id}>{PLAN_NAMES[id]}</option>)}
            </select>}
          </div>
        </div>
      </section>

      <main className={`wrap work-top ${selection ? "split" : ""}`}>
        <div className="work">
          {part && <p className="part-sum"><b>{focusName(shown)}</b>{part.noBudget ? `${usd(part.namedCents)} scheduled` : <>{usd(part.namedCents)} of {usd(part.budgetCents)}<span>{part.week.shifts.length} of {part.slots} filled</span></>}</p>}
          {!rolesOn(shown.side).length && !named ? <><Extras {...p} /><div className="card empty"><b>Nobody works {shown.side === "all" ? "here" : SIDE_NAMES[shown.side].toLowerCase()} yet.</b><p>Add {shown.side === "BOH" ? "a cook or a chef" : "someone"} on Team and their position shows up here.</p>{access.can("people") && <a className="secondary" href="#team">Go to Team</a>}</div></> : p.by !== "shifts" ? <ByPerson {...p} phone={phone} /> : phone ? <DayView {...p} /> : <Grid {...p} />}
        </div>
        {selection && <aside className="side">
          {selection?.kind === "set" ? <SetPanel {...p} /> : selection?.kind === "event" ? <EventPanel key={selection.id} {...p} id={selection.id} /> : <Picker key={selection.kind === "shift" ? selection.id : `${selection.daypartId}${selection.roleId}${selection.event ?? ""}`} {...p} selection={selection} />}
        </aside>}
      </main>
      {forecast && <ForecastPanel sales={props.sales} week={ctx.weekStart} plan={ctx.template} sample={props.sampleSales} onClose={() => setForecast(false)} />}
    </>
  );
}

/** One role on one day: names, open slots, and how that compares with the budget. */
function useCell(view: WeekView) {
  const { template, weekStart, staff } = view.ctx;
  return (roleId: string, day: number) => {
    const date = addDays(weekStart, day);
    const dayparts = template.dayparts.filter((d) => d.day === day && d.hours > 0);
    const line = template.lines.find((l) => l.roleId === roleId);
    const need = dayparts.reduce((n, d) => n + (line?.headcount[d.id] ?? 0), 0);
    const shifts = view.week.shifts
      .filter((s) => s.roleId === roleId && dateOf(s.start) === date)
      .sort((a, b) => a.start.localeCompare(b.start) || (staff.find((x) => x.id === a.employeeId)?.name ?? "").localeCompare(staff.find((x) => x.id === b.employeeId)?.name ?? ""));
    const open = view.open.filter((s) => s.roleId === roleId && dateOf(s.start) === date);
    return { date, dayparts, need, shifts, open };
  };
}

function Name({ view, shift, selected, onClick }: { view: WeekView; shift: AssignedShift; selected: boolean; onClick: () => void }) {
  const who = view.ctx.staff.find((x) => x.id === shift.employeeId);
  const notes = view.notes.get(shift.id) ?? [];
  const overtime = view.overtimeIds.has(shift.employeeId);
  const tone = !who?.active ? "bad" : overtime || notes.length ? "warn" : "";
  return (
    <button className={`chip ${tone}`} aria-pressed={selected} onClick={onClick}>
      <span className="who-when">{who?.name ?? "Unknown"} <time>{shortSpan(shift)}</time></span>
      {shift.part && <small>{PART_NAMES[shift.part]}</small>}
      {tone === "warn" && overtime && <small>Overtime</small>}
      {shift.event && <small>{view.places.find((e) => e.id === shift.event)?.name ?? "Private event"}</small>}
      {notes.map((n) => <small key={n}>{n}</small>)}
      {tone === "bad" && <small>Left the team</small>}
    </button>
  );
}

function Cell({ view, roleId, day, selection, select, changes }: Part & { roleId: string }) {
  const c = useCell(view)(roleId, day);
  if (!c.dayparts.length) return <span className="closed">Closed</span>;
  const openByPart = c.dayparts.map((d) => ({ d, n: c.open.filter((s) => s.daypartId === d.id).length })).filter((x) => x.n);
  const main = c.dayparts.at(-1)!;
  return (
    <div className="cell">
      {c.shifts.map((s) => <Name key={s.id} view={view} shift={s} selected={selection?.kind === "shift" && selection.id === s.id} onClick={() => select({ kind: "shift", id: s.id })} />)}
      {openByPart.map(({ d, n }) => (
        <button key={d.id} className="chip open" aria-pressed={selection?.kind === "new" && selection.roleId === roleId && selection.daypartId === d.id} onClick={() => select({ kind: "new", daypartId: d.id, roleId })}>
          {n} open
          {c.dayparts.length > 1 && <small>{clock(d.start ?? "")}</small>}
        </button>
      ))}
      {!c.open.length && changes.includes(sideOf(roleId)) && (
        <button className="add" onClick={() => select({ kind: "new", daypartId: main.id, roleId })} aria-label={`Add a ${roleName(roleId)} on ${DAY[day]}, past the budget`}>
          <Icon name="plus" />
        </button>
      )}
    </div>
  );
}

/** A folded position: how many of how many. */
const Tally = ({ c }: { c: { need: number; shifts: AssignedShift[]; open: unknown[] } }) => <span className={`tally ${c.open.length ? "short" : ""}`}>{c.need || c.shifts.length ? `${c.shifts.length}${c.open.length ? ` of ${c.shifts.length + c.open.length}` : ""}` : "–"}</span>;

/** With events folded, a word under the day so nobody misses one. */
function EventMark({ view, select, day }: Pick<Part, "view" | "select" | "day">) {
  return <>{view.events.filter((e) => e.day === day).map((e) => {
    const bare = !staffOn(e, view.week.shifts).length;
    return <button key={e.id} type="button" className={`event-mark ${bare ? "bare" : ""}`} aria-label={`${e.name}, ${e.guests} guests${bare ? ", nobody yet" : ""}`} onClick={() => select({ kind: "event", id: e.id })}>Event</button>;
  })}</>;
}

const FoldExtra = ({ p, x }: { p: Part; x: Extra }) => <button type="button" className="fold" aria-expanded={x.open} onClick={() => p.tucked.show(x.id, !x.open)}><Icon name={x.open ? "down" : "right"} />{x.name}</button>;

/** To-dos, budget, sales and events as rows of the schedule, folded until someone opens one. */
function ExtraRows({ after = 0, only, ...p }: Part & { after?: number; only?: readonly Tuck[] }) {
  return <>{p.extras.filter((x) => !only || only.includes(x.id)).map((x) => (
    <Fragment key={x.id}>
      <tr className="extra">
        <th scope="row"><FoldExtra p={p} x={x} /></th>
        {x.id === "events" && !x.open && p.view.events.length ? <>{DAY.map((d, i) => <td key={d}><EventMark {...p} day={i} /></td>)}{after > 0 && <td colSpan={after} />}</> : <td colSpan={DAY.length + after}>{!x.open && x.says}</td>}
      </tr>
      {x.open && (x.id === "sales" ? p.strip && <SalesRows strip={p.strip} after={after} /> : x.id === "events" ? <EventRow {...p} after={after} /> : <tr className="extra-body"><td colSpan={DAY.length + 1 + after}>{x.body}</td></tr>)}
    </Fragment>
  ))}</>;
}

/** The same list where there is no table to sit in, such as on an iPhone. */
function Extras({ only, ...p }: Part & { only?: readonly Tuck[] }) {
  const { view, day } = p;
  return <div className="card list extras">{p.extras.filter((x) => !only || only.includes(x.id)).map((x) => (
    <section key={x.id}>
      <h3><FoldExtra p={p} x={x} />{!x.open && <small>{x.says}</small>}</h3>
      {x.open && (x.id === "sales" ? p.strip && <SalesDay strip={p.strip} day={day} /> : x.id === "events" ? <>
        {view.events.filter((e) => e.day === day).map((e) => <div className="event-day" key={e.id}><EventChip {...p} e={e} room /></div>)}
        {view.places.filter((e) => e.day === day && !e.guests).map((e) => <div className="room-day" key={e.id}><b>{e.name}</b><RoomDay {...p} e={e} /></div>)}
        {!view.places.some((e) => e.day === day) && <p className="note">Nothing on {DAY[day]}.</p>}
      </> : x.body)}
    </section>
  ))}</div>;
}

function Grid(p: Part) {
  const { view } = p;
  const cell = useCell(view);
  const dayCost = (d: number) => view.week.shifts.filter((s) => inFocus(s.roleId, p.shown) && weekdayOf(dateOf(s.start)) === d).length;
  const rows = rolesOn(p.shown.side).filter((r) => inFocus(r.id, p.shown));
  const folded = (id: string) => p.tucked.folded.includes(id);
  const allFolded = rows.every((r) => folded(r.id)) && !p.extras.some((x) => x.open);
  const fold = (id: string) => p.tucked.save({ folded: folded(id) ? p.tucked.folded.filter((x) => x !== id) : [...p.tucked.folded, id] });
  return (
    <div className="card scroll">
      <table className="grid">
        <thead>
          <tr>
            <th scope="col"><button type="button" className="fold" aria-expanded={!allFolded} onClick={() => p.tucked.save(allFolded ? { folded: [] } : { folded: rows.map((r) => r.id), open: { todo: false } })}><Icon name={allFolded ? "right" : "down"} />{allFolded ? "Open all" : "Fold all"}</button></th>
            {DAY.map((d, i) => {
              const open = view.open.filter((s) => inFocus(s.roleId, p.shown) && weekdayOf(dateOf(s.start)) === i).length;
              const have = dayCost(i);
              return (
                <th key={d} scope="col">
                  <span>{d}</span>
                  <b>{+addDays(view.ctx.weekStart, i).slice(8)}</b>
                  <small>{open + have === 0 ? "Closed" : open ? `${open} open` : "Full"}</small>
                </th>
              );
            })}
          </tr>
          <ExtraRows {...p} />
        </thead>
        <tbody>
          {rows.map((r) => {
            const cells = DAY.map((_, d) => cell(r.id, d));
            const need = cells.reduce((n, c) => n + c.need, 0);
            const have = cells.reduce((n, c) => n + c.shifts.filter((s) => !s.event).length, 0);
            return (
              <tr key={r.id} className={folded(r.id) ? "folded" : ""}>
                <th scope="row">
                  <button type="button" className="fold" aria-expanded={!folded(r.id)} onClick={() => fold(r.id)}><Icon name={folded(r.id) ? "right" : "down"} />{r.name}</button>
                  <small className={have > need ? "warn" : have === need ? "ok" : ""}>{need || have ? `${have} of ${need}` : "–"}</small>
                </th>
                {DAY.map((_, d) => <td key={d}>{folded(r.id) ? <Tally c={cells[d]!} /> : <Cell {...p} roleId={r.id} day={d} />}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** iPhone: one day at a time, big enough to tap. */
function DayView(p: Part) {
  const { view, day, setDay } = p;
  const cell = useCell(view);
  return (
    <>
      <div className="days" role="group" aria-label="Day">
        {DAY.map((d, i) => {
          const open = view.open.filter((s) => inFocus(s.roleId, p.shown) && weekdayOf(dateOf(s.start)) === i).length;
          return (
            <button key={d} aria-pressed={i === day} onClick={() => setDay(i)} aria-label={`${dayDate(addDays(view.ctx.weekStart, i))}, ${open} open${view.events.some((e) => e.day === i) ? ", private event" : ""}`}>
              <span>{d}</span>
              <b>{+addDays(view.ctx.weekStart, i).slice(8)}</b>
              <i className={open ? "dot open" : "dot"} />
              {view.events.some((e) => e.day === i) && <em>Event</em>}
            </button>
          );
        })}
      </div>
      <Extras {...p} />
      <div className="card list">
        {rolesOn(p.shown.side).filter((r) => inFocus(r.id, p.shown)).map((r) => {
          const c = cell(r.id, day);
          const off = view.ctx.template.lines.some((l) => l.roleId === r.id && Object.values(l.headcount).some((n) => n > 0));
          if (off && !c.need && !c.shifts.length) return null;
          const shut = p.tucked.folded.includes(r.id);
          return (
            <section key={r.id}>
              <h3><button type="button" className="fold" aria-expanded={!shut} onClick={() => p.tucked.save({ folded: shut ? p.tucked.folded.filter((x) => x !== r.id) : [...p.tucked.folded, r.id] })}><Icon name={shut ? "right" : "down"} />{r.name}</button><small className={c.shifts.length > c.need ? "warn" : c.open.length ? "" : "ok"}>{c.shifts.length} of {c.need}</small></h3>
              {!shut && <Cell {...p} roleId={r.id} />}
            </section>
          );
        })}
      </div>
    </>
  );
}

function ByPerson({ phone, ...p }: Part & { phone: boolean }) {
  const { view, selection, select, openCard, shown, by } = p;
  const seePay = useAccess().can("seePay");
  const people = view.ctx.staff.filter((s) => (s.active || view.minutes.has(s.id)) && (s.roles.some((r) => inFocus(r.roleId, shown)) || view.week.shifts.some((x) => x.employeeId === s.id && inFocus(x.roleId, shown))));
  if (!people.length) return <><Extras {...p} /><div className="card empty">Nobody on the team yet.</div></>;
  // Everyone is listed once, under the first of their positions that's on screen.
  const under = (s: StaffMember) => (s.roles.find((r) => inFocus(r.roleId, shown)) ?? s.roles[0])?.roleId ?? "";
  const order = rolesOn("all").map((r) => r.id);
  const sorted = [...people].sort((a, b) => order.indexOf(under(a)) - order.indexOf(under(b)));
  const key = (s: StaffMember) => (by === "side" ? SIDE_NAMES[sideOf(under(s))] : roleName(under(s)));
  const groups = [...new Set((by === "side" ? SIDES.map((x) => SIDE_NAMES[x]) : sorted.map(key)))].map((name) => ({ name, list: sorted.filter((s) => key(s) === name) })).filter((g) => g.list.length);
  const columns = DAY.length + (seePay ? 3 : 2);
  // On an iPhone the table scrolls sideways, so what isn't by day sits above it.
  return (
    <>{phone && <Extras {...p} only={["todo", "money"]} />}<div className="card scroll">
      <table className="people">
        <thead>
          <tr><th scope="col">Name</th>{DAY.map((d, i) => <th key={d} scope="col">{d} {+addDays(view.ctx.weekStart, i).slice(8)}</th>)}<th scope="col" className="num">Hours</th>{seePay && <th scope="col" className="num">Cost</th>}</tr>
          <ExtraRows {...p} after={seePay ? 2 : 1} {...(phone ? { only: ["sales", "events"] as const } : {})} />
        </thead>
        {groups.map((g) => <tbody key={g.name}>
          <tr className="group"><th scope="rowgroup" colSpan={columns}>{g.name} <small>{g.list.length}</small></th></tr>
          {g.list.map((s) => {
            const m = view.minutes.get(s.id);
            return (
              <tr key={s.id}>
                <th scope="row"><button className="name-link" onClick={() => openCard(s.id)}>{s.name}</button><small>{s.roles.map((r) => roleName(r.roleId)).join(", ")}</small></th>
                {DAY.map((_, d) => {
                  const date = addDays(view.ctx.weekStart, d);
                  const mine = view.week.shifts.filter((x) => x.employeeId === s.id && dateOf(x.start) === date);
                  return (
                    <td key={d}>
                      {mine.map((x) => (
                        <button key={x.id} className={`chip ${view.notes.has(x.id) ? "warn" : ""}`} aria-pressed={selection?.kind === "shift" && selection.id === x.id} onClick={() => select({ kind: "shift", id: x.id })}>
                          {shortSpan(x)}{x.part && <small>{PART_NAMES[x.part]}</small>}{x.event && <small>{view.places.find((e) => e.id === x.event)?.name ?? "Private event"}</small>}{s.roles.length > 1 && <small>{roleName(x.roleId)}</small>}{view.notes.get(x.id)?.map((n) => <small key={n}>{n}</small>)}
                        </button>
                      ))}
                      {!mine.length && <span className="off">{s.availableDays.includes(weekdayOf(date)) ? "–" : "Off"}</span>}
                    </td>
                  );
                })}
                <td className={`num ${m?.overtime || (m?.worked ?? 0) > s.maxWeeklyHours * 60 ? "warn" : ""}`}><b>{hrs(m?.worked ?? 0)}</b><small>of {s.maxWeeklyHours}</small></td>
                {seePay && <td className="num">{usd(m?.cents ?? 0)}</td>}
              </tr>
            );
          })}
        </tbody>)}
      </table>
    </div></>
  );
}

const WHY: Record<Candidate["status"], string> = {
  ok: "Free",
  over_max: "Past their hours",
  second_shift: "On that day",
  short_rest: "Short rest",
  long_run: "No day off",
  overtime: "Overtime",
  day_off: "Not available",
  booked: "Booked then",
};

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

function Picker({ view, selection, select, saveWeek, openCard }: Props & { selection: Exclude<Selection, { kind: "set" | "event" }> }) {
  const { week, ctx, open } = view;
  const [showAll, setShowAll] = useState(false);
  const shift = selection.kind === "shift" ? week.shifts.find((s) => s.id === selection.id) : undefined;
  const daypartId = selection.kind === "new" ? selection.daypartId : shift?.daypartId;
  const daypart = ctx.template.dayparts.find((d) => d.id === daypartId);
  const eventId = selection.kind === "new" ? selection.event : shift?.event;
  const event = view.places.find((e) => e.id === eventId);
  const [times, setTimes] = useState(() => (shift ? { start: shift.start.slice(11), end: shift.end.slice(11) } : event ? staffTimes(event) : { start: daypart?.start ?? "16:00", end: daypart ? endOf(daypart) : "00:00" }));

  const [part, setPart] = useState<ShiftPart | undefined>(shift?.part);

  const roleId = selection.kind === "new" ? selection.roleId : shift?.roleId;
  const date = shift ? dateOf(shift.start) : daypart ? addDays(ctx.weekStart, daypart.day) : null;
  const slot = useMemo(
    () => (roleId && daypartId && date ? { id: shift?.id ?? "new", locationId: ctx.location.id, roleId, daypartId, ...(part ? { part } : {}), ...(eventId ? { event: eventId } : {}), ...shiftTimes(date, times.start, times.end) } : null),
    [shift?.id, ctx.location.id, roleId, daypartId, date, times, part, eventId],
  );
  const ranked = useMemo(() => (slot ? rankCandidates(ctx, slot, week.shifts) : []), [ctx, slot, week.shifts]);
  if (!slot || !date || (selection.kind === "shift" && !shift)) return null;

  const left = eventId ? 1 : open.filter((s) => s.daypartId === slot.daypartId && s.roleId === slot.roleId).length;
  const current = shift && ctx.staff.find((p) => p.id === shift.employeeId);
  const choices = ranked.filter((c) => c.employeeId !== shift?.employeeId);
  const easy = choices.filter((c) => c.status === "ok");
  const seePay = useAccess().can("seePay");
  const rest = choices.filter((c) => c.status !== "ok");
  const name = (id: string) => ctx.staff.find((p) => p.id === id)?.name ?? "";
  const role = roleName(slot.roleId);

  const pick = (c: Candidate) => {
    if (shift) {
      saveWeek(`${name(c.employeeId)} takes ${current?.name ?? "the"} shift on ${dayDate(date)}`, { shifts: week.shifts.map((s) => (s.id === shift.id ? assign(slot, c.employeeId, s.id) : s)) });
      select(null);
    } else {
      saveWeek(`${name(c.employeeId)} added, ${role} on ${dayDate(date)}`, { shifts: [...week.shifts, assign(slot, c.employeeId, newId())] });
      if (event) select({ kind: "event", id: event.id });
      else if (left <= 1) select(null);
      else choosePart(undefined);
    }
  };
  const choosePart = (next: ShiftPart | undefined) => {
    const usual = { start: daypart?.start ?? "16:00", end: daypart ? endOf(daypart) : "00:00" };
    const t = partTimes(next, usual, (id) => ctx.template.dayparts.find((d) => d.id === id)?.start, week.shifts.filter((s) => s.id !== shift?.id));
    setPart(next);
    setTimes(t);
    if (!shift) return;
    const { part: _was, ...rest } = shift;
    saveWeek(`${current?.name ?? "Shift"}: ${next ? PART_NAMES[next].toLowerCase() : "usual shift"}, ${clock(t.start)}–${clock(t.end)}`, { shifts: week.shifts.map((s) => (s.id === shift.id ? { ...rest, ...(next ? { part: next } : {}), ...shiftTimes(date, t.start, t.end) } : s)) });
  };
  const retime = (t: typeof times) => {
    setTimes(t);
    if (shift) saveWeek(`${current?.name ?? "Shift"} now ${clock(t.start)}–${clock(t.end)}`, { shifts: week.shifts.map((s) => (s.id === shift.id ? { ...s, ...shiftTimes(date, t.start, t.end) } : s)) });
  };

  const row = (c: Candidate, best: boolean) => (
    <li key={c.employeeId}>
      <button className="pick" onClick={() => pick(c)} disabled={c.status === "booked"}>
        <span className="who">
          <b>{name(c.employeeId)}</b>
          <small className={c.status === "ok" ? "" : "warn"}>
            {best ? "Best · " : c.status === "ok" ? "" : `${WHY[c.status]}${c.status === "overtime" && seePay ? ` adds ${usd(c.addedPremiumCents)}` : ""} · `}
            {hrs(c.minutesBefore)} hours
          </small>
        </span>
        {seePay && <span className="cost">+{usd(c.addedCents)}</span>}
      </button>
    </li>
  );

  return (
    <Panel
      title={shift ? current?.name ?? "Shift" : left ? `Pick a ${role.toLowerCase()}` : `Add a ${role.toLowerCase()}`}
      sub={event ? `${event.guests ? `${event.name}, ` : ""}${event.room}, ${dayDate(date)}` : `${shift ? `${role}, ` : ""}${dayDate(date)}${!shift && left > 1 ? ` · ${left} open` : !shift && !left ? " · past the budget" : ""}`}
      onClose={() => select(null)}
      foot={shift && (
        <button className="danger" onClick={() => { saveWeek(`${current?.name ?? "Shift"} off ${dayDate(date)}`, { shifts: week.shifts.filter((s) => s.id !== shift.id) }); select(null); }}>
          Take {current?.name ?? "them"} off this shift
        </button>
      )}
    >
      {current && <button className="link" onClick={() => { select(null); openCard(current.id); }}>About {current.name}</button>}
      {!eventId && <div className="part"><Segmented label="Shift" value={part ?? "usual"} onChange={(v) => choosePart(v === "usual" ? undefined : v)} options={[{ id: "open", label: "Opener" }, { id: "usual", label: "Usual" }, { id: "close", label: "Closer" }]} /></div>}
      <div className="times">
        <label>In<select value={times.start} onChange={(e) => retime({ ...times, start: e.target.value })}>{TIMES.map((t) => <option key={t} value={t}>{clock(t)}</option>)}</select></label>
        <label>Out<select value={times.end} onChange={(e) => retime({ ...times, end: e.target.value })}>{TIMES.map((t) => <option key={t} value={t}>{clock(t)}</option>)}</select></label>
        <div><span>Hours</span><b>{hrs(workedMinutes(slot))}</b></div>
      </div>
      {shift && <h3>Give this shift to</h3>}
      {easy.length ? <ul className="picks">{easy.map((c, i) => row(c, i === 0))}</ul> : (
        <p className="note">{choices.length ? "Nobody is free without a problem. You can still pick someone." : `Nobody ${shift ? "else " : ""}on the team is trained as ${role.toLowerCase()}. Add the position to someone on the Team screen.`}</p>
      )}
      {rest.length > 0 && (showAll || !easy.length ? <ul className="picks">{rest.map((c) => row(c, false))}</ul> : (
        <button className="link more" onClick={() => setShowAll(true)}>Show {rest.length} more</button>
      ))}
    </Panel>
  );
}

/** An event on its day: when, where, how many, and who has it. */
function EventChip({ view, selection, select, e, room = false }: Pick<Part, "view" | "selection" | "select"> & { e: PrivateEvent; room?: boolean }) {
  const on = staffOn(e, view.week.shifts).map((s) => view.ctx.staff.find((p) => p.id === s.employeeId)?.name ?? "Unknown");
  return (
    <button className="event-chip" aria-pressed={selection?.kind === "event" && selection.id === e.id} onClick={() => select({ kind: "event", id: e.id })}>
      <b>{e.name}</b><span>{e.guests} guests, {clock(e.start)}</span>{room && <span>{e.room}</span>}
      <span className={on.length ? "" : "none"}>{on.length ? on.join(", ") : "Nobody yet"}</span>
    </button>
  );
}

/** A room with nothing booked: who is on it, or a way to add someone. */
function RoomDay({ view, select, changes, e }: Pick<Part, "view" | "select" | "changes"> & { e: PrivateEvent }) {
  const on = staffOn(e, view.week.shifts).map((s) => view.ctx.staff.find((p) => p.id === s.employeeId)?.name ?? "Unknown");
  const open = () => select({ kind: "event", id: e.id });
  if (on.length) return <button className="chip" onClick={open}>{on.join(", ")}</button>;
  return changes.includes("FOH") ? <button className="add" onClick={open} aria-label={`Put someone in ${e.name} on ${DAY[e.day]}`}><Icon name="plus" /></button> : null;
}

/** Each other dining room right under the days, with its events, so nobody has to check another calendar. */
function EventRow({ after = 0, ...p }: Pick<Part, "view" | "selection" | "select" | "changes"> & { after?: number }) {
  const { rooms, events, places } = p.view;
  const lines = rooms.length ? rooms.map((r) => r.name) : events.length ? [events[0]!.room] : [];
  return <>{lines.map((name) => <tr className="event-row" key={name}><th scope="row">{name}<small>{events.some((e) => e.room === name) ? "Sample events" : ""}</small></th>{DAY.map((d, i) => <td key={d}>{places.filter((e) => e.day === i && e.room === name).map((e) => (e.guests ? <EventChip key={e.id} {...p} e={e} /> : <RoomDay key={e.id} {...p} e={e} />))}</td>)}{after > 0 && <td colSpan={after} />}</tr>)}</>;
}

function EventPanel({ view, select, saveWeek, changes, id }: Part & { id: string }) {
  const e = view.places.find((x) => x.id === id);
  if (!e) return null;
  const { shifts } = view.week;
  const mayChange = (roleId: string) => changes.includes(sideOf(roleId));
  const name = (s: AssignedShift) => view.ctx.staff.find((p) => p.id === s.employeeId)?.name ?? "Unknown";
  const on = staffOn(e, shifts);
  const could = couldMove(e, shifts).filter((s) => sideOf(s.roleId) === "FOH" && mayChange(s.roleId));
  const roles = rolesOn("FOH").filter((r) => mayChange(r.id) && view.ctx.staff.some((p) => p.active && p.roles.some((x) => x.roleId === r.id)));
  const daypart = view.ctx.template.dayparts.filter((d) => d.day === e.day).at(-1)!;
  const row = (s: AssignedShift, does: string, onClick: () => void) => <li key={s.id}><button className="pick" disabled={!mayChange(s.roleId)} onClick={onClick}><span className="who"><b>{name(s)}</b><small>{roleName(s.roleId)}, {span(s)}</small></span><span className="cost">{does}</span></button></li>;
  return (
    <Panel title={e.name} sub={e.guests ? `${dayDate(e.date)}, ${clock(e.start)}–${clock(e.end)}` : dayDate(e.date)} onClose={() => select(null)}>
      {e.guests > 0 && <p><b>{e.guests} guests</b>, {e.room}</p>}
      {on.length > 0 ? <><h3>On it</h3><ul className="picks">{on.map((s) => row(s, "Change", () => select({ kind: "shift", id: s.id })))}</ul></> : <p className="note bad">Nobody yet.</p>}
      {roles.length > 0 && <><select className="drop add-to" aria-label="Add someone" value="" onChange={(x) => select({ kind: "new", daypartId: daypart.id, roleId: x.target.value, event: e.id })}><option value="" disabled>Add someone</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></>}
      {could.length > 0 && <><h3>Or move someone</h3><ul className="picks">{could.map((s) => row(s, "Move", () => saveWeek(`${name(s)} is on ${e.name}`, { shifts: shifts.map((x) => (x.id === s.id ? { ...x, event: e.id } : x)) })))}</ul><p className="note">Their usual spot opens up, so you can fill it.</p></>}
      {e.guests > 0 && <p className="note">Sample event.</p>}
    </Panel>
  );
}

function SetPanel({ view, select, setWeek, ask }: Part) {
  const house = useHouse();
  const access = useAccess();
  const ot = [...view.minutes.values()].reduce((n, m) => n + m.overtime, 0);
  const gap = view.budgetCents - view.projectedCents;
  const past = pastLimits(house, { overCents: view.noBudget ? 0 : -gap, overtimeMinutes: ot });
  const mustAsk = past.length > 0 && !access.can("overLimit");
  const who = LEVELS.filter((l) => access.levelCan(l, "overLimit")).map((l) => levelWords(access.rules, l)).join(" or ") || "someone who can approve it";
  const watch = view.fixes.flatMap((f) => (f.kind === "watch" ? [f] : []));
  const checks = [
    { ok: !view.open.length && !view.noBudget, text: view.noBudget ? "No budget to check against yet" : view.open.length ? `${view.open.length} slots still need a name` : "Every slot has a name" },
    ...(view.noBudget ? [] : [{ ok: gap >= 0, text: gap >= 0 ? `${usd(gap)} inside budget` : `${usd(-gap)} over budget` }]),
    { ok: !ot, text: ot ? `${hrs(ot)} hours of overtime` : "No overtime" },
    ...(watch.length ? watch.map((f) => ({ ok: false, text: watchText(f.who, f.watch, view.ctx.location).title.replace(/\.$/, "") })) : [{ ok: !view.accepted, text: view.accepted ? `${view.accepted} hidden ${view.accepted === 1 ? "warning" : "warnings"}` : "Rest, days off, positions and agreed hours all look right" }]),
    ...(view.week.ready ?? []).map((s) => ({ ok: true, text: `${SIDE_NAMES[s]} is ready` })),
    ...view.events.map((e) => { const n = staffOn(e, view.week.shifts).length; return { ok: n > 0, text: n ? `${e.name}: ${n} assigned` : `Nobody assigned to ${e.name}, ${dayDate(e.date)}` }; }),
    { ok: !view.blocked, text: view.blocked ? "Someone is booked twice at the same time" : "Nobody is booked twice" },
  ];
  return (
    <Panel title="Set this schedule?" sub={`Week of ${shortDate(view.ctx.weekStart)}`} onClose={() => select(null)} foot={mustAsk ? <button className="primary" onClick={() => ask(past.join(" and "), who)} disabled={view.blocked}>Ask {who} to approve</button> : <button className="primary" onClick={setWeek} disabled={view.blocked}>{view.week.asked ? "Approve and set" : "Set schedule"}</button>}>
      <ul className="checks">{checks.map((c) => <li key={c.text} className={c.ok ? "ok" : "warn"}><i aria-hidden="true">{c.ok ? <Icon name="check" /> : "!"}</i>{c.text}</li>)}</ul>
      <p className="note">{view.blocked ? "Fix the double booking first." : mustAsk ? `It goes past the house limits, so ${who} has to say yes. It lands in their inbox here. No message is sent.` : "Setting it locks in the budget it was built to. You can still make changes, which turns it back into a draft."}</p>
      <p className="note">Staff aren't told yet. Use Copy to send it until the employee app exists.{view.ctx.location.jurisdiction === "US-CA" && " California meal and rest breaks aren't checked yet either."}</p>
    </Panel>
  );
}

/** To-dos put away on this device, for this week only. */
const awayKey = (p: Pick<Part, "view">, key: string) => `${p.view.ctx.weekStart}|${key}`;
const isAway = (p: Pick<Part, "view" | "tucked">, key: string) => p.tucked.away.includes(awayKey(p, key));

/** Problems on screen that are this person's to fix. Going over the whole budget always shows to whoever has both sides. */
function fixesHere({ view, shown, changes }: Pick<Part, "view" | "shown" | "changes">): Fix[] {
  const here = changeable(shown, changes);
  if (!here) return [];
  if (!focused(here)) return view.fixes;
  return view.fixes.flatMap((f): Fix[] => {
    if (f.kind === "over") return changes.length > 1 ? [f] : [];
    if (!fixRoles(f, view).some((r) => inFocus(r, here))) return [];
    if (f.kind !== "open") return [f];
    const byRole = f.byRole.filter((r) => inFocus(r.roleId, here));
    return [{ ...f, byRole, count: byRole.reduce((n, r) => n + r.count, 0) }];
  });
}

function adviceHere({ view, sales, usual, coming, shown, changes }: Pick<Part, "view" | "sales" | "usual" | "coming" | "shown" | "changes">) {
  const { week, ctx } = view;
  const here = changeable(shown, changes);
  if (!here || week.status !== "draft") return null;
  const advice = advise({ template: ctx.template, usualCents: templateCost(usual).hourlyCents, costCents: view.projectedCents, sales: coming, byDay: byDay(coming), pace: pace(sales, ctx.weekStart, coming), target: targetOf(sales), ...(week.changes ? { made: week.changes } : {}), ...(week.okayed ? { skipped: week.okayed } : {}) });
  return advice && { ...advice, list: advice.list.filter((s) => inFocus(s.roleId, here)) };
}

/** The week's sales against its staff, as changes to take or leave one by one. */
function Adjust(p: Part & { hide: () => void }) {
  const { view, sales, coming, saveWeek, select } = p;
  const { week, ctx } = view;
  const [more, setMore] = useState(false);
  if (!changeable(p.shown, p.changes) || week.status !== "draft") return null;
  const target = targetOf(sales);
  const advice = adviceHere(p);
  const list = advice?.list ?? [];
  const made = Object.values(week.changes ?? {}).filter(Boolean).length;
  const back = made > 0 && <button className="link" onClick={() => saveWeek("Back to the usual budget", { changes: {} })}>Put {made} {made === 1 ? "change" : "changes"} back</button>;
  if (!advice || !list.length) return back ? <p className="put-back">{back}</p> : null;
  const over = view.projectedCents - (coming * target) / 100;
  const off = Math.round(Math.abs(advice.pace - 1) * 100);
  /** Who comes off when every spot is taken: whoever has the most hours. */
  const comesOff = (s: Suggestion) => {
    if (s.by > 0 || view.open.some((o) => o.daypartId === s.daypartId && o.roleId === s.roleId)) return undefined;
    return week.shifts.filter((x) => x.daypartId === s.daypartId && x.roleId === s.roleId && !x.event).sort((a, b) => (view.minutes.get(b.employeeId)?.worked ?? 0) - (view.minutes.get(a.employeeId)?.worked ?? 0))[0];
  };
  const words = (s: Suggestion) => `${s.by > 0 ? "1 more" : "1 fewer"} ${roleName(s.roleId).toLowerCase()}, ${DAY[s.day]}`;
  const take = (s: Suggestion) => {
    const gone = comesOff(s);
    const id = `${s.daypartId}|${s.roleId}`;
    saveWeek(words(s), { changes: { ...week.changes, [id]: (week.changes?.[id] ?? 0) + s.by }, ...(gone ? { shifts: week.shifts.filter((x) => x.id !== gone.id) } : {}) });
    if (s.by > 0) select({ kind: "new", daypartId: s.daypartId, roleId: s.roleId });
  };
  return (
    <div className="fix warn adjust">
      <Away what="these suggestions" onClick={p.hide} />
      <span className="tag">You might adjust</span>
      <p><b>{advice.why === "target" ? `${usd(over)} over your ${target}%` : `${off}% ${advice.why === "slow" ? "slower" : "busier"} than usual`}</b></p>
      <ul>{(more ? list : list.slice(0, 4)).map((s) => {
        const who = ctx.staff.find((x) => x.id === comesOff(s)?.employeeId)?.name;
        return <li key={s.key}><span><b>{words(s)}</b><small>{s.by > 0 ? "+" : "−"}{usd(s.cents)}{who ? `, ${who} off` : ""}</small></span><button className="secondary" aria-label={`Do it: ${words(s)}`} onClick={() => take(s)}>Do it</button><button className="link" aria-label={`Skip: ${words(s)}`} onClick={() => saveWeek(`Skipped: ${words(s)}`, { okayed: [...(week.okayed ?? []), s.key] })}>Skip</button></li>;
      })}</ul>
      {list.length > 4 && <button className="link" onClick={() => setMore(!more)}>{more ? "Show less" : `Show ${list.length - 4} more`}</button>}
      {back}
    </div>
  );
}

function Thinking({ view, previous, duplicate, saveWeek, fill, select, loadSample, noTeam, setBy, shown, changes, tucked, ...rest }: Part & { noTeam: boolean }) {
  const seePay = useAccess().can("seePay");
  const { week, ctx } = view;
  const here = changeable(shown, changes);
  const all = !!here && !focused(here);
  const every = fixesHere({ view, shown, changes });
  const fixes = every.filter((f) => !isAway({ view, tucked }, f.key));
  const adjustAway = isAway({ view, tucked }, "adjust");
  const away = every.length - fixes.length + (adjustAway ? 1 : 0) + view.accepted;
  const hide = (key: string) => tucked.save({ away: [...tucked.away, awayKey({ view }, key)] });
  const back = () => {
    tucked.save({ away: tucked.away.filter((k) => !k.startsWith(`${ctx.weekStart}|`)) });
    if (view.accepted) okay([], "Hidden to-dos are back");
  };
  const [more, setMore] = useState(false);
  const urgent = (f: Fix) => (f.kind === "overlap" || f.kind === "left" ? 0 : f.kind === "open" ? 1 : 2);
  const first = [...fixes].sort((a, b) => urgent(a) - urgent(b)).slice(0, 4);
  const shifts = week.shifts;
  const open = (id: string) => select({ kind: "shift", id });

  /** Changes no shift, so a set schedule stays set. */
  const okay = (okayed: string[], label: string) => saveWeek(label, { okayed, status: week.status, ...(week.budget ? { budget: week.budget } : {}) });

  const card = (f: Fix) => {
    switch (f.kind) {
      case "overlap":
        return <Card key={f.key} hide={() => hide(f.key)} tone="bad" tag="Booked twice" title={`${f.who}, ${dayDate(f.date)}`} action="Fix it" onClick={() => open(f.shiftId)} />;
      case "left":
        return <Card key={f.key} hide={() => hide(f.key)} tone="bad" tag="Left the team" title={`${f.who}: ${f.shiftIds.length} ${f.shiftIds.length === 1 ? "shift" : "shifts"}`} action="Open them up" onClick={() => saveWeek(`${f.who}'s shifts opened up`, { shifts: shifts.filter((s) => !f.shiftIds.includes(s.id)) })} />;
      case "overtime":
        return (
          <Card key={f.key} hide={() => hide(f.key)} tone="warn" tag="Overtime" title={`${f.who}: ${hrs(f.minutes)} hours${seePay ? `, ${usd(f.costCents)}` : ""}`}
            detail={f.move ? `${f.move.to} is free ${dayDate(f.move.date)} and stays under overtime.` : "Nobody trained is free to take a shift."}
            {...(f.move ? { action: `Give ${dayDate(f.move.date)} to ${f.move.to}`, onClick: () => saveWeek(`${f.move!.to} takes ${f.who}'s ${dayDate(f.move!.date)} shift`, { shifts: shifts.map((s) => (s.id === f.move!.shiftId ? assign(s, f.move!.toId, s.id) : s)) }) } : { action: "See the hours", onClick: () => setBy("position") })}
          />
        );
      case "watch": {
        const t = watchText(f.who, f.watch, ctx.location);
        const m = f.move;
        return (
          <Card key={f.key} tone="warn" tag={t.tag} title={t.short} detail={`${t.title} ${t.body} ${m ? `${m.to} is free ${dayDate(m.date)}.` : "Nobody else is free without a problem."}`.trim()}
            {...(m ? { action: `Give ${dayDate(m.date)} to ${m.to}`, onClick: () => saveWeek(`${m.to} takes ${f.who}'s ${dayDate(m.date)} shift`, { shifts: shifts.map((s) => (s.id === m.shiftId ? assign(s, m.toId, s.id) : s)) }) } : { action: "Change the shift", onClick: () => open(f.watch.shiftIds[0]!) })}
            extra={m && <button className="link" onClick={() => open(f.watch.shiftIds[0]!)}>Change the shift</button>}
            hide={() => okay([...(week.okayed ?? []), f.key], `Hidden: ${t.title}`)}
          />
        );
      }
      case "event":
        return <Card key={f.key} tone="warn" tag="Private event" title={`${f.event.name}, ${dayDate(f.event.date)}: nobody yet`} detail={`${f.event.guests} guests in ${f.event.room} at ${clock(f.event.start)}. A sample until your events system is connected.`}
          action="Assign someone" onClick={() => select({ kind: "event", id: f.event.id })}
          hide={() => okay([...(week.okayed ?? []), f.key], `Hidden: ${f.event.name}`)} />;
      case "split":
        return <Card key={f.key} hide={() => hide(f.key)} tone="warn" tag="Split shift" title={`${f.who}, ${dayDate(f.date)}${seePay ? `: ${usd(f.costCents)}` : ""}`} detail="Two shifts with a long gap between them add pay." />;
      case "spread":
        return <Card key={f.key} hide={() => hide(f.key)} tone="warn" tag="Spread of hours" title={`${f.who}, ${dayDate(f.date)}${seePay ? `: ${usd(f.costCents)}` : ""}`} detail="More than 10 hours from first start to last finish adds an hour at minimum wage." />;
      case "extra":
        return <Card key={f.key} hide={() => hide(f.key)} tone="warn" tag="Past the budget" title={`${roleName(f.roleId)}, ${dayDate(f.date)}: ${f.have} of ${f.need}`} action="Review" onClick={() => open(shifts.filter((s) => s.daypartId === f.daypartId && s.roleId === f.roleId).at(-1)!.id)} />;
      case "over":
        return <Card key={f.key} hide={() => hide(f.key)} tone="warn" tag="Over budget" title={usd(f.byCents)}
          {...(fixes.some((x) => x.kind === "overtime" || x.kind === "extra") ? {} : { detail: "The people picked earn more, or work longer, than the budget assumes." })} />;
      case "open":
        return (
          <Card key={f.key} hide={() => hide(f.key)} tone="info" tag="Open slots" title={`${f.count} open`}
            detail={f.byRole.map((r) => `${r.count} ${roleName(r.roleId).toLowerCase()}`).join(", ") + (f.fillable ? "." : ". Nobody trained is free without overtime. Tap a slot to choose someone anyway.")}
            {...(f.fillable ? { action: "Fill, no overtime", onClick: () => fill(here ?? undefined) } : {})}
            extra={week.status === "draft" && (previous.shifts.length
              ? <button className="secondary" onClick={() => duplicate(here ?? undefined)}>Duplicate last week</button>
              : null)}
          />
        );
    }
  };

  return (
    <section className="thinking" aria-label="What to do next">
      {noTeam ? (
        <Card tone="info" tag="Start here" title="Add your team" action="Go to Team" onClick={() => (location.hash = "#team")} extra={<button className="link" onClick={loadSample}>Try it with sample people</button>} />
      ) : here === null ? (
        <Card tone="info" tag="Only looking" title={focusName(shown)} />
      ) : view.noBudget ? (
        <Card tone="info" tag="Next" title="No budget yet" action="Create a budget" onClick={() => (location.hash = "#budget")} />
      ) : (
        <>
          {!adjustAway && <Adjust {...rest} {...{ view, previous, duplicate, saveWeek, fill, select, loadSample, setBy, shown, changes, tucked }} hide={() => hide("adjust")} />}
          {(more ? fixes : first).map(card)}
          {fixes.length > first.length && <button className="link" onClick={() => setMore(!more)}>{more ? "Show less" : `Show ${fixes.length - first.length} more`}</button>}
          {!fixes.length && !away && <Card tone="good" tag="Ready" title={all ? "Nothing to fix" : `Nothing to fix: ${focusName(here)}`} {...(week.status === "draft" && all ? { action: "Set schedule", onClick: () => select({ kind: "set" }) } : {})} />}
          {away > 0 && <button className="link" onClick={back}>Show {away} hidden</button>}
        </>
      )}
    </section>
  );
}

const Away = ({ what, onClick }: { what: string; onClick: () => void }) => <button type="button" className="away" aria-label={`Hide: ${what}`} title="Hide" onClick={onClick}><Icon name="close" /></button>;

function Card({ tone, tag, title, detail, action, onClick, extra, hide }: { tone: string; tag: string; title: string; /** Shown on a tap. */ detail?: string; action?: string; onClick?: () => void; extra?: React.ReactNode; /** Puts it away until someone brings it back. */ hide?: () => void }) {
  return (
    <div className={`fix ${tone}`}>
      {hide && <Away what={title} onClick={hide} />}
      <span className="tag">{tag}</span>
      <p><b>{title}</b></p>
      {detail && <details><summary>Details</summary>{detail}</details>}
      {action && <button className={tone === "info" || tone === "good" ? "primary" : "secondary"} onClick={onClick}>{action}</button>}
      {extra}
    </div>
  );
}
