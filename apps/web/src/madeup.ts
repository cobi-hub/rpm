import type { StaffMember } from "@rpm/core";
import { KITCHEN_TEAM } from "./kitchen.js";
import { SAMPLE_TEAM } from "./sample.js";

const NAMES = new Map([...SAMPLE_TEAM, ...KITCHEN_TEAM].map((p) => [p.id, p.name]));
/** Sample history is only ever for a made-up person. Once a real name is on the file, nothing about them is made up. */
export const isMadeUp = (p: Pick<StaffMember, "id" | "name">) => NAMES.get(p.id) === p.name;
