"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Frame, OK_MS, rng, useSquare, type TestProps } from "../ui";
import { ICONS } from "../icons";
import { fmt, gridMetrics } from "@/lib/metrics";

const TARGETS = ["light", "bike", "car"];
const OTHERS = ["tree", "house", "hydrant", "boat", "bench"];
// spoken labels: screen readers (and, fittingly, bots) can read the answer
const LABEL: Record<string, string> = { light: "traffic light", bike: "bicycle", car: "car", tree: "tree", house: "house", hydrant: "fire hydrant", boat: "boat", bench: "bench" };
const TINTS = ["#c9cbbf", "#b9c4c9", "#cfc6b8", "#bfc9bb", "#c4bfc9", "#d2cdc0"];

function makeRound(seed: number) {
  const r = rng(seed);
  const target = TARGETS[Math.floor(r() * TARGETS.length)];
  const n = 3 + Math.floor(r() * 2);
  const pool = [...OTHERS, ...TARGETS.filter((x) => x !== target)];
  const tiles = Array.from({ length: 9 }, (_, i) => (i < n ? target : pool[Math.floor(r() * pool.length)]));
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return {
    target,
    tiles: tiles.map((kind) => ({ kind, tint: TINTS[Math.floor(r() * TINTS.length)], rot: (r() - 0.5) * 16, sc: 0.8 + r() * 0.25 })),
  };
}

export default function GridTest(p: TestProps) {
  const { t } = p;
  const [round, setRound] = useState(0);
  const g = useMemo(() => makeRound((Date.now() ^ (round * 7919)) >>> 0), [round]);
  const [sel, setSel] = useState<boolean[]>(() => new Array(9).fill(false));
  const [status, setStatus] = useState<"ok" | "bad" | null>(null);
  const [boxRef, size] = useSquare<HTMLDivElement>(400);
  const shown = useRef(0);
  const taps = useRef<number[]>([]);
  const offs = useRef<number[]>([]);

  useEffect(() => {
    shown.current = performance.now();
    taps.current = [];
    offs.current = [];
  }, [round]);

  const tap = (i: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (status === "ok") return;
    setStatus(null);
    const r = e.currentTarget.getBoundingClientRect();
    taps.current.push(e.timeStamp);
    offs.current.push(Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)));
    setSel((s) => s.map((v, j) => (j === i ? !v : v)));
  };

  const verify = (e: React.MouseEvent) => {
    const ok = g.tiles.every((x, i) => (x.kind === g.target) === sel[i]);
    if (!ok) {
      setStatus("bad");
      setSel(new Array(9).fill(false));
      setRound((n) => n + 1);
      return;
    }
    taps.current.push(e.timeStamp);
    const m = gridMetrics(shown.current, taps.current, offs.current);
    setStatus("ok");
    setTimeout(() => p.onDone({ id: "grid", score: m.score, tell: t.tGrid(fmt(m.firstDelay, 0), fmt(m.cv * 100, 0)) }), OK_MS);
  };

  return (
    <Frame
      t={t}
      step={p.step}
      total={p.total}
      title={t.gridTitle(t.things[g.target])}
      hint={t.gridHint}
      status={status}
      footer={
        <>
          <button className="ghost" onClick={p.onSkip}>{t.skip}</button>
          <button className="primary" onClick={verify} disabled={status === "ok"}>{t.verify}</button>
        </>
      }
    >
      <div className="pad" ref={boxRef}>
        <div className="grid" style={{ width: size, height: size }}>
          {g.tiles.map((x, i) => {
            const Icon = ICONS[x.kind];
            return (
              <button
                key={`${round}-${i}`}
                className={`cell ${sel[i] ? "picked" : ""}`}
                onPointerDown={(e) => tap(i, e)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setSel((s) => s.map((v, j) => (j === i ? !v : v)))}
                aria-pressed={sel[i]}
                aria-label={LABEL[x.kind]}
                style={{ background: x.tint }}
              >
                <svg viewBox="0 0 100 100" aria-hidden style={{ transform: `rotate(${x.rot}deg) scale(${x.sc})` }}>
                  <Icon />
                </svg>
              </button>
            );
          })}
        </div>
      </div>
    </Frame>
  );
}
