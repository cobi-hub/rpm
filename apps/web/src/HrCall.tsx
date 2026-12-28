import { useEffect, useState } from "react";
import { Big } from "./Device.js";
import type { IconName } from "./ui.js";
import { WORDS, type Lang } from "./words/index.js";

/** SAMPLE. A made-up report to HR, in the words as said and in English. */
export const SAID = [
  { at: "6:40", hr: "When did these two times happen?", en: "Last Friday and this Thursday, after close.", 中文: "上周五和这周四，打烊以后。", Español: "El viernes pasado y este jueves, después del cierre." },
  { at: "9:15", hr: "What did you see?", en: "He took cash from the tip envelope and put it in his pocket.", 中文: "他从小费信封里拿了现金，放进自己口袋。", Español: "Sacó efectivo del sobre de propinas y se lo guardó en el bolsillo." },
  { at: "11:02", hr: "Was anyone else there?", en: "Two other people were there both nights.", 中文: "那两天晚上还有另外两个人在。", Español: "Había otras dos personas las dos noches." },
] as const;
type How = "Video call" | "Phone call" | "In writing";
const HOW: readonly { id: How; icon: IconName }[] = [{ id: "Video call", icon: "camera" }, { id: "Phone call", icon: "phone" }, { id: "In writing", icon: "pen" }];

/** How someone on the staff reaches HR from their phone: choose how, agree or not to a recording, then talk with captions. */
export function HrCall({ lang, sent, send, close }: { lang: Lang; sent: string | undefined; send: (what: string | null) => void; close: () => void }) {
  const w = WORDS[lang];
  const t = w.hr;
  const [how, setHow] = useState<How | null>(null);
  const [recording, setRecording] = useState<boolean | null>(null);
  const [line, setLine] = useState(0);
  const calling = recording !== null;
  useEffect(() => {
    if (!calling || line >= SAID.length) return;
    const timer = setTimeout(() => setLine((n) => n + 1), 1600);
    return () => clearTimeout(timer);
  }, [calling, line]);
  const theirs = (s: (typeof SAID)[number]) => (lang === "en" ? s.en : s[w.name as "Español"] ?? s.en);
  if (sent) return <><h2>{t.sent}</h2><p>{t.sentNote}</p><p className="note">{t.law}</p><div className="stack"><button className="primary" onClick={close}>{t.done}</button><button className="secondary" onClick={() => send(null)}>{t.again}</button></div></>;
  if (calling) return (
    <div className="call">
      <div className="call-top"><b>HR</b>{recording ? <span className="rec">{t.recording}</span> : <span>{t.notRecording}</span>}</div>
      <div className="call-faces" aria-hidden="true"><span>HR</span><span>{t.you}</span></div>
      <div className="captions" aria-live="polite">{SAID.slice(0, line).map((s) => <div key={s.at}><p><small>HR</small>{s.hr}</p><p><small>{t.you}</small>{theirs(s)}{lang !== "en" && <i>{s.en}</i>}</p></div>)}{line < SAID.length && <p className="note">{t.listening}</p>}</div>
      <div className="stack"><button className="primary" onClick={() => send(recording ? "Video call, recorded with your OK" : "Video call, not recorded")}>{t.end}</button>{recording && <button className="secondary" onClick={() => setRecording(false)}>{t.stopRec}</button>}</div>
    </div>
  );
  if (how === "Video call") return <>
    <h2>{t.before}</h2>
    <p>{t.beforeNote}</p>
    <dl className="facts"><div><dt>{t.kept}</dt><dd>{t.keptWhat}</dd></div><div><dt>{t.who}</dt><dd>{t.whoWhat}</dd></div><div><dt>{t.bosses}</dt><dd>{t.bossesWhat}</dd></div></dl>
    <p className="note">{t.stopAny}</p>
    <div className="stack"><button className="primary" onClick={() => setRecording(true)}>{t.agree}</button><button className="secondary" onClick={() => setRecording(false)}>{t.dont}</button><button className="link" onClick={() => setHow(null)}>{w.back}</button></div>
  </>;
  if (how) return <>
    <h2>{t.how[how]![0]}</h2>
    <p>{how === "Phone call" ? t.phone : t.name}</p>
    <div className="stack">{how === "Phone call" ? <button className="primary" onClick={() => send("Call me back today")}>{t.askCall}</button> : <><button className="primary" onClick={() => send("Written report, with your name")}>{t.withName}</button><button className="secondary" onClick={() => send("Written report, no name")}>{t.noName}</button></>}<button className="link" onClick={() => setHow(null)}>{w.back}</button></div>
    {how === "In writing" && <p className="note">{t.box}</p>}
  </>;
  return <>
    <h2>{t.title}</h2>
    <p>{t.note}</p>
    <div className="bigs">{HOW.map((h) => <Big key={h.id} icon={h.icon} label={t.how[h.id]![0]} note={t.how[h.id]![1]} onClick={() => setHow(h.id)} />)}</div>
    <p className="note">{t.law}</p>
    <button className="link" onClick={close}>{w.back}</button>
  </>;
}

/** The recorded report as HR sees it: who agreed, what was said in both languages, and who has opened it. */
export function RecordedCall() {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <h2>The recorded call</h2>
      <dl className="facts"><div><dt>Length</dt><dd>38 minutes</dd></div><div><dt>HR agreed to record</dt><dd>10:01 am, on a computer</dd></div><div><dt>The runner agreed</dt><dd>10:02 am, on their phone</dd></div><div><dt>Recording stopped</dt><dd>Never, it ran the whole call</dd></div></dl>
      <button className="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide what was said" : "Read what was said"}</button>
      {open && <><div className="said-rows">{SAID.map((s) => <div key={s.at}><small>{s.at}</small><p lang="zh">{s.中文}</p><p>{s.en}</p></div>)}</div><p className="note">Translated by the app. The Mandarin recording is the record.</p></>}
      <h2>Who has opened it</h2>
      <ul className="lines">{[["HR", "Played the recording", "Day 1, 11:05 am"], ["HR", "Read what was said", "Day 1, 11:20 am"], ["Owner", "Opened the case", "Day 1, 12:02 pm"], ...(open ? [["You", "Read what was said", "Just now"]] : [])].map(([who, what, at]) => <li key={`${who}${what}`}><span><b>{who}</b><small>{what}, {at}</small></span></li>)}</ul>
      <p className="note">Sample list. The real one starts once people have their own sign-ins, and nobody can edit it.</p>
    </section>
  );
}
