import { useState } from "react";
import { nightClosed, nightLeft, demoPerson, type Act, type Demo, type DemoWeek } from "./demo.js";
import type { Screen } from "./intents.js";

import { ALERTS, MOVES } from "./Owner.js";
import { SampleHero, Todo } from "./Sample.js";
import { Segmented } from "./ui.js";

const NIGHT = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * Whose inbox it is. Each person will only get what their access allows once people have their own sign-ins.
 * Until then the owner can look at each one. This is a view, not a lock.
 */
export type Access = "owner" | "gm" | "hr";
const ACCESS: { id: Access; label: string }[] = [{ id: "owner", label: "Owner" }, { id: "gm", label: "General manager" }, { id: "hr", label: "HR" }];

/** Something from the restaurant's own records, never sample data. */
export interface RealItem { title: string; body: string; action: string; who: readonly Access[]; go: () => void }

interface Item { id: string; who: readonly Access[]; group: string; title: string; due: string; body: string; action: string; other?: string; /** Safe to settle in one tap with the rest. */ quick?: boolean }
const ITEMS: readonly Item[] = [
  ...ALERTS.filter((a) => a.id !== "a3").map((a) => ({ id: `owner:${a.id}`, who: ["owner"] as const, group: "Your restaurants", title: a.title, due: a.level, body: a.body, action: a.action })),
  ...MOVES.slice(0, 1).map((m) => ({ id: `owner:${m.id}`, who: ["owner"] as const, group: "Your restaurants", title: m.title, due: "Saves $1,800", body: m.body, action: "Apply" })),
  { id: "inbox:raise", who: ["owner"], group: "Only you can approve", title: "A raise for Dev N.", due: "By Friday", body: "Sommelier, $1.50 more an hour. About $58 a week.", action: "Approve", other: "Say no" },
  { id: "inbox:hire", who: ["owner"], group: "Only you can approve", title: "One more bartender than the budget has", due: "This week", body: "House one. Adds about $640 a week.", action: "Approve", other: "Say no" },
  { id: "inbox:roles", who: ["gm"], group: "Schedule", title: "Lee M. worked two positions Tuesday", due: "Today", body: "One hour of setup, then seven at the bar. One 8-hour day, no overtime.", action: "Confirm the split", quick: true },
  { id: "inbox:sick", who: ["gm"], group: "Schedule", title: "Nora B. called out sick tonight", due: "Covered", body: "Sam L. took the 5:00 pm shift. Nora's sick leave covers the night.", action: "Got it", quick: true },
  { id: "inbox:swap", who: ["gm"], group: "Schedule", title: "Kai S. and Rui C. want to swap Saturday", due: "By Friday", body: "Same position, no overtime, no change in cost.", action: "Approve", other: "Say no", quick: true },
  { id: "inbox:off", who: ["gm"], group: "Schedule", title: "Cam V. asked for three days off", due: "By next week", body: "Two others are already off those days. That leaves three bartenders.", action: "Approve", other: "Say no" },
  { id: "inbox:i9", who: ["hr"], group: "Paperwork", title: "Mia F. needs Form I-9 finished", due: "3 business days after starting", body: "Someone has to look at the original documents in person.", action: "Book a time" },
  { id: "inbox:food", who: ["hr"], group: "Paperwork", title: "Ana R.'s food handler card is running out", due: "In 5 weeks", body: "The renewal link hasn't been sent.", action: "Send the link", quick: true },
  { id: "inbox:leave", who: ["hr"], group: "Paperwork", title: "Nora B. used sick leave", due: "Today", body: "One shift. 18 hours left.", action: "Add to Nora's file", quick: true },
];
const MESSAGES: readonly { id: string; who: readonly Access[]; from: string; when: string; text: string; action: string }[] = [
  { id: "m4", who: ["owner"], from: "House one's manager", when: "2:10 pm", text: "The payroll login still isn't working. I'm keeping hours by hand.", action: "Got it" },
  { id: "m1", who: ["gm"], from: "Sam L.", when: "2:41 pm", text: "Got Nora's shift. Can I also pick up Saturday lunch?", action: "Add to Saturday" },
  { id: "m2", who: ["gm"], from: "Chef", when: "1:15 pm", text: "We're one prep cook short Friday morning.", action: "Got it" },
  { id: "m3", who: ["gm"], from: "Reservations", when: "10:30 am", text: "Eight-top birthday Friday at 8. They asked for Ana.", action: "Got it" },
  { id: "m5", who: ["hr"], from: "Kai S.", when: "11:20 am", text: "How do I change my address?", action: "Got it" },
];
const REMINDERS: readonly { id: string; who: readonly Access[]; text: string; when: string }[] = [
  { id: "r5", who: ["owner"], text: "Weekly numbers call", when: "Monday, 10:00 am" },
  { id: "r1", who: ["gm"], text: "Staffing call", when: "3:00 pm" }, { id: "r2", who: ["gm"], text: "Pre-shift lineup", when: "4:30 pm" }, { id: "r4", who: ["gm"], text: "Collect the iPad from Theo", when: "Saturday" },
  { id: "r3", who: ["hr"], text: "Order Carmen's uniform", when: "Before the first shift" }, { id: "r6", who: ["hr"], text: "Handbook update", when: "End of the month" },
];

export function Inbox({ real, week, openNight, go, demo, act, actAll }: { real: RealItem[]; week: DemoWeek; openNight: (night: number) => void; go: (s: Screen) => void; demo: Demo; act: Act; actAll: (ids: Record<string, string>, label: string) => void }) {
  const [tab, setTab] = useState<"open" | "messages" | "reminders">("open");
  const [as, setAs] = useState<Access>("owner");
  const mine = <T extends { who: readonly Access[] }>(list: readonly T[]) => list.filter((x) => x.who.includes(as));
  const got = (id: string) => demo.done?.[id];
  const items = mine(ITEMS);
  const open = items.filter((i) => !got(i.id));
  const quick = open.filter((i) => i.quick);
  const messages = mine(MESSAGES);
  const unread = messages.filter((m) => !got(`inbox:${m.id}`)).length;
  // Tips can't be ticked off here. An item goes away only when the night really is settled and locked.
  const nights = as !== "gm" ? [] : week.nights.map((n, i) => ({ i, date: n.date, left: nightLeft(week, n.date), closed: nightClosed(week, demo, n.date) })).filter((n) => !n.closed);
  const stuck = nights.filter((n) => n.left.length);
  const ready = nights.filter((n) => !n.left.length);
  const cases = as !== "hr" ? [] : [{ id: "1", steps: 5, title: "Cash missing from the tip envelope" }, { id: "2", steps: 4, title: "Complaint about conduct at the bar" }].map((c) => ({ ...c, left: c.steps - Object.keys(demo.done ?? {}).filter((k) => k.startsWith(`case:${c.id}:`) && !k.endsWith(":end")).length })).filter((c) => !got(`case:${c.id}:end`));
  const yours = mine(real);
  const count = open.length + yours.length + stuck.length + (ready.length ? 1 : 0) + cases.length;
  return (
    <>
      <SampleHero title="Inbox" sub={count ? `${count} open` : "Nothing waiting"} needs="your time clock and texts are connected">
        <Segmented label="Show" value={tab} onChange={setTab} options={[{ id: "open", label: "To do" }, { id: "messages", label: unread ? `Messages ${unread}` : "Messages" }, { id: "reminders", label: "Reminders" }]} />
      </SampleHero>
      <main className="wrap narrow-in">
        <div className="quick start seeing" role="group" aria-label="See the inbox of"><span>See it as</span>{ACCESS.map((a) => <button key={a.id} aria-pressed={a.id === as} onClick={() => setAs(a.id)}>{a.label}</button>)}</div>
        {tab === "open" ? <>
          {yours.length > 0 && <><h2>From your restaurant</h2><ul className="dues">{yours.map((r) => <Todo key={r.title} title={r.title} body={r.body}><button className="secondary" onClick={r.go}>{r.action}</button></Todo>)}</ul></>}
          <div className="section-head"><h2>Samples</h2>{quick.length > 1 && <button className="primary" onClick={() => actAll(Object.fromEntries(quick.map((i) => [i.id, i.action])), `${quick.length} settled`)}>Do the {quick.length} easy ones</button>}</div>
          {cases.length > 0 && <section><h3>Cases</h3><ul className="dues">{cases.map((c) => <Todo key={c.id} title={c.title} tag={c.left ? `${c.left} ${c.left === 1 ? "step" : "steps"} left` : "Ready to decide"} body={c.left ? "It stays here until the case is closed." : "Every step is done. Choose how it ends."}><button className="secondary" onClick={() => go("cases")}>Open</button></Todo>)}</ul></section>}
          {nights.length > 0 && <section><h3>Tips and payroll</h3><ul className="dues">
            {stuck.map((n) => <Todo key={n.date} title={`${NIGHT[n.i]}'s tips can't close yet`} tag={`${n.left.length} to clear`} body={n.left.map((x) => `${x.personId ? `${demoPerson(x.personId).name}: ` : ""}${x.title.toLowerCase()}`).join(". ")}><button className="secondary" onClick={() => openNight(n.i)}>Open {NIGHT[n.i]}</button></Todo>)}
            {ready.length > 0 && <Todo title={`${ready.length} ${ready.length === 1 ? "night is" : "nights are"} ready to lock`} body={`${ready.map((n) => NIGHT[n.i]).join(", ")}. Check the split, then approve.`}><button className="secondary" onClick={() => openNight(ready[0]!.i)}>Open {NIGHT[ready[0]!.i]}</button></Todo>}
          </ul></section>}
          {[...new Set(items.map((i) => i.group))].map((g) => (
            <section key={g}><h3>{g}</h3><ul className="dues">{items.filter((i) => i.group === g).map((i) => (
              <Todo key={i.id} title={i.title} tag={i.due} body={i.body} done={got(i.id)} onUndo={() => act(i.id, null, "Reopened")}>
                <button className="secondary" onClick={() => act(i.id, i.action, `${i.title}: ${i.action}`)}>{i.action}</button>
                {i.other && <button className="link" onClick={() => act(i.id, i.other!, `${i.title}: ${i.other}`)}>{i.other}</button>}
              </Todo>
            ))}</ul></section>
          ))}
        </> : tab === "messages" ? <ul className="dues">{messages.map((m) => (
          <Todo key={m.id} title={m.from} tag={m.when} body={m.text} done={got(`inbox:${m.id}`)} onUndo={() => act(`inbox:${m.id}`, null, "Reopened")}><button className="secondary" onClick={() => act(`inbox:${m.id}`, m.action, m.action)}>{m.action}</button></Todo>
        ))}</ul> : <ul className="ticks">{mine(REMINDERS).map((r) => { const k = `inbox:${r.id}`; return (
          <li key={r.id}><label className="tick"><input type="checkbox" checked={!!got(k)} onChange={() => act(k, got(k) ? null : "Done", got(k) ? "Reopened" : `${r.text} done`)} /><span>{r.text}<small>{r.when}</small></span></label></li>
        ); })}</ul>}
        <p className="note">Nothing on the sample items is sent to anyone. Once people have sign-ins, each person gets only their own inbox and won't see this switch.</p>
      </main>
    </>
  );
}
