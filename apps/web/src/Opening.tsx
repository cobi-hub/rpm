import { useCallback, useEffect, useRef, useState } from "react";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Words rise one after another. A closing full stop becomes the round dot the whole app is built on. */
export function Words({ text, wait = 0 }: { text: string; wait?: number }) {
  const words = text.split(" ");
  return words.map((w, i) => {
    const stop = i === words.length - 1 && w.endsWith(".");
    return (
      <span key={i}>
        <span className="word" style={{ animationDelay: `${wait + i * 0.11}s` }}>{stop ? w.slice(0, -1) : w}{stop && <i className="stop" role="presentation" />}</span>{" "}
      </span>
    );
  });
}

/** A white circle that grows from a point until it covers the screen, then hands over to what is underneath. */
export function Iris({ from, onCovered }: { from: { x: number; y: number }; onCovered: () => void }) {
  const done = useRef(onCovered);
  done.current = onCovered;
  useEffect(() => {
    const t = setTimeout(() => done.current(), still() ? 0 : 720);
    return () => clearTimeout(t);
  }, []);
  const r = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y)) + 20;
  return <div className="iris" aria-hidden="true" style={{ left: from.x - r, top: from.y - r, width: r * 2, height: r * 2 }} />;
}

const LINES = ["Welcome.", "Let's set up your restaurant."];

/** Black screen, white words. The last full stop opens up into the white screen. Any tap or key moves it along. */
export function Opening({ onDone }: { onDone: () => void }) {
  const [line, setLine] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [from, setFrom] = useState<{ x: number; y: number } | null>(null);
  const text = useRef<HTMLHeadingElement>(null);
  const open = useCallback(() => {
    const r = text.current?.querySelector(".stop")?.getBoundingClientRect();
    setFrom((f) => f ?? (r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : { x: innerWidth / 2, y: innerHeight / 2 }));
  }, []);
  useEffect(() => {
    if (line === LINES.length - 1) {
      const t = setTimeout(open, 2300);
      return () => clearTimeout(t);
    }
    const out = setTimeout(() => setLeaving(true), 1650);
    const next = setTimeout(() => { setLeaving(false); setLine(line + 1); }, 2050);
    return () => { clearTimeout(out); clearTimeout(next); };
  }, [line, open]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key !== "Tab") open(); };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [open]);
  return (
    <main className="opening black" onClick={open}>
      <h1 key={line} ref={text} className={leaving ? "leaving" : ""}><Words text={LINES[line]!} wait={0.35} /></h1>
      <button className="skip" onClick={open}>Skip</button>
      {from && <Iris from={from} onCovered={onDone} />}
    </main>
  );
}
