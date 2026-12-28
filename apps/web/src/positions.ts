import { foHRoles, type LaborTemplate, type Role, type StaffMember } from "@rpm/core";

/** A job at this restaurant, under the name this restaurant uses for it. */
export interface Position {
  id: string;
  name: string;
  rateCents: number;
  tipped: boolean;
  kitchen?: boolean;
  /** Taken off the list. Kept so past schedules still show its name. */
  removed?: boolean;
}

/** What a restaurant starts with: the front of house positions in the ALBA LA workbook. */
export const DEFAULT_POSITIONS: readonly Position[] = foHRoles
  .filter((r) => r.department === "FOH")
  .map((r) => ({ id: r.id, name: r.name, rateCents: r.defaultRateCents, tipped: r.tipEligible }));

/** null = no usual answer, so the app asks. */
export interface Suggestion {
  id: string;
  name: string;
  tipped: boolean | null;
  kitchen?: boolean;
}
export const SUGGESTIONS: readonly Suggestion[] = [
  { id: "server", name: "Server", tipped: true },
  { id: "captain", name: "Captain", tipped: true },
  { id: "asst", name: "Captain Assistant", tipped: true },
  { id: "bartender", name: "Bartender", tipped: true },
  { id: "barback", name: "Barback", tipped: true },
  { id: "busser", name: "Busser", tipped: true },
  { id: "runner", name: "Runner", tipped: true },
  { id: "host", name: "Host", tipped: true },
  { id: "somm", name: "Sommelier", tipped: true },
  { id: "barista", name: "Barista", tipped: true },
  { id: "maitred", name: "Maître d'", tipped: null },
  { id: "polisher", name: "Polisher", tipped: null },
  { id: "coat", name: "Coat Check", tipped: null },
  { id: "linecook", name: "Line Cook", tipped: false, kitchen: true },
  { id: "prepcook", name: "Prep Cook", tipped: false, kitchen: true },
  { id: "pastry", name: "Pastry Cook", tipped: false, kitchen: true },
  { id: "souschef", name: "Sous Chef", tipped: false, kitchen: true },
  { id: "expo", name: "Expeditor", tipped: null, kitchen: true },
  { id: "dish", name: "Dishwasher", tipped: false, kitchen: true },
  { id: "porter", name: "Porter", tipped: false, kitchen: true },
];

/** Kitchen jobs, for names a restaurant makes up itself. */
export const isKitchen = (name: string) => /\b(chef|cooks?|kitchen|prep|pastry|baker|butcher|pasta|pizza(iolo)?|grill|dish ?washer|steward|porter|expo|expeditor|expediter)\b/i.test(name);
const toRole = (p: Position): Role => ({ id: p.id, name: p.name, department: p.kitchen ?? isKitchen(p.name) ? "BOH" : "FOH", defaultRateCents: p.rateCents, tipEligible: p.tipped });

/** Positions people can be given now. App sets these before anything renders, so every screen reads the same list. */
export let ROLES: readonly Role[] = DEFAULT_POSITIONS.map(toRole);
/** Those, plus removed ones that old shifts may still use. */
export let ALL_ROLES: readonly Role[] = ROLES;
export function setPositions(list: readonly Position[]): void {
  ALL_ROLES = list.map(toRole);
  const gone = new Set(list.filter((p) => p.removed).map((p) => p.id));
  ROLES = ALL_ROLES.filter((r) => !gone.has(r.id));
}
export const roleName = (id: string) => ALL_ROLES.find((r) => r.id === id)?.name ?? SUGGESTIONS.find((s) => s.id === id)?.name ?? id;

/**
 * There is no list of positions to manage. A position exists because someone holds it or the budget needs it.
 * Adds any that are missing, brings back ones taken off, or returns null when nothing changes.
 * `rateCents` is only an estimate for the budget until someone holds the position. People's pay is always their own.
 */
export function withPositions(list: readonly Position[], held: readonly { id: string; name: string; rateCents?: number; tipped?: boolean }[]): Position[] | null {
  const next = [...list];
  let changed = false;
  for (const h of held) {
    const i = next.findIndex((p) => p.id === h.id);
    if (i >= 0 && !next[i]!.removed) continue;
    const s = SUGGESTIONS.find((x) => x.id === h.id);
    if (i >= 0) {
      const { removed: _back, ...p } = next[i]!;
      next[i] = p;
    } else next.push({ id: h.id, name: h.name, rateCents: h.rateCents ?? 0, tipped: h.tipped ?? s?.tipped ?? false, ...(s?.kitchen ? { kitchen: true } : {}) });
    changed = true;
  }
  return changed ? next : null;
}
/** The id for a typed name: one this restaurant has or had, a usual one, or a new one. */
export const positionId = (name: string, newId: () => string) => (ALL_ROLES.find((r) => samePosition(r.name, name)) ?? SUGGESTIONS.find((s) => samePosition(s.name, name)))?.id ?? newId();
/** Usual positions not in use here yet. */
export const moreSuggestions = () => SUGGESTIONS.filter((s) => !ROLES.some((r) => r.id === s.id || samePosition(r.name, s.name)));

/** In a house that takes the tip credit, everyone tipped in a position is paid the same. Only then is the rate filled in for a new person. */
export function sharedRate(roleId: string, staff: readonly StaffMember[]): number | null {
  const held = staff.filter((p) => p.active).flatMap((p) => p.roles.filter((r) => r.roleId === roleId));
  const cents = held.map((r) => r.rateCents ?? ALL_ROLES.find((x) => x.id === roleId)?.defaultRateCents ?? 0);
  const tipped = held.every((r) => r.tipped ?? ALL_ROLES.find((x) => x.id === roleId)?.tipEligible);
  return held.length > 1 && tipped && cents[0]! > 0 && cents.every((c) => c === cents[0]) ? cents[0]! : null;
}

export const samePosition = (a: string, b: string) => plainJob(a) === plainJob(b);
const plainJob = (s: string) => s.normalize("NFD").toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim().replace(/s$/, "");

/** Other names for the same job. The first id this restaurant has wins. */
const MATCH: [RegExp, string[]][] = [
  [/\b(busser|bus ?person)\b/, ["busser", "asst"]],
  [/\b(asst|assistant|back ?server|back ?waiter)\b/, ["asst", "busser"]],
  [/\bcaptains?\b/, ["captain"]],
  [/\b(servers?|waiter|waitress)\b/, ["server"]],
  [/\b(host|hostess|hosts|reservationist|maitre ?d'?)\b/, ["host"]],
  [/\bbar ?backs?\b/, ["barback"]],
  [/\b(bartenders?|mixologist)\b/, ["bartender"]],
  [/\brunners?\b/, ["runner"]],
  [/\bpolishers?\b/, ["polisher"]],
  [/\b(somms?|sommeliers?)\b/, ["somm"]],
  [/\bbaristas?\b/, ["barista"]],
  [/\bprep\b/, ["prepcook"]],
  [/\bpastry\b/, ["pastry"]],
  [/\bsous\b/, ["souschef"]],
  [/\b(line ?cook|cook)\b/, ["linecook"]],
  [/\b(dish ?washer|steward)\b/, ["dish"]],
  [/\bporters?\b/, ["porter"]],
  [/\b(expo|expeditor|expediter)\b/, ["expo"]],
];
/** "" when it isn't one of this restaurant's positions. */
export function matchRole(job: string): string {
  const own = ROLES.find((r) => samePosition(r.name, job));
  if (own) return own.id;
  const hit = MATCH.find(([re]) => re.test(job.toLowerCase()));
  return hit?.[1].find((id) => ROLES.some((r) => r.id === id)) ?? "";
}

/** What the people in each position make on average. Positions nobody holds are left out. */
export function averageRates(staff: readonly StaffMember[]): ReadonlyMap<string, number> {
  const rates = new Map<string, number[]>();
  for (const p of staff) {
    if (!p.active) continue;
    for (const r of p.roles) {
      const cents = r.rateCents ?? ROLES.find((x) => x.id === r.roleId)?.defaultRateCents;
      if (cents) rates.set(r.roleId, [...(rates.get(r.roleId) ?? []), cents]);
    }
  }
  return new Map([...rates].map(([id, list]) => [id, Math.round(list.reduce((a, b) => a + b, 0) / list.length)]));
}

/** A budget always covers exactly this restaurant's positions, at average pay, or an estimate until someone holds it. */
export const fitTemplate = (t: LaborTemplate, averages?: ReadonlyMap<string, number>): LaborTemplate => ({
  ...t,
  lines: ROLES.map((r) => ({ roleId: r.id, rateCents: averages?.get(r.id) ?? r.defaultRateCents, headcount: t.lines.find((l) => l.roleId === r.id)?.headcount ?? {} })),
});

/** Seven dinners and nobody on them yet. */
export const BLANK_BUDGET: LaborTemplate = {
  id: "budget", locationId: "main", name: "Budget", lines: [],
  dayparts: (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const).map((label, day) => ({
    id: label.toUpperCase() + (day > 4 ? "_PM" : ""), day: day as 0 | 1 | 2 | 3 | 4 | 5 | 6, label, hours: 8, start: "16:00",
  })),
};
/** The ALBA LA budget, without the weekend daytime shifts it lists at zero hours. */
export const openShifts = (t: LaborTemplate): LaborTemplate => ({ ...t, dayparts: t.dayparts.filter((d) => d.hours > 0).map((d) => ({ ...d, label: d.label.replace(/ PM$/, "") })) });
const LUNCH = "_LUNCH";
export const hasLunch = (t: LaborTemplate) => t.dayparts.some((d) => d.id.endsWith(LUNCH));
export const withLunch = (t: LaborTemplate): LaborTemplate => ({
  ...t,
  dayparts: BLANK_BUDGET.dayparts.flatMap((b) => {
    const dinner = t.dayparts.filter((d) => d.day === b.day);
    return [{ id: b.label.toUpperCase() + LUNCH, day: b.day, label: `${b.label} lunch`, hours: 5, start: "11:00" }, ...dinner];
  }),
});
export const withoutLunch = (t: LaborTemplate): LaborTemplate => ({
  ...t,
  dayparts: t.dayparts.filter((d) => !d.id.endsWith(LUNCH)),
  lines: t.lines.map((l) => ({ ...l, headcount: Object.fromEntries(Object.entries(l.headcount).filter(([id]) => !id.endsWith(LUNCH))) })),
});
export const isBlank = (t: LaborTemplate) => !t.lines.some((l) => t.dayparts.some((d) => d.hours > 0 && (l.headcount[d.id] ?? 0) > 0));
