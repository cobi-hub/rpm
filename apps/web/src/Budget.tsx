import { useEffect, useState } from "react";
import { templateCost, type Daypart, type LaborTemplate } from "@rpm/core";
import { DAY, PLAN_NAMES, WORKBOOK, clock, roleName, usd, type PlanId } from "./model.js";
import { Segmented } from "./ui.js";

/** Types freely, saves when you leave the box or press return. Anything that isn't a sensible number goes back. */
function NumberBox({ value, max, decimals = false, label, tone = "", onSave }: { value: number; max: number; decimals?: boolean; label: string; tone?: string; onSave: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const done = () => {
    const n = Number(text);
    const good = text.trim() !== "" && n >= 0 && n <= max && (decimals || Number.isInteger(n));
    if (good && n !== value) onSave(n);
    else setText(String(value));
  };
  return (
    <input className={`box ${tone}`} inputMode={decimals ? "decimal" : "numeric"} aria-label={label} value={text}
      onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} onBlur={done}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setText(String(value));
        if (!decimals && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
          e.preventDefault();
          setText((t) => String(Math.min(max, Math.max(0, (Number(t) || 0) + (e.key === "ArrowUp" ? 1 : -1)))));
        }
      }} />
  );
}

export function Budget({ planId, setPlanId, plan, save, reset }: {
  planId: PlanId; setPlanId: (id: PlanId) => void; plan: (id: PlanId) => LaborTemplate;
  save: (id: PlanId, t: LaborTemplate, label: string) => void; reset: (id: PlanId) => void;
}) {
  const t = plan(planId);
  const otherId: PlanId = planId === "current" ? "new" : "current";
  const other = plan(otherId);
  const cost = templateCost(t);
  const otherCost = templateCost(other);
  const diff = cost.hourlyCents - otherCost.hourlyCents;
  const changed = t !== WORKBOOK[planId];
  const label = (d: Daypart) => d.label;
  const otherName = PLAN_NAMES[otherId].toLowerCase();

  const heads = (roleId: string, dpId: string, n: number) =>
    save(planId, { ...t, lines: t.lines.map((l) => (l.roleId === roleId ? { ...l, headcount: { ...l.headcount, [dpId]: n } } : l)) }, `${roleName(roleId)}, ${t.dayparts.find((d) => d.id === dpId)!.label}: ${n}`);
  const hours = (dpId: string, n: number) =>
    save(planId, { ...t, dayparts: t.dayparts.map((d) => (d.id === dpId ? { ...d, hours: n } : d)) }, `${t.dayparts.find((d) => d.id === dpId)!.label}: ${n} hour shifts`);
  const pay = (roleId: string, dollars: number) =>
    save(planId, { ...t, lines: t.lines.map((l) => (l.roleId === roleId ? { ...l, rateCents: Math.round(dollars * 100) } : l)) }, `${roleName(roleId)} budgeted at $${dollars}`);

  return (
    <>
      <section className="hero slim">
        <div className="wrap hero-row">
          <div>
            <h1>Staffing budget</h1>
            <p>How many people each day should have. The schedule is built to these numbers.</p>
          </div>
          <Segmented label="Plan" value={planId} onChange={setPlanId} options={(Object.keys(PLAN_NAMES) as PlanId[]).map((id) => ({ id, label: PLAN_NAMES[id] }))} />
        </div>
      </section>
      <main className="wrap">
        <div className="totals">
          <div><span>Front of house, per week</span><b>{usd(cost.hourlyCents)}</b></div>
          <div><span>Against the {otherName}</span><b className={diff > 0 ? "warn" : diff < 0 ? "ok" : ""}>{diff === 0 ? "Same" : `${usd(Math.abs(diff))} ${diff > 0 ? "more" : "less"}`}</b></div>
          <div><span>Hours</span><b>{Object.values(cost.hoursByRole).reduce((a, b) => a + b, 0).toLocaleString("en-US")}</b></div>
          {changed && <button className="secondary" onClick={() => reset(planId)}>Back to the workbook numbers</button>}
        </div>
        <div className="card scroll">
          <table className="budget">
            <thead><tr><th scope="col">Position</th>{t.dayparts.map((d) => <th key={d.id} scope="col">{label(d)}</th>)}<th scope="col">Rate</th><th scope="col" className="num">Week</th></tr></thead>
            <tbody>
              <tr className="sub"><th scope="row">Hours per shift</th>{t.dayparts.map((d) => <td key={d.id}><NumberBox value={d.hours} max={16} decimals label={`Hours per shift, ${label(d)}`} onSave={(n) => hours(d.id, n)} /></td>)}<td /><td /></tr>
              {t.lines.map((l) => (
                <tr key={l.roleId}>
                  <th scope="row">{roleName(l.roleId)}</th>
                  {t.dayparts.map((d) => {
                    const n = l.headcount[d.id] ?? 0;
                    const o = other.lines.find((x) => x.roleId === l.roleId)?.headcount[d.id] ?? 0;
                    return <td key={d.id}><NumberBox value={n} max={40} tone={d.hours === 0 ? "faint" : n > o ? "up" : n < o ? "down" : ""} label={`${roleName(l.roleId)}, ${label(d)}`} onSave={(v) => heads(l.roleId, d.id, v)} /></td>;
                  })}
                  <td><span className="money">$<NumberBox value={l.rateCents / 100} max={200} decimals label={`${roleName(l.roleId)} rate`} onSave={(v) => pay(l.roleId, v)} /></span></td>
                  <td className="num"><b>{usd(cost.byRole[l.roleId] ?? 0)}</b></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><th scope="row">Cost</th>{t.dayparts.map((d) => <td key={d.id}>{usd(cost.byDaypart[d.id] ?? 0)}</td>)}<td /><td className="num"><b>{usd(cost.hourlyCents)}</b></td></tr></tfoot>
          </table>
        </div>
        <p className="note"><span className="key up">Green</span> is more people than the {otherName}, <span className="key down">orange</span> is fewer. Shifts start at {[...new Set(t.dayparts.filter((d) => d.hours > 0).map((d) => clock(d.start ?? "16:00")))].join(" or ")}. Starting numbers come from your ALBA LA 7 Day Schedule workbook. Shift leaders, {usd(cost.fixedCents)} a week, taxes and benefits sit outside this total.</p>
      </main>
    </>
  );
}
