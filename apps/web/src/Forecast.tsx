import { addDays, templateCost, type LaborTemplate, type LocalDate } from "@rpm/core";
import { targetOf } from "./adjust.js";
import { byDay } from "./DayAhead.js";
import { DAY, dayDate, shortDate, usd } from "./model.js";
import { explain, holidaysIn, type Sales } from "./sales.js";
import { Panel } from "./ui.js";

/** Hours a budget puts on the schedule in a week. */
export const hoursIn = (t: LaborTemplate) => t.lines.reduce((n, l) => n + t.dayparts.reduce((m, d) => m + (l.headcount[d.id] ?? 0) * d.hours, 0), 0);
const percent = (share: number) => `${share >= 0 ? "+" : "−"}${Math.abs(Math.round(share * 100))}%`;

/** The week's forecast by day, and the sum behind it. The same panel opens from Budget and from Schedule. */
export function ForecastPanel({ sales, week, plan, sample, onClose }: { sales: Sales; week: LocalDate; plan: LaborTemplate; /** The sales behind it are made up. */ sample: boolean; onClose: () => void }) {
  const x = explain(sales, week);
  if (!x) return null;
  const target = targetOf(sales);
  const hours = hoursIn(plan);
  const avg = hours ? templateCost(plan).hourlyCents / hours : 0;
  const sold = byDay(x.cents);
  const most = Math.max(...sold);
  const spend = (cents: number) => (cents * target) / 100;
  const cells = (cents: number) => <><td className="num">{usd(cents)}</td><td className="num">{target ? `${target}%` : "–"}</td><td className="num">{target && avg ? Math.round(spend(cents) / avg).toLocaleString("en-US") : "–"}</td><td className="num">{target ? usd(spend(cents)) : "–"}</td></>;
  const step = (name: string, value: string, how: string) => <li><details><summary><span>{name}</span><b>{value}</b></summary><p>{how}</p></details></li>;
  const days = holidaysIn(week);
  return (
    <div className="over"><Panel title={usd(x.cents)} sub={`Sales forecast, week of ${shortDate(week)}`} onClose={onClose}>
      {sample && <span className="badge">Sample sales until your register is connected</span>}
      <div className="plot by-day" aria-hidden="true">{sold.map((c, i) => <div key={i}><b>${Math.round(c / 100_000)}k</b><i style={{ height: `${(c / most) * 84}%` }} /></div>)}</div>
      <table className="sheet forecast"><thead><tr><th scope="col">Day</th><th scope="col" className="num">Sales</th><th scope="col" className="num">Target</th><th scope="col" className="num">Hours</th><th scope="col" className="num">Dollars</th></tr></thead>
        <tbody>{sold.map((c, i) => <tr key={i}><th scope="row">{DAY[i]}</th>{cells(c)}</tr>)}</tbody>
        <tfoot><tr><th scope="row">Week</th>{cells(x.cents)}</tr></tfoot>
      </table>
      <h3>Where this comes from</h3>
      <ol className="steps">
        {x.average !== null && step("Average week", usd(x.average), x.weeks === 1 ? "Your last full week. One week isn't much to go on yet." : `What your last ${x.weeks} weeks took in, on average.`)}
        {x.season === null ? step("Seasonality", x.average === null ? "Not yet" : "None yet", "There's nothing from this time last year to compare with, so no adjustment is made.")
          : x.average === null ? step("Time of year", usd(x.from.cents), `From ${x.from.from}. There are no recent weeks to compare with yet.`)
          : step("Seasonality", percent(x.season), `This time of year against your recent weeks, from ${x.from.from}.`)}
        {x.adjust !== 0 && step("What you expect", percent(x.adjust / 100), "You set this under Look ahead on Budget.")}
        {step("Week forecast", usd(x.cents), "Rounded to the nearest $100.")}
        {step("Split by day", `${DAY[sold.indexOf(most)]} is busiest`, "Each day takes a set share of the week. The shares are samples until your register is connected.")}
      </ol>
      {days.length > 0 && <p className="note"><b>{days.map((d) => `${d.name}, ${dayDate(d.date)}`).join(". ")}.</b> The day split doesn't allow for holidays, so check {days.length === 1 ? "that day" : "those days"} yourself.</p>}
      <p className="note">Booked covers and private events aren't in this number. Dollars are sales times your target. Hours are dollars divided by the average pay in your plan{avg ? `, $${(avg / 100).toFixed(2)}` : ""}.</p>
    </Panel></div>
  );
}
