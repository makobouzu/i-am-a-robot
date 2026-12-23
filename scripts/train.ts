/**
 * Trains the judge on recordings only → src/lib/model.seed.json
 *   node --experimental-strip-types scripts/train.ts [data/human.json]
 *
 * data/human.json    exported from /admin: real people, recorded on /record
 * data/machine.json  real automated runs of the same page (instant, linear, "humanised" scripts) and the AI's own runs
 * Both sides count the same in total, however many recordings each has.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { FEATURES, machineOf, type Model } from "../src/lib/model.ts";
import { fit, type Row } from "./fit.ts";

type Check = { touch: boolean; p: Record<string, number> };
const NEED = 20;
const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const human: Record<string, Check>[] = read(process.argv[2] ?? "data/human.json");
const machine: { kind: string; c: Record<string, Check> }[] = read("data/machine.json");
if (human.length < NEED) {
  console.error(`${human.length} people recorded; at least ${NEED} are needed. Nothing was changed.`);
  process.exit(1);
}
const TOTAL = 150; // each side weighs as much as this many samples
const list = (c: Check) => Object.entries(c.p).map(([k, v]) => ({ k, v }));
const rows = (id: string, H: typeof human): Row[] => {
  const h = H.filter((x) => x[id]), m = machine.filter((x) => x.c[id]);
  return [
    ...h.map((x): Row => ({ p: list(x[id]), touch: x[id].touch, y: 0, w: TOTAL / h.length })),
    ...m.map((x): Row => ({ p: list(x.c[id]), touch: x.c[id].touch, y: 1, w: TOTAL / m.length })),
  ];
};
const train = (H: typeof human): Model => ({ n: H.length + machine.length, checks: Object.fromEntries(Object.keys(FEATURES).map((id) => [id, fit(id, rows(id, H))])) });
const overall = (m: Model, c: Record<string, Check>) => {
  const v = Object.keys(FEATURES).map((id) => (c[id] ? Math.max(1, machineOf(m, id, list(c[id]), c[id].touch)) : 1));
  return Math.exp(v.reduce((a, x) => a + Math.log(x), 0) / v.length);
};
// each person judged by a model that has not seen them
const people = human.map((h, i) => overall(train(human.filter((_, j) => j !== i)), h)).sort((a, b) => a - b);
const q = (f: number) => people[Math.round(f * (people.length - 1))].toFixed(0);
const model = train(human);
console.log(`people, robot %: lowest ${q(0)} · middle ${q(0.5)} · highest ${q(1)}`);
for (const k of new Set(machine.map((x) => x.kind))) {
  const s = machine.filter((x) => x.kind === k).map((x) => overall(model, x.c));
  console.log(`${k}: ${(s.reduce((a, b) => a + b, 0) / s.length).toFixed(0)}`);
}
console.log("If people come out too low or too high, adjust EASE in src/lib/model.ts.");
writeFileSync("src/lib/model.seed.json", JSON.stringify(model) + "\n");
