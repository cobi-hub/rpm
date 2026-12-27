import { useEffect, useState } from "react";
import { host } from "./store.js";

/** The parts of the page's "ask Claude" function that we use. It runs on the signed-in person's own Claude account. */
export interface Tool {
  name: string;
  description: string;
  inputSchema?: { type: "object"; properties?: Record<string, unknown>; required?: string[] };
  execute(input: Record<string, unknown>): unknown;
}
type Input = string | { role: "user" | "assistant"; content: string }[];
interface Options {
  onText?: (u: { text: string }) => void;
  signal?: AbortSignal;
  tools?: Tool[];
  images?: Blob[];
  cache?: boolean;
}
interface Sample {
  (input: Input, options?: Options): Promise<{ text: string; truncated: boolean }>;
  json(input: Input, options?: Options): Promise<unknown>;
  limits(): Promise<{ images?: { maxCount: number }; tools?: { maxCount: number } }>;
}
export interface Claude {
  ask: Sample;
  images: number;
  tools: boolean;
}

/** null until known, and wherever Claude isn't available: hide the feature. */
export function useClaude(): Claude | null {
  const [claude, setClaude] = useState<Claude | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      const ask = (await host()?.use?.("sample").catch(() => null)) as Sample | null | undefined;
      if (!ask) return;
      const limits = await ask.limits().catch(() => null);
      if (live) setClaude({ ask, images: limits?.images?.maxCount ?? 0, tools: !!limits?.tools });
    })();
    return () => {
      live = false;
    };
  }, []);
  return claude;
}

export function whyNot(e: unknown): string {
  const { code, reason } = (e ?? {}) as { code?: string; reason?: string };
  switch (code) {
    case "not_granted": case "sampling_disabled": case "not_declared": case "capability_disabled":
      return "Claude isn't allowed in this app for your account. Reload and choose Allow to turn it on.";
    case "rate_limited":
      return reason === "usage_limit" ? "You've reached your Claude usage limit for now. Try again later." : "That was a lot at once. Wait a moment, then try again.";
    case "session_expired":
      return "Sign in to Claude again, then retry.";
    case "image_rejected":
      return "That picture couldn't be read. Try a sharper photo or a different file.";
    default:
      return "Claude didn't answer that time. Try again.";
  }
}
