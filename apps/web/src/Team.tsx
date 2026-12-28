import { isMadeUp } from "./madeup.js";
import { useState } from "react";
import { formatCents, minimumWageFor, JURISDICTIONS, jurisdictionOn, type Location, type StaffMember, type Weekday } from "@rpm/core";
import { levelOf, whoSetsPay } from "./access.js";
import { useAccess } from "./Access.js";
import { newId } from "./App.js";
import { ALL_ROLES, DAY, ROLES, roleName, type WeekView , localToday } from "./model.js";
import { Avatar, type PersonFile } from "./Person.js";
import { MessagePanel, type MessageTo } from "./Message.js";
import { SIDES, SIDE_NAMES, focusName, holdsIn, inFocus, sideOfPerson, type Focus, type Shown } from "./sides.js";
import { SUGGESTIONS, moreSuggestions, positionId, sharedRate } from "./positions.js";
import { Icon, Panel, Segmented } from "./ui.js";

export type SavePerson = (p: StaffMember, isNew: boolean, names: Record<string, string>) => void;
export interface PersonDraft {
  id: string | null;
  name: string;
  /** Role id to hourly rate as typed. Present = trained for it. */
  roles: Record<string, string>;
  /** Names for positions this restaurant doesn't have yet, by id. */
  names?: Record<string, string>;
  tips: Record<string, boolean>;
  days: Weekday[];
  max: string;
  phone: string;
  email: string;
  started: string;
  emergency: string;
  wants: string;
  notes: string;
}

export const BLANK_PERSON: PersonDraft = { id: null, name: "", roles: {}, tips: {}, days: [0, 1, 2, 3, 4, 5, 6], max: "40", phone: "", email: "", started: "", emergency: "", wants: "", notes: "" };

export const money = (cents: number) => (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100));
const role = (id: string) => ALL_ROLES.find((r) => r.id === id);
export const tippedAs = (r: StaffMember["roles"][number]) => r.tipped ?? role(r.roleId)?.tipEligible ?? false;
export const rateOf = (r: StaffMember["roles"][number]) => r.rateCents ?? role(r.roleId)?.defaultRateCents ?? 0;

/** Everyone's pay is their own, so it is always read from the person. */
export const Pay = ({ p }: { p: StaffMember }) => (
  <span className="pay">{p.roles.some((r) => rateOf(r) > 0) ? <><b>{p.roles.map((r) => (rateOf(r) > 0 ? `$${money(rateOf(r))}` : "–")).join(" / ")}</b><i> an hour</i></> : <span className="warn">Add pay</span>}</span>
);

export const draftOf = (p: PersonFile): PersonDraft => ({
  id: p.id, name: p.name, roles: Object.fromEntries(p.roles.map((r) => [r.roleId, rateOf(r) > 0 ? money(rateOf(r)) : ""])), tips: Object.fromEntries(p.roles.map((r) => [r.roleId, tippedAs(r)])),
  days: [...p.availableDays], max: String(p.maxWeeklyHours), phone: p.phone ?? "", email: p.email ?? "", started: p.started ?? "", emergency: p.emergency ?? "", wants: p.wants ? String(p.wants) : "", notes: p.notes ?? "",
});

type Sort = "name" | "position";

/** The roster: who is on the team and what they do. Hours and days off live in Schedule. */
export function Team({ staff, view, draft, setDraft, save, loadSample, openCard }: {
  /** The quick card first. Everything is one more tap away. */ openCard: (id: string) => void;
  staff: StaffMember[]; view: WeekView; draft: PersonDraft | null; setDraft: (d: PersonDraft | null) => void;
  save: SavePerson; loadSample: () => void;
}) {
  const [find, setFind] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [side, setSide] = useState<Shown>("all");
  const [message, setMessage] = useState<MessageTo | null>(null);
  const access = useAccess();
  const mayEdit = access.can("people");
  const active = staff.filter((p) => p.active && access.sees.includes(sideOfPerson(p)));
  const focus: Focus = { side, roles: [] };
  const shown = active
    .filter((p) => holdsIn(p, focus) && `${p.name} ${p.roles.map((r) => roleName(r.roleId)).join(" ")}`.toLowerCase().includes(find.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  const main = (p: StaffMember) => (p.roles.find((r) => inFocus(r.roleId, focus)) ?? p.roles[0])?.roleId ?? "";
  const order = ALL_ROLES.map((r) => r.id);
  const groups = sort === "name" ? [{ id: "", list: shown }] : [...new Set(shown.map(main))].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((id) => ({ id, list: shown.filter((p) => main(p) === id) }));
  const sample = active.some((p) => isMadeUp(p));
  const changed = sort !== "name" || side !== "all" || find !== "";
  const write = (to: MessageTo) => { setDraft(null); setMessage(to); };

  return (
    <>
      <section className="hero slim">
        <div className="wrap hero-row">
          <div><h1>Team</h1><p>{active.length === 1 ? "1 person" : `${active.length} people`}.</p></div>
          <div className="hero-actions">
            {active.length > 0 && <button className="ghost" aria-label="Message a group" onClick={() => write({ group: { side: access.sees.length < 2 ? access.sees[0]! : side, roles: [] } })}><Icon name="note" />Message<span className="wide"> a group</span></button>}
            {mayEdit && <><a className="ghost" href="#import"><Icon name="file" />Import</a><button className="primary light" aria-label="Add person" onClick={() => { setMessage(null); setDraft(BLANK_PERSON); }}><Icon name="plus" />Add<span className="wide"> person</span></button></>}
          </div>
        </div>
      </section>
      <main className={(draft && mayEdit) || message ? "wrap split" : "wrap"}>
        <div className="work">
          {active.length > 0 && <>
            <input id="find" className="search" type="search" placeholder="Find a name or position" aria-label="Find a name or position" value={find} onChange={(e) => setFind(e.target.value)} />
            <div className="sorts">
              <Segmented<Sort> label="Sort" value={sort} onChange={setSort} options={[{ id: "name", label: "By name" }, { id: "position", label: "By position" }]} />
              {access.sees.length > 1 && <Segmented<Shown> label="Side of the house" value={side} onChange={setSide} options={[{ id: "all", label: "Everyone" }, ...SIDES.map((s) => ({ id: s, label: SIDE_NAMES[s] }))]} />}
              {changed && <button className="link" onClick={() => { setSort("name"); setSide("all"); setFind(""); }}>Clear</button>}
            </div>
          </>}
          {sample && <p className="note">These are made-up people. Open one to put a real name on it, or remove it.</p>}
          {!active.length ? (
            <div className="card empty">
              <b>Nobody here yet.</b>
              <p>Add your first person, import a list, or load made-up people to try the schedule.</p>
              <button className="secondary" onClick={loadSample}>Use sample people</button>
            </div>
          ) : !shown.length ? <div className="card empty">{find.trim() ? `Nobody matches “${find}”.` : `Nobody in ${focusName(focus).toLowerCase()} yet.`}</div> : (
            groups.map(({ id, list }) => <section key={id} className="roster-group">{id && <h2>{roleName(id)} <small>{list.length}</small></h2>}<ul className="card roster">
              {list.map((p) => (
                <li key={p.id} className="person-row">
                  <a href={`#team/${p.id}`} onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); openCard(p.id); } }}>
                    <Avatar p={p as PersonFile} />
                    <span className="who"><b>{p.name}</b><small>{p.roles.map((r) => roleName(r.roleId)).join(", ")}</small></span>
                    {access.can("seePay") && <Pay p={p} />}
                  </a>
                  <button className="secondary" aria-label={`Message ${p.name}`} onClick={() => write({ person: p as PersonFile })}>Message</button>
                </li>
              ))}
            </ul></section>)
          )}
        </div>
        {draft && mayEdit ? <aside className="side"><PersonForm key={draft.id ?? "new"} draft={draft} setDraft={setDraft} staff={staff} save={save} house={view.ctx.location} /></aside>
          : message && <aside className="side"><MessagePanel key={"person" in message ? message.person.id : "group"} to={message} setTo={setMessage} staff={active} sees={access.sees} onClose={() => setMessage(null)} /></aside>}
      </main>
    </>
  );
}

const OWN = "own-name";

export function PersonForm({ draft: d, setDraft, staff, save, house }: { house: Location; draft: PersonDraft; setDraft: (d: PersonDraft | null) => void; staff: StaffMember[]; save: SavePerson }) {
  const [tried, setTried] = useState(false);
  const existing = staff.find((p) => p.id === d.id);
  const roleIds = Object.keys(d.roles);
  const access = useAccess();
  const level = levelOf(access.rules, (existing ?? { roles: [] }) as unknown as PersonFile, roleIds.map((id) => d.names?.[id] ?? roleName(id)));
  /** They may edit this person, but not what they are paid. */
  const locked = !access.canSetPay(level);
  const max = Number(d.max);
  const floor = minimumWageFor(jurisdictionOn(house.jurisdiction, localToday()), house.minimumWageCents);
  const problems = [
    !d.name.trim() && "Add a name.",
    !roleIds.length && "Pick a position.",
    !locked && roleIds.some((r) => !(Number(d.roles[r]) > 0)) && "Add what they're paid an hour.",
    roleIds.some((r) => d.tips[r] === undefined) && "Say if they're tipped.",
    !d.days.length && "Pick at least one day.",
    d.wants.trim() !== "" && !(Number(d.wants) > 0 && Number(d.wants) <= 80) && "Hours wanted should be between 1 and 80.",
    !(max > 0 && max <= 80) && "Hours a week should be between 1 and 80.",
  ].filter(Boolean);
  const low = !locked && roleIds.some((r) => Number(d.roles[r]) > 0 && Number(d.roles[r]) * 100 < floor);
  const credit = !!JURISDICTIONS[house.jurisdiction].tipCredit && roleIds.every((r) => Number(d.roles[r]) * 100 >= floor || d.tips[r]);
  const [more, setMore] = useState(false);
  /** The position being named by hand: an id already held, "" for a new line, or null for none. */
  const [naming, setNaming] = useState<string | null>(null);
  const nameOf = (id: string) => d.names?.[id] ?? roleName(id);
  const hold = (from: string | null, to: string, name?: string) => {
    if (to in d.roles) return setNaming(null);
    const shared = sharedRate(to, staff);
    const line: [string, string] = [to, shared ? money(shared) : ""];
    const keep = Object.entries(d.roles).map(([k, v]) => (k === from ? line : ([k, v] as [string, string])));
    const usual = role(to)?.tipEligible ?? SUGGESTIONS.find((x) => x.id === to)?.tipped;
    const { [to]: _was, ...tips } = d.tips;
    setDraft({ ...d, roles: Object.fromEntries(from ? keep : [...keep, line]), tips: typeof usual === "boolean" ? { ...tips, [to]: usual } : tips, ...(name ? { names: { ...d.names, [to]: name } } : {}) });
    setMore(false);
    setNaming(null);
  };
  const pick = (from: string | null, to: string) => (to === OWN ? setNaming(from ?? "") : hold(from, to));

  const kept = (id: string) => { const held = existing?.roles.find((r) => r.roleId === id); return held ? rateOf(held) : 0; };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (problems.length) return;
    const file: PersonFile = {
      ...existing,
      id: d.id ?? newId(), name: d.name.trim(), active: true, maxWeeklyHours: max,
      roles: roleIds.map((id) => ({ roleId: id, rateCents: locked ? kept(id) : Math.round(Number(d.roles[id]) * 100), tipped: d.tips[id]! })),
      availableDays: [...d.days].sort(),
      phone: d.phone.trim(), email: d.email.trim(), started: d.started, emergency: d.emergency.trim(), notes: d.notes.trim(),
    };
    if (d.wants.trim()) file.wants = Number(d.wants);
    else delete file.wants;
    save(file, !d.id, Object.fromEntries(roleIds.map((id) => [id, nameOf(id)])));
    setDraft(null);
  };

  return (
    <Panel title={existing ? existing.name : "Add person"} onClose={() => setDraft(null)} foot={<>
      {existing && <button className="danger" onClick={() => { save({ ...existing, active: false }, false, {}); setDraft(null); }}>Remove from team</button>}
      <button className="primary" form="person" type="submit">Save</button>
    </>}>
      <form id="person" onSubmit={submit} noValidate>
        <label className="field">Name<input id="p-name" value={d.name} autoComplete="off" onChange={(e) => setDraft({ ...d, name: e.target.value })} /></label>
        <fieldset><legend>Position</legend>
          {[...roleIds, ...(more || !roleIds.length ? [null] : [])].map((id) => (
            <div className="held" key={id ?? "new"}>
              <div className="held-top">
                {naming === (id ?? "") ? <OwnName onDone={(name) => (name ? hold(id, positionId(name, newId), name) : setNaming(null))} /> : (
                  <select aria-label="Position" value={id ?? ""} onChange={(e) => pick(id, e.target.value)}>
                    {!id && <option value="" disabled>Choose a position</option>}
                    {id && !ALL_ROLES.some((r) => r.id === id) && <option value={id}>{nameOf(id)}</option>}
                    {ALL_ROLES.filter((r) => r.id === id || (!(r.id in d.roles) && ROLES.includes(r))).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                    <option value={OWN}>Type your own name…</option>
                    <optgroup label="More">{moreSuggestions().filter((x) => !(x.id in d.roles)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
                  </select>
                )}
                {id && naming !== id && !locked && <span className="money">$<input inputMode="decimal" placeholder="0" aria-label={`${nameOf(id)} hourly rate`} aria-invalid={tried && !(Number(d.roles[id]) > 0)} value={d.roles[id]} onChange={(e) => setDraft({ ...d, roles: { ...d.roles, [id]: e.target.value } })} />an hour</span>}
                {roleIds.length > 1 && id && <button type="button" className="round" aria-label={`Remove ${nameOf(id)}`} onClick={() => { const { [id]: _off, ...roles } = d.roles; setDraft({ ...d, roles }); }}><Icon name="close" /></button>}
              </div>
              {id && <div className="held-tip"><span>{d.name.trim() ? `Is ${d.name.trim().split(" ")[0]} tipped?` : "Are they tipped?"}</span><TipPick name={nameOf(id)} value={d.tips[id] ?? null} onChange={(t) => setDraft({ ...d, tips: { ...d.tips, [id]: t } })} /></div>}
            </div>
          ))}
          {locked && roleIds.length > 0 && <p className="note">Pay is set by {whoSetsPay(access.rules, level)}.</p>}
          {roleIds.length > 0 && !more && <button type="button" className="link" onClick={() => setMore(true)}>Add another position</button>}
        </fieldset>
        <fieldset><legend>Days they can work</legend>
          <div className="daypick">{DAY.map((label, i) => {
            const day = i as Weekday;
            const on = d.days.includes(day);
            return <button type="button" key={label} aria-pressed={on} aria-label={label} onClick={() => setDraft({ ...d, days: on ? d.days.filter((x) => x !== day) : [...d.days, day] })}>{label[0]}</button>;
          })}</div>
        </fieldset>
        <div className="pair"><label className="field">Hours wanted<input id="p-wants" inputMode="numeric" value={d.wants} onChange={(e) => setDraft({ ...d, wants: e.target.value })} /></label>
        <label className="field">Most hours a week<input id="p-max" inputMode="numeric" value={d.max} onChange={(e) => setDraft({ ...d, max: e.target.value })} /></label></div>
        {existing && <><fieldset className="stack"><legend>Contact</legend>
          <label className="field">Phone<input id="p-phone" type="tel" autoComplete="off" value={d.phone} onChange={(e) => setDraft({ ...d, phone: e.target.value })} /></label>
          <label className="field">Email<input id="p-email" type="email" autoComplete="off" value={d.email} onChange={(e) => setDraft({ ...d, email: e.target.value })} /></label>
          <label className="field">Start date<input id="p-started" type="date" value={d.started} onChange={(e) => setDraft({ ...d, started: e.target.value })} /></label>
          <label className="field">Emergency contact<input id="p-emergency" autoComplete="off" placeholder="Name and phone" value={d.emergency} onChange={(e) => setDraft({ ...d, emergency: e.target.value })} /></label>
        </fieldset>
        <label className="field">Notes<textarea id="p-notes" rows={3} value={d.notes} onChange={(e) => setDraft({ ...d, notes: e.target.value })} /></label></>}
        {low && <p className="note warn">Below the {formatCents(floor)} an hour minimum wage where this restaurant is.{credit && " That's only allowed with a tip credit, so check the tipped rate first."}</p>}
        {tried && problems.length > 0 && <p className="note bad" role="alert">{problems.join(" ")}</p>}
      </form>
    </Panel>
  );
}

function OwnName({ onDone }: { onDone: (name: string) => void }) {
  const [name, setName] = useState("");
  return <input className="own" aria-label="Your name for the position" placeholder="What you call it" autoFocus autoComplete="off" maxLength={40} value={name} onChange={(e) => setName(e.target.value)}
    onBlur={() => onDone(name.trim())} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onDone(name.trim()); } if (e.key === "Escape") { e.stopPropagation(); onDone(""); } }} />;
}

export function TipPick({ name, value, onChange }: { name: string; value: boolean | null; onChange: (tipped: boolean) => void }) {
  return (
    <span className="tippick" role="group" aria-label={`Is ${name} tipped?`}>
      <button type="button" aria-pressed={value === true} onClick={() => onChange(true)}>Tipped</button>
      <button type="button" aria-pressed={value === false} onClick={() => onChange(false)}>Not tipped</button>
    </span>
  );
}
