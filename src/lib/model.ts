/**
 * v2 — the judge is a learned model, not a rule.
 * One small logistic regression per check: P(machine | how you moved). It is trained offline
 * (scripts/train-seed.ts); here it only judges, on the visitor's own device. No AI service is called.
 *
 * Weights are kept ≤ 0: more noise can never make anyone look more like a machine.
 */
import type { Param } from "./metrics";

/** typical size of each measurement; x = ln(1 + v / ref) */
const REF: Record<string, number> = {
  offset: 4, hold: 60, detour: 10,
  firstTap: 800, rhythm: 15, tileOffset: 8, path: 15, tremor: 3, pauses: 1, misses: 1,
  firstKey: 900, keyJitter: 40, keyHold: 20, fixes: 1,
  targetOffset: 1.5, angleOffset: 1.5, speed: 30, reversals: 1,
};
export const FEATURES: Record<string, string[]> = {
  checkbox: ["offset", "hold", "detour"],
  grid: ["firstTap", "rhythm", "tileOffset", "path", "tremor", "pauses", "misses"],
  text: ["firstKey", "keyJitter", "keyHold", "fixes", "misses"],
  slide: ["targetOffset", "speed", "reversals", "pauses", "misses"],
  rotate: ["angleOffset", "speed", "reversals", "pauses", "misses"],
};
/** a finger is less exact than a mouse: the same amount counts for less */
const FINGER: Record<string, number> = { offset: 3, hold: 1.6, tileOffset: 2, firstTap: 1.3, rhythm: 1.3, firstKey: 2, keyJitter: 1.8, keyHold: 1.6, targetOffset: 1.8, angleOffset: 1.8, speed: 1.4 };
/** counted slips: not listed = none happened (other missing values are unknown and take the average) */
const COUNTS = new Set(["pauses", "misses", "fixes", "reversals"]);

export interface CheckModel {
  mu: number[]; // average of each feature in the training data
  w: number[]; // weights, then the bias
}
export interface Model {
  n: number; // training samples (made up, for the prototype)
  checks: Record<string, CheckModel>;
}
type Measured = Pick<Param, "k" | "v">;

export function vector(m: CheckModel, id: string, params: Measured[], touch = false) {
  const x = FEATURES[id].map((k, i) => {
    const p = params.find((q) => q.k === k);
    if (!p || !Number.isFinite(p.v)) return COUNTS.has(k) ? -m.mu[i] : 0;
    return Math.min(4, Math.log(1 + Math.max(0, p.v) / (REF[k] * (touch ? FINGER[k] ?? 1 : 1)))) - m.mu[i];
  });
  return [...x, 1];
}
const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/**
 * How strictly the model's evidence is read. The classifier alone is hard on people (a careful hand lands at 50%),
 * so it is softened and shifted towards "machine": on the checkbox and the characters careful ≈ 80%, casual ≈ 40%.
 * It changes neither the order of anyone's score nor what the model looks at. Raise EASE to be kinder still.
 */
const SOFT = 0.6;
/** the grid, the slider and the dial are read more strictly: what would be 60% there comes out as 48% */
const EASE: Record<string, number> = { checkbox: 1.5, grid: 1.01, text: 1.5, slide: 1.01, rotate: 1.01 };

/** machine % of one check (0–100) */
export function machineOf(model: Model, id: string, params: Measured[], touch = false) {
  const m = model.checks[id];
  return m ? 100 * sigmoid(SOFT * dot(m.w, vector(m, id, params, touch)) + EASE[id]) : 0;
}
