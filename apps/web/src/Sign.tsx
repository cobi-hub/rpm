import { useRef, useState } from "react";
import { PAD, longEnough, safePath, signedAt, toPath, type Signature } from "./signature.js";

export function Signed({ s, label }: { s: Signature; label: string }) {
  return (
    <div className="signed">
      <span>{label}</span>
      {safePath(s.path) ? <svg viewBox={`0 0 ${PAD.w} ${PAD.h}`} role="img" aria-label={`Signature of ${s.name}`}><path d={safePath(s.path)} /></svg> : <em>{s.name}</em>}
      <b>{s.name}</b><small>Signed {signedAt(s.at)}</small>
    </div>
  );
}

/** One person signs, with a finger, a mouse, or by typing their name. */
export function SignPad({ title, note, name, setName, onSign }: { title: string; note: string; name: string; /** Left out when the name is already known. */ setName?: (s: string) => void; onSign: (s: Signature) => void }) {
  const [strokes, setStrokes] = useState<[number, number][][]>([]);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const drawing = useRef(false);
  const at = (e: React.PointerEvent<SVGSVGElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    const fit = (n: number, max: number) => Math.min(max, Math.max(0, n * max));
    return [fit((e.clientX - r.left) / r.width, PAD.w), fit((e.clientY - r.top) / r.height, PAD.h)];
  };
  const same = typed.trim().toLowerCase() === name.trim().toLowerCase();
  const ready = !!name.trim() && (typing ? same : longEnough(strokes));
  return (
    <section className="signer">
      <h2>{title}</h2>
      <p className="note">{note}</p>
      {setName && <label className="field">Manager's name<input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>}
      {typing ? (
        <label className="field">Type {name.trim() || "the name"} to sign<input autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
      ) : (
        <div className="pad">
          <svg viewBox={`0 0 ${PAD.w} ${PAD.h}`} role="img" aria-label="Signature area" preserveAspectRatio="none"
            onPointerDown={(e) => { if (drawing.current) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; const p = at(e); setStrokes((s) => [...s, [p]]); }}
            onPointerMove={(e) => { if (!drawing.current) return; const p = at(e); setStrokes((s) => [...s.slice(0, -1), [...s.at(-1)!, p]]); }}
            onPointerUp={() => { drawing.current = false; }} onPointerCancel={() => { drawing.current = false; }}>
            <path d={toPath(strokes)} />
          </svg>
          {!strokes.length && <span>Sign here</span>}
        </div>
      )}
      <div className="row">
        <button type="button" className="link" onClick={() => { setTyping(!typing); setStrokes([]); setTyped(""); }}>{typing ? "Draw it instead" : "Type it instead"}</button>
        {!typing && strokes.length > 0 && <button type="button" className="secondary" onClick={() => setStrokes([])}>Clear</button>}
        <button type="button" className="primary" disabled={!ready} onClick={() => onSign({ name: name.trim(), at: new Date().toISOString(), path: typing ? "" : toPath(strokes) })}>Sign</button>
      </div>
    </section>
  );
}
