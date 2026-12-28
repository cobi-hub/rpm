import { createContext, useContext } from "react";
import { useAccess } from "./Access.js";
import { LEVELS, levelWords } from "./access.js";
import { HOUSE_RULES, type HouseRules as Rules } from "./houserules.js";
import { Segmented, Switch } from "./ui.js";

export const HouseContext = createContext<Rules>(HOUSE_RULES);
export const useHouse = () => useContext(HouseContext);

function Choice<T extends number | null>({ label, note, value, options, onChange }: { label: string; note: string; value: T; options: readonly [T, string][]; onChange: (v: T, said: string) => void }) {
  return (
    <label className="choice"><span><b>{label}</b><small>{note}</small></span>
      <select value={String(value)} onChange={(e) => { const [v, said] = options.find(([o]) => String(o) === e.target.value)!; onChange(v, said); }}>{options.map(([v, text]) => <option key={String(v)} value={String(v)}>{text}</option>)}</select>
    </label>
  );
}

/** The restaurant's own rules. Each one changes what the rest of the app does. */
export function HouseRules({ save }: { save: (r: Rules, label: string) => void }) {
  const r = useHouse();
  const access = useAccess();
  const set = (p: Partial<Rules>, label: string) => save({ ...r, ...p }, label);
  const approves = LEVELS.filter((l) => access.levelCan(l, "overLimit")).map((l) => levelWords(access.rules, l)).join(" or ") || "nobody right now";
  const swaps = LEVELS.filter((l) => access.levelCan(l, "inSchedule")).map((l) => levelWords(access.rules, l)).join(" or ") || "nobody right now";
  return (
    <>
      <section className="hero slim"><div className="wrap narrow"><h1>House rules</h1><p>How your restaurant runs. Change any of it, any time.</p></div></section>
      <main className="wrap narrow rules">
        <h2>Shift swaps</h2>
        <Switch label="Staff can swap without a manager" note={r.swapAlone ? "On. A swap that breaks a rule below still comes to you as a yes or no." : `Off. Every swap waits for a yes or no from ${swaps}.`} on={r.swapAlone} onChange={(on) => set({ swapAlone: on }, on ? "Swaps can go through on their own" : "Every swap needs a yes")} />
        {r.swapAlone && <>
          <Switch label="Same position only" note="A captain can swap with a captain." on={r.swapSamePosition} onChange={(on) => set({ swapSamePosition: on }, `Same position only ${on ? "on" : "off"}`)} />
          <Switch label="Nobody goes into overtime" note="Overtime is always paid, either way." on={r.swapNoOvertime} onChange={(on) => set({ swapNoOvertime: on }, `No overtime from swaps ${on ? "on" : "off"}`)} />
          {r.restHours > 0 && <Switch label="Enough rest" note={`At least ${r.restHours} hours between shifts.`} on={r.swapRest} onChange={(on) => set({ swapRest: on }, `Enough rest ${on ? "on" : "off"}`)} />}
        </>}

        <h2>Schedule</h2>
        <Choice label="Rest between closing and opening" note="A heads-up. It never blocks the schedule." value={r.restHours} options={[[0, "No heads-up"], [8, "8 hours"], [9, "9 hours"], [10, "10 hours"], [11, "11 hours"], [12, "12 hours"]]} onChange={(restHours, said) => set({ restHours }, `Rest: ${said.toLowerCase()}`)} />
        <Choice label="Schedule goes out" note="The app reminds you when it's late." value={r.outDays} options={[[0, "No deadline"], [7, "7 days ahead"], [10, "10 days ahead"], [14, "2 weeks ahead"], [21, "3 weeks ahead"]]} onChange={(outDays, said) => set({ outDays }, `Schedule: ${said.toLowerCase()}`)} />
        <Choice label="Ask for a day off" note="Sick days never need notice." value={r.askDays} options={[[0, "Any time"], [7, "1 week ahead"], [14, "2 weeks ahead"], [21, "3 weeks ahead"], [30, "30 days ahead"]]} onChange={(askDays, said) => set({ askDays }, `Days off: ${said.toLowerCase()}`)} />
        <Switch label="Staff see “until cut”" note={r.untilCut ? "On. Closers see “to close”. You still see the hours and cost." : "Off. Staff see an end time on every shift."} on={r.untilCut} onChange={(on) => set({ untilCut: on }, on ? "Staff see “until cut”" : "Staff see end times")} />

        {access.can("overLimit") && <>
          <h2>When a schedule needs approval</h2>
          <p className="note">Past these, whoever built it has to ask {approves}.</p>
          <Choice label="Over budget by more than" note="For the week." value={r.overBudgetCents} options={[[0, "$0"], [25000, "$250"], [50000, "$500"], [100000, "$1,000"], [200000, "$2,000"], [null, "No limit"]]} onChange={(overBudgetCents, said) => set({ overBudgetCents }, `Over budget: ${said.toLowerCase()}`)} />
          <Choice label="Overtime of more than" note="Everyone's added together, for the week." value={r.overtimeHours} options={[[0, "0 hours"], [5, "5 hours"], [10, "10 hours"], [20, "20 hours"], [null, "No limit"]]} onChange={(overtimeHours, said) => set({ overtimeHours }, `Overtime: ${said.toLowerCase()}`)} />
        </>}

        <h2>Time clock</h2>
        <Segmented label="Time clock" value={r.clock} onChange={(clock) => set({ clock }, clock === "ipad" ? "Staff clock in on RPM's iPad" : "Staff clock in on your POS")} options={[{ id: "ipad", label: "RPM on an iPad" }, { id: "pos", label: "Our POS" }]} />
        <p className="note">{r.clock === "ipad" ? "Staff will clock in on a shared iPad at the restaurant, never on their phones. The clock isn't built yet." : "Staff keep clocking in on your POS, such as Toast, and RPM will read the hours. The connection isn't built yet."}</p>

        {access.can("payroll") && <><h2>Tips</h2><p className="note">Pooling and points are under Tip rules in <a className="link" href="#payday">Hours and tips</a>.</p></>}
        <p className="note law">Overtime pay, breaks and sick leave follow the law where you are. Nothing on this page turns them off.</p>
      </main>
    </>
  );
}
