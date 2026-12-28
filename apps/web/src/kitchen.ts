import type { LaborTemplate, StaffMember, Weekday } from "@rpm/core";
import type { Position } from "./positions.js";

/**
 * Back of house from the ALBA LA 7 Day Schedule workbook (BOH tab): its positions, rates and headcounts.
 * The people are made up. Their pay varies a little and averages out to the workbook's rate for each position.
 */
const K = (id: string, name: string, rateCents: number): Position => ({ id, name, rateCents, tipped: false, kitchen: true });
export const KITCHEN: readonly Position[] = [
  K("kitchenlead", "Kitchen Lead", 2900), K("expo", "Expeditor", 3000), K("prepcook", "Prep Cook", 2500), K("garde", "Garde Manger", 2400), K("flex", "Flex Cook", 2700),
  K("oven", "Oven Cook", 2900), K("pasta", "Pasta Cook", 2700), K("roast", "Roast Cook", 2700), K("fry", "Fry Cook", 2500), K("dish", "Dishwasher", 2200),
];

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT_LUNCH", "SAT_PM", "SUN_LUNCH", "SUN_PM"] as const;
/** People needed Monday to Friday, then Saturday day and night, then Sunday day and night. */
const NEED: Record<string, readonly number[]> = {
  kitchenlead: [0, 0, 1, 1, 1, 0, 1, 0, 1],
  expo: [1, 1, 0, 0, 0, 0, 0, 0, 0],
  prepcook: [2, 4, 4, 4, 4, 0, 4, 0, 0],
  garde: [1, 1, 1, 1, 1, 0, 1, 0, 1],
  flex: [0, 1, 1, 1, 1, 0, 1, 0, 0],
  oven: [1, 1, 1, 1, 1, 0, 1, 0, 1],
  pasta: [1, 1, 2, 2, 2, 0, 2, 0, 1],
  roast: [1, 1, 1, 1, 1, 0, 1, 0, 0],
  fry: [0, 1, 1, 1, 1, 0, 1, 0, 1],
  dish: [1, 2, 2, 2, 2, 1, 2, 1, 1],
};

/** Adds the kitchen to a budget. Lines already there stay as they are. */
export function withKitchen(t: LaborTemplate): LaborTemplate {
  const early = ([["SAT_LUNCH", 5, "Sat AM"], ["SUN_LUNCH", 6, "Sun AM"]] as const).filter(([id]) => !t.dayparts.some((d) => d.id === id)).map(([id, day, label]) => ({ id, day, label, hours: 6, start: "10:00" }));
  const has = (id: string) => t.lines.some((l) => l.roleId === id && Object.values(l.headcount).some((n) => n > 0));
  return {
    ...t,
    dayparts: [...t.dayparts, ...early].sort((a, b) => a.day - b.day || (a.start ?? "").localeCompare(b.start ?? "")),
    lines: [
      ...t.lines.filter((l) => !NEED[l.roleId] || has(l.roleId)),
      ...KITCHEN.filter((p) => !has(p.id)).map((p) => ({ roleId: p.id, rateCents: p.rateCents, headcount: Object.fromEntries(DAYS.map((d, i) => [d, NEED[p.id]![i]!]).filter(([, n]) => n)) as Record<string, number> })),
    ],
  };
}

const p = (name: string, roles: Record<string, number>, days = "0123456", maxWeeklyHours = 40): StaffMember => ({
  id: `sample-${name.toLowerCase().replace(/[^a-z]+/g, "")}`, name, active: true, maxWeeklyHours,
  roles: Object.entries(roles).map(([roleId, rateCents]) => ({ roleId, rateCents })), availableDays: [...days].map(Number) as Weekday[],
});
export const KITCHEN_TEAM: readonly StaffMember[] = [
  p("Victor E.", { kitchenlead: 2900 }, "23456"),
  p("Nina C.", { expo: 3000, garde: 2350 }),
  p("Elena B.", { prepcook: 2600 }, "012345"),
  p("Tomas J.", { prepcook: 2400 }, "012345"),
  p("Ruth A.", { prepcook: 2550 }, "12345"),
  p("Hugo W.", { prepcook: 2450 }, "12345"),
  p("Lila N.", { prepcook: 2500 }, "012345"),
  p("Pia L.", { garde: 2450 }),
  p("Gabe T.", { flex: 2700 }, "12345"),
  p("Dario R.", { oven: 2950 }),
  p("Owen P.", { oven: 2850, roast: 2650, fry: 2450 }),
  p("Iris V.", { roast: 2750 }, "012345"),
  p("Felix M.", { fry: 2550 }, "123456"),
  p("Bea S.", { pasta: 2800 }),
  p("Milo D.", { pasta: 2700 }, "123456"),
  p("Zoe H.", { pasta: 2600 }, "0123456", 32),
  p("Andre K.", { dish: 2200 }),
  p("Sofia L.", { dish: 2250 }, "123456"),
  p("Will C.", { dish: 2150 }, "0123456", 32),
  p("Noor E.", { dish: 2200 }, "3456", 24),
];
