import { createContext, useContext, useState } from "react";
import { can, canSetPay, levelOf, levelsHere, nobody, offered, setBox, levelName, levelWords, said, type Key, type Level, type Rules } from "./access.js";
import type { PersonFile } from "./Person.js";
import { SIDES, type Side } from "./sides.js";
import { Segmented } from "./ui.js";

interface Mine { level: Level; rules: Rules; /** The half of the house a manager runs. */ side: Side }
export const AccessContext = createContext<Mine>({ level: "owner", rules: {}, side: "FOH" });
/** What the person looking at the app may do. */
export function useAccess() {
  const { level, rules, side } = useContext(AccessContext);
  const has = (k: Key) => can(rules, level, k);
  return {
    level, rules, side,
    levelCan: (l: Level, k: Key) => levelsHere(rules).includes(l) && can(rules, l, k),
    sees: SIDES.filter((s) => s === side || has("bothSides")),
    changes: SIDES.filter((s) => s === side || has("otherSide")),
    can: (k: Key) => can(rules, level, k), canSetPay: (target: Level) => canSetPay(rules, level, target),
  };
}

const ABOUT: Record<Level, string> = {
  owner: "Untick what you'd rather leave to others. You can always come back and tick it again.",
  hr: "People, paperwork and complaints.",
  gm: "Runs the restaurant day to day, payroll problems and raises included.",
  manager: "Runs a shift, or the kitchen. Doesn't see what people are paid unless you tick it.",
  employee: "Gets a separate app on their phone, with their own schedule, tips, pay and time off. Never anyone else's.",
};

export function Access({ rules, save, team, seeAs }: { rules: Rules; save: (r: Rules, label: string) => void; team: readonly PersonFile[]; seeAs: (l: Level) => void }) {
  const [level, setLevel] = useState<Level>(rules.lead === "none" ? "manager" : "gm");
  const here = team.filter((p) => levelOf(rules, p) === level);
  const list = level === "employee" ? [] : offered(level);
  const orphans = nobody(rules);
  return (
    <>
      <section className="hero slim"><div className="wrap narrow"><h1>Who can see what</h1><p>Tick what each level can do. Change it any time.</p></div></section>
      <main className="wrap narrow access">
        <div className="lead"><b>Who runs this restaurant?</b><Segmented label="Who runs this restaurant" value={rules.lead ?? "gm"} options={[{ id: "gm", label: "General manager" }, { id: "chef", label: "Chef" }, { id: "none", label: "The owner" }]} onChange={(lead) => { const { lead: _was, ...rest } = rules; if (lead === "none" && level === "gm") setLevel("owner"); save(lead === "gm" ? rest : { ...rest, lead }, lead === "gm" ? "A general manager runs it" : lead === "chef" ? "The chef runs it" : "The owner runs it"); }} />
          <p className="note">{rules.lead === "chef" ? "The chef gets everything a general manager would, front and back of house. Only the owner changes the chef's pay, unless you tick it for HR." : rules.lead === "none" ? "Swaps, raises and payroll problems come to the owner." : "Swaps, raises and payroll problems go to the general manager."}</p></div>
        <div className="quick start" role="group" aria-label="Level">{levelsHere(rules).map((l) => <button key={l} aria-pressed={l === level} onClick={() => setLevel(l)}>{levelName(rules, l)}</button>)}</div>
        <div className="level-about"><p className="note">{said(rules, ABOUT[level])}</p>{level !== "owner" && <button className="secondary" onClick={() => seeAs(level)}>See the app as {levelWords(rules, level)}</button>}</div>
        {orphans.length > 0 && <p className="note bad" role="alert">Nobody can do this now: {orphans.map((o) => o.label.toLowerCase()).join(", ")}.</p>}
        {[...new Set(list.map((b) => b.group))].map((g) => (
          <section key={g}><h2>{g}</h2><ul className="ticks">{list.filter((b) => b.group === g).map((b) => {
            const on = can(rules, level, b.id);
            return <li key={b.id}><label className="tick"><input type="checkbox" checked={on} onChange={() => save(setBox(rules, level, b.id, !on), `${levelName(rules, level)}: ${said(rules, b.label).toLowerCase()} ${on ? "off" : "on"}`)} /><span>{said(rules, b.label)}{b.note && <small>{b.note}</small>}</span></label></li>;
          })}</ul></section>
        ))}
        {level === "owner" && <p className="note">Only an owner can open this page.</p>}
        <h2>People at this level</h2>
        <p className="note">{here.length ? here.map((p) => p.name).join(", ") : "Nobody yet."} {level !== "employee" && "To change someone's level, open their file."}</p>
        {rules[level] && <button className="link" onClick={() => { const { [level]: _mine, ...rest } = rules; save(rest, `${levelName(rules, level)} back to the starting answers`); }}>Put {levelName(rules, level)} back to the starting answers</button>}
        <p className="note">Nobody else can sign in yet, so today only you can open the app. These answers take effect for each person when sign-ins are added.</p>
      </main>
    </>
  );
}
