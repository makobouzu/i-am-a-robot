/**
 * Trains the starting model → src/lib/model.seed.json
 *   node --experimental-strip-types scripts/train-seed.ts
 *
 * Kept only until there are recordings of real people: then use scripts/train.ts instead.
 * !! PLACEHOLDER DATA. The samples below are made up from assumed distributions so that the prototype
 * can be felt. Replace sample() with recordings of real people (20–30) and real automation before showing it.
 */
import { writeFileSync } from "node:fs";
import { FEATURES, type Model } from "../src/lib/model.ts";
import { fit } from "./fit.ts";

let s = 20261222;
const rnd = () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
const around = (median: number, spread: number) => median * Math.exp(gauss() * spread);
const times = (rate: number) => { let n = 0; for (let k = 0; k < 6; k++) if (rnd() < rate / 6) n++; return n; };

type Kind = "casual" | "careful" | "script" | "jitter" | "agent";
//                 casual, careful, script, jittered script, AI agent (slow to decide, exact when it moves)
const T: Record<string, number[]> = {
  offset: [7, 2.5, 0.1, 2, 0.4], hold: [100, 70, 1, 45, 2], detour: [18, 5, 0.1, 3, 1],
  firstTap: [1700, 900, 60, 500, 6000], rhythm: [45, 18, 1, 12, 14], tileOffset: [14, 6, 0.2, 5, 0.8],
  path: [30, 10, 0.1, 5, 1], tremor: [6, 2.5, 0.05, 1.5, 0.1], pauses: [2, 0.6, 0, 0.2, 0.5], misses: [0.25, 0.1, 0, 0.03, 0.1],
  firstKey: [1900, 1000, 50, 600, 5000], keyJitter: [110, 45, 1, 28, 4], keyHold: [28, 14, 0.3, 9, 0.5], fixes: [0.3, 0.1, 0, 0.02, 0],
  targetOffset: [2.2, 0.9, 0.1, 0.6, 0.7], angleOffset: [2.2, 0.9, 0.1, 0.6, 0.8], speed: [65, 38, 1, 24, 6], reversals: [1.2, 0.35, 0, 0.1, 0.05],
};
const KINDS: Kind[] = ["casual", "careful", "script", "jitter", "agent"];
const COUNT = new Set(["pauses", "misses", "fixes", "reversals"]);
const N = { casual: 70, careful: 80, script: 40, jitter: 80, agent: 30 };

function sample(id: string, kind: Kind) {
  const c = KINDS.indexOf(kind);
  return FEATURES[id].map((k) => ({ k, v: COUNT.has(k) ? times(T[k][c]) : around(T[k][c], 0.45) }));
}

const model: Model = { n: Object.values(N).reduce((a, b) => a + b, 0), checks: {} };
for (const id of Object.keys(FEATURES))
  model.checks[id] = fit(id, KINDS.flatMap((k) => Array.from({ length: N[k] }, () => ({ p: sample(id, k), touch: false, y: k === "casual" || k === "careful" ? 0 : 1, w: 1 }))));
writeFileSync(new URL("../src/lib/model.seed.json", import.meta.url), JSON.stringify(model) + "\n");
