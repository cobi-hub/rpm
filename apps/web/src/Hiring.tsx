import { useState } from "react";
import type { Act, Demo } from "./demo.js";
import { SampleHero } from "./Sample.js";
import { Icon, Panel } from "./ui.js";

const STAGES = ["Applied", "Interview", "Trial shift", "Offer", "Hired"] as const;
const NEXT = ["Book an interview", "Book a trial shift", "Make an offer", "They said yes", ""] as const;
const OPENINGS = [{ id: "runner", name: "Runner", count: 2, hours: 32, by: "in 2 weeks" }, { id: "bartender", name: "Bartender", count: 1, hours: 30, by: "in 3 weeks" }];
const PEOPLE = [
  { id: "carmen", name: "Carmen V.", role: "runner", stage: 3, stay: "2.1 years", jobs: ["Runner, 2 years 7 months", "Busser, 1 year 8 months"], days: "Dinners Thu to Mon", hours: 32 },
  { id: "priya", name: "Priya D.", role: "runner", stage: 1, stay: "3.1 years", jobs: ["Runner, 3 years 4 months", "Host, 2 years 10 months"], days: "Any dinner", hours: 30 },
  { id: "john", name: "John S.", role: "runner", stage: 0, stay: "1.8 years", jobs: ["Food runner, 1 year 9 months"], days: "Weekends", hours: 20 },
  { id: "dana", name: "Dana W.", role: "bartender", stage: 1, stay: "2.4 years", jobs: ["Bartender, 2 years 2 months", "Barback, 2 years 6 months"], days: "Dinners Tue to Sat", hours: 34 },
  { id: "rae", name: "Rae T.", role: "bartender", stage: 0, stay: "7 months", jobs: ["Bartender, 7 months", "Server, 8 months"], days: "Any day", hours: 40 },
];

export function Hiring({ demo, act }: { demo: Demo; act: Act }) {
  const [who, setWho] = useState<string | null>(null);
  const [onboarding, setOnboarding] = useState<string | null>(null);
  const stage = (p: (typeof PEOPLE)[number]) => Number(demo.done?.[`hire:${p.id}`] ?? p.stage);
  const p = PEOPLE.find((x) => x.id === who);
  const starter = PEOPLE.find((x) => x.id === onboarding);
  if (starter) return <Onboarding name={starter.name} role={OPENINGS.find((o) => o.id === starter.role)!.name} demo={demo} act={act} id={starter.id} close={() => { setOnboarding(null); scrollTo(0, 0); }} />;
  const at = p ? stage(p) : 0;
  return (
    <>
      <SampleHero title="Hiring" sub="Openings come from the gaps in your schedule" needs="applications are switched on" />
      <main className="wrap narrow-in">
        {OPENINGS.map((o) => (
          <section key={o.id}>
            <div className="section-head"><h2>{o.name}</h2><small>{o.count} needed {o.by}, about {o.hours} hours a week</small></div>
            <ul className="dues">{PEOPLE.filter((x) => x.role === o.id).map((x) => <li className="due" key={x.id}><button className="opens" onClick={() => setWho(x.id)}><span><b>{x.name}</b><small>Stays {x.stay} on average. {x.days}.</small></span><span className="state">{STAGES[stage(x)]}</span><Icon name="right" /></button></li>)}</ul>
          </section>
        ))}
        <p className="note">Listed by how far along they are. The app doesn't score people or decide for you.</p>
      </main>
      {p && <div className="over"><Panel title={p.name} sub={`${OPENINGS.find((o) => o.id === p.role)!.name}. Sample.`} onClose={() => setWho(null)} foot={at < 4 ? <>
          {at > 0 && <button className="secondary" onClick={() => act(`hire:${p.id}`, String(at - 1), `${p.name}: back to ${STAGES[at - 1]!.toLowerCase()}`)}>Back a step</button>}
          <button className="primary" onClick={() => act(`hire:${p.id}`, String(at + 1), `${p.name}: ${STAGES[at + 1]!.toLowerCase()}`)}>{NEXT[at]}</button>
        </> : <button className="primary" onClick={() => { setWho(null); setOnboarding(p.id); scrollTo(0, 0); }}>Start their first-day paperwork</button>}>
        <ol className="stages">{STAGES.map((s, i) => <li key={s} className={i < at ? "past" : i === at ? "here" : ""}>{s}</li>)}</ol>
        <h3>Where they've worked</h3><ul className="plain">{p.jobs.map((j) => <li key={j}>{j}</li>)}</ul>
        <h3>When they can work</h3><p>{p.days}, about {p.hours} hours a week</p>
        <p className="note">Not asked before an offer: photo, ID, date of birth, right to work, criminal history or past pay.</p>
      </Panel></div>}
    </>
  );
}

const LANGUAGES = ["English", "Español", "中文", "한국어", "Kreyòl ayisyen", "Polski", "Русский"];
const NOTICES = ["Pay and tips", "Sexual harassment policy", "Paid sick leave", "Your rights at work", "Handbook"];
interface Step { id: string; title: string; sub: string }
const STEPS: readonly Step[] = [
  { id: "lang", title: "Choose your language", sub: "Every screen will follow it." },
  { id: "offer", title: "Your offer", sub: "Read it, then accept." },
  { id: "photo", title: "Your photo and ID", sub: "You choose which documents to show." },
  { id: "i9", title: "Form I-9", sub: "You fill in your part. Your manager checks the originals with you." },
  { id: "pay", title: "Tax and pay", sub: "How you'd like to be paid is up to you." },
  { id: "notices", title: "Read and sign", sub: "Short, and in your language where there's a version." },
  { id: "done", title: "You're all set", sub: "See you on your first day." },
];
/** First-day paperwork, handed over on an iPad. Asks for nothing private while it is a sample. */
function Onboarding({ name, role, id, demo, act, close }: { name: string; role: string; id: string; demo: Demo; act: Act; close: () => void }) {
  const [n, setN] = useState(0);
  const step = STEPS[n]!;
  const key = (k: string) => `on:${id}:${k}`;
  const got = (k: string) => demo.done?.[key(k)];
  const pick = (k: string, options: readonly string[]) => <div className="options">{options.map((o) => <button key={o} aria-pressed={got(k) === o} onClick={() => act(key(k), o, o)}><b>{o}</b></button>)}</div>;
  const later = (list: string[]) => <><dl className="facts">{list.map((x) => <div key={x}><dt>{x}</dt><dd>Later</dd></div>)}</dl><p className="note">These stay off until the app has a secure place to keep them. Don't enter real ones anywhere in this sample.</p></>;
  const tick = (k: string, text: string) => <label className="tick" key={k}><input type="checkbox" checked={!!got(k)} onChange={() => act(key(k), got(k) ? null : "yes", got(k) ? "Unticked" : text)} />{text}</label>;
  const ready = step.id === "lang" ? !!got("lang") : step.id === "offer" ? !!got("offer") : step.id === "photo" ? !!got("clock") && !!got("docs") : step.id === "i9" ? !!got("seen") : step.id === "pay" ? !!got("how") : step.id === "notices" ? NOTICES.every((x) => got(`n-${x}`)) : true;
  const move = (to: number) => { setN(to); scrollTo(0, 0); };
  return (
    <main className="wrap narrow setup onboard">
      <div className="progress" role="img" aria-label={`Step ${n + 1} of ${STEPS.length}`}>{STEPS.map((s, i) => <i key={s.id} className={i <= n ? "on" : ""} />)}</div>
      <span className="badge">Sample, for {name}</span>
      <h1>{step.title}. <span>{step.sub}</span></h1>
      {step.id === "lang" ? <>{pick("lang", LANGUAGES)}<p className="note">The sample stays in English.</p></>
        : step.id === "offer" ? <><dl className="facts"><div><dt>Position</dt><dd>{role}, paid by the hour</dd></div><div><dt>First day</dt><dd>Monday, 4:00 pm</dd></div><div><dt>Hours</dt><dd>About 32 a week</dd></div><div><dt>Payday</dt><dd>Every Friday</dd></div></dl>{tick("offer", "I accept this offer")}</>
        : step.id === "photo" ? <><h2>For Form I-9, show</h2>{pick("docs", ["One document from List A, such as a passport", "One from List B and one from List C"])}<h2>Clock in with</h2>{pick("clock", ["A PIN", "My face"])}<p className="note">Your face is optional, and the job doesn't depend on it.</p></>
        : step.id === "i9" ? <>{later(["Date of birth", "Social Security number", "Document numbers"])}{tick("seen", "Manager: I looked at the original documents in person")}</>
        : step.id === "pay" ? <>{pick("how", ["Direct deposit", "Pay card", "Paper check"])}{later(["Tax forms", "Bank details"])}</>
        : step.id === "notices" ? <div className="ticks">{NOTICES.map((x) => tick(`n-${x}`, x))}</div>
        : <ul className="plain">{["Added to the schedule", "Added to the tip pool", "Paperwork saved in their file", "A link to the staff app on their phone"].map((x) => <li key={x}>{x}</li>)}</ul>}
      <div className="row">
        <button className="link" onClick={close}>Leave</button>
        {n > 0 && <button className="secondary" onClick={() => move(n - 1)}>Back</button>}
        {n < STEPS.length - 1 ? <button className="primary" disabled={!ready} onClick={() => move(n + 1)}>Continue</button> : <button className="primary" onClick={close}>Done</button>}
      </div>
    </main>
  );
}
