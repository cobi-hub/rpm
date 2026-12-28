import type { Act, Demo } from "./demo.js";
import { usd } from "./model.js";
import { SampleHero, Todo } from "./Sample.js";

const MOVES = [
  { id: "late", title: "Sam L. hasn't clocked in", tag: "Due 7:50 pm", body: "No punch 20 minutes after the start.", action: "Send a text", saves: 0 },
  { id: "cut", title: "Cut one runner and one captain at 9:30", tag: "Saves $96", body: "The second seating is 30 covers light.", action: "Plan the cut", saves: 9_600 },
  { id: "ot", title: "Send Jordan P. home first", tag: "Saves $42", body: "Jordan reaches overtime at 10:15 pm.", action: "Add to the cut", saves: 4_200 },
];
const LABOR = 222_900;
const SALES = 995_000;
export function Tonight({ demo, act }: { demo: Demo; act: Act }) {
  const got = (id: string) => demo.done?.[`tonight:${id}`];
  const saved = MOVES.reduce((n, m) => n + (got(m.id) ? m.saves : 0), 0);
  const row = (label: string, plan: string, now: string, warn = false) => <tr><th scope="row">{label}</th><td className="num">{plan}</td><td className={`num ${warn ? "bad" : ""}`}><b>{now}</b></td></tr>;
  return (
    <>
      <SampleHero title="Tonight" sub="Thursday, 8:12 pm" needs="your POS and the time clock are connected" />
      <main className="wrap narrow-in">
        <table className="sheet versus"><thead><tr><th scope="col" /><th scope="col" className="num">Planned</th><th scope="col" className="num">So far</th></tr></thead><tbody>
          {row("Covers", "140", "96")}
          {row("Sales", usd(1_480_000), usd(SALES))}
          {row("Staff in", "17", "16", !got("late"))}
          {row("Labor", "20.0%", `${((LABOR / SALES) * 100).toFixed(1)}%`, true)}
        </tbody></table>
        <div className="section-head"><h2>What to do now</h2>{saved > 0 && <b className="sum">{usd(saved)}<small> saved tonight</small></b>}</div>
        <ul className="dues">{MOVES.map((m) => (
          <Todo key={m.id} title={m.title} tag={m.tag} body={m.body} done={got(m.id)} onUndo={() => act(`tonight:${m.id}`, null, "Taken back")}><button className="secondary" onClick={() => act(`tonight:${m.id}`, "Done", `${m.title}. Sample, no text was sent`)}>{m.action}</button></Todo>
        ))}</ul>
        <p className="note">Some places owe extra pay when a shift is cut short. The app will check that before it texts anyone.</p>
      </main>
    </>
  );
}
