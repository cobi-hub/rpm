import { addDays, dateOf, type AssignedShift, type LocalDate } from "@rpm/core";

/** A private event, as an events system such as Tripleseat would send it. */
export interface PrivateEvent {
  id: string;
  date: LocalDate;
  day: number;
  name: string;
  room: string;
  guests: number;
  /** When guests arrive, and when they should be gone. A time before the start is after midnight. */
  start: string;
  end: string;
}

/** Another dining room at the restaurant. `staff`: it gets its own line on the schedule. */
export interface Room { id: string; name: string; staff: boolean }

/** SAMPLE. The same two events every week until an events system is connected. */
const SAMPLES: readonly Omit<PrivateEvent, "id" | "date" | "room">[] = [
  { day: 2, name: "Company dinner", guests: 30, start: "18:30", end: "22:00" },
  { day: 5, name: "Birthday party", guests: 45, start: "20:00", end: "23:30" },
];
export const eventsIn = (week: LocalDate, rooms: readonly Room[] = []): PrivateEvent[] => {
  const room = (rooms.find((r) => r.staff) ?? rooms[0])?.name ?? "Private dining room";
  return SAMPLES.map((e) => ({ ...e, room, date: addDays(week, e.day), id: `${addDays(week, e.day)}:${e.name}` }));
};
/** A room on a day without an event, so someone can still be put on it. No guests are booked. */
export const roomDay = (r: Room, week: LocalDate, day: number, hours: { start: string; end: string }): PrivateEvent =>
  ({ id: `${addDays(week, day)}:room:${r.id}`, date: addDays(week, day), day, name: r.name, room: r.name, guests: 0, ...hours });

/** Staff come in an hour before the guests and stay half an hour after. A starting point the manager can change. */
export function staffTimes(e: PrivateEvent): { start: string; end: string } {
  if (!e.guests) return { start: e.start, end: e.end };
  const move = (t: string, by: number) => {
    const m = (Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) + by + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  };
  return { start: move(e.start, -60), end: move(e.end, 30) };
}

export const staffOn = (e: PrivateEvent, shifts: readonly AssignedShift[]) => shifts.filter((s) => s.event === e.id);
/** Already working when the guests arrive, and not on an event yet. */
export const couldMove = (e: PrivateEvent, shifts: readonly AssignedShift[]) =>
  shifts.filter((s) => !s.event && dateOf(s.start) === e.date && s.start <= `${e.date}T${e.start}` && s.end > `${e.date}T${e.start}`);
export const eventKey = (e: PrivateEvent) => `event|${e.id}|${e.guests}`;
