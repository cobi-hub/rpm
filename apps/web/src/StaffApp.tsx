import { useState } from "react";
import type { Act, Demo } from "./demo.js";
import { SampleHero } from "./Sample.js";

const TABS = ["Home", "Schedule", "Tips", "Pay", "Time off", "Ask"] as const;
type Tab = (typeof TABS)[number];
const ASK = {
  English: { q: "Why were my tips lower Thursday?", a: "Thursday's pool was $3,357.95. You worked 5 hours, so your share was $75.70. On Wednesday you worked 6.5 hours and got $93.67. Your points didn't change.", hr: "Talk to HR. Your manager won't see it." },
  Español: { q: "¿Por qué mis propinas bajaron el jueves?", a: "El fondo del jueves fue de $3,357.95. Trabajaste 5 horas y tu parte fue de $75.70. El miércoles trabajaste 6.5 horas y recibiste $93.67. Tus puntos no cambiaron.", hr: "Hablar con Recursos Humanos. Tu gerente no lo verá." },
  中文: { q: "为什么周四的小费比周三少？", a: "周四小费池是 $3,357.95。你工作了 5 小时，分到 $75.70。周三你工作了 6.5 小时，分到 $93.67。你的分数没有变。", hr: "联系人力资源。你的经理看不到。" },
} as const;

/** What staff would have on their own phones. */
export function StaffApp({ demo, act }: { demo: Demo; act: Act }) {
  const [tab, setTab] = useState<Tab>("Home");
  const [lang, setLang] = useState<keyof typeof ASK>("English");
  const [hr, setHr] = useState(false);
  const got = (id: string) => demo.done?.[`staff:${id}`];
  const choose = (id: string, yes: string, no: string) => got(id) ? <p className="answered">{got(id) === "Clock in" ? "Clocked in at 4:28 pm" : got(id)} <button className="link" onClick={() => act(`staff:${id}`, null, "Taken back")}>Change</button></p> : <div className="row"><button className="secondary" onClick={() => act(`staff:${id}`, no, no)}>{no}</button><button className="primary" onClick={() => act(`staff:${id}`, yes, yes)}>{yes}</button></div>;
  const facts = (rows: [string, string, string?][]) => <dl className="facts">{rows.map(([a, b, c]) => <div key={a}><dt>{a}</dt><dd>{b}{c && <small>{c}</small>}</dd></div>)}</dl>;
  return (
    <>
      <SampleHero title="Your staff's app" sub="What each person will see on their own phone" needs="your team has sign-ins" />
      <main className="wrap">
        <div className="phone">
          <div className="phone-body" key={tab}>
            {tab === "Home" ? <><h2>Hi, Carmen</h2><section><small>Tonight, Runner</small><b className="large">4:30 pm to close</b><p>Pre-shift at 4:15 with Rita.</p>{choose("in", "Clock in", "Running late")}</section>
                <section><b>Notes for tonight</b><p>Party of 20 in the back room at 7:30. The branzino is out, offer the orata.</p></section>
                <section><b>Theo wants to swap</b><p>Your Saturday dinner for his Sunday brunch. Rita has the last word.</p>{choose("swap", "Accept", "No thanks")}</section></>
              : tab === "Schedule" ? <><h2>My schedule</h2>{facts([["Mon", "Off"], ["Tue", "5:00 to 11:00 pm", "Worked 6.25 hours"], ["Wed", "5:00 to 11:30 pm", "Worked 6.5 hours"], ["Thu", "4:30 to 11:30 pm", "Worked 7.25 hours"], ["Fri", "4:30 pm to close", "Tonight"], ["Sat", "4:30 pm to close"], ["Sun", "Off"]])}
                <section><b>Open shift Wednesday</b><p>Runner, 5:00 pm. Adds 6 hours, no overtime.</p>{choose("open", "Pick it up", "Not this one")}</section></>
              : tab === "Tips" ? <><h2>My tips</h2><section><small>Last night, closed</small><b className="large">$178.40</b><p>{demo.direct ? "From your own checks." : "From a pool of $3,357.95."}</p></section>{facts([["This week", "$742.60"], ["Hours", "31.5"], ["Tips an hour", "$23.57"]])}<p className="note">{demo.direct ? "You see your own tips. Nobody else does." : "You see the pool and your own share. Nobody sees yours."}</p></>
              : tab === "Pay" ? <><h2>My pay</h2><section><small>Paid today</small><b className="large">$857.40</b><p>Direct deposit</p></section>{facts([["Wages", "$357.53", "31.5 hours at $11.35"], ["Tips", "$742.60"], ["Before taxes", "$1,100.13"], ["Taxes and deductions", "−$242.73"], ["Take-home", "$857.40"]])}</>
              : tab === "Time off" ? <><h2>Time off</h2>{facts([["Paid sick leave", "24 hours left"], ["Vacation", "16 hours left"]])}<section><b>Sunday off?</b><p>Ask for the day. Rita answers it.</p>{choose("off", "Asked for Sunday off", "Never mind")}</section></>
              : <><h2>Ask anything</h2><div className="quick start">{(Object.keys(ASK) as (keyof typeof ASK)[]).map((l) => <button key={l} aria-pressed={l === lang} onClick={() => setLang(l)}>{l}</button>)}</div><p className="said">{ASK[lang].q}</p><p>{ASK[lang].a}</p><button className="secondary" onClick={() => setHr(!hr)} aria-expanded={hr}>{ASK[lang].hr}</button>
                {hr && <section><b>How do you want to talk?</b><p>A video call, a phone call, or in writing. You can leave your name off a written report. A call is only recorded if everyone agrees first.</p></section>}</>}
          </div>
          <nav aria-label="Staff app">{TABS.map((t) => <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>)}</nav>
        </div>
      </main>
    </>
  );
}
