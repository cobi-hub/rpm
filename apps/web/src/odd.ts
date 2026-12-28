/**
 * Whether a number looks like a slip of the finger next to the others in its row: 30 among 3s and 4s.
 * With nothing beside it to compare, only a number past `lone` is worth asking about.
 */
export function looksOff(n: number, others: readonly number[], lone: number): boolean {
  const near = others.filter((x) => x > 0);
  if (!near.length) return n >= lone;
  const top = Math.max(...near);
  return n > top * 2 && n - top >= 4;
}
