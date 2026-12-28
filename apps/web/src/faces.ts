/** Drawn stand-ins shown until someone adds a real photo. They are nobody in particular: 8 across, 4 down in faces.png. */
const ACROSS = 8;
const DOWN = 4;
let taken = new Map<string, number>();

/** Gives each person a face of their own while there are enough to go around. */
export function assignFaces(ids: readonly string[]): Map<string, number> {
  const all = ACROSS * DOWN;
  const used = new Set<number>();
  taken = new Map();
  for (const id of [...ids].sort()) {
    let n = 0;
    for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
    n %= all;
    if (used.size < all) while (used.has(n)) n = (n + 1) % all;
    used.add(n);
    taken.set(id, n);
  }
  return taken;
}

/** Where the face sits in the sheet, as background-position percentages. */
export const facePosition = (id: string): [number, number] => {
  const n = taken.get(id) ?? 0;
  return [((n % ACROSS) * 100) / (ACROSS - 1), (Math.floor(n / ACROSS) * 100) / (DOWN - 1)];
};
