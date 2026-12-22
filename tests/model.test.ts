import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FEATURES, learn, machineOf, type Model } from "../src/lib/model.ts";

const seed = JSON.parse(readFileSync(new URL("../src/lib/model.seed.json", import.meta.url), "utf8")) as Model;
const mk = (v: Record<string, number>) => Object.keys(FEATURES).map((id) => ({ id, params: FEATURES[id].filter((k) => k in v).map((k) => ({ k, v: v[k] })) }));
const script = mk({ offset: 0, hold: 1, detour: 0, firstTap: 50, rhythm: 0, tileOffset: 0, path: 0, tremor: 0, firstKey: 50, keyJitter: 0, keyHold: 0, targetOffset: 0, angleOffset: 0, speed: 0 });
const careful = mk({ offset: 2.5, hold: 70, detour: 5, firstTap: 900, rhythm: 18, tileOffset: 6, path: 10, tremor: 2.5, firstKey: 1000, keyJitter: 45, keyHold: 14, targetOffset: 0.9, angleOffset: 0.9, speed: 38 });
const casual = mk({ offset: 7, hold: 100, detour: 18, firstTap: 1700, rhythm: 45, tileOffset: 14, path: 30, tremor: 6, pauses: 2, firstKey: 1900, keyJitter: 110, keyHold: 28, targetOffset: 2.2, angleOffset: 2.2, speed: 65, reversals: 1 });
const overall = (m: Model, r: typeof script) => Math.exp(r.reduce((a, x) => a + Math.log(Math.max(1, machineOf(m, x.id, x.params))), 0) / r.length);

test("the model ranks script > careful > casual, with room in between", () => {
  const [a, b, c] = [script, careful, casual].map((r) => overall(seed, r));
  console.log({ script: a, careful: b, casual: c });
  assert.ok(a >= 90, `script ${a}`);
  assert.ok(b > 25 && b < 80, `careful ${b}`);
  assert.ok(c < 20, `casual ${c}`);
});
test("more noise never looks more like a machine", () => {
  for (const id of Object.keys(FEATURES)) assert.ok(seed.checks[id].w.slice(0, -1).every((w) => w <= 0));
});
test("learning a failure makes the same movements look more human, less and less each time", () => {
  let m = seed, prev = Infinity;
  for (let i = 0; i < 40; i++) {
    const next = learn(m, careful);
    const gain = overall(m, careful) - overall(next, careful);
    assert.ok(gain > 0 && gain < prev, `step ${i}: ${gain}`);
    if (!i) console.log("first step", gain);
    prev = gain;
    m = next;
  }
  assert.equal(m.learned, 40);
  assert.ok(overall(m, script) > 60, `script after 40: ${overall(m, script)}`);
  console.log("script after 40", overall(m, script));
});
test("skipped checks leave their model untouched", () => {
  const m = learn(seed, careful.slice(0, 1));
  assert.deepEqual(m.checks.grid, seed.checks.grid);
  assert.notDeepEqual(m.checks.checkbox.w, seed.checks.checkbox.w);
});
