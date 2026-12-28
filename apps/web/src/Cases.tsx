import { useState } from "react";
import { CameraStill } from "./CameraStill.js";
import { RecordedCall } from "./HrCall.js";
import type { Act, Demo } from "./demo.js";
import { SampleHero } from "./Sample.js";
import { Icon } from "./ui.js";

interface Case { id: string; title: string; from: string; steps: readonly { id: string; text: string; by: string }[]; evidence: readonly string[]; camera?: { n: number; at: string }; summary: string; next: string; hidden: string; recorded?: boolean }
const CASES: readonly Case[] = [
  { id: "1", title: "Cash missing from the tip envelope", from: "Reported by a runner on their phone, day 1", hidden: "The manager named in the report", recorded: true,
    steps: [{ id: "a", text: "Talk to the person who reported it", by: "Done the same day" }, { id: "b", text: "Pull the tip sheets and cash counts", by: "Within 2 days" }, { id: "c", text: "Save the bar camera for both nights", by: "Within 2 days" }, { id: "d", text: "Talk to the two people who were there", by: "Within a week" }, { id: "e", text: "Talk to the manager", by: "Within a week" }],
    evidence: ["Tip sheets, both nights", "Recorded call, in Mandarin and English"], camera: { n: 4, at: "Thu, 11:48p" },
    summary: "The report names two nights and two people who were there. Nobody else has been asked yet.", next: "Take the manager off cash counts while this is open." },
  { id: "2", title: "Complaint about conduct at the bar", from: "Reported by a server in writing, day 8", hidden: "Managers at that restaurant",
    steps: [{ id: "a", text: "Talk to the server", by: "Day 1" }, { id: "b", text: "Talk to the bartender", by: "Day 4" }, { id: "c", text: "Talk to the witness", by: "Day 9" }, { id: "d", text: "Decide, and tell both people", by: "Day 14" }],
    evidence: ["The server's statement, signed", "The bartender's statement, signed", "Who worked the bar that night"], camera: { n: 2, at: "Wed, 10:44p" },
    summary: "Both agree on the time and place. They differ on what was said.", next: "Talk to the witness, then decide." },
];
const OUTCOMES = ["Nothing found", "Coaching", "Write-up", "Let go"] as const;

export function Cases({ demo, act, writeUp }: { demo: Demo; act: Act; writeUp: () => void }) {
  const [id, setId] = useState<string | null>(null);
  const got = (k: string) => demo.done?.[`case:${k}`];
  const c = CASES.find((x) => x.id === id);
  if (!c) return (
    <>
      <SampleHero title="HR cases" sub="Only HR and the owner will see this screen" needs="each person has their own sign-in" />
      <main className="wrap narrow-in"><ul className="dues">{CASES.map((x) => {
        const done = x.steps.filter((s) => got(`${x.id}:${s.id}`)).length;
        return <li key={x.id} className="due"><button className="opens" onClick={() => { setId(x.id); scrollTo(0, 0); }}><span><b>{x.title}</b><small>{x.from}</small></span><span className="state">{got(`${x.id}:end`) ?? `${done} of ${x.steps.length} steps`}</span><Icon name="right" /></button></li>;
      })}</ul></main>
    </>
  );
  const end = got(`${c.id}:end`);
  const left = c.steps.filter((s) => !got(`${c.id}:${s.id}`)).length;
  return (
    <>
      <SampleHero title={c.title} sub={end ? `Closed: ${end.toLowerCase()}` : c.from} needs="each person has their own sign-in" />
      <main className="wrap narrow-in">
        <button className="link" onClick={() => { setId(null); scrollTo(0, 0); }}>All cases</button>
        <h2>Where it stands</h2><p>{c.summary} <b>Next: {c.next}</b></p>
        <h2>Steps</h2>
        <ul className="ticks">{c.steps.map((s) => { const k = `${c.id}:${s.id}`; return <li key={s.id}><label className="tick"><input type="checkbox" disabled={!!end} checked={!!got(k)} onChange={() => act(`case:${k}`, got(k) ? null : "Done", got(k) ? "Reopened" : s.text)} /><span>{s.text}<small>{s.by}</small></span></label></li>; })}</ul>
        <h2>What you have</h2>
        <ul className="plain">{c.evidence.map((e) => <li key={e}>{e}</li>)}</ul>
        {c.camera && <div className="case-cam"><CameraStill camera={c.camera.n} stamp={c.camera.at} /></div>}
        {c.recorded && <RecordedCall />}
        <h2>Who can see it</h2>
        <dl className="facts"><div><dt>HR</dt><dd>Runs the case</dd></div><div><dt>Owner</dt><dd>Can read it</dd></div><div><dt>Outside counsel</dt><dd>Can read it</dd></div><div><dt>{c.hidden}</dt><dd>Can't see it</dd></div></dl>
        <h2>How it ends</h2>
        {end ? <div className="row"><span className="state">{end}</span>{end === "Write-up" && <button className="secondary" onClick={writeUp}>Start the write-up</button>}<button className="link" onClick={() => act(`case:${c.id}:end`, null, "Case reopened")}>Reopen</button></div>
          : <><div className="quick start">{OUTCOMES.map((o) => <button key={o} disabled={left > 0} onClick={() => act(`case:${c.id}:end`, o, `Case closed: ${o.toLowerCase()}`)}>{o}</button>)}</div>{left > 0 && <p className="note">Finish the {left === 1 ? "last step" : `${left} steps`} first.</p>}</>}
      </main>
    </>
  );
}
