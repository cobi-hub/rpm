import { useMemo, useState } from "react";
import { addDays, assign, dateOf, rankCandidates, weekdayOf, workedMinutes, type AssignedShift, type Candidate, type Daypart, type LocalDate, type ShiftPart } from "@rpm/core";
import { newId } from "./App.js";
import {
  DAY, PART_NAMES, PLAN_NAMES, clock, fixRoles, localToday, viewWeek, dayDate, hrs, partTimes, roleName, scheduleText, shiftTimes, shortDate, span, usd, watchText,
  type Fix, type PlanId, type Week, type WeekView,
} from "./model.js";
import { useAccess } from "./Access.js";
import { LEVELS, levelWords } from "./access.js";
import { useHouse } from "./HouseRules.js";
import { dueOut, pastLimits } from "./houserules.js";
import { HouseFilter } from "./HouseFilter.js";
import { SalesDay, SalesRows, useSalesStrip, type Strip } from "./SalesStrip.js";
import type { Sales } from "./sales.js";
import { EVERYONE, SIDES, SIDE_NAMES, changeable, focusName, focused, inFocus, rolesOn, sideOf, type Focus, type Side } from "./sides.js";
import { Icon, Panel, Segmented, useMedia } from "./ui.js";

export type Selection = { kind: "new"; daypartId: string; roleId: string } | { kind: "shift"; id: string } | { kind: "set" };

interface Props {
  view: WeekView;
  sales: Sales;
  /** There is a second budget to compare with. */
  twoPlans: boolean;
  openCard: (personId: string) => void;
  by: "position" | "person";
  setBy: (by: "position" | "person") => void;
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

interface Half { strip: Strip | null; /** What is on screen. */ shown: Focus; /** What this person may change. */ changes: readonly Side[] }
type Part = Props & Half;

export function Schedule(props: Props) {
  const { view, selection } = props;
  const { week, ctx } = view;
  const access = useAccess();
  const house = useHouse();
  const { sees, changes } = access;
  const strip = useSalesStrip(props.sales, ctx.weekStart);
  const [picked, setPicked] = useState<Focus>(EVERYONE);
  // A manager starts on their own side. Nobody lands on a side they can't see.
  const shown: Focus = sees.length < 2 ? { ...picked, side: sees[0]! } : picked;
  const blocked = (roleId: string) => !changes.includes(sideOf(roleId));
  const select = (s: Selection | null) => {
    const roleId = s?.kind === "new" ? s.roleId : s?.kind === "shift" ? week.shifts.find((x) => x.id === s.id)?.roleId : undefined;
    if (roleId && blocked(roleId)) return props.say(`You can look at ${SIDE_NAMES[sideOf(roleId)].toLowerCase()}, not change it`);
    props.select(s);
  };
  const p: Part = { ...props, select, shown, changes, strip: access.can("sales") ? strip : null };
  /** The money for part of the house. Saving always uses the whole week. */
  const only = (f: Focus) => (focused(f) ? viewWeek(ctx.location, ctx.weekStart, { ...week, shifts: week.shifts.filter((s) => inFocus(s.roleId, f)) }, { ...ctx.template, lines: ctx.template.lines.filter((l) => inFocus(l.roleId, f)) }, ctx.staff, ctx.nearby, house.restHours) : view);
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
            </div>
            <div className="hero-actions">
              <button className="ghost" onClick={copy} disabled={!named}><Icon name="copy" />Copy</button>
              {whole || week.status === "set" ? <button className="primary light" onClick={() => select({ kind: "set" })} disabled={!named || week.status === "set" || (!!week.asked && !access.can("overLimit"))}>
                {week.status === "set" ? "Schedule is set" : week.asked ? (access.can("overLimit") ? "Look and approve" : "Waiting for approval") : "Set schedule"}
              </button> : <button className="primary light" disabled={!named} onClick={() => p.sayReady(mine, !ready)}>{ready ? `${SIDE_NAMES[mine]} isn't ready` : `${SIDE_NAMES[mine]} is ready`}</button>}
            </div>
          </div>
          {(due || week.ready?.length) && <p className="due-line">{due && <span className={late ? "bad" : ""}>{late ? "Was due out" : "Goes out by"} {dayDate(due)}</span>}{week.ready?.map((s) => <span key={s}>{SIDE_NAMES[s]} is ready</span>)}</p>}
          <div className="figures">
            <div>
              <span>Budget</span>
              <b>{half.noBudget ? "Not set" : usd(half.budgetCents)}</b>
              <small>{half.noBudget ? <a className="link" href="#budget">Create a budget</a> : p.twoPlans ? PLAN_NAMES[week.planId] : "for the week"}</small>
            </div>
            <div>
              <span>Scheduled</span>
              <b>{usd(half.namedCents)}</b>
              <small>{half.open.length ? `${usd(half.projectedCents)} once every slot is filled` : "Every slot filled"}</small>
            </div>
            {!half.noBudget && <div className={gap < 0 ? "bad" : ""}>
              <span>{gap < 0 ? "Over budget" : "Room left"}</span>
              <b>{usd(Math.abs(gap))}</b>
              <small>{gap === 0 ? "Right on budget" : half.open.length ? "once every slot is filled" : "for the week"}</small>
            </div>}
            {!half.noBudget && <div className="fillbar">
              <span>Slots filled</span>
              <b>{named} <i>of {half.slots}</i></b>
              <div className="track" role="img" aria-label={`${pct}% filled`}><div style={{ width: `${pct}%` }} /></div>
            </div>}
          </div>
        </div>
      </section>

      <main className="wrap split">
        <div className="work">
          <HouseFilter value={shown} sees={sees} onChange={(f) => { props.select(null); setPicked(f); }} />
          {part && <p className="part-sum"><b>{focusName(shown)}</b>{part.noBudget ? `${usd(part.namedCents)} scheduled` : <>{usd(part.namedCents)} scheduled of {usd(part.budgetCents)}<span>{part.week.shifts.length} of {part.slots} slots filled</span></>}</p>}
          <div className="controls">
            <Segmented label="View" value={p.by} onChange={p.setBy} options={[{ id: "position", label: "By position" }, { id: "person", label: "By person" }]} />
            {p.twoPlans && <label className="plan">
              <span className="wide">Staff to</span>
              <select aria-label="Staff to this plan" value={week.planId} onChange={(e) => p.saveWeek(`Now on the ${PLAN_NAMES[e.target.value as PlanId].toLowerCase()}`, { planId: e.target.value as PlanId })}>
                {(Object.keys(PLAN_NAMES) as PlanId[]).map((id) => <option key={id} value={id}>{PLAN_NAMES[id]}</option>)}
              </select>
            </label>}
          </div>
          {!rolesOn(shown.side).length && !named ? <div className="card empty"><b>Nobody works {shown.side === "all" ? "here" : SIDE_NAMES[shown.side].toLowerCase()} yet.</b><p>Add {shown.side === "BOH" ? "a cook or a chef" : "someone"} on Team and their position shows up here.</p>{access.can("people") && <a className="secondary" href="#team">Go to Team</a>}</div> : p.by === "person" ? <ByPerson {...p} /> : phone ? <DayView {...p} /> : <Grid {...p} />}
        </div>
        <aside className="side">
          {selection?.kind === "set" ? <SetPanel {...p} /> : selection ? <Picker key={selection.kind === "shift" ? selection.id : `${selection.daypartId}${selection.roleId}`} {...p} selection={selection} /> : null}
          <Thinking {...p} noTeam={noTeam} hidden={!!selection} />
        </aside>
      </main>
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
  const dp = view.ctx.template.dayparts.find((d) => d.id === shift.daypartId);
  const usual = dp?.start && shift.start.endsWith(dp.start) && workedMinutes(shift) === dp.hours * 60;
  const notes = view.notes.get(shift.id) ?? [];
  const overtime = view.overtimeIds.has(shift.employeeId);
  const tone = !who?.active ? "bad" : overtime || notes.length ? "warn" : "";
  return (
    <button className={`chip ${tone}`} aria-pressed={selected} onClick={onClick}>
      {who?.name ?? "Unknown"}
      {(shift.part || !usual) && <small>{shift.part && <>{PART_NAMES[shift.part]}<br /></>}{span(shift)}</small>}
      {tone === "warn" && overtime && <small>Overtime</small>}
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

function Grid(p: Part) {
  const { view } = p;
  const cell = useCell(view);
  const dayCost = (d: number) => view.week.shifts.filter((s) => inFocus(s.roleId, p.shown) && weekdayOf(dateOf(s.start)) === d).length;
  return (
    <div className="card scroll">
      <table className="grid">
        <thead>
          <tr>
            <th scope="col">Position</th>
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
          {p.strip && <SalesRows strip={p.strip} />}
        </thead>
        <tbody>
          {rolesOn(p.shown.side).filter((r) => inFocus(r.id, p.shown)).map((r) => {
            const cells = DAY.map((_, d) => cell(r.id, d));
            const need = cells.reduce((n, c) => n + c.need, 0);
            const have = cells.reduce((n, c) => n + c.shifts.length, 0);
            return (
              <tr key={r.id}>
                <th scope="row">
                  {r.name}
                  <small className={have > need ? "warn" : have === need ? "ok" : ""}>{need || have ? `${have} of ${need}` : "None budgeted"}</small>
                </th>
                {DAY.map((_, d) => <td key={d}><Cell {...p} roleId={r.id} day={d} /></td>)}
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
            <button key={d} aria-pressed={i === day} onClick={() => setDay(i)} aria-label={`${dayDate(addDays(view.ctx.weekStart, i))}, ${open} open`}>
              <span>{d}</span>
              <b>{+addDays(view.ctx.weekStart, i).slice(8)}</b>
              <i className={open ? "dot open" : "dot"} />
            </button>
          );
        })}
      </div>
      {p.strip && <SalesDay strip={p.strip} day={day} />}
      <div className="card list">
        {rolesOn(p.shown.side).filter((r) => inFocus(r.id, p.shown)).map((r) => {
          const c = cell(r.id, day);
          const off = view.ctx.template.lines.some((l) => l.roleId === r.id && Object.values(l.headcount).some((n) => n > 0));
          if (off && !c.need && !c.shifts.length) return null;
          return (
            <section key={r.id}>
              <h3>{r.name}<small className={c.shifts.length > c.need ? "warn" : c.open.length ? "" : "ok"}>{c.shifts.length} of {c.need}</small></h3>
              <Cell {...p} roleId={r.id} />
            </section>
          );
        })}
      </div>
    </>
  );
}

function ByPerson({ view, selection, select, openCard, shown, strip }: Part) {
  const seePay = useAccess().can("seePay");
  const people = view.ctx.staff.filter((s) => (s.active || view.minutes.has(s.id)) && (s.roles.some((r) => inFocus(r.roleId, shown)) || view.week.shifts.some((x) => x.employeeId === s.id && inFocus(x.roleId, shown))));
  if (!people.length) return <div className="card empty">Nobody on the team yet.</div>;
  return (
    <div className="card scroll">
      <table className="people">
        <thead>
          <tr><th scope="col">Name</th>{DAY.map((d, i) => <th key={d} scope="col">{d} {+addDays(view.ctx.weekStart, i).slice(8)}</th>)}<th scope="col" className="num">Hours</th>{seePay && <th scope="col" className="num">Cost</th>}</tr>
          {strip && <SalesRows strip={strip} after={seePay ? 2 : 1} />}
        </thead>
        <tbody>
          {people.map((s) => {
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
                          {span(x)}{x.part && <small>{PART_NAMES[x.part]}</small>}{s.roles.length > 1 && <small>{roleName(x.roleId)}</small>}{view.notes.get(x.id)?.map((n) => <small key={n}>{n}</small>)}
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
        </tbody>
      </table>
    </div>
  );
}

const WHY: Record<Candidate["status"], string> = {
  ok: "Free",
  over_max: "Past the hours they asked for",
  second_shift: "Already works that day",
  short_rest: "Too little rest between shifts",
  long_run: "Seven or more days in a row",
  overtime: "Overtime",
  day_off: "Not available that day",
  booked: "Already on at that time",
};

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

function endOf(d: Daypart): string {
  const [h, m] = (d.start ?? "16:00").split(":").map(Number) as [number, number];
  const t = (h * 60 + m + Math.round(d.hours * 60)) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

function Picker({ view, selection, select, saveWeek, openCard }: Props & { selection: Exclude<Selection, { kind: "set" }> }) {
  const { week, ctx, open } = view;
  const [showAll, setShowAll] = useState(false);
  const shift = selection.kind === "shift" ? week.shifts.find((s) => s.id === selection.id) : undefined;
  const daypartId = selection.kind === "new" ? selection.daypartId : shift?.daypartId;
  const daypart = ctx.template.dayparts.find((d) => d.id === daypartId);
  const [times, setTimes] = useState(() => (shift ? { start: shift.start.slice(11), end: shift.end.slice(11) } : { start: daypart?.start ?? "16:00", end: daypart ? endOf(daypart) : "00:00" }));

  const [part, setPart] = useState<ShiftPart | undefined>(shift?.part);

  const roleId = selection.kind === "new" ? selection.roleId : shift?.roleId;
  const date = shift ? dateOf(shift.start) : daypart ? addDays(ctx.weekStart, daypart.day) : null;
  const slot = useMemo(
    () => (roleId && daypartId && date ? { id: shift?.id ?? "new", locationId: ctx.location.id, roleId, daypartId, ...(part ? { part } : {}), ...shiftTimes(date, times.start, times.end) } : null),
    [shift?.id, ctx.location.id, roleId, daypartId, date, times, part],
  );
  const ranked = useMemo(() => (slot ? rankCandidates(ctx, slot, week.shifts) : []), [ctx, slot, week.shifts]);
  if (!slot || !date || (selection.kind === "shift" && !shift)) return null;

  const left = open.filter((s) => s.daypartId === slot.daypartId && s.roleId === slot.roleId).length;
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
      if (left <= 1) select(null);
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
            {best ? "Best pick · " : c.status === "ok" ? "" : `${WHY[c.status]}${c.status === "overtime" && seePay ? ` adds ${usd(c.addedPremiumCents)}` : ""} · `}
            {hrs(c.minutesBefore)} hours so far
          </small>
        </span>
        {seePay && <span className="cost">+{usd(c.addedCents)}</span>}
      </button>
    </li>
  );

  return (
    <Panel
      title={shift ? current?.name ?? "Shift" : left ? `Pick a ${role.toLowerCase()}` : `Add a ${role.toLowerCase()}`}
      sub={`${shift ? `${role}, ` : ""}${dayDate(date)}${!shift && left > 1 ? ` · ${left} open` : !shift && !left ? " · past the budget" : ""}`}
      onClose={() => select(null)}
      foot={shift && (
        <button className="danger" onClick={() => { saveWeek(`${current?.name ?? "Shift"} off ${dayDate(date)}`, { shifts: week.shifts.filter((s) => s.id !== shift.id) }); select(null); }}>
          Take {current?.name ?? "them"} off this shift
        </button>
      )}
    >
      {current && <button className="link" onClick={() => { select(null); openCard(current.id); }}>About {current.name}</button>}
      <div className="part"><Segmented label="Shift" value={part ?? "usual"} onChange={(v) => choosePart(v === "usual" ? undefined : v)} options={[{ id: "open", label: "Opener" }, { id: "usual", label: "Usual" }, { id: "close", label: "Closer" }]} /></div>
      <div className="times">
        <label>In<select value={times.start} onChange={(e) => retime({ ...times, start: e.target.value })}>{TIMES.map((t) => <option key={t} value={t}>{clock(t)}</option>)}</select></label>
        <label>Out<select value={times.end} onChange={(e) => retime({ ...times, end: e.target.value })}>{TIMES.map((t) => <option key={t} value={t}>{clock(t)}</option>)}</select></label>
        <div><span>Hours</span><b>{hrs(workedMinutes(slot))}</b></div>
      </div>
      {shift && <h3>Give this shift to</h3>}
      {easy.length ? <ul className="picks">{easy.map((c, i) => row(c, i === 0))}</ul> : (
        <p className="note">{choices.length ? "Nobody trained for this is free without a problem. The people below can still take it." : `Nobody ${shift ? "else " : ""}on the team is trained as ${role.toLowerCase()}. Add the position to someone on the Team screen.`}</p>
      )}
      {rest.length > 0 && (showAll || !easy.length ? <ul className="picks">{rest.map((c) => row(c, false))}</ul> : (
        <button className="link more" onClick={() => setShowAll(true)}>Show {rest.length} more with a reason not to</button>
      ))}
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
    ...(watch.length ? watch.map((f) => ({ ok: false, text: watchText(f.who, f.watch, view.ctx.location).title.replace(/\.$/, "") })) : [{ ok: true, text: view.accepted ? `${view.accepted} ${view.accepted === 1 ? "warning" : "warnings"} marked as fine` : "Rest, days off, positions and agreed hours all look right" }]),
    ...(view.week.ready ?? []).map((s) => ({ ok: true, text: `${SIDE_NAMES[s]} is ready` })),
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

function Thinking({ view, previous, duplicate, saveWeek, fill, select, loadSample, noTeam, hidden, setBy, shown, changes }: Part & { noTeam: boolean; hidden: boolean }) {
  const seePay = useAccess().can("seePay");
  const { week, ctx } = view;
  // Only what is on screen and theirs to fix. Going over the whole budget always shows to whoever has both sides.
  const here = changeable(shown, changes);
  const all = !!here && !focused(here);
  const fixes = all ? view.fixes : view.fixes.flatMap((f): Fix[] => {
    if (here === null) return [];
    if (f.kind === "over") return changes.length > 1 ? [f] : [];
    if (!fixRoles(f, view).some((r) => inFocus(r, here))) return [];
    if (f.kind !== "open") return [f];
    const byRole = f.byRole.filter((r) => inFocus(r.roleId, here));
    return [{ ...f, byRole, count: byRole.reduce((n, r) => n + r.count, 0) }];
  });
  const shifts = week.shifts;
  const open = (id: string) => select({ kind: "shift", id });

  /** Changes no shift, so a set schedule stays set. */
  const okay = (okayed: string[], label: string) => saveWeek(label, { okayed, status: week.status, ...(week.budget ? { budget: week.budget } : {}) });

  const card = (f: Fix) => {
    switch (f.kind) {
      case "overlap":
        return <Card key={f.key} tone="bad" tag="Booked twice" title={`${f.who} has two shifts at once on ${dayDate(f.date)}.`} action="Fix it" onClick={() => open(f.shiftId)} />;
      case "left":
        return <Card key={f.key} tone="bad" tag="Left the team" title={`${f.who} is off the team and still has ${f.shiftIds.length} ${f.shiftIds.length === 1 ? "shift" : "shifts"}.`} action="Open them up" onClick={() => saveWeek(`${f.who}'s shifts opened up`, { shifts: shifts.filter((s) => !f.shiftIds.includes(s.id)) })} />;
      case "overtime":
        return (
          <Card key={f.key} tone="warn" tag="Overtime" title={`${f.who} has ${hrs(f.minutes)} hours of overtime${seePay ? `, ${usd(f.costCents)} extra` : ""}.`}
            body={f.move ? `${f.move.to} is free ${dayDate(f.move.date)} and stays under overtime.` : "Nobody trained is free to take a shift."}
            {...(f.move ? { action: seePay ? `Move it, save ${usd(f.move.savesCents)}` : "Move it", onClick: () => saveWeek(`${f.move!.to} takes ${f.who}'s ${dayDate(f.move!.date)} shift`, { shifts: shifts.map((s) => (s.id === f.move!.shiftId ? assign(s, f.move!.toId, s.id) : s)) }) } : { action: "See the hours", onClick: () => setBy("person") })}
          />
        );
      case "watch": {
        const t = watchText(f.who, f.watch, ctx.location);
        const m = f.move;
        return (
          <Card key={f.key} tone="warn" tag={t.tag} title={t.title} body={`${t.body} ${m ? `${m.to} is free ${dayDate(m.date)}.` : "Nobody else is free without a problem."}`.trim()}
            {...(m ? { action: `Give ${dayDate(m.date)} to ${m.to}`, onClick: () => saveWeek(`${m.to} takes ${f.who}'s ${dayDate(m.date)} shift`, { shifts: shifts.map((s) => (s.id === m.shiftId ? assign(s, m.toId, s.id) : s)) }) } : { action: "Change the shift", onClick: () => open(f.watch.shiftIds[0]!) })}
            extra={<div className="either">{m && <button className="link" onClick={() => open(f.watch.shiftIds[0]!)}>Change the shift</button>}<button className="link" aria-label={`It's fine: ${t.title}`} onClick={() => okay([...(week.okayed ?? []), f.key], `Kept as is: ${t.title}`)}>It's fine</button></div>}
          />
        );
      }
      case "split":
        return <Card key={f.key} tone="warn" tag="Split shift" title={`${f.who} is owed ${seePay ? `${usd(f.costCents)} ` : ""}extra for a split shift on ${dayDate(f.date)}.`} />;
      case "spread":
        return <Card key={f.key} tone="warn" tag="Long day" title={`${f.who}'s day on ${dayDate(f.date)} runs past 10 hours start to finish${seePay ? ` and adds ${usd(f.costCents)}` : ", which adds pay"}.`} />;
      case "extra":
        return <Card key={f.key} tone="warn" tag="Past the budget" title={`${dayDate(f.date)} has ${f.have} on ${roleName(f.roleId).toLowerCase()}. The budget calls for ${f.need}.`} action="Review" onClick={() => open(shifts.filter((s) => s.daypartId === f.daypartId && s.roleId === f.roleId).at(-1)!.id)} />;
      case "over":
        return <Card key={f.key} tone="warn" tag="Over budget" title={`The week lands ${usd(f.byCents)} over budget.`}
          {...(fixes.some((x) => x.kind === "overtime" || x.kind === "extra") ? {} : { body: "The people picked earn more, or work longer, than the budget assumes." })} />;
      case "open":
        return (
          <Card key={f.key} tone="info" tag="Open slots" title={`${f.count} ${f.count === 1 ? "slot needs" : "slots need"} a name.`}
            body={f.byRole.map((r) => `${r.count} ${roleName(r.roleId).toLowerCase()}`).join(", ") + (f.fillable ? "." : ". Nobody trained is free without overtime. Tap a slot to choose someone anyway.")}
            {...(f.fillable ? { action: "Fill with no overtime", onClick: () => fill(here ?? undefined) } : {})}
            extra={week.status === "draft" && (previous.shifts.length
              ? <button className="secondary" onClick={() => duplicate(here ?? undefined)}>Duplicate last week</button>
              : <><button className="secondary" disabled>Duplicate last week</button><small>Nobody was scheduled last week.</small></>)}
          />
        );
    }
  };

  return (
    <section className={`thinking ${hidden ? "tucked" : ""}`} aria-label="What to do next">
      <h2>What to do next</h2>
      {noTeam ? (
        <Card tone="info" tag="Start here" title="Add your team first." body="Then their names show up here to schedule." action="Go to Team" onClick={() => (location.hash = "#team")} extra={<button className="link" onClick={loadSample}>Try it with sample people</button>} />
      ) : here === null ? (
        <Card tone="info" tag="Only looking" title={`You can look at ${focusName(shown).toLowerCase()}, not change it.`} />
      ) : view.noBudget ? (
        <Card tone="info" tag="Next" title="Say how many people each day needs." body="Then the open shifts appear here, ready to fill." action="Create a budget" onClick={() => (location.hash = "#budget")} />
      ) : (
        <>
          {fixes.map(card)}
          {!fixes.length && <Card tone="good" tag="Ready" title={all ? "Every slot has a name, inside budget, with nothing to fix." : `Nothing to fix: ${focusName(here)}.`} {...(week.status === "draft" && all ? { action: "Set schedule", onClick: () => select({ kind: "set" }) } : {})} />}
          {view.accepted > 0 && <button className="link" onClick={() => okay([], "Warnings showing again")}>Show {view.accepted} {view.accepted === 1 ? "warning" : "warnings"} you said {view.accepted === 1 ? "is" : "are"} fine</button>}
        </>
      )}
    </section>
  );
}

function Card({ tone, tag, title, body, action, onClick, extra }: { tone: string; tag: string; title: string; body?: string; action?: string; onClick?: () => void; extra?: React.ReactNode }) {
  return (
    <div className={`fix ${tone}`}>
      <span className="tag">{tag}</span>
      <p><b>{title}</b>{body && <> {body}</>}</p>
      {action && <button className={tone === "info" || tone === "good" ? "primary" : "secondary"} onClick={onClick}>{action}</button>}
      {extra}
    </div>
  );
}
