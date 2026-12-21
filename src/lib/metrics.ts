/**
 * Behavioural scoring — what invisible bot detection looks at, turned around.
 * Each test returns machine% (100 = moved like a machine, 0 = unmistakably human).
 * The answer itself only has to be correct; the score comes from how you got there.
 */

import { getEvents } from "./observer";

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
const COUNT = (k: string, n: number, base = 0.6): Param => ({ k, v: n, unit: "×", d: 0, acc: 100 * Math.pow(base, n) });

/* ---------------------------------------------------------------- how the hand moved (all tests) */
/**
 * From the pointer trail of one test: path = how much longer the trail is than straight lines between presses,
 * tremor = mean sideways wobble off those straight lines (px), pauses = stops of 0.3–3 s mid-test.
 * A script moves in straight lines, without wobble, without stopping to think.
 */
export function motionParams(phase: number): Param[] {
  const ev = getEvents().filter((e) => e.p === phase && e.k <= 3);
  const W = typeof innerWidth === "number" ? innerWidth : 1, H = typeof innerHeight === "number" ? innerHeight : 1;
  const pts = ev.map((e) => ({ x: e.x * W, y: e.y * H, t: e.t, k: e.k }));
  // split the trail at presses
  const segs: { x: number; y: number }[][] = [];
  let cur: { x: number; y: number }[] = [];
  for (const p of pts) {
    if (p.k === 0) cur.push(p);
    else {
      if (cur.length > 4) segs.push(cur);
      cur = [];
    }
  }
  if (cur.length > 4) segs.push(cur);
  let len = 0, chord = 0, dev = 0, nDev = 0;
  for (const s of segs) {
    const a = s[0], b = s[s.length - 1];
    const c = Math.hypot(b.x - a.x, b.y - a.y);
    if (c < 24) continue; // too short to judge
    for (let i = 1; i < s.length; i++) len += Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y);
    chord += c;
    for (const q of s) {
      dev += Math.abs((b.x - a.x) * (a.y - q.y) - (a.x - q.x) * (b.y - a.y)) / c;
      nDev++;
    }
  }
  let pauses = 0;
  for (let i = 1; i < pts.length; i++) {
    const g = pts[i].t - pts[i - 1].t;
    if (g > 300 && g < 3000) pauses++;
  }
  const out: Param[] = [];
  if (chord > 0) {
    out.push(P("path", ((len - chord) / chord) * 100, "%", 0, 8));
    out.push(P("tremor", dev / Math.max(1, nDev), "px", 1, 2));
  }
  out.push(COUNT("pauses", pauses));
  return out;
}
const total = (ps: Param[]) => clamp(mean(ps.map((p) => p.acc)));

/* ---------------------------------------------------------------- 1. checkbox */
export function checkboxMetrics(offsetPx: number, holdMs: number, pathRatio: number | null) {
  const params = [P("offset", offsetPx, "px", 1, 2), P("hold", holdMs, "ms", 0, 50)];
  if (pathRatio != null) params.push(P("detour", (pathRatio - 1) * 100, "%", 0, 10));
  return { params, score: total(params) };
}

/* ---------------------------------------------------------------- 2. image grid */
/** taps: timestamps of each tile tap and the final VERIFY; shown: when the grid appeared */
export function gridMetrics(shown: number, taps: number[], offsets: number[]) {
  const firstDelay = taps.length ? taps[0] - shown : 9999;
  const iv = intervals(taps);
  const cv = iv.length >= 2 ? sd(iv) / (mean(iv) || 1) : 1;
  const off = offsets.length ? mean(offsets) : 20;
  const params = [P("firstTap", firstDelay, "ms", 0, 250), P("rhythm", cv * 100, "%", 0, 8), P("tileOffset", off, "px", 1, 3), ...motionParams(1)];
  return { params, score: total(params) };
}

/* ---------------------------------------------------------------- 3. distorted text */
/** holds: how long each key was held down · fixes: deletions (a script does not make typos) */
export function keystrokeMetrics(shown: number, keys: number[], holds: number[] = [], fixes = 0) {
  const firstDelay = keys.length ? keys[0] - shown : 9999;
  const iv = intervals(keys);
  const jitter = iv.length >= 2 ? sd(iv) : 999;
  const params = [P("firstKey", firstDelay, "ms", 0, 300), P("keyJitter", jitter, "ms", 0, 10)];
  if (holds.length >= 2) params.push(P("keyHold", sd(holds), "ms", 0, 8));
  params.push(COUNT("fixes", fixes, 0.5));
  return { params, score: total(params) };
}

/* ---------------------------------------------------------------- 4–5. slider & rotate */
export interface Sample {
  v: number; // position (px or degrees)
  t: number;
}
/** err: distance from the exact target at release · reversals: overshoot & correct · cv: speed variation */
export function dragMetrics(s: Sample[], target: number, unit: "px" | "°", errScale: number, phase = 0) {
  const end = s.length ? s[s.length - 1].v : 0;
  const err = Math.abs(end - target);
  // corrections: turning back by more than a small step from the furthest point reached —
  // also when the fine-tuning is slow (many tiny moves), which a per-sample check would miss
  const H = unit === "px" ? 3 : 2;
  let reversals = 0;
  let dir = 0;
  let ext = s.length ? s[0].v : 0;
  for (let i = 1; i < s.length; i++) {
    const v = s[i].v;
    if (dir === 0) {
      if (Math.abs(v - ext) >= H) {
        dir = Math.sign(v - ext);
        ext = v;
      }
    } else if (dir > 0) {
      if (v > ext) ext = v;
      else if (ext - v >= H) {
        reversals++;
        dir = -1;
        ext = v;
      }
    } else {
      if (v < ext) ext = v;
      else if (v - ext >= H) {
        reversals++;
        dir = 1;
        ext = v;
      }
    }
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
    P("speed", cv * 100, "%", 0, 20),
    ...(phase ? motionParams(phase).filter((x) => x.k === "pauses") : []),
  ];
  return { params, score: total(params) };
}

/* ---------------------------------------------------------------- total */
/** reCAPTCHA-style score: 1.00 = very likely human, 0.00 = very likely a bot (to two decimals) */
export function humanScore(machineScores: number[]) {
  if (machineScores.length && machineScores.every((s) => s >= PASS)) return 0;
  const m = mean(machineScores) / 100;
  return Math.max(0.01, Math.round((1 - m) * 100) / 100);
}
