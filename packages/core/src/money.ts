/**
 * All money in RPM is integer cents. Never store or sum floating-point dollars.
 */
export type Cents = number;

export function dollars(amount: number): Cents {
  return Math.round(amount * 100);
}

export function formatCents(cents: Cents): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const whole = Math.floor(abs / 100).toLocaleString("en-US");
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}$${whole}.${frac}`;
}

/** Hourly rate (cents/hour) x minutes, unrounded. Round once at the end of a calculation. */
export function rateTimesMinutes(rateCents: Cents, minutes: number): number {
  return (rateCents * minutes) / 60;
}

/**
 * Split an integer amount across weights so the parts sum exactly to the total.
 * Largest-remainder method; ties broken by key so results are deterministic.
 */
export function allocateByWeight<K extends string>(
  totalCents: Cents,
  weights: ReadonlyArray<{ key: K; weight: number }>,
): Map<K, Cents> {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new Error(`allocateByWeight: total must be a non-negative integer, got ${totalCents}`);
  }
  const totalWeight = weights.reduce((s, w) => s + w.weight, 0);
  const out = new Map<K, Cents>();
  if (totalCents === 0) {
    for (const w of weights) out.set(w.key, 0);
    return out;
  }
  if (totalWeight <= 0) throw new Error("allocateByWeight: total weight must be > 0");
  for (const w of weights) {
    if (w.weight < 0) throw new Error(`allocateByWeight: negative weight for ${w.key}`);
  }

  const rows = weights.map((w) => {
    const exact = (totalCents * w.weight) / totalWeight;
    const floor = Math.floor(exact);
    return { key: w.key, floor, remainder: exact - floor };
  });
  let leftover = totalCents - rows.reduce((s, r) => s + r.floor, 0);
  const order = [...rows].sort((a, b) =>
    b.remainder !== a.remainder ? b.remainder - a.remainder : a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
  );
  for (const r of order) {
    out.set(r.key, r.floor + (leftover > 0 && r.remainder > 0 ? 1 : 0));
    if (leftover > 0 && r.remainder > 0) leftover--;
  }
  return out;
}
