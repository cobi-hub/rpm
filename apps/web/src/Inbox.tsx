import { useState } from "react";
import type { Act, Demo } from "./demo.js";
import { SampleHero, Todo } from "./Sample.js";
import { Segmented } from "./ui.js";

/** Something from the restaurant's own records, never sample data. */
export interface RealItem { title: string; body: string; action: string; go: () => void }

interface Item { id: string; group: string; title: string; due: string; body: string; action: string; other?: string; /** Safe to settle in one tap with the rest. */ quick?: boolean }
const ITEMS: readonly Item[] = [
  { id: "theo", group: "Time clock", title: "Theo K. never clocked out last night", due: "Before payroll", body: "The back door camera shows Theo leaving at 11:52 pm.", action: "Set 11:52 pm", quick: true },
  { id: "roles", group: "Time clock", title: "Lee M. worked two positions Tuesday", due: "Today", body: "One hour of setup, then seven at the bar. One 8-hour day, no overtime.", action: "Confirm the split", quick: true },
  { id: "sick", group: "Schedule", title: "Nora B. called out sick tonight", due: "Covered", body: "Sam L. took the 5:00 pm shift. Nora's sick leave covers the night.", action: "Got it", quick: true },
  { id: "swap", group: "Schedule", title: "Kai S. and Rui C. want to swap Saturday", due: "By Friday", body: "Same position, no overtime, no change in cost.", action: "Approve", other: "Say no", quick: true },
  { id: "off", group: "Schedule", title: "Cam V. asked for three days off", due: "By next week", body: "Two others are already off those days. That leaves three bartenders.", action: "Approve", other: "Say no" },
  { id: "i9", group: "People", title: "Carmen V. needs Form I-9 finished", due: "3 business days after starting", body: "You look at the original documents in person.", action: "Book a time" },
  { id: "food", group: "People", title: "Ana R.'s food handler card is running out", due: "In 5 weeks", body: "The renewal link hasn't been sent.", action: "Send the link", quick: true },
  { id: "pool", group: "Tips and payroll", title: "Close last night's tip pool", due: "Before 5:00 pm", body: "Card and cash are counted. One thing to check.", action: "Mark closed" },
];
const MESSAGES = [
  { id: "m1", who: "Sam L.", when: "2:41 pm", text: "Got Nora's shift. Can I also pick up Saturday lunch?", action: "Add to Saturday" },
  { id: "m2", who: "Chef", when: "1:15 pm", text: "We're one prep cook short Friday morning.", action: "Got it" },
  { id: "m3", who: "Reservations", when: "10:30 am", text: "Eight-top birthday Friday at 8. They asked for Ana.", action: "Got it" },
];
const REMINDERS = [
  { id: "r1", text: "Staffing call", when: "3:00 pm" }, { id: "r2", text: "Pre-shift lineup", when: "4:30 pm" }, { id: "r3", text: "Order Carmen's uniform", when: "Before the first shift" }, { id: "r4", text: "Collect the iPad from Theo", when: "Saturday" },
];

export function Inbox({ real, demo, act, actAll }: { real: RealItem[]; demo: Demo; act: Act; actAll: (ids: Record<string, string>, label: string) => void }) {
  const [tab, setTab] = useState<"open" | "messages" | "reminders">("open");
  const got = (id: string) => demo.done?.[`inbox:${id}`];
  const open = ITEMS.filter((i) => !got(i.id));
  const quick = open.filter((i) => i.quick);
  const unread = MESSAGES.filter((m) => !got(m.id)).length;
  return (
    <>
      <SampleHero title="Inbox" sub={open.length + real.length ? `${open.length + real.length} open` : "Nothing waiting"} needs="your time clock and texts are connected">
        <Segmented label="Show" value={tab} onChange={setTab} options={[{ id: "open", label: "To do" }, { id: "messages", label: unread ? `Messages ${unread}` : "Messages" }, { id: "reminders", label: "Reminders" }]} />
      </SampleHero>
      <main className="wrap narrow-in">
        {tab === "open" ? <>
          {real.length > 0 && <><h2>From your restaurant</h2><ul className="dues">{real.map((r) => <Todo key={r.title} title={r.title} body={r.body}><button className="secondary" onClick={r.go}>{r.action}</button></Todo>)}</ul></>}
          <div className="section-head"><h2>Samples</h2>{quick.length > 1 && <button className="primary" onClick={() => actAll(Object.fromEntries(quick.map((i) => [`inbox:${i.id}`, i.action])), `${quick.length} settled`)}>Do the {quick.length} easy ones</button>}</div>
          {[...new Set(ITEMS.map((i) => i.group))].map((g) => (
            <section key={g}><h3>{g}</h3><ul className="dues">{ITEMS.filter((i) => i.group === g).map((i) => (
              <Todo key={i.id} title={i.title} tag={i.due} body={i.body} done={got(i.id)} onUndo={() => act(`inbox:${i.id}`, null, "Reopened")}>
                <button className="secondary" onClick={() => act(`inbox:${i.id}`, i.action, `${i.title}: ${i.action}`)}>{i.action}</button>
                {i.other && <button className="link" onClick={() => act(`inbox:${i.id}`, i.other!, `${i.title}: ${i.other}`)}>{i.other}</button>}
              </Todo>
            ))}</ul></section>
          ))}
        </> : tab === "messages" ? <ul className="dues">{MESSAGES.map((m) => (
          <Todo key={m.id} title={m.who} tag={m.when} body={m.text} done={got(m.id)} onUndo={() => act(`inbox:${m.id}`, null, "Reopened")}><button className="secondary" onClick={() => act(`inbox:${m.id}`, m.action, m.action)}>{m.action}</button></Todo>
        ))}</ul> : <ul className="ticks">{REMINDERS.map((r) => (
          <li key={r.id}><label className="tick"><input type="checkbox" checked={!!got(r.id)} onChange={() => act(`inbox:${r.id}`, got(r.id) ? null : "Done", got(r.id) ? "Reopened" : `${r.text} done`)} /><span>{r.text}<small>{r.when}</small></span></label></li>
        ))}</ul>}
        <p className="note">Nothing on the sample items is sent to anyone.</p>
      </main>
    </>
  );
}
