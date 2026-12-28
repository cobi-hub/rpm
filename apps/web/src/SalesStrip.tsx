import { useState } from "react";
import type { LocalDate } from "@rpm/core";
import { BOOKED, EVENTS, byDay, coversByDay } from "./DayAhead.js";
import { DAY, usd } from "./model.js";
import { lastYear, project, type Sales } from "./sales.js";

const HIDDEN = "rpm-sales-hidden";
const wasHidden = () => { try { return localStorage.getItem(HIDDEN) === "1"; } catch { return false; } };

interface Line { name: string; cents: number[]; covers: number[] }
const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
const count = (n: number) => `${n.toLocaleString("en-US")} covers`;

/** SAMPLE by day: until a register is connected, each day takes its usual part of the week, and covers are made up. */
export function salesLines(sales: Sales, week: LocalDate): Line[] {
  const next = project(sales, week);
  if (!next) return [];
  const before = lastYear(sales, week) ?? Math.round((next.cents * 0.95) / 10_000) * 10_000;
  return [
    { name: "Same week last year", cents: byDay(before), covers: coversByDay(before / next.cents) },
    { name: "Projected this year", cents: byDay(next.cents), covers: coversByDay(1) },
  ];
}

export function useSalesStrip(sales: Sales, week: LocalDate) {
  const [hidden, setHidden] = useState(wasHidden);
  const lines = salesLines(sales, week);
  const toggle = () => {
    try { localStorage.setItem(HIDDEN, hidden ? "0" : "1"); } catch { /* only a preference */ }
    setHidden(!hidden);
  };
  return { hidden, toggle, lines, pos: sales.pos ?? "Toast" };
}
export type Strip = ReturnType<typeof useSalesStrip>;

const booked = (day: number) => {
  const e = EVENTS[day];
  return <><b>{count(BOOKED[day]!)}</b>{e && <small className="event">{e.name}, {e.guests} guests, {e.time}</small>}</>;
};
const guests = sum(Object.values(EVENTS).map((e) => e!.guests));

const Toggle = ({ strip }: { strip: Strip }) => <><button type="button" className="link" aria-expanded={!strip.hidden} onClick={strip.toggle}>{strip.hidden ? "Show sales and events" : "Hide sales and events"}</button>{!strip.hidden && <span className="badge">Sample until {strip.pos}, reservations and events are connected</span>}</>;

/** Rows that sit under the days of a week table. */
export function SalesRows({ strip, after = 0 }: { strip: Strip; /** Columns to the right of the days. */ after?: number }) {
  if (!strip.lines.length) return null;
  return (
    <>
      <tr className="sales-row strip-top"><td colSpan={8 + after}><div><Toggle strip={strip} /></div></td></tr>
      {!strip.hidden && strip.lines.map((l) => (
        <tr key={l.name} className="sales-row">
          <th scope="row">{l.name}<small>{usd(sum(l.cents))}<br />{count(sum(l.covers))}</small></th>
          {DAY.map((d, i) => <td key={d}><b>{usd(l.cents[i]!)}</b><small>{count(l.covers[i]!)}</small></td>)}
          {after > 0 && <td colSpan={after} />}
        </tr>
      ))}
      {!strip.hidden && <tr className="sales-row"><th scope="row">Booked so far<small>{count(sum(BOOKED))}<br />{guests} at events</small></th>{DAY.map((d, i) => <td key={d}>{booked(i)}</td>)}{after > 0 && <td colSpan={after} />}</tr>}
    </>
  );
}

/** iPhone: the chosen day, with the week beside it. */
export function SalesDay({ strip, day }: { strip: Strip; day: number }) {
  if (!strip.lines.length) return null;
  return (
    <section className="sales-day" aria-label="Sales">
      <div className="strip-top"><Toggle strip={strip} /></div>
      {!strip.hidden && <table><thead><tr><th /><th scope="col">{DAY[day]}</th><th scope="col">Week</th></tr></thead><tbody>{strip.lines.map((l) => (
        <tr key={l.name}><th scope="row">{l.name}</th><td><b>{usd(l.cents[day]!)}</b><small>{count(l.covers[day]!)}</small></td><td><b>{usd(sum(l.cents))}</b><small>{count(sum(l.covers))}</small></td></tr>
      ))}<tr><th scope="row">Booked so far</th><td>{booked(day)}</td><td><b>{count(sum(BOOKED))}</b><small>{guests} at events</small></td></tr></tbody></table>}
    </section>
  );
}
