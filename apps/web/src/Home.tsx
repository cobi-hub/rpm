import type { LocalDate } from "@rpm/core";
import { Talk, type Assistant } from "./Assistant.js";
import { hrs, shortDate, usd, type WeekView } from "./model.js";
import { Icon } from "./ui.js";

/** Built from the wireframes and running on sample data until the systems behind them are connected. */
const MORE = [
  { title: "Inbox", sub: "What needs you today", href: "#inbox" },
  { title: "Tonight", sub: "How service is going", href: "#tonight" },
  { title: "Hours and tips", sub: "Close the week", href: "#payday" },
  { title: "Hiring", sub: "Candidates and first day", href: "#hiring" },
  { title: "HR cases", sub: "Reports and what's next", href: "#cases" },
  { title: "All restaurants", sub: "The owner's view", href: "#owner" },
  { title: "Your staff's app", sub: "What they see", href: "#staffapp" },
];

export function Home({ it, view, people, writeups, canCopy, copyWeek, fillWeek, usePlan, newWriteup, startOver, nextWeek }: {
  it: Assistant; view: WeekView; people: number; writeups: { total: number; waiting: number }; nextWeek: LocalDate;
  canCopy: boolean; copyWeek: () => void; fillWeek: () => void; usePlan: (() => void) | null; newWriteup: () => void; startOver: () => void;
}) {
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
      <section>
        <h1>{hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}. <span>What do you need?</span></h1>
        <Talk it={it} hint="Tap and say it. “I need to write up Juan.”" />
      </section>
      <section>
        <nav className="tiles" aria-label="Screens">
          {tiles.map((t) => <a key={t.href} href={t.href}><b>{t.title}</b><small className={t.warn ? "warn" : ""}>{t.sub}</small><Icon name="right" /></a>)}
        </nav>
        <nav className="more" aria-label="More screens">{MORE.map((m) => <a key={m.href} href={m.href}><b>{m.title}</b><small>{m.sub}</small></a>)}</nav>
        <div className="quick" role="group" aria-label="Quick starts">
          {people > 0 ? (
            <>
              <button onClick={fillWeek} disabled={!open || view.week.status === "set"}>Fill the week for me</button>
              {canCopy && <button onClick={copyWeek}>Duplicate last week</button>}
              {usePlan && <button onClick={usePlan} disabled={view.week.status === "set"}>Try the {view.week.planId === "new" ? "current" : "new"} staffing plan</button>}
            </>
          ) : <a href="#import">Import your team</a>}
          <button onClick={newWriteup}>Write someone up</button>
          <a href="#positions">Positions and pay</a>
          <a href="#company">Company details</a>
          <button onClick={startOver}>Start over</button>
        </div>
      </section>
    </main>
  );
}
