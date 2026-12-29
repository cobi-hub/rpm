import { useEffect, useRef, useState, type ReactNode } from "react";
import { addDays, dateOf, type LocalDate, type Location } from "@rpm/core";
import { LangPick } from "./Device.js";
import { MANAGER, checkBy, daysOf, newCarmen, noticesFor, payOf, type Hire, type Job, type Offer } from "./hire.js";
import { localToday } from "./model.js";
import { Icon } from "./ui.js";
import { useReader } from "./voice.js";
import { LANGS, WORDS, jobName, sayDate, sayDay, sayTime, type Lang } from "./words/index.js";

/*
 * The new hire's eight screens on the restaurant's iPad. Their order, questions and wording are the wireframes'
 * (Restaurant People App Wireframes, "iPad onboarding"). Don't add questions here that aren't in them.
 */
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const cap = (name: string) => name.split(" ")[0]!;
/** January 5, 2026 was a Monday. Only the names of the days are used. */
const dayName = (l: Lang, d: number) => sayDay(l, addDays("2026-01-05", d));
const month = (l: Lang, m: string) => new Intl.DateTimeFormat(WORDS[l].locale, { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T12:00:00Z`));

/** The first screen of the phone app: two big names, each in its own language. */
export function FirstLang({ pick }: { pick: (l: Lang) => void }) {
  return <div className="ask first-lang"><div className="ask-body"><span className="ask-icon"><Icon name="chat" /></span><h1>{LANGS.map((l) => <span key={l} lang={l}>{WORDS[l].pickLang}</span>)}</h1>{LANGS.map((l) => <button type="button" className="big" lang={l} key={l} onClick={() => pick(l)}><span><b>{WORDS[l].name}</b></span><Icon name="right" /></button>)}</div></div>;
}

export interface Place { restaurant: string; house: Location; /** Paid every Friday. */ weekly: boolean; /** Tips go into one pool. */ pooled: boolean; tipped: (roleId: string) => boolean }

/** One of the eight screens: where you are on top, two cards, back and on at the bottom. */
function Screen({ at, lang, setLang, say, back, next, hint, wide, children }: { at: number; lang: Lang; setLang: (l: Lang) => void; /** Read aloud. */ say: string; back?: (() => void) | undefined; next?: ReactNode; hint?: string | undefined; wide?: "left" | "right"; children: ReactNode }) {
  const w = WORDS[lang];
  const { reading, read } = useReader(w.voice);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.closest(".ipad-page")?.scrollTo(0, 0); }, [at]);
  return (
    <div className="onb" lang={lang} key={at} ref={top}>
      <div className="onb-top">
        <ol className="onb-steps" aria-label={w.stepOf(at + 1, w.steps.length)}>{w.steps.map((s, i) => <li key={s} className={i < at ? "was" : i === at ? "here" : ""} {...(i === at ? { "aria-current": "step" as const } : {})}><i>{i < at || at === 7 ? <Icon name="check" /> : i + 1}</i><span>{s}</span></li>)}</ol>
        <button type="button" className="hear" aria-pressed={reading} onClick={() => read(say)}><Icon name="sound" />{reading ? w.stop : w.listen}</button>
        <LangPick lang={lang} setLang={setLang} />
      </div>
      <div className={`onb-cards${wide ? ` ${wide}` : ""}`}>{children}</div>
      <div className="onb-foot">{back ? <button type="button" className="secondary" onClick={back}>{w.back}</button> : <span />}{hint && <p>{w.todo} <b>{hint}</b></p>}{next}</div>
    </div>
  );
}
const Field = ({ label, value, half }: { label: string; value: string; half?: boolean }) => <label className={`onb-field${half ? " half" : ""}`}><span>{label}</span><input readOnly value={value} /></label>;
const Rows = ({ rows }: { rows: readonly (readonly [string, string] | null | false)[] }) => <dl className="facts">{rows.map((r) => r && <div key={r[0]}><dt>{r[0]}</dt><dd>{r[1]}</dd></div>)}</dl>;
const Pick = ({ label, note, on, onClick }: { label: string; note?: string; on: boolean; onClick: () => void }) => <button type="button" className="onb-pick" aria-pressed={on} onClick={onClick}><span>{label}{note && <small>{note}</small>}</span>{on && <Icon name="check" />}</button>;
const Tick = ({ label, on, set }: { label: string; on: boolean; set: (on: boolean) => void }) => <label className="tick"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /><span>{label}</span></label>;
function Sign({ label, lang, on, set }: { label: string; lang: Lang; on: boolean; set: () => void }) {
  return on ? <p className="got onb-signed"><Icon name="check" />{WORDS[lang].signed}</p> : <div><button type="button" className="tap-sign" onClick={set}><Icon name="pen" />{label}</button><small className="note">{WORDS[lang].sampleSign}</small></div>;
}
const Stepper = ({ label, value, less, more, w }: { label: string; value: string; less: (() => void) | false; more: () => void; w: string }) => <div className="onb-field"><span>{label}</span><div className="stepper"><button type="button" aria-label={`− ${w}`} disabled={!less} onClick={() => less && less()}>−</button><b>{value}</b><button type="button" aria-label={`+ ${w}`} onClick={more}>+</button></div></div>;

/** Screens 1 and 2: language, then the application. Already filled in for one made-up person. */
export function Apply({ jobs, place, send, done }: { jobs: readonly string[]; place: Place; send: (h: Hire) => void; done: () => void }) {
  const [n, setN] = useState(0);
  const [h, setH] = useState(() => newCarmen("en"));
  const { lang } = h;
  const w = WORDS[lang];
  const a = w.apply;
  const set = (p: Partial<Hire>) => setH({ ...h, ...p });
  const setLang = (l: Lang) => set({ lang: l });
  const role = jobName(lang, h.roleId);
  if (n === 0) {
    const s = w.welcome;
    const item = (k: number, label: string) => <li><i>{k}</i>{label}</li>;
    return <Screen at={0} {...{ lang, setLang }} say={[s.title(place.restaurant), s.intro(role), s.choose].join(" ")} hint={undefined} next={<button className="primary" onClick={() => setN(1)}>{s.start}</button>}>
      <div className="onb-plain"><h1>{s.title(place.restaurant)}</h1><p className="lead">{s.intro(role)}</p>
        <section><h3>{s.today}</h3><ul className="onb-list">{item(2, s.worked)}{item(3, s.meet)}</ul><h3>{s.after}</h3><ul className="onb-list">{item(4, s.photo)}{item(5, s.i9)}{item(6, s.taxes)}</ul></section>
        <p className="note">{s.only}</p></div>
      <div className="onb-plain"><h2>{s.choose}</h2><p>{s.follows}</p><div className="onb-langs">{LANGS.map((l) => <button type="button" key={l} lang={l} className="big" aria-pressed={l === lang} onClick={() => setLang(l)}><span><b>{WORDS[l].name}</b></span>{l === lang && <Icon name="check" />}</button>)}</div><p className="note">{s.here(MANAGER)}</p></div>
    </Screen>;
  }
  if (n === 2) return <Screen at={1} {...{ lang, setLang }} say={`${a.sent}. ${a.sentNote}`} next={<button className="primary" onClick={done}>{a.give}</button>}><div className="onb-plain onb-mid"><span className="ask-icon"><Icon name="check" /></span><h1>{a.sent}</h1><p className="lead">{a.sentNote}</p></div></Screen>;
  const meals = h.meals!;
  const flip = (m: string) => { const next = meals.includes(m) ? meals.filter((x) => x !== m) : [...meals, m]; set({ meals: next, days: daysOf(next) }); };
  const worked = (j: Job) => a.years(Math.floor(j.months / 12), j.months % 12);
  return <Screen at={1} {...{ lang, setLang }} say={[a.about, a.when, a.hours, a.past, a.share(place.restaurant), `${a.not} ${a.notWhat}`].join(". ")} back={() => setN(0)} hint={meals.length ? undefined : a.when} next={<button className="primary" disabled={!meals.length} onClick={() => { send(h); setN(2); }}>{a.submit}</button>}>
    <section><h1>{a.about}</h1>
      <div className="onb-fields"><Field half label={a.first} value="Carmen" /><Field half label={a.last} value="Vega" /><Field half label={a.phone} value="(555) 010-0100" /><Field half label={a.email} value="carmen@example.com" />
        <label className="onb-field"><span>{a.for}</span><select value={h.roleId} onChange={(e) => set({ roleId: e.target.value })}>{jobs.map((j) => <option key={j} value={j}>{jobName(lang, j)} · {place.restaurant}</option>)}</select></label></div>
      <h3>{a.when}</h3>
      <table className="onb-days"><thead><tr><td />{[0, 1, 2, 3, 4, 5, 6].map((d) => <th key={d} scope="col">{dayName(lang, d)}</th>)}</tr></thead><tbody>{([["L", a.lunch], ["D", a.dinner]] as const).map(([k, label]) => <tr key={k}><th scope="row">{label}</th>{[0, 1, 2, 3, 4, 5, 6].map((d) => <td key={d}><button type="button" aria-pressed={meals.includes(`${d}${k}`)} aria-label={`${dayName(lang, d)}, ${label}`} onClick={() => flip(`${d}${k}`)}>{meals.includes(`${d}${k}`) ? <Icon name="check" /> : "–"}</button></td>)}</tr>)}</tbody></table>
      <Stepper label={a.hours} value={String(h.hours)} w={a.hours} less={h.hours > 4 && (() => set({ hours: h.hours - 4 }))} more={() => set({ hours: Math.min(60, h.hours + 4) })} />
    </section>
    <section><div className="onb-head"><h2>{a.past}</h2><small>{a.titles}</small></div>
      <ul className="onb-jobs">{h.jobs.map((j) => <li key={j.at}><span><b>{j.at === "sample" ? a.addSample : j.at}</b> · {jobName(lang, j.role)}<small>{a.span(month(lang, j.from!), month(lang, j.to!))} · {worked(j)}</small></span><em className={j.verified ? "ok" : ""}>{j.verified ? a.verified : a.asked}</em></li>)}</ul>
      {!h.jobs.some((j) => j.at === "sample") && <button type="button" className="onb-add" onClick={() => set({ jobs: [...h.jobs, { role: "host", months: 16, at: "sample", from: "2021-01", to: "2022-05" }] })}>{a.add}</button>}
      <Tick label={a.share(place.restaurant)} on={h.mayAsk} set={(on) => set({ mayAsk: on })} />
      <p className="onb-note"><b>{a.not}</b> {a.notWhat}</p>
    </section>
  </Screen>;
}

const LAW: Partial<Record<Location["jurisdiction"], string>> = { "US-NY-NYC": "NYC Fair Chance Act", "US-CA": "California Fair Chance Act" };

/** Screen 3: the offer. */
function OfferPage({ h, o, save, place }: { h: Hire; o: Offer; save: (h: Hire, label: string) => void; place: Place }) {
  const [signed, setSigned] = useState(false);
  const { lang } = h;
  const w = WORDS[lang];
  const t = w.offer;
  const tipped = place.tipped(h.roleId);
  const pay = payOf(place.house, tipped, o.firstDay, o.rateCents);
  const job = jobName(lang, h.roleId);
  const law = LAW[place.house.jurisdiction] ?? "";
  const start = `${sayDate(lang, o.firstDay)}${o.time ? `, ${sayTime(o.time)}` : ""}`;
  const wage = `${money(o.rateCents)} ${t.hour}${tipped ? ` ${t.plusTips}` : ""}`;
  const base = { at: 2, lang, setLang: (l: Lang) => save({ ...h, lang: l }, `${h.name} reads it in ${WORDS[l].name}`) };
  const step = (k: number, state: "was" | "here" | "", title: string, note: string) => <li className={state}><i>{state === "was" ? <Icon name="check" /> : k}</i><span><b>{title}</b>{note && <small>{note}</small>}</span></li>;
  return <Screen {...base} wide="left" say={[t.title(place.restaurant), `${t.position}: ${job}`, `${t.start}: ${start}`, `${t.pay}: ${wage}`, t.if].join(". ")} hint={signed ? undefined : t.sign} next={<button className="primary" disabled={!signed} onClick={() => { const { question: _q, ...rest } = h; save({ ...rest, step: "paper", paper: {} }, `${h.name} took the job`); }}>{t.accept}</button>}>
    <section><h1>{t.title(place.restaurant)}</h1>
      <Rows rows={[[t.position, t.byHour(job)], [t.start, start], [t.pay, wage], pay.credit > 0 && [t.credit, t.creditOf(money(pay.credit), money(pay.min))], [t.schedule, t.about(o.hours, h.days.map((d) => dayName(lang, d)).join(", "))], [t.payday, place.weekly ? t.friday : t.askPayday]]} />
      <p className="onb-chips">{t.inside} <span>{t.letter}</span><span>{t.nda}</span>{tipped && place.pooled && <span>{t.pool}</span>}<small>{t.sample}</small></p>
      <p>{t.if}</p>
      <div className="onb-end"><Sign label={t.sign} lang={lang} on={signed} set={() => setSigned(true)} />
        {h.question ? <p className="got"><Icon name="chat" />{t.asked}</p> : <div className="row start"><button className="secondary" onClick={() => { const { offer: _o, ...rest } = h; save({ ...rest, declined: true, step: "interview" }, `${h.name} said no to the offer`); }}>{t.decline}</button><button className="secondary" onClick={() => save({ ...h, question: "asked" }, `${h.name} has a question about the offer`)}>{t.ask}</button></div>}</div>
    </section>
    <section><h2>{t.where}</h2><ol className="onb-list where">{step(1, "was", t.applied, h.applied ? sayDate(lang, h.applied) : "")}{step(2, "was", t.interviewed(MANAGER), h.interview && dateOf(h.interview) <= localToday() ? sayDate(lang, dateOf(h.interview)) : "")}{step(3, "here", t.now, t.today)}{step(4, "", t.docs, t.docsNote(cap(MANAGER)))}{step(5, "", t.taxes, t.taxesNote)}</ol><p className="onb-note onb-end">{t.check(law)}</p></section>
  </Screen>;
}

const LISTS = ["A", "B", "C"] as const;
/** Form I-9 is in English. Their language stands beside it. */
const STATUS = ["A citizen of the United States", "A noncitizen national of the U.S.", "A lawful permanent resident", "A noncitizen authorized to work"];

/** Screens 4 to 7: photo and ID, Form I-9, tax and pay, notices. Keeps which button was tapped, never what a real form holds. */
function Papers({ h, o, save, finish, place }: { h: Hire; o: Offer; save: (h: Hire, label: string) => void; finish: (h: Hire) => void; place: Place }) {
  const got = h.paper ?? {};
  const [n, setN] = useState(() => (got["scans"] && got["photo"] ? (got["examined"] && got["sign2"] ? (got["signTax"] ? 6 : 5) : 4) : 3));
  const [open, setOpen] = useState(0);
  const [help, setHelp] = useState<string | null>(null);
  const [mailed, setMailed] = useState(false);
  const { lang } = h;
  const w = WORDS[lang];
  const p = w.paper;
  const j = place.house.jurisdiction;
  const ny = j.startsWith("US-NY");
  const put = (v: Record<string, string>, more: Partial<Hire> = {}) => save({ ...h, ...more, paper: { ...got, ...v } }, `${h.name}'s paperwork saved`);
  const base = { lang, setLang: (l: Lang) => save({ ...h, lang: l }, `${h.name} reads it in ${WORDS[l].name}`), back: n > 3 ? () => setN(n - 1) : undefined };
  const on = (missing: string | undefined, go: () => void = () => setN(n + 1), label: string = p.next) => ({ hint: missing, next: <button className="primary" disabled={!!missing} onClick={go}>{label}</button> });
  const chosen = LISTS.filter((l) => got[`doc${l}`]);
  const lists = { A: p.a, B: p.b, C: p.c };
  const names = { A: p.listA, B: p.listB, C: p.listC };
  const nameOf = (l: "A" | "B" | "C") => lists[l][Number(got[`doc${l}`])]!;
  const scans = new Set((got["scans"] ?? "").split("").filter(Boolean));
  const tipped = place.tipped(h.roleId);
  const pay = payOf(place.house, tipped, o.firstDay, o.rateCents);
  const job = jobName(lang, h.roleId);

  if (n === 3) {
    const enough = !!got["docA"] || (!!got["docB"] && !!got["docC"]);
    const choose = (l: "A" | "B" | "C", i: number) => put(l === "A" ? { docA: String(i), docB: "", docC: "", scans: "" } : { docA: "", [`doc${l}`]: String(i), scans: [...scans].filter((x) => x !== l && x !== "A").join("") });
    const missing = !got["photo"] ? p.take : !got["clock"] ? p.clock : !enough ? p.docs : chosen.some((l) => !scans.has(l)) ? p.scan : undefined;
    return <Screen at={3} {...base} {...on(missing)} wide="right" say={[p.photo, p.photoNote, p.clock, p.clockNote, p.docs, p.docsNote].join(". ")}>
      <div className="onb-stack">
        <section><h1>{p.photo}</h1><div className="onb-photo"><Icon name={got["photo"] ? "face" : "camera"} />{got["photo"] ? <><em className="ok">{p.taken}</em><button className="secondary" onClick={() => put({ photo: "" })}>{p.again}</button></> : <button className="secondary" onClick={() => put({ photo: "yes" })}>{p.take}</button>}</div><p className="note">{p.photoNote}</p></section>
        <section><h3>{p.clock}</h3><p>{p.clockNote}</p><div className="onb-two"><Pick label={p.face} on={got["clock"] === "face"} onClick={() => put({ clock: "face" })} /><Pick label={p.pin} on={got["clock"] === "pin"} onClick={() => put({ clock: "pin" })} /></div></section>
      </div>
      <section><h2>{p.docs}</h2><p>{p.docsNote}</p>
        <div className="onb-three">{LISTS.map((l) => <div key={l}><h3>{names[l]}</h3>{lists[l].map((d, i) => <Pick key={d} label={d} on={got[`doc${l}`] === String(i)} onClick={() => choose(l, i)} />)}</div>)}</div>
        <details className="explain"><summary>{p.all}</summary><p>{p.allNote}</p></details>
        {chosen.length > 0 && <div className="onb-two">{chosen.map((l) => <div className="onb-scan" key={l}><Icon name="card" /><span><b>{nameOf(l)}</b>{scans.has(l) ? <em className="ok">{p.scanned}</em> : <button className="link" onClick={() => put({ scans: [...scans, l].join("") })}>{p.scan}</button>}</span></div>)}</div>}
        <p className="onb-note onb-end">{p.hand(cap(MANAGER))}</p>
      </section>
    </Screen>;
  }
  if (n === 4) {
    const missing = !got["status"] ? p.fits : !got["sign1"] ? p.signFinger : !got["examined"] ? p.section2 : !got["sign2"] ? p.managerSigns(cap(MANAGER)) : undefined;
    const beside = (english: string, theirs: string) => (lang === "en" || english === theirs ? english : `${english} · ${theirs}`);
    const e = WORDS.en.paper;
    return <Screen at={4} {...base} {...on(missing)} say={[p.section1, p.filled, p.fits, ...STATUS.map((_, i) => p.statusHelp[i]!), p.due1(sayDate(lang, o.firstDay))].join(". ")}>
      <section><div className="onb-head"><h1>{beside(e.section1, p.section1)} · {cap(h.name)}</h1><small>{p.filled}</small></div>
        <div className="onb-fields"><Field half label={beside(e.last, p.last)} value="Vega" /><Field half label={beside(e.first, p.first)} value="Carmen" /><Field half label={beside(e.middle, p.middle)} value="L" /><Field half label={beside(e.phone, p.phone)} value="" /><Field label={beside(e.address, p.address)} value={p.blank} /><Field half label={beside(e.birth, p.birth)} value={p.blank} /><Field half label={beside(e.ssn, p.ssn)} value="•••-••-••••" /></div>
        <h3>{p.fits}</h3><div className="onb-two">{STATUS.map((s, i) => <Pick key={s} label={s} {...(lang === "en" ? {} : { note: p.statusHelp[i]! })} on={got["status"] === String(i)} onClick={() => put({ status: String(i) })} />)}</div>
        <button type="button" className="onb-help" aria-expanded={help === "status"} onClick={() => setHelp(help === "status" ? null : "status")}><Icon name="question" />{p.unsure}</button>
        {help === "status" && <div className="onb-note"><ul>{STATUS.map((s, i) => <li key={s}><b>{s}</b><br />{p.statusHelp[i]}</li>)}</ul><p>{p.unsureNote}</p></div>}
        <Sign label={p.signFinger} lang={lang} on={!!got["sign1"]} set={() => put({ sign1: "yes" })} /><p className="note">{p.due1(sayDate(lang, o.firstDay))}</p></section>
      <section><div className="onb-head"><h2>{beside(e.section2, p.section2)} · {MANAGER}</h2><small>{p.inPerson}</small></div>
        {chosen.map((l) => <div className="onb-doc" key={l}><h3>{names[l]} · {nameOf(l)}</h3><div className="onb-fields"><Field half label={p.authority} value={p.blank} /><Field half label={p.number} value="•••• ••••" />{l !== "C" && <Field half label={p.expires} value={p.blank} />}</div></div>)}
        <Tick label={p.examined(cap(h.name))} on={!!got["examined"]} set={(x) => put({ examined: x ? "yes" : "", ...(x ? {} : { sign2: "" }) }, { checked: false })} />
        <Sign label={p.managerSigns(cap(MANAGER))} lang={lang} on={!!got["sign2"] && !!got["examined"]} set={() => put({ sign2: "yes" }, { checked: !!got["examined"] })} />
        <p className="note">{p.due2(sayDate(lang, checkBy(o.firstDay)))}</p></section>
    </Screen>;
  }
  if (n === 5) {
    const state = ny ? "New York Form IT-2104" : j === "US-CA" ? "California Form DE 4" : "";
    const forms = ny ? "W-4 + IT-2104" : j === "US-CA" ? "W-4 + DE 4" : "W-4";
    const deps = Number(got["deps"] ?? 0);
    const extra = Number(got["extra"] ?? 0);
    const missing = !got["filing"] ? p.filing : !got["signTax"] ? p.signTax(forms) : !got["how"] ? p.how : got["how"] === "bank" && !got["consent"] ? p.consent : undefined;
    const yesNo = (k: string, label: string, normal: string) => <div className="onb-field half"><span>{label}</span><div className="onb-two">{(["yes", "no"] as const).map((v) => <Pick key={v} label={w[v]} on={(got[k] ?? normal) === v} onClick={() => put({ [k]: v })} />)}</div></div>;
    const from = h.jobs.find((x) => x.verified)?.at;
    return <Screen at={5} {...base} {...on(missing)} say={[p.tax, p.taxNote(state), p.filing, `${p.dependents}: ${p.dependentsNote}`, p.how, p.howNote(ny)].join(". ")}>
      <section><h1>{p.tax}</h1><p>{p.taxNote(state)}</p><h3>{p.filing}</h3>
        <div className="onb-three">{(["single", "married", "head"] as const).map((k) => <Pick key={k} label={p[k]} on={got["filing"] === k} onClick={() => put({ filing: k })} />)}</div>
        <div className="onb-fields">{yesNo("moreJobs", p.more, "no")}{j === "US-NY-NYC" && yesNo("nyc", p.nyc, "yes")}</div>
        <div className="onb-two"><Stepper label={p.dependents} value={String(deps)} w={p.dependents} less={deps > 0 && (() => put({ deps: String(deps - 1) }))} more={() => put({ deps: String(deps + 1) })} /><Stepper label={p.extra} value={`$${extra}`} w={p.extra} less={extra > 0 && (() => put({ extra: String(extra - 5) }))} more={() => put({ extra: String(extra + 5) })} /></div>
        <p className="onb-note"><b>{p.dependents}:</b> {p.dependentsNote}</p>
        <div className="onb-end"><Sign label={p.signTax(forms)} lang={lang} on={!!got["signTax"]} set={() => put({ signTax: "yes" })} /></div></section>
      <section><h2>{p.how}</h2><p>{p.howNote(ny)}</p>
        <div className="onb-three">{(["bank", "card", "check"] as const).map((k) => <Pick key={k} label={p[k]} on={got["how"] === k} onClick={() => put({ how: k })} />)}</div>
        {got["how"] === "bank" && <>
          <div className="onb-fields"><Field half label={p.routing} value={got["bankFrom"] ? "•••••••••" : p.blank} /><Field half label={p.account} value={got["bankFrom"] ? "••••••••" : p.blank} /></div>
          <button type="button" className="onb-add" aria-pressed={got["bankFrom"] === "check"} onClick={() => put({ bankFrom: "check" })}>{got["bankFrom"] === "check" ? p.scanned : p.void}</button>
          <Tick label={p.consent} on={!!got["consent"]} set={(x) => put({ consent: x ? "yes" : "" })} />
          {from && <div className="onb-note onb-row"><span><b>{p.already}</b> {p.alreadyNote(from, place.restaurant)}</span><button className="primary" disabled={got["bankFrom"] === "rpm"} onClick={() => put({ bankFrom: "rpm" })}>{got["bankFrom"] === "rpm" ? p.using : p.useIt}</button></div>}
        </>}
        <p className="onb-note onb-row onb-end"><span>{job} · {money(o.rateCents)} {WORDS[lang].offer.hour}{pay.credit > 0 ? `, ${p.tippedWage}` : tipped ? ` ${w.offer.plusTips}` : ""}</span><small>{place.weekly ? p.weekly : w.offer.askPayday}</small></p></section>
    </Screen>;
  }
  const list = noticesFor(j);
  const seen = new Set((got["notices"] ?? "").split(",").filter(Boolean));
  const title = (k: (typeof list)[number][0]) => (k === "handbook" ? p.notices.handbook(place.restaurant) : k === "pay" && pay.credit > 0 ? p.notices.payTip : p.notices[k]);
  const [key, kind] = list[Math.min(open, list.length - 1)]!;
  const mark = () => [...new Set([...seen, key])].join(",");
  const all = list.every(([k]) => seen.has(k));
  const forward = () => { const now = new Set(mark().split(",")); put({ notices: mark() }); const later = list.findIndex(([k], i) => i > open && !now.has(k)); setMailed(false); setOpen(later >= 0 ? later : Math.max(0, list.findIndex(([k]) => !now.has(k)))); };
  const law = ny ? p.law.ny : j === "US-CA" ? p.law.ca : "";
  return <Screen at={6} {...base} wide="right" say={[title(key), key === "pay" ? `${w.offer.position}: ${job}. ${p.rate}: ${money(o.rateCents)}. ${p.overtime}: ${money(pay.overtime)}` : p.placeholder].join(". ")} next={all ? <button className="primary" onClick={() => finish(h)}>{p.finish}</button> : <button className="primary" onClick={forward}>{kind === "sign" ? p.signNext : p.readNext}</button>}>
    <div className="onb-stack"><div className="onb-head"><h1>{p.read}</h1><small>{p.doneOf(list.filter(([k]) => seen.has(k)).length, list.length)}</small></div>
      <ul className="onb-notices">{list.map(([k, how], i) => <li key={k}><button type="button" aria-current={i === open} onClick={() => { setOpen(i); setMailed(false); }}><span>{title(k)}</span><small className={seen.has(k) ? "ok" : ""}>{seen.has(k) ? (how === "sign" ? w.signed : p.wasRead) : i === open ? p.reading : how === "sign" ? p.toSign : p.toRead}</small></button></li>)}</ul></div>
    <section><h2>{title(key)}</h2>{key === "pay" ? <>
        <p className="note">{[law, p.files].filter(Boolean).join(" · ")}</p>
        <Rows rows={[[p.employer, place.restaurant], [w.offer.position, w.offer.byHour(job)], [p.rate, `${money(o.rateCents)} ${w.offer.hour}`], pay.credit > 0 && [p.creditTaken, w.offer.creditOf(money(pay.credit), money(pay.min))], [p.overtime, `${money(pay.overtime)} ${w.offer.hour}`], [p.payday, place.weekly ? w.offer.friday : w.offer.askPayday]]} />
        {tipped && <p className="onb-note">{pay.credit > 0 && p.makeUp(money(pay.min))} {place.pooled ? p.keepPool : p.keepOwn}</p>}<p className="got"><Icon name="check" />{p.language}</p></>
      : <p>{p.placeholder}</p>}
      <div className="onb-end">{kind === "sign" && <Sign key={key} label={p.signFinger} lang={lang} on={seen.has(key)} set={() => put({ notices: mark() })} />}{mailed ? <p className="note">{p.noEmail}</p> : <button className="link" onClick={() => setMailed(true)}>{p.emailCopy}</button>}</div></section>
  </Screen>;
}

/** Screen 8, once they are on the team and the schedule. */
function AllSet({ h, o, save, place, shift, phone, another, file }: { h: Hire; o: Offer; save: (h: Hire, label: string) => void; place: Place; shift: { start: string } | undefined; phone: () => void; another: () => void; file: () => void }) {
  const { lang } = h;
  const w = WORDS[lang];
  const p = w.paper;
  const job = jobName(lang, h.roleId);
  const when = shift && `${sayDate(lang, dateOf(shift.start))}, ${sayTime(shift.start)}`;
  const s = p.setUp;
  const list = [s.payroll, s.toast(job), place.tipped(h.roleId) && place.pooled && s.pool(job), when && s.shift(when), s.i9, s.notices(noticesFor(place.house.jurisdiction).length), s.report(sayDate(lang, addDays(o.firstDay, 20) as LocalDate)), s.training].filter((x): x is string => !!x);
  return <Screen at={7} lang={lang} setLang={(l) => save({ ...h, lang: l }, `${h.name} reads it in ${WORDS[l].name}`)} say={[p.done(cap(h.name)), when ? `${p.firstShift}: ${when}` : p.noShift].join(" ")} back={undefined} next={<div className="row"><button className="secondary" onClick={another}>{p.another}</button><button className="secondary" onClick={file}>{p.file}</button><button className="primary" onClick={phone}>{p.seePhone}</button></div>}>
    <div className="onb-plain"><span className="ask-icon"><Icon name="check" /></span><h1>{p.done(cap(h.name))}</h1><p className="lead">{when ? `${p.firstShift}: ${when} · ${job}` : p.noShift}</p><section><h3>{p.onPhone}</h3><p>{p.phoneNote(p.clockIn[h.paper?.["clock"] === "face" ? "face" : "pin"])}</p><p className="onb-chips"><span>{p.copies}</span><span>{p.goes}</span></p></section></div>
    <div className="onb-plain"><h2>{p.auto}</h2><ul className="onb-auto">{list.map((x) => <li key={x}><Icon name="check" />{x}</li>)}</ul><p className="note">{p.autoNote}</p></div>
  </Screen>;
}

/** Screens 3 to 8, for whichever one they are on. */
export function Onboard({ h, save, finish, place, shift, phone, another, file, close }: { h: Hire; save: (h: Hire, label: string) => void; finish: (h: Hire) => void; place: Place; shift: { start: string } | undefined; phone: () => void; another: () => void; file: () => void; close: () => void }) {
  const o = h.offer;
  if (h.step === "offered" && o) return <OfferPage {...{ h, o, save, place }} />;
  if (h.step === "paper" && o) return <Papers {...{ h, o, save, finish, place }} />;
  if (h.step === "hired" && o) return <AllSet {...{ h, o, save, place, shift, phone, another, file }} />;
  const t = WORDS[h.lang].offer;
  return <Screen at={2} lang={h.lang} setLang={(l) => save({ ...h, lang: l }, `${h.name} reads it in ${WORDS[l].name}`)} say={`${t.bye}. ${t.byeNote}`} next={<button className="primary" onClick={close}>{WORDS[h.lang].apply.give}</button>}><div className="onb-plain onb-mid"><h1>{t.bye}</h1><p className="lead">{t.byeNote}</p></div></Screen>;
}
