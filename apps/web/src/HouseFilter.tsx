import { EVERYONE, SIDES, SIDE_NAMES, focused, rolesOn, type Focus, type Shown, type Side } from "./sides.js";
import { Segmented } from "./ui.js";

/** Pick a side of the house, then any positions in it. Used wherever a list can be narrowed down. */
export function HouseFilter({ value, onChange, sees = SIDES }: { value: Focus; onChange: (f: Focus) => void; /** The sides this person can look at. */ sees?: readonly Side[] }) {
  const roles = rolesOn(value.side);
  const toggle = (id: string) => onChange({ ...value, roles: value.roles.includes(id) ? value.roles.filter((r) => r !== id) : [...value.roles, id] });
  const start: Focus = sees.length < 2 ? { side: sees[0]!, roles: [] } : EVERYONE;
  return (
    <div className="house-filter">
      {sees.length > 1 && <Segmented<Shown> label="Side of the house" value={value.side} onChange={(side) => onChange({ side, roles: [] })} options={[{ id: "all", label: "Everyone" }, ...SIDES.map((s) => ({ id: s, label: SIDE_NAMES[s] }))]} />}
      {roles.length > 1 && <div className="toggles" role="group" aria-label="Positions">
        {roles.map((r) => <button type="button" key={r.id} aria-pressed={value.roles.includes(r.id)} onClick={() => toggle(r.id)}>{r.name}</button>)}
      </div>}
      {(value.roles.length > 0 || (sees.length > 1 && focused(value))) && <button type="button" className="link" onClick={() => onChange(start)}>Clear</button>}
    </div>
  );
}
