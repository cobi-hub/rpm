import type { StaffMember } from "@rpm/core";
import { ROLES } from "./model.js";

/** One line of an import, shown for review before anything is saved. */
export interface ImportRow {
  key: number;
  name: string;
  roleId: string;
  /** What the file called the job, shown when we can't match it. */
  job: string;
  rate: string;
  include: boolean;
}

const MATCH: [RegExp, string][] = [
  [/\b(asst|assistant|busser|bus ?person|back ?server|back ?waiter)\b/, "asst"],
  [/\bcaptains?\b/, "captain"],
  [/\b(host|hostess|hosts|reservationist|maitre ?d'?)\b/, "host"],
  [/\b(bartenders?|mixologist)\b/, "bartender"],
  [/\brunners?\b/, "runner"],
  [/\bpolishers?\b/, "polisher"],
  [/\b(somms?|sommeliers?)\b/, "somm"],
];
/** "" when it isn't a front of house position we schedule yet. A plain "server" is left for a person to decide. */
export const matchRole = (job: string): string => MATCH.find(([re]) => re.test(job.toLowerCase()))?.[1] ?? "";

const money = (s: string) => {
  const n = Number(s.replace(/[$,\s]|\/?\s*(hr|hour)\.?$/gi, ""));
  return s.trim() && n > 0 && n < 200 ? String(Math.round(n * 100) / 100) : "";
};
const tidyName = (s: string) => {
  const m = /^([^,]+),\s*(.+)$/.exec(s.trim());
  return (m ? `${m[2]} ${m[1]}` : s).replace(/\s+/g, " ").trim();
};

export function toRow(p: { name: string; job: string; rate: string }, key: number, team: readonly StaffMember[]): ImportRow {
  const name = tidyName(p.name);
  const roleId = matchRole(p.job);
  const known = team.some((t) => t.active && t.name.toLowerCase() === name.toLowerCase());
  return { key, name, job: p.job.trim(), roleId, rate: money(p.rate) || (roleId ? String(ROLES.find((r) => r.id === roleId)!.defaultRateCents / 100) : ""), include: !!roleId && !known };
}

/** People from a table, or null when we can't tell which column is which. */
export function peopleFromTable(rows: string[][]): { name: string; job: string; rate: string }[] | null {
  for (const [i, header] of rows.slice(0, 20).entries()) {
    const h = header.map((c) => c.toLowerCase().trim());
    const col = (re: RegExp) => h.findIndex((c) => re.test(c));
    const first = col(/^(legal |preferred )?first( name)?$/);
    const last = col(/^(legal )?last( name)?$|^surname$/);
    const full = col(/^(full |employee |staff |team member )?name$|^employee$|^team member$/);
    const job = col(/position|job|role|title/);
    if ((full < 0 && first < 0) || job < 0) continue;
    const rate = col(/rate|wage|hourly/);
    const at = (r: string[], c: number) => (c < 0 ? "" : r[c] ?? "");
    return rows.slice(i + 1)
      .map((r) => ({ name: full >= 0 ? at(r, full) : `${at(r, first)} ${at(r, last)}`.trim(), job: at(r, job), rate: at(r, rate) }))
      .filter((p) => /[a-z]/i.test(p.name) && !/^(sub)?total/i.test(p.name));
  }
  // No header: accept "Name, position, rate" lines when every line fits.
  const plain = rows.map((r) => ({ name: r[0] ?? "", job: r[1] ?? "", rate: r[2] ?? "" }));
  return plain.length && plain.every((p) => /[a-z]/i.test(p.name) && matchRole(p.job)) ? plain : null;
}

/** Lines for the same person become one person with several positions. */
export function toStaff(rows: readonly ImportRow[], newId: () => string): StaffMember[] {
  const out = new Map<string, StaffMember>();
  for (const r of rows) {
    if (!r.include || !r.roleId || !r.name.trim()) continue;
    const k = r.name.trim().toLowerCase();
    const p = out.get(k) ?? { id: newId(), name: r.name.trim(), roles: [], availableDays: [0, 1, 2, 3, 4, 5, 6] as const, maxWeeklyHours: 40, active: true };
    if (!p.roles.some((x) => x.roleId === r.roleId)) {
      const role = { roleId: r.roleId, ...(Number(r.rate) > 0 ? { rateCents: Math.round(Number(r.rate) * 100) } : {}) };
      out.set(k, { ...p, roles: [...p.roles, role] });
    }
  }
  return [...out.values()];
}
