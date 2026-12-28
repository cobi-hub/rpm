import { useCallback, useEffect, useRef, useState } from "react";
import { host } from "./store.js";

/** Claude's own listening and speaking where the page has them, the browser's otherwise. */
interface Dictation {
  start(): Promise<void>;
  stop(): Promise<void>;
  onPartial(f: (e: { text: string }) => void): () => void;
  onFinal(f: (e: { text: string }) => void): () => void;
  onState(f: (e: { state: string; reason?: string }) => void): () => void;
}
interface Tts {
  speak(text: string, o?: { language?: string }): Promise<unknown>;
  stop(): Promise<void>;
  onState(f: (e: { state: string }) => void): () => void;
}
interface Recognition {
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
const browserEar = (): (new () => Recognition) | undefined => {
  const w = window as unknown as Record<string, new () => Recognition>;
  return w["SpeechRecognition"] ?? w["webkitSpeechRecognition"];
};

/** One of the page's own abilities, or null where it doesn't have it. */
function get<T>(name: string): Promise<T | null> {
  const use = host()?.use;
  return (use ? use(name).catch(() => null) : Promise.resolve(null)) as Promise<T | null>;
}

/** Quiet this long after the last word means the person has finished. */
const PAUSE_MS = 1600;
const NOTHING_SAID_MS = 9000;
const NO_VOICE = "Voice isn't available here. Type instead, or tap the mic on your keyboard.";
const QUIET_KEY = "rpm-quiet";

export interface Voice {
  /** null while finding out. */
  canListen: boolean | null;
  listening: boolean;
  /** The words so far. */
  heard: string;
  speaking: boolean;
  quiet: boolean;
  note: string | null;
  /** Must be called straight from a tap. */
  listen: () => void;
  finish: () => void;
  say: (text: string) => void;
  hush: () => void;
  setQuiet: (q: boolean) => void;
}

export function useVoice(onHeard: (text: string) => void): Voice {
  const [canListen, setCanListen] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [quiet, setQuietState] = useState(() => {
    try { return localStorage.getItem(QUIET_KEY) === "1"; } catch { return false; }
  });
  const dictation = useRef<Dictation | null>(null);
  const tts = useRef<Tts | null>(null);
  const ear = useRef<Recognition | null>(null);
  const words = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const done = useRef(onHeard);
  done.current = onHeard;

  const finish = useCallback(() => {
    clearTimeout(timer.current);
    if (ear.current) ear.current.stop();
    else void dictation.current?.stop().catch(() => {});
  }, []);
  const wait = useCallback((ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(finish, ms);
  }, [finish]);
  const ended = useCallback((send: boolean) => {
    clearTimeout(timer.current);
    setListening(false);
    const text = words.current.trim();
    words.current = "";
    setHeard("");
    if (send && text) done.current(text);
  }, []);

  useEffect(() => {
    let live = true;
    const offs: (() => void)[] = [];
    void get<Dictation>("dictation").then((d) => {
      if (!live) return;
      dictation.current = d;
      setCanListen(!!d || !!browserEar());
      if (!d) return;
      offs.push(
        d.onPartial(({ text }) => {
          if (!text) return;
          setHeard((words.current + " " + text).trim());
          wait(PAUSE_MS);
        }),
        d.onFinal(({ text }) => {
          words.current += text;
          setHeard(words.current.trim());
          wait(PAUSE_MS);
        }),
        d.onState(({ state, reason }) => {
          if (state === "listening") wait(NOTHING_SAID_MS);
          if (state === "idle") {
            ended(reason === "stopped" || reason === "viewer_stopped");
            if (reason === "unavailable") setCanListen(false);
          }
        }),
      );
    });
    void get<Tts>("tts").then((t) => {
      if (!live) return;
      tts.current = t;
      if (t) offs.push(t.onState(({ state }) => setSpeaking(state !== "idle")));
    });
    return () => {
      live = false;
      clearTimeout(timer.current);
      offs.forEach((f) => f());
    };
  }, [ended, wait]);

  const hush = useCallback(() => {
    void tts.current?.stop().catch(() => {});
    if (!tts.current) window.speechSynthesis?.cancel();
    setSpeaking(false);
  }, []);

  const listen = useCallback(() => {
    setNote(null);
    words.current = "";
    setHeard("");
    const d = dictation.current;
    if (d) {
      // Nothing may be awaited before start(): it has to come straight from the tap.
      const starting = d.start();
      setListening(true);
      hush();
      starting.catch((e: { code?: string }) => {
        setListening(false);
        if (e.code === "stopped" || e.code === "dismissed") return;
        if (e.code === "not_granted" || e.code === "unavailable") {
          setCanListen(false);
          setNote(NO_VOICE);
        } else setNote("The microphone didn't start. Tap to try again.");
      });
      return;
    }
    hush();
    const Ear = browserEar();
    if (!Ear) {
      setNote(NO_VOICE);
      return;
    }
    const r = new Ear();
    ear.current = r;
    r.interimResults = true;
    r.lang = navigator.language || "en-US";
    let refused = false;
    r.onresult = (e) => {
      words.current = Array.from(e.results, (x) => x[0]!.transcript).join("");
      setHeard(words.current.trim());
      wait(PAUSE_MS);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
        refused = true;
        setCanListen(false);
        setNote(NO_VOICE);
      }
    };
    r.onend = () => {
      ear.current = null;
      ended(!refused);
    };
    try {
      r.start();
      setListening(true);
      wait(NOTHING_SAID_MS);
    } catch {
      ear.current = null;
      setNote("The microphone didn't start. Tap to try again.");
    }
  }, [ended, hush, wait]);

  const say = useCallback((text: string) => {
    if (quiet) return;
    if (tts.current) {
      void tts.current.speak(text.slice(0, 1900), { language: "en" }).catch(() => {});
      return;
    }
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.onstart = () => setSpeaking(true);
    u.onend = u.onerror = () => setSpeaking(false);
    synth.speak(u);
  }, [quiet]);

  const setQuiet = useCallback((q: boolean) => {
    setQuietState(q);
    try { localStorage.setItem(QUIET_KEY, q ? "1" : "0"); } catch { /* only a preference */ }
    if (q) hush();
  }, [hush]);

  return { canListen, listening, heard, speaking, quiet, note, listen, finish, say, hush, setQuiet };
}

/** Reads one screen aloud in the language of whoever is holding the phone or iPad. Nothing plays until they ask. */
export function useReader(language: string) {
  const tts = useRef<Tts | null>(null);
  const [reading, setReading] = useState(false);
  const stop = useCallback(() => {
    void tts.current?.stop().catch(() => {});
    if (!tts.current) window.speechSynthesis?.cancel();
    setReading(false);
  }, []);
  useEffect(() => {
    let live = true;
    let off: (() => void) | undefined;
    void get<Tts>("tts").then((t) => {
      if (!live) return;
      tts.current = t;
      off = t?.onState(({ state }) => setReading(state !== "idle"));
    });
    return () => { live = false; off?.(); stop(); };
  }, [stop]);
  const read = (text: string) => {
    if (reading) return stop();
    if (tts.current) return void tts.current.speak(text.slice(0, 1900), { language }).catch(() => setReading(false));
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = language === "es" ? "es-US" : language;
    u.onstart = () => setReading(true);
    u.onend = u.onerror = () => setReading(false);
    synth.speak(u);
  };
  return { reading, read, stop };
}
