"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Frame, OK_MS, rng, type TestProps } from "../ui";
import { fmt, keystrokeMetrics } from "@/lib/metrics";

const ALPHA = "ACEFHKMNPRTWY369"; // no look-alikes (A/4, X/7…)
const LEN = 6;

function makeRound(seed: number) {
  const r = rng(seed);
  const code = Array.from({ length: LEN }, () => ALPHA[Math.floor(r() * ALPHA.length)]).join("");
  // keypad: every needed character plus fillers, shuffled (11 keys + delete)
  const keys = new Set(code.split(""));
  while (keys.size < 11) keys.add(ALPHA[Math.floor(r() * ALPHA.length)]);
  const pad = [...keys].sort(() => r() - 0.5);
  const glyphs = code.split("").map((c) => ({ c, rot: (r() - 0.5) * 50, dy: (r() - 0.5) * 18, sx: 0.8 + r() * 0.5, sk: (r() - 0.5) * 30 }));
  const wave = Array.from({ length: 8 }, (_, i) => `${i * 30},${40 + (r() - 0.5) * 40}`).join(" ");
  const dots = Array.from({ length: 60 }, () => ({ x: r() * 210, y: r() * 80, s: 0.6 + r() * 1.6 }));
  return { code, pad, glyphs, wave, dots };
}

export default function TextTest(p: TestProps) {
  const { t } = p;
  const [round, setRound] = useState(0);
  const g = useMemo(() => makeRound((Date.now() ^ (round * 104729)) >>> 0), [round]);
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<"ok" | "bad" | null>(null);
  const shown = useRef(0);
  const keys = useRef<number[]>([]);

  useEffect(() => {
    shown.current = performance.now();
    keys.current = [];
    setTyped("");
  }, [round]);

  const press = useCallback(
    (k: string, ts: number) => {
      if (status === "ok") return;
      setStatus(null);
      keys.current.push(ts);
      if (k === "⌫") setTyped((s) => s.slice(0, -1));
      else setTyped((s) => (s.length < LEN ? s + k : s));
    },
    [status],
  );

  const verify = () => {
    if (typed.toUpperCase() !== g.code) {
      setStatus("bad");
      setRound((n) => n + 1);
      return;
    }
    const m = keystrokeMetrics(shown.current, keys.current);
    setStatus("ok");
    setTimeout(() => p.onDone({ id: "text", score: m.score, tell: t.tText(fmt(m.jitter, 0)) }), OK_MS);
  };

  // physical keyboard: only the timing is used, never stored as text beyond this field
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === "Backspace") press("⌫", e.timeStamp);
      else if (e.key === "Enter") verify();
      else if (e.key.length === 1 && ALPHA.includes(e.key.toUpperCase())) press(e.key.toUpperCase(), e.timeStamp);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  return (
    <Frame
      t={t}
      step={p.step}
      total={p.total}
      title={t.textTitle}
      hint={t.textHint}
      status={status}
      footer={
        <>
          <button className="ghost" onClick={p.onSkip}>{t.skip}</button>
          <button className="primary" onClick={verify} disabled={typed.length < LEN || status === "ok"}>{t.verify}</button>
        </>
      }
    >
      <div className="captchaText" aria-label="Distorted characters">
        <svg viewBox="0 0 210 80" aria-hidden>
          {g.dots.map((d, i) => (
            <circle key={i} cx={d.x} cy={d.y} r={d.s} />
          ))}
          {g.glyphs.map((c, i) => (
            <text
              key={i}
              transform={`translate(${22 + i * 33} ${42 + c.dy}) rotate(${c.rot}) skewX(${c.sk})`}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={36 * c.sx}
            >
              {c.c}
            </text>
          ))}
          <polyline points={g.wave} />
        </svg>
      </div>
      <div className="typed" aria-live="polite">
        {Array.from({ length: LEN }, (_, i) => (
          <span key={i} className={typed[i] ? "" : "empty"}>
            {typed[i] ?? ""}
          </span>
        ))}
      </div>
      <div className="keypad letters">
        {[...g.pad, "⌫"].map((k) => (
          <button key={`${round}-${k}`} onPointerDown={(e) => press(k, e.timeStamp)} aria-label={k === "⌫" ? "Delete" : k}>
            {k}
          </button>
        ))}
      </div>
    </Frame>
  );
}
