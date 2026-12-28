import { isMadeUp } from "./madeup.js";
import { arrivals, timing } from "./timeliness.js";
import { levelsHere, levelName, levelOf, whoSetsPay, type Level } from "./access.js";
import { useAccess } from "./Access.js";
import { useState, type ReactNode } from "react";
import { LOCAL_MINIMUM_WAGES, addDays, dateOf, type LocalDate, type Location, type StaffMember } from "@rpm/core";
import { newId } from "./App.js";
import { DAY, PART_NAMES, dayDate, hrs, localToday, roleName, shortDate, span, usd, type WeekView } from "./model.js";
import { DAY_HOURS, asDays, banks, isManager } from "./leave.js";
import faces from "./faces.png";
import { facePosition } from "./faces.js";
import { othersPay, reliability, samplePay, sinceRaise } from "./history.js";
import { isPhoto, readPhoto } from "./photo.js";
import { Pay, money, rateOf, tippedAs } from "./Team.js";
import { Icon, Panel } from "./ui.js";
import { stateOf, waiting as unsigned, type Writeup } from "./Writeups.js";

export type RecordKind = "pay" | "attendance" | "document" | "certification" | "review" | "commendation" | "equipment" | "leave";
export interface FileRecord {
  id: string;
  kind: RecordKind;
  what: string;
  date: LocalDate;
  status?: string;
  /** Which part of a grouped section it belongs to, such as Uniform. */
  group?: string;
  expires?: LocalDate;
  /** Hours of time off. */
  hours?: number;
  /** A sit-down with a manager: who, what was said, and what to work on. */
  by?: string;
  said?: string;
  work?: string;
}
/** Everything the restaurant keeps about someone, beyond what the schedule needs. */
export interface PersonFile extends StaffMember {
  photo?: string;
  phone?: string;
  email?: string;
  started?: LocalDate | "";
  /** Their last day, saved when they're taken off the team. */
  left?: LocalDate;
  emergency?: string;
  notes?: string;
  /** Hours a week they asked for. The most they can be given is maxWeeklyHours. */
  wants?: number;
  records?: FileRecord[];
  /** Set by the owner. Read from their position until then. */
  level?: Level;
  /** Set when their position's name doesn't say whether they're a manager. */
  manager?: boolean;
  /** Days off a year. Typed for managers only, everyone else's come from the law. */
  daysGiven?: number;
}

const SECTIONS: { kind: RecordKind; title: string; add: string; what: string; ideas: readonly string[]; statuses?: readonly string[]; expires?: boolean; talk?: boolean; groups?: Readonly<Record<string, readonly string[]>> }[] = [
  { kind: "attendance", title: "Attendance", add: "Create action", what: "What happened", ideas: ["Late", "Called out, excused", "Called out, no excuse", "No-show"] },
  { kind: "document", title: "Documents", add: "Add a document", what: "Document", ideas: ["Offer letter", "I-9", "W-4", "Pay notice", "Tip-credit notice", "Handbook", "Direct deposit"], statuses: ["Complete", "Signed", "Missing"] },
  { kind: "certification", title: "Certifications", add: "Add a certification", what: "Certification", ideas: ["Food handler", "Alcohol service", "Food protection manager"], expires: true },
  { kind: "review", title: "Reviews", add: "Add a manager review", what: "Kind of review", ideas: ["Sit-down", "90-day review", "Annual review"], statuses: ["Not signed yet", "Signed"], talk: true },
  { kind: "commendation", title: "Commendations", add: "Add a commendation", what: "What for", ideas: ["Named by a guest", "Covered a shift", "Trained someone"] },
  { kind: "equipment", title: "Loaned company property", add: "Add an item", what: "Item", ideas: [], statuses: ["On loan", "Returned"], groups: { Computers: ["Laptop", "iPad", "Phone"], Uniform: ["Jacket", "Shirt", "Apron"], Keys: ["Door key", "Key card", "Office key"], Equipment: ["Wine key", "Radio", "Card reader"] } },
];

const long = (d: LocalDate) => `${shortDate(d)}, ${d.slice(0, 4)}`;
const months = (from: LocalDate, to: LocalDate) => (+to.slice(0, 4) - +from.slice(0, 4)) * 12 + +to.slice(5, 7) - +from.slice(5, 7) - (to.slice(8) < from.slice(8) ? 1 : 0);
export function since(from: LocalDate, to: LocalDate): string {
  const m = months(from, to);
  if (m < 0) return "Not started yet";
  if (m < 1) return "New this month";
  const [y, r] = [Math.floor(m / 12), m % 12];
  const n = (k: number, unit: string) => `${k} ${unit}${k === 1 ? "" : "s"}`;
  return [y && n(y, "year"), r && n(r, "month")].filter(Boolean).join(" ");
}
const recordsOf = (p: PersonFile, kind: RecordKind) => (p.records ?? []).filter((r) => r.kind === kind).sort((a, b) => b.date.localeCompare(a.date));

/** Adds a line to pay history whenever a rate or position changes. */
export function withPayHistory(before: PersonFile | undefined, after: PersonFile, today: LocalDate, id: () => string): PersonFile {
  if (!before) return after;
  const lines = after.roles.flatMap((r) => {
    const old = before.roles.find((x) => x.roleId === r.roleId);
    if (!old) return [`Added ${roleName(r.roleId)}, $${money(rateOf(r))}`];
    return rateOf(old) !== rateOf(r) ? [`${roleName(r.roleId)}, $${money(rateOf(old))} to $${money(rateOf(r))}`] : [];
  });
  return lines.length ? { ...after, records: [...(after.records ?? []), ...lines.map((what): FileRecord => ({ id: id(), kind: "pay", what, date: today }))] } : after;
}

/** What someone should act on, from what is actually on file. */
export function needs(p: PersonFile, scheduled: number, weekBuilt: boolean, writeups: readonly Writeup[], today: LocalDate, seePay = true): string[] {
  const out: string[] = [];
  for (const r of p.records ?? []) {
    if (r.expires && r.expires < today) out.push(`${r.what} expired ${long(r.expires)}.`);
    else if (r.expires && r.expires <= addDays(today, 60)) out.push(`${r.what} expires ${long(r.expires)}.`);
    if (r.kind === "document" && r.status === "Missing") out.push(`${r.what} is missing.`);
  }
  if (p.wants && weekBuilt && scheduled < p.wants * 60) out.push(`Asked for ${p.wants} hours and has ${hrs(scheduled)} this week.`);
  if (seePay && p.roles.some((r) => !rateOf(r))) out.push("Their pay isn't on file.");
  const wait = sinceRaise(p, today);
  if (seePay && p.active && wait !== null && wait >= 12) out.push(`Pay hasn't changed in ${wait} months. Time to look at a raise.`);
  const waiting = writeups.filter(unsigned).length;
  if (waiting) out.push(waiting === 1 ? "One write-up still needs a signature." : `${waiting} write-ups still need a signature.`);
  return out;
}

export function Avatar({ p, big = false }: { p: PersonFile; big?: boolean }) {
  const size = big ? "avatar big" : "avatar";
  if (isPhoto(p.photo)) return <img className={size} src={p.photo} alt="" />;
  const [x, y] = facePosition(p.id);
  return <span className={`${size} stand-in`} style={{ backgroundImage: `url(${faces})`, backgroundPosition: `${x}% ${y}%` }} aria-hidden="true" />;
}
export const DayStrip = ({ p }: { p: StaffMember }) => (
  <span className="week" role="img" aria-label={`Can work ${p.availableDays.map((d) => DAY[d]).join(", ")}`}>{DAY.map((d, i) => <i key={d} className={p.availableDays.some((x) => x === i) ? "on" : ""}>{d[0]}</i>)}</span>
);

/** The short version, for when you only need to see who someone is. One more click opens everything. */
export function PersonCard({ p, view, employees, onClose }: { p: PersonFile; view: WeekView; employees: number; onClose: () => void }) {
  const m = view.minutes.get(p.id);
  const access = useAccess();
  const today = localToday();
  const on = timing(arrivals(p, today), today);
  const left = banksOf(p, view.ctx.location, employees, today).filter((b) => b.id !== "unpaid");
  const docs = recordsOf(p, "document");
  const missing = docs.filter((r) => r.status === "Missing" || (r.expires && r.expires < today)).length;
  return (
    <div className="over">
      <Panel title={p.name} sub={p.roles.map((r) => roleName(r.roleId)).join(", ")} onClose={onClose} foot={<a className="primary" href={`#team/${p.id}`} onClick={onClose}>See more</a>}>
        <Avatar p={p} big />
        <dl className="facts">
          <div><dt>Available</dt><dd><DayStrip p={p} /></dd></div>
          <div><dt>Week of {shortDate(view.ctx.weekStart)}</dt><dd className={m?.overtime ? "warn" : ""}>{hrs(m?.worked ?? 0)} hours</dd></div>
          {on && <div><dt>On time</dt><dd className={on.standing === "mostly" ? "warn" : ""}>{on.shifts - on.late} of {on.shifts}<small>Last 30 days{isMadeUp(p) && ", sample"}</small></dd></div>}
          {left.map((b) => <div key={b.id}><dt>{b.name}</dt><dd>{asDays(b.hours - b.used)} left</dd></div>)}
          <div><dt>Documents</dt><dd className={missing ? "warn" : ""}>{missing ? `${missing} missing` : docs.length ? `${docs.length} on file` : "None yet"}</dd></div>
          {access.can("seePay") && <div><dt>Pay</dt><dd><Pay p={p} /></dd></div>}
          {p.phone && <div><dt>Phone</dt><dd><a href={`tel:${p.phone.replace(/[^+\d]/g, "")}`}>{p.phone}</a></dd></div>}
        </dl>
      </Panel>
    </div>
  );
}

/** Guests rate the people who look after a table. */
const SERVES = /\b(captain|server|waiter|waitress|bartender|sommelier)\b/i;
/** From guest surveys. Only the made-up team gets a made-up rating. A real person never does. */
function GuestRating({ p }: { p: PersonFile }) {
  const sample = isMadeUp(p);
  const n = [...p.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return (
    <>
      <h3>From guests</h3>
      {sample ? <><div className="rating"><b>{(4.3 + (n % 7) / 10).toFixed(1)}</b><span>out of 5<small>{18 + (n % 40)} surveys, last 90 days</small></span></div><span className="badge">Sample until Resy and Bilt are connected</span></>
        : <p className="note">Their rating from guest surveys fills in by itself once Resy and Bilt are connected.</p>}
      <h3>From managers</h3>
    </>
  );
}

export function Person({ p, view, writeups, house, employees, team, edit, save, writeUp, openWriteup }: {
  p: PersonFile; view: WeekView; writeups: Writeup[]; house: Location; employees: number; team: readonly PersonFile[]; edit: () => void; save: (p: PersonFile, label: string) => void; writeUp: () => void; openWriteup: (w: Writeup) => void;
}) {
  const [photoNote, setPhotoNote] = useState("");
  const access = useAccess();
  const seePay = access.can("seePay");
  const mayEdit = access.can("people");
  const level = levelOf(access.rules, p);
  const today = localToday();
  const m = view.minutes.get(p.id);
  const shifts = view.week.shifts.filter((s) => s.employeeId === p.id).sort((a, b) => a.start.localeCompare(b.start));
  const pay = recordsOf(p, "pay");
  const year = recordsOf(p, "attendance").filter((r) => r.date > addDays(today, -365));
  const others = othersPay(p, team);
  const paid = samplePay(p);
  const steady = reliability(p, team, today);
  const on = timing(arrivals(p, today), today);
  const add = (what: string) => !mayEdit ? <>Not added</> : <button className="link" onClick={edit}>Add {what}</button>;
  const todo = needs(p, m?.worked ?? 0, view.week.shifts.length > 0, writeups, today, seePay);
  const records = (next: FileRecord[], label: string) => save({ ...p, records: next }, label);
  const pickPhoto = (f: File | undefined) => {
    if (!f) return;
    setPhotoNote("");
    readPhoto(f).then((photo) => save({ ...p, photo }, "Photo added"), () => setPhotoNote("That picture couldn't be opened. Use a JPG or PNG."));
  };
  const facts: [string, ReactNode][] = [
    ["Phone", p.phone ? <a href={`tel:${p.phone.replace(/[^+\d]/g, "")}`}>{p.phone}</a> : add("phone")],
    ["Email", p.email ? <a href={`mailto:${encodeURIComponent(p.email).replace("%40", "@")}`}>{p.email}</a> : add("email")],
    ["Emergency contact", p.emergency || add("contact")],
  ];

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <a className="link back" href="#team"><Icon name="left" />Team</a>
          <div className="hero-row">
            <div className="person-top">
              <label className="photo" title={p.photo ? "Change photo" : "Add photo"}>
                <Avatar p={p} big />
                <input type="file" accept="image/*" aria-label={p.photo ? "Change photo" : "Add photo"} onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
                <small>{p.photo ? "Change" : "Add photo"}</small>
              </label>
              <div><h1>{p.name}</h1><p>{p.roles.map((r) => roleName(r.roleId)).join(", ")}{!p.active && " · Left the team"}</p>{photoNote && <p className="note bad" role="alert">{photoNote}</p>}</div>
            </div>
            <div className="hero-actions">{access.can("writeups") && <button className="ghost" onClick={writeUp}><Icon name="note" />Write up</button>}{mayEdit && <button className="primary" onClick={edit}>Edit</button>}</div>
          </div>
          <div className={`figures ${seePay ? "four" : ""}`}>
            <div><span>Started</span><b>{p.started ? long(p.started) : "–"}</b><small>{p.started ? since(p.started, today) : add("start date")}</small></div>
            {seePay && <><div><span>Pay</span><b>{rateOf(p.roles[0]!) ? <>${money(rateOf(p.roles[0]!))}<i> an hour</i></> : add("pay")}</b><small>{tippedAs(p.roles[0]!) ? "Plus tips" : "Not tipped"}</small></div>
            <div><span>Last pay change</span><b>{pay[0] ? long(pay[0].date) : "–"}</b><small>{pay[0]?.what ?? "None recorded"}</small></div></>}
            <div className={m?.overtime ? "bad" : ""}><span>Week of {shortDate(view.ctx.weekStart)}</span><b>{hrs(m?.worked ?? 0)}<i> hours</i></b><small>{p.wants ? `Wants ${p.wants}` : add("hours wanted")}</small></div>
          </div>
        </div>
      </section>
      <main className="wrap">
        {todo.length > 0 && <section className="todo"><h2>Needs attention</h2><ul>{todo.map((t) => <li key={t}>{t}</li>)}</ul></section>}
        <div className="file">
          <section>
            <h2>Week of {shortDate(view.ctx.weekStart)}</h2>
            {shifts.length ? <dl className="facts">{shifts.map((s) => <div key={s.id}><dt>{dayDate(dateOf(s.start))}</dt><dd>{span(s)}<small>{s.part && `${PART_NAMES[s.part]}, `}{roleName(s.roleId)}</small></dd></div>)}{seePay && <div><dt>Wages before tips</dt><dd>{usd(m?.cents ?? 0)}</dd></div>}</dl> : <p className="note">No shifts yet.</p>}
            {access.can("schedule") && <a className="link" href="#schedule">Open the schedule</a>}
          </section>
          <section>
            <h2>Contact</h2>
            <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </section>
          {seePay && <><section>
            <h2>Positions and pay</h2>
            <dl className="facts">
              {p.roles.map((r) => <div key={r.roleId}><dt>{roleName(r.roleId)}</dt><dd>{rateOf(r) ? `$${money(rateOf(r))} an hour` : add("pay")}<small>{tippedAs(r) ? "Tipped" : "Not tipped"}</small></dd></div>)}
              {pay.map((r) => <div key={r.id}><dt>{long(r.date)}</dt><dd>{r.what}</dd></div>)}
              {others && <div><dt>Others in this position</dt><dd>${money(others.cents)} an hour<small>Average of {others.count}</small></dd></div>}
            </dl>
            {mayEdit && access.canSetPay(level) ? <button className="link" onClick={edit}>Change pay</button> : <p className="note">Only {whoSetsPay(access.rules, level)} can change this.</p>}
          </section>
          <section>
            <h2>What they've made</h2>
            {paid ? <><table className="sheet"><thead><tr><th scope="col" /><th scope="col" className="num">Hours</th><th scope="col" className="num">Wages</th><th scope="col" className="num">Tips</th><th scope="col" className="num">An hour</th></tr></thead><tbody>{paid.map((x) => <tr key={x.label}><th scope="row">{x.label}</th><td className="num">{x.hours.toLocaleString("en-US")}</td><td className="num">{usd(x.wages)}</td><td className="num">{x.tips ? usd(x.tips) : "–"}</td><td className="num"><b>${money(Math.round((x.wages + x.tips) / x.hours))}</b></td></tr>)}</tbody></table><span className="badge">Sample until RPM's time clock and payroll are running</span></>
              : <p className="note">Hours, wages and tips fill in here once RPM's time clock and payroll are running.</p>}
          </section></>}
          <section>
            <h2>Availability</h2>
            <dl className="facts"><div><dt>Can work</dt><dd><DayStrip p={p} /></dd></div><div><dt>Hours wanted</dt><dd>{p.wants ?? add("hours wanted")}</dd></div><div><dt>Most hours a week</dt><dd>{p.maxWeeklyHours}</dd></div></dl>
          </section>
          <section>
            <h2>Timeliness</h2>
            {on ? <><dl className="facts"><div><dt>On time, last 30 days</dt><dd className={on.standing === "mostly" ? "warn" : ""}>{on.shifts - on.late} of {on.shifts}</dd></div><div><dt>In a row</dt><dd>{on.streak}</dd></div></dl>{isMadeUp(p) && <span className="badge">Sample until the time clock is running</span>}</> : <p className="note">Fills in once the time clock is running.</p>}
          </section>
          <TimeOff p={p} house={house} employees={employees} save={save} />
          {access.can("writeups") && <section>
            <h2>Write-ups</h2>
            {writeups.length ? <ul className="lines">{writeups.map((w) => <li key={w.id}><button onClick={() => openWriteup(w)}><b>{w.reason || "Write-up"}</b><small className={unsigned(w) ? "warn" : ""}>{long(w.date)}, {stateOf(w).toLowerCase()}</small></button></li>)}</ul> : <p className="note">None on record.</p>}
            <button className="link" onClick={writeUp}>Write up</button>
          </section>}
          {access.level === "owner" && <section>
            <h2>Access</h2>
            <label className="field">What they can see in the app<select value={level} onChange={(e) => save({ ...p, level: e.target.value as Level }, `${p.name}: ${levelName(access.rules, e.target.value as Level)}`)}>{levelsHere(access.rules).map((l) => <option key={l} value={l}>{levelName(access.rules, l)}</option>)}</select></label>
            <a className="link" href="#access">See what each level can do</a>
          </section>}
          {SECTIONS.map((s) => (
            <Records key={s.kind} s={s} intro={s.kind === "review" && p.roles.some((r) => SERVES.test(roleName(r.roleId))) ? <GuestRating p={p} /> : undefined} list={recordsOf(p, s.kind)} today={today}
              summary={s.kind === "attendance" && year.length ? `Last 12 months: ${year.filter((r) => /^late/i.test(r.what)).length} late, ${year.filter((r) => /call/i.test(r.what)).length} call-outs, ${year.filter((r) => /no.?show/i.test(r.what)).length} no-shows.${steady.others === null ? "" : ` Late or missed without an excuse: ${steady.own}. Others in this position average ${steady.others.toFixed(1)}.`} Excused days never count.` : ""}
              add={(r) => records([...(p.records ?? []), r], `${r.what} added`)} remove={(r) => records((p.records ?? []).filter((x) => x.id !== r.id), `${r.what} removed`)} />
          ))}
          <section>
            <h2>Notes</h2>
            {p.notes ? <p className="prose">{p.notes}</p> : add("a note")}
          </section>
        </div>
      </main>
    </>
  );
}

function Records({ s, intro, list, summary, today, add, remove }: { s: (typeof SECTIONS)[number]; intro?: ReactNode; list: FileRecord[]; summary: string; today: LocalDate; add: (r: FileRecord) => void; remove: (r: FileRecord) => void }) {
  const [open, setOpen] = useState(false);
  const [what, setWhat] = useState("");
  const [date, setDate] = useState(today);
  const [group, setGroup] = useState(Object.keys(s.groups ?? {})[0] ?? "");
  const ideas = s.groups?.[group] ?? s.ideas;
  const [status, setStatus] = useState(s.statuses?.[0] ?? "");
  const [expires, setExpires] = useState("");
  const [talk, setTalk] = useState({ by: "", said: "", work: "" });
  return (
    <section>
      <h2>{s.title}</h2>
      {intro}
      {summary && <p className="note">{summary}</p>}
      {list.length > 0 && <ul className="lines">{list.map((r) => {
        const soon = r.expires && r.expires <= addDays(today, 60);
        return <li key={r.id}><span><b>{r.what}</b><small className={soon || r.status === "Missing" ? "warn" : ""}>{[r.group, r.status, long(r.date), r.by && `with ${r.by}`, r.expires && `${r.expires < today ? "expired" : "expires"} ${long(r.expires)}`].filter(Boolean).join(", ")}</small>{r.said && <span className="talked"><i>Talked about</i>{r.said}</span>}{r.work && <span className="talked"><i>Needs to work on</i>{r.work}</span>}</span>
          <button className="remove" aria-label={`Remove ${r.what}`} onClick={() => remove(r)}><Icon name="close" /></button></li>;
      })}</ul>}
      {!list.length && !open && <p className="note">Nothing yet.</p>}
      {open ? (
        <form className="mini" onSubmit={(e) => {
          e.preventDefault();
          if (!what.trim() || !date) return;
          add({ id: newId(), kind: s.kind, what: what.trim(), date, ...(group ? { group } : {}), ...(status ? { status } : {}), ...(expires ? { expires } : {}), ...(s.talk ? Object.fromEntries(Object.entries(talk).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)) : {}) });
          setTalk({ by: "", said: "", work: "" });
          setWhat("");
          setExpires("");
          setOpen(false);
        }}>
          {s.groups && <div className="seg" role="group" aria-label="Kind">{Object.keys(s.groups).map((g) => <button type="button" key={g} aria-pressed={group === g} onClick={() => { setGroup(g); setWhat(""); }}>{g}</button>)}</div>}
          <div className="reasons">{ideas.map((i) => <button type="button" key={i} aria-pressed={what === i} onClick={() => setWhat(i)}>{i}</button>)}</div>
          <label className="field">{s.what}<input autoComplete="off" value={what} onChange={(e) => setWhat(e.target.value)} /></label>
          <div className="pair">
            <label className="field">Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
            {s.expires && <label className="field">Expires<input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} /></label>}
            {s.statuses && <label className="field">Status<select value={status} onChange={(e) => setStatus(e.target.value)}>{s.statuses.map((x) => <option key={x}>{x}</option>)}</select></label>}
          </div>
          {s.talk && <>
            <label className="field">Sat down with<input autoComplete="off" placeholder="Manager's name" value={talk.by} onChange={(e) => setTalk({ ...talk, by: e.target.value })} /></label>
            <label className="field">What they were told<textarea rows={3} value={talk.said} onChange={(e) => setTalk({ ...talk, said: e.target.value })} /></label>
            <label className="field">What to work on<textarea rows={3} value={talk.work} onChange={(e) => setTalk({ ...talk, work: e.target.value })} /></label>
          </>}
          <div className="row"><button type="button" className="secondary" onClick={() => setOpen(false)}>Cancel</button><button className="primary" disabled={!what.trim()}>Add</button></div>
        </form>
      ) : <button className="link" onClick={() => setOpen(true)}>{s.add}</button>}
    </section>
  );
}

export const banksOf = (p: PersonFile, house: Location, employees: number, today: LocalDate) =>
  banks(p, isManager(p, p.roles.map((r) => roleName(r.roleId))), house.jurisdiction, house.minimumWageCents === LOCAL_MINIMUM_WAGES.CITY_OF_LOS_ANGELES, employees, today);
/** Counts down from what they were given the day they started. */
export function TimeOff({ p, house, employees, save }: { p: PersonFile; house: Location; employees: number; save: (p: PersonFile, label: string) => void }) {
  const today = localToday();
  const manager = isManager(p, p.roles.map((r) => roleName(r.roleId)));
  const list = banksOf(p, house, employees, today);
  const [open, setOpen] = useState<"use" | "days" | null>(null);
  const [days, setDays] = useState("");
  const [use, setUse] = useState<{ bank: string; date: string; hours: string }>({ bank: "", date: today, hours: String(DAY_HOURS) });
  const bank = list.find((b) => b.id === use.bank) ?? list[0];
  const hours = Number(use.hours);
  const tooMany = !!bank && hours > bank.hours - bank.used;
  const taken = recordsOf(p, "leave");
  const given = Number(days);
  const goodDays = days.trim() !== "" && given >= 0 && given <= 365;
  const askDays = manager && (p.daysGiven === undefined || open === "days");
  return (
    <section>
      <h2>Time off</h2>
      {list.map((b) => {
        const left = b.hours - b.used;
        return (
          <div className="bank" key={b.id}>
            <div><b>{asDays(left)} left</b><span>{b.name}</span></div>
            <span className="bank-bar" aria-hidden="true"><i style={{ width: `${b.hours ? Math.max(0, (left / b.hours) * 100) : 0}%` }} /></span>
            <small>{b.used ? `${asDays(b.used)} used of ${asDays(b.hours)}` : `None used of ${asDays(b.hours)}`}{b.from && `. Can be used from ${long(b.from)}`}</small>
          </div>
        );
      })}
      {!list.length && !manager && <p className="note">Your state sets no days off, so none are given by themselves.</p>}
      {askDays && (
        <form className="mini" onSubmit={(e) => {
          e.preventDefault();
          if (!goodDays) return;
          save({ ...p, manager: true, daysGiven: given }, `${given} days off a year`);
          setOpen(null);
        }}>
          <label className="field">Days off a year for this manager<input inputMode="decimal" autoComplete="off" value={days} onChange={(e) => setDays(e.target.value)} /></label>
          <div className="row">{open === "days" && <button type="button" className="secondary" onClick={() => setOpen(null)}>Cancel</button>}<button className="primary" disabled={!goodDays}>Save</button></div>
        </form>
      )}
      {taken.length > 0 && <ul className="lines">{taken.map((r) => <li key={r.id}><span><b>{long(r.date)}</b><small>{r.what}, {asDays(r.hours ?? 0)}</small></span><button className="remove" aria-label={`Remove time off on ${long(r.date)}`} onClick={() => save({ ...p, records: (p.records ?? []).filter((x) => x.id !== r.id) }, "Time off removed")}><Icon name="close" /></button></li>)}</ul>}
      {open === "use" && bank ? (
        <form className="mini" onSubmit={(e) => {
          e.preventDefault();
          if (!use.date || !(hours > 0) || tooMany) return;
          save({ ...p, records: [...(p.records ?? []), { id: newId(), kind: "leave", what: bank.name, group: bank.id, date: use.date, hours }] }, `${asDays(hours)} off taken`);
          setOpen(null);
        }}>
          <div className="pair">
            <label className="field">Which days<select value={bank.id} onChange={(e) => setUse({ ...use, bank: e.target.value })}>{list.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
            <label className="field">Date<input type="date" value={use.date} onChange={(e) => setUse({ ...use, date: e.target.value })} /></label>
            <label className="field">Hours<input inputMode="decimal" value={use.hours} onChange={(e) => setUse({ ...use, hours: e.target.value })} /></label>
          </div>
          {tooMany && <p className="bad">Only {asDays(bank.hours - bank.used)} left.</p>}
          <div className="row"><button type="button" className="secondary" onClick={() => setOpen(null)}>Cancel</button><button className="primary" disabled={!use.date || !(hours > 0) || tooMany}>Take it</button></div>
        </form>
      ) : (
        <div className="row start">
          {list.length > 0 && <button className="link" onClick={() => setOpen("use")}>Take time off</button>}
          {manager ? p.daysGiven !== undefined && open !== "days" && <button className="link" onClick={() => { setDays(String(p.daysGiven)); setOpen("days"); }}>Change days given</button> : <button className="link" onClick={() => save({ ...p, manager: true }, `${p.name} is a manager`)}>They're a manager</button>}
        </div>
      )}
    </section>
  );
}
