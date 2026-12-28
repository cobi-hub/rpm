import { useState, type ReactNode } from "react";
import { addDays, dateOf, type LocalDate, type StaffMember } from "@rpm/core";
import { newId } from "./App.js";
import { DAY, PART_NAMES, dayDate, hrs, localToday, roleName, shortDate, span, usd, type WeekView } from "./model.js";
import faces from "./faces.png";
import { facePosition } from "./faces.js";
import { isPhoto, readPhoto } from "./photo.js";
import { Pay, money, rateOf, tippedAs } from "./Team.js";
import { Icon, Panel } from "./ui.js";
import { stateOf, waiting as unsigned, type Writeup } from "./Writeups.js";

export type RecordKind = "pay" | "attendance" | "document" | "certification" | "review" | "commendation" | "equipment";
export interface FileRecord {
  id: string;
  kind: RecordKind;
  what: string;
  date: LocalDate;
  status?: string;
  /** Which part of a grouped section it belongs to, such as Uniform. */
  group?: string;
  expires?: LocalDate;
}
export interface Leave {
  earned: number;
  used: number;
}
/** Everything the restaurant keeps about someone, beyond what the schedule needs. */
export interface PersonFile extends StaffMember {
  photo?: string;
  phone?: string;
  email?: string;
  started?: LocalDate | "";
  emergency?: string;
  notes?: string;
  /** Hours a week they asked for. The most they can be given is maxWeeklyHours. */
  wants?: number;
  records?: FileRecord[];
  leave?: { vacation: Leave; sick: Leave };
}

const SECTIONS: { kind: RecordKind; title: string; add: string; what: string; ideas: readonly string[]; statuses?: readonly string[]; expires?: boolean; groups?: Readonly<Record<string, readonly string[]>> }[] = [
  { kind: "attendance", title: "Attendance", add: "Create action", what: "What happened", ideas: ["Late", "Called out, excused", "Called out, no excuse", "No-show"] },
  { kind: "document", title: "Documents", add: "Add a document", what: "Document", ideas: ["Offer letter", "I-9", "W-4", "Pay notice", "Tip-credit notice", "Handbook", "Direct deposit"], statuses: ["Complete", "Signed", "Missing"] },
  { kind: "certification", title: "Certifications", add: "Add a certification", what: "Certification", ideas: ["Food handler", "Alcohol service", "Food protection manager"], expires: true },
  { kind: "review", title: "Reviews", add: "Add a review", what: "Review", ideas: ["Annual review", "90-day review"], statuses: ["Signed", "Not signed yet"] },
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
export function needs(p: PersonFile, scheduled: number, weekBuilt: boolean, writeups: readonly Writeup[], today: LocalDate): string[] {
  const out: string[] = [];
  for (const r of p.records ?? []) {
    if (r.expires && r.expires < today) out.push(`${r.what} expired ${long(r.expires)}.`);
    else if (r.expires && r.expires <= addDays(today, 60)) out.push(`${r.what} expires ${long(r.expires)}.`);
    if (r.kind === "document" && r.status === "Missing") out.push(`${r.what} is missing.`);
  }
  if (p.wants && weekBuilt && scheduled < p.wants * 60) out.push(`Asked for ${p.wants} hours and has ${hrs(scheduled)} this week.`);
  if (p.roles.some((r) => !rateOf(r))) out.push("Their pay isn't on file.");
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
export function PersonCard({ p, view, onClose }: { p: PersonFile; view: WeekView; onClose: () => void }) {
  const m = view.minutes.get(p.id);
  return (
    <div className="over">
      <Panel title={p.name} sub={p.roles.map((r) => roleName(r.roleId)).join(", ")} onClose={onClose} foot={<a className="primary" href={`#team/${p.id}`} onClick={onClose}>See everything</a>}>
        <Avatar p={p} big />
        <dl className="facts">
          <div><dt>Can work</dt><dd><DayStrip p={p} /></dd></div>
          <div><dt>Hours wanted</dt><dd>{p.wants ?? "Not added"}</dd></div>
          <div><dt>Week of {shortDate(view.ctx.weekStart)}</dt><dd className={m?.overtime ? "warn" : ""}>{hrs(m?.worked ?? 0)} hours</dd></div>
          <div><dt>Pay</dt><dd><Pay p={p} /></dd></div>
          {p.phone && <div><dt>Phone</dt><dd><a href={`tel:${p.phone.replace(/[^+\d]/g, "")}`}>{p.phone}</a></dd></div>}
        </dl>
      </Panel>
    </div>
  );
}

export function Person({ p, view, writeups, edit, save, writeUp, openWriteup }: {
  p: PersonFile; view: WeekView; writeups: Writeup[]; edit: () => void; save: (p: PersonFile, label: string) => void; writeUp: () => void; openWriteup: (w: Writeup) => void;
}) {
  const [photoNote, setPhotoNote] = useState("");
  const today = localToday();
  const m = view.minutes.get(p.id);
  const shifts = view.week.shifts.filter((s) => s.employeeId === p.id).sort((a, b) => a.start.localeCompare(b.start));
  const pay = recordsOf(p, "pay");
  const year = recordsOf(p, "attendance").filter((r) => r.date > addDays(today, -365));
  const add = (what: string) => <button className="link" onClick={edit}>Add {what}</button>;
  const todo = needs(p, m?.worked ?? 0, view.week.shifts.length > 0, writeups, today);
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
            <div className="hero-actions"><button className="ghost" onClick={writeUp}><Icon name="note" />Write up</button><button className="primary" onClick={edit}>Edit</button></div>
          </div>
          <div className="figures four">
            <div><span>Started</span><b>{p.started ? long(p.started) : "–"}</b><small>{p.started ? since(p.started, today) : add("start date")}</small></div>
            <div><span>Pay</span><b>{rateOf(p.roles[0]!) ? <>${money(rateOf(p.roles[0]!))}<i> an hour</i></> : add("pay")}</b><small>{tippedAs(p.roles[0]!) ? "Plus tips" : "Not tipped"}</small></div>
            <div><span>Last pay change</span><b>{pay[0] ? long(pay[0].date) : "–"}</b><small>{pay[0]?.what ?? "None recorded"}</small></div>
            <div className={m?.overtime ? "bad" : ""}><span>Week of {shortDate(view.ctx.weekStart)}</span><b>{hrs(m?.worked ?? 0)}<i> hours</i></b><small>{p.wants ? `Wants ${p.wants}` : add("hours wanted")}</small></div>
          </div>
        </div>
      </section>
      <main className="wrap">
        {todo.length > 0 && <section className="todo"><h2>Needs attention</h2><ul>{todo.map((t) => <li key={t}>{t}</li>)}</ul></section>}
        <div className="file">
          <section>
            <h2>Week of {shortDate(view.ctx.weekStart)}</h2>
            {shifts.length ? <dl className="facts">{shifts.map((s) => <div key={s.id}><dt>{dayDate(dateOf(s.start))}</dt><dd>{span(s)}<small>{s.part && `${PART_NAMES[s.part]}, `}{roleName(s.roleId)}</small></dd></div>)}<div><dt>Wages before tips</dt><dd>{usd(m?.cents ?? 0)}</dd></div></dl> : <p className="note">No shifts yet.</p>}
            <a className="link" href="#schedule">Open the schedule</a>
          </section>
          <section>
            <h2>Contact</h2>
            <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </section>
          <section>
            <h2>Positions and pay</h2>
            <dl className="facts">
              {p.roles.map((r) => <div key={r.roleId}><dt>{roleName(r.roleId)}</dt><dd>{rateOf(r) ? `$${money(rateOf(r))} an hour` : add("pay")}<small>{tippedAs(r) ? "Tipped" : "Not tipped"}</small></dd></div>)}
              {pay.map((r) => <div key={r.id}><dt>{long(r.date)}</dt><dd>{r.what}</dd></div>)}
            </dl>
          </section>
          <TimeOff p={p} save={save} />
          <section>
            <h2>Write-ups</h2>
            {writeups.length ? <ul className="lines">{writeups.map((w) => <li key={w.id}><button onClick={() => openWriteup(w)}><b>{w.reason || "Write-up"}</b><small className={unsigned(w) ? "warn" : ""}>{long(w.date)}, {stateOf(w).toLowerCase()}</small></button></li>)}</ul> : <p className="note">None on record.</p>}
            <button className="link" onClick={writeUp}>Write up</button>
          </section>
          {SECTIONS.map((s) => (
            <Records key={s.kind} s={s} list={recordsOf(p, s.kind)} today={today}
              summary={s.kind === "attendance" && year.length ? `Last 12 months: ${year.filter((r) => /^late/i.test(r.what)).length} late, ${year.filter((r) => /call/i.test(r.what)).length} call-outs, ${year.filter((r) => /no.?show/i.test(r.what)).length} no-shows.` : ""}
              add={(r) => records([...(p.records ?? []), r], `${r.what} added`)} remove={(r) => records((p.records ?? []).filter((x) => x.id !== r.id), `${r.what} removed`)} />
          ))}
          <section>
            <h2>Notes</h2>
            {p.notes ? <p className="prose">{p.notes}</p> : add("a note")}
          </section>
        </div>
        <p className="note">Hours worked, tips, pay statements and on-time rate will fill in here once a time clock and payroll are connected.</p>
      </main>
    </>
  );
}

function Records({ s, list, summary, today, add, remove }: { s: (typeof SECTIONS)[number]; list: FileRecord[]; summary: string; today: LocalDate; add: (r: FileRecord) => void; remove: (r: FileRecord) => void }) {
  const [open, setOpen] = useState(false);
  const [what, setWhat] = useState("");
  const [date, setDate] = useState(today);
  const [group, setGroup] = useState(Object.keys(s.groups ?? {})[0] ?? "");
  const ideas = s.groups?.[group] ?? s.ideas;
  const [status, setStatus] = useState(s.statuses?.[0] ?? "");
  const [expires, setExpires] = useState("");
  return (
    <section>
      <h2>{s.title}</h2>
      {summary && <p className="note">{summary}</p>}
      {list.length > 0 && <ul className="lines">{list.map((r) => {
        const soon = r.expires && r.expires <= addDays(today, 60);
        return <li key={r.id}><span><b>{r.what}</b><small className={soon || r.status === "Missing" ? "warn" : ""}>{[r.group, r.status, long(r.date), r.expires && `${r.expires < today ? "expired" : "expires"} ${long(r.expires)}`].filter(Boolean).join(", ")}</small></span>
          <button className="remove" aria-label={`Remove ${r.what}`} onClick={() => remove(r)}><Icon name="close" /></button></li>;
      })}</ul>}
      {!list.length && !open && <p className="note">Nothing yet.</p>}
      {open ? (
        <form className="mini" onSubmit={(e) => {
          e.preventDefault();
          if (!what.trim() || !date) return;
          add({ id: newId(), kind: s.kind, what: what.trim(), date, ...(group ? { group } : {}), ...(status ? { status } : {}), ...(expires ? { expires } : {}) });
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
          <div className="row"><button type="button" className="secondary" onClick={() => setOpen(false)}>Cancel</button><button className="primary" disabled={!what.trim()}>Add</button></div>
        </form>
      ) : <button className="link" onClick={() => setOpen(true)}>{s.add}</button>}
    </section>
  );
}

function TimeOff({ p, save }: { p: PersonFile; save: (p: PersonFile, label: string) => void }) {
  const blank = { vacation: { earned: 0, used: 0 }, sick: { earned: 0, used: 0 } };
  const [draft, setDraft] = useState<Record<"vacation" | "sick", { earned: string; used: string }> | null>(null);
  const rows = [["vacation", "Vacation"], ["sick", "Sick and safe leave"]] as const;
  const now = p.leave ?? blank;
  const good = (s: string) => s.trim() !== "" && Number(s) >= 0 && Number(s) <= 1000;
  return (
    <section>
      <h2>Time off</h2>
      {draft ? (
        <form className="mini" onSubmit={(e) => {
          e.preventDefault();
          if (!rows.every(([k]) => good(draft[k].earned) && good(draft[k].used))) return;
          const read = (k: "vacation" | "sick") => ({ earned: Number(draft[k].earned), used: Number(draft[k].used) });
          save({ ...p, leave: { vacation: read("vacation"), sick: read("sick") } }, "Time off updated");
          setDraft(null);
        }}>
          {rows.map(([k, label]) => (
            <div className="pair" key={k}>{(["earned", "used"] as const).map((f) => (
              <label className="field" key={f}>{label}, hours {f}<input inputMode="decimal" aria-invalid={!good(draft[k][f])} value={draft[k][f]} onChange={(e) => setDraft({ ...draft, [k]: { ...draft[k], [f]: e.target.value } })} /></label>
            ))}</div>
          ))}
          <div className="row"><button type="button" className="secondary" onClick={() => setDraft(null)}>Cancel</button><button className="primary">Save</button></div>
        </form>
      ) : (
        <>
          {p.leave ? <dl className="facts">{rows.map(([k, label]) => <div key={k}><dt>{label}</dt><dd>{now[k].earned - now[k].used} hours left<small>{now[k].earned} earned, {now[k].used} used</small></dd></div>)}</dl> : <p className="note">No balances yet.</p>}
          <button className="link" onClick={() => setDraft({ vacation: { earned: String(now.vacation.earned), used: String(now.vacation.used) }, sick: { earned: String(now.sick.earned), used: String(now.sick.used) } })}>{p.leave ? "Update balances" : "Add balances"}</button>
        </>
      )}
    </section>
  );
}
