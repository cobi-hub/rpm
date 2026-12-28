import type { StaffMember } from "@rpm/core";
import { isManager } from "./leave.js";
import { roleName } from "./model.js";
import type { PersonFile } from "./Person.js";
import type { Screen } from "./intents.js";

/**
 * Who sees and does what. Each level starts with sensible answers and every one is a tick box.
 * To add a level or a permission, add it here: the screen, menu and inbox follow.
 */
export const LEVELS = ["owner", "hr", "gm", "manager", "employee"] as const;
export type Level = (typeof LEVELS)[number];
const LEVEL_NAMES: Record<Level, string> = { owner: "Owner", hr: "HR", gm: "General manager", manager: "Manager", employee: "Employee" };
/** For the middle of a sentence. */
const LEVEL_WORDS: Record<Level, string> = { owner: "the owner", hr: "HR", gm: "the general manager", manager: "a manager", employee: "an employee" };

export type Permission = "schedule" | "budget" | "sales" | "people" | "insights" | "seePay" | "changePay" | "gmPay" | "payroll" | "writeups" | "hiring" | "cases" | "company" | "houseRules" | "overLimit" | "bothSides" | "otherSide";
interface Box<Id extends string> { id: Id; group: string; label: string; note?: string; needs?: Permission; on: readonly Level[]; /** Levels that may never have it. */ never?: readonly Level[]; /** Levels that always have it, so there is no box to tick. */ always?: readonly Level[] }

export const PERMISSIONS: readonly Box<Permission>[] = [
  { id: "schedule", group: "Schedule and budget", label: "Build and set the schedule", on: ["owner", "gm", "manager"] },
  { id: "bothSides", group: "Schedule and budget", label: "See front and back of house", note: "Unticked, a chef sees only the back and a floor manager only the front.", on: ["manager"], always: ["owner", "hr", "gm"] },
  { id: "otherSide", group: "Schedule and budget", label: "Change the other side's schedule", note: "For a chef, that's front of house.", needs: "bothSides", on: [], always: ["owner", "hr", "gm"] },
  { id: "houseRules", group: "Schedule and budget", label: "Set the house rules", note: "Shift swaps, deadlines and rest between shifts.", on: ["owner", "gm"] },
  { id: "overLimit", group: "Schedule and budget", label: "Go past the budget and overtime limits", note: "Everyone else has to ask first.", needs: "schedule", on: ["owner"] },
  { id: "budget", group: "Schedule and budget", label: "Change the budget", needs: "seePay", on: ["owner", "gm"] },
  { id: "sales", group: "Schedule and budget", label: "See sales and reservations", note: "Shown under the days on the schedule.", needs: "schedule", on: ["owner", "gm", "manager"] },
  { id: "people", group: "Team", label: "Add people and edit their details", on: ["owner", "hr", "gm"] },
  { id: "insights", group: "Team", label: "See retention and timeliness", on: ["owner", "hr", "gm", "manager"] },
  { id: "writeups", group: "Team", label: "Write people up", on: ["owner", "hr", "gm", "manager"] },
  { id: "hiring", group: "Team", label: "Hiring and new hire paperwork", on: ["owner", "hr", "gm"] },
  { id: "cases", group: "Team", label: "HR cases and complaints", note: "A complaint can be about a manager, so choose carefully.", on: ["owner", "hr"] },
  { id: "seePay", group: "Pay", label: "See what everyone is paid", on: ["owner", "hr", "gm"] },
  { id: "payroll", group: "Pay", label: "Fix hours, tips and payroll", needs: "seePay", on: ["owner", "gm"] },
  { id: "changePay", group: "Pay", label: "Give raises and change pay", note: "Never their own.", needs: "seePay", on: ["owner", "gm"] },
  { id: "gmPay", group: "Pay", label: "Change the general manager's pay", needs: "seePay", on: ["owner"], never: ["gm", "manager"] },
  { id: "company", group: "Company", label: "Company details and all restaurants", on: ["owner"] },
];

export type Topic = "inSchedule" | "inPayroll" | "inRaises" | "inGmPay" | "inWriteups" | "inPaperwork" | "inCases" | "inBusiness";
/** What lands in their inbox. Being allowed to do something doesn't mean wanting to be asked about it. */
export const TOPICS: readonly (Box<Topic> & { needs: Permission })[] = [
  { id: "inSchedule", group: "In their inbox", label: "Call-outs, swaps and open shifts", needs: "schedule", on: ["gm", "manager"] },
  { id: "inPayroll", group: "In their inbox", label: "Payroll and tip problems", needs: "payroll", on: ["gm"] },
  { id: "inRaises", group: "In their inbox", label: "Raises to approve", needs: "changePay", on: ["gm"] },
  { id: "inGmPay", group: "In their inbox", label: "The general manager's own pay", needs: "gmPay", on: ["owner"], never: ["gm", "manager"] },
  { id: "inWriteups", group: "In their inbox", label: "Write-ups waiting for something", needs: "writeups", on: ["hr", "gm"] },
  { id: "inPaperwork", group: "In their inbox", label: "New hire paperwork and expiring cards", needs: "hiring", on: ["hr"] },
  { id: "inCases", group: "In their inbox", label: "HR cases and complaints", needs: "cases", on: ["hr"] },
  { id: "inBusiness", group: "In their inbox", label: "Going over budget, across all restaurants", needs: "company", on: ["owner"] },
];

export type Key = Permission | Topic;
const BOXES: readonly Box<Key>[] = [...PERMISSIONS, ...TOPICS];
/** Only what differs from the starting answers is saved, so a new permission starts sensibly everywhere. */
export type Rules = Partial<Record<Level, Partial<Record<Key, boolean>>>> & { /** Who runs the restaurant where there is no general manager. A chef gets everything one would. "none": it goes to the owner. */ lead?: "chef" | "none" };
/** Calls the general manager what this restaurant calls them. */
export const said = (rules: Rules, text: string) => (rules.lead === "chef" ? text.replace(/General manager/g, "Chef").replace(/general manager/g, "chef") : text);
export const levelName = (rules: Rules, l: Level) => said(rules, LEVEL_NAMES[l]);
export const levelWords = (rules: Rules, l: Level) => said(rules, LEVEL_WORDS[l]);
export const levelsHere = (rules: Rules) => LEVELS.filter((l) => l !== "gm" || rules.lead !== "none");

const box = (k: Key) => BOXES.find((b) => b.id === k)!;
export const offered = (level: Level) => BOXES.filter((b) => !b.never?.includes(level) && !b.always?.includes(level));

export function can(rules: Rules, level: Level, key: Key): boolean {
  const b = box(key);
  if (level === "employee" || b.never?.includes(level)) return false;
  if (b.always?.includes(level)) return true;
  if (b.needs && !can(rules, level, b.needs)) return false;
  if (level === "owner" && rules.lead === "none" && TOPICS.some((t) => t.id === key) && can(rules, "gm", key)) return true;
  return rules[level]?.[key] ?? b.on.includes(level);
}

/** Ticking something ticks what it depends on. Unticking leaves the rest as it was, but switched off. */
export function setBox(rules: Rules, level: Level, key: Key, on: boolean): Rules {
  const mine = { ...rules[level], [key]: on };
  for (let need = on ? box(key).needs : undefined; need; need = box(need).needs) mine[need] = true;
  return { ...rules, [level]: mine };
}

/** Things nobody would be able to do, so they can be pointed out. */
export const nobody = (rules: Rules) => PERMISSIONS.filter((p) => !levelsHere(rules).some((l) => can(rules, l, p.id)));

const fromNames = (names: readonly string[]): Level | null =>
  names.some((n) => /\bowner\b/i.test(n)) ? "owner" : names.some((n) => /\bgeneral manager\b|\bgm\b/i.test(n)) ? "gm" : names.some((n) => /\bhr\b|human resources/i.test(n)) ? "hr" : null;
/** Set by the owner, or read from their position until then. */
export const levelOf = (rules: Rules, p: PersonFile, names: readonly string[] = p.roles.map((r: StaffMember["roles"][number]) => roleName(r.roleId))): Level =>
  p.level ?? (rules.lead === "chef" && names.some((n) => /\bchef\b/i.test(n) && !/\b(sous|partie)\b/i.test(n)) ? "gm" : null) ?? fromNames(names) ?? (isManager(p, names) ? "manager" : "employee");

/** Nobody but an owner can touch the pay of someone at their own level, which covers their own. */
export function canSetPay(rules: Rules, by: Level, target: Level): boolean {
  if (by === "owner") return target === "gm" ? can(rules, by, "gmPay") : can(rules, by, "changePay");
  if (target === by || target === "owner" || target === "hr") return false;
  return can(rules, by, target === "gm" ? "gmPay" : "changePay");
}
export const whoSetsPay = (rules: Rules, target: Level) => levelsHere(rules).filter((l) => canSetPay(rules, l, target)).map((l) => levelWords(rules, l)).join(" or ") || "nobody right now";

const SCREEN_NEEDS: Partial<Record<Screen, Permission>> = { schedule: "schedule", tonight: "schedule", budget: "budget", import: "people", writeups: "writeups", hiring: "hiring", cases: "cases", payday: "payroll", retention: "insights", timeliness: "insights", log: "schedule", requests: "schedule", company: "company", owner: "company", rules: "houseRules" };
export function canOpen(rules: Rules, level: Level, screen: Screen): boolean {
  if (level === "employee") return screen === "staffapp";
  // Only an owner decides who gets in, so nobody can give themselves more.
  if (screen === "access") return level === "owner";
  const need = SCREEN_NEEDS[screen];
  return !need || can(rules, level, need);
}
