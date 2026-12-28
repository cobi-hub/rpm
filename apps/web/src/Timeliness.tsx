import { isMadeUp } from "./madeup.js";
import { useState } from "react";
import type { LocalDate } from "@rpm/core";
import { HouseFilter } from "./HouseFilter.js";
import { roleName, shortDate } from "./model.js";
import { Avatar, type PersonFile } from "./Person.js";
import { EVERYONE, holdsIn, type Focus } from "./sides.js";
import { arrivals, GRACE, isLate, STANDINGS, timing, type Standing } from "./timeliness.js";
import { Segmented } from "./ui.js";

/** Who's on time, who's been tardy and who mostly is, with how many shifts in a row they've made. */
export function Timeliness({ staff, today, openCard }: { openCard: (id: string) => void; staff: readonly PersonFile[]; today: LocalDate }) {
  const [view, setView] = useState<Standing>("ontime");
  const [focus, setFocus] = useState<Focus>(EVERYONE);
  const people = staff.filter((p) => p.active && holdsIn(p, focus)).map((p) => ({ p, t: timing(arrivals(p, today), today) }));
  const known = people.flatMap(({ p, t }) => (t ? [{ p, t }] : []));
  const blank = people.length - known.length;
  const list = known.filter((x) => x.t.standing === view).sort((a, b) => (view === "ontime" ? b.t.streak - a.t.streak : b.t.late / b.t.shifts - a.t.late / a.t.shifts) || a.p.name.localeCompare(b.p.name));
  return (
    <section className="timeliness">
      <div className="section-head"><h1>Timeliness</h1>{staff.some((p) => p.active && isMadeUp(p)) && <span className="badge">Sample</span>}</div>
      <HouseFilter value={focus} onChange={setFocus} />
      <Segmented<Standing> label="Show" value={view} onChange={setView} options={STANDINGS.map((s) => ({ id: s.id, label: `${s.label} ${known.filter((x) => x.t.standing === s.id).length}` }))} />
      {list.length ? <ul className="streaks">{list.map(({ p, t }) => (
        <li key={p.id}><button onClick={() => openCard(p.id)}>
          <Avatar p={p} />
          <span><b>{p.name}</b><small>{p.roles.map((r) => roleName(r.roleId)).join(", ")}</small></span>
          <span className="shifts" role="img" aria-label={`Last ${t.last.length} shifts, ${t.last.filter(isLate).length} late`}>{t.last.map((a) => <i key={a.date} className={isLate(a) ? "late" : ""} title={`${shortDate(a.date)}: ${isLate(a) ? (a.late === null ? "late" : `${a.late} minutes late`) : "on time"}`} />)}</span>
          <span className="tally">{view === "ontime" ? <><b>{t.streak}</b><small>in a row</small></> : <><b>{t.late} of {t.shifts}</b><small>late</small></>}</span>
        </button></li>
      ))}</ul> : <p className="note">Nobody here.</p>}
      <p className="note">Last 30 days. Late means {GRACE} minutes or more. The marks are the last 10 shifts, orange squares for late.{blank > 0 && ` ${blank} ${blank === 1 ? "person has" : "people have"} no clock-ins yet.`}</p>
    </section>
  );
}
