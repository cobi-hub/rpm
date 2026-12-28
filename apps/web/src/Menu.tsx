import { useEffect, useRef, useState } from "react";
import { canOpen } from "./access.js";
import { useAccess } from "./Access.js";
import { Alert, Icon, type IconName } from "./ui.js";

const GROUPS = [
  { name: "Today", links: [["Inbox", "inbox"], ["Requests", "requests"], ["Tonight", "tonight"], ["Daily log", "log"], ["Hours and tips", "payday"]] },
  { name: "People", links: [["Retention", "retention"], ["Timeliness", "timeliness"], ["Hiring", "hiring"], ["HR cases", "cases"], ["Your staff's app", "staffapp"]] },
  { name: "Business", links: [["All restaurants", "owner"], ["Company details", "company"], ["House rules", "rules"], ["Who can see what", "access"]] },
] as const;

/** Everything beyond the four main screens, behind one button at the top left. */
export function Menu({ current, alerts, startOver }: { current: string; /** Screens with something to look at, and how much. */ alerts: Record<string, number>; startOver: () => void }) {
  const { rules, level } = useAccess();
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
      <button ref={button} className="menu-button" aria-label="Menu" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}><Icon name={open ? "close" : "menu"} />{!open && Object.values(alerts).some(Boolean) && <span className="attn dot"><span className="sr-only">Something needs attention</span></span>}</button>
      {open && <div className="menu-list" id="menu">
        {GROUPS.map((g) => ({ name: g.name, links: g.links.filter(([, id]) => canOpen(rules, level, id)) })).filter((g) => g.links.length).map((g) => (
          <section key={g.name} aria-label={g.name}>
            <small>{g.name}</small>
            {g.links.map(([title, id]) => <a key={id} href={`#${id}`} aria-current={current === id ? "page" : undefined} onClick={() => setOpen(false)}>{title}{!!alerts[id] && <Alert n={alerts[id]} />}</a>)}
          </section>
        ))}
        {level === "owner" && <button className="menu-end" onClick={() => { setOpen(false); startOver(); }}>Start over</button>}
      </div>}
    </div>
  );
}

/** On a Mac: the four main screens as icons down the left. Rolling over it, or tabbing into it, opens the names and everything else. */
export function Rail({ tabs, current, under, alerts, startOver }: { tabs: readonly { id: string; label: string; icon: IconName }[]; current: string; /** The main screen the current one belongs to. */ under: string; alerts: Record<string, number>; startOver: () => void }) {
  const { rules, level } = useAccess();
  const link = (id: string, title: string, lit: boolean, icon?: IconName) => <a key={id} href={`#${id}`} aria-current={lit ? (current === id ? "page" : "true") : undefined}>{icon && <Icon name={icon} />}<span>{title}</span>{!!alerts[id] && <Alert n={alerts[id]} />}</a>;
  return (
    <nav className="rail" aria-label="Main">
      <div className="rail-main">{tabs.map((t) => link(t.id, t.label, under === t.id, t.icon))}</div>
      <div className="rail-more" aria-hidden="true"><Icon name="menu" />{Object.values(alerts).some(Boolean) && <span className="attn dot" />}</div>
      <div className="rail-rest">
        {GROUPS.map((g) => ({ name: g.name, links: g.links.filter(([, id]) => canOpen(rules, level, id)) })).filter((g) => g.links.length).map((g) => (
          <section key={g.name} aria-label={g.name}><small>{g.name}</small>{g.links.map(([title, id]) => link(id, title, current === id))}</section>
        ))}
        {level === "owner" && <button type="button" onClick={startOver}>Start over</button>}
      </div>
    </nav>
  );
}
