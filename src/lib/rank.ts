import { overallRobot, type Param } from "./metrics";

/**
 * Ranks: how far a visitor got towards passing as a machine.
 * The overall "robot %" is the geometric mean of the five checks (a skipped check counts as 1%).
 * Below 50% you are plainly human; from there every 10 points is a rank, up to the robot at 90% and above.
 */
export const RANKS = 6; // 0 … 5
const STEPS = [50, 60, 70, 80, 90]; // robot % where ranks 1–5 begin

export function robotPct(scores: number[]) {
  return overallRobot(scores);
}
/** the whole number shown on screen: ranks are judged on exactly this, so 50% is never "under 50" */
export const robotShown = (scores: number[]) => Math.round(robotPct(scores));

export function rankOf(scores: number[]) {
  const m = robotShown(scores);
  let r = 0;
  for (const s of STEPS) if (m >= s) r++;
  return r;
}

/** robot % still needed for the next rank (null at the top) */
export function toNext(scores: number[]) {
  const r = rankOf(scores);
  if (r >= RANKS - 1) return null;
  return STEPS[r] - robotShown(scores);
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

/** the checks in order of appearance; a skipped one counts as 0 */
export interface Scored { id: string; score: number }
const CHECKS = ["checkbox", "grid", "text", "slide", "rotate"];
export const machineOfCheck = (l: Scored[], phase: number) => l.find((x) => x.id === CHECKS[phase])?.score ?? 0;
