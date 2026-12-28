import { useState, type ReactNode } from "react";
import { addDays, type LocalDate, type Location } from "@rpm/core";
import { useAccess } from "./Access.js";
import type { Demo } from "./demo.js";
import { HouseFilter } from "./HouseFilter.js";
import { useHouse } from "./HouseRules.js";
import { asDays } from "./leave.js";
import { DAY, clock, dayDate, roleName } from "./model.js";
import { TimeOff as TimeOffForm, banksOf, type PersonFile } from "./Person.js";
import { KINDS, cautions, changed, sampleRequests, waiting, whereIs, type Coverage, type DayState, type Kind, type NewDays, type Request, type TimeOff, type Where } from "./requests.js";
import { SampleHero } from "./Sample.js";
import { EVERYONE, focusName, holdsIn, inFocus, type Focus } from "./sides.js";
import { Icon, Panel, Segmented } from "./ui.js";

type Tab = "waiting" | "yes" | "no" | "balances";
const STATE: Record<DayState, string> = { best: "Preferred", yes: "Available", no: "Off" };
const ago = (n: number) => (n === 0 ? "Today" : n === 1 ? "Yesterday" : `${n} days ago`);
const nameOf = (r: Request) => (r.kind === "coverage" ? [r.from, r.to ?? "", ...r.offers.map((o) => o.name)].join(" ") : r.who);

export function Requests({ demo, today, staff, house, employees, answer, note, save }: {
  demo: Demo; today: LocalDate; staff: readonly PersonFile[]; house: Location; employees: number;
  /** Yes or no, or null to take the answer back. */ answer: (r: Request, value: "Yes" | "No" | null, label: string) => void;
  /** Remembers a nudge. */ note: (id: string, value: string, label: string) => void;
  save: (p: PersonFile, label: string) => void;
}) {
  const access = useAccess();
  const rules = useHouse();
  const [kind, setKind] = useState<Kind>("coverage");
  const [tab, setTab] = useState<Tab>("waiting");
  const [focus, setFocus] = useState<Focus>(EVERYONE);
  const [find, setFind] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const decides = access.can("inSchedule") || access.level === "owner";
  const all = sampleRequests(today).map((r) => ({ r, at: whereIs(r, rules, demo.done?.[r.id]) }));
  const hit = (name: string) => name.toLowerCase().includes(find.trim().toLowerCase());
  const shown = all.filter(({ r }) => r.kind === kind && inFocus(r.roleId, focus) && hit(nameOf(r)));
  const count = (k: Kind) => all.filter((x) => x.r.kind === k && x.at === "you").length;
  const go = (k: Kind) => { setKind(k); setTab("waiting"); setOpen(null); };
  const over = (r: Request) => r.kind === "timeoff" && r.last < today;
  const lists: { title: string; list: Request[] }[] = tab === "waiting"
    ? [{ title: "Waiting on you", list: shown.filter((x) => x.at === "you").map((x) => x.r) }, ...(kind === "coverage" ? [{ title: "Waiting on teammates", list: shown.filter((x) => x.at === "mates").map((x) => x.r) }] : [])]
    : kind === "timeoff"
      ? [{ title: "", list: shown.filter((x) => (tab === "yes" ? x.at === "yes" && !over(x.r) : x.at === "no" || (x.at === "yes" && over(x.r)))).map((x) => x.r) }]
      : [{ title: "", list: shown.filter((x) => x.at === tab).map((x) => x.r) }];
  const people = staff.filter((p) => p.active && holdsIn(p, focus) && hit(p.name));
  const person = staff.find((p) => p.id === adding);

  const answers = (r: Request, at: Where) => {
    const what = r.kind === "coverage" ? `${r.to ?? r.from}'s shift` : `${r.who}'s ${r.kind === "days" ? "availability" : "time off"}`;
    if (at === "you") return decides ? <>
      <button className="secondary" onClick={() => answer(r, "No", `${what}: no`)}>No</button>
      <button className="primary" onClick={() => answer(r, "Yes", `${what}: yes`)}>Yes</button>
    </> : <span className="state">Waiting for an answer</span>;
    if (at === "mates") { const n = waiting(r as Coverage); return <span className="state">{n} of {(r as Coverage).offers.length} still to answer</span>; }
    const given = demo.done?.[r.id];
    return <><span className="state">{at === "no" ? "No" : given || r.kind !== "coverage" ? "Yes" : "Met your rules"}</span>{given && decides && <button className="link" onClick={() => answer(r, null, "Reopened")}>Change</button>}</>;
  };
  const row = (r: Request) => {
    const at = all.find((x) => x.r.id === r.id)!.at;
    const isOpen = open === r.id;
    return (
      <li key={r.id} className="req">
        <button className="req-main" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>
          <span className="req-who">{r.kind === "coverage" ? r.to ? <><s>{r.from}</s><Icon name="right" /><b>{r.to}</b></> : <b>{r.from}</b> : <b>{r.who}</b>}<small>{roleName(r.roleId)}</small></span>
          <span className="req-when">{when(r)}</span>
          <span className="req-note">{notes(r).map((n) => <small key={n.text} className={n.warn ? "bad" : ""}>{n.text}</small>)}</span>
        </button>
        <div className="req-do">{answers(r, at)}</div>
        {isOpen && <div className="req-more">{more(r)}</div>}
      </li>
    );
  };
  const when = (r: Request): ReactNode => r.kind === "coverage" ? <>{dayDate(r.date)}<small>{clock(r.start)} to {clock(r.end)}</small></>
    : r.kind === "timeoff" ? <>{dayDate(r.first)}{r.last !== r.first && ` to ${dayDate(r.last)}`}<small>{r.type}, {asDays(r.hours)}</small></>
    : <>From {dayDate(r.from)}<small>Sent {ago(r.ago).toLowerCase()}</small></>;
  const notes = (r: Request): { text: string; warn?: boolean }[] => r.kind === "coverage" ? cautions(r, rules).map((text) => ({ text, warn: true }))
    : r.kind === "timeoff" ? [...(r.alsoOff.length ? [{ text: `${r.alsoOff.join(" and ")} also off`, warn: true }] : []), ...(r.note ? [{ text: r.note }] : [])]
    : changed(r).map((c) => ({ text: `${DAY[c.day]}: ${STATE[c.now].toLowerCase()}` }));
  const more = (r: Request) => r.kind === "coverage" ? (
    <ul className="offers">{r.offers.map((o) => {
      const id = `nudge:${r.id}:${o.name}`;
      const nudged = demo.done?.[id];
      return <li key={o.name}><b>{o.name}</b><span>{o.answer === "yes" ? `Said yes ${ago(r.ago).toLowerCase()}` : o.answer === "no" ? "Said no" : `Asked ${ago(r.ago).toLowerCase()}`}</span>{o.answer === "waiting" && (nudged ? <span className="state">{nudged}</span> : <button className="link" onClick={() => note(id, "Nudged", `${o.name} nudged. Sample, nothing was sent`)}>Nudge</button>)}</li>;
    })}</ul>
  ) : r.kind === "timeoff" ? <dl className="facts"><div><dt>Asked</dt><dd>{ago(r.ago)}</dd></div><div><dt>Left now</dt><dd>{asDays(r.left)}</dd></div><div><dt>Left after</dt><dd>{asDays(r.left - (r.settled ? 0 : r.hours))}</dd></div></dl>
    : <Compare r={r} />;

  return (
    <>
      <SampleHero title="Requests" sub={KINDS.map((k) => ({ k, n: count(k.id) })).filter((x) => x.n).length ? `${KINDS.reduce((n, k) => n + count(k.id), 0)} waiting on you` : "Nothing waiting on you"} needs="your team has sign-ins">
        <Segmented<Kind> label="Kind of request" value={kind} onChange={go} options={KINDS.map((k) => ({ ...k, alert: count(k.id) }))} />
      </SampleHero>
      <main className="wrap requests">
        <div className="req-tools">
          <Segmented<Tab> label="Show" value={tab} onChange={(t) => { setTab(t); setOpen(null); }} options={kind === "timeoff" ? [{ id: "waiting", label: "Pending" }, { id: "yes", label: "Upcoming" }, { id: "no", label: "History" }, { id: "balances", label: "Balances" }] : [{ id: "waiting", label: "Waiting" }, { id: "yes", label: "Approved" }, { id: "no", label: "Turned down" }]} />
          <input className="find" type="search" aria-label="Find a name" placeholder="Find a name" value={find} onChange={(e) => setFind(e.target.value)} />
        </div>
        <HouseFilter value={focus} onChange={setFocus} sees={access.sees} />
        {tab === "balances" ? <>
          <div className="section-head"><h2>Days left</h2></div>
          {people.length ? <ul className="balances">{people.map((p) => <li key={p.id}><button onClick={() => setAdding(p.id)} disabled={!access.can("people")}><b>{p.name}<small>{p.roles.map((x) => roleName(x.roleId)).join(", ")}</small></b>{banksOf(p, house, employees, today).filter((b) => b.id !== "unpaid").map((b) => <span key={b.id}>{asDays(b.hours - b.used)}<small>{b.name}</small></span>)}{access.can("people") && <Icon name="right" />}</button></li>)}</ul> : <p className="note">Nobody in {focusName(focus).toLowerCase()} matches.</p>}
          <p className="note">From each person's file. Tap someone to add time off.</p>
        </> : lists.map(({ title, list }) => (
          <section key={title}>
            {title && <h2>{title}{list.length > 0 && <small>{list.length}</small>}</h2>}
            {list.length ? <ul className="reqs">{list.map(row)}</ul> : <p className="note">{title === "Waiting on teammates" ? "Nobody is waiting on a teammate." : "Nothing here."}</p>}
          </section>
        ))}
        {kind === "coverage" && tab === "waiting" && <p className="note">{rules.swapAlone ? "Swaps that meet your rules go straight to Approved." : "Every swap waits for a yes."}{access.can("houseRules") && <> <a className="link" href="#rules">Change the rules</a></>}</p>}
      </main>
      {person && <div className="over"><Panel title={person.name} sub={roleName(person.roles[0]?.roleId ?? "")} onClose={() => setAdding(null)}><TimeOffForm p={person} house={house} employees={employees} save={save} /></Panel></div>}
    </>
  );
}

/** The week they work now beside the week they want. */
function Compare({ r }: { r: NewDays }) {
  const week = (title: string, states: readonly DayState[]) => <tr><th scope="row">{title}</th>{states.map((s, i) => <td key={i} className={`${s} ${r.now[i] !== r.next[i] ? "moved" : ""}`}><span>{STATE[s]}</span></td>)}</tr>;
  return (
    <>
      <div className="scroll"><table className="compare"><thead><tr><th />{DAY.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead><tbody>{week("Now", r.now)}{week("Asked for", r.next)}</tbody></table></div>
      <p className="note">Yes changes the days Schedule can use from now on. It starts {dayDate(r.from)} for {r.who}, so check any week before then.</p>
    </>
  );
}
