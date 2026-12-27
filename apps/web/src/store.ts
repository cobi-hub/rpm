import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * Where the app keeps its data. The screens only see `Store`, so moving to our own
 * API and Postgres later means writing one more implementation, not touching screens.
 */
export type Doc = Record<string, unknown>;
export type Docs = Record<string, Doc>;

export interface Store {
  kind: "shared" | "browser";
  /** `confirmed` is false for a saved copy the server has not vouched for yet. */
  watch(collection: string, next: (docs: Docs, confirmed: boolean) => void, fail: () => void): () => void;
  /** null deletes. */
  set(path: string, data: Doc | null): Promise<void>;
}

interface ClaudeDb {
  doc(path: string): { set(d: Doc): Promise<void>; delete(): Promise<void> };
  collection(path: string): {
    onSnapshot(
      next: (s: { docs: { id: string; data(): Doc | undefined }[]; metadata: { fromCache: boolean } }) => void,
      error: (e: { code: string }) => void,
    ): () => void;
  };
}
interface ClaudeHost {
  use?: (name: string) => Promise<unknown>;
  hot?: { snapshot?: (f: () => unknown) => void; ready?: (f: (d: unknown) => void) => void; data?: unknown };
}
export const host = (): ClaudeHost | undefined => (window as unknown as { claude?: ClaudeHost }).claude;

function sharedStore(db: ClaudeDb): Store {
  return {
    kind: "shared",
    watch: (collection, next, fail) =>
      db.collection(collection).onSnapshot(
        (s) => next(Object.fromEntries(s.docs.map((d) => [d.id, d.data() ?? {}])), !s.metadata.fromCache),
        fail,
      ),
    set: (path, data) => (data ? db.doc(path).set(data) : db.doc(path).delete()),
  };
}

const PREFIX = "rpm/";
function browserStore(): Store {
  const watchers = new Set<() => void>();
  const read = (collection: string): Docs => {
    const out: Docs = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)!;
        if (k.startsWith(`${PREFIX}${collection}/`)) out[k.slice(PREFIX.length + collection.length + 1)] = JSON.parse(localStorage.getItem(k)!) as Doc;
      }
    } catch {
      /* storage blocked: the app still runs, it just starts empty */
    }
    return out;
  };
  window.addEventListener("storage", () => watchers.forEach((w) => w()));
  return {
    kind: "browser",
    watch(collection, next) {
      const w = () => next(read(collection), true);
      watchers.add(w);
      w();
      return () => watchers.delete(w);
    },
    async set(path, data) {
      if (data) localStorage.setItem(PREFIX + path, JSON.stringify(data));
      else localStorage.removeItem(PREFIX + path);
      watchers.forEach((w) => w());
    },
  };
}

async function openStore(): Promise<Store> {
  const use = host()?.use;
  if (!use) return browserStore();
  const db = (await use("db").catch(() => null)) as ClaudeDb | null;
  return db ? sharedStore(db) : browserStore();
}

export type SaveState = "saved" | "saving" | "failed";

export interface Data {
  kind: Store["kind"] | null;
  /** Every collection has answered for real. Nothing may be saved before this. */
  ready: boolean;
  slow: boolean;
  lost: boolean;
  docs: Record<string, Docs>;
  saveState: SaveState;
  save: (path: string, data: Doc | null) => void;
  retry: () => void;
}

/** Live collections plus instant local edits. Writes to one document go one at a time, newest value wins. */
export function useData(collections: readonly string[]): Data {
  const [store, setStore] = useState<Store | null>(null);
  const [remote, setRemote] = useState<Record<string, Docs>>({});
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState<Record<string, Doc | null>>({});
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState(false);
  const [lost, setLost] = useState(false);
  const queue = useRef(new Map<string, Doc | null>());
  const busy = useRef(new Set<string>());
  const names = collections.join(",");

  useEffect(() => {
    let live = true;
    void openStore().then((s) => live && setStore(s));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 10_000);
    if (!store) return () => clearTimeout(timer);
    const waiting = new Set(names.split(","));
    const stops = names.split(",").map((c) =>
      store.watch(
        c,
        (docs, ok) => {
          setRemote((r) => ({ ...r, [c]: docs }));
          if (ok) {
            setConfirmed((v) => (v[c] ? v : { ...v, [c]: true }));
            waiting.delete(c);
            if (waiting.size === 0) {
              clearTimeout(timer);
              setSlow(false);
            }
          }
        },
        () => {
          clearTimeout(timer);
          setLost(true);
        },
      ),
    );
    return () => {
      clearTimeout(timer);
      stops.forEach((f) => f());
    };
  }, [store, names]);

  const drain = useCallback(
    async (path: string) => {
      if (!store || busy.current.has(path)) return;
      busy.current.add(path);
      try {
        while (queue.current.has(path)) {
          const data = queue.current.get(path)!;
          queue.current.delete(path);
          try {
            await store.set(path, data);
          } catch {
            await new Promise((r) => setTimeout(r, 600 + Math.random() * 600));
            try {
              await store.set(path, data);
            } catch {
              if (!queue.current.has(path)) queue.current.set(path, data);
              setFailed(true);
              return;
            }
          }
        }
        setPending(({ [path]: _done, ...rest }) => rest);
      } finally {
        busy.current.delete(path);
      }
    },
    [store],
  );

  const save = useCallback(
    (path: string, data: Doc | null) => {
      setPending((p) => ({ ...p, [path]: data }));
      queue.current.set(path, data);
      void drain(path);
    },
    [drain],
  );
  const retry = useCallback(() => {
    setFailed(false);
    for (const path of [...queue.current.keys()]) void drain(path);
  }, [drain]);

  const docs = useMemo(() => {
    const out: Record<string, Docs> = {};
    for (const c of names.split(",")) out[c] = { ...remote[c] };
    for (const [path, data] of Object.entries(pending)) {
      const [c, id] = path.split("/") as [string, string];
      if (data) out[c]![id] = data;
      else delete out[c]![id];
    }
    return out;
  }, [remote, pending, names]);

  return {
    kind: store?.kind ?? null,
    ready: !!store && names.split(",").every((c) => confirmed[c]),
    slow,
    lost,
    docs,
    saveState: failed ? "failed" : Object.keys(pending).length ? "saving" : "saved",
    save,
    retry,
  };
}
