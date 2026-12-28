import type { LocalDate } from "@rpm/core";
import { roleName } from "../positions.js";
import { en } from "./en.js";
import { es } from "./es.js";

/**
 * Every word staff read, one file for each language. To add one: copy en.ts, translate it, and list it here.
 * The screens don't change, and TypeScript says which words are still missing.
 */
export type Words = typeof en;
export const WORDS = { en, es } satisfies Record<string, Words>;
export type Lang = keyof typeof WORDS;
export const LANGS = Object.keys(WORDS) as Lang[];

const day = (d: LocalDate) => new Date(`${d}T12:00:00Z`);
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Thursday, January 7" / "Jueves, 7 de enero" */
export const sayDate = (l: Lang, d: LocalDate) => upper(new Intl.DateTimeFormat(WORDS[l].locale, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(day(d)));
export const sayDay = (l: Lang, d: LocalDate, how: "long" | "short" = "short") => upper(new Intl.DateTimeFormat(WORDS[l].locale, { weekday: how, timeZone: "UTC" }).format(day(d)).replace(".", ""));
export const sayTime = (t: string) => { const [h, m] = t.slice(-5).split(":").map(Number) as [number, number]; return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
export const jobName = (l: Lang, roleId: string) => (WORDS[l].jobs as Record<string, string>)[roleId] ?? roleName(roleId);
