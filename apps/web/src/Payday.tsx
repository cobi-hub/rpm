import { useState } from "react";
import type { LocalDate, Location, TipMethod } from "@rpm/core";
import { cents, demoPerson, demoRole, demoWeek, DEMO_ROLES, nightClosed, nightLeft, weekClosed, payrollText, type Act, type Demo, type DemoWeek } from "./demo.js";
import { clock, DAY, dayDate, hrs, shortDate, usd } from "./model.js";
import { SampleHero, Todo } from "./Sample.js";
import { Panel, Segmented } from "./ui.js";

type Tab = "close" | "night" | "week" | "rules";
const TABS: { id: Tab; label: string }[] = [{ id: "close", label: "Close" }, { id: "night", label: "Night" }, { id: "week", label: "Week" }, { id: "rules", label: "Tip rules" }];

/** Hours, tips and getting the week to payroll. */
export function Payday({ week, start, house, demo, act, setRules, say }: { week: LocalDate; /** A night to open on, 0 = Monday. */ start: number | null; house: Location; demo: Demo; act: Act; setRules: (d: Partial<Demo>, label: string) => void; say: (t: string) => void }) {
  const [tab, setTab] = useState<Tab>(start === null ? "close" : "night");
  const [day, setDay] = useState(start ?? 3);
  const [who, setWho] = useState<string | null>(null);
  const d = demoWeek(week, house, demo);
  const toNight = (n: number) => { setDay(n); setTab("night"); };
  return (
    <>
      <SampleHero title="Hours and tips" sub={`Week of ${shortDate(week)}`} needs="your time clock and POS are connected"><Segmented label="View" value={tab} options={TABS} onChange={setTab} /></SampleHero>
      <main className="wrap">
        {tab === "close" ? <Close {...{ d, demo, act, setWho, toNight, say }} /> : tab === "night" ? <Night {...{ d, day, setDay, setWho, demo, act }} /> : tab === "week" ? <Week {...{ d, setWho, toNight }} /> : <Rules demo={demo} setRules={setRules} />}
      </main>
      {who && <PersonWeek d={d} id={who} onClose={() => setWho(null)} />}
    </>
  );
}

function Issues({ list, demo, act }: { list: DemoWeek["issues"]; demo: Demo; act: Act }) {
  return <ul className="dues">{list.map((i) => {
    const picked = i.options.find((o) => o.value === demo.done?.[i.id]);
    const name = i.personId ? demoPerson(i.personId).name : null;
    return (
      <Todo key={i.id} title={name ? `${name}, ${i.title[0]!.toLowerCase()}${i.title.slice(1)}` : i.title} tag={dayDate(i.date)} body={i.seen} done={picked?.label} onUndo={() => act(i.id, null, "Reopened")}>
        {i.options.map((o, n) => <button key={o.value} className={n ? "link" : "secondary"} onClick={() => act(i.id, o.value, `${name ? `${name}: ` : ""}${o.label}`)}>{o.label}</button>)}
      </Todo>
    );
  })}</ul>;
}

function Close({ d, demo, act, setWho, toNight, say }: { d: DemoWeek; demo: Demo; act: Act; setWho: (id: string) => void; toNight: (n: number) => void; say: (t: string) => void }) {
  const id = `${d.week}:closed`;
  const closed = weekClosed(d, demo);
  const left = d.open.length;
  const copy = () => void navigator.clipboard.writeText(payrollText(d)).then(() => say("Copied. Paste it into a spreadsheet."), () => say("Copying isn't allowed here."));
  return (
    <>
      <div className="figures four">
        <div><span>Hours worked</span><b>{hrs(d.workedMinutes)}</b><small>{hrs(d.scheduledMinutes)} scheduled</small></div>
        <div><span>Wages</span><b>{usd(d.laborCents)}</b><small>Before taxes</small></div>
        <div><span>Overtime</span><b>{hrs(d.overtimeMinutes)}</b><small>hours</small></div>
        <div><span>Tips</span><b>{usd(d.nights.reduce((n, x) => n + x.cardCents + x.cashCents, 0))}</b><small>Card and cash</small></div>
      </div>
      <div className="nights" role="group" aria-label="Nights">{d.nights.map((n, i) => <button key={n.date} onClick={() => toNight(i)}><b>{DAY[i]}</b><small className={n.open ? "warn" : ""}>{n.open ? `${n.open} to check` : "Clear"}</small></button>)}</div>
      <div className="section-head"><h2>{closed ? "This week is closed" : left ? `${left} to clear before payroll` : "Everything is clear"}</h2></div>
      {!closed && <Issues list={d.issues} demo={demo} act={act} />}
      <div className="row">
        <button className="secondary" onClick={copy} disabled={left > 0}>Copy for payroll</button>
        {closed ? <button className="secondary" onClick={() => act(id, null, "Week reopened")}>Reopen the week</button> : <button className="primary" disabled={left > 0} onClick={() => act(id, "yes", "Week closed")}>Close the week</button>}
      </div>
      <p className="note">Closing doesn't send anything. No payroll company is connected yet.</p>
      <h2>Everyone this week</h2>
      <div className="scroll"><table className="sheet">
        <thead><tr><th scope="col">Name</th><th scope="col" className="num extra">Scheduled</th><th scope="col" className="num">Worked</th><th scope="col" className="num extra">Overtime</th><th scope="col" className="num">Wages</th><th scope="col" className="num">Tips</th></tr></thead>
        <tbody>{[...d.people].sort((a, b) => b.open - a.open).map((p) => (
          <tr key={p.id}><th scope="row"><button className="link" onClick={() => setWho(p.id)}>{demoPerson(p.id).name}</button>{p.open > 0 && <small className="warn">{p.open} to check</small>}</th><td className="num extra">{hrs(p.scheduled)}</td><td className="num">{hrs(p.worked)}</td><td className="num extra">{p.overtime ? hrs(p.overtime) : "–"}</td><td className="num">{cents(p.wagesCents)}</td><td className="num">{cents(p.tipsCents)}</td></tr>
        ))}</tbody>
      </table></div>
    </>
  );
}

function Night({ d, day, setDay, setWho, demo, act }: { d: DemoWeek; day: number; setDay: (n: number) => void; setWho: (id: string) => void; demo: Demo; act: Act }) {
  const n = d.nights[day]!;
  const id = `${n.date}:locked`;
  const locked = nightClosed(d, demo, n.date);
  const issues = d.issues.filter((i) => i.date === n.date && !i.id.includes(":ot-"));
  const left = nightLeft(d, n.date).length;
  const weights = n.shares.reduce((s, x) => s + x.weight, 0);
  const total = n.cardCents + n.cashCents;
  return (
    <>
      <div className="nights" role="group" aria-label="Night">{d.nights.map((x, i) => <button key={x.date} aria-pressed={i === day} onClick={() => setDay(i)}><b>{DAY[i]}</b><small>{shortDate(x.date)}</small></button>)}</div>
      <div className="figures four">
        <div><span>Pool</span><b>{cents(total)}</b><small>{dayDate(n.date)}</small></div>
        <div><span>Card tips</span><b>{cents(n.cardCents)}</b><small>From the register</small></div>
        <div><span>Cash tips</span><b>{cents(n.cashCents)}</b><small>Declared</small></div>
        <div><span>{demo.method === "hours" ? "An hour" : "A point"}</span><b>{cents(demo.method === "points" ? total / weights : (total * 60) / weights)}</b><small>{demo.method === "hours" ? "for everyone" : demo.method === "points" ? "for the night" : "for each hour worked"}</small></div>
      </div>
      {issues.length > 0 && <Issues list={issues} demo={demo} act={act} />}
      <div className="scroll"><table className="sheet">
        <thead><tr><th scope="col">Name</th><th scope="col" className="num">Points</th><th scope="col" className="num">Hours</th><th scope="col" className="num extra">Card</th><th scope="col" className="num extra">Cash</th><th scope="col" className="num">Total</th></tr></thead>
        <tbody>{n.shares.map((s) => <tr key={s.employeeId}><th scope="row"><button className="link" onClick={() => setWho(s.employeeId)}>{demoPerson(s.employeeId).name}</button><small>{demoRole(s.roleId)}</small></th><td className="num">{demo.method === "hours" ? "–" : s.points}</td><td className="num">{hrs(s.minutes)}</td><td className="num extra">{cents(s.ccCents)}</td><td className="num extra">{cents(s.cashCents)}</td><td className="num"><b>{cents(s.totalCents)}</b></td></tr>)}</tbody>
        <tfoot><tr><th scope="row">Total</th><td /><td className="num">{hrs(n.shares.reduce((m, s) => m + s.minutes, 0))}</td><td className="num extra">{cents(n.cardCents)}</td><td className="num extra">{cents(n.cashCents)}</td><td className="num"><b>{cents(total)}</b></td></tr></tfoot>
      </table></div>
      <div className="row">{locked ? <><span className="state">Locked</span>{!weekClosed(d, demo) && <button className="secondary" onClick={() => act(id, null, "Night reopened")}>Reopen</button>}</> : <button className="primary" disabled={left > 0} onClick={() => act(id, "yes", `${dayDate(n.date)} locked`)}>{left ? `Clear ${left} first` : "Approve and lock the night"}</button>}</div>
      <p className="note">Staff will see the pool and their own share, never anyone else's.</p>
    </>
  );
}

function Week({ d, setWho, toNight }: { d: DemoWeek; setWho: (id: string) => void; toNight: (n: number) => void }) {
  return (
    <>
      <h2>Tips by person, by day</h2>
      <div className="scroll"><table className="sheet">
        <thead><tr><th scope="col">Name</th>{DAY.map((x, i) => <th key={x} scope="col" className="num"><button className="link" onClick={() => toNight(i)}>{x}</button></th>)}<th scope="col" className="num">Week</th></tr></thead>
        <tbody>{d.people.map((p) => (
          <tr key={p.id}><th scope="row"><button className="link" onClick={() => setWho(p.id)}>{demoPerson(p.id).name}</button><small>{demoRole(demoPerson(p.id).roles[0]!.roleId)}</small></th>
            {d.nights.map((n) => {
              const share = n.shares.find((s) => s.employeeId === p.id);
              const missed = !share && d.punches.some((x) => x.personId === p.id && x.date === n.date);
              return <td key={n.date} className={`num ${missed ? "bad" : ""}`}>{share ? cents(share.totalCents) : missed ? "Missing" : "–"}</td>;
            })}
            <td className="num"><b>{cents(p.tipsCents)}</b></td></tr>
        ))}</tbody>
        <tfoot><tr><th scope="row">Pool</th>{d.nights.map((n) => <td key={n.date} className="num">{cents(n.cardCents + n.cashCents)}</td>)}<td className="num"><b>{cents(d.nights.reduce((s, n) => s + n.cardCents + n.cashCents, 0))}</b></td></tr></tfoot>
      </table></div>
    </>
  );
}

const METHODS: { id: TipMethod; label: string; sub: string }[] = [
  { id: "points_x_hours", label: "Points and hours", sub: "A captain earns more an hour than a host, and a long shift more than a short one." },
  { id: "hours", label: "Hours only", sub: "Everyone earns the same for each hour." },
  { id: "points", label: "Points only", sub: "Each position gets its points for the night, however long the shift." },
];
function Rules({ demo, setRules }: { demo: Demo; setRules: (d: Partial<Demo>, label: string) => void }) {
  const method = demo.method ?? "points_x_hours";
  const pts = (id: string) => demo.points?.[id] ?? DEMO_ROLES.find((r) => r.id === id)!.tipPoints;
  const set = (id: string, n: number) => setRules({ points: { ...demo.points, [id]: n } }, `${demoRole(id)}: ${n} ${n === 1 ? "point" : "points"}`);
  return (
    <div className="narrow-in">
      <h2>How the pool is split</h2>
      <div className="options">{METHODS.map((m) => <button key={m.id} aria-pressed={m.id === method} onClick={() => setRules({ method: m.id }, m.label)}><b>{m.label}</b><small>{m.sub}</small></button>)}</div>
      {method !== "hours" && <><h2>Points</h2><ul className="dues">{DEMO_ROLES.map((r) => (
        <li key={r.id} className="due"><b>{r.name}</b><div className="stepper"><button aria-label={`One less for ${r.name}`} disabled={pts(r.id) <= 1} onClick={() => set(r.id, pts(r.id) - 1)}>−</button><b>{pts(r.id)}</b><button aria-label={`One more for ${r.name}`} disabled={pts(r.id) >= 20} onClick={() => set(r.id, pts(r.id) + 1)}>+</button></div></li>
      ))}</ul></>}
      <p className="note">Managers and owners are never in the pool. Before you change this for real, tell your staff and check with Jen what notice your state needs.</p>
    </div>
  );
}

function PersonWeek({ d, id, onClose }: { d: DemoWeek; id: string; onClose: () => void }) {
  const p = d.people.find((x) => x.id === id)!;
  const who = demoPerson(id);
  const rate = p.worked ? (p.tipsCents * 60) / p.worked : 0;
  return (
    <div className="over"><Panel title={who.name} sub={`${demoRole(who.roles[0]!.roleId)}, week of ${shortDate(d.week)}. Sample.`} onClose={onClose}>
      <dl className="facts">
        <div><dt>Wages</dt><dd>{cents(p.wagesCents)}<small>{hrs(p.worked)} hours{p.overtime > 0 && `, ${hrs(p.overtime)} overtime`}</small></dd></div>
        <div><dt>Tips</dt><dd>{cents(p.tipsCents)}<small>{cents(rate)} an hour</small></dd></div>
        <div><dt>Total</dt><dd>{cents(p.wagesCents + p.tipsCents)}</dd></div>
      </dl>
      <h3>Day by day</h3>
      <dl className="facts">{d.nights.map((n) => {
        const mine = d.punches.filter((x) => x.personId === id && x.date === n.date);
        const share = n.shares.find((s) => s.employeeId === id);
        return <div key={n.date}><dt>{dayDate(n.date)}</dt><dd>{mine.length ? <>{share ? cents(share.totalCents) : <span className="bad">No tips</span>}<small>{mine.map((x) => `${clock(x.start.slice(11, 16))} to ${x.end ? clock(x.end.slice(11, 16)) : "no clock-out"}`).join(", ")}</small></> : "Off"}</dd></div>;
      })}</dl>
    </Panel></div>
  );
}
