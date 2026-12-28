import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Act, Demo } from "./demo.js";
import { SampleHero, Todo } from "./Sample.js";
import { Icon, Panel } from "./ui.js";

const STAGES = ["Applied", "Interview", "Trial shift", "Offer", "Hired"] as const;
const NEXT = ["Book an interview", "Book a trial shift", "Make an offer", "They said yes", ""] as const;
const OPENINGS = [{ id: "runner", name: "Runner", count: 2, hours: 32, by: "in 2 weeks", pay: 21, near: 23, offer: 22.5 }, { id: "bartender", name: "Bartender", count: 1, hours: 30, by: "in 3 weeks", pay: 30, near: 28, offer: 30 }];
const PEOPLE = [
  { id: "carmen", name: "Carmen V.", role: "runner", stage: 3, stay: "2.1 years", jobs: ["Runner, 2 years 7 months", "Busser, 1 year 8 months"], days: "Dinners Thu to Mon", hours: 32 },
  { id: "priya", name: "Priya D.", role: "runner", stage: 1, stay: "3.1 years", jobs: ["Runner, 3 years 4 months", "Host, 2 years 10 months"], days: "Any dinner", hours: 30 },
  { id: "john", name: "John S.", role: "runner", stage: 0, stay: "1.8 years", jobs: ["Food runner, 1 year 9 months"], days: "Weekends", hours: 20 },
  { id: "dana", name: "Dana W.", role: "bartender", stage: 1, stay: "2.4 years", jobs: ["Bartender, 2 years 2 months", "Barback, 2 years 6 months"], days: "Dinners Tue to Sat", hours: 34 },
  { id: "rae", name: "Rae T.", role: "bartender", stage: 0, stay: "7 months", jobs: ["Bartender, 7 months", "Server, 8 months"], days: "Any day", hours: 40 },
];

export function Hiring({ demo, act }: { demo: Demo; act: Act }) {
  const [who, setWho] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [onboarding, setOnboarding] = useState<string | null>(null);
  const stage = (p: (typeof PEOPLE)[number]) => Number(demo.done?.[`hire:${p.id}`] ?? p.stage);
  const p = PEOPLE.find((x) => x.id === who);
  const starter = PEOPLE.find((x) => x.id === onboarding);
  const at = p ? stage(p) : 0;
  const reached = (id: string) => Number(demo.done?.[`on:${id}:at`] ?? 0);
  const finished = (id: string) => demo.done?.[`on:${id}:end`] === "yes";
  return (
    <>
      <SampleHero title="Hiring" sub="Openings come from the gaps in your schedule" needs="applications are switched on"><button className="primary light" onClick={() => setApplying(true)}>Someone's here to apply</button></SampleHero>
      <main className="wrap narrow-in">
        {OPENINGS.map((o) => (
          <section key={o.id}>
            <div className="section-head"><h2>{o.name}</h2><small>{o.count} needed {o.by}, about {o.hours} hours a week</small></div>
            <dl className="facts"><div><dt>You pay</dt><dd>${o.pay.toFixed(2)} an hour</dd></div><div><dt>Restaurants nearby pay</dt><dd>${o.near.toFixed(2)} an hour</dd></div></dl>
            {o.near > o.pay && <ul className="dues"><Todo title={`You're $${(o.near - o.pay).toFixed(2)} under for a ${o.name.toLowerCase()}`} body={`Offering $${o.offer.toFixed(2)} adds about $${Math.round((o.offer - o.pay) * o.hours)} a week for each person.`} done={demo.done?.[`rate:${o.id}`]} onUndo={() => act(`rate:${o.id}`, null, "Taken back")}><button className="secondary" onClick={() => act(`rate:${o.id}`, `Offering $${o.offer.toFixed(2)}`, `New ${o.name.toLowerCase()}s: $${o.offer.toFixed(2)} an hour`)}>Offer ${o.offer.toFixed(2)}</button></Todo></ul>}
            <ul className="dues">{PEOPLE.filter((x) => x.role === o.id).map((x) => <li className="due" key={x.id}><button className="opens" onClick={() => setWho(x.id)}><span><b>{x.name}</b><small>Stays {x.stay} on average. {x.days}.</small></span><span className="state">{STAGES[stage(x)]}</span><Icon name="right" /></button></li>)}</ul>
          </section>
        ))}
        <p className="note">Listed by how far along they are. The app doesn't score people or decide for you.</p>
      </main>
      {applying && createPortal(<Application close={() => setApplying(false)} />, document.body)}
      {starter && createPortal(<Paperwork name={starter.name} role={OPENINGS.find((o) => o.id === starter.role)!.name} demo={demo} act={act} id={starter.id} close={() => { setOnboarding(null); setWho(starter.id); }} />, document.body)}
      {p && <div className="over"><Panel title={p.name} sub={`${OPENINGS.find((o) => o.id === p.role)!.name}. Sample.`} onClose={() => setWho(null)} foot={at < 4 ? <>
          {at > 0 && <button className="secondary" onClick={() => act(`hire:${p.id}`, String(at - 1), `${p.name}: back to ${STAGES[at - 1]!.toLowerCase()}`)}>Back a step</button>}
          <button className="primary" onClick={() => act(`hire:${p.id}`, String(at + 1), `${p.name}: ${STAGES[at + 1]!.toLowerCase()}`)}>{NEXT[at]}</button>
        </> : <button className="primary" onClick={() => { setWho(null); setOnboarding(p.id); }}>{finished(p.id) ? "See what they filled in" : reached(p.id) ? "Carry on, on the iPad" : "Hand them the iPad"}</button>}>
        <ol className="stages">{STAGES.map((s, i) => <li key={s} className={i < at ? "past" : i === at ? "here" : ""}>{s}</li>)}</ol>
        {at === 3 && <p className="note">The offer says about {p.hours} hours a week. To do: ask Jen whether an offer has to say that. The answer can differ by city.</p>}
        {at === 4 && <><h3>First-day paperwork</h3><p className="note">To do: ask Jen to confirm the {NOTICES.length} notices for your state.</p><dl className="facts"><div><dt>On the iPad</dt><dd>{finished(p.id) ? "Finished" : reached(p.id) ? `Step ${reached(p.id) + 1} of ${STEPS.length}` : "Not started"}</dd></div></dl>
          <label className="tick"><input type="checkbox" disabled={!finished(p.id)} checked={!!demo.done?.[`on:${p.id}:seen`]} onChange={(e) => act(`on:${p.id}:seen`, e.target.checked ? "yes" : null, e.target.checked ? "Documents checked" : "Unticked")} /><span>I looked at the original I-9 documents in person<small>{finished(p.id) ? "Your part of Form I-9" : "Once their part is finished"}</small></span></label></>}
        <h3>Where they've worked</h3><ul className="plain">{p.jobs.map((j) => <li key={j}>{j}</li>)}</ul>
        <h3>When they can work</h3><p>{p.days}, about {p.hours} hours a week</p>
        <p className="note">Not asked before an offer: photo, ID, date of birth, right to work, criminal history or past pay.</p>
      </Panel></div>}
    </>
  );
}

const LANGUAGES = ["English", "Español", "中文", "한국어", "Kreyòl ayisyen", "Polski", "Русский"];
/** The list from the New York wireframe. Jen (HR) has to confirm it for each state. */
const NOTICES = ["Pay and tips", "Sexual harassment policy", "Paid sick leave", "Your rights at work", "Handbook", "Cameras and electronic monitoring", "Airborne illness plan", "Lactation policy", "Family leave and disability"];
const Explain = ({ title, children }: { title: string; children: string }) => <details className="explain"><summary>{title}</summary><p>{children}</p><small>A short video in your language goes here.</small></details>;
/** The iPad someone else is holding. On a real one it fills the screen. */
function Ipad({ whose, close, children }: { whose: string; close: () => void; children: ReactNode }) {
  useEffect(() => { document.body.classList.add("handed-over"); return () => document.body.classList.remove("handed-over"); }, []);
  return (
    <div className="ipad-stage" role="dialog" aria-modal="true" aria-label={whose}>
      <div className="ipad-bar"><span>{whose}. <small>Sample.</small></span><button className="link" onClick={close}>Back to your side</button></div>
      <div className="ipad"><div className="ipad-page">{children}</div></div>
    </div>
  );
}
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Applying, before any offer. Nothing is typed or kept while it is a sample. */
function Application({ close }: { close: () => void }) {
  const [n, setN] = useState(0);
  const [lang, setLang] = useState("");
  const [role, setRole] = useState("");
  const [days, setDays] = useState<string[]>(["Thu", "Fri", "Sat"]);
  const [missing, setMissing] = useState(false);
  const pages = [["Welcome", "Applying takes about 5 minutes."], ["About you", "And the job you'd like."], ["When you can work", "Tap the days."], ["Where you've worked", "Titles and dates only."], ["Thank you", "We'll be in touch."]] as const;
  const ready = n === 0 ? !!lang : n === 1 ? !!role : n === 2 ? days.length > 0 : true;
  const pick = (list: readonly string[], on: string, set: (x: string) => void) => <div className="options">{list.map((x) => <button key={x} aria-pressed={x === on} onClick={() => set(x)}><b>{x}</b></button>)}</div>;
  return (
    <Ipad whose="The applicant's iPad" close={close}><main className="wrap narrow setup onboard" key={n}>
      <div className="progress" role="img" aria-label={`Step ${n + 1} of ${pages.length}`}>{pages.map((p, i) => <i key={p[0]} className={i <= n ? "on" : ""} />)}</div>
      <h1>{pages[n]![0]}. <span>{pages[n]![1]}</span></h1>
      {n === 0 ? <>{pick(LANGUAGES, lang, setLang)}<p className="note">The sample stays in English.</p></>
        : n === 1 ? <>{pick(OPENINGS.map((o) => o.name), role, setRole)}<dl className="facts"><div><dt>Name</dt><dd>Alex P.</dd></div><div><dt>Phone</dt><dd>(555) 010-0100</dd></div><div><dt>Email</dt><dd>alex@example.com</dd></div></dl><p className="note">Made-up answers. People type their own once the app has a secure place to keep them.</p></>
        : n === 2 ? <div className="reasons">{WEEK.map((d) => <button key={d} aria-pressed={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>{d}</button>)}</div>
        : n === 3 ? <><dl className="facts"><div><dt>Runner, 2 years 7 months</dt><dd>A restaurant downtown</dd></div><div><dt>Busser, 1 year 8 months</dt><dd>A hotel restaurant</dd></div></dl><p className="note">We don't ask what you were paid, your date of birth, your right to work or any criminal history here.</p></>
        : <ul className="plain"><li>A manager reads it and gets back to you.</li><li>If you get an offer, that's when we ask for your ID and tax forms.</li></ul>}
      <div className="row">
        {n > 0 && n < 4 && <button className="secondary" onClick={() => { setMissing(false); setN(n - 1); }}>Back</button>}
        {n < 4 ? <button className="primary" onClick={() => { setMissing(!ready); if (ready) setN(n + 1); }}>{n === 3 ? "Send application" : "Continue"}</button> : <button className="primary" onClick={close}>Hand the iPad back</button>}
      </div>
      {missing && !ready && <p className="needs" role="alert">{n === 0 ? "Choose a language first." : n === 1 ? "Choose the job you'd like." : "Tap at least one day."}</p>}
    </main></Ipad>
  );
}
interface Step { id: string; title: string; sub: string }
const STEPS: readonly Step[] = [
  { id: "lang", title: "Welcome", sub: "Choose your language." },
  { id: "offer", title: "Your offer", sub: "Read it, then accept." },
  { id: "photo", title: "Your photo and ID", sub: "You choose which documents to show." },
  { id: "i9", title: "Form I-9", sub: "Check your answers. Your manager looks at the documents after." },
  { id: "pay", title: "Tax and pay", sub: "How you'd like to be paid is up to you." },
  { id: "notices", title: "Read and sign", sub: "Short, and in your language where there's a version." },
  { id: "done", title: "You're all set", sub: "See you on your first day." },
];
/**
 * What the new hire sees on the iPad: no dashboard, no manager's menu, nothing from our side.
 * Fills the screen on an iPad or iPhone, and is drawn as an iPad on a Mac. Asks for nothing private while it is a sample.
 */
function Paperwork({ name, role, id, demo, act, close }: { name: string; role: string; id: string; demo: Demo; act: Act; close: () => void }) {
  const key = (k: string) => `on:${id}:${k}`;
  const got = (k: string) => demo.done?.[key(k)];
  const [n, setN] = useState(() => Math.min(Number(got("at") ?? 0), STEPS.length - 1));
  const [missing, setMissing] = useState(false);
  const step = STEPS[n]!;
  const first = name.split(" ")[0]!;
  const pick = (k: string, options: readonly string[]) => <div className="options">{options.map((o) => <button key={o} aria-pressed={got(k) === o} onClick={() => act(key(k), o, o)}><b>{o}</b></button>)}</div>;
  const filled = (rows: [string, string][]) => <><dl className="facts">{rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl><p className="note">Filled in with made-up answers. You'll type your own once the app has a secure place to keep them.</p></>;
  const tick = (k: string, text: string) => <label className="tick" key={k}><input type="checkbox" checked={!!got(k)} onChange={() => act(key(k), got(k) ? null : "yes", got(k) ? "Unticked" : text)} />{text}</label>;
  const snap = (k: string, todo: string, done: string) => <div className="row start">{got(k) ? <><span className="state">{done}</span><button className="link" onClick={() => act(key(k), null, "Cleared")}>Do it again</button></> : <button className="secondary" onClick={() => act(key(k), "yes", `${done}. Sample, no picture was kept`)}>{todo}</button>}</div>;
  const ready = step.id === "lang" ? !!got("lang") : step.id === "offer" ? !!got("offer") : step.id === "photo" ? !!got("face") && !!got("clock") && !!got("docs") && !!got("scan") : step.id === "i9" ? !!got("true") : step.id === "pay" ? !!got("how") : step.id === "notices" ? NOTICES.every((x) => got(`n-${x}`)) : true;
  const NEEDS: Record<string, string> = { lang: "Choose a language first.", offer: "Tick the box to accept the offer.", photo: "Take your photo, choose and scan your documents, and pick how you'll clock in.", i9: "Tick the box if the answers are true.", pay: "Choose how you'd like to be paid.", notices: "Tick each one once you've read it." };
  const move = (to: number) => { setMissing(false); setN(to); if (to > Number(got("at") ?? 0)) act(key("at"), String(to), `${name}: step ${to + 1}`); document.querySelector(".ipad-page")?.scrollTo(0, 0); };
  const finish = () => { if (!got("end")) act(key("end"), "yes", `${name}'s paperwork is finished`); close(); };
  return (
    <Ipad whose={`This is ${first}'s iPad`} close={close}><main className="wrap narrow setup onboard" key={step.id}>
      <div className="progress" role="img" aria-label={`Step ${n + 1} of ${STEPS.length}`}>{STEPS.map((s, i) => <i key={s.id} className={i <= n ? "on" : ""} />)}</div>
      <h1>{step.title}. <span>{step.sub}</span></h1>
      {step.id === "lang" ? <>{pick("lang", LANGUAGES)}<p className="note">The sample stays in English.</p></>
        : step.id === "offer" ? <><dl className="facts"><div><dt>Position</dt><dd>{role}, paid by the hour</dd></div><div><dt>First day</dt><dd>Monday, 4:00 pm</dd></div><div><dt>Hours</dt><dd>About 32 a week</dd></div><div><dt>Payday</dt><dd>Every Friday</dd></div></dl>{tick("offer", "I accept this offer")}</>
        : step.id === "photo" ? <><h2>Your photo</h2>{snap("face", "Take my photo", "Photo taken")}<p className="note">It goes on the schedule and in your file.</p><h2>For Form I-9, show</h2>{pick("docs", ["One document from List A, such as a passport", "One from List B and one from List C"])}{got("docs") && snap("scan", "Scan it, front and back", "Scanned")}<p className="note">Your manager can't tell you which ones to use.</p><h2>Clock in with</h2>{pick("clock", ["A PIN", "My face"])}<p className="note">Your face is optional, and the job doesn't depend on it.</p></>
        : step.id === "i9" ? <>{filled([["Date of birth", "January 1, 1998"], ["Social Security number", "•••-••-0000"], ["Status", "U.S. citizen"], ["Document", got("docs")?.startsWith("One from") ? "Driver's license and Social Security card" : "U.S. passport"], ["Document number", "•••••0000"]])}<Explain title="Which status fits me?">A citizen was born here or became one. A permanent resident has a green card. Someone authorized to work has a permit with an end date. This explains the choices. It doesn't tell you which documents to bring.</Explain>{tick("true", "These answers are true")}</>
        : step.id === "pay" ? <>{pick("how", ["Direct deposit", "Pay card", "Paper check"])}{filled([["Federal tax form", "W-4, single"], ["State tax form", "Done"], ...(got("how") === "Direct deposit" ? [["Bank account", "•••• 0000"] as [string, string]] : [])])}<Explain title="What are dependents?">Children and other family you support and claim on your taxes. Each one lowers what comes out of your paycheck.</Explain><p className="note">Direct deposit is your choice. You can change it at any time.</p></>
        : step.id === "notices" ? <><Explain title="What the pay notice says">Your hourly rate, your overtime rate, how much of the minimum wage tips cover, and your payday. If your wage and tips together don't reach the minimum, the restaurant pays the difference.</Explain><div className="ticks">{NOTICES.map((x) => tick(`n-${x}`, x))}</div></>
        : <ul className="plain">{["Added to the schedule", "Added to the tip pool", "Paperwork saved in their file", "A link to the staff app on their phone"].map((x) => <li key={x}>{x}</li>)}</ul>}
      <div className="row">
        {n > 0 && <button className="secondary" onClick={() => move(n - 1)}>Back</button>}
        {n < STEPS.length - 1 ? <button className="primary" onClick={() => ready ? move(n + 1) : setMissing(true)}>Continue</button> : <button className="primary" onClick={finish}>Hand the iPad back</button>}
      </div>
      {missing && !ready && <p className="needs" role="alert">{NEEDS[step.id]}</p>}
    </main></Ipad>
  );
}
