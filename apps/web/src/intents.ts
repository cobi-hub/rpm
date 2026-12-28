import type { StaffMember } from "@rpm/core";

export const SCREENS = ["home", "schedule", "team", "budget", "writeups", "import", "company", "payday", "inbox", "tonight", "hiring", "cases", "owner", "staffapp", "access", "rules", "retention", "timeliness", "log", "requests"] as const;
export type Screen = (typeof SCREENS)[number];

export type Intent =
  | { kind: "writeup"; name: string; people: StaffMember[]; details: string }
  | { kind: "go"; screen: Screen }
  | { kind: "add" }
  | { kind: "person"; person: StaffMember };

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z\s'-]/g, "").replace(/\s+/g, " ").trim();

/** One letter off counts as the same name: speech often hears "Jon" for "John". */
function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 3 || Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: string, n: number) => x.slice(i + n);
  return rest(a, 1) === rest(b, 1) || rest(a, 1) === rest(b, 0) || rest(a, 0) === rest(b, 1);
}

/** Best matches for a spoken name: the whole name, then the first name, then something one letter off. */
export function matchPeople(spoken: string, staff: readonly StaffMember[]): StaffMember[] {
  const want = plain(spoken);
  if (!want) return [];
  const team = staff.filter((p) => p.active);
  const first = (p: StaffMember) => plain(p.name).split(" ")[0]!;
  const tries: ((p: StaffMember) => boolean)[] = [
    (p) => plain(p.name) === want,
    (p) => want.includes(" ") && plain(p.name).startsWith(want),
    (p) => !want.includes(" ") && first(p) === want,
    (p) => !want.includes(" ") && plain(p.name).split(" ").slice(1).includes(want),
    (p) => !want.includes(" ") && near(first(p), want),
  ];
  for (const t of tries) {
    const hit = team.filter(t);
    if (hit.length) return hit;
  }
  return [];
}

const NOT_NAMES = new Set(["someone", "somebody", "an", "a", "the", "my", "one", "employee", "please", "for", "on", "because", "he", "she", "they", "was", "who"]);
const tidy = (s: string) => s.replace(/^[\s,.:;-]+|[\s,.!?]+$/g, "");
const title = (s: string) => s.replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());

function writeUp(text: string, staff: readonly StaffMember[]): Intent | null {
  if (/^\s*(how|what|when|why|who|should|can i|did|has|have|is|was)\b/i.test(text)) return null;
  const m = /\bwrit(?:e|ing)[\s-]*up\b(?:\s+(?:for|on|about))?\s*(.*)$/i.exec(text) ?? /\bwrite\s+((?:\S+\s+){1,3})up\b(.*)$/i.exec(text);
  if (!m) return null;
  const said = tidy(`${m[1]} ${m[2] ?? ""}`);
  const words = said.split(/\s+/).filter(Boolean);
  for (const n of [3, 2, 1]) {
    if (words.length < n) continue;
    const people = matchPeople(tidy(words.slice(0, n).join(" ")), staff);
    if (people.length) return { kind: "writeup", name: people.length === 1 ? people[0]!.name : title(tidy(words.slice(0, n).join(" "))), people, details: tidy(words.slice(n).join(" ")) };
  }
  if (!words.length || NOT_NAMES.has(plain(words[0]!))) return { kind: "writeup", name: "", people: [], details: "" };
  const stop = words.findIndex((w, i) => i > 0 && (/[,.;:]$/.test(words[i - 1]!) || NOT_NAMES.has(plain(w))));
  const nameWords = words.slice(0, stop > 0 ? stop : words.length <= 2 ? words.length : 1);
  return { kind: "writeup", name: title(tidy(nameWords.join(" "))), people: [], details: tidy(words.slice(nameWords.length).join(" ")) };
}

const GO: [RegExp, Screen][] = [
  [/\b(coverage|time[- ]off|availability|swap|shift) (change )?requests?\b|^(show |open |see )?(the |my )?requests$/, "requests"],
  [/\b(house|swap|swapping) rules?\b|\btoggles\b/, "rules"],
  [/\baccess\b|\bpermissions?\b/, "access"],
  [/\bimport\b|\bupload (my|the|our) (team|staff|roster)/, "import"],
  [/\bwrite[\s-]?ups\b/, "writeups"],
  [/\bcompany (details|info|information|settings)\b|\bein\b/, "company"],
  [/\b(positions|job titles|pay rates|hourly rates|roster)\b/, "team"],
  [/\b(staff|employee|team)('?s)? (app|phones?)\b/, "staffapp"],
  [/\binbox\b|\bto do list\b/, "inbox"],
  [/\b(hiring|candidates|applicants|onboarding)\b/, "hiring"],
  [/\b(hr cases?|investigations?)\b/, "cases"],
  [/\ball (my|the|our) (houses|restaurants)\b|\bowner'?s? (view|alerts)\b/, "owner"],
  [/^tonight$|\b(open|show|see|go to)( me)? tonight\b/, "tonight"],
  [/\b(tips?|payroll|payday|time ?clock|punches)\b|\bclose (the|this|last) week\b/, "payday"],
  [/\b(daily|shift|manager'?s?|nightly) (log|notes?|report)\b/, "log"],
  [/\bretention\b|\bturnover\b/, "retention"],
  [/\b(timeliness|punctuality|tardy|tardiness|on time)\b/, "timeliness"],
  [/\bbudget\b/, "budget"],
  [/\bschedul(e|ing)\b/, "schedule"],
  [/\b(team|staff|roster)\b/, "team"],
  [/\bhome\b/, "home"],
];

/**
 * The plain requests we can act on at once, with no wait for Claude: a write-up, or a short
 * "take me to" request. Anything longer or shaped like a question returns null and goes to Claude.
 */
export function readIntent(text: string, staff: readonly StaffMember[]): Intent | null {
  const w = writeUp(text, staff);
  if (w) return w;
  const t = plain(text);
  if (t.split(" ").length > 8 || /\b(how|what|why|who|when|which|fill|copy|did|does|is|are|cost|over)\b/.test(t)) return null;
  if (/\b(add|hire)\b.*\b(someone|somebody|person|employee|new hire)\b/.test(t)) return { kind: "add" };
  if (/\badd\b|\bhire\b/.test(t)) return null;
  const asked = /^(?:please )?(?:open|show|pull up|look up|find|see|go to)(?: me| up)? (.+?)(?:'?s)?(?: (?:whole |full )?(?:file|profile|info|page))?$/.exec(t)?.[1];
  const found = asked ? matchPeople(asked, staff) : [];
  if (found.length === 1) return { kind: "person", person: found[0]! };
  const go = GO.find(([re]) => re.test(t));
  return go && (/\b(go|open|show|take|see|manage|need|want|schedule|build|lets|import|upload|back|create|make|set|close)\b/.test(t) || t.split(" ").length <= 2) ? { kind: "go", screen: go[1] } : null;
}
