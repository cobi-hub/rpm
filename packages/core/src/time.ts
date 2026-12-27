/**
 * Wall-clock time at the restaurant, "YYYY-MM-DDTHH:mm", no time zone.
 * Labor law is applied in the location's local time, so the engine works in local wall-clock
 * minutes and leaves zone conversion to the edges (POS/clock-in import, UI).
 */
export type LocalDateTime = string;
/** "YYYY-MM-DD" */
export type LocalDate = string;

/** 0 = Monday ... 6 = Sunday (PSH pay weeks close Sunday). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const DT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const D_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toMinutes(dt: LocalDateTime): number {
  const m = DT_RE.exec(dt);
  if (!m) throw new Error(`Invalid LocalDateTime "${dt}" (expected YYYY-MM-DDTHH:mm)`);
  const [, y, mo, d, h, mi] = m;
  return Date.UTC(+y!, +mo! - 1, +d!, +h!, +mi!) / 60000;
}

export function fromMinutes(minutes: number): LocalDateTime {
  return new Date(minutes * 60000).toISOString().slice(0, 16);
}

export function dateOf(dt: LocalDateTime): LocalDate {
  return dt.slice(0, 10);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const m = D_RE.exec(date);
  if (!m) throw new Error(`Invalid LocalDate "${date}"`);
  const t = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!) + days * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

export function weekdayOf(date: LocalDate): Weekday {
  const m = D_RE.exec(date);
  if (!m) throw new Error(`Invalid LocalDate "${date}"`);
  const js = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)).getUTCDay(); // 0 = Sunday
  return ((js + 6) % 7) as Weekday;
}

/** Days 0..6 of the workweek beginning on weekStart. */
export function weekDates(weekStart: LocalDate): LocalDate[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function at(date: LocalDate, hhmm: string): LocalDateTime {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) throw new Error(`Invalid time "${hhmm}" (expected HH:mm)`);
  return `${date}T${hhmm}`;
}
