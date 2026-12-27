import { useState } from "react";
import { formatCents, minimumWageFor, JURISDICTIONS, type Location, type StaffMember, type Weekday } from "@rpm/core";
import { newId } from "./App.js";
import { DAY, ROLES, hrs, roleName, type WeekView } from "./model.js";
import { Icon, Panel } from "./ui.js";

export interface PersonDraft {
  id: string | null;
  name: string;
  /** Role id to hourly rate as typed. Present = trained for it. */
  roles: Record<string, string>;
  days: Weekday[];
  max: string;
}

export const BLANK_PERSON: PersonDraft = { id: null, name: "", roles: {}, days: [0, 1, 2, 3, 4, 5, 6], max: "40" };

const rate = (cents: number) => (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100));
const defaultRate = (roleId: string) => ROLES.find((r) => r.id === roleId)!.defaultRateCents;
const rateOf = (r: StaffMember["roles"][number]) => r.rateCents ?? defaultRate(r.roleId);

export function Team({ staff, view, draft, setDraft, save, loadSample, writeUp }: {
  staff: StaffMember[]; view: WeekView; draft: PersonDraft | null; setDraft: (d: PersonDraft | null) => void;
  save: (p: StaffMember, isNew: boolean) => void; loadSample: () => void; writeUp: (p: StaffMember) => void;
}) {
  const [find, setFind] = useState("");
  const active = staff.filter((p) => p.active);
  const shown = active.filter((p) => `${p.name} ${p.roles.map((r) => roleName(r.roleId)).join(" ")}`.toLowerCase().includes(find.trim().toLowerCase()));
  const sample = active.some((p) => p.id.startsWith("sample-"));
  const edit = (p: StaffMember) => setDraft({ id: p.id, name: p.name, roles: Object.fromEntries(p.roles.map((r) => [r.roleId, rate(rateOf(r))])), days: [...p.availableDays], max: String(p.maxWeeklyHours) });

  return (
    <>
      <section className="hero slim">
        <div className="wrap hero-row">
          <div><h1>Team</h1><p>{active.length} people. Who can work what, when, and for how much.</p></div>
          <div className="hero-actions"><a className="ghost" href="#import"><Icon name="file" />Import</a><button className="primary light" onClick={() => setDraft(BLANK_PERSON)}><Icon name="plus" />Add person</button></div>
        </div>
      </section>
      <main className="wrap split">
        <div className="work">
          {active.length > 0 && <input id="find" className="search" type="search" placeholder="Find a name or position" aria-label="Find a name or position" value={find} onChange={(e) => setFind(e.target.value)} />}
          {sample && <p className="note">These are made-up people. Tap one to put a real name and rate on it, or remove it.</p>}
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
                    <button onClick={() => edit(p)}>
                      <span className="avatar" aria-hidden="true">{p.name.slice(0, 1)}</span>
                      <span className="who"><b>{p.name}</b><small>{p.roles.map((r) => `${roleName(r.roleId)} $${rate(rateOf(r))}`).join(" · ")}</small></span>
                      <span className="week" role="img" aria-label={`Works ${p.availableDays.map((d) => DAY[d]).join(", ")}`}>{DAY.map((d, i) => <i key={d} className={p.availableDays.includes(i as Weekday) ? "on" : ""}>{d[0]}</i>)}</span>
                      <span className={`load ${m?.overtime ? "warn" : ""}`}><b>{hrs(m?.worked ?? 0)}</b> of {p.maxWeeklyHours} hours</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <aside className="side">
          {draft ? <PersonForm key={draft.id ?? "new"} draft={draft} setDraft={setDraft} staff={staff} save={save} house={view.ctx.location} writeUp={writeUp} /> : (
            <section className="thinking"><h2>How this is used</h2><p className="note">The schedule offers only people trained for the position. It ranks whoever is free with the fewest hours first and warns before anyone goes into overtime.</p></section>
          )}
        </aside>
      </main>
    </>
  );
}

export function PersonForm({ draft: d, setDraft, staff, save, house, writeUp }: { house: Location; writeUp?: (p: StaffMember) => void; draft: PersonDraft; setDraft: (d: PersonDraft | null) => void; staff: StaffMember[]; save: (p: StaffMember, isNew: boolean) => void }) {
  const [tried, setTried] = useState(false);
  const existing = staff.find((p) => p.id === d.id);
  const roleIds = Object.keys(d.roles);
  const max = Number(d.max);
  const floor = minimumWageFor(JURISDICTIONS[house.jurisdiction], house.minimumWageCents);
  const problems = [
    !d.name.trim() && "Add a name.",
    !roleIds.length && "Pick at least one position.",
    roleIds.some((r) => !(Number(d.roles[r]) > 0)) && "Every position needs an hourly rate.",
    !d.days.length && "Pick at least one day.",
    !(max > 0 && max <= 80) && "Hours a week should be between 1 and 80.",
  ].filter(Boolean);
  const low = roleIds.some((r) => Number(d.roles[r]) > 0 && Number(d.roles[r]) * 100 < floor);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (problems.length) return;
    save({
      ...existing,
      id: d.id ?? newId(), name: d.name.trim(), active: true, maxWeeklyHours: max,
      roles: ROLES.filter((r) => r.id in d.roles).map((r) => ({ roleId: r.id, rateCents: Math.round(Number(d.roles[r.id]) * 100) })),
      availableDays: [...d.days].sort(),
    }, !d.id);
    setDraft(null);
  };

  return (
    <Panel title={existing ? existing.name : "Add person"} onClose={() => setDraft(null)} foot={<>
      {existing && <button className="danger" onClick={() => { save({ ...existing, active: false }, false); setDraft(null); }}>Remove</button>}
      <button className="primary" form="person" type="submit">Save</button>
    </>}>
      <form id="person" onSubmit={submit} noValidate>
        <label className="field">Name<input id="p-name" value={d.name} autoComplete="off" onChange={(e) => setDraft({ ...d, name: e.target.value })} /></label>
        <fieldset><legend>Positions and hourly rate</legend>
          {ROLES.map((r) => {
            const on = r.id in d.roles;
            return (
              <div className="role" key={r.id}>
                <label><input type="checkbox" checked={on} onChange={() => { const { [r.id]: _off, ...others } = d.roles; setDraft({ ...d, roles: on ? others : { ...d.roles, [r.id]: rate(r.defaultRateCents) } }); }} />{r.name}</label>
                {on && <span className="money">$<input inputMode="decimal" aria-label={`${r.name} hourly rate`} value={d.roles[r.id]} onChange={(e) => setDraft({ ...d, roles: { ...d.roles, [r.id]: e.target.value } })} /></span>}
              </div>
            );
          })}
        </fieldset>
        <fieldset><legend>Days they can work</legend>
          <div className="daypick">{DAY.map((label, i) => {
            const day = i as Weekday;
            const on = d.days.includes(day);
            return <button type="button" key={label} aria-pressed={on} aria-label={label} onClick={() => setDraft({ ...d, days: on ? d.days.filter((x) => x !== day) : [...d.days, day] })}>{label[0]}</button>;
          })}</div>
        </fieldset>
        <label className="field">Most hours a week<input id="p-max" inputMode="numeric" value={d.max} onChange={(e) => setDraft({ ...d, max: e.target.value })} /></label>
        {existing && writeUp && <button type="button" className="secondary" onClick={() => writeUp(existing)}><Icon name="note" />Write up {existing.name}</button>}
        {low && <p className="note warn">Below the {formatCents(floor)} an hour minimum wage where this restaurant is.</p>}
        {tried && problems.length > 0 && <p className="note bad" role="alert">{problems.join(" ")}</p>}
      </form>
    </Panel>
  );
}
