import { useState } from "react";
import { addDays, dateOf, type AssignedShift, type LocalDate } from "@rpm/core";
import type { Act, Demo } from "./demo.js";
import { Big, LangPick } from "./Device.js";
import { FirstLang } from "./HireSide.js";
import { firstPayday, type Hire } from "./hire.js";
import { firstDayOff } from "./houserules.js";
import { useHouse } from "./HouseRules.js";
import { localToday, mondayOf } from "./model.js";
import { HrCall } from "./HrCall.js";
import { SampleHero } from "./Sample.js";
import { Icon, Segmented, type IconName } from "./ui.js";
import { WORDS, jobName, sayDate, sayDay, sayTime, type Lang, type Words } from "./words/index.js";

const TABS = ["home", "schedule", "tips", "pay", "off", "ask"] as const;
type Tab = (typeof TABS)[number];
const TAB_ICON: Record<Tab, IconName> = { home: "home", schedule: "calendar", tips: "pay", pay: "dollar", off: "sun", ask: "question" };
type Pair = readonly string[];

const Facts = ({ rows }: { rows: readonly (readonly [string, string, string?])[] }) => <dl className="facts">{rows.map(([a, b, c]) => <div key={a}><dt>{a}</dt><dd>{b}{c && <small>{c}</small>}</dd></div>)}</dl>;
const Bar = ({ w, tab, go }: { w: Words; tab: Tab; go: (t: Tab) => void }) => <nav aria-label={w.tabs.home}>{TABS.map((t) => <button key={t} aria-pressed={t === tab} onClick={() => go(t)}><Icon name={TAB_ICON[t]} />{w.tabs[t]}</button>)}</nav>;

export interface NewHire { hire: Hire; shifts: readonly AssignedShift[]; /** Who else works that day in the same position. */ mates: readonly string[]; rateCents: number; tipped: boolean; /** Null when pay isn't weekly. */ weekly: boolean; sick: { hours: number; from?: LocalDate } | null }

/** What each person has on their own phone. */
export function StaffApp({ demo, act, joined, save }: { demo: Demo; act: Act; joined: readonly NewHire[]; save: (h: Hire, label: string) => void }) {
  const [who, setWho] = useState(joined[0]?.hire.id ?? "later");
  const me = joined.find((x) => x.hire.id === who);
  return (
    <>
      <SampleHero title="Your staff's app" sub="What each person sees on their own phone" needs="your team has sign-ins" />
      <main className="wrap">
        {joined.length > 0 && <Segmented label="Whose phone" value={who} options={[...joined.map((x) => ({ id: x.hire.id, label: `${x.hire.name}, first week` })), { id: "later", label: "After a few weeks" }]} onChange={setWho} />}
        <div className="phone">{me ? <NewHirePhone key={who} me={me} demo={demo} act={act} save={save} /> : <LaterPhone demo={demo} act={act} />}</div>
      </main>
    </>
  );
}

/** Someone who was just hired: their own first shift, and nothing that hasn't happened yet. */
export function NewHirePhone({ me, demo, act, save }: { me: NewHire; demo: Demo; act: Act; save: (h: Hire, label: string) => void }) {
  const [tab, setTab] = useState<Tab>("home");
  const [hr, setHr] = useState(false);
  const house = useHouse();
  const { hire: h, shifts } = me;
  const { lang } = h;
  const w = WORDS[lang];
  const m = w.mine;
  const first = shifts[0];
  const got = (id: string) => demo.done?.[`new:${h.id}:${id}`];
  const put = (id: string, v: string | null, label: string) => act(`new:${h.id}:${id}`, v, label);
  const end = (s: AssignedShift) => (house.untilCut ? (s.part === "close" ? w.app.toClose : w.app.untilCut) : w.app.to(sayTime(s.end)));
  const monday = mondayOf(first ? dateOf(first.start) : localToday());
  const payday = first && me.weekly ? sayDate(lang, firstPayday(dateOf(first.start))) : null;
  return <>
    <div className="phone-body" lang={lang} key={`${tab}${hr}`}>
      <LangPick lang={lang} setLang={(l) => save({ ...h, lang: l }, `${h.name} reads it in ${WORDS[l].name}`)} />
      {hr ? <HrCall lang={lang} sent={got("hr")} send={(x) => put("hr", x, x ? "Sent to HR. Sample, nobody was contacted" : "Taken back")} close={() => setHr(false)} />
        : tab === "home" ? <><h2>{m.hi(h.name.split(" ")[0]!)}</h2>
          {first ? <section className="when"><Icon name="calendar" /><span><small>{m.first}</small><b>{sayDate(lang, dateOf(first.start))}</b><b className="large">{sayTime(first.start)}</b><small>{jobName(lang, first.roleId)}, {end(first)}</small></span></section> : <p>{w.paper.noShift}</p>}
          {first && (h.coming ? <p className="got"><Icon name="check" />{m.said}</p> : <button className="primary" onClick={() => save({ ...h, coming: true }, `${h.name} will be at the first shift`)}>{m.coming}</button>)}
          <ul className="plain icons"><li><Icon name="phone" />{house.clock === "ipad" ? m.ipad : m.pos}</li>{me.mates.length > 0 && <li><Icon name="people" />{m.with} {me.mates.join(", ")}</li>}</ul>
          <h3>{m.todo}</h3><section><b>{m.training}</b><p>{m.trainingNote}</p>{got("training") ? <p className="got"><Icon name="check" />{m.trainingDone}</p> : <button className="secondary" onClick={() => put("training", "yes", "Training marked done. Sample")}><Icon name="play" />{m.trainingGo}</button>}<p className="note">{m.trainingSample}</p></section></>
        : tab === "schedule" ? <><h2>{m.week}</h2>{first ? <Facts rows={[0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n)).map((d) => { const s = shifts.find((x) => dateOf(x.start) === d); return [sayDate(lang, d), s ? sayTime(s.start) : m.offDay, s ? end(s) : undefined] as const; }).map(([a, b, c]) => (c ? [a, b, c] as const : [a, b] as const))} /> : <p>{m.none}</p>}</>
        : tab === "tips" ? <><h2>{m.tips}</h2><section className="when"><Icon name="pay" /><span><b>{m.tipsNote}</b></span></section>{me.tipped && <p>{demo.direct ? m.direct : m.pool}</p>}</>
        : tab === "pay" ? <><h2>{m.pay}</h2><section className="when"><Icon name="dollar" /><span><small>{m.payHour}</small><b className="large">${(me.rateCents / 100).toFixed(2)}</b><b>{w.offer.hour}</b></span></section><Facts rows={[[m.payday, payday ?? m.paydayAsk], [m.bank, w.paper[(h.paper?.["how"] ?? "bank") as "bank" | "card" | "check"]]]} /></>
        : tab === "off" ? <><h2>{m.off}</h2>{me.sick && <Facts rows={[me.sick.from ? [m.sick, m.hoursLeft(me.sick.hours), m.from(sayDate(lang, me.sick.from))] : [m.sick, m.hoursLeft(me.sick.hours)]]} />}<p className="note">{m.sickNote}</p>{got("off") ? <p className="got"><Icon name="check" />{m.asked}</p> : <button className="secondary" onClick={() => put("off", "yes", "Asked for a day off. Sample")}><Icon name="sun" />{m.askOff}</button>}</>
        : <><h2>{m.help}</h2><p className="said">{m.q}</p><p>{payday ? m.a(payday) : m.paydayAsk}</p><div className="bigs"><Big icon="chat" label={m.hr} note={m.hrNote} onClick={() => setHr(true)} /></div></>}
    </div>
    <Bar w={w} tab={tab} go={(t) => { setTab(t); setHr(false); }} />
  </>;
}

/** The same app once there are nights, tips and pay to look at. */
function LaterPhone({ demo, act }: { demo: Demo; act: Act }) {
  const [tab, setTab] = useState<Tab>("home");
  const [lang, setLang] = useState<Lang | null>(null);
  const [hr, setHr] = useState(false);
  const [statement, setStatement] = useState(false);
  const house = useHouse();
  if (!lang) return <FirstLang pick={setLang} />;
  const w = WORDS[lang];
  const a = w.app;
  const m = w.mine;
  const free = sayDate(lang, firstDayOff(house, localToday()));
  const got = (id: string) => demo.done?.[`staff:${id}`];
  /** Saved in English for the manager, shown in whatever they read. */
  const choose = (id: string, words: Pair, en: Pair) => {
    const i = en.indexOf(got(id) ?? "");
    return got(id) ? <p className="got"><Icon name="check" />{i < 0 ? a.sent : words[i]}<button className="link" onClick={() => act(`staff:${id}`, null, "Taken back")}>{w.change}</button></p> : <div className="stack">{words.map((x, n) => <button key={x} className={n ? "secondary" : "primary"} onClick={() => act(`staff:${id}`, en[n]!, en[n]!)}>{x}</button>)}</div>;
  };
  const e = WORDS.en.app;
  /** Monday of the made-up week. */
  const day = (n: number) => sayDay(lang, addDays(mondayOf(localToday()), n), "long");
  const until = (t: string, closer = false) => (house.untilCut ? (closer ? a.toClose : a.untilCut) : a.to(t));
  return <>
    <div className="phone-body" lang={lang} key={`${tab}${hr}`}>
      <LangPick lang={lang} setLang={setLang} />
      {hr ? <HrCall lang={lang} sent={got("hr")} send={(x) => act("staff:hr", x, x ? "Sent to HR. Sample, nobody was contacted" : "Taken back")} close={() => setHr(false)} />
        : tab === "home" ? <><h2>{m.hi("Carmen")}</h2>
          <section className="when"><Icon name="calendar" /><span><small>{a.tonight}, {jobName(lang, "runner")}</small><b className="large">4:30 pm</b><small>{until("11:30 pm")}</small></span></section>
          <ul className="plain icons"><li><Icon name="people" />{a.meeting}</li><li><Icon name="phone" />{house.clock === "ipad" ? m.ipad : m.pos}</li></ul>{choose("in", a.in, e.in)}
          <section className="alerting"><small>{a.lastNight}</small><b>{a.outTitle}</b><p>{a.outNote}</p>{choose("out", a.out, e.out)}</section>
          <section><small>{a.lastNight}</small><b>{a.mealTitle}</b><p>{a.mealNote}</p>{choose("meal", a.meal, e.meal)}</section>
          <section><b>{a.swapTitle}</b><p>{a.swapBody} {house.swapAlone ? a.swapAlone : a.swapWaits}</p>{choose("swap", a.swap, e.swap)}</section>
          <section><b>{a.notes}</b><p>{a.notesBody}</p></section></>
        : tab === "schedule" ? <><h2>{m.week}</h2><Facts rows={[[day(0), m.offDay], [day(1), "5:00 pm", a.worked("6.25")], [day(2), "5:00 pm", a.worked("6.5")], [day(3), "4:30 pm", a.worked("7.25")], [day(4), "4:30 pm", `${a.tonight}, ${until("11:30 pm")}`], [day(5), "4:30 pm", until("12:00 am", true)], [day(6), m.offDay]]} />
          <section><b>{a.openTitle}</b><p>{a.openBody}</p>{choose("open", a.open, e.open)}</section></>
        : tab === "tips" ? <><h2>{m.tips}</h2><section className="when"><Icon name="pay" /><span><small>{a.lastNight}</small><b className="large">$178.40</b><small>{demo.direct ? a.own : a.pool}</small></span></section><Facts rows={[[a.soFar, "$594.10"], [a.hours, "20"], [a.anHour, "$29.71"]]} /><Facts rows={[[day(1), "$203.90"], [day(2), "$211.80"], [day(3), "$178.40"], [day(4), a.after]]} /><section><b>{a.wrong}</b><p>{a.wrongNote}</p>{choose("ask-tips", a.askTips, e.askTips)}</section><p className="note">{a.onlyYou}</p></>
        : tab === "pay" ? <><h2>{m.pay}</h2><section className="when"><Icon name="dollar" /><span><small>{a.paid}</small><b className="large">$857.40</b><small>{a.bank}</small></span></section><Facts rows={[[a.wages, "$357.53", "31.5 × $11.35"], [a.tips, "$742.60"], [a.before, "$1,100.13"], [a.taxes, "−$242.73"], [a.home, "$857.40"]]} /><button className="secondary" aria-expanded={statement} onClick={() => setStatement(!statement)}>{statement ? a.hide : a.full}</button>{statement && <>{lang !== "en" && <p className="note">{a.statementNote}</p>}<Statement /></>}</>
        : tab === "off" ? <><h2>{m.off}</h2><section><b>{a.sickTitle}</b><p>{m.sickNote}</p>{choose("sick", a.sick, e.sick)}</section><Facts rows={[[m.sick, m.hoursLeft(24)], [a.vacation, m.hoursLeft(16)]]} /><section><b>{a.dayTitle}</b><p>{house.askDays ? a.dayNote(free) : a.dayAny}</p>{choose("off", a.day, e.day)}</section></>
        : <><h2>{m.help}</h2><p className="said">{a.q}</p><p>{a.a}</p><div className="bigs"><Big icon="chat" label={m.hr} note={m.hrNote} onClick={() => setHr(true)} /></div></>}
    </div>
    <Bar w={w} tab={tab} go={(t) => { setTab(t); setHr(false); }} />
  </>;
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
