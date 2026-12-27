import type { LocalDate } from "@rpm/core";
import { Talk, type Assistant } from "./Assistant.js";
import { hrs, shortDate, usd, type WeekView } from "./model.js";
import { Icon, type IconName } from "./ui.js";

export function Home({ it, view, people, writeups, canCopy, copyWeek, fillWeek, usePlan, newWriteup, nextWeek }: {
  it: Assistant; view: WeekView; people: number; writeups: { total: number; waiting: number }; nextWeek: LocalDate;
  canCopy: boolean; copyWeek: () => void; fillWeek: () => void; usePlan: () => void; newWriteup: () => void;
}) {
  const hour = new Date().getHours();
  const open = view.open.length;
  const overtime = [...view.minutes.values()].reduce((n, m) => n + m.overtime, 0);
  const week = `Week of ${shortDate(nextWeek)}`;
  const schedule =
    view.week.status === "set" ? `${week} is set` : !view.week.shifts.length ? `${week} hasn't been started` : open ? `${week}: ${open} open` : overtime ? `${week}: ${hrs(overtime)} hours of overtime` : `${week} is ready to set`;
  const tiles: { icon: IconName; title: string; sub: string; href: string; warn?: boolean }[] = [
    { icon: "calendar", title: "Schedule your team", sub: schedule, href: "#schedule", warn: people > 0 && view.week.status !== "set" },
    { icon: "people", title: "Manage your team", sub: people ? `${people} people` : "Nobody added yet", href: "#team", warn: !people },
    { icon: "note", title: "Write-ups", sub: writeups.waiting ? `${writeups.waiting} not discussed yet` : writeups.total ? `${writeups.total} on record` : "None on record", href: "#writeups", warn: writeups.waiting > 0 },
    { icon: "dollar", title: "Staffing budget", sub: `${usd(view.budgetCents)} a week`, href: "#budget" },
  ];
  return (
    <>
      <section className="hero home">
        <div className="wrap">
          <h1>{hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}. What do you need?</h1>
          <Talk it={it} hint="Tap and say it. “I need to write up Juan.”" />
        </div>
      </section>
      <main className="wrap home-body">
        <ul className="tiles">
          {tiles.map((t) => (
            <li key={t.href}><a className="card tile" href={t.href}>
              <span className="avatar" aria-hidden="true"><Icon name={t.icon} /></span>
              <span><b>{t.title}</b><small className={t.warn ? "warn" : ""}>{t.sub}</small></span>
              <Icon name="right" />
            </a></li>
          ))}
        </ul>
        <h2>Quick starts</h2>
        <div className="quick">
          {people > 0 ? (
            <>
              <button onClick={fillWeek} disabled={!open || view.week.status === "set"}><b>Fill the week for me</b><small>Everyone in place, no overtime</small></button>
              <button onClick={copyWeek} disabled={!canCopy}><b>Copy last week</b><small>{canCopy ? "Same names, same days" : "Nothing to copy, or already started"}</small></button>
              <button onClick={usePlan} disabled={view.week.status === "set"}><b>Try the {view.week.planId === "new" ? "current" : "new"} staffing plan</b><small>See what it costs before you commit</small></button>
            </>
          ) : <a href="#import"><b>Import your team</b><small>From a spreadsheet, PDF or photo</small></a>}
          <button onClick={newWriteup}><b>Write someone up</b><small>Name, reason, what happened</small></button>
        </div>
        <a className="link" href="#company">Company details</a>
      </main>
    </>
  );
}
