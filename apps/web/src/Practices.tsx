import { diagnose, practicesFor } from "./practices.js";
import { shortDate, usd, type WeekView } from "./model.js";
import { useAccess } from "./Access.js";
import type { Screen } from "./intents.js";
import { Panel } from "./ui.js";

export function Practices({ screen, view, go, onClose }: { screen: Screen; view: WeekView; go: () => void; onClose: () => void }) {
  const seePay = useAccess().can("seePay");
  const found = diagnose(view, seePay);
  const total = found.reduce((n, f) => n + f.costCents, 0);
  return (
    <div className="over"><Panel title="Best practices" sub="Ideas you can use today" onClose={onClose}>
      {view.week.shifts.length > 0 && <section className="diagnosis">
        <h3>{found.length ? "What's causing your overtime" : "Overtime"}</h3>
        <p className="note">{found.length ? `Week of ${shortDate(view.ctx.weekStart)}${seePay ? `, ${usd(total)} extra` : ""}` : `None in the week of ${shortDate(view.ctx.weekStart)}.`}</p>
        {found.map((f) => <div className="finding" key={f.who}><b>{f.who}{seePay && <span>{usd(f.costCents)}</span>}</b><p>{f.why.join(" ")}</p><p><strong>Try this.</strong> {f.todo}</p></div>)}
        {found.length > 0 && screen !== "schedule" && <button className="secondary" onClick={go}>Open the schedule</button>}
      </section>}
      <ul className="ideas">{practicesFor(screen).map((p) => (
        <li key={p.id}><details><summary><span><b>{p.title}</b><small>{p.why}</small></span></summary><ol>{p.how.map((h) => <li key={h}>{h}</li>)}</ol></details></li>
      ))}</ul>
    </Panel></div>
  );
}
