import { useState } from "react";
import type { Act, Demo } from "./demo.js";
import { firstDayOff } from "./houserules.js";
import { useHouse } from "./HouseRules.js";
import { dayDate, localToday } from "./model.js";
import { HrCall } from "./HrCall.js";
import { SampleHero } from "./Sample.js";

const TABS = ["Home", "Schedule", "Tips", "Pay", "Time off", "Ask"] as const;
type Tab = (typeof TABS)[number];
const ASK = {
  English: { q: "Why were my tips lower Thursday?", a: "Thursday's pool was smaller. You worked 7.25 hours and your share was $178.40. On Wednesday you worked 6.5 hours and got $211.80. Your points didn't change.", hr: "Talk to HR. Your manager won't see it." },
  Español: { q: "¿Por qué mis propinas bajaron el jueves?", a: "El fondo del jueves fue menor. Trabajaste 7.25 horas y tu parte fue de $178.40. El miércoles trabajaste 6.5 horas y recibiste $211.80. Tus puntos no cambiaron.", hr: "Hablar con Recursos Humanos. Tu gerente no lo verá." },
  中文: { q: "为什么周四的小费比周三少？", a: "周四的小费池比较小。你工作了 7.25 小时，分到 $178.40。周三你工作了 6.5 小时，分到 $211.80。你的分数没有变。", hr: "联系人力资源。你的经理看不到。" },
} as const;

/** What staff would have on their own phones. */
export function StaffApp({ demo, act }: { demo: Demo; act: Act }) {
  const [tab, setTab] = useState<Tab>("Home");
  const [lang, setLang] = useState<keyof typeof ASK>("English");
  const [hr, setHr] = useState(false);
  const [statement, setStatement] = useState(false);
  const house = useHouse();
  const end = (time: string, closer = false) => (house.untilCut ? (closer ? " to close" : " until cut") : ` to ${time}`);
  const free = dayDate(firstDayOff(house, localToday()));
  const got = (id: string) => demo.done?.[`staff:${id}`];
  const choose = (id: string, yes: string, no: string) => got(id) ? <p className="answered">{got(id)} <button className="link" onClick={() => act(`staff:${id}`, null, "Taken back")}>Change</button></p> : <div className="row"><button className="secondary" onClick={() => act(`staff:${id}`, no, no)}>{no}</button><button className="primary" onClick={() => act(`staff:${id}`, yes, yes)}>{yes}</button></div>;
  const facts = (rows: [string, string, string?][]) => <dl className="facts">{rows.map(([a, b, c]) => <div key={a}><dt>{a}</dt><dd>{b}{c && <small>{c}</small>}</dd></div>)}</dl>;
  return (
    <>
      <SampleHero title="Your staff's app" sub="What each person will see on their own phone" needs="your team has sign-ins" />
      <main className="wrap">
        <div className="phone">
          <div className="phone-body" key={`${tab}${hr}`}>
            {hr ? <HrCall lang={lang} sent={got("hr")} send={(x) => act("staff:hr", x, x ? "Sent to HR. Sample, nobody was contacted" : "Taken back")} close={() => setHr(false)} />
              : tab === "Home" ? <><h2>Hi, Carmen</h2>
                <section className="alerting"><small>Last night</small><b>You forgot to clock out</b><p>Your last check closed at 11:52 pm. Your manager fixes the time.</p>{choose("out", "I left at 11:52", "It was another time")}</section>
                <section><small>Last night</small><b>Did you take your meal break?</b><p>There's no break on your time card.</p>{choose("meal", "Yes, 4:30 to 5:00", "No break")}<p className="note">Your answer goes to your manager and stays with your hours.</p></section><section><small>Tonight, Runner</small><b className="large">4:30 pm{end("11:30 pm")}</b><p>Pre-shift at 4:15 with Rita.</p><p className="note">{house.clock === "ipad" ? "Clock in on the restaurant's iPad when you get here." : "Clock in on the register when you get here."}</p>{choose("in", "On my way", "Running late")}</section>
                <section><b>Notes for tonight</b><p>Party of 20 in the back room at 7:30. The branzino is out, offer the orata.</p></section>
                <section><b>Theo wants to swap</b><p>Your Saturday dinner for his Sunday brunch. {house.swapAlone ? "Same position, no overtime. It's done when you accept." : "Your manager has the last word."}</p>{choose("swap", "Accept", "No thanks")}</section></>
              : tab === "Schedule" ? <><h2>My schedule</h2>{facts([["Mon", "Off"], ["Tue", "5:00 to 11:00 pm", "Worked 6.25 hours"], ["Wed", "5:00 to 11:30 pm", "Worked 6.5 hours"], ["Thu", "4:30 to 11:30 pm", "Worked 7.25 hours"], ["Fri", `4:30 pm${end("11:30 pm")}`, "Tonight"], ["Sat", `4:30 pm${end("midnight", true)}`], ["Sun", "Off"]])}
                <section><b>Open shift Wednesday</b><p>Runner, 5:00 pm. Adds 6 hours, no overtime.</p>{choose("open", "Pick it up", "Not this one")}</section></>
              : tab === "Tips" ? <><h2>My tips</h2><section><small>Last night, closed</small><b className="large">$178.40</b><p>{demo.direct ? "From your own checks." : "From a pool of $3,357.95."}</p></section>{facts([["So far this week", "$594.10"], ["Hours", "20"], ["Tips an hour", "$29.71"]])}<h3>This week</h3>{facts([["Tue", "$203.90", "6.25 hours"], ["Wed", "$211.80", "6.5 hours"], ["Thu", "$178.40", "7.25 hours"], ["Fri", "After service"]])}<section><b>Does a night look wrong?</b><p>Ask about it. Your manager checks the hours and the split.</p>{choose("ask-tips", "Ask about Thursday", "All good")}</section><p className="note">{demo.direct ? "You see your own tips. Nobody else does." : "You see the pool and your own share. Nobody sees yours."}</p></>
              : tab === "Pay" ? <><h2>My pay</h2><section><small>Paid today</small><b className="large">$857.40</b><p>Direct deposit</p></section>{facts([["Wages", "$357.53", "31.5 hours at $11.35"], ["Tips", "$742.60"], ["Before taxes", "$1,100.13"], ["Taxes and deductions", "−$242.73"], ["Take-home", "$857.40"]])}<button className="secondary" aria-expanded={statement} onClick={() => setStatement(!statement)}>{statement ? "Hide the full statement" : "See the full statement"}</button>{statement && <Statement />}</>
              : tab === "Time off" ? <><h2>Time off</h2><section><b>Sick today?</b><p>Tell your manager before your shift. The hours come off your sick leave, and it can't count against you.</p>{choose("sick", "I'm sick today", "I'm coming in")}</section>{facts([["Paid sick leave", "24 hours left"], ["Vacation", "16 hours left"]])}<section><b>Need a day off?</b><p>{house.askDays ? `Ask at least ${house.askDays} days ahead. The first day open is ${free}.` : "Ask any time."} Your manager answers it.</p>{choose("off", `Asked for ${free}`, "Never mind")}</section></>
              : <><h2>Ask anything</h2><div className="quick start">{(Object.keys(ASK) as (keyof typeof ASK)[]).map((l) => <button key={l} aria-pressed={l === lang} onClick={() => setLang(l)}>{l}</button>)}</div><p className="said">{ASK[lang].q}</p><p>{ASK[lang].a}</p><button className="secondary" onClick={() => setHr(true)}>{ASK[lang].hr}</button></>}
          </div>
          <nav aria-label="Staff app">{TABS.map((t) => <button key={t} aria-pressed={t === tab} onClick={() => { setTab(t); setHr(false); }}>{t}</button>)}</nav>
        </div>
      </main>
    </>
  );
}

/** Every line a pay stub needs, on made-up numbers. The totals add up. */
function Statement() {
  const rows = (title: string, list: [string, string, string?][]) => <><h3>{title}</h3><dl className="facts">{list.map(([a, b, c]) => <div key={a}><dt>{a}</dt><dd>{b}{c && <small>{c}</small>}</dd></div>)}</dl></>;
  return (
    <div className="statement">
      {rows("Who and when", [["Employer", "Your restaurant"], ["Employee", "Carmen V., Runner"], ["Pay period", "Monday to Sunday, weekly"]])}
      {rows("Earned", [["Regular hours", "$357.53", "31.5 at $11.35"], ["Overtime", "$0.00", "0 at $19.85"], ["Tips", "$742.60"], ["Total", "$1,100.13"]])}
      <p className="note">Tips count for $5.65 an hour toward the $17.00 minimum wage.</p>
      {rows("Taken out", [["Federal income tax", "$78.40"], ["Social Security", "$68.21"], ["Medicare", "$15.95"], ["State tax", "$44.10"], ["City tax", "$31.20"], ["Family leave", "$4.27"], ["Disability", "$0.60"], ["Total", "$242.73"]])}
      {rows("What you take home", [["Net pay", "$857.40"]])}
      {rows("Leave left", [["Paid sick leave", "24 hours"], ["Vacation", "16 hours"]])}
    </div>
  );
}
