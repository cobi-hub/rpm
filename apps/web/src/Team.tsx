import { useState } from "react";
import { formatCents, minimumWageFor, JURISDICTIONS, type Location, type StaffMember, type Weekday } from "@rpm/core";
import { newId } from "./App.js";
import { ALL_ROLES, DAY, ROLES, hrs, roleName, type WeekView } from "./model.js";
import { Avatar, type PersonFile } from "./Person.js";
import { TipPick } from "./Positions.js";
import { Icon, Panel } from "./ui.js";

export interface PersonDraft {
  id: string | null;
  name: string;
  /** Role id to hourly rate as typed. Present = trained for it. */
  roles: Record<string, string>;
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

export const draftOf = (p: PersonFile): PersonDraft => ({
  id: p.id, name: p.name, roles: Object.fromEntries(p.roles.map((r) => [r.roleId, money(rateOf(r))])), tips: Object.fromEntries(p.roles.map((r) => [r.roleId, tippedAs(r)])),
  days: [...p.availableDays], max: String(p.maxWeeklyHours), phone: p.phone ?? "", email: p.email ?? "", started: p.started ?? "", emergency: p.emergency ?? "", wants: p.wants ? String(p.wants) : "", notes: p.notes ?? "",
});

export function Team({ staff, view, draft, setDraft, save, loadSample }: {
  staff: StaffMember[]; view: WeekView; draft: PersonDraft | null; setDraft: (d: PersonDraft | null) => void;
  save: (p: StaffMember, isNew: boolean) => void; loadSample: () => void;
}) {
  const [find, setFind] = useState("");
  const active = staff.filter((p) => p.active);
  const shown = active.filter((p) => `${p.name} ${p.roles.map((r) => roleName(r.roleId)).join(" ")}`.toLowerCase().includes(find.trim().toLowerCase()));
  const sample = active.some((p) => p.id.startsWith("sample-"));

  return (
    <>
      <section className="hero slim">
        <div className="wrap hero-row">
          <div><h1>Team</h1><p>{active.length === 1 ? "1 person" : `${active.length} people`}. Who can work what, when, and for how much.</p></div>
          <div className="hero-actions"><a className="ghost" href="#positions">Positions</a><a className="ghost" href="#import"><Icon name="file" />Import</a><button className="primary light" onClick={() => setDraft(BLANK_PERSON)}><Icon name="plus" />Add person</button></div>
        </div>
      </section>
      <main className="wrap split">
        <div className="work">
          {active.length > 0 && <input id="find" className="search" type="search" placeholder="Find a name or position" aria-label="Find a name or position" value={find} onChange={(e) => setFind(e.target.value)} />}
          {sample && <p className="note">These are made-up people. Open one to put a real name on it, or remove it.</p>}
          {!active.length ? (
            <div className="card empty">
              <b>Nobody here yet.</b>
              <p>Add your first person, import a list, or load made-up people to try the schedule.</p>
              <button className="secondary" onClick={loadSample}>Use sample people</button>
            </div>
          ) : !shown.length ? <div className="card empty">Nobody matches “{find}”.</div> : (
            <ul className="card roster">
              {shown.map((p) => {
                const m = view.minutes.get(p.id);
                return (
                  <li key={p.id}>
                    <a href={`#team/${p.id}`}>
                      <Avatar p={p as PersonFile} />
                      <span className="who"><b>{p.name}</b><small>{p.roles.map((r) => `${roleName(r.roleId)} $${money(rateOf(r))}`).join(" · ")}</small></span>
                      <span className="week" role="img" aria-label={`Works ${p.availableDays.map((d) => DAY[d]).join(", ")}`}>{DAY.map((d, i) => <i key={d} className={p.availableDays.includes(i as Weekday) ? "on" : ""}>{d[0]}</i>)}</span>
                      <span className={`load ${m?.overtime ? "warn" : ""}`}><b>{hrs(m?.worked ?? 0)}</b> of {p.maxWeeklyHours} hours</span>
                      <Icon name="right" />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <aside className="side">
          {draft ? <PersonForm key={draft.id ?? "new"} draft={draft} setDraft={setDraft} staff={staff} save={save} house={view.ctx.location} /> : (
            <section className="thinking"><h2>How this is used</h2><p className="note">The schedule offers only people trained for the position. It ranks whoever is free with the fewest hours first and warns before anyone goes into overtime.</p></section>
          )}
        </aside>
      </main>
    </>
  );
}

export function PersonForm({ draft: d, setDraft, staff, save, house }: { house: Location; draft: PersonDraft; setDraft: (d: PersonDraft | null) => void; staff: StaffMember[]; save: (p: StaffMember, isNew: boolean) => void }) {
  const [tried, setTried] = useState(false);
  const existing = staff.find((p) => p.id === d.id);
  const roleIds = Object.keys(d.roles);
  const max = Number(d.max);
  const floor = minimumWageFor(JURISDICTIONS[house.jurisdiction], house.minimumWageCents);
  const problems = [
    !d.name.trim() && "Add a name.",
    !roleIds.length && "Pick a position.",
    roleIds.some((r) => !(Number(d.roles[r]) > 0)) && "Every position needs an hourly rate.",
    !d.days.length && "Pick at least one day.",
    d.wants.trim() !== "" && !(Number(d.wants) > 0 && Number(d.wants) <= 80) && "Hours wanted should be between 1 and 80.",
    !(max > 0 && max <= 80) && "Hours a week should be between 1 and 80.",
  ].filter(Boolean);
  const low = roleIds.some((r) => Number(d.roles[r]) > 0 && Number(d.roles[r]) * 100 < floor);
  const credit = !!JURISDICTIONS[house.jurisdiction].tipCredit && roleIds.every((r) => Number(d.roles[r]) * 100 >= floor || d.tips[r]);
  const [more, setMore] = useState(false);
  const swap = (from: string | null, to: string) => {
    const r = role(to);
    if (!r) return;
    const keep = Object.entries(d.roles).map(([k, v]) => (k === from ? [to, money(r.defaultRateCents)] : [k, v]));
    setDraft({ ...d, roles: Object.fromEntries(from ? keep : [...keep, [to, money(r.defaultRateCents)]]), tips: { ...d.tips, [to]: r.tipEligible } });
    setMore(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (problems.length) return;
    const file: PersonFile = {
      ...existing,
      id: d.id ?? newId(), name: d.name.trim(), active: true, maxWeeklyHours: max,
      roles: roleIds.map((id) => ({ roleId: id, rateCents: Math.round(Number(d.roles[id]) * 100), tipped: d.tips[id] ?? role(id)?.tipEligible ?? false })),
      availableDays: [...d.days].sort(),
      phone: d.phone.trim(), email: d.email.trim(), started: d.started, emergency: d.emergency.trim(), notes: d.notes.trim(),
    };
    if (d.wants.trim()) file.wants = Number(d.wants);
    else delete file.wants;
    save(file, !d.id);
    setDraft(null);
  };

  return (
    <Panel title={existing ? existing.name : "Add person"} onClose={() => setDraft(null)} foot={<>
      {existing && <button className="danger" onClick={() => { save({ ...existing, active: false }, false); setDraft(null); }}>Remove from team</button>}
      <button className="primary" form="person" type="submit">Save</button>
    </>}>
      <form id="person" onSubmit={submit} noValidate>
        <label className="field">Name<input id="p-name" value={d.name} autoComplete="off" onChange={(e) => setDraft({ ...d, name: e.target.value })} /></label>
        <fieldset><legend>Position</legend>
          {[...roleIds, ...(more || !roleIds.length ? [null] : [])].map((id) => (
            <div className="held" key={id ?? "new"}>
              <div className="held-top">
                <select aria-label="Position" value={id ?? ""} onChange={(e) => swap(id, e.target.value)}>
                  {!id && <option value="" disabled>Choose a position</option>}
                  {ALL_ROLES.filter((r) => r.id === id || (!(r.id in d.roles) && ROLES.includes(r))).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
                {id && <span className="money">$<input inputMode="decimal" aria-label={`${roleName(id)} hourly rate`} value={d.roles[id]} onChange={(e) => setDraft({ ...d, roles: { ...d.roles, [id]: e.target.value } })} /></span>}
                {roleIds.length > 1 && id && <button type="button" className="round" aria-label={`Remove ${roleName(id)}`} onClick={() => { const { [id]: _off, ...roles } = d.roles; setDraft({ ...d, roles }); }}><Icon name="close" /></button>}
              </div>
              {id && <div className="held-tip"><span>{d.name.trim() ? `Is ${d.name.trim().split(" ")[0]} tipped?` : "Are they tipped?"}</span><TipPick name={roleName(id)} value={d.tips[id] ?? null} onChange={(t) => setDraft({ ...d, tips: { ...d.tips, [id]: t } })} /></div>}
            </div>
          ))}
          {roleIds.length > 0 && !more && ROLES.some((r) => !(r.id in d.roles)) && <button type="button" className="link" onClick={() => setMore(true)}>Add another position</button>}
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
