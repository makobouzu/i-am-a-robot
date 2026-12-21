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
/**
 * free: how much is forgiven before the score starts to fall (even a careful hand cannot do better);
 * scale: how fast it falls after that. Tuned so that a careful, deliberate visitor reaches 80–95%,
 * a casual one 30–60%, and only a script gets 99%+.
 */
const P = (k: string, v: number, unit: string, d: number, scale: number, free = 0): Param => ({ k, v, unit, d, acc: machinePct(v - free, scale) });

/** a finger is less exact than a mouse: touch gets its own allowances */
export const touchIn = (phase: number) => getEvents().some((e) => e.p === phase && e.m === 1);
const by = <T,>(touch: boolean, mouse: T, finger: T) => (touch ? finger : mouse);
const COUNT = (k: string, n: number, base = 0.75): Param => ({ k, v: n, unit: "×", d: 0, acc: 100 * Math.pow(base, n) });

/* ---------------------------------------------------------------- how the hand moved (all tests) */
/**
 * From the pointer trail of one test: path = how much longer the trail is than straight lines between presses,
 * tremor = mean sideways wobble off those straight lines (px), pauses = stops of 0.3–3 s mid-test.
 * A script moves in straight lines, without wobble, without stopping to think.
 */
export function motionParams(phase: number, pauseBase = 0.75, pauseCost = 0): Param[] {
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
    out.push(P("path", ((len - chord) / chord) * 100, "%", 0, 15, 3));
    out.push(P("tremor", dev / Math.max(1, nDev), "px", 1, 3, 1));
  }
  out.push(pauseCost ? FAULT("pauses", pauses, pauseCost) : COUNT("pauses", pauses, pauseBase));
  return out;
}
/**
 * A check's machine%: the mean of its continuous measurements (how exact, how even), multiplied by a penalty
 * for every slip a script never makes — a wrong answer, a deleted character, a correction, a pause to think.
 * Those are counted with "fault" params (f > 0 = how much each one costs) and do not join the mean.
 */
const FAULT = (k: string, n: number, cost: number): Param & { f: number } => ({ k, v: n, unit: "×", d: 0, acc: 100 * Math.pow(1 - cost, n), f: cost });
const total = (ps: Param[]) => {
  const faults = ps.filter((p) => (p as { f?: number }).f);
  const cont = ps.filter((p) => !(p as { f?: number }).f);
  const base = cont.length ? mean(cont.map((p) => p.acc)) : 100;
  return clamp(faults.reduce((s, p) => s * (p.acc / 100), base));
};

/* ---------------------------------------------------------------- 1. checkbox */
export function checkboxMetrics(offsetPx: number, holdMs: number, pathRatio: number | null) {
  const f = touchIn(0);
  // a quick, deliberate click is about 60–90 ms; a tap about 80–120 ms
  const params = [P("offset", offsetPx, "px", 1, by(f, 4, 7), by(f, 2, 4)), P("hold", holdMs, "ms", 0, by(f, 70, 90), by(f, 40, 60))];
  if (pathRatio != null) params.push(P("detour", (pathRatio - 1) * 100, "%", 0, 15, 3));
  return { params, score: total(params) };
}

/* ---------------------------------------------------------------- 2. image grid */
/** taps: timestamps of each tile tap and the final VERIFY; shown: when the grid appeared */
export function gridMetrics(shown: number, taps: number[], offsets: number[], misses = 0) {
  const firstDelay = taps.length ? taps[0] - shown : 9999;
  const iv = intervals(taps);
  const cv = iv.length >= 2 ? sd(iv) / (mean(iv) || 1) : 1;
  const off = offsets.length ? mean(offsets) : 20;
  const f = touchIn(1);
  // the images have to be looked at, so the first ~0.4 s is free
  const params = [
    P("firstTap", firstDelay, "ms", 0, 700, 400),
    P("rhythm", cv * 100, "%", 0, 15, 5),
    P("tileOffset", off, "px", 1, by(f, 8, 12), by(f, 4, 8)),
    ...motionParams(1, 0.85),
  ];
  if (misses) params.push(FAULT("misses", misses, 0.3));
  return { params, score: total(params) };
}

/* ---------------------------------------------------------------- 3. distorted text */
/** holds: how long each key was held down · fixes: deletions (a script does not make typos) */
export function keystrokeMetrics(shown: number, keys: number[], holds: number[] = [], fixes = 0, misses = 0) {
  const firstDelay = keys.length ? keys[0] - shown : 9999;
  const iv = intervals(keys);
  const jitter = iv.length >= 2 ? sd(iv) : 999;
  const f = touchIn(2);
  // on a phone the field has to be tapped and the keyboard has to come up first
  const params = [P("firstKey", firstDelay, "ms", 0, 800, by(f, 300, 900)), P("keyJitter", jitter, "ms", 0, by(f, 40, 60), by(f, 15, 30))];
  if (holds.length >= 2) params.push(P("keyHold", sd(holds), "ms", 0, 20, by(f, 8, 15)));
  // a script neither mistypes nor sends a wrong answer
  params.push(FAULT("fixes", fixes, 0.2));
  if (misses) params.push(FAULT("misses", misses, 0.35));
  return { params, score: total(params) };
}

/* ---------------------------------------------------------------- 4–5. slider & rotate */
export interface Sample {
  v: number; // position (px or degrees)
  t: number;
}
/** err: distance from the exact target at release · reversals: overshoot & correct · cv: speed variation */
export function dragMetrics(s: Sample[], target: number, unit: "px" | "°", errScale: number, phase = 0, misses = 0) {
  const f = phase ? touchIn(phase) : false;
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
    P(unit === "px" ? "targetOffset" : "angleOffset", err, unit, 1, by(f, errScale, errScale * 1.6), by(f, 0.5, 1)),
    P("speed", cv * 100, "%", 0, by(f, 30, 40), by(f, 10, 15)),
    // overshooting and coming back, stopping to think, dropping it in the wrong place: a script does none
    FAULT("reversals", reversals, 0.2),
    ...(phase ? motionParams(phase, 0.75, 0.15).filter((x) => x.k === "pauses") : []),
  ];
  if (misses) params.push(FAULT("misses", misses, 0.3));
  return { params, score: total(params) };
}

/* ---------------------------------------------------------------- total */
/** reCAPTCHA-style score: 1.00 = very likely human, 0.00 = very likely a bot (to two decimals) */
/**
 * Overall robot %: the geometric mean of the five checks. A script passes every one, so a single check done
 * in a plainly human way drags the whole result down — an arithmetic mean would let four good checks hide it.
 * (A check counts as at least 1% so that one zero does not erase the others.)
 */
export function overallRobot(machineScores: number[]) {
  if (!machineScores.length) return 0;
  const logs = machineScores.map((s) => Math.log(Math.max(1, Math.min(100, s)) / 100));
  return 100 * Math.exp(mean(logs));
}

export function humanScore(machineScores: number[]) {
  if (machineScores.length && machineScores.every((s) => s >= PASS)) return 0;
  const m = overallRobot(machineScores) / 100;
  return Math.max(0.01, Math.round((1 - m) * 100) / 100);
}
