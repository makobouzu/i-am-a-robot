import { PASS, overallRobot, type Param } from "./metrics";

/**
 * Ranks: how far a visitor got towards passing as a machine.
 * The overall "robot %" is the geometric mean of the five checks (a skipped check counts as 1%).
 * The top rank needs every check at PASS or above, the same rule as a 0.0 score.
 */
export const RANKS = 6; // 0 … 5
const STEPS = [20, 40, 60, 80]; // robot % where ranks 1–4 begin

export function robotPct(scores: number[]) {
  return overallRobot(scores);
}

export function rankOf(scores: number[]) {
  if (scores.length && scores.every((s) => s >= PASS)) return 5;
  const m = robotPct(scores);
  let r = 0;
  for (const s of STEPS) if (m >= s) r++;
  return r;
}

/** robot % still needed for the next rank (null at the top, or when only "all checks ≥ PASS" is left) */
export function toNext(scores: number[]) {
  const r = rankOf(scores);
  if (r >= 4) return null;
  return Math.max(1, Math.ceil(STEPS[r] - robotPct(scores)));
}

/**
 * What gave you away: the measurements furthest from a machine, across every check.
 * Only those clearly human (accuracy below 70%) are listed, worst first.
 */
export function tells(all: { test: number; p: Param }[], max = 3) {
  return all
    // clearly human: far from a machine, or any slip a script never makes (wrong answer, deletion, correction…)
    .filter((x) => x.p.acc < 70 || ((x.p as { f?: number }).f && x.p.v > 0))
    // slips first (they are the plainest tells), then the measurements furthest from a machine
    .sort((a, b) => Number(!!(b.p as { f?: number }).f) - Number(!!(a.p as { f?: number }).f) || a.p.acc - b.p.acc)
    .slice(0, max);
}

/** Share of everyone who scored more robotic than this (0–100), from a 20-bin histogram of robot %. */
export function percentAbove(bins: number[], robot: number) {
  const n = bins.reduce((a, b) => a + b, 0);
  if (!n) return null;
  const i = Math.min(bins.length - 1, Math.floor(robot / (100 / bins.length)));
  let above = 0;
  for (let k = i + 1; k < bins.length; k++) above += bins[k];
  above += bins[i] / 2; // half of your own bin
  return (above / n) * 100;
}

/** best rank on this device (no server) */
export function bestRank(now: number) {
  try {
    const prev = Number(localStorage.getItem("iar.best3") ?? -1);
    const best = Math.max(prev, now);
    localStorage.setItem("iar.best3", String(best));
    return { best, isNew: now > prev && prev >= 0 };
  } catch {
    return { best: now, isNew: false };
  }
}
