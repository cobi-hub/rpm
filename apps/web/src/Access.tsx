import { createContext, useContext, useState } from "react";
import { can, canSetPay, levelOf, nobody, offered, setBox, LEVELS, LEVEL_NAMES, LEVEL_WORDS, type Key, type Level, type Rules } from "./access.js";
import type { PersonFile } from "./Person.js";

interface Mine { level: Level; rules: Rules }
export const AccessContext = createContext<Mine>({ level: "owner", rules: {} });
/** What the person looking at the app may do. */
export function useAccess() {
  const { level, rules } = useContext(AccessContext);
  return { level, rules, can: (k: Key) => can(rules, level, k), canSetPay: (target: Level) => canSetPay(rules, level, target) };
}

const ABOUT: Record<Level, string> = {
  owner: "Untick what you'd rather leave to others. You can always come back and tick it again.",
  hr: "People, paperwork and complaints.",
  gm: "Runs the restaurant day to day, payroll problems and raises included.",
  manager: "Runs a shift. Doesn't see what people are paid unless you tick it.",
  employee: "Gets a separate app on their phone, with their own schedule, tips, pay and time off. Never anyone else's.",
};

export function Access({ rules, save, team, seeAs }: { rules: Rules; save: (r: Rules, label: string) => void; team: readonly PersonFile[]; seeAs: (l: Level) => void }) {
  const [level, setLevel] = useState<Level>("gm");
  const here = team.filter((p) => levelOf(p) === level);
  const list = level === "employee" ? [] : offered(level);
  const orphans = nobody(rules);
  return (
    <>
      <section className="hero slim"><div className="wrap narrow"><h1>Who can see what</h1><p>Tick what each level can do. Change it any time.</p></div></section>
      <main className="wrap narrow access">
        <div className="quick start" role="group" aria-label="Level">{LEVELS.map((l) => <button key={l} aria-pressed={l === level} onClick={() => setLevel(l)}>{LEVEL_NAMES[l]}</button>)}</div>
        <div className="level-about"><p className="note">{ABOUT[level]}</p>{level !== "owner" && <button className="secondary" onClick={() => seeAs(level)}>See the app as {LEVEL_WORDS[level]}</button>}</div>
        {orphans.length > 0 && <p className="note bad" role="alert">Nobody can do this now: {orphans.map((o) => o.label.toLowerCase()).join(", ")}.</p>}
        {[...new Set(list.map((b) => b.group))].map((g) => (
          <section key={g}><h2>{g}</h2><ul className="ticks">{list.filter((b) => b.group === g).map((b) => {
            const on = can(rules, level, b.id);
            return <li key={b.id}><label className="tick"><input type="checkbox" checked={on} onChange={() => save(setBox(rules, level, b.id, !on), `${LEVEL_NAMES[level]}: ${b.label.toLowerCase()} ${on ? "off" : "on"}`)} /><span>{b.label}{b.note && <small>{b.note}</small>}</span></label></li>;
          })}</ul></section>
        ))}
        {level === "owner" && <p className="note">Only an owner can open this page.</p>}
        <h2>People at this level</h2>
        <p className="note">{here.length ? here.map((p) => p.name).join(", ") : "Nobody yet."} {level !== "employee" && "To change someone's level, open their file."}</p>
        {rules[level] && <button className="link" onClick={() => { const { [level]: _mine, ...rest } = rules; save(rest, `${LEVEL_NAMES[level]} back to the starting answers`); }}>Put {LEVEL_NAMES[level]} back to the starting answers</button>}
        <p className="note">Nobody else can sign in yet, so today only you can open the app. These answers take effect for each person when sign-ins are added.</p>
      </main>
    </>
  );
}
