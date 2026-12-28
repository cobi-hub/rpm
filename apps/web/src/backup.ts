import { useEffect, useState } from "react";
import { host } from "./store.js";

/** Something that backs up a write-up: a stored file, a link to one kept elsewhere, or made-up footage while no cameras are connected. */
export type Backup = { id: string; at: string; name: string } & ({ kind: "file"; asset: string; type: string } | { kind: "link"; url: string } | { kind: "sample"; camera: number; stamp: string });
/** Without the parts every item gets when it is added. */
export type NewBackup = Backup extends infer B ? (B extends Backup ? Omit<B, "id" | "at"> : never) : never;
/** Where and when to look on the cameras. */
export interface CameraNote {
  time: string;
  where: string;
}

interface Assets {
  upload(blob: Blob, o?: { type?: string }): Promise<{ id: string; contentType: string }>;
}
/** null until known, and wherever files can't be stored: only links are offered then. */
export function useAssets(): Assets | null {
  const [assets, setAssets] = useState<Assets | null>(null);
  useEffect(() => {
    let live = true;
    void host()?.use?.("assets").then((a) => live && setAssets(() => a as Assets | null), () => {});
    return () => { live = false; };
  }, []);
  return assets;
}

/** Only web links, and never one that runs code. */
export function webLink(text: string): string | null {
  const t = text.trim();
  if (!t || /\s/.test(t)) return null;
  try {
    const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(t) ? t : `https://${t}`);
    return u.protocol === "https:" && u.hostname.includes(".") ? u.href : null;
  } catch {
    return null;
  }
}
export const assetUrl = (id: string) => (/^[\w-]+$/.test(id) ? `/_blob/${id}` : "");

const MAX = 32 * 1024 * 1024;
export async function store(assets: Assets, file: File): Promise<{ asset: string; type: string }> {
  let blob: Blob = file;
  // Phone photos are far bigger than anyone needs here.
  if (file.type.startsWith("image/")) blob = await shrink(file).catch(() => { throw new Error("That picture couldn't be opened. Use a JPG or PNG."); });
  else if (!["application/pdf", "video/mp4", "video/webm"].includes(file.type)) throw new Error("Use a photo, a PDF or an MP4 video. For anything else, add a link.");
  if (blob.size > MAX) throw new Error("That file is over 32 MB. Add a link to it instead.");
  try {
    const r = await assets.upload(blob, { type: blob.type });
    return { asset: r.id, type: r.contentType };
  } catch (e) {
    throw new Error((e as { code?: string })?.code === "quota_or_state" ? "There's no room left for files. Add a link instead." : "That file didn't save. Try again.");
  }
}
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no()), "image/jpeg", 0.85));
  } finally {
    URL.revokeObjectURL(url);
  }
}
