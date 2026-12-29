import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { addDays, dateOf, weekdayOf, type LaborTemplate, type LocalDate, type Location, type StaffMember } from "@rpm/core";
import type { Act, Demo } from "./demo.js";
import { Device } from "./Device.js";
import { Apply, Onboard, type Place } from "./HireSide.js";
import { STAGES, STORY, TURN, checkBy, firstDays, hiresIn, payOf, slotsFrom, stageOf, trialDays, type Hire, type Offer } from "./hire.js";
import { DAY, clock, dayDate, roleName } from "./model.js";
import { ALL_ROLES } from "./positions.js";
import { SampleHero, Todo } from "./Sample.js";
import { NewHirePhone, type NewHire } from "./StaffApp.js";
import { Icon } from "./ui.js";
import { WORDS } from "./words/index.js";

const OPENINGS = [{ id: "runner", name: "Runner", count: 2, hours: 32, by: "in 2 weeks", pay: 21, near: 23, offer: 22.5 }, { id: "bartender", name: "Bartender", count: 1, hours: 30, by: "in 3 weeks", pay: 30, near: 28, offer: 30 }];
/** In New York a tipped position is offered at the tipped wage, as in the wireframes. */
const openingsIn = (house: Location, today: LocalDate) => OPENINGS.map((o) => { const { least, credit } = payOf(house, tippedJob(o.id), today, 0); return o.id === "runner" && credit > 0 ? { ...o, pay: least / 100, near: least / 100, offer: least / 100 } : o; });
const JOBS = OPENINGS.map((o) => o.id);
const first = (h: Hire) => h.name.split(" ")[0]!;
const when = (at: string) => `${dayDate(at.slice(0, 10) as LocalDate)}, ${clock(at)}`;
const tippedJob = (id: string) => ALL_ROLES.find((r) => r.id === id)?.tipEligible ?? true;
const time = (months: number) => WORDS.en.apply.years(Math.floor(months / 12), months % 12);

/** What the manager has to do next, or who they are waiting on. */
function status(h: Hire): string {
  const n = first(h);
  switch (h.step) {
    case "applied": return "Book the interview";
    case "interview": return h.declined ? `${n} said no` : `Interview ${when(h.interview!)}`;
    case "offered": return h.question ? `${n} has a question` : "Hand over the iPad for the offer";
    case "paper": return "Hand over the iPad for paperwork";
    case "hired": return h.checked ? "On the team" : "Check the I-9 documents";
    case "closed": return "Not hired";
  }
}

export function Hiring({ demo, act, today, house, team, planOf, restaurant, weekly, save, finish, restart, joined, seeShift }: {
  demo: Demo; act: Act; today: LocalDate; house: Location; team: readonly StaffMember[]; /** The staffing plan of the week a day is in. */ planOf: (d: LocalDate) => LaborTemplate; restaurant: string; /** Paid every Friday. */ weekly: boolean;
  save: (h: Hire, label: string) => void; /** Puts them on the team and the schedule. */ finish: (h: Hire) => void; restart: (h: Hire) => void; joined: readonly NewHire[]; seeShift: (h: Hire) => void;
}) {
  const [who, setWho] = useState(() => location.hash.split("/")[1] ?? null);
  const [showing, setShowing] = useState<"apply" | "phone" | "ipad" | null>(null);
  useEffect(() => {
    const on = () => setWho(location.hash.split("/")[1] ?? null);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const hires = hiresIn(demo.hires, today);
  const h = hires.find((x) => x.id === who);
  const story = hires.find((x) => x.id === STORY);
  const mine = joined.find((x) => x.hire.id === h?.id);
  const place: Place = { restaurant, house, weekly, pooled: !demo.direct, tipped: tippedJob };
  const leave = (to: string) => { setShowing(null); location.hash = to; };
  return (
    <>
      {h ? <HirePage key={h.id} {...{ h, demo, today, house, team, planOf, save, restart, seeShift, act }} show={setShowing} shift={mine?.shifts[0]} /> : <>
        <SampleHero title="Hiring" sub="From the application to the first shift" needs="applications are switched on" />
        <main className="wrap narrow-in">
          <button className="story" onClick={() => (story ? (location.hash = `#hiring/${STORY}`) : setShowing("apply"))}>
            <span><b>{story ? `Carry on with ${first(story)}` : "Someone's here to apply"}</b><small>{story ? status(story) : "Hand them the iPad, then follow them all the way to their first shift."}</small></span><Icon name="right" />
          </button>
          {openingsIn(house, today).map((o) => (
            <section key={o.id}>
              <div className="section-head"><h2>{o.name}</h2><small>{o.count} needed {o.by}</small></div>
              {o.near > o.pay && <ul className="dues"><Todo title={`You pay $${(o.near - o.pay).toFixed(2)} less than nearby`} body={`$${o.pay.toFixed(2)} here, $${o.near.toFixed(2)} nearby.`} done={demo.done?.[`rate:${o.id}`]} onUndo={() => act(`rate:${o.id}`, null, "Taken back")}><button className="secondary" onClick={() => act(`rate:${o.id}`, `Offering $${o.offer.toFixed(2)}`, `New ${o.name.toLowerCase()}s: $${o.offer.toFixed(2)} an hour`)}>Offer ${o.offer.toFixed(2)}</button></Todo></ul>}
              <ul className="dues">{hires.filter((x) => x.roleId === o.id).sort((a, b) => stageOf(b) - stageOf(a)).map((x) => <li className="due" key={x.id}><a className="opens" href={`#hiring/${x.id}`}><span><b>{x.name}</b><small className={TURN[x.step] === "you" || x.question ? "hot" : ""}>{status(x)}</small></span><span className="state">{x.step === "closed" ? "Closed" : STAGES[stageOf(x)]}</span><Icon name="right" /></a></li>)}</ul>
            </section>
          ))}
          <p className="note">Listed by how far along they are. The app doesn't score people or decide for you.</p>
        </main>
      </>}
      {showing === "apply" && createPortal(<Device kind="ipad" whose="The restaurant's iPad" close={() => setShowing(null)} turn={!!story}><Apply jobs={JOBS} place={place} send={(x) => save({ ...x, applied: today }, `${x.name} applied`)} done={() => { setShowing(null); location.hash = `#hiring/${STORY}`; }} /></Device>, document.body)}
      {h && showing === "ipad" && createPortal(<Device kind="ipad" whose="The restaurant's iPad" close={() => setShowing(null)} turn={h.step === "hired" || !!h.question}><Onboard h={h} save={save} finish={finish} place={place} shift={mine?.shifts[0]} phone={() => setShowing("phone")} another={() => leave("#hiring")} file={() => leave(`#team/${h.personId}`)} close={() => setShowing(null)} /></Device>, document.body)}
      {mine && showing === "phone" && createPortal(<Device kind="phone" whose={`${first(mine.hire)}'s phone`} close={() => setShowing(null)} turn><NewHirePhone me={mine} demo={demo} act={act} save={save} /></Device>, document.body)}
    </>
  );
}

function HirePage({ h, demo, today, house, team, planOf, save, restart, seeShift, show, shift }: {
  h: Hire; demo: Demo; act: Act; today: LocalDate; house: Location; team: readonly StaffMember[]; planOf: (d: LocalDate) => LaborTemplate; save: (h: Hire, label: string) => void; restart: (h: Hire) => void; seeShift: (h: Hire) => void;
  show: (what: "phone" | "ipad") => void; shift: { start: string } | undefined;
}) {
  const n = first(h);
  const closed = h.step === "closed";
  const no = <button className="link" onClick={() => save({ ...h, step: "closed" }, `${h.name} won't be hired`)}>Not this time</button>;
  return (
    <>
      <section className="hero slim"><div className="wrap hero-row"><div><a className="link back" href="#hiring"><Icon name="left" />Hiring</a><h1>{h.name}</h1><p>{roleName(h.roleId)}</p><span className="badge">Sample person</span></div></div></section>
      <main className="wrap narrow-in hire">
        <ol className="stages">{STAGES.map((s, i) => <li key={s} {...(i === stageOf(h) && !closed ? { "aria-current": "step" as const } : {})} className={closed ? "" : i < stageOf(h) ? "past" : i === stageOf(h) ? "here" : ""}>{s}</li>)}</ol>
        <section className="next">
          {h.step === "applied" ? <Interview h={h} today={today} save={save} no={no} />
            : h.step === "interview" ? <><OfferForm h={h} demo={demo} today={today} house={house} planOf={planOf} save={save} no={no} /><Trail h={h} today={today} team={team} save={save} /></>
            : h.step === "offered" ? (h.question ? <><h2>{n} has a question about the offer</h2><p>Talk to them, then hand back the iPad.</p><div className="row start"><button className="primary" onClick={() => { const { question: _q, ...rest } = h; save(rest, `${n}'s question is answered`); }}>We talked</button></div></> : <><h2>{n}'s offer is ready</h2><p>{money(h.offer!)}, from {dayDate(h.offer!.firstDay)}. {n} reads and signs it on the iPad.</p><div className="row start"><button className="primary" onClick={() => show("ipad")}>Hand {n} the iPad</button></div></>)
            : h.step === "paper" ? <><h2>{n} said yes</h2><p>Now the paperwork. You sign your part of Form I-9 with them. {n} can't be scheduled until it's done.</p><div className="row start"><button className="primary" onClick={() => show("ipad")}>Hand {n} the iPad</button></div></>
            : h.step === "hired" ? <><h2>{n} is on the team</h2><p>{shift ? <>First shift <b>{when(shift.start)}</b></> : "No first shift yet. The restaurant has no open days on the schedule."}</p>
                <div className="row start">{shift && <button className="primary" onClick={() => seeShift(h)}>See it on the schedule</button>}<button className="secondary" onClick={() => show("phone")}><Icon name="phone" />See {n}'s phone</button><a className="secondary" href={`#team/${h.personId}`}>Open {n}'s file</a></div>
                <label className="tick"><input type="checkbox" checked={!!h.checked} onChange={(e) => save({ ...h, checked: e.target.checked }, e.target.checked ? "I-9 documents checked" : "Unticked")} /><span>I looked at {n}'s original I-9 documents in person<small>Due {dayDate(checkBy(h.offer!.firstDay))}, 3 business days after the first day</small></span></label>
                <p className="note">New hire report to the state: due {dayDate(addDays(h.offer!.firstDay, 20))}. Sample, nothing is sent.</p></>
            : <><h2>Not hired</h2><p>What you may write to them waits on Jen.</p><div className="row start"><button className="secondary" onClick={() => save({ ...h, step: h.interview ? "interview" : "applied" }, `${h.name} is back`)}>Bring {n} back</button></div></>}
        </section>
        <h2>About {n}</h2>
        <dl className="facts">
          <div><dt>Can work</dt><dd>{[...h.days].sort().map((d) => DAY[d]).join(", ")}<small>About {h.hours} hours a week</small></dd></div>
          {h.jobs.map((j) => <div key={j.role + j.months}><dt>{roleName(j.role)}</dt><dd>{time(j.months)}{j.at && <small>{j.at === "sample" ? "Sample restaurant" : j.at}{j.verified && h.mayAsk ? ", verified" : ""}</small>}</dd></div>)}
          <div><dt>Reads the app in</dt><dd>{WORDS[h.lang].name}</dd></div>
          {h.interview && <div><dt>Interview</dt><dd>{when(h.interview)}</dd></div>}
          {h.trial && <div><dt>Trail shift</dt><dd>{when(h.trial.at)}</dd></div>}
          {h.offer && <div><dt>Offer</dt><dd>{money(h.offer)}<small>From {dayDate(h.offer.firstDay)}, about {h.offer.hours} hours</small></dd></div>}
        </dl>
        <p className="note">Not asked before an offer: photo, ID, date of birth, right to work, criminal history or past pay.</p>
        {(demo.hires?.[h.id]) && <button className="link" onClick={() => { restart(h); if (h.id === STORY) location.hash = "#hiring"; }}>{h.id === STORY ? "Start this hire over" : "Start over"}</button>}
      </main>
    </>
  );
}
const money = (o: Offer) => `$${(o.rateCents / 100).toFixed(2)} an hour`;

function Interview({ h, today, save, no }: { h: Hire; today: LocalDate; save: (h: Hire, label: string) => void; no: React.ReactNode }) {
  const all = slotsFrom(today);
  const [at, setAt] = useState(all[1]!);
  return <><h2>Interview {first(h)}</h2><p>Agree a time together, before they leave.</p>
    {[...new Set(all.map((s) => s.slice(0, 10) as LocalDate))].map((d) => <div className="pick-line" key={d}><b>{dayDate(d)}</b><div className="reasons">{all.filter((s) => s.startsWith(d)).map((s) => <button key={s} aria-pressed={s === at} onClick={() => setAt(s)}>{clock(s)}</button>)}</div></div>)}
    <div className="row start"><button className="primary" onClick={() => save({ ...h, interview: at, step: "interview" }, `Interview with ${h.name} booked. Sample, nothing was sent`)}>Book the interview</button>{no}</div></>;
}

/** Only if you want one. The wireframes suggest it when the interview goes well. */
function Trail({ h, today, team, save }: { h: Hire; today: LocalDate; team: readonly StaffMember[]; save: (h: Hire, label: string) => void }) {
  const days = trialDays(h, h.interview && dateOf(h.interview) > today ? dateOf(h.interview) : today);
  const same = team.filter((p) => p.active && p.roles.some((r) => r.roleId === h.roleId));
  const [day, setDay] = useState(days[0]!);
  const [buddy, setBuddy] = useState(same[0]?.name ?? "");
  if (h.trial) return <p className="got"><Icon name="check" />Trail shift {when(h.trial.at)}{h.trial.with && `, with ${h.trial.with}`}<button className="link" onClick={() => { const { trial: _t, ...rest } = h; save(rest, "Trail shift taken back"); }}>Take back</button></p>;
  return <details className="explain"><summary>Hold a trail shift first</summary>
    <div className="pick-line"><b>Day</b><div className="reasons">{days.map((d) => <button key={d} aria-pressed={d === day} onClick={() => setDay(d)}>{dayDate(d)}, 4p</button>)}</div></div>
    {same.length > 0 && <div className="pick-line"><b>With</b><select className="drop" aria-label="Who they work with" value={buddy} onChange={(e) => setBuddy(e.target.value)}>{same.map((p) => <option key={p.id}>{p.name}</option>)}</select></div>}
    <div className="row start"><button className="secondary" onClick={() => save({ ...h, trial: { at: `${day}T16:00`, with: buddy } }, `Trail shift held for ${h.name}. Sample, nothing was sent`)}>Hold the trail shift</button></div>
    <p className="note">How trail shifts are paid, and what has to be signed first, waits on Carolyn.</p></details>;
}

function OfferForm({ h, demo, today, house, planOf, save, no }: { h: Hire; demo: Demo; today: LocalDate; house: Location; planOf: (d: LocalDate) => LaborTemplate; save: (h: Hire, label: string) => void; no: React.ReactNode }) {
  const tipped = tippedJob(h.roleId);
  const open = openingsIn(house, today);
  const o = open.find((x) => x.id === h.roleId) ?? open[0]!;
  const days = firstDays(h, today, planOf(firstDays(h, today, planOf(today))[0]!));
  const [day, setDay] = useState(days[0]!);
  const { min, least } = payOf(house, tipped, day, 0);
  const [rate, setRate] = useState(() => Math.max(least, Math.round((demo.done?.[`rate:${o.id}`] ? o.offer : o.pay) * 100)));
  const [hours, setHours] = useState(h.hours);
  const [letter, setLetter] = useState(false);
  const time = planOf(day).dayparts.filter((d) => d.day === weekdayOf(day) && d.hours > 0).at(-1)?.start ?? "16:00";
  const packet = ["Offer letter", "Hourly NDA", ...(tipped ? ["Tip pool policy"] : [])];
  const n = first(h);
  return <><h2>{h.declined ? `${n} said no. Change the offer?` : `Make ${n} an offer`}</h2><p>After the interview, {when(h.interview!)}.</p>
    <div className="pick-line"><b>Last job</b>{!h.mayAsk ? <span>{n} didn't share past jobs.</span> : h.reference ? <span className="got"><Icon name="check" />Asked. Sample, nobody was contacted.</span> : <button className="secondary" onClick={() => save({ ...h, reference: "asked" }, "Reference asked for. Sample, nobody was contacted")}>Ask about {n}</button>}</div>
    <div className="pick-line"><b>Pay</b><div className="stepper"><button aria-label="Less" disabled={rate <= least} onClick={() => setRate(Math.max(least, rate - 50))}>−</button><b>${(rate / 100).toFixed(2)}</b><button aria-label="More" onClick={() => setRate(rate + 50)}>+</button></div><small>Nearby ${o.near.toFixed(2)}. {least < min ? `Tipped minimum $${(least / 100).toFixed(2)}, or $${(min / 100).toFixed(2)} with tips.` : `Minimum $${(min / 100).toFixed(2)}.`}</small></div>
    <div className="pick-line"><b>First day</b><div className="reasons">{days.map((d) => <button key={d} aria-pressed={d === day} onClick={() => setDay(d)}>{dayDate(d)}</button>)}</div></div>
    <div className="pick-line"><b>Hours a week</b><div className="reasons">{[16, 24, 32, 40].map((x) => <button key={x} aria-pressed={x === hours} onClick={() => setHours(x)}>{x}</button>)}</div></div>
    <div className="pick-line"><b>Goes with it</b><span>{packet.join(", ")} <button className="link" aria-expanded={letter} onClick={() => setLetter(!letter)}>{letter ? "Hide the letter" : "See the letter"}</button></span></div>
    {letter && <div className="wording"><h3>{house.name}</h3><p>{h.name}, we'd like you to join us as a {roleName(h.roleId).toLowerCase()}.</p><p>${(rate / 100).toFixed(2)} an hour{tipped ? ", plus tips" : ""}. About {hours} hours a week. First day {dayDate(day)}.</p><p>The offer depends on completing Form I-9.</p><small>Waiting on Jen for the real wording, and on Carolyn for the NDA.</small></div>}
    <div className="row start"><button className="primary" onClick={() => { const { declined: _d, ...rest } = h; save({ ...rest, offer: { rateCents: rate, firstDay: day, hours, time }, step: "offered" }, `Offer made to ${h.name}. Sample, nothing was sent`); }}>Make the offer</button>{no}</div></>;
}
