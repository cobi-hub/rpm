import type { LocalDate } from "@rpm/core";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { newId } from "./App.js";
import { assetUrl, store, useAssets, webLink, type Backup, type CameraNote, type NewBackup } from "./backup.js";
import { AREAS, camerasFor } from "./cameras.js";
import { CameraStill } from "./CameraStill.js";
import { clock, shortDate } from "./model.js";
import { signedAt } from "./signature.js";
import { FilePick, Icon, Panel } from "./ui.js";

const needsFootage = (c: CameraNote | undefined, list: readonly Backup[]) => !!c && !list.some((b) => b.kind === "link" || (b.kind === "file" && b.type.startsWith("video/")));

/** Photos, files, links and where to look on the cameras. Once someone has signed, things can be added but not taken away. */
export function BackupBox({ list, camera, date, because, signed, onList, onCamera }: {
  list: readonly Backup[]; camera: CameraNote | undefined; date: LocalDate; because?: string; signed: string | undefined; onList: (l: Backup[], label: string) => void; onCamera?: (c: CameraNote | undefined) => void;
}) {
  const assets = useAssets();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [open, setOpen] = useState<Extract<Backup, { kind: "sample" }> | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const now = useRef({ list, onList });
  now.current = { list, onList };
  const put = (b: NewBackup) => now.current.onList([...now.current.list, { ...b, id: newId(), at: new Date().toISOString() } as Backup], `${b.name} added`);
  const pick = (f: File) => {
    if (!assets) return;
    setBusy(true);
    setProblem("");
    store(assets, f).then((s) => put({ kind: "file", name: f.name.slice(0, 80) || "Photo", ...s }), (e: Error) => setProblem(e.message)).finally(() => setBusy(false));
  };
  const addLink = () => {
    const url = webLink(link ?? "");
    if (!url) { setProblem("That doesn't look like a web link."); return; }
    setProblem("");
    put({ kind: "link", name: new URL(url).hostname.replace(/^www\./, ""), url });
    setLink(null);
  };
  const stamp = camera?.time ? `${date ? `${shortDate(date)}, ` : ""}${clock(camera.time)}` : "";
  const cameras = camera && <Cameras {...{ camera, stamp, list }} attach={(n) => put({ kind: "sample", name: `Camera ${n}, ${camera.where.toLowerCase()}`, camera: n, stamp })} />;
  return (
    <div className="backup">
      {list.length > 0 && <ul className="lines">{list.map((b) => {
        const remove = !signed && <button type="button" className="remove" aria-label={`Remove ${b.name}`} onClick={() => onList(list.filter((x) => x.id !== b.id), `${b.name} removed`)}><Icon name="close" /></button>;
        const late = signed && b.at > signed && `, added after signing, ${signedAt(b.at)}`;
        if (b.kind === "sample") return (
          <li key={b.id}>
            <button type="button" className="still" onClick={() => setOpen(b)}><CameraStill camera={b.camera} stamp={b.stamp} /><span><b>{b.name}</b><small>Sample footage, {b.stamp}{late}</small></span></button>
            {remove}
          </li>
        );
        const href = b.kind === "file" ? assetUrl(b.asset) : webLink(b.url) ?? "";
        return (
          <li key={b.id}>
            {b.kind === "file" && b.type.startsWith("image/") && <img src={href} alt="" />}
            <span><a href={href} target="_blank" rel="noreferrer"><b>{b.name}</b></a><small>{b.kind === "link" ? "Link" : b.type.startsWith("video/") ? "Video" : b.type.startsWith("image/") ? "Photo" : "PDF"}{late}</small></span>
            {remove}
          </li>
        );
      })}</ul>}
      {assets && <FilePick label="Add a photo or file" hint="Photo, PDF or MP4 video" accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4,video/webm" busy={busy} busyLabel="Saving…" onFile={pick} />}
      {link === null ? <button type="button" className="link" onClick={() => setLink("")}>Add a link</button> : (
        <div className="linkrow">
          <input aria-label="Link" inputMode="url" autoComplete="off" autoFocus placeholder="Paste a link" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLink(); } }} />
          <button type="button" className="secondary" onClick={addLink}>Add</button>
        </div>
      )}
      {problem && <small className="bad" role="alert">{problem}</small>}
      {onCamera ? (
        <div className="camera">
          <label className="tick"><input type="checkbox" checked={!!camera} onChange={() => onCamera(camera ? undefined : { time: "", where: "" })} />A camera may have caught this</label>
          {camera && <>
            <div className="pair">
              <label className="field">About what time<input type="time" value={camera.time} onChange={(e) => onCamera({ ...camera, time: e.target.value })} /></label>
              <label className="field">Where
                <select value={camera.where} onChange={(e) => onCamera({ ...camera, where: e.target.value })}>
                  {!camera.where && <option value="">Choose</option>}
                  {AREAS.map((a) => <option key={a.name}>{a.name}</option>)}
                </select>
              </label>
            </div>
            {because && <small>{because}</small>}
            {cameras}
          </>}
        </div>
      ) : camera && <div className="camera">
        {needsFootage(camera, list) && <p className="note warn">Real camera footage still to save{stamp && `, around ${stamp}`}{camera.where && `, ${camera.where.toLowerCase()}`}.</p>}
        {cameras}
      </div>}
      {open && createPortal(
        <Panel title={open.name} sub={`Sample footage, ${open.stamp}`} onClose={() => setOpen(null)}>
          <CameraStill camera={open.camera} stamp={open.stamp} />
          <p>This picture is made up. Once your camera system is connected, the real footage from this camera and time opens here.</p>
        </Panel>, document.body)}
    </div>
  );
}

/** The cameras that cover where it happened, each with a still from about then. */
function Cameras({ camera, stamp, list, attach }: { camera: CameraNote; stamp: string; list: readonly Backup[]; attach: (n: number) => void }) {
  const all = camerasFor(camera.where);
  const left = all.filter((n) => !list.some((b) => b.kind === "sample" && b.camera === n && b.stamp === stamp));
  if (!all.length) return null;
  if (!stamp) return <small>Add the time to see the cameras.</small>;
  return (
    <div className="cameras">
      {left.length > 0 && <>
        <b>{left.length === 1 ? "This camera covers" : "These cameras cover"} the {camera.where.toLowerCase()}</b>
        <div className="stills">{left.map((n) => (
          <button type="button" key={n} aria-label={`Attach camera ${n}`} onClick={() => attach(n)}><CameraStill camera={n} stamp={stamp} /><span>Camera {n}<b>Attach</b></span></button>
        ))}</div>
      </>}
      <small>These are samples. Your cameras aren't connected yet, so save the real clip yourself and add it above.</small>
    </div>
  );
}
