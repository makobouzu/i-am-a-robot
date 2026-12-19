import { test } from "node:test";
import assert from "node:assert/strict";
import { lineMetrics, makeBaseline, randomMetrics, rhythmMetrics, signatureMetrics, pandaMetrics, PASS, type Pt } from "../src/lib/metrics.ts";

test("a perfect machine line passes, a shaky one does not", () => {
  const s = { x: 0, y: 0 }, e = { x: 300, y: 0 };
  const perfect: Pt[] = Array.from({ length: 101 }, (_, i) => ({ x: i * 3, y: 0, t: i * 10 }));
  assert.ok(lineMetrics(perfect, s, e).score >= PASS);
  const shaky: Pt[] = perfect.map((p, i) => ({ ...p, y: Math.sin(i) * 3, t: p.t + (i % 3) * 4 }));
  assert.ok(lineMetrics(shaky, s, e).score < 60);
});

test("human-like digits rank low; machine digits rank higher on average", () => {
  const base = makeBaseline();
  const human = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 7, 3, 1, 2];
  assert.ok(randomMetrics(human, base).score < 5);
  let sum = 0;
  for (let k = 0; k < 200; k++) sum += randomMetrics(Array.from({ length: 24 }, () => Math.floor(Math.random() * 10)), base).rank;
  assert.ok(sum / 200 > 35 && sum / 200 < 65);
});

test("metronome-perfect taps pass", () => {
  const taps = Array.from({ length: 17 }, (_, i) => i * 500);
  assert.ok(rhythmMetrics(taps).score >= PASS);
  const human = taps.map((t, i) => t + (i % 2 ? 22 : -15));
  assert.ok(rhythmMetrics(human).score < 30);
});

test("identical signatures overlap 100%", () => {
  const st = [Array.from({ length: 40 }, (_, i) => ({ x: 20 + i * 6, y: 150 + Math.sin(i / 3) * 40, t: i * 12 }))];
  assert.equal(signatureMetrics(st, st, 300).score, 100);
  const moved = [st[0].map((p) => ({ ...p, x: p.x + 8 }))];
  assert.ok(signatureMetrics(st, moved, 300).score < 60);
});

test("panda: perfect detector 100, inverted 0", () => {
  const truth = [true, false, true, false, false, true, false, false, false];
  assert.equal(pandaMetrics(truth, truth).score, 100);
  assert.equal(pandaMetrics(truth.map((v) => !v), truth).score, 0);
});
