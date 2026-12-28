import { useEffect, useRef, useState, type ReactNode } from "react";

const PATHS = {
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2 .8 3.2 2.7 3.5 5.5",
  dollar: "M12 3v18M16.5 7.5C16 6 14.5 5.2 12 5.2c-2.7 0-4.5 1.2-4.5 3.2 0 4.5 9.3 2.3 9.3 7 0 2-1.9 3.4-4.8 3.4-2.8 0-4.5-1.1-5-3",
  undo: "M9 7H15a5 5 0 0 1 0 10H8M9 7l3.5-3.5M9 7l3.5 3.5",
  menu: "M4 7h16M4 12h16M4 17h16",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  down: "M6 9.5l6 6 6-6",
  close: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  check: "M5 12.5l4.5 4.5L19 7.5",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  home: "M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z",
  mic: "M12 3.5a2.8 2.8 0 0 1 2.8 2.8v5a2.8 2.8 0 0 1-5.6 0v-5A2.8 2.8 0 0 1 12 3.5zM5.8 11a6.2 6.2 0 0 0 12.4 0M12 17.2V21",
  stop: "M7 7h10v10H7z",
  note: "M6 3.5h8.5L19 8v12.5H6zM14 3.5V8.5h5M9 13h7M9 16.5h5",
  sound: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11",
  quiet: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5",
  idea: "M9 17.5h6M10 20.5h4M8.6 14.5a6 6 0 1 1 6.8 0c-.4.4-.6.9-.6 1.5H9.2c0-.6-.2-1.1-.6-1.5z",
  chat: "M4 5h16v11.5H11L6.5 20v-3.5H4z",
  bell: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4",
  sun: "M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  cloud: "M7 18.5a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6 1A3.6 3.6 0 0 1 17 18.5z",
  rain: "M7 14.5a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6 1A3.6 3.6 0 0 1 17 14.5zM8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3",
  file: "M12 16V5M7.5 9.5L12 5l4.5 4.5M4.5 15v4.5h15V15",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** A red count: go and look at this. */
export const Alert = ({ n }: { n: number }) => <span className="attn">{n}<span className="sr-only"> need attention</span></span>;

/** On or off, as on a phone. */
export function Switch({ label, note, on, onChange }: { label: string; note: string; on: boolean; onChange: (on: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={on} className="switch" onClick={() => onChange(!on)}><span><b>{label}</b><small>{note}</small></span><i /></button>;
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string; /** How many things need attention, shown in red. */ alert?: number }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.id} aria-pressed={o.id === value} onClick={() => o.id !== value && onChange(o.id)}>
          {o.label}{!!o.alert && <Alert n={o.alert} />}
        </button>
      ))}
    </div>
  );
}

export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const f = () => setOn(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [query]);
  return on;
}

/** A big target that takes a tap or a dropped file. */
export function FilePick({ label, hint, accept, busy, busyLabel, onFile }: { label: string; hint: string; accept: string; busy: boolean; busyLabel: string; onFile: (f: File) => void }) {
  const [over, setOver] = useState(false);
  return (
    <label className={`filepick ${over ? "over" : ""}`} aria-busy={busy}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !busy) onFile(f); }}>
      <input type="file" accept={accept} disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} />
      <span><b>{busy ? busyLabel : label}</b><small>{hint}</small></span>
      <Icon name="file" />
    </label>
  );
}

/** Side panel on a Mac, bottom sheet on an iPhone. */
export function Panel({ title, sub, onClose, children, foot }: { title: string; sub?: string; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const sheet = useMedia("(max-width: 1099px)");
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      close.current();
    };
    addEventListener("keydown", key);
    return () => {
      removeEventListener("keydown", key);
      back?.isConnected && back.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (!sheet) return;
    document.documentElement.classList.add("locked");
    return () => document.documentElement.classList.remove("locked");
  }, [sheet]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="panel" role="dialog" aria-modal={sheet} aria-label={title} tabIndex={-1} ref={ref}>
        <div className="panel-head">
          <div>
            <h2>{title}</h2>
            {sub && <p>{sub}</p>}
          </div>
          <button type="button" className="round" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="panel-body">{children}</div>
        {foot && <div className="panel-foot">{foot}</div>}
      </div>
    </>
  );
}

/** A small button that opens a short list, and closes on a click anywhere else. */
export function Pop({ name, label, on = false, children }: { name: string; label: string; /** Something other than the usual is picked. */ on?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", key, true);
    };
  }, [open]);
  return (
    <div className="pop" ref={box}>
      <button ref={button} type="button" className={`drop ${on ? "on" : ""}`} aria-expanded={open} aria-label={`${name}: ${label}`} onClick={() => setOpen(!open)}>{label}<Icon name="down" /></button>
      {open && <div className="pop-list" role="group" aria-label={name}>{children}</div>}
    </div>
  );
}
