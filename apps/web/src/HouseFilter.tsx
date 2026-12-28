import { EVERYONE, SIDES, SIDE_NAMES, focusName, focused, rolesOn, type Focus, type Shown, type Side } from "./sides.js";
import { Icon, Pop } from "./ui.js";

/** One small dropdown: a side of the house, then any positions in it. Used wherever a list can be narrowed down. */
export function HouseFilter({ value, onChange, sees = SIDES }: { value: Focus; onChange: (f: Focus) => void; /** The sides this person can look at. */ sees?: readonly Side[] }) {
  const toggle = (id: string) => onChange({ ...value, roles: value.roles.includes(id) ? value.roles.filter((r) => r !== id) : [...value.roles, id] });
  const start: Focus = sees.length < 2 ? { side: sees[0]!, roles: [] } : EVERYONE;
  const narrowed = value.roles.length > 0 || (sees.length > 1 && focused(value));
  const sides: { id: Shown; label: string }[] = sees.length > 1 ? [{ id: "all", label: "Everyone" }, ...SIDES.map((s) => ({ id: s, label: SIDE_NAMES[s] }))] : [];
  const row = (label: string, on: boolean, pick: () => void) => <button type="button" key={label} aria-pressed={on} onClick={pick}>{label}{on && <Icon name="check" />}</button>;
  return (
    <div className="house-filter">
      <Pop name="Who to show" label={value.roles.length > 1 ? `${value.roles.length} positions` : focusName(value)} on={narrowed}>
        {sides.length > 0 && <section aria-label="Side of the house">{sides.map((s) => row(s.label, value.side === s.id && !value.roles.length, () => onChange({ side: s.id, roles: [] })))}</section>}
        <section aria-label="Positions">{rolesOn(value.side).map((r) => row(r.name, value.roles.includes(r.id), () => toggle(r.id)))}</section>
      </Pop>
      {narrowed && <button type="button" className="link" onClick={() => onChange(start)}>Clear</button>}
    </div>
  );
}
