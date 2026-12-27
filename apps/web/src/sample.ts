import type { StaffMember, Weekday } from "@rpm/core";

/** Made-up people so the app opens with something to click. Replace them on the Team screen. */
const p = (name: string, roles: string, days: string, maxWeeklyHours = 40, rateCents?: number): StaffMember => ({
  id: `sample-${name.toLowerCase().replace(/[^a-z]+/g, "")}`,
  name,
  roles: roles.split(" ").map((roleId) => (rateCents === undefined ? { roleId } : { roleId, rateCents })),
  availableDays: [...days].map(Number) as Weekday[],
  maxWeeklyHours,
  active: true,
});

export const SAMPLE_TEAM: StaffMember[] = [
  p("Mia F.", "host", "01234", 32),
  p("Jen A.", "host", "023456", 32),
  p("Lee M.", "bartender", "0123456"),
  p("Cam V.", "bartender", "12345"),
  p("Ivy N.", "bartender captain", "0123456", 32),
  p("Marco T.", "bartender", "3456", 32),
  p("Ana R.", "captain", "0123456"),
  p("Theo K.", "captain", "013456"),
  p("Sam L.", "captain", "123456"),
  p("Dev N.", "captain somm", "0123456"),
  p("Nora B.", "captain", "02345"),
  p("Luis G.", "captain", "123456", 32),
  p("Priya S.", "captain", "012456", 32),
  p("Kai S.", "asst runner", "0123456"),
  p("Carla M.", "asst", "0123456", 32),
  p("Jonah W.", "asst", "123456"),
  p("Mei C.", "asst host", "0123456"),
  p("Omar H.", "asst", "023456", 32),
  p("Tess D.", "asst", "3456", 24),
  p("Rosa P.", "runner", "0123456"),
  p("Eli T.", "runner polisher", "123456"),
  p("Jordan K.", "runner", "12345", 32),
  p("Diego F.", "runner", "3456", 24),
  p("Ben O.", "polisher", "12345"),
  p("Paul D.", "somm", "12345", 40, 2400),
  p("Hana Y.", "somm captain", "345", 24, 2400),
];
