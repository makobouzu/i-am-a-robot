/**
 * Behavioural scoring — what invisible bot detection looks at, turned around.
 * Each test returns machine% (100 = moved like a machine, 0 = unmistakably human).
 * The answer itself only has to be correct; the score comes from how you got there.
 */

export const machinePct = (noise: number, scale: number) => 100 * Math.exp(-Math.max(0, noise) / scale);
export const clamp = (v: number, a = 0, b = 100) => Math.min(b, Math.max(a, v));
export const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : "–");
export const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
export const sd = (a: number[]) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((v) => (v - m) ** 2)));
};
export const intervals = (ts: number[]) => ts.slice(1).map((t, i) => t - ts[i]);

export const PASS = 99;

/* ---------------------------------------------------------------- 1. checkbox */
export function checkboxScore(offsetPx: number, holdMs: number, pathRatio: number | null) {
  const parts = [machinePct(offsetPx, 3), machinePct(holdMs, 80)];
  if (pathRatio != null) parts.push(machinePct(pathRatio - 1, 0.25));
  return clamp(mean(parts));
}

/* ---------------------------------------------------------------- 2. image grid */
/** taps: timestamps of each tile tap and the final VERIFY, from when the grid appeared (t=shown) */
export function gridMetrics(shown: number, taps: number[], offsets: number[]) {
  const firstDelay = taps.length ? taps[0] - shown : 9999;
  const iv = intervals(taps);
  const cv = iv.length >= 2 ? sd(iv) / (mean(iv) || 1) : 1;
  const off = offsets.length ? mean(offsets) : 20;
  const score = clamp(mean([machinePct(firstDelay, 400), machinePct(cv, 0.12), machinePct(off, 5)]));
  return { firstDelay, cv, off, score };
}

/* ---------------------------------------------------------------- 3. distorted text */
export function keystrokeMetrics(shown: number, keys: number[]) {
  const firstDelay = keys.length ? keys[0] - shown : 9999;
  const iv = intervals(keys);
  const jitter = iv.length >= 2 ? sd(iv) : 999;
  const score = clamp(mean([machinePct(firstDelay, 500), machinePct(jitter, 18), machinePct(jitter, 18)]));
  return { firstDelay, jitter, meanGap: mean(iv), score };
}

/* ---------------------------------------------------------------- 4–5. slider & rotate */
export interface Sample {
  v: number; // position (px or degrees)
  t: number;
}
/**
 * err: distance from the exact target at release (px or °)
 * reversals: how many times the hand changed direction (overshoot & correct)
 * cv: variation of speed in the middle of the drag
 */
export function dragMetrics(s: Sample[], target: number, errScale: number) {
  const end = s.length ? s[s.length - 1].v : 0;
  const err = Math.abs(end - target);
  let reversals = 0;
  let dir = 0;
  for (let i = 1; i < s.length; i++) {
    const d = s[i].v - s[i - 1].v;
    if (Math.abs(d) < 0.5) continue;
    const nd = Math.sign(d);
    if (dir && nd !== dir) reversals++;
    dir = nd;
  }
  // speed over 40 ms windows in the middle 76% of the drag
  const speeds: number[] = [];
  if (s.length > 2) {
    const a = s[0].t, b = s[s.length - 1].t, T = b - a;
    const at = (t: number) => {
      for (let i = 1; i < s.length; i++)
        if (s[i].t >= t) {
          const p = s[i - 1], q = s[i];
          return q.t === p.t ? q.v : p.v + ((q.v - p.v) * (t - p.t)) / (q.t - p.t);
        }
      return s[s.length - 1].v;
    };
    for (let t = a + T * 0.12; t + 40 <= b - T * 0.12; t += 40) speeds.push(Math.abs(at(t + 40) - at(t)) / 40);
  }
  const cv = speeds.length >= 3 ? sd(speeds) / (mean(speeds) || 1) : 1;
  const score = clamp(mean([machinePct(err, errScale), 100 * Math.pow(0.5, reversals), machinePct(cv, 0.35)]));
  return { err, reversals, cv, score };
}

/* ---------------------------------------------------------------- total */
/** reCAPTCHA-style score: 1.0 = very likely human, 0.0 = very likely a bot (11 levels) */
export function humanScore(machineScores: number[]) {
  if (machineScores.length && machineScores.every((s) => s >= PASS)) return 0;
  const m = mean(machineScores) / 100;
  return Math.max(0.1, Math.round((1 - m) * 10) / 10);
}
