import { Fragment, useEffect, useState } from "react";
import { addDays, templateCost, type LaborTemplate, type LocalDate, type StaffMember } from "@rpm/core";
import { DAY, PLAN_NAMES, WORKBOOK, clock, dayDate, mondayOf, localToday, roleName, shortDate, usd, type PlanId } from "./model.js";
import { Avatar, type PersonFile } from "./Person.js";
import { BLANK_BUDGET, fitTemplate, hasLunch, isBlank, openShifts, withLunch, withoutLunch } from "./positions.js";
import { looksOff } from "./odd.js";
import { HISTORY, holidaysIn, project, timeOfYear, type HistoryId, type Sales } from "./sales.js";
import { money, rateOf } from "./Team.js";
import { Icon, Panel, Segmented } from "./ui.js";

/** Types freely, saves when you leave the box or press return. Anything that isn't a sensible number goes back. */
function NumberBox({ value, max, decimals = false, hint, label, tone = "", asking, onSave }: { value: number | null; max: number; decimals?: boolean; hint?: string; label: string; tone?: string; /** A number typed here that is waiting for a yes. */ asking?: number | undefined; onSave: (n: number) => void }) {
  const shown = asking ?? value;
  const show = shown === null ? "" : max > 9999 ? shown.toLocaleString("en-US") : String(shown);
  const [text, setText] = useState(show);
  useEffect(() => setText(show), [show]);
  const done = () => {
    const n = Number(text.replace(/[$,\s]/g, ""));
    const good = text.trim() !== "" && n >= 0 && n <= max && (decimals || Number.isInteger(n));
    if (good && n !== shown) onSave(n);
    else setText(show);
  };
  return (
    <input className={`box ${asking === undefined ? tone : "ask"}`} aria-invalid={asking !== undefined} inputMode={decimals ? "decimal" : "numeric"} aria-label={label} placeholder={hint} value={text}
      onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} onBlur={done}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setText(show);
        if (!decimals && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
          e.preventDefault();
          setText((t) => String(Math.min(max, Math.max(0, (Number(t) || 0) + (e.key === "ArrowUp" ? 1 : -1)))));
        }
      }} />
  );
}

const TIMES = Array.from({ length: 36 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`).filter((t) => t < "24");

export function Budget({ planId, setPlanId, plan, hasSecond, weekStart, staff, openCard, sales, saveSales, save, remove }: {
  planId: PlanId; setPlanId: (id: PlanId) => void; plan: (id: PlanId) => LaborTemplate; hasSecond: boolean; weekStart: LocalDate;
  staff: StaffMember[]; openCard: (id: string) => void; sales: Sales; saveSales: (s: Sales, label: string) => void;
  save: (id: PlanId, t: LaborTemplate, label: string) => void; remove: (id: PlanId) => void;
}) {
  const [who, setWho] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ row: string; cell: string; n: number; save: () => void } | null>(null);
  const id: PlanId = hasSecond ? planId : "current";
  const t = plan(id);
  const other = hasSecond ? plan(id === "current" ? "new" : "current") : null;
  const otherName = PLAN_NAMES[id === "current" ? "new" : "current"].toLowerCase();
  const cost = templateCost(t);
  const diff = other ? cost.hourlyCents - templateCost(other).hourlyCents : 0;
  const blank = isBlank(t);
  const lunch = hasLunch(t);
  const dinner = t.dayparts.filter((d) => !d.id.endsWith("_LUNCH"));
  const startOf = (list: typeof dinner) => list[0]?.start ?? "16:00";
  const holds = (roleId: string) => staff.filter((p) => p.active && p.roles.some((r) => r.roleId === roleId));

  /** Saves, unless the number is far from the rest of its row. Then it asks first. */
  const entered = (row: string, cell: string, n: number, was: number | null, others: number[], lone: number, store: () => void) => {
    if (looksOff(n, others, lone)) return setAsk({ row, cell, n, save: store });
    if (ask?.row === row && ask.cell === cell) setAsk(null);
    if (n !== was) store();
  };
  const asking = (row: string, cell: string) => (ask?.row === row && ask.cell === cell ? ask.n : undefined);
  const askRow = (row: string) => ask?.row === row && (
    <tr className="ask-row"><td colSpan={t.dayparts.length + 3}><div role="alert">
      <b>Did you mean this to be {ask.n}?</b>
      <button className="primary" onClick={() => { ask.save(); setAsk(null); }}>Yes, {ask.n}</button>
      <button className="secondary" onClick={() => setAsk(null)}>No, put it back</button>
    </div></td></tr>
  );

  const heads = (roleId: string, ids: string[], n: number, label: string) =>
    save(id, { ...t, lines: t.lines.map((l) => (l.roleId === roleId ? { ...l, headcount: { ...l.headcount, ...Object.fromEntries(ids.map((x) => [x, n])) } } : l)) }, `${roleName(roleId)}, ${label}: ${n}`);
  const hours = (ids: string[], n: number, label: string) => save(id, { ...t, dayparts: t.dayparts.map((d) => (ids.includes(d.id) ? { ...d, hours: n } : d)) }, `${label}: ${n} hour shifts`);
  const start = (isLunch: boolean, time: string) => save(id, { ...t, dayparts: t.dayparts.map((d) => (d.id.endsWith("_LUNCH") === isLunch ? { ...d, start: time } : d)) }, `${isLunch ? "Lunch" : "Dinner"} starts at ${clock(time)}`);
  /** The number every day shares, or null when they differ. */
  const shared = (ns: number[]) => (ns.length && ns.every((n) => n === ns[0]) ? ns[0]! : null);
  const all = t.dayparts.map((d) => d.id);

  return (
    <>
      <section className="hero slim">
        <div className="wrap hero-row">
          <div>
            <h1>{blank ? "Create a budget" : "Your budget"}</h1>
            <p>Say how many people each day needs. The schedule is built to these numbers.</p>
          </div>
          {hasSecond && <Segmented label="Plan" value={id} onChange={setPlanId} options={(Object.keys(PLAN_NAMES) as PlanId[]).map((x) => ({ id: x, label: PLAN_NAMES[x] }))} />}
        </div>
      </section>
      <main className="wrap">
        <SalesPanel sales={sales} save={saveSales} weekStart={weekStart} budgetCents={cost.hourlyCents} />
        <div className="section-head"><h2>People each day</h2><b className="sum">{usd(cost.hourlyCents)}<small> a week{other ? diff === 0 ? `, same as the ${otherName}` : `, ${usd(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than the ${otherName}` : ""}</small></b></div>
        <div className="card scroll">
          <table className="budget">
            <thead><tr><th scope="col">Position</th><th scope="col">Every day</th>{t.dayparts.map((d) => <th key={d.id} scope="col">{d.label}</th>)}<th scope="col" className="num">Week</th></tr></thead>
            <tbody>
              {t.lines.map((l) => {
                const open = t.dayparts.filter((d) => d.hours > 0);
                const inRow = (skip?: string) => open.filter((d) => d.id !== skip).map((d) => l.headcount[d.id] ?? 0);
                const everyDay = shared(inRow());
                return (
                <Fragment key={l.roleId}><tr>
                  <th scope="row">{roleName(l.roleId)}<button className="who-link" onClick={() => setWho(l.roleId)}>{holds(l.roleId).length ? `${holds(l.roleId).length} on the team` : "Nobody yet"}</button></th>
                  <td className="every"><NumberBox value={everyDay} max={40} hint="–" label={`${roleName(l.roleId)}, every day`} asking={asking(l.roleId, "every")} onSave={(v) => entered(l.roleId, "every", v, everyDay, inRow(), 15, () => heads(l.roleId, all, v, "every day"))} /></td>
                  {t.dayparts.map((d) => {
                    const n = l.headcount[d.id] ?? 0;
                    const o = other ? other.lines.find((x) => x.roleId === l.roleId)?.headcount[d.id] ?? 0 : n;
                    return <td key={d.id}><NumberBox value={n} max={40} tone={d.hours === 0 || (!n && !o) ? "faint" : n > o ? "up" : n < o ? "down" : ""} label={`${roleName(l.roleId)}, ${d.label}`} asking={asking(l.roleId, d.id)} onSave={(v) => entered(l.roleId, d.id, v, n, inRow(d.id), 15, () => heads(l.roleId, [d.id], v, d.label))} /></td>;
                  })}
                  <td className="num"><b>{usd(cost.byRole[l.roleId] ?? 0)}</b><small>{holds(l.roleId).length ? "avg. " : ""}${money(l.rateCents)} an hour</small></td>
                </tr>{askRow(l.roleId)}</Fragment>
                );
              })}
              <tr className="sub"><th scope="row">Hours per shift</th><td className="every"><NumberBox value={shared(t.dayparts.map((d) => d.hours))} max={16} decimals hint="–" label="Hours per shift, every day" onSave={(n) => hours(all, n, "Every day")} /></td>{t.dayparts.map((d) => <td key={d.id}><NumberBox value={d.hours} max={16} decimals label={`Hours per shift, ${d.label}`} onSave={(n) => hours([d.id], n, d.label)} /></td>)}<td /></tr>
            </tbody>
            <tfoot><tr><th scope="row">Cost</th><td className="every" />{t.dayparts.map((d) => <td key={d.id}>{usd(cost.byDaypart[d.id] ?? 0)}</td>)}<td className="num"><b>{usd(cost.hourlyCents)}</b></td></tr></tfoot>
          </table>
        </div>
        <div className="budget-tools">
          <label className="plan">{lunch ? "Dinner starts" : "Shifts start"}<select value={startOf(dinner)} onChange={(e) => start(false, e.target.value)}>{TIMES.map((x) => <option key={x} value={x}>{clock(x)}</option>)}</select></label>
          {lunch && <label className="plan">Lunch starts<select value={startOf(t.dayparts.filter((d) => d.id.endsWith("_LUNCH")))} onChange={(e) => start(true, e.target.value)}>{TIMES.map((x) => <option key={x} value={x}>{clock(x)}</option>)}</select></label>}
          <button className="link" onClick={() => save(id, lunch ? withoutLunch(t) : withLunch(t), lunch ? "Lunch removed" : "Lunch added")}>{lunch ? "Remove lunch" : "Add lunch"}</button>
          <a className="link" href="#positions">Change positions and pay</a>
          {blank && !hasSecond && <button className="link" onClick={() => save(id, openShifts(fitTemplate(WORKBOOK.current)), "Started from the ALBA LA numbers")}>Start from the ALBA LA numbers</button>}
          {!blank && !hasSecond && <button className="link" onClick={() => { save("new", { ...t }, "Second plan added"); setPlanId("new"); }}>Compare with a second plan</button>}
          {hasSecond && <button className="link" onClick={() => { remove("new"); setPlanId("current"); }}>Remove the new plan</button>}
          {!blank && <button className="link" onClick={() => save(id, fitTemplate(BLANK_BUDGET), "Budget cleared")}>Clear and start again</button>}
        </div>
        <p className="note">Each position uses the average pay of the people who hold it. Hourly wages only. Salaries, taxes and benefits sit outside this total.</p>
      </main>
      {who && (
        <div className="over"><Panel title={roleName(who)} sub={`${holds(who).length} on the team`} onClose={() => setWho(null)}>
          {holds(who).length ? <ul className="picks">{holds(who).map((p) => (
            <li key={p.id}><button className="pick" onClick={() => { setWho(null); openCard(p.id); }}><Avatar p={p as PersonFile} /><span className="who"><b>{p.name}</b><small>${money(rateOf(p.roles.find((r) => r.roleId === who)!))} an hour, {p.availableDays.length === 7 ? "every day" : p.availableDays.map((d) => DAY[d]).join(", ")}</small></span><Icon name="right" /></button></li>
          ))}</ul> : <p className="note">Nobody has this position yet. <a href="#team">Add someone on Team</a>.</p>}
        </Panel></div>
      )}
    </>
  );
}

const AHEAD = 6;

/** What came in, what's likely next, and what this budget would be as a share of it. */
function SalesPanel({ sales, save, weekStart, budgetCents }: { sales: Sales; save: (s: Sales, label: string) => void; weekStart: LocalDate; budgetCents: number }) {
  const [more, setMore] = useState(false);
  const today = localToday();
  // On Sunday the week is all but done. Any other day, the last full week is the one before.
  const done = today === addDays(mondayOf(today), 6) ? mondayOf(today) : addDays(mondayOf(today), -7);
  const next = project(sales, weekStart);
  const share = (cents: number) => (budgetCents && cents ? `${((budgetCents / cents) * 100).toFixed(1)}%` : "–");
  const enter = (week: LocalDate, dollars: number) => {
    const { [week]: _old, ...rest } = sales.weeks;
    save({ ...sales, weeks: dollars ? { ...rest, [week]: Math.round(dollars * 100) } : rest }, `Sales for the week of ${shortDate(week)} saved`);
  };
  const expect = (week: LocalDate, pct: number) => {
    const { [week]: _old, ...rest } = sales.adjust ?? {};
    save({ ...sales, adjust: pct ? { ...rest, [week]: pct } : rest }, `Week of ${shortDate(week)}: ${pct ? `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%` : "no adjustment"}`);
  };
  const before = timeOfYear(sales, done);
  const actual = sales.weeks[done];
  const versus = actual && before ? Math.round((actual / before.cents - 1) * 100) : null;
  const pct = next && Math.round((next.trend - 1) * 100);
  return (
    <section className="sales">
      <div className="figures">
        <div><span>Sales, week of {shortDate(done)}</span><label className="dollars">$<NumberBox value={actual ? Math.round(actual / 100) : null} max={5_000_000} hint="Enter" label={`Sales for the week of ${shortDate(done)}`} onSave={(n) => enter(done, n)} /></label><small>{versus !== null && before ? `${versus === 0 ? "Even" : `${Math.abs(versus)}% ${versus > 0 ? "up" : "down"}`} on ${before.from}` : before ? `${usd(before.cents)} was ${before.from}` : "What you took in"}</small></div>
        <div><span>Projected, week of {shortDate(weekStart)}</span><b>{next ? usd(next.cents) : "–"}</b><small>{next ? `From ${next.base.from}${next.trendWeeks && pct ? `, running ${Math.abs(pct)}% ${pct > 0 ? "ahead" : "behind"}` : ""}` : "Enter last week's sales to see this"}</small></div>
        <div><span>Hourly staff cost</span><b>{next ? share(next.cents) : "–"}</b><small>of projected sales</small></div>
      </div>
      {!sales.history && (
        <div className="quick start"><span>Use past sales from</span>{(Object.keys(HISTORY) as HistoryId[]).map((h) => <button key={h} onClick={() => save({ ...sales, history: h }, `Using ${HISTORY[h].name} past sales`)}>{HISTORY[h].name}</button>)}</div>
      )}
      {next && (
        <>
          <h2>Look ahead</h2>
          <div className="scroll"><table className="ahead">
            <thead><tr><th scope="col">Week of</th><th scope="col">Time of year</th><th scope="col">You expect</th><th scope="col" className="num">Projected</th><th scope="col" className="num">Staff cost</th></tr></thead>
            <tbody>{Array.from({ length: AHEAD }, (_, i) => addDays(weekStart, i * 7)).map((w) => {
              const p = project(sales, w);
              const days = holidaysIn(w);
              const adj = sales.adjust?.[w] ?? 0;
              return (
                <tr key={w}>
                  <th scope="row">{shortDate(w)}{days.map((h) => <small className="holiday" key={h.date}>{h.name}, {dayDate(h.date).slice(0, 3)}</small>)}</th>
                  <td>{p ? usd(p.base.cents) : "–"}</td>
                  <td><select aria-label={`What you expect for the week of ${shortDate(w)}`} value={adj} onChange={(e) => expect(w, Number(e.target.value))}>{[30, 20, 15, 10, 5, 0, -5, -10, -15, -20, -30, -50].map((n) => <option key={n} value={n}>{n ? `${n > 0 ? "+" : "−"}${Math.abs(n)}%` : "As usual"}</option>)}</select></td>
                  <td className="num"><b>{p ? usd(p.cents) : "–"}</b></td>
                  <td className="num">{p ? share(p.cents) : "–"}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        </>
      )}
      <button className="link" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Hide past weeks" : "Enter past weeks"}</button>
      {more && (
        <div className="past">{Array.from({ length: 8 }, (_, i) => addDays(done, -7 * i)).map((w) => (
          <label key={w}>{shortDate(w)}<span className="dollars">$<NumberBox value={sales.weeks[w] ? Math.round(sales.weeks[w]! / 100) : null} max={5_000_000} hint="–" label={`Sales for the week of ${shortDate(w)}, past weeks`} onSave={(n) => enter(w, n)} /></span></label>
        ))}</div>
      )}
      {sales.history && <p className="note">Past sales: {HISTORY[sales.history].name}, from your 2026 Projected workbook. <button className="link" onClick={() => { const { history: _h, ...rest } = sales; save(rest, "Past sales removed"); }}>Change</button></p>}
    </section>
  );
}
