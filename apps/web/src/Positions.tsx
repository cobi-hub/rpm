import { useRef, useState } from "react";
import { newId } from "./App.js";
import { SUGGESTIONS, samePosition, type Position, type Suggestion } from "./positions.js";
import { Icon } from "./ui.js";

export interface PositionRow {
  id: string;
  name: string;
  rate: string;
  tipped: boolean | null;
  kitchen: boolean;
}
export const toRows = (list: readonly Position[]): PositionRow[] =>
  list.filter((p) => !p.removed).map((p) => ({ id: p.id, name: p.name, rate: p.rateCents % 100 ? (p.rateCents / 100).toFixed(2) : String(p.rateCents / 100), tipped: p.tipped, kitchen: !!p.kitchen }));

const goodRate = (s: string) => Number(s) > 0 && Number(s) < 200;

/** What this restaurant calls each job, what it pays, and whether it's tipped. */
export function PositionsForm({ rows, setRows, before, inUse, submitLabel, onSubmit, onBack, onSkip }: {
  rows: PositionRow[]; setRows: (r: PositionRow[]) => void; before: readonly Position[]; inUse: (id: string) => number;
  submitLabel: string; onSubmit: (list: Position[]) => void; onBack?: () => void; onSkip?: () => void;
}) {
  const [tried, setTried] = useState(false);
  const [typed, setTyped] = useState("");
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const add = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const has = (name: string) => rows.some((r) => samePosition(r.name, name));
  const text = typed.trim();
  const offered = SUGGESTIONS.filter((s) => !rows.some((r) => r.id === s.id) && !has(s.name) && s.name.toLowerCase().includes(text.toLowerCase()));
  const exact = SUGGESTIONS.find((s) => samePosition(s.name, text));
  const edit = (id: string, p: Partial<PositionRow>) => setRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r)));

  const take = (s: Suggestion | null) => {
    if (!s && (!text || has(text))) {
      setNote(text ? `${text} is already on your list.` : "");
      return;
    }
    // A position that was removed earlier comes back as itself, so its history lines up.
    const old = before.find((b) => b.removed && (s ? b.id === s.id : samePosition(b.name, text)));
    const id = old?.id ?? s?.id ?? newId();
    setRows([...rows, { id, name: s?.name ?? text, rate: "", tipped: s?.tipped ?? null, kitchen: s?.kitchen ?? false }]);
    setTyped("");
    setNote("");
    setOpen(false);
    requestAnimationFrame(() => list.current?.querySelector<HTMLInputElement>(`[data-rate="${id}"]`)?.focus());
  };
  const remove = (r: PositionRow) => {
    const n = inUse(r.id);
    if (n) setNote(`${n} ${n === 1 ? "person has" : "people have"} the ${r.name} position. Change it on their file first.`);
    else setRows(rows.filter((x) => x.id !== r.id));
  };
  const bad = (r: PositionRow) => (!r.name.trim() ? "Add a name." : !goodRate(r.rate) ? "Add the hourly rate." : r.tipped === null ? "Choose tipped or not tipped." : null);

  return (
    <form className="positions" noValidate onSubmit={(e) => {
      e.preventDefault();
      setTried(true);
      if (!rows.length) {
        add.current?.focus();
        return;
      }
      if (rows.some(bad)) return;
      const kept = rows.map((r): Position => ({ id: r.id, name: r.name.trim(), rateCents: Math.round(Number(r.rate) * 100), tipped: r.tipped!, ...(r.kitchen ? { kitchen: true } : {}) }));
      onSubmit([...kept, ...before.filter((b) => !kept.some((k) => k.id === b.id)).map((b) => ({ ...b, removed: true }))]);
    }}>
      {rows.length > 0 && (
        <ul ref={list}>
          {rows.map((r) => (
            <li key={r.id}>
              <input className="p-title" aria-label="Position name" value={r.name} onChange={(e) => edit(r.id, { name: e.target.value })} />
              <span className="money">$<input data-rate={r.id} inputMode="decimal" placeholder="0" aria-label={`Hourly rate for ${r.name}`} aria-invalid={tried && !goodRate(r.rate)} value={r.rate}
                onChange={(e) => edit(r.id, { rate: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add.current?.focus(); } }} />an hour</span>
              <TipPick name={r.name} value={r.tipped} onChange={(tipped) => edit(r.id, { tipped })} />
              <button type="button" className="round" aria-label={`Remove ${r.name}`} onClick={() => remove(r)}><Icon name="close" /></button>
              {tried && bad(r) && <small className="bad">{bad(r)}</small>}
            </li>
          ))}
        </ul>
      )}
      <div className="combo" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
        <label className="line">{rows.length ? "Add another position" : "Add a position"}
          <input ref={add} id="pos-add" role="combobox" aria-expanded={open} aria-controls="pos-list" autoComplete="off" placeholder="Pick one or type your own" value={typed}
            onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onChange={(e) => { setTyped(e.target.value); setOpen(true); setNote(""); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); if (text) take(exact && !has(exact.name) ? exact : null); }
              if (e.key === "Escape") setOpen(false);
            }} />
        </label>
        {open && (
          <div className="menu" id="pos-list" onPointerDown={(e) => e.preventDefault()}>
            {text && !exact && !has(text) && <button type="button" onClick={() => take(null)}><b>Add “{text}”</b><small>Your own name</small></button>}
            {([["Suggested, front of house", false], ["Suggested, kitchen", true]] as const).map(([title, kitchen]) => {
              const group = offered.filter((s) => !!s.kitchen === kitchen);
              return group.length > 0 && <div key={title}><h3>{title}</h3>{group.map((s) => <button type="button" key={s.id} onClick={() => take(s)}>{s.name}</button>)}</div>;
            })}
            {!offered.length && (!text || has(text)) && <p className="note">{text ? `${text} is already on your list.` : "Type a name to add your own."}</p>}
          </div>
        )}
      </div>
      {note && <p className="note bad" role="status">{note}</p>}
      {tried && !rows.length && <p className="note bad" role="alert">Add at least one position.</p>}
      <div className="row">
        {onSkip && !rows.length && <button type="button" className="link" onClick={onSkip}>Skip for now</button>}
        {onBack && <button type="button" className="secondary" onClick={onBack}>Back</button>}
        <button className="primary" type="submit">{submitLabel}</button>
      </div>
    </form>
  );
}

export function TipPick({ name, value, onChange }: { name: string; value: boolean | null; onChange: (tipped: boolean) => void }) {
  return (
    <span className="tippick" role="group" aria-label={`Is ${name} tipped?`}>
      <button type="button" aria-pressed={value === true} onClick={() => onChange(true)}>Tipped</button>
      <button type="button" aria-pressed={value === false} onClick={() => onChange(false)}>Not tipped</button>
    </span>
  );
}
