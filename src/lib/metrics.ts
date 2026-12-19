/**
 * Pure measurement functions. Everything here runs in the browser; nothing is sent anywhere.
 * "machine%" is 100 for a perfect machine and falls toward 0 as human noise grows.
 */

export interface Pt {
  x: number;
  y: number;
  t: number;
}

export const machinePct = (noise: number, scale: number) => 100 * Math.exp(-Math.max(0, noise) / scale);
export const clamp = (v: number, a = 0, b = 100) => Math.min(b, Math.max(a, v));
export const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : "–");

const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
const sd = (a: number[]) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((v) => (v - m) ** 2)));
};

/* ------------------------------------------------------------------ 0. checkbox */
export function checkboxScore(offsetPx: number, holdMs: number, pathRatio: number | null) {
  // offset: 1 px scale; hold: a machine "click" is ~0 ms; wander: 0 for a straight approach
  const a = machinePct(offsetPx, 3);
  const b = machinePct(holdMs, 80);
  const c = pathRatio == null ? null : machinePct(pathRatio - 1, 0.25);
  const parts = c == null ? [a, b] : [a, b, c];
  return clamp(mean(parts));
}

/* ------------------------------------------------------------------ 1. line */
export interface LineResult {
  devPx: number;
  speedCv: number;
  score: number;
}

/** points in CSS px; start / end are the target centres */
export function lineMetrics(pts: Pt[], start: { x: number; y: number }, end: { x: number; y: number }): LineResult {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const perp = pts.map((p) => (p.x - start.x) * nx + (p.y - start.y) * ny);
  const devPx = Math.sqrt(mean(perp.map((v) => v * v)));

  // speed along the line, resampled into 40 ms windows (smooths event-timing quantisation)
  const along = pts.map((p) => ({ s: ((p.x - start.x) * dx + (p.y - start.y) * dy) / len, t: p.t }));
  const t0 = along[0]?.t ?? 0;
  const t1 = along[along.length - 1]?.t ?? 0;
  const win = 40;
  const speeds: number[] = [];
  const total = t1 - t0;
  // ignore the first and last 12% (accelerating / braking)
  for (let a = t0 + total * 0.12; a + win <= t1 - total * 0.12; a += win) {
    const s0 = interp(along, a);
    const s1 = interp(along, a + win);
    speeds.push((s1 - s0) / win);
  }
  const m = mean(speeds);
  const speedCv = speeds.length >= 3 && m > 0 ? sd(speeds) / m : 1;
  const score = clamp(machinePct(devPx, 4) * Math.exp(-speedCv / 0.4) * 1);
  return { devPx, speedCv, score };
}

function interp(a: { s: number; t: number }[], t: number) {
  if (t <= a[0].t) return a[0].s;
  for (let i = 1; i < a.length; i++) {
    if (a[i].t >= t) {
      const p = a[i - 1];
      const q = a[i];
      const k = q.t === p.t ? 0 : (t - p.t) / (q.t - p.t);
      return p.s + (q.s - p.s) * k;
    }
  }
  return a[a.length - 1].s;
}

/* ------------------------------------------------------------------ 2. random digits */
export const RANDOM_N = 24;

interface RndStats {
  repeats: number;
  steps: number;
  distinct: number;
}
function rndStats(d: number[]): RndStats {
  let repeats = 0;
  let steps = 0;
  for (let i = 1; i < d.length; i++) {
    if (d[i] === d[i - 1]) repeats++;
    if (Math.abs(d[i] - d[i - 1]) === 1) steps++;
  }
  return { repeats, steps, distinct: new Set(d).size };
}

/** Baseline from the browser's own random generator — a "machine" producing the same task. */
export function makeBaseline(n = RANDOM_N, sims = 2000) {
  const all: RndStats[] = [];
  for (let k = 0; k < sims; k++) {
    const d = Array.from({ length: n }, () => Math.floor(Math.random() * 10));
    all.push(rndStats(d));
  }
  const keys = ["repeats", "steps", "distinct"] as const;
  const mu = {} as Record<(typeof keys)[number], number>;
  const sg = {} as Record<(typeof keys)[number], number>;
  for (const k of keys) {
    const v = all.map((s) => s[k]);
    mu[k] = mean(v);
    sg[k] = sd(v) || 1;
  }
  const chi = (s: RndStats) => keys.reduce((acc, k) => acc + ((s[k] - mu[k]) / sg[k]) ** 2, 0);
  const sims2 = all.map(chi).sort((a, b) => a - b);
  return { mu, sg, chi, sims: sims2 };
}
export type Baseline = ReturnType<typeof makeBaseline>;

export function randomMetrics(d: number[], base: Baseline) {
  const s = rndStats(d);
  const x = base.chi(s);
  // share of machine sequences that look *more* suspicious than yours
  const above = base.sims.length - lowerBound(base.sims, x);
  const rank = (100 * above) / base.sims.length;
  const counts = new Array(10).fill(0);
  d.forEach((v) => counts[v]++);
  const fav = counts.indexOf(Math.max(...counts));
  return {
    ...s,
    expRepeats: base.mu.repeats,
    expSteps: base.mu.steps,
    fav,
    favCount: counts[fav],
    rank,
    // a true random source averages ~50 here; scale so that the "typical machine" reads as a pass-ish 100
    score: clamp(rank * 2),
  };
}
function lowerBound(a: number[], x: number) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (a[m] < x) lo = m + 1;
    else hi = m;
  }
  return lo;
}

/* ------------------------------------------------------------------ 3. rhythm */
export const BEAT_MS = 500;
export const RHYTHM_TAPS = 16;

export function rhythmMetrics(taps: number[]) {
  const iv: number[] = [];
  for (let i = 1; i < taps.length; i++) iv.push(taps[i] - taps[i - 1]);
  const s = sd(iv);
  const drift = mean(iv) - BEAT_MS;
  const score = clamp(machinePct(s, 15) * Math.exp(-Math.abs(drift) / 40));
  return { intervals: iv, sdMs: s, driftMs: drift, score };
}

/* ------------------------------------------------------------------ 4. signature */
export type Stroke = Pt[];

const GRID = 96;
/** rasterise strokes (in a box of `size` CSS px) onto a GRID×GRID bitmap and compare */
export function signatureMetrics(a: Stroke[], b: Stroke[], size: number) {
  const ra = raster(a, size);
  const rb = raster(b, size);
  let inter = 0;
  let uni = 0;
  for (let i = 0; i < ra.length; i++) {
    const x = ra[i] > 0;
    const y = rb[i] > 0;
    if (x && y) inter++;
    if (x || y) uni++;
  }
  const iou = uni ? inter / uni : 0;
  return { iou, timeA: duration(a), timeB: duration(b), score: clamp(iou * 100) };
}

export function strokeLength(st: Stroke[]) {
  let L = 0;
  for (const s of st) for (let i = 1; i < s.length; i++) L += Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y);
  return L;
}
function duration(st: Stroke[]) {
  const ts = st.flat().map((p) => p.t);
  return ts.length ? (Math.max(...ts) - Math.min(...ts)) / 1000 : 0;
}
function raster(st: Stroke[], size: number) {
  const g = new Uint8Array(GRID * GRID);
  const k = GRID / size;
  const r = 1.6; // brush radius in grid cells (≈ a pen line with some tolerance)
  const dot = (x: number, y: number) => {
    for (let j = Math.floor(y - r); j <= Math.ceil(y + r); j++)
      for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++)
        if (i >= 0 && j >= 0 && i < GRID && j < GRID && (i - x) ** 2 + (j - y) ** 2 <= r * r) g[j * GRID + i] = 1;
  };
  for (const s of st) {
    for (let n = 0; n < s.length; n++) {
      const p = s[n];
      const q = s[n - 1] ?? p;
      const steps = Math.max(1, Math.ceil(Math.hypot(p.x - q.x, p.y - q.y) * k * 2));
      for (let m = 0; m <= steps; m++) {
        const u = m / steps;
        dot((q.x + (p.x - q.x) * u) * k, (q.y + (p.y - q.y) * u) * k);
      }
    }
  }
  return g;
}

/* ------------------------------------------------------------------ 5. panda */
/** Matthews correlation: 0 for guessing, 1 for a perfect detector */
export function pandaMetrics(sel: boolean[], truth: boolean[]) {
  let tp = 0, tn = 0, fp = 0, fn = 0;
  sel.forEach((s, i) => {
    if (s && truth[i]) tp++;
    else if (!s && !truth[i]) tn++;
    else if (s) fp++;
    else fn++;
  });
  const den = Math.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn));
  const mcc = den ? (tp * tn - fp * fn) / den : 0;
  return { tp, fp, total: tp + fn, score: clamp(mcc * 100) };
}

/* ------------------------------------------------------------------ total */
export const PASS = 99;
export const overall = (scores: number[]) => (scores.length ? mean(scores) : 0);
