import type { LocalDate } from "@rpm/core";
import type { Screen } from "./intents.js";
import { Talk, type Assistant } from "./Assistant.js";
import { hrs, shortDate, usd, type WeekView } from "./model.js";
import { canOpen } from "./access.js";
import { useAccess } from "./Access.js";
import type { ReactNode } from "react";
import { Icon } from "./ui.js";

const DASH = [["Today", "home"], ["Daily log", "log"], ["Retention", "retention"], ["Timeliness", "timeliness"]] as const;
/** The parts of the dashboard, one tap apart. */
export function DashTabs({ at }: { at: Screen }) {
  const { rules, level } = useAccess();
  const tabs = DASH.filter(([, id]) => canOpen(rules, level, id));
  return tabs.length < 2 ? null : <nav className="dash" aria-label="Dashboard">{tabs.map(([name, id]) => <a key={id} href={`#${id}`} aria-current={id === at ? "page" : undefined}>{name}</a>)}</nav>;
}

export function Home({ it, view, people, writeups, nextWeek, children }: { /** What's outstanding and coming up. */ children: ReactNode; it: Assistant; view: WeekView; people: number; writeups: { total: number; waiting: number }; nextWeek: LocalDate }) {
  const { rules, level } = useAccess();
  const hour = new Date().getHours();
  const open = view.open.length;
  const overtime = [...view.minutes.values()].reduce((n, m) => n + m.overtime, 0);
  const week = `Week of ${shortDate(nextWeek)}`;
  const schedule =
    view.week.status === "set" ? `${week} is set` : !view.week.shifts.length ? `${week} hasn't been started` : open ? `${week}: ${open} open` : overtime ? `${week}: ${hrs(overtime)} hours of overtime` : `${week} is ready to set`;
  const tiles: { title: string; sub: string; href: string; warn?: boolean }[] = [
    { title: "Schedule your team", sub: schedule, href: "#schedule", warn: people > 0 && view.week.status !== "set" },
    { title: "Manage your team", sub: people ? (people === 1 ? "1 person" : `${people} people`) : "Nobody added yet", href: "#team", warn: !people },
    { title: "Write-ups", sub: writeups.waiting ? `${writeups.waiting} waiting for a signature` : writeups.total ? `${writeups.total} on record` : "None on record", href: "#writeups", warn: writeups.waiting > 0 },
    { title: view.noBudget ? "Create a budget" : "Manage your budget", sub: view.noBudget ? "How many people each day needs" : `${usd(view.budgetCents)} a week`, href: "#budget" },
  ];
  return (
    <main className="wrap home">
      <DashTabs at="home" />
      <section>
        <h1>{hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}. <span>What do you need?</span></h1>
        <Talk it={it} hint="Tap and say it. “I need to write up Juan.”" />
      </section>
      <section>
        <nav className="tiles" aria-label="Screens">
          {tiles.filter((t) => canOpen(rules, level, t.href.slice(1) as Screen)).map((t) => <a key={t.href} href={t.href}><b>{t.title}</b><small className={t.warn ? "warn" : ""}>{t.sub}</small><Icon name="right" /></a>)}
        </nav>
      </section>
      <div className="ahead">{children}</div>
    </main>
  );
}
