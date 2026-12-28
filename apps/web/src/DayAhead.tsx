import { useState } from "react";
import { addDays, type LocalDate } from "@rpm/core";
import { DAY, shortDate, usd } from "./model.js";
import { holidaysIn } from "./sales.js";

/** SAMPLE. Weather, bookings and city events are made up until each is connected. Holidays and staff cost are real. */
const DAYS = [
  { sky: "Sun", high: 58, share: 0.10, covers: 165, booked: 98 },
  { sky: "Sun", high: 60, share: 0.12, covers: 190, booked: 121 },
  { sky: "Cloud", high: 56, share: 0.14, covers: 215, booked: 138 },
  { sky: "Cloud", high: 54, share: 0.15, covers: 235, booked: 161 },
  { sky: "Sun", high: 53, share: 0.20, covers: 290, booked: 206 },
  { sky: "Rain", high: 48, share: 0.17, covers: 235, booked: 214 },
  { sky: "Sun", high: 51, share: 0.12, covers: 175, booked: 92, event: "Street parade, 2 to 9 pm" },
] as const;
/** What the week's projection looks like if each day takes its usual part of it. The parts add up to the whole. */
export function byDay(cents: number): number[] {
  const out = DAYS.map((d) => Math.round((cents * d.share) / 10_000) * 10_000);
  out[4]! += cents - out.reduce((a, b) => a + b, 0);
  return out;
}

/** SAMPLE private events, by day of the week, until the events system is connected. */
export const EVENTS: Partial<Record<number, { name: string; guests: number; time: string }>> = {
  2: { name: "Company dinner", guests: 30, time: "6:30 pm" },
  5: { name: "Birthday party", guests: 45, time: "8:00 pm" },
};
/** Made-up seats booked so far, private events not counted. */
export const BOOKED: readonly number[] = DAYS.map((d) => d.booked);

/** Made-up covers, scaled to how big the week is. */
export const coversByDay = (scale: number): number[] => DAYS.map((d) => Math.round(d.covers * scale));

export function DayAhead({ week, cents, staff }: { week: LocalDate; cents: number; staff: readonly number[] }) {
  const [plan, setPlan] = useState<string | null>(null);
  const sales = byDay(cents);
  const holidays = holidaysIn(week);
  const total = (f: (d: (typeof DAYS)[number]) => number) => DAYS.reduce((n, d) => n + f(d), 0);
  const share = (i: number) => (staff[i] ? `${((staff[i]! / sales[i]!) * 100).toFixed(1)}%` : "–");
  return (
    <section className="dayahead">
      <div className="section-head"><h2>Day by day, week of {shortDate(week)}</h2><span className="badge">Sample weather, bookings and events until they're connected</span></div>
      <div className="scroll"><table className="sheet">
        <thead><tr><th scope="col">Day</th><th scope="col">Weather</th><th scope="col" className="num extra">Covers</th><th scope="col" className="num extra">Booked</th><th scope="col" className="num">Sales</th><th scope="col" className="num">Staff cost</th></tr></thead>
        <tbody>{DAYS.map((d, i) => {
          const date = addDays(week, i);
          const on = [...holidays.filter((h) => h.date === date).map((h) => h.name), ...("event" in d ? [d.event] : [])];
          return <tr key={date}><th scope="row"><b>{DAY[i]}</b> {shortDate(date)}{on.map((x) => <small className="holiday" key={x}>{x}</small>)}</th><td className={d.sky === "Rain" ? "bad" : ""}>{d.sky}, {d.high}°</td><td className="num extra">{d.covers}</td><td className="num extra">{d.booked}</td><td className="num">{usd(sales[i]!)}</td><td className="num">{share(i)}</td></tr>;
        })}</tbody>
        <tfoot><tr><th scope="row">Week</th><td /><td className="num extra">{total((d) => d.covers).toLocaleString("en-US")}</td><td className="num extra">{total((d) => d.booked).toLocaleString("en-US")}</td><td className="num">{usd(cents)}</td><td className="num">{staff.some(Boolean) ? `${((staff.reduce((a, b) => a + b, 0) / cents) * 100).toFixed(1)}%` : "–"}</td></tr></tfoot>
      </table></div>
      <h3>Where to be careful</h3>
      <ul className="dues">
        <li className="due"><div><b>Rain on Saturday night</b><p>On rainy Saturdays fewer people walk in. Keep one captain and one runner on call instead of on the floor.</p></div><div className="due-do">{plan ? <><span className="state">{plan}</span><button className="link" onClick={() => setPlan(null)}>Change</button></> : <><button className="secondary" onClick={() => setPlan("Two on call")}>Put two on call</button><button className="link" onClick={() => setPlan("Kept as is")}>Keep it as is</button></>}</div></li>
        <li className="due"><div><b>Streets close on Sunday</b><p>Anyone driving in needs about 30 more minutes. Tell Sunday's team early.</p></div></li>
        {holidays.map((h) => <li className="due" key={h.date}><div><b>{h.name}</b><p>Check what you sold on this day last year before you set the staff.</p></div></li>)}
      </ul>
      <p className="note">These are samples. Nothing here changes your schedule.</p>
    </section>
  );
}
