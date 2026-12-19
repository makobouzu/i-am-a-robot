import { test } from "node:test";
import assert from "node:assert/strict";
import { checkboxMetrics, dragMetrics, gridMetrics, humanScore, keystrokeMetrics, PASS, type Sample } from "../src/lib/metrics.ts";

test("checkbox: dead centre, instant = machine", () => {
  assert.ok(checkboxMetrics(0, 0, 1).score >= PASS);
  assert.ok(checkboxMetrics(6, 110, 1.4).score < 30);
});

test("grid: instant, metronomic, centred taps pass; hesitant ones do not", () => {
  assert.ok(gridMetrics(0, [0, 200, 400, 600, 800], [0, 0, 0, 0]).score >= PASS);
  assert.ok(gridMetrics(0, [1400, 1900, 2800, 3100, 4200], [7, 4, 9, 5]).score < 20);
});

test("keystrokes: perfectly even typing passes", () => {
  assert.ok(keystrokeMetrics(0, [0, 150, 300, 450, 600, 750]).score >= PASS);
  assert.ok(keystrokeMetrics(0, [900, 1100, 1180, 1500, 1620, 1900]).score < 30);
});

test("drag: constant speed straight to the target passes; overshoot does not", () => {
  const perfect: Sample[] = Array.from({ length: 51 }, (_, i) => ({ v: i * 4, t: i * 16 }));
  assert.ok(dragMetrics(perfect, 200, "px", 1.5).score >= PASS);
  const human: Sample[] = [...perfect.slice(0, 40).map((s, i) => ({ ...s, v: s.v * (1 + Math.sin(i) * 0.1) })), { v: 215, t: 700 }, { v: 203, t: 800 }];
  assert.ok(dragMetrics(human, 200, "px", 1.5).score < 40);
});

test("score: 0.0 only when every check passes, else ≥ 0.1", () => {
  assert.equal(humanScore([100, 100, 100, 100, 100]), 0);
  assert.equal(humanScore([100, 100, 100, 100, 98]), 0.1);
  assert.equal(humanScore([0, 0, 0, 0, 0]), 1);
  assert.equal(humanScore([40, 30, 20, 10, 50]), 0.7);
});
