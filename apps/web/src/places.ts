import { useEffect, useMemo, useState } from "react";
import { host } from "./store.js";
import type { Company, PlaceId } from "./model.js";

/** City of Los Angeles neighborhoods that mail is addressed to by name. The city's minimum wage applies in all of them. */
const LA_CITY = new Set([
  "los angeles", "hollywood", "north hollywood", "west hollywood hills", "venice", "playa del rey", "playa vista", "pacific palisades", "brentwood", "westwood", "encino", "tarzana", "reseda", "northridge",
  "sherman oaks", "studio city", "van nuys", "valley village", "valley glen", "woodland hills", "canoga park", "winnetka", "west hills", "chatsworth", "granada hills", "mission hills", "north hills", "panorama city",
  "pacoima", "sylmar", "sun valley", "sunland", "tujunga", "lake view terrace", "arleta", "eagle rock", "san pedro", "wilmington", "harbor city",
]);
/** Putnam County shares the 105 ZIP prefix with Westchester but not its minimum wage. */
const PUTNAM = new Set(["10509", "10512", "10516", "10524", "10537", "10541", "10542", "10579"]);

/** The address alone says which wage rules apply. null until it has at least a street, a city and a state. */
export function placeOf(address: string): PlaceId | null {
  const m = /^(.*\S)\s*,\s*([^,]+?)\s*,?\s+([A-Za-z]{2})\.?(?:\s+(\d{5})(?:-\d{4})?)?(?:\s*,\s*(?:USA?|United States))?\s*$/.exec(address.trim());
  if (!m || !/\d/.test(m[1]!)) return null;
  const city = m[2]!.toLowerCase();
  const state = m[3]!.toUpperCase();
  const zip = m[4] ?? "";
  if (!STATES.has(state)) return null;
  if (state === "CA") return LA_CITY.has(city) ? "la" : "ca";
  if (state !== "NY") return "us";
  if (zip) return /^(10[0-8]|11[0-9])/.test(zip) && !PUTNAM.has(zip) ? "nyc" : "ny";
  return /^(new york( city)?|manhattan|brooklyn|bronx|the bronx|queens|staten island|long island city|astoria|flushing)$/.test(city) ? "nyc" : "ny";
}
const STATES = new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR".split(" "));

/**
 * How often staff must be paid. Weekly is preset everywhere: New York requires it for manual workers, which generally
 * includes restaurant staff (Labor Law 191), and it always satisfies California's twice a month (Labor Code 204).
 */
export function payWarning(place: PlaceId | null, every: Company["payEvery"]): string | null {
  if (every === "week" || !place) return null;
  if (place === "nyc" || place === "ny") return "New York generally requires restaurant staff to be paid every week.";
  if (place === "us") return "Check that your state allows this.";
  return null;
}

export interface Found {
  name: string;
  address: string;
}
interface Mcp {
  callTool(server: string, tool: string, args: unknown, options?: { signal?: AbortSignal }): Promise<unknown>;
}
export type Lookup = (query: string, signal: AbortSignal) => Promise<Found[]>;

/** The reply is nested, and may arrive as text: find the list of results wherever it is. */
export function readFound(reply: unknown): Found[] {
  const seen = (x: unknown, depth: number): Found[] => {
    if (depth > 8) return [];
    if (typeof x === "string") {
      if (!/^\s*[[{]/.test(x)) return [];
      try { return seen(JSON.parse(x), depth + 1); } catch { return []; }
    }
    if (typeof x !== "object" || x === null) return [];
    const list = (x as { results?: unknown }).results;
    if (Array.isArray(list)) {
      return list.flatMap((r: { name?: unknown; address?: unknown } | null) =>
        typeof r?.address === "string" && placeOf(r.address) ? [{ name: typeof r.name === "string" ? r.name.slice(0, 120) : "", address: r.address.slice(0, 200) }] : []).slice(0, 4);
    }
    for (const v of Object.values(x)) {
      const got = seen(v, depth + 1);
      if (got.length) return got;
    }
    return [];
  };
  return seen(reply, 0);
}

/** Map search by restaurant name or address. null where the page has no connection to run it. */
export function useLookup(): Lookup | null {
  const [mcp, setMcp] = useState<Mcp | null>(null);
  useEffect(() => {
    let live = true;
    void host()?.use?.("mcp").then((m) => live && setMcp(() => m as Mcp | null), () => {});
    return () => { live = false; };
  }, []);
  return useMemo(() => mcp && (async (query, signal) => readFound(await mcp.callTool("Firecrawl", "alexandria_library_read", {
    objective: "Find the street address of a restaurant from its name or a partial address",
    calls: [{ provider: "firecrawl-maps", capability: "businesses/search", options: { query, country: "us", limit: 4, include_opening_hours: false } }],
  }, { signal }))), [mcp]);
}
