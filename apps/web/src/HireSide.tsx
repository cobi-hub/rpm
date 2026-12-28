import { useState } from "react";
import { addDays, type LocalDate, type Weekday } from "@rpm/core";
import { Ask, Big } from "./Device.js";
import { newCarmen, type Hire, type Job, type Topic } from "./hire.js";
import { Icon, type IconName } from "./ui.js";
import { LANGS, WORDS, jobName, sayDate, sayDay, sayTime, type Lang } from "./words/index.js";

const JOB_ICON: Record<string, IconName> = { runner: "tray", bartender: "glass" };
const on = (at: string) => at.slice(0, 10) as LocalDate;
/** January 5, 2026 was a Monday. Only the names of the days are used. */
const dayName = (l: Lang, d: number) => sayDay(l, addDays("2026-01-05", d), "long");
const worked = (l: Lang, j: Job) => WORDS[l].apply.years(Math.floor(j.months / 12), j.months % 12);

/** The first screen on any device: two big names, each in its own language. */
export function FirstLang({ pick }: { pick: (l: Lang) => void }) {
  return <div className="ask first-lang"><div className="ask-body"><span className="ask-icon"><Icon name="chat" /></span><h1>{LANGS.map((l) => <span key={l} lang={l}>{WORDS[l].pickLang}</span>)}</h1>{LANGS.map((l) => <button type="button" className="big" lang={l} key={l} onClick={() => pick(l)}><span><b>{WORDS[l].name}</b></span><Icon name="right" /></button>)}</div></div>;
}

/** Applying on the restaurant's iPad. Already filled in for one made-up person. */
export function Apply({ jobs, send, done }: { jobs: readonly string[]; send: (h: Hire) => void; done: () => void }) {
  const [lang, setLang] = useState<Lang | null>(null);
  const [n, setN] = useState(0);
  const [h, setH] = useState(() => newCarmen("en"));
  if (!lang) return <FirstLang pick={setLang} />;
  const w = WORDS[lang];
  const a = w.apply;
  const set = (p: Partial<Hire>) => setH({ ...h, ...p });
  const base = { lang, setLang, at: n, of: 7, back: n > 0 && n < 6 ? () => setN(n - 1) : undefined };
  const next = <button className="primary" onClick={() => setN(n + 1)}>{w.next}</button>;
  const flip = (d: Weekday) => set({ days: h.days.includes(d) ? h.days.filter((x) => x !== d) : [...h.days, d] });
  switch (n) {
    case 0: return <Ask key={n} {...base} title={a.job} say={jobs.map((j) => jobName(lang, j)).join(", ")}>{jobs.map((j) => <Big key={j} icon={JOB_ICON[j] ?? "people"} label={jobName(lang, j)} note={(w.jobDo as Record<string, string>)[j] ?? ""} onClick={() => { set({ roleId: j }); setN(1); }} />)}</Ask>;
    case 1: return <Ask key={n} {...base} icon="face" title={a.you} foot={next}><dl className="facts"><div><dt>{h.name}</dt><dd>{a.phone}: (555) 010-0100</dd></div></dl><p className="note">{a.youNote}</p></Ask>;
    case 2: return <Ask key={n} {...base} title={a.days} note={a.daysNote} foot={h.days.length > 0 && next}><div className="day-grid">{([0, 1, 2, 3, 4, 5, 6] as Weekday[]).map((d) => <Big key={d} label={dayName(lang, d)} on={h.days.includes(d)} onClick={() => flip(d)} />)}</div></Ask>;
    case 3: return <Ask key={n} {...base} icon="clock" title={a.hours}>{([[16, a.little], [32, a.some], [40, a.full]] as const).map(([hours, label]) => <Big key={hours} label={label} note={a.hoursOf(hours)} onClick={() => { set({ hours }); setN(4); }} />)}</Ask>;
    case 4: return <Ask key={n} {...base} title={a.past} note={a.pastNote} foot={next}><dl className="facts">{h.jobs.map((j) => <div key={j.role}><dt>{jobName(lang, j.role)}</dt><dd>{worked(lang, j)}</dd></div>)}</dl><p className="note">{a.youNote}</p></Ask>;
    case 5: return <Ask key={n} {...base} icon="phone" title={a.ask} note={a.askNote}><Big icon="check" label={w.yes} onClick={() => { send({ ...h, lang, mayAsk: true }); setN(6); }} /><Big icon="close" label={w.no} onClick={() => { send({ ...h, lang, mayAsk: false }); setN(6); }} /></Ask>;
    default: return <Ask key={n} {...base} icon="check" title={a.thanks} note={a.thanksNote} foot={<button className="primary" onClick={done}>{a.give}</button>} />;
  }
}

/** Their phone, from the application to the day they start. */
export function HirePhone({ h, save, restaurant, job }: { h: Hire; save: (h: Hire, label: string) => void; restaurant: string; /** Tipped or not. */ job: { tipped: boolean } }) {
  const [page, setPage] = useState(0);
  const [asking, setAsking] = useState(false);
  const { lang } = h;
  const w = WORDS[lang];
  const base = { lang, setLang: (l: Lang) => save({ ...h, lang: l }, `${h.name} reads it in ${WORDS[l].name}`) };
  const when = (at: string) => <section className="when"><Icon name="calendar" /><span><b>{sayDate(lang, on(at))}</b><b className="large">{sayTime(at)}</b></span></section>;
  if (h.step === "times") return <Ask {...base} icon="calendar" title={w.meet.title} note={w.meet.note}>{h.slots?.map((s) => <Big key={s} icon="clock" label={sayDate(lang, on(s))} note={sayTime(s)} onClick={() => { const { slots: _s, ...rest } = h; save({ ...rest, interview: s, step: "interview" }, `${h.name} picked a time to meet`); }} />)}</Ask>;
  if (h.step === "interview" && h.interview) return h.cant ? <Ask {...base} icon="calendar" title={w.trial.cant} /> : <Ask {...base} icon="check" title={w.meet.ok} note={w.meet.at(restaurant)} say={`${sayDate(lang, on(h.interview))}, ${sayTime(h.interview)}`}>{when(h.interview)}</Ask>;
  if (h.step === "trial" && h.trial) return <Ask {...base} icon="tray" title={w.trial.title} note={w.trial.note} say={`${sayDate(lang, on(h.trial.at))}, ${sayTime(h.trial.at)}. ${w.trial.paid}`} foot={<div className="stack"><button className="primary" onClick={() => save({ ...h, step: "tried" }, `${h.name} will be at the trial shift`)}>{w.trial.yes}</button><button className="secondary" onClick={() => { const { trial: _t, ...rest } = h; save({ ...rest, cant: true, step: "interview" }, `${h.name} can't make that day`); }}>{w.trial.no}</button></div>}>{when(h.trial.at)}<ul className="plain icons">{h.trial.with && <li><Icon name="people" />{w.trial.with(h.trial.with)}</li>}<li><Icon name="dollar" />{w.trial.paid}</li></ul></Ask>;
  if (h.step === "tried" && h.trial && !h.declined) return <Ask {...base} icon="check" title={w.trial.ok} note={w.meet.at(restaurant)}>{when(h.trial.at)}</Ask>;
  if (h.step === "offered" && h.offer) {
    const o = w.offer;
    const pay = `$${(h.offer.rateCents / 100).toFixed(2)}`;
    if (h.question) return <Ask {...base} icon="chat" title={o.asked} />;
    if (asking) return <Ask {...base} icon="question" title={o.askAbout} back={() => setAsking(false)}>{(["pay", "days", "job"] as Topic[]).map((t) => <Big key={t} icon={t === "pay" ? "dollar" : t === "days" ? "calendar" : "tray"} label={o.about[t]} onClick={() => { setAsking(false); save({ ...h, question: t }, `${h.name} has a question about the offer`); }} />)}</Ask>;
    const at = { at: page, of: 4, back: page ? () => setPage(page - 1) : undefined };
    const next = <button className="primary" onClick={() => setPage(page + 1)}>{w.next}</button>;
    if (page === 0) return <Ask key="0" {...base} {...at} icon="check" title={o.title} say={`${pay} ${o.hour}. ${job.tipped ? o.tips : ""}`} foot={next}><section className="when"><Icon name="dollar" /><span><b className="large">{pay}</b><b>{o.hour}</b>{job.tipped && <small>{o.tips}</small>}</span></section></Ask>;
    if (page === 1) return <Ask key="1" {...base} {...at} icon="calendar" title={sayDate(lang, h.offer.firstDay)} note={o.first} say={`${o.hours}: ${o.hoursOf(h.offer.hours)}`} foot={next}><section className="when"><Icon name="clock" /><span><b className="large">{o.hoursOf(h.offer.hours)}</b><b>{o.hours}</b></span></section></Ask>;
    if (page === 2) return <Ask key="2" {...base} {...at} icon="question" title={o.want}><Big icon="check" label={o.yes} onClick={() => setPage(3)} /><Big icon="question" label={o.ask} onClick={() => setAsking(true)} /><Big icon="close" label={o.no} onClick={() => { const { offer: _o, ...rest } = h; save({ ...rest, declined: true, step: "tried" }, `${h.name} said no to the offer`); }} /></Ask>;
    return <Ask key="3" {...base} {...at} icon="pen" title={o.sign} note={o.letterNote}><button type="button" className="tap-sign" onClick={() => save({ ...h, step: "paper" }, `${h.name} took the job`)}><Icon name="pen" />{o.tapSign}</button><p className="note">{o.signNote}</p></Ask>;
  }
  if (h.step === "paper") return <Ask {...base} icon="check" title={w.offer.done} note={w.offer.doneNote} />;
  if (h.declined || h.step === "closed") return <Ask {...base} icon="check" title={h.declined ? w.offer.bye : w.wait.title} note={h.declined ? "" : w.wait.note} />;
  return <Ask {...base} icon="chat" title={w.wait.title} note={w.wait.note} />;
}

const PAGES = ["photo", "docs", "scan", "i9", "tax", "how", "clock", "read"] as const;
/** New hire paperwork on the restaurant's iPad. Keeps which button was tapped, never what a real form would hold. */
export function Papers({ h, save, finish }: { h: Hire; save: (h: Hire, label: string) => void; finish: (h: Hire) => void }) {
  const got = h.paper ?? {};
  const [welcomed, setWelcomed] = useState(!!h.paper);
  const [n, setN] = useState(() => { const i = PAGES.findIndex((p) => !got[p]); return i < 0 ? PAGES.length - 1 : i; });
  const { lang } = h;
  const w = WORDS[lang];
  const p = w.paper;
  const put = (k: string, v: string, move = false) => { save({ ...h, paper: { ...got, [k]: v } }, `${h.name}'s paperwork saved`); if (move) setN(n + 1); };
  const page = PAGES[n]!;
  const base = { lang, setLang: (l: Lang) => save({ ...h, lang: l }, `${h.name} reads it in ${WORDS[l].name}`), at: n, of: PAGES.length, back: n > 0 ? () => setN(n - 1) : undefined };
  const next = got[page] && <button className="primary" onClick={() => setN(n + 1)}>{w.next}</button>;
  if (!welcomed) return <FirstLang pick={(l) => { save({ ...h, lang: l, paper: got }, `${h.name} started the paperwork`); setWelcomed(true); }} />;
  switch (page) {
    case "photo": return <Ask key={page} {...base} icon="camera" title={p.photo} note={p.photoNote} foot={next}>{got[page] ? <><p className="got"><Icon name="check" />{p.taken}</p><button className="link" onClick={() => put(page, "")}>{p.again}</button></> : <Big icon="camera" label={p.take} onClick={() => put(page, "yes")} />}</Ask>;
    case "docs": return <Ask key={page} {...base} icon="card" title={p.docs} note={p.docsNote} say={`${p.listA}: ${p.listAWhat}. ${p.listBC}: ${p.listBCWhat}`}><Big icon="card" label={p.listA} note={p.listAWhat} onClick={() => put(page, "a", true)} /><Big icon="copy" label={p.listBC} note={p.listBCWhat} onClick={() => put(page, "bc", true)} /><details className="explain"><summary>{p.seeLists}</summary><p>{p.lists}</p></details></Ask>;
    case "scan": return <Ask key={page} {...base} icon="camera" title={p.scan} note={p.scanNote} foot={next}>{got[page] ? <><p className="got"><Icon name="check" />{p.scanned}</p><button className="link" onClick={() => put(page, "")}>{p.again}</button></> : <Big icon="camera" label={p.scanDo} onClick={() => put(page, "yes")} />}</Ask>;
    case "i9": return <Ask key={page} {...base} icon="note" title={p.i9} note={p.i9Note} say={`${p.status} ${p.statusOf.join(". ")}`} foot={got[page] && <button className="primary" onClick={() => setN(n + 1)}>{p.isTrue}</button>}><h2>{p.status}</h2>{p.statusOf.map((s, i) => <Big key={s} label={s} on={got[page] === String(i)} onClick={() => put(page, String(i))} />)}<p className="note">{p.statusNote}</p></Ask>;
    case "tax": return <Ask key={page} {...base} icon="dollar" title={p.tax} note={p.taxNote}>{([["single", "face"], ["married", "people"], ["house", "home"]] as const).map(([k, icon]) => <Big key={k} icon={icon} label={p[k]} onClick={() => put(page, k, true)} />)}</Ask>;
    case "how": return <Ask key={page} {...base} icon="dollar" title={p.how} note={p.howNote}>{([["bank", "bank"], ["card", "pay"], ["check", "note"]] as const).map(([k, icon]) => <Big key={k} icon={icon} label={p[k]} onClick={() => put(page, k, true)} />)}</Ask>;
    case "clock": return <Ask key={page} {...base} icon="clock" title={p.clock} note={p.clockNote}>{([["pin", "keys"], ["face", "face"]] as const).map(([k, icon]) => <Big key={k} icon={icon} label={p[k]} onClick={() => put(page, k, true)} />)}</Ask>;
    case "read": {
      const seen = new Set((got[page] ?? "").split(",").filter(Boolean));
      const all = p.notices.every((_, i) => seen.has(String(i)));
      return <Ask key={page} {...base} icon="note" title={p.read} note={p.readNote} say={p.notices.join(". ")} foot={<button className="primary" disabled={!all} onClick={() => finish(h)}>{p.finish}</button>}><div className="day-grid">{p.notices.map((x, i) => <Big key={x} label={x} on={seen.has(String(i))} onClick={() => { const next_ = new Set(seen); if (!next_.delete(String(i))) next_.add(String(i)); put(page, [...next_].join(",")); }} />)}</div></Ask>;
    }
  }
}

/** The last screen on the iPad: the shift that was just put on the schedule. */
export function AllSet({ h, setLang, shift, phone }: { h: Hire; setLang: (l: Lang) => void; shift: { start: string } | undefined; phone: () => void }) {
  const p = WORDS[h.lang].paper;
  return <Ask lang={h.lang} setLang={setLang} icon="check" title={p.done(h.name.split(" ")[0]!)} note={shift ? p.firstShift : p.noShift} {...(shift ? { say: `${sayDate(h.lang, on(shift.start))}, ${sayTime(shift.start)}` } : {})} foot={<button className="primary" onClick={phone}>{p.phone}</button>}>{shift && <section className="when"><Icon name="calendar" /><span><b>{sayDate(h.lang, on(shift.start))}</b><b className="large">{sayTime(shift.start)}</b></span></section>}</Ask>;
}

