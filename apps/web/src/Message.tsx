import { useState } from "react";
import type { StaffMember } from "@rpm/core";
import { HouseFilter } from "./HouseFilter.js";
import { roleName } from "./model.js";
import type { PersonFile } from "./Person.js";
import { focusName, holdsIn, type Focus, type Side } from "./sides.js";
import { Panel } from "./ui.js";

/** Who a message is for: one person, or a group picked by side and position. */
export type MessageTo = { person: PersonFile } | { group: Focus };

const digits = (phone: string) => phone.replace(/[^+\d]/g, "");
const address = (email: string) => encodeURIComponent(email).replace("%40", "@");

/** RPM can't send anything itself yet. This writes the message and hands it to the phone's or Mac's own apps. */
export function MessagePanel({ to, setTo, staff, sees, onClose }: { to: MessageTo; setTo: (t: MessageTo) => void; staff: StaffMember[]; sees: readonly Side[]; onClose: () => void }) {
  const [text, setText] = useState("");
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const one = "person" in to ? to.person : null;
  const group = "group" in to ? (staff as PersonFile[]).filter((p) => holdsIn(p, to.group)) : [];
  const emails = group.flatMap((p) => (p.email ? [p.email] : []));
  const missing = group.length - emails.length;
  const body = encodeURIComponent(text.trim());
  const ready = text.trim() !== "";
  const copy = () => navigator.clipboard.writeText(text.trim()).then(() => setCopied("yes"), () => setCopied("no"));
  const way = (label: string, href: string) => (ready ? <a className="secondary" href={href}>{label}</a> : <button className="secondary" disabled>{label}</button>);
  const first = one?.name.split(" ")[0];

  return (
    <Panel title={one ? `Message ${one.name}` : "Message a group"} sub={one ? one.roles.map((r) => roleName(r.roleId)).join(", ") : `${"group" in to ? focusName(to.group) : ""}, ${group.length} ${group.length === 1 ? "person" : "people"}`} onClose={onClose}>
      {"group" in to && <HouseFilter value={to.group} onChange={(g) => setTo({ group: g })} sees={sees} />}
      <label className="field">Message<textarea rows={5} value={text} onChange={(e) => { setText(e.target.value); setCopied(null); }} /></label>
      <div className="ways">
        {one?.phone && way("Open in Messages", `sms:${digits(one.phone)}?&body=${body}`)}
        {one?.email && way("Open in Mail", `mailto:${address(one.email)}?body=${body}`)}
        {!one && emails.length > 0 && way("Open in Mail", `mailto:?bcc=${emails.map(address).join(",")}&body=${body}`)}
        <button className="secondary" disabled={!ready} onClick={copy}>{copied === "yes" ? "Copied" : "Copy"}</button>
        {one?.phone && <a className="secondary" href={`tel:${digits(one.phone)}`}>Call</a>}
      </div>
      {copied === "no" && <p className="note bad" role="alert">This browser blocked copying.</p>}
      {one && !one.phone && !one.email && <p className="note">There's no phone or email for {first} yet. Add one in <a href={`#team/${one.id}`}>their file</a>.</p>}
      {!one && missing > 0 && <p className="note">{missing === group.length ? "None of them have" : `${missing} of them ${missing === 1 ? "doesn't" : "don't"} have`} an email on file{emails.length ? ", so the email would miss them" : ""}.</p>}
      <p className="note">RPM doesn't send this itself yet. Once staff can sign in, it will go to their app, with a text to anyone who isn't on it.</p>
    </Panel>
  );
}
