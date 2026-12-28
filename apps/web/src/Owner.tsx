import type { Act, Demo } from "./demo.js";
import { usd } from "./model.js";
import { SampleHero, Todo } from "./Sample.js";

const HOUSES = [
  { id: "a", name: "House one", budget: 38_400, toDate: 24_100, over: 2_100 }, { id: "b", name: "House two", budget: 31_200, toDate: 17_600, over: -300 },
  { id: "c", name: "House three", budget: 27_800, toDate: 16_900, over: 760 }, { id: "d", name: "House four", budget: 26_200, toDate: 16_300, over: 0 },
];
export const MOVES = [
  { id: "m1", house: "a", save: 1_800, title: "Cut two captains Thursday", body: "House one's covers are forecast 18% under last Thursday." },
  { id: "m2", house: "c", save: 380, title: "Move 12 hours to two other captains", body: "Three captains at House three reach overtime by Saturday." },
  { id: "m3", house: "d", save: 240, title: "Open Sunday brunch with two servers", body: "Rain is forecast at House four. Add a third at noon if it fills." },
];
export const ALERTS = [
  { id: "a1", level: "Now", title: "Payroll hasn't gone out since Wednesday", body: "House one's manager has been entering hours by hand for three days.", action: "Call the manager" },
  { id: "a2", level: "Today", title: "Payroll is running 20% over plan", body: "House three. The manager has two changes that would fix most of it.", action: "Got it" },
  { id: "a3", level: "Today", title: "A Form I-9 is due in two days", body: "House three, new runner.", action: "Got it" },
];
const LEVELS = [["Now", "A call and a text, right away"], ["Today", "A notification the same day"], ["Daily", "One summary at 9:00 am"]] as const;
const dollars = (n: number) => usd(n * 100);

export function Owner({ demo, act }: { demo: Demo; act: Act }) {
  const got = (id: string) => demo.done?.[`owner:${id}`];
  const saved = MOVES.reduce((n, m) => n + (got(m.id) ? m.save : 0), 0);
  const houses = HOUSES.map((h) => ({ ...h, over: h.over - MOVES.reduce((n, m) => n + (m.house === h.id && got(m.id) ? m.save : 0), 0) }));
  const finish = houses.reduce((n, h) => n + h.over, 0);
  return (
    <>
      <SampleHero title="All your restaurants" sub="This week, day 4 of 7" needs="each restaurant is connected" />
      <main className="wrap">
        <div className="figures four">
          <div><span>Sales so far</span><b>$238,400</b><small>$412,000 expected</small></div>
          <div><span>Labor so far</span><b>$74,900</b><small>$123,600 budget</small></div>
          <div className="bad"><span>Labor share</span><b>31.4%</b><small>30.0% target</small></div>
          <div className={finish > 0 ? "bad" : ""}><span>Week should finish</span><b>{finish > 0 ? `${dollars(finish)} over` : finish < 0 ? `${dollars(-finish)} under` : "On budget"}</b><small>{saved ? `${dollars(saved)} saved by your changes` : "At today's pace"}</small></div>
        </div>
        <h2>Needs you</h2>
        <ul className="dues">{ALERTS.map((a) => <Todo key={a.id} title={a.title} tag={a.level} body={a.body} done={got(a.id)} onUndo={() => act(`owner:${a.id}`, null, "Reopened")}><button className={a.level === "Now" ? "primary" : "secondary"} onClick={() => act(`owner:${a.id}`, "Handled", `${a.title}: handled`)}>{a.action}</button></Todo>)}</ul>
        <h2>Ways to save this week</h2>
        <ul className="dues">{MOVES.map((m) => <Todo key={m.id} title={m.title} tag={`Saves ${dollars(m.save)}`} body={m.body} done={got(m.id)} onUndo={() => act(`owner:${m.id}`, null, "Taken back")}><button className="secondary" onClick={() => act(`owner:${m.id}`, "Applied", `${m.title}: applied`)}>Apply</button></Todo>)}</ul>
        <h2>Each restaurant</h2>
        <div className="scroll"><table className="sheet"><thead><tr><th scope="col">Restaurant</th><th scope="col" className="num">Labor budget</th><th scope="col" className="num extra">So far</th><th scope="col" className="num">Should finish</th></tr></thead>
          <tbody>{houses.map((h) => <tr key={h.id}><th scope="row">{h.name}</th><td className="num">{dollars(h.budget)}</td><td className="num extra">{dollars(h.toDate)}</td><td className={`num ${h.over > 0 ? "bad" : ""}`}>{h.over ? `${dollars(Math.abs(h.over))} ${h.over > 0 ? "over" : "under"}` : "On budget"}</td></tr>)}</tbody></table></div>
        <h2>How you'll be told</h2>
        <dl className="facts narrow-in">{LEVELS.map(([l, how]) => <div key={l}><dt>{l}</dt><dd>{how}</dd></div>)}</dl>
      </main>
    </>
  );
}
