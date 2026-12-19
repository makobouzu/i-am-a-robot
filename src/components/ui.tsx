"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { fmt, PASS } from "@/lib/metrics";
import type { T } from "@/lib/i18n";

export interface TestResult {
  id: string;
  score: number;
  /** short human-readable tells, already localised */
  lines: string[];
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
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <section className="frame" aria-label={p.title}>
      <header className="frameHead">
        <div className="frameMeta">
          <span>{p.t.proveHead}</span>
          <span className="stepNo">{p.t.step(p.step, p.total)}</span>
        </div>
        <h2>{p.title}</h2>
        {p.hint && <p>{p.hint}</p>}
      </header>
      <div className="frameBody">{p.children}</div>
      <footer className="frameFoot">{p.footer}</footer>
    </section>
  );
}

/** Per-test verdict, shown inside the frame body. */
export function Verdict(p: { t: T; score: number; lines: string[]; children?: ReactNode; note?: string }) {
  const pass = p.score >= PASS;
  return (
    <div className={`verdict ${pass ? "pass" : "fail"}`} role="status">
      <div className="verdictTop">
        <span className="stamp">{pass ? p.t.passed : p.t.humanNoise}</span>
        <span className="pct">
          <small>{p.t.machine}</small>
          {fmt(p.score, 1)}
          <i>%</i>
        </span>
      </div>
      <div className="meter" aria-hidden>
        <span style={{ transform: `scaleX(${p.score / 100})` }} />
        <b style={{ left: `${PASS}%` }} />
      </div>
      {p.children && <div className="verdictViz">{p.children}</div>}
      <ul className="tells">
        {p.lines.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      {p.note && <p className="note">{p.note}</p>}
    </div>
  );
}

/** Largest square that fits the element — keeps every test on one phone screen.
 *  Returns a callback ref, so it re-measures when the measured element is swapped. */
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
