import { isMadeUp } from "./madeup.js";
import { addDays, type LocalDate } from "@rpm/core";
import type { FileRecord, PersonFile } from "./Person.js";
import { rateOf, tippedAs } from "./Team.js";

const months = (from: LocalDate, to: LocalDate) => (+to.slice(0, 4) - +from.slice(0, 4)) * 12 + +to.slice(5, 7) - +from.slice(5, 7) - (to.slice(8) < from.slice(8) ? 1 : 0);
/** Months since their pay last changed, or since they started if it never has. null when neither is on file. */
export function sinceRaise(p: PersonFile, today: LocalDate): number | null {
  const last = (p.records ?? []).filter((r) => r.kind === "pay").map((r) => r.date).sort().at(-1) ?? p.started;
  return last ? Math.max(0, months(last, today)) : null;
}
/** What others on the team are paid in the same position, in cents. null when there's nobody to compare with. */
export function othersPay(p: PersonFile, team: readonly PersonFile[]): { cents: number; count: number } | null {
  const role = p.roles[0]?.roleId;
  const rates = team.filter((x) => x.active && x.id !== p.id && x.roles[0]?.roleId === role).flatMap((x) => (rateOf(x.roles[0]!) ? [rateOf(x.roles[0]!)] : []));
  return rates.length ? { cents: Math.round(rates.reduce((a, b) => a + b, 0) / rates.length), count: rates.length } : null;
}
const isLate = (r: FileRecord) => r.kind === "attendance" && /^late/i.test(r.what);
const isAbsent = (r: FileRecord) => r.kind === "attendance" && /no.?show|no excuse/i.test(r.what);
/** Late, or missed without an excuse, over the last year, beside the average for others in the position. Excused days never count. */
export function reliability(p: PersonFile, team: readonly PersonFile[], today: LocalDate): { own: number; others: number | null } {
  const count = (x: PersonFile) => (x.records ?? []).filter((r) => r.date > addDays(today, -365) && (isLate(r) || isAbsent(r))).length;
  const peers = team.filter((x) => x.active && x.id !== p.id && x.roles[0]?.roleId === p.roles[0]?.roleId);
  return { own: count(p), others: peers.length ? peers.reduce((n, x) => n + count(x), 0) / peers.length : null };
}
export interface PayLine { label: string; hours: number; wages: number; tips: number }
/** SAMPLE. Made-up hours and tips on their own rate, for the made-up team only. */
export function samplePay(p: PersonFile): PayLine[] | null {
  const rate = p.roles[0] ? rateOf(p.roles[0]) : 0;
  if (!isMadeUp(p) || !rate) return null;
  const n = [...p.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const weekly = 26 + (n % 12);
  const tips = !tippedAs(p.roles[0]!) ? 0 : 2400 + (n % 9) * 180;
  return ([["Last week", 1], ["Last 4 weeks", 3.9], ["This year", 48]] as const).map(([label, k]) => { const hours = Math.round(weekly * k * 2) / 2; return { label, hours, wages: Math.round(hours * rate), tips: Math.round(hours * tips) }; });
}
