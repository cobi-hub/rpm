import type { LocalDate } from "@rpm/core";
import { BOOKED, byDay, coversByDay } from "./DayAhead.js";
import { DAY, usd } from "./model.js";
import { lastYear, project, type Sales } from "./sales.js";

interface Line { name: string; cents: number[]; covers: number[] }
const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
const count = (n: number) => `${n.toLocaleString("en-US")} covers`;

/** SAMPLE by day: until a register is connected, each day takes its usual part of the week, and covers are made up. */
export function salesLines(sales: Sales, week: LocalDate): Line[] {
  const next = project(sales, week);
  if (!next) return [];
  // What the manager expects this year doesn't change what last year did.
  const usual = next.cents / (1 + next.adjust / 100);
  const before = lastYear(sales, week) ?? Math.round((usual * 0.95) / 10_000) * 10_000;
  return [
    { name: "SWLY", cents: byDay(before), covers: coversByDay(before / usual) },
    { name: "Projected", cents: byDay(next.cents), covers: coversByDay(next.cents / usual) },
  ];
}

export function salesStrip(sales: Sales, week: LocalDate, /** Opens the sum behind the forecast. */ explain: () => void) {
  return { lines: salesLines(sales, week), explain };
}
export type Strip = ReturnType<typeof salesStrip>;

const Name = ({ strip, name }: { strip: Strip; name: string }) => (name === "Projected" ? <button type="button" className="link" onClick={strip.explain}>{name}</button> : <>{name}</>);

/** Rows that sit under the days of a week table. */
export function SalesRows({ strip, after = 0 }: { strip: Strip; /** Columns to the right of the days. */ after?: number }) {
  if (!strip.lines.length) return null;
  return (
    <>
      {strip.lines.map((l) => (
        <tr key={l.name} className="sales-row">
          <th scope="row"><Name strip={strip} name={l.name} /><small>{usd(sum(l.cents))}<br />{count(sum(l.covers))}</small></th>
          {DAY.map((d, i) => <td key={d}><b>{usd(l.cents[i]!)}</b><small aria-label={count(l.covers[i]!)}>{l.covers[i]!}</small></td>)}
          {after > 0 && <td colSpan={after} />}
        </tr>
      ))}
      <tr className="sales-row"><th scope="row">Booked<small>{count(sum(BOOKED))}<br />Sample</small></th>{DAY.map((d, i) => <td key={d}><b aria-label={count(BOOKED[i]!)}>{BOOKED[i]!}</b></td>)}{after > 0 && <td colSpan={after} />}</tr>
    </>
  );
}

/** iPhone: the chosen day, with the week beside it. */
export function SalesDay({ strip, day }: { strip: Strip; day: number }) {
  if (!strip.lines.length) return null;
  return (
    <section className="sales-day" aria-label="Sales">
      <table><thead><tr><th><span className="badge">Sample</span></th><th scope="col">{DAY[day]}</th><th scope="col">Week</th></tr></thead><tbody>{strip.lines.map((l) => (
        <tr key={l.name}><th scope="row"><Name strip={strip} name={l.name} /></th><td><b>{usd(l.cents[day]!)}</b><small>{count(l.covers[day]!)}</small></td><td><b>{usd(sum(l.cents))}</b><small>{count(sum(l.covers))}</small></td></tr>
      ))}<tr><th scope="row">Booked</th><td><b>{count(BOOKED[day]!)}</b></td><td><b>{count(sum(BOOKED))}</b></td></tr></tbody></table>
    </section>
  );
}
