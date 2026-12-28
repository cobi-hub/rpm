import { useEffect, useState } from "react";
import { nightClosed, nightLeft, demoPerson, type Act, type Demo, type DemoWeek } from "./demo.js";
import type { Screen } from "./intents.js";

import { ALERTS, MOVES } from "./Owner.js";
import { levelsHere, levelName, said, type Level, type Topic } from "./access.js";
import { useAccess } from "./Access.js";
import type { HouseRules } from "./houserules.js";
import { asDays } from "./leave.js";
import { dayDate, localToday, roleName } from "./model.js";
import { cautions, changed, sampleRequests, whereIs } from "./requests.js";
import { useHouse } from "./HouseRules.js";
import { SampleHero, Todo } from "./Sample.js";
import { Segmented } from "./ui.js";

const NIGHT = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Something from the restaurant's own records, never sample data. */
export interface RealItem { title: string; body: string; action: string; topic: Topic; go: () => void }

interface Item { id: string; topic: Topic; group: string; title: string; due: string; body: string; action: string; other?: string; /** Safe to settle in one tap with the rest. */ quick?: boolean }
const ITEMS: readonly Item[] = [
  ...ALERTS.filter((a) => a.id !== "a3").map((a) => ({ id: `owner:${a.id}`, topic: a.id === "a1" ? ("inPayroll" as const) : ("inBusiness" as const), group: a.id === "a1" ? "Payroll" : "Your restaurants", title: a.title, due: a.level, body: a.body, action: a.action })),
  ...MOVES.slice(0, 1).map((m) => ({ id: `owner:${m.id}`, topic: "inBusiness" as const, group: "Your restaurants", title: m.title, due: "Saves $1,800", body: m.body, action: "Apply" })),
  { id: "inbox:gmraise", topic: "inGmPay", group: "Only you can approve", title: "A raise for Alex P.", due: "By Friday", body: "Your general manager. Asked for $4,000 more a year.", action: "Approve", other: "Say no" },
  { id: "inbox:raise", topic: "inRaises", group: "Raises", title: "A raise for Dev N.", due: "By Friday", body: "Sommelier, $1.50 more an hour. About $58 a week.", action: "Approve", other: "Say no" },
  { id: "inbox:hire", topic: "inBusiness", group: "Only you can approve", title: "One more bartender than the budget has", due: "This week", body: "House one. Adds about $640 a week.", action: "Approve", other: "Say no" },
  { id: "inbox:roles", topic: "inSchedule", group: "Schedule", title: "Lee M. worked two positions Tuesday", due: "Today", body: "One hour of setup, then seven at the bar. One 8-hour day, no overtime.", action: "Confirm the split", quick: true },
  { id: "inbox:sick", topic: "inSchedule", group: "Schedule", title: "Nora B. called out sick tonight", due: "Covered", body: "Sam L. took the 5:00 pm shift. Nora's sick leave covers the night.", action: "Got it", quick: true },
  { id: "inbox:i9", topic: "inPaperwork", group: "Paperwork", title: "Mia F. needs Form I-9 finished", due: "3 business days after starting", body: "Someone has to look at the original documents in person.", action: "Book a time" },
  { id: "inbox:food", topic: "inPaperwork", group: "Paperwork", title: "Ana R.'s food handler card is running out", due: "In 5 weeks", body: "The renewal link hasn't been sent.", action: "Send the link", quick: true },
  { id: "inbox:leave", topic: "inPaperwork", group: "Paperwork", title: "Nora B. used sick leave", due: "Today", body: "One shift. 18 hours left.", action: "Add to Nora's file", quick: true },
];
const MESSAGES: readonly { id: string; topic: Topic; from: string; when: string; text: string; action: string }[] = [
  { id: "m6", topic: "inBusiness", from: "Alex P., general manager", when: "2:55 pm", text: "The new patio quote came in. Can we go over it Monday?", action: "Got it" },
  { id: "m4", topic: "inPayroll", from: "House one's manager", when: "2:10 pm", text: "The payroll login still isn't working. I'm keeping hours by hand.", action: "Got it" },
  { id: "m1", topic: "inSchedule", from: "Sam L.", when: "2:41 pm", text: "Got Nora's shift. Can I also pick up Saturday lunch?", action: "Add to Saturday" },
  { id: "m2", topic: "inSchedule", from: "Chef", when: "1:15 pm", text: "We're one prep cook short Friday morning.", action: "Got it" },
  { id: "m3", topic: "inSchedule", from: "Reservations", when: "10:30 am", text: "Eight-top birthday Friday at 8. They asked for Ana.", action: "Got it" },
  { id: "m5", topic: "inPaperwork", from: "Kai S.", when: "11:20 am", text: "How do I change my address?", action: "Got it" },
];
const REMINDERS: readonly { id: string; topic: Topic; text: string; when: string }[] = [
  { id: "r5", topic: "inBusiness", text: "Weekly numbers call", when: "Monday, 10:00 am" },
  { id: "r1", topic: "inSchedule", text: "Staffing call", when: "3:00 pm" }, { id: "r2", topic: "inSchedule", text: "Pre-shift lineup", when: "4:30 pm" }, { id: "r4", topic: "inSchedule", text: "Collect the iPad from Theo", when: "Saturday" },
  { id: "r3", topic: "inPaperwork", text: "Order Carmen's uniform", when: "Before the first shift" }, { id: "r6", topic: "inPaperwork", text: "Handbook update", when: "End of the month" },
];

/** The same requests as the Requests page, so an answer in one place counts in both. */
const requestItems = (house: HouseRules, demo: Demo): Item[] => sampleRequests(localToday()).filter((r) => whereIs(r, house, demo.done?.[r.id]) === "you" || (demo.done?.[r.id] && whereIs(r, house, undefined) === "you")).map((r) => {
  const base = { id: r.id, topic: "inSchedule" as const, group: "Requests", action: "Yes", other: "No" };
  if (r.kind === "coverage") { const why = cautions(r, house); return { ...base, title: `${r.to} wants to take ${r.from}'s ${dayDate(r.date)} shift`, due: roleName(r.roleId), body: why.length ? `${why.join(". ")}.` : "Same position, no overtime, enough rest.", quick: !why.length }; }
  if (r.kind === "timeoff") return { ...base, title: `${r.who} asked for ${asDays(r.hours)} off`, due: dayDate(r.first), body: r.alsoOff.length ? `${r.alsoOff.join(" and ")} also off then.` : "Nobody else in the position is off." };
  return { ...base, title: `${r.who} wants to change the days they work`, due: `From ${dayDate(r.from)}`, body: `${changed(r).length} days change.`, action: "Look at it" };
});
/** Tips can't be ticked off. A night goes away only when it really is settled and locked. */
const openNights = (week: DemoWeek, demo: Demo) => {
  const nights = week.nights.map((n, i) => ({ i, date: n.date, left: nightLeft(week, n.date), closed: nightClosed(week, demo, n.date) })).filter((n) => !n.closed);
  return { nights, stuck: nights.filter((n) => n.left.length), ready: nights.filter((n) => !n.left.length) };
};
const openCases = (demo: Demo) => [{ id: "1", steps: 5, title: "Cash missing from the tip envelope" }, { id: "2", steps: 4, title: "Complaint about conduct at the bar" }].map((c) => ({ ...c, left: c.steps - Object.keys(demo.done ?? {}).filter((k) => k.startsWith(`case:${c.id}:`) && !k.endsWith(":end")).length })).filter((c) => !demo.done?.[`case:${c.id}:end`]);

/** What waits for this person, for the two counts at the top of every screen. */
export function waitingFor(can: (t: Topic) => boolean, house: HouseRules, demo: Demo, week: DemoWeek, real: readonly RealItem[]): { alerts: number; messages: number } {
  const { stuck, ready } = openNights(week, demo);
  return {
    alerts: [...ITEMS, ...requestItems(house, demo)].filter((i) => can(i.topic) && !demo.done?.[i.id]).length + real.filter((r) => can(r.topic)).length + (can("inPayroll") ? stuck.length + (ready.length ? 1 : 0) : 0) + (can("inCases") ? openCases(demo).length : 0),
    messages: MESSAGES.filter((m) => can(m.topic) && !demo.done?.[`inbox:${m.id}`]).length,
  };
}
/** Sample work for the home screen: nights to look at and swaps to answer. */
export const sampleWork = (house: HouseRules, demo: Demo, week: DemoWeek) => ({ ...openNights(week, demo), requests: requestItems(house, demo).filter((s) => !demo.done?.[s.id]) });

export function Inbox({ at, real, week, openNight, go, demo, act, actAll, seeAs }: { /** The part to open on. */ at: "open" | "messages"; seeAs: (l: Level) => void; real: RealItem[]; week: DemoWeek; openNight: (night: number) => void; go: (s: Screen) => void; demo: Demo; act: Act; actAll: (ids: Record<string, string>, label: string) => void }) {
  const [tab, setTab] = useState<"open" | "messages" | "reminders">(at);
  useEffect(() => setTab(at), [at]);
  const access = useAccess();
  const mine = <T extends { topic: Topic }>(list: readonly T[]) => list.filter((x) => access.can(x.topic));
  const got = (id: string) => demo.done?.[id];
  const house = useHouse();
  const items = mine<Item>([...ITEMS, ...requestItems(house, demo)]);
  const open = items.filter((i) => !got(i.id));
  const quick = open.filter((i) => i.quick);
  const messages = mine(MESSAGES);
  const unread = messages.filter((m) => !got(`inbox:${m.id}`)).length;
  const { nights, stuck, ready } = access.can("inPayroll") ? openNights(week, demo) : { nights: [], stuck: [], ready: [] };
  const cases = access.can("inCases") ? openCases(demo) : [];
  const yours = mine(real);
  const count = waitingFor(access.can, house, demo, week, real).alerts;
  return (
    <>
      <SampleHero title="Inbox" sub={count ? `${count} open` : "Nothing waiting"} needs="RPM's time clock and texts are running">
        <Segmented label="Show" value={tab} onChange={setTab} options={[{ id: "open", label: "To do" }, { id: "messages", label: unread ? `Messages ${unread}` : "Messages" }, { id: "reminders", label: "Reminders" }]} />
      </SampleHero>
      <main className="wrap narrow-in">
        <div className="quick start seeing" role="group" aria-label="See the inbox of"><span>See it as</span>{levelsHere(access.rules).filter((l) => l !== "employee").map((l) => <button key={l} aria-pressed={l === access.level} onClick={() => seeAs(l)}>{levelName(access.rules, l)}</button>)}</div>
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
              <Todo key={i.id} title={i.title} tag={i.due} body={said(access.rules, i.body)} done={got(i.id)} onUndo={() => act(i.id, null, "Reopened")}>
                <button className="secondary" onClick={() => i.action === "Look at it" ? go("requests") : act(i.id, i.action, `${i.title}: ${i.action}`)}>{i.action}</button>
                {i.other && i.action !== "Look at it" && <button className="link" onClick={() => act(i.id, i.other!, `${i.title}: ${i.other}`)}>{i.other}</button>}
              </Todo>
            ))}</ul>{g === "Requests" && <a className="link" href="#requests">See every request</a>}</section>
          ))}
        </> : tab === "messages" ? <ul className="dues">{messages.map((m) => (
          <Todo key={m.id} title={m.from} tag={m.when} body={m.text} done={got(`inbox:${m.id}`)} onUndo={() => act(`inbox:${m.id}`, null, "Reopened")}><button className="secondary" onClick={() => act(`inbox:${m.id}`, m.action, m.action)}>{m.action}</button></Todo>
        ))}</ul> : <ul className="ticks">{mine(REMINDERS).map((r) => { const k = `inbox:${r.id}`; return (
          <li key={r.id}><label className="tick"><input type="checkbox" checked={!!got(k)} onChange={() => act(k, got(k) ? null : "Done", got(k) ? "Reopened" : `${r.text} done`)} /><span>{r.text}<small>{r.when}</small></span></label></li>
        ); })}</ul>}
        <p className="note">Nothing on the sample items is sent to anyone. Once people have sign-ins, each person gets only their own inbox and won't see this switch.{access.level === "owner" && <> <a href="#access">Choose what each level gets</a>.</>}</p>
      </main>
    </>
  );
}
