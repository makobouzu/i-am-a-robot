"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { T } from "@/lib/i18n";

import type { Param } from "@/lib/metrics";

export interface TestResult {
  id: string;
  score: number; // machine% (mean of the params' accuracy)
  params: Param[];
}

export interface TestProps {
  t: T;
  step: number;
  total: number;
  onDone(r: TestResult): void;
  onSkip(): void;
}

/** The challenge frame — a parody of the familiar verification pop-up. */
export function Frame(p: {
  t: T;
  step: number;
  total: number;
  title: string;
  hint?: string;
  status?: "ok" | "bad" | null;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <section className="frame" aria-label={p.title}>
      <header className="frameHead">
        <div className="frameMeta">
          <span>{p.t.head}</span>
          <span className="stepNo">{p.t.step(p.step, p.total)}</span>
        </div>
        <h2>{p.title}</h2>
        {p.hint && <p>{p.hint}</p>}
        {p.t.tips[p.step - 1] && (
          <p className="robotTip">
            <b>{p.t.tipLabel}</b> {p.t.tips[p.step - 1]}
          </p>
        )}
      </header>
      <div className="frameBody">
        {p.children}
        {p.status === "ok" && (
          <div className="flash ok" role="status">
            <span>✓</span>
            {p.t.correct}
          </div>
        )}
      </div>
      <footer className="frameFoot">
        {p.status === "bad" && (
          <span className="wrong" role="alert">
            {p.t.wrong}
          </span>
        )}
        {p.footer}
      </footer>
    </section>
  );
}

/** Largest square that fits the element. Callback ref: re-measures when the element changes. */
export function useSquare<E extends HTMLElement>(max = 420) {
  const [el, setEl] = useState<E | null>(null);
  const [size, setSize] = useState(0);
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const s = Math.floor(Math.min(e.contentRect.width, e.contentRect.height, max));
      if (s > 0) setSize((prev) => (Math.abs(prev - s) > 1 ? s : prev));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, max]);
  const ref = useCallback((node: E | null) => setEl(node), []);
  return [ref, size] as const;
}

/** HiDPI canvas setup; returns a 2D context scaled to CSS pixels. */
export function setupCanvas(c: HTMLCanvasElement, w: number, h: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1); // cap at 2× to save memory / battery
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  c.style.width = `${w}px`;
  c.style.height = `${h}px`;
  const g = c.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

export function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** seeded PRNG (mulberry32) so each puzzle is reproducible within a round */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** short pause, then hand over — the "✓ Correct" moment */
export const OK_MS = 650;
