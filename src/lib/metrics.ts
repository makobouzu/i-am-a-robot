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

/** one measured parameter: value, the machine's ideal (always 0 here) and how close you came */
export interface Param {
  k: string; // key for the localised label
  v: number;
  unit: string;
  d: number; // decimals to show
  acc: number; // machine accuracy 0–100
}
const P = (k: string, v: number, unit: string, d: number, scale: number): Param => ({ k, v, unit, d, acc: machinePct(v, scale) });
const total = (ps: Param[]) => clamp(mean(ps.map((p) => p.acc)));

/* ---------------------------------------------------------------- 1. checkbox */
export function checkboxMetrics(offsetPx: number, holdMs: number, pathRatio: number | null) {
  const params = [P("offset", offsetPx, "px", 1, 3), P("hold", holdMs, "ms", 0, 80)];
  if (pathRatio != null) params.push(P("detour", (pathRatio - 1) * 100, "%", 0, 25));
  return { params, score: total(params) };
}

/* ---------------------------------------------------------------- 2. image grid */
/** taps: timestamps of each tile tap and the final VERIFY; shown: when the grid appeared */
export function gridMetrics(shown: number, taps: number[], offsets: number[]) {
  const firstDelay = taps.length ? taps[0] - shown : 9999;
  const iv = intervals(taps);
  const cv = iv.length >= 2 ? sd(iv) / (mean(iv) || 1) : 1;
  const off = offsets.length ? mean(offsets) : 20;
  const params = [P("firstTap", firstDelay, "ms", 0, 400), P("rhythm", cv * 100, "%", 0, 12), P("tileOffset", off, "px", 1, 5)];
  return { params, score: total(params) };
}

/* ---------------------------------------------------------------- 3. distorted text */
export function keystrokeMetrics(shown: number, keys: number[]) {
  const firstDelay = keys.length ? keys[0] - shown : 9999;
  const iv = intervals(keys);
  const jitter = iv.length >= 2 ? sd(iv) : 999;
  const params = [P("firstKey", firstDelay, "ms", 0, 500), P("keyJitter", jitter, "ms", 0, 18)];
  return { params, score: total(params) };
}

/* ---------------------------------------------------------------- 4–5. slider & rotate */
export interface Sample {
  v: number; // position (px or degrees)
  t: number;
}
/** err: distance from the exact target at release · reversals: overshoot & correct · cv: speed variation */
export function dragMetrics(s: Sample[], target: number, unit: "px" | "°", errScale: number) {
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
  const params = [
    P(unit === "px" ? "targetOffset" : "angleOffset", err, unit, 1, errScale),
    { k: "reversals", v: reversals, unit: "×", d: 0, acc: 100 * Math.pow(0.5, reversals) },
    P("speed", cv * 100, "%", 0, 35),
  ];
  return { params, score: total(params) };
}

/* ---------------------------------------------------------------- total */
/** reCAPTCHA-style score: 1.0 = very likely human, 0.0 = very likely a bot (11 levels) */
export function humanScore(machineScores: number[]) {
  if (machineScores.length && machineScores.every((s) => s >= PASS)) return 0;
  const m = mean(machineScores) / 100;
  return Math.max(0.1, Math.round((1 - m) * 10) / 10);
}
