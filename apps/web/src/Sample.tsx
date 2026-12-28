import type { ReactNode } from "react";

/** Heading for a screen that runs on made-up data. */
export function SampleHero({ title, sub, needs, children }: { title: string; sub: string; needs: string; children?: ReactNode }) {
  return (
    <section className="hero slim"><div className="wrap hero-row">
      <div><h1>{title}</h1><p>{sub}</p><span className="badge">Sample people and numbers until {needs}</span></div>
      {children}
    </div></section>
  );
}

/** One thing to deal with: what it is, what we know, and the button that settles it. */
export function Todo({ title, tag, body, done, wrong, children, onUndo }: { /** Something is wrong, so it stands out in red. */ wrong?: boolean; title: string; tag?: string; body: string; done?: string | undefined; children?: ReactNode; onUndo?: () => void }) {
  return (
    <li className={`due ${done ? "done" : ""}`}>
      <div><b className={wrong && !done ? "bad" : ""}>{title}{tag && <small>{tag}</small>}</b><p>{body}</p></div>
      {done ? <div className="due-do"><span className="state">{done}</span>{onUndo && <button className="link" onClick={onUndo}>Change</button>}</div> : <div className="due-do">{children}</div>}
    </li>
  );
}
