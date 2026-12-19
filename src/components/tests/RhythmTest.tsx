"use client";

import { useEffect, useRef, useState } from "react";
import { Frame, Verdict, type TestProps } from "../ui";
import { BEAT_MS, fmt, RHYTHM_TAPS, rhythmMetrics } from "@/lib/metrics";

type Phase = "idle" | "listen" | "tap" | "done";

export default function RhythmTest(p: TestProps) {
  const { t } = p;
  const [phase, setPhase] = useState<Phase>("idle");
  const [beat, setBeat] = useState(-1); // metronome flash
  const [taps, setTaps] = useState<number[]>([]);
  const [flash, setFlash] = useState(0);
  const ac = useRef<AudioContext | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      ac.current?.close().catch(() => {});
    },
    [],
  );

  const click = (when = 0, hi = false) => {
    const a = ac.current;
    if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.value = hi ? 1760 : 1320;
    const t0 = a.currentTime + when;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
    o.connect(g).connect(a.destination);
    o.start(t0);
    o.stop(t0 + 0.08);
  };

  const start = () => {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ac.current ??= new AC();
      ac.current.resume().catch(() => {});
    } catch {
      ac.current = null; // visual metronome still works
    }
    setTaps([]);
    setPhase("listen");
    for (let i = 0; i < 4; i++) {
      click((i * BEAT_MS) / 1000 + 0.05, i === 0);
      timers.current.push(window.setTimeout(() => setBeat(i), i * BEAT_MS + 50));
    }
    timers.current.push(
      window.setTimeout(() => {
        setBeat(-1);
        setPhase("tap");
      }, 4 * BEAT_MS - 120),
    );
  };

  const tap = (ts: number) => {
    if (phase !== "tap") return;
    setFlash((f) => f + 1);
    setTaps((a) => {
      const n = [...a, ts];
      if (n.length >= RHYTHM_TAPS + 1) setPhase("done");
      return n;
    });
  };

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        tap(e.timeStamp);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  const res = phase === "done" ? rhythmMetrics(taps) : null;
  const lines = res
    ? [t.rhySd(fmt(res.sdMs, 1)), t.rhyDrift(fmt(Math.abs(res.driftMs), 1), res.driftMs < 0 ? t.rhyFaster : t.rhySlower)]
    : [];
  const left = Math.max(0, RHYTHM_TAPS + 1 - taps.length);

  return (
    <Frame
      t={t}
      step={p.step}
      total={p.total}
      title={t.rhyTitle}
      hint={res ? undefined : t.rhyHint}
      footer={
        res ? (
          <>
            <button className="ghost" onClick={start}>{t.retry}</button>
            <button className="primary" onClick={() => p.onDone({ id: "rhythm", score: res.score, lines })}>{t.next}</button>
          </>
        ) : phase === "idle" ? (
          <>
            <button className="ghost" onClick={p.onSkip}>{t.skip}</button>
            <button className="primary" onClick={start}>{t.rhyStart}</button>
          </>
        ) : (
          <button className="ghost" onClick={p.onSkip}>{t.skip}</button>
        )
      }
    >
      {res ? (
        <Verdict t={t} score={res.score} lines={lines} note={t.rhyView}>
          <Bars iv={res.intervals} />
        </Verdict>
      ) : (
        <button
          className={`tapPad ${phase}`}
          onPointerDown={(e) => tap(e.timeStamp)}
          disabled={phase === "idle"}
          aria-label="Tap"
        >
          <span className="dots" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <i key={i} className={beat >= i ? "on" : ""} />
            ))}
          </span>
          <b key={flash} className="pulse" />
          <span className="tapLabel">
            {phase === "idle" ? `♪ ${t.rhySound}` : phase === "listen" ? t.rhyListen : taps.length === 0 ? t.rhyGo : t.rhyLeft(left)}
          </span>
        </button>
      )}
    </Frame>
  );
}

function Bars({ iv }: { iv: number[] }) {
  const lo = BEAT_MS - 120;
  const hi = BEAT_MS + 120;
  const y = (v: number) => 100 - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * 100;
  return (
    <svg className="bars" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <line x1="0" x2="100" y1={y(BEAT_MS)} y2={y(BEAT_MS)} className="ideal" />
      {iv.map((v, i) => {
        const w = 100 / iv.length;
        const yy = y(v);
        const y0 = y(BEAT_MS);
        return <rect key={i} x={i * w + w * 0.2} width={w * 0.6} y={Math.min(yy, y0)} height={Math.max(0.6, Math.abs(yy - y0))} />;
      })}
    </svg>
  );
}
