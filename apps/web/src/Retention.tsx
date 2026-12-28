import { useMemo, useState } from "react";
import type { LocalDate } from "@rpm/core";
import { HouseFilter } from "./HouseFilter.js";
import type { PersonFile } from "./Person.js";
import { byQuarter, enough, MARKS, narrowed, ownStays, sampleStays, stayed, type Mark } from "./retention.js";
import { EVERYONE, focused, focusName, rolesOn, type Focus } from "./sides.js";

const pct = (n: number | null) => (n === null ? "–" : `${n}%`);

/** How many new hires are still here after 30 days, 90 days and a year. */
export function Retention({ staff, today }: { staff: readonly PersonFile[]; today: LocalDate }) {
  const [mark, setMark] = useState<Mark>(90);
  const [focus, setFocus] = useState<Focus>(EVERYONE);
  const own = ownStays(staff);
  const real = enough(own);
  const roles = rolesOn("all").map((r) => r.id).join();
  const sample = useMemo(() => sampleStays(roles.split(","), today), [roles, today]);
  const all = real ? own : sample;
  const shown = narrowed(all, focus);
  const quarters = byQuarter(shown, mark, today);
  const label = MARKS.find((m) => m.days === mark)!.label;
  const rows = rolesOn(focus.side).filter((r) => !focus.roles.length || focus.roles.includes(r.id)).map((r) => ({ ...r, stays: all.filter((s) => s.roleId === r.id) })).filter((r) => r.stays.length);
  return (
    <section className="retention">
      <div className="section-head"><h1>Retention</h1>{!real && <span className="badge">Sample</span>}</div>
      <HouseFilter value={focus} onChange={setFocus} />
      <div className="marks" role="group" aria-label="Still here after">
        {MARKS.map((m) => { const s = stayed(shown, m.days, today); return (
          <button key={m.days} aria-pressed={m.days === mark} onClick={() => setMark(m.days)}><small>{m.label}</small><b>{pct(s.percent)}</b><small>{s.counted ? `${s.stayed} of ${s.counted} stayed` : "Too soon"}</small></button>
        ); })}
      </div>
      <h2>Still here after {label}{focused(focus) && <small>{focusName(focus)}</small>}</h2>
      <ol className="columns" aria-label={`Share of new hires still here after ${label}, by when they were hired`}>
        {quarters.map((q) => (
          <li key={q.id} tabIndex={0}>
            <div className="plot"><b>{pct(q.percent)}</b><i style={{ height: `${(q.percent ?? 0) * 0.82}%` }} /></div>
            <span>{q.label}<small>{q.year}</small></span>
            <em role="tooltip">{q.percent === null ? (q.hired ? `${q.hired} hired, too soon to say` : "Nobody hired") : `${q.stayed} of ${q.counted} stayed`}</em>
          </li>
        ))}
      </ol>
      <p className="note">By when they were hired. Newer hires count once they reach {label}.</p>
      <h2>By position</h2>
      <div className="scroll"><table className="sheet">
        <thead><tr><th scope="col">Position</th><th scope="col" className="num">Hired</th>{MARKS.map((m) => <th scope="col" className="num" key={m.days}>{m.label}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><th scope="row">{r.name}</th><td className="num">{r.stays.length}</td>{MARKS.map((m) => <td className="num" key={m.days}>{pct(stayed(r.stays, m.days, today).percent)}</td>)}</tr>)}</tbody>
      </table></div>
      {!real && <p className="note">Made-up history. RPM now saves the day someone leaves, so your own numbers take over once start dates and last days are on file.</p>}
    </section>
  );
}
