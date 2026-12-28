import { useState } from "react";
import { addDays, type LocalDate } from "@rpm/core";
import { weatherOn } from "./dailylog.js";
import { eventsIn, staffOn, type Room } from "./events.js";
import type { RealItem } from "./Inbox.js";
import { clock, DAY, mondayOf, shortDate, type Week } from "./model.js";
import { holidaysIn } from "./sales.js";
import { Icon } from "./ui.js";

const FIRST = 5;
export type HomeItem = Pick<RealItem, "title" | "body" | "go"> & { sample?: boolean };

/** What's still open, each one a tap from where it gets settled. Nothing can be ticked off here. */
export function Outstanding({ items }: { items: readonly HomeItem[] }) {
  const [all, setAll] = useState(false);
  return (
    <section className="outstanding">
      <h2>Outstanding{items.length > 0 && <small>{items.length}</small>}</h2>
      {items.length ? <ul>{(all ? items : items.slice(0, FIRST)).map((i) => (
        <li key={i.title}><button onClick={i.go}><i className="ring" /><span><b>{i.title}</b><small>{i.body}</small></span>{i.sample && <span className="badge">Sample</span>}<Icon name="right" /></button></li>
      ))}</ul> : <p className="note">All clear.</p>}
      {items.length > FIRST && <button className="link" onClick={() => setAll(!all)}>{all ? "Show less" : `Show ${items.length - FIRST} more`}</button>}
    </section>
  );
}

/** The next seven days: weather, who's on, and anything out of the ordinary. */
export function Upcoming({ today, rooms, weekOf, open }: { today: LocalDate; rooms: readonly Room[]; weekOf: (monday: LocalDate) => Week; /** null when they can't open the schedule. */ open: ((date: LocalDate) => void) | null }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i);
    const monday = mondayOf(date);
    const { shifts } = weekOf(monday);
    const at = DAY.findIndex((_d, n) => addDays(monday, n) === date);
    const on = new Set(shifts.filter((s) => s.start.slice(0, 10) === date).map((s) => s.employeeId)).size;
    const events = eventsIn(monday, rooms).filter((e) => e.date === date).map((e) => ({ text: `${e.name}, ${e.guests} guests, ${clock(e.start)}`, bare: shifts.length > 0 && !staffOn(e, shifts).length }));
    return { date, name: i ? DAY[at]! : "Today", sky: weatherOn(date, today), on, events, holidays: holidaysIn(monday).filter((h) => h.date === date) };
  });
  return (
    <section className="upcoming">
      <h2>This week<span className="badge">Sample weather and events</span></h2>
      <ul>{days.map((d) => {
        const row = <>
          <span className="when"><b>{d.name}</b><small>{shortDate(d.date)}</small></span>
          <span className="sky"><Icon name={d.sky.sky === "Sun" ? "sun" : d.sky.sky === "Rain" ? "rain" : "cloud"} /><span className="sr-only">{d.sky.sky}, </span>{d.sky.high}°</span>
          <span className="what">{d.holidays.map((h) => <b key={h.name}>{h.name}</b>)}{d.events.map((e) => <span key={e.text}>{e.text}{e.bare && <small className="bad">Nobody yet</small>}</span>)}</span>
          <small className="on">{d.on ? `${d.on} on` : ""}</small>
        </>;
        return <li key={d.date}>{open ? <button onClick={() => open(d.date)}>{row}</button> : <div>{row}</div>}</li>;
      })}</ul>
    </section>
  );
}
