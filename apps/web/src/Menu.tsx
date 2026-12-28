import { useEffect, useRef, useState } from "react";
import { Icon } from "./ui.js";

const GROUPS = [
  { name: "Today", links: [["Inbox", "inbox"], ["Tonight", "tonight"], ["Hours and tips", "payday"]] },
  { name: "People", links: [["Hiring", "hiring"], ["HR cases", "cases"], ["Your staff's app", "staffapp"]] },
  { name: "Business", links: [["All restaurants", "owner"], ["Positions and pay", "positions"], ["Company details", "company"]] },
] as const;

/** Everything beyond the four main screens, behind one button at the top left. */
export function Menu({ current, startOver }: { current: string; startOver: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div className="corner" ref={box}>
      <button ref={button} className="menu-button" aria-label="Menu" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}><Icon name={open ? "close" : "menu"} /></button>
      {open && <div className="menu-list" id="menu">
        {GROUPS.map((g) => (
          <section key={g.name} aria-label={g.name}>
            <small>{g.name}</small>
            {g.links.map(([title, id]) => <a key={id} href={`#${id}`} aria-current={current === id ? "page" : undefined} onClick={() => setOpen(false)}>{title}</a>)}
          </section>
        ))}
        <button className="menu-end" onClick={() => { setOpen(false); startOver(); }}>Start over</button>
      </div>}
    </div>
  );
}
