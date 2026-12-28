import { useState, type ReactNode } from "react";
import { addDays, type LocalDate } from "@rpm/core";
import { canOpen } from "./access.js";
import { useAccess } from "./Access.js";
import { asEmail, dayFigures, NO_NOTES, openingDay, weatherOn, written, type ShiftNotes } from "./dailylog.js";
import { eventsIn, type Room } from "./events.js";
import { clock, dayDate, mondayOf, usd } from "./model.js";
import type { PersonFile } from "./Person.js";
import { holidaysIn, type Sales } from "./sales.js";
import type { Screen } from "./intents.js";
import { Icon } from "./ui.js";

const BACK = 56;

function Tile({ name, to, value, was, children }: { name: string; to?: Screen; value?: string; was: string; children?: ReactNode }) {
  const { rules, level } = useAccess();
  const inner = <><small>{name}</small>{value && <b>{value}</b>}{children}<small className="was">{was}</small></>;
  return to && canOpen(rules, level, to) ? <a className="tile" href={`#${to}`}>{inner}<Icon name="right" /></a> : <div className="tile">{inner}</div>;
}
const Bar = ({ name, value, share }: { name: string; value: string; share: number }) => <div className="meter"><span>{name}<b>{value}</b></span><i><i style={{ width: `${Math.min(100, share)}%` }} /></i></div>;

/** One night on one page: the numbers against the same day last week, what's coming up, and what the manager wrote down. */
export function DailyLog({ logs, sales, today, staff, rooms, save }: { logs: Readonly<Record<string, ShiftNotes>>; sales: Sales; today: LocalDate; staff: readonly PersonFile[]; rooms: readonly Room[]; save: (date: LocalDate, notes: ShiftNotes, label: string) => void }) {
  const access = useAccess();
  const [date, setDate] = useState(() => openingDay(today, new Date().getHours()));
  const lastWeek = addDays(date, -7);
  // Today isn't over, so it has no totals yet.
  const now = date < today ? dayFigures(date, sales) : null;
  const then = dayFigures(lastWeek, sales);
  const sky = weatherOn(date, today);
  const skyThen = weatherOn(lastWeek, today);
  const pct = (d: typeof now) => (d ? `${((d.labor / d.sales) * 100).toFixed(1)}%` : "–");
  const each = (d: typeof now) => (d ? `$${(d.sales / d.checks / 100).toFixed(2)}` : "–");
  const vs = (s: string) => `${s} last week`;
  const seeSales = access.can("sales");
  const seePay = access.can("seePay");
  const inWeek = (d: LocalDate) => d > date && d <= addDays(date, 7);
  const weeks = [mondayOf(date), mondayOf(addDays(date, 7))];
  const ahead = [
    ...weeks.flatMap((w) => eventsIn(w, rooms)).map((e) => ({ date: e.date, what: e.name, more: `${e.guests} guests, ${clock(e.start)}` })),
    ...weeks.flatMap((w) => holidaysIn(w)).map((h) => ({ date: h.date, what: h.name, more: "" })),
    ...staff.flatMap((p) => {
      if (!p.active || !p.started) return [];
      return [date, addDays(date, 7)].map((d) => d.slice(0, 4)).filter((y, i, a) => a.indexOf(y) === i).flatMap((y) => {
        const years = Number(y) - Number(p.started!.slice(0, 4));
        return years > 0 ? [{ date: `${y}${p.started!.slice(4)}`, what: p.name, more: `${years} ${years === 1 ? "year" : "years"} with you` }] : [];
      });
    }),
  ].filter((x) => inWeek(x.date)).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <section className="log">
      <div className="section-head"><h1>Daily log</h1><span className="badge">Sample numbers</span></div>
      <div className="day-pick">
        <button className="round" aria-label="Day before" disabled={date <= addDays(today, -BACK)} onClick={() => setDate(addDays(date, -1))}><Icon name="left" /></button>
        <b aria-live="polite">{date === today ? "Today" : date === addDays(today, -1) ? "Last night" : dayDate(date)}{date >= addDays(today, -1) && <small>{dayDate(date)}</small>}</b>
        <button className="round" aria-label="Day after" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}><Icon name="right" /></button>
        {date !== today && <button className="link" onClick={() => setDate(today)}>Today</button>}
      </div>
      <div className="log-tiles">
        {seeSales && <Tile name="Sales" to="budget" value={now ? usd(now.sales) : "–"} was={vs(then ? usd(then.sales) : "–")} />}
        {seePay && <Tile name="Labor" to="schedule" value={now ? usd(now.labor) : "–"} was={vs(then ? usd(then.labor) : "–")} />}
        {seeSales && seePay && <Tile name="Labor %" to="budget" value={pct(now)} was={vs(pct(then))} />}
        {seeSales && <Tile name="Transactions" value={now ? String(now.checks) : "–"} was={vs(then ? String(then.checks) : "–")} />}
        {seeSales && <Tile name="Average ticket" value={each(now)} was={vs(each(then))} />}
        <Tile name="Covers" value={now ? String(now.covers) : "–"} was={vs(then ? String(then.covers) : "–")} />
        <Tile name="Breaks" to="payday" was={vs(then ? `${then.missed} missed, ${then.short} short` : "–")}><div className="two"><span><b>{now ? now.missed : "–"}</b><small>Missed</small></span><span><b>{now ? now.short : "–"}</b><small>Short</small></span></div></Tile>
        <Tile name="Tasks" to="tonight" was={vs(then ? `${then.tasks}%` : "–")}><Bar name="Done" value={now ? `${now.tasks}%` : "–"} share={now?.tasks ?? 0} /></Tile>
        <Tile name="Hours" to="schedule" was={vs(then ? `${then.worked} worked` : "–")}><Bar name="Worked" value={now ? `${now.worked}` : "–"} share={now ? (now.worked / Math.max(now.worked, now.scheduled)) * 100 : 0} /><Bar name="Scheduled" value={now ? `${now.scheduled}` : "–"} share={now ? (now.scheduled / Math.max(now.worked, now.scheduled)) * 100 : 0} /></Tile>
      </div>
      <div className="log-sky"><Icon name={sky.sky === "Sun" ? "sun" : sky.sky === "Rain" ? "rain" : "cloud"} /><b>{sky.high}°</b><span>{sky.sky}. Low {sky.low}°</span><small>{vs(`${skyThen.high}°, ${skyThen.sky.toLowerCase()}`)}</small></div>
      <Notes key={date} saved={logs[date] ?? NO_NOTES} date={date} save={(n, label) => save(date, n, label)} />
      <h2>Coming up</h2>
      {ahead.length ? <ul className="soon">{ahead.map((x) => <li key={`${x.date}${x.what}`}><small>{dayDate(x.date)}</small><b>{x.what}</b><span>{x.more}</span></li>)}</ul> : <p className="note">Nothing in the next seven days.</p>}
    </section>
  );
}

function Notes({ saved, date, save }: { saved: ShiftNotes; date: LocalDate; save: (n: ShiftNotes, label: string) => void }) {
  const [n, setN] = useState(saved);
  const changed = (["recap", "broke", "other", "by"] as const).some((k) => n[k] !== saved[k]);
  const fixed = !!saved.fixed;
  const box = (k: "recap" | "broke" | "other", label: string, hint: string, rows: number) => <label className="field">{label}<textarea rows={rows} maxLength={4000} placeholder={hint} value={n[k]} onChange={(e) => setN({ ...n, [k]: e.target.value })} /></label>;
  return (
    <form className="shift-notes" onSubmit={(e) => {
      e.preventDefault();
      // A new problem starts out unfixed.
      save({ ...n, fixed: n.broke === saved.broke && fixed, at: new Date().toISOString() }, "Shift notes saved");
    }}>
      <h2>Shift notes</h2>
      {box("recap", "How was service?", "Pace, cuts, anything that slowed you down", 4)}
      {box("broke", "Did anything break?", "Leave empty if not", 2)}
      {saved.broke.trim() && !changed && <button type="button" className="link" onClick={() => save({ ...saved, fixed: !fixed }, fixed ? "Back on the list" : "Marked fixed")}>{fixed ? "Fixed. Put it back on the list" : "Mark it fixed"}</button>}
      {box("other", "Anything else to log?", "A guest complaint and what you did, a call-out, a delivery", 3)}
      <div className="notes-end">
        <label className="field">Written by<input autoComplete="name" maxLength={80} value={n.by} onChange={(e) => setN({ ...n, by: e.target.value })} /></label>
        <button className="primary" disabled={!changed}>Save</button>
      </div>
      {written(saved) && !changed && <p className="note">Saved{saved.at && ` ${new Date(saved.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`}. <a className="link" href={`mailto:?subject=${encodeURIComponent(`Shift notes, ${dayDate(date)}`)}&body=${encodeURIComponent(asEmail(saved))}`}>Email it</a></p>}
    </form>
  );
}
