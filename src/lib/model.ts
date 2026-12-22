/**
 * v2 — the judge is a learned model, not a rule.
 * One small logistic regression per check: P(machine | how you moved). It is trained offline
 * (scripts/train-seed.ts) and then goes on learning here, one visitor at a time, with an online Newton step:
 * the information matrix H grows with every specimen, so each new failure moves the model a little less.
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
/** counted slips: not listed = none happened (other missing values are unknown and take the average) */
const COUNTS = new Set(["pauses", "misses", "fixes", "reversals"]);

export interface CheckModel {
  mu: number[]; // average of each feature in the training data
  w: number[]; // weights, then the bias
  H: number[][]; // information gathered so far
}
export interface Model {
  n: number; // training samples (made up, for the prototype)
  learned: number; // visitors' failures learned since
  checks: Record<string, CheckModel>;
}
type Measured = Pick<Param, "k" | "v">;

export function vector(m: CheckModel, id: string, params: Measured[]) {
  const x = FEATURES[id].map((k, i) => {
    const p = params.find((q) => q.k === k);
    if (!p || !Number.isFinite(p.v)) return COUNTS.has(k) ? -m.mu[i] : 0;
    return Math.min(4, Math.log(1 + Math.max(0, p.v) / REF[k])) - m.mu[i];
  });
  return [...x, 1];
}
const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/** machine % of one check (0–100) */
export function machineOf(model: Model, id: string, params: Measured[]) {
  const m = model.checks[id];
  return m ? 100 * sigmoid(dot(m.w, vector(m, id, params))) : 0;
}

/** solve A x = b (A symmetric, positive definite, tiny) */
export function solve(A: number[][], b: number[]) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = 0; r < n; r++) {
      if (r === i || !M[i][i]) continue;
      const f = M[r][i] / M[i][i];
      for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/** learn one visitor's failure (label: human). Returns a new model; checks they skipped stay as they were. */
export function learn(model: Model, results: { id: string; params: Measured[] }[]): Model {
  const checks = { ...model.checks };
  for (const r of results) {
    const m = checks[r.id];
    if (!m) continue;
    const x = vector(m, r.id, r.params);
    const p = sigmoid(dot(m.w, x));
    const H = m.H.map((row, i) => row.map((v, j) => v + p * (1 - p) * x[i] * x[j]));
    const step = solve(H, x);
    const last = m.w.length - 1;
    checks[r.id] = { mu: m.mu, H, w: m.w.map((v, i) => { const u = v - p * step[i]; return i < last ? Math.min(0, u) : u; }) };
  }
  return { ...model, learned: model.learned + 1, checks };
}

/** in this prototype the model learns on this device only: the weights are kept, never the movements */
const KEY = "iar.v2.model";
export function loadModel(seed: Model): Model {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? "") as Model;
    const ok = m.n === seed.n && Number.isInteger(m.learned) && Object.keys(FEATURES).every((id) => m.checks[id]?.w.length === FEATURES[id].length + 1 && m.checks[id].w.every(Number.isFinite));
    if (ok) return m;
  } catch {
    /* nothing kept yet, or storage unavailable */
  }
  return seed;
}
export function keepModel(m: Model) {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* storage unavailable: it learns for this visit only */
  }
}
