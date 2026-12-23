import { FEATURES } from "./model";

/** one person's five checks as measurements only, for training the judge: { grid: { touch, p: { firstTap: 812, … } }, … } */
export type Sample = Record<string, { touch: boolean; p: Record<string, number> }>;

/** strict: known checks and known measurements, numbers in range */
export function checkSample(b: unknown): Sample | null {
  if (!b || typeof b !== "object" || Array.isArray(b)) return null;
  const out: Sample = {};
  for (const [id, c] of Object.entries(b as Record<string, unknown>)) {
    if (!Object.hasOwn(FEATURES, id) || !c || typeof c !== "object") return null;
    const { touch, p } = c as { touch?: unknown; p?: unknown };
    if (typeof touch !== "boolean" || !p || typeof p !== "object" || Array.isArray(p)) return null;
    const q: Record<string, number> = {};
    for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
      if (!FEATURES[id].includes(k) || typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1e6) return null;
      q[k] = Math.round(v * 1e4) / 1e4;
    }
    if (Object.keys(q).length) out[id] = { touch, p: q };
  }
  return Object.keys(out).length ? out : null;
}
