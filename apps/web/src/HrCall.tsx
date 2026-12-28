import { useEffect, useState } from "react";

/** SAMPLE. A made-up report to HR, in the words as said and in English. */
export const SAID = [
  { at: "6:40", hr: "When did these two times happen?", en: "Last Friday and this Thursday, after close.", 中文: "上周五和这周四，打烊以后。", Español: "El viernes pasado y este jueves, después del cierre." },
  { at: "9:15", hr: "What did you see?", en: "He took cash from the tip envelope and put it in his pocket.", 中文: "他从小费信封里拿了现金，放进自己口袋。", Español: "Sacó efectivo del sobre de propinas y se lo guardó en el bolsillo." },
  { at: "11:02", hr: "Was anyone else there?", en: "Two other people were there both nights.", 中文: "那两天晚上还有另外两个人在。", Español: "Había otras dos personas las dos noches." },
] as const;
type Lang = "English" | "Español" | "中文";
type How = "Video call" | "Phone call" | "In writing";
const HOW: { id: How; sub: string }[] = [
  { id: "Video call", sub: "In the app, now or at a time you pick." },
  { id: "Phone call", sub: "HR calls you on your own phone." },
  { id: "In writing", sub: "You can leave your name off." },
];

/** How someone on the staff reaches HR from their phone: choose how, agree or not to a recording, then talk with captions. */
export function HrCall({ lang, sent, send, close }: { lang: Lang; sent: string | undefined; send: (what: string | null) => void; close: () => void }) {
  const [how, setHow] = useState<How | null>(null);
  const [recording, setRecording] = useState<boolean | null>(null);
  const [line, setLine] = useState(0);
  const calling = recording !== null;
  useEffect(() => {
    if (!calling || line >= SAID.length) return;
    const t = setTimeout(() => setLine((n) => n + 1), 1600);
    return () => clearTimeout(t);
  }, [calling, line]);
  if (sent) return <><h2>Sent to HR</h2><section><b>{sent}</b><p>Your manager can't see this. HR will answer you here.</p></section><p className="note">The law protects you for reporting. Nobody can punish you for it.</p><div className="row"><button className="secondary" onClick={() => send(null)}>Start again</button><button className="primary" onClick={close}>Done</button></div></>;
  if (calling) return (
    <div className="call">
      <div className="call-top"><b>HR</b>{recording ? <span className="rec">Recording</span> : <span>Not recorded</span>}</div>
      <div className="call-faces" aria-hidden="true"><span>HR</span><span>You</span></div>
      <div className="captions" aria-live="polite">{SAID.slice(0, line).map((s) => <div key={s.at}><p><small>HR</small>{s.hr}</p><p><small>You</small>{lang === "English" ? s.en : s[lang]}{lang !== "English" && <i>{s.en}</i>}</p></div>)}{line < SAID.length && <p className="note">Listening…</p>}</div>
      <div className="row">{recording && <button className="secondary" onClick={() => setRecording(false)}>Stop recording</button>}<button className="primary" onClick={() => send(recording ? "Video call, recorded with your OK" : "Video call, not recorded")}>End call</button></div>
    </div>
  );
  if (how === "Video call") return <>
    <h2>Before we start</h2>
    <p>HR would like to record this call. It's only recorded if everyone on it agrees, wherever you are.</p>
    <dl className="facts"><div><dt>What's kept</dt><dd>Video, sound and the words{lang !== "English" && `, in ${lang} and English`}</dd></div><div><dt>Who can open it</dt><dd>HR, the owner and outside counsel</dd></div><div><dt>Your managers</dt><dd>Can't open it</dd></div></dl>
    <p className="note">Everyone who opens it is written down. You can stop the recording at any time.</p>
    <div className="stack"><button className="primary" onClick={() => setRecording(true)}>I agree, record it</button><button className="secondary" onClick={() => setRecording(false)}>Don't record</button><button className="link" onClick={() => setHow(null)}>Back</button></div>
  </>;
  if (how) return <>
    <h2>{how}</h2>
    <p>{how === "Phone call" ? "HR will call you back today, on the number in your file." : "Do you want your name on it?"}</p>
    <div className="stack">{how === "Phone call" ? <button className="primary" onClick={() => send("Call me back today")}>Ask for a call</button> : <><button className="primary" onClick={() => send("Written report, with your name")}>Put my name on it</button><button className="secondary" onClick={() => send("Written report, no name")}>Leave my name off</button></>}<button className="link" onClick={() => setHow(null)}>Back</button></div>
    {how === "In writing" && <p className="note">The box to write in comes with real sign-ins, so nothing private is kept in a sample.</p>}
  </>;
  return <>
    <h2>Talk to HR</h2>
    <p>Your manager doesn't see this, the call or the file.</p>
    <div className="options">{HOW.map((h) => <button key={h.id} onClick={() => setHow(h.id)}><b>{h.id}</b><small>{h.sub}</small></button>)}</div>
    <p className="note">The law protects you for reporting. Nobody can punish you for it.</p>
    <button className="link" onClick={close}>Back</button>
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
