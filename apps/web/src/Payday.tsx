import { useState } from "react";
import type { LocalDate, Location, TipMethod } from "@rpm/core";
import { TIP_OUT_PCT, cents, demoPerson, demoRole, demoWeek, DEMO_ROLES, nightClosed, nightLeft, weekClosed, payrollText, byPosition, askCounsel, chargeIsWages, notChecked, clockOut, type Act, type Demo, type DemoWeek, type Issue } from "./demo.js";
import { clock, DAY, dayDate, hrs, shortDate, usd } from "./model.js";
import { SampleHero, Todo } from "./Sample.js";
import { Panel, Segmented, Switch } from "./ui.js";

type Tab = "close" | "night" | "week" | "rules";
const TABS: { id: Tab; label: string }[] = [{ id: "close", label: "Open to approve" }, { id: "night", label: "Night" }, { id: "week", label: "Week" }, { id: "rules", label: "Tip rules" }];

/** Hours, tips and getting the week to payroll. */
export function Payday({ week, start, house, demo, act, setRules, say }: { week: LocalDate; /** A night to open on, 0 = Monday. */ start: number | null; house: Location; demo: Demo; act: Act; setRules: (d: Partial<Demo>, label: string) => void; say: (t: string) => void }) {
  const [tab, setTab] = useState<Tab>(start === null ? "close" : "night");
  const [day, setDay] = useState(start ?? 3);
  const [who, setWho] = useState<string | null>(null);
  const [fixing, setFixing] = useState<Issue | null>(null);
  const d = demoWeek(week, house, demo);
  const toNight = (n: number) => { setDay(n); setTab("night"); };
  return (
    <>
      <SampleHero title="Hours and tips" sub={`Week of ${shortDate(week)}`} needs="the time clock and your POS are connected"><Segmented label="View" value={tab} options={TABS.map((x) => (x.id === "close" ? { ...x, alert: d.open.length } : x))} onChange={setTab} /></SampleHero>
      <main className="wrap">
        {tab === "close" ? <Close {...{ d, house, demo, act, setWho, toNight, say, fix: setFixing }} /> : tab === "night" ? <Night {...{ d, day, setDay, setWho, demo, act, fix: setFixing }} /> : tab === "week" ? <Week {...{ d, demo, setWho, toNight }} /> : <Rules demo={demo} house={house} setRules={setRules} />}
      </main>
      {fixing ? <Fix key={fixing.id} issue={fixing} now={d} after={(v) => demoWeek(week, house, { ...demo, done: { ...demo.done, [fixing.id]: v } })} onClose={() => setFixing(null)} save={(v, label) => { act(fixing.id, v, label); setFixing(null); }} />
        : who && <PersonWeek d={d} id={who} onClose={() => setWho(null)} fix={setFixing} />}
    </>
  );
}

const timeOf = (value: string) => (/^\d{4}$/.test(value) ? clock(`${value.slice(0, 2)}:${value.slice(2)}`) : null);
/** What was answered, in words. */
const answerOf = (i: Issue, value: string | undefined) => (value === undefined ? undefined : i.options.find((o) => o.value === value)?.label ?? `Clock out at ${timeOf(value)}`);

/** Asks what happened, shows what the answer changes, then saves it. */
function Fix({ issue: i, now, after, save, onClose }: { issue: Issue; now: DemoWeek; after: (value: string) => DemoWeek; save: (value: string, label: string) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [time, setTime] = useState("");
  const name = i.personId ? demoPerson(i.personId).name : null;
  const typed = picked === "time";
  const moment = typed && time ? clockOut(i.date, time) : null;
  const wrongTime = !!moment && moment <= i.timeAfter!;
  const value = typed ? (moment && !wrongTime ? time.replace(":", "") : null) : picked;
  const changes = (() => {
    if (!value || !i.personId) return null;
    const of = (d: DemoWeek) => d.people.find((p) => p.id === i.personId)!;
    const [a, b, next] = [of(now), of(after(value)), after(value)];
    const pay = b.wagesCents - a.wagesCents;
    const tips = b.tipsCents - a.tipsCents;
    const by = (n: number) => (n > 0 ? `+${cents(n)}` : n < 0 ? `−${cents(-n)}` : "No change");
    return [["Wages", by(pay)], ["Tips", by(tips)], ["Hours this week", hrs(of(next).worked)]] as const;
  })();
  return (
    <div className="over"><Panel title={i.ask ?? i.title} sub={`${name ? `${name}, ` : ""}${dayDate(i.date)}. Sample.`} onClose={onClose} foot={<button className="primary" disabled={!value} onClick={() => save(value!, `${name ? `${name}: ` : ""}${answerOf(i, value!)}`)}>Fix it</button>}>
      <p className="bad fix-what">{i.title}</p>
      <p>{i.seen}</p>
      <div className="options">
        {i.options.map((o, n) => <button key={o.value} aria-pressed={picked === o.value} onClick={() => setPicked(o.value)}><b>{o.label}</b>{n === 0 && i.timeAfter && <small>Suggested from what we saw</small>}</button>)}
        {i.timeAfter && <button aria-pressed={typed} onClick={() => setPicked("time")}><b>A different time</b></button>}
      </div>
      {typed && <label className="field">Clocked out at<input type="time" autoFocus value={time} onChange={(e) => setTime(e.target.value)} />{wrongTime && <small className="bad">That's before the shift started.</small>}</label>}
      {changes && <><h3>What this changes{name && ` for ${name}`}</h3><dl className="facts">{changes.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></>}
    </Panel></div>
  );
}

function Issues({ list, demo, act, fix }: { list: DemoWeek["issues"]; demo: Demo; act: Act; fix: (i: Issue) => void }) {
  return <ul className="dues">{list.map((i) => {
    const name = i.personId ? demoPerson(i.personId).name : null;
    return (
      <Todo key={i.id} title={name ? `${name}, ${i.title[0]!.toLowerCase()}${i.title.slice(1)}` : i.title} tag={dayDate(i.date)} body={i.seen} wrong={!!i.ask} done={answerOf(i, demo.done?.[i.id])} onUndo={() => act(i.id, null, "Reopened")}>
        {i.ask ? <button className="primary" aria-label={`Fix ${name ? `${name}, ` : ""}${i.title.toLowerCase()}`} onClick={() => fix(i)}>Fix</button> : i.options.map((o, n) => <button key={o.value} className={n ? "link" : "secondary"} onClick={() => act(i.id, o.value, `${name ? `${name}: ` : ""}${o.label}`)}>{o.label}</button>)}
      </Todo>
    );
  })}</ul>;
}

function Close({ d, house, demo, act, setWho, toNight, say, fix }: { fix: (i: Issue) => void; d: DemoWeek; house: Location; demo: Demo; act: Act; setWho: (id: string) => void; toNight: (n: number) => void; say: (t: string) => void }) {
  const id = `${d.week}:closed`;
  const closed = weekClosed(d, demo);
  const left = d.open.length;
  const copy = () => void navigator.clipboard.writeText(payrollText(d)).then(() => say("Copied. Paste it into a spreadsheet."), () => say("Copying isn't allowed here."));
  return (
    <>
      <div className="figures four">
        <div><span>Overtime</span><b>{hrs(d.overtimeMinutes)} <i>{d.overtimeMinutes === 60 ? "hour" : "hours"}</i></b><small>{cents(d.overtimeCents)} extra{chargeIsWages(house) || !d.overtimeMinutes ? "" : `, ${hrs(d.overtimeMinutes - d.doubleMinutes)} at 1.5x, ${hrs(d.doubleMinutes)} at 2x`}</small></div>
        <div><span>{d.extraName}</span><b>{d.extraDays} <i>{d.extraDays === 1 ? "day" : "days"}</i></b><small>{cents(d.extraCents)} extra</small></div>
        <div><span>Wages</span><b>{usd(d.laborCents)}</b><small>{hrs(d.workedMinutes)} hours, {hrs(d.scheduledMinutes)} scheduled</small></div>
        <div><span>Tips</span><b>{usd(d.nights.reduce((n, x) => n + x.cardCents + x.cashCents, 0))}</b><small>Card and cash</small></div>
      </div>
      <div className="nights" role="group" aria-label="Nights">{d.nights.map((n, i) => <button key={n.date} onClick={() => toNight(i)}><b>{DAY[i]}</b><small className={n.open ? "warn" : ""}>{n.open ? `${n.open} to check` : "Clear"}</small></button>)}</div>
      <div className="section-head"><h2>{closed ? "This week is closed" : left ? `${left} to clear before payroll` : "Nothing left to clear"}</h2></div>
      {!closed && <Issues list={d.issues} demo={demo} act={act} fix={fix} />}
      <div className="row">
        <button className="secondary" onClick={copy} disabled={left > 0}>Copy for payroll</button>
        {closed ? <button className="secondary" onClick={() => act(id, null, "Week reopened")}>Reopen the week</button> : <button className="primary" disabled={left > 0} onClick={() => act(id, "yes", "Week closed")}>Close the week</button>}
      </div>
      <p className="note">Closing doesn't send anything. No payroll company is connected yet.</p>
      <details className="how"><summary>Not checked yet</summary><p>{notChecked(house).join(". ")}. These need the time clock, so check them yourself for now.</p></details>
      <h2>Everyone this week</h2>
      <div className="scroll"><table className="sheet">
        <thead><tr><th scope="col">Name</th><th scope="col" className="num extra">Scheduled</th><th scope="col" className="num">Worked</th><th scope="col" className="num extra">Overtime</th><th scope="col" className="num extra">{d.extraName}</th><th scope="col" className="num">Wages</th><th scope="col" className="num">Tips</th></tr></thead>
        <tbody>{[...d.people].sort((a, b) => b.open - a.open).map((p) => (
          <tr key={p.id}><th scope="row"><button className="link" onClick={() => setWho(p.id)}>{demoPerson(p.id).name}</button>{p.open > 0 && <small className="warn">{p.open} to check</small>}</th><td className="num extra">{hrs(p.scheduled)}</td><td className="num">{hrs(p.worked)}</td><td className="num extra">{p.overtime ? hrs(p.overtime) : "–"}</td><td className="num extra">{p.extraDays ? `${p.extraDays} ${p.extraDays === 1 ? "day" : "days"}` : "–"}</td><td className="num">{cents(p.wagesCents)}</td><td className="num">{cents(p.tipsCents)}</td></tr>
        ))}</tbody>
      </table></div>
    </>
  );
}

function Night({ d, day, setDay, setWho, demo, act, fix }: { fix: (i: Issue) => void; d: DemoWeek; day: number; setDay: (n: number) => void; setWho: (id: string) => void; demo: Demo; act: Act }) {
  const n = d.nights[day]!;
  const id = `${n.date}:locked`;
  const locked = nightClosed(d, demo, n.date);
  const issues = d.issues.filter((i) => i.date === n.date && !i.id.includes(":ot-"));
  const left = nightLeft(d, n.date).length;
  const total = n.cardCents + n.cashCents;
  const points = !demo.direct && demo.method !== "hours";
  return (
    <>
      <div className="nights" role="group" aria-label="Night">{d.nights.map((x, i) => <button key={x.date} aria-pressed={i === day} onClick={() => setDay(i)}><b>{DAY[i]}</b><small>{shortDate(x.date)}</small></button>)}</div>
      <div className="figures three">
        <div><span>{demo.direct ? "All tips" : "Pool"}</span><b>{cents(total)}</b><small>{dayDate(n.date)}</small></div>
        <div><span>Card tips</span><b>{cents(n.cardCents)}</b><small>From the register</small></div>
        <div><span>Cash tips</span><b>{cents(n.cashCents)}</b><small>Declared</small></div>
      </div>
      {n.chargeCents > 0 && <p className="note"><b>{cents(n.chargeCents)} party service charge</b> is paid as wages to the people who worked it, so it isn't in the tips.</p>}
      {n.pools.length > 0 && <dl className="facts pools">{n.pools.map((p) => <div key={p.name}><dt>{p.name} pool<small>{p.people} {p.people === 1 ? "person" : "people"}</small></dt><dd>{cents(p.cents)}</dd></div>)}</dl>}
      {issues.length > 0 && <Issues list={issues} demo={demo} act={act} fix={fix} />}
      <div className="scroll"><table className="sheet">
        <thead><tr><th scope="col">Name</th>{points && <th scope="col" className="num">Points</th>}<th scope="col" className="num">Hours</th><th scope="col" className="num extra">Card</th><th scope="col" className="num extra">Cash</th><th scope="col" className="num">Total</th></tr></thead>
        <tbody>{n.shares.map((s) => <tr key={s.employeeId}><th scope="row"><button className="link" onClick={() => setWho(s.employeeId)}>{demoPerson(s.employeeId).name}</button><small>{demoRole(s.roleId)}</small></th>{points && <td className="num">{s.points}</td>}<td className="num">{hrs(s.minutes)}</td><td className="num extra">{cents(s.ccCents)}</td><td className="num extra">{cents(s.cashCents)}</td><td className="num"><b>{cents(s.totalCents)}</b></td></tr>)}</tbody>
        <tfoot><tr><th scope="row">Total</th>{points && <td />}<td className="num">{hrs(n.shares.reduce((m, s) => m + s.minutes, 0))}</td><td className="num extra">{cents(n.cardCents)}</td><td className="num extra">{cents(n.cashCents)}</td><td className="num"><b>{cents(total)}</b></td></tr></tfoot>
      </table></div>
      <div className="row">{locked ? <><span className="state">Locked</span>{!weekClosed(d, demo) && <button className="secondary" onClick={() => act(id, null, "Night reopened")}>Reopen</button>}</> : <button className="primary" disabled={left > 0} onClick={() => act(id, "yes", `${dayDate(n.date)} locked`)}>{left ? `Clear ${left} first` : "Approve and lock the night"}</button>}</div>
      <p className="note">{demo.direct ? "Staff will see their own tips, never anyone else's." : "Staff will see the pool and their own share, never anyone else's."}</p>
    </>
  );
}

/** An average is only ever "about", so to the nearest $10. */
const about = (c: number) => usd(Math.round(c / 1000) * 1000);

function Week({ d, demo, setWho, toNight }: { demo: Demo; d: DemoWeek; setWho: (id: string) => void; toNight: (n: number) => void }) {
  const positions = byPosition(d);
  const sum = (f: (r: (typeof positions)[number]) => number) => positions.reduce((n, r) => n + f(r), 0);
  return (
    <>
      <h2>Tips by person, by day</h2>
      <div className="scroll"><table className="sheet">
        <thead><tr><th scope="col">Name</th>{DAY.map((x, i) => <th key={x} scope="col" className="num"><button className="link" onClick={() => toNight(i)}>{x}</button></th>)}<th scope="col" className="num">Week</th></tr></thead>
        <tbody>{d.people.map((p) => (
          <tr key={p.id}><th scope="row"><button className="link" onClick={() => setWho(p.id)}>{demoPerson(p.id).name}</button><small>{demoRole(demoPerson(p.id).roles[0]!.roleId)}</small></th>
            {d.nights.map((n) => {
              const share = n.shares.find((s) => s.employeeId === p.id);
              const missed = !share && !d.outOfPool.has(p.id) && d.punches.some((x) => x.personId === p.id && x.date === n.date);
              return <td key={n.date} className={`num ${missed ? "bad" : ""}`}>{share ? (share.totalCents ? cents(share.totalCents) : "–") : missed ? "Missing" : "–"}</td>;
            })}
            <td className="num"><b>{cents(p.tipsCents)}</b></td></tr>
        ))}</tbody>
        <tfoot><tr><th scope="row">{demo.direct ? "Total" : "Pool"}</th>{d.nights.map((n) => <td key={n.date} className="num">{cents(n.cardCents + n.cashCents)}</td>)}<td className="num"><b>{cents(d.nights.reduce((s, n) => s + n.cardCents + n.cashCents, 0))}</b></td></tr></tfoot>
      </table></div>
      <h2>Totals by position</h2>
      <div className="scroll"><table className="sheet">
        <thead><tr><th scope="col">Position</th><th scope="col" className="num extra">Hours</th><th scope="col" className="num">Wages</th><th scope="col" className="num">Tips</th><th scope="col" className="num">Total</th></tr></thead>
        <tbody>{positions.map((r) => <tr key={r.id}><th scope="row">{r.name}<small>{r.count} {r.count === 1 ? "person" : "people"}</small></th><td className="num extra">{hrs(r.minutes)}</td><td className="num">{usd(r.wagesCents)}</td><td className="num">{usd(r.tipsCents)}</td><td className="num"><b>{usd(r.wagesCents + r.tipsCents)}</b></td></tr>)}</tbody>
        <tfoot><tr><th scope="row">Everyone</th><td className="num extra">{hrs(d.workedMinutes)}</td><td className="num">{usd(d.laborCents)}</td><td className="num">{usd(sum((r) => r.tipsCents))}</td><td className="num"><b>{usd(sum((r) => r.wagesCents + r.tipsCents))}</b></td></tr></tfoot>
      </table></div>
      <h2>What people make in tips</h2>
      <p className="note">For when someone you're hiring asks. Each position's tips for the week, divided by the hours it worked, times 40. Wages are on top.</p>
      <ul className="dues makes">{positions.filter((r) => r.fullTips > 0).map((r) => <li key={r.id} className="due"><div><b>A {r.name.toLowerCase()} who works 5 days, 40 hours</b><p>{usd(r.tipsCents)} in tips over {hrs(r.minutes)} hours</p></div><span className="makes-sum">about <b>{about(r.fullTips)}</b> in tips</span></li>)}</ul>
    </>
  );
}

const METHODS: { id: TipMethod; label: string; sub: string }[] = [
  { id: "points_x_hours", label: "Points and hours", sub: "A captain earns more an hour than a host, and a long shift more than a short one." },
  { id: "hours", label: "Hours only", sub: "Everyone earns the same for each hour." },
  { id: "points", label: "Points only", sub: "Each position gets its points for the night, however long the shift." },
];
function Rules({ demo, house, setRules }: { demo: Demo; house: Location; setRules: (d: Partial<Demo>, label: string) => void }) {
  const method = demo.method ?? "points_x_hours";
  const pct = demo.tipOutPct ?? TIP_OUT_PCT;
  const pts = (id: string) => demo.points?.[id] ?? DEMO_ROLES.find((r) => r.id === id)!.tipPoints;
  const set = (id: string, n: number) => setRules({ points: { ...demo.points, [id]: n } }, `${demoRole(id)}: ${n} ${n === 1 ? "point" : "points"}`);
  return (
    <div className="narrow-in">
      <Switch label="Pool tips" note={demo.direct ? "Off. Everyone keeps the tips from their own checks." : "On. Tips go into one pool and are shared out."} on={!demo.direct} onChange={(on) => setRules({ direct: !on }, on ? "Tips are pooled" : "Everyone keeps their own tips")} />
      {demo.direct ? <>
        <Switch label="Tip out runners and hosts" note={demo.tipOut ? `On. People who take checks give ${pct}% of their tips to those who don't, shared by hours.` : "Off. People who don't take checks, like runners and hosts, get no tips."} on={!!demo.tipOut} onChange={(tipOut) => setRules({ tipOut }, tipOut ? "Runners and hosts are tipped out" : "No tipping out")} />
        {demo.tipOut && <ul className="dues"><li className="due"><b>Share of each person's tips</b><div className="stepper"><button aria-label="One percent less" disabled={pct <= 1} onClick={() => setRules({ tipOutPct: pct - 1 }, `Tip out ${pct - 1}%`)}>−</button><b>{pct}%</b><button aria-label="One percent more" disabled={pct >= 40} onClick={() => setRules({ tipOutPct: pct + 1 }, `Tip out ${pct + 1}%`)}>+</button></div></li></ul>}
      </> : <>
      {chargeIsWages(house) ? <p className="note"><b>Private parties:</b> New York counts a party's service charge as wages. It goes to the people who worked it and raises their overtime rate.</p> : <Switch label="Private parties have their own pool" note={demo.events ? "On. A party's service charge goes only to the people who worked it. See Thursday." : "Off. A party's service charge goes into the night's pool."} on={!!demo.events} onChange={(events) => setRules({ events }, events ? "Private parties are separate" : "Private parties join the pool")} />}
      <Switch label="Lunch and dinner are separate" note={demo.meals ? "On. Each meal's tips go to the people who worked it. See Saturday." : "Off. The whole day is one pool."} on={!!demo.meals} onChange={(meals) => setRules({ meals }, meals ? "Lunch and dinner are separate" : "One pool for the day")} />
      <h2>How the pool is split</h2>
      <div className="options">{METHODS.map((m) => <button key={m.id} aria-pressed={m.id === method} onClick={() => setRules({ method: m.id }, m.label)}><b>{m.label}</b><small>{m.sub}</small></button>)}</div>
      {method !== "hours" && <><h2>Points</h2><ul className="dues">{DEMO_ROLES.map((r) => (
        <li key={r.id} className="due"><b>{r.name}{askCounsel(r.id, house) && <small className="warn">Ask your lawyer before they share</small>}</b><div className="stepper"><button aria-label={`One less for ${r.name}`} disabled={pts(r.id) <= 1} onClick={() => set(r.id, pts(r.id) - 1)}>−</button><b>{pts(r.id)}</b><button aria-label={`One more for ${r.name}`} disabled={pts(r.id) >= 20} onClick={() => set(r.id, pts(r.id) + 1)}>+</button></div></li>
      ))}</ul></>}
      </>}
      <p className="note">{demo.direct ? "" : "Managers and owners can't share in the pool. "}Before you change this for real, tell your staff and check with Jen what notice your state needs.</p>
    </div>
  );
}

function PersonWeek({ d, id, onClose, fix }: { fix: (i: Issue) => void; d: DemoWeek; id: string; onClose: () => void }) {
  const p = d.people.find((x) => x.id === id)!;
  const who = demoPerson(id);
  const rate = p.worked ? (p.tipsCents * 60) / p.worked : 0;
  return (
    <div className="over"><Panel title={who.name} sub={`${demoRole(who.roles[0]!.roleId)}, week of ${shortDate(d.week)}. Sample.`} onClose={onClose}>
      <dl className="facts">
        <div><dt>Wages</dt><dd>{cents(p.wagesCents)}<small>{hrs(p.worked)} hours</small></dd></div>
        {p.overtime > 0 && <div><dt>Overtime</dt><dd>{hrs(p.overtime)} hours<small>{cents(p.overtimeCents)} extra, in wages</small></dd></div>}
        {p.extraDays > 0 && <div><dt>{d.extraName}</dt><dd>{p.extraDays} {p.extraDays === 1 ? "day" : "days"}<small>{cents(p.extraCents)} extra, in wages</small></dd></div>}
        {p.chargeCents > 0 && <div><dt>Party service charge</dt><dd>{cents(p.chargeCents)}<small>In wages</small></dd></div>}
        <div><dt>Tips</dt><dd>{cents(p.tipsCents)}<small>{cents(rate)} an hour</small></dd></div>
        <div><dt>Total</dt><dd>{cents(p.wagesCents + p.tipsCents)}</dd></div>
      </dl>
      <h3>Day by day</h3>
      <dl className="facts">{d.nights.map((n) => {
        const mine = d.punches.filter((x) => x.personId === id && x.date === n.date);
        const share = n.shares.find((s) => s.employeeId === id);
        const wrong = d.open.filter((i) => i.ask && i.personId === id && i.date === n.date);
        return <div key={n.date}><dt>{dayDate(n.date)}</dt><dd>{mine.length ? <>{share ? cents(share.totalCents) : d.outOfPool.has(id) ? "Not in the pool" : <span className="bad">No tips</span>}<small>{mine.map((x, k) => <span key={x.id} className={x.end ? "" : "bad"}>{k > 0 && ", "}{clock(x.start.slice(11, 16))} to {x.end ? clock(x.end.slice(11, 16)) : "no clock-out"}</span>)}</small>{wrong.map((i) => <span key={i.id} className="day-fix">{mine.every((x) => x.end) && share && <small className="bad">{i.title}</small>}<button className="secondary" aria-label={`Fix ${i.title.toLowerCase()}`} onClick={() => fix(i)}>Fix</button></span>)}</> : "Off"}</dd></div>;
      })}</dl>
    </Panel></div>
  );
}
