import { useEffect, type ReactNode } from "react";
import { Icon, type IconName } from "./ui.js";
import { useReader } from "./voice.js";
import { LANGS, WORDS, type Lang } from "./words/index.js";

/** The iPad or phone someone else is holding. On a real one it fills the screen. The bar on top is for whoever is showing it. */
export function Device({ kind, whose, close, turn = false, children }: { kind: "ipad" | "phone"; whose: string; close: () => void; /** It's the manager's move, so the way back stands out. */ turn?: boolean; children: ReactNode }) {
  useEffect(() => { document.body.classList.add("handed-over"); return () => document.body.classList.remove("handed-over"); }, []);
  return (
    <div className={`ipad-stage on-${kind}`} role="dialog" aria-modal="true" aria-label={whose}>
      <div className="ipad-bar"><span>{whose} <small>Sample</small></span><button className={turn ? "primary" : "secondary"} onClick={close}>Back to the manager</button></div>
      {kind === "ipad" ? <div className="ipad"><div className="ipad-page">{children}</div></div> : <div className="phone">{children}</div>}
    </div>
  );
}

/** Always on screen, so nobody is stuck in a language they can't read. */
export function LangPick({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return <div className="lang-pick" role="group" aria-label="Language">{LANGS.map((l) => <button type="button" key={l} lang={l} aria-pressed={l === lang} onClick={() => setLang(l)}>{WORDS[l].name}</button>)}</div>;
}

/** One thing at a time: a picture, a few words, a button that reads it aloud, and what to tap. */
export function Ask({ lang, setLang, icon, title, note, say, at, of, back, children, foot }: {
  lang: Lang; setLang: (l: Lang) => void; icon?: IconName; title: string; note?: string; /** More to read aloud after the title. */ say?: string;
  at?: number; of?: number; back?: (() => void) | undefined; children?: ReactNode; foot?: ReactNode;
}) {
  const w = WORDS[lang];
  const { reading, read } = useReader(w.voice);
  return (
    <div className="ask" lang={lang}>
      <div className="ask-top">
        {back ? <button type="button" className="round" aria-label={w.back} onClick={back}><Icon name="left" /></button> : <span />}
        <LangPick lang={lang} setLang={setLang} />
      </div>
      {of !== undefined && <div className="progress" role="img" aria-label={w.stepOf((at ?? 0) + 1, of)}>{Array.from({ length: of }, (_, i) => <i key={i} className={i <= (at ?? 0) ? "on" : ""} />)}</div>}
      <div className="ask-body">
        {icon && <span className="ask-icon"><Icon name={icon} /></span>}
        <h1>{title}</h1>
        {note && <p>{note}</p>}
        <button type="button" className="hear" aria-pressed={reading} onClick={() => read([title, note, say].filter(Boolean).join(". "))}><Icon name="sound" />{reading ? w.stop : w.listen}</button>
        {children}
      </div>
      {foot && <div className="ask-foot">{foot}</div>}
    </div>
  );
}

/** A big button with a picture and a word. */
export function Big({ icon, label, note, on, onClick }: { icon?: IconName; label: string; note?: string; /** Left out when tapping it moves on. */ on?: boolean; onClick: () => void }) {
  return <button type="button" className="big" {...(on === undefined ? {} : { "aria-pressed": on })} onClick={onClick}>{icon && <Icon name={icon} />}<span><b>{label}</b>{note && <small>{note}</small>}</span>{on && <Icon name="check" />}</button>;
}
