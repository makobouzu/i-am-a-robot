"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Frame, Verdict, type TestProps } from "../ui";
import { fmt, makeBaseline, randomMetrics, RANDOM_N } from "@/lib/metrics";

const KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, -1, 0, -2]; // -1 empty, -2 backspace

export default function RandomTest(p: TestProps) {
  const { t } = p;
  const base = useMemo(() => makeBaseline(), []);
  const [d, setD] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const res = useMemo(() => (done ? randomMetrics(d, base) : null), [done, d, base]);

  const press = useCallback(
    (k: number) => {
      if (done) return;
      if (k === -2) setD((a) => a.slice(0, -1));
      else if (k >= 0) setD((a) => (a.length < RANDOM_N ? [...a, k] : a));
    },
    [done],
  );

  useEffect(() => {
    if (d.length === RANDOM_N && !done) {
      const id = setTimeout(() => setDone(true), 250);
      return () => clearTimeout(id);
    }
  }, [d, done]);

  // physical keyboard too
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(Number(e.key));
      else if (e.key === "Backspace") press(-2);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [press]);

  const lines = res
    ? [
        t.rndRepeats(res.repeats, fmt(res.expRepeats, 1)),
        t.rndSteps(res.steps, fmt(res.expSteps, 1)),
        t.rndFav(String(res.fav), res.favCount),
        t.rndRank(fmt(res.rank, 0)),
      ]
    : [];

  const retry = () => {
    setD([]);
    setDone(false);
  };

  return (
    <Frame
      t={t}
      step={p.step}
      total={p.total}
      title={t.rndTitle}
      hint={res ? undefined : t.rndHint}
      footer={
        res ? (
          <>
            <button className="ghost" onClick={retry}>{t.retry}</button>
            <button className="primary" onClick={() => p.onDone({ id: "random", score: res.score, lines })}>{t.next}</button>
          </>
        ) : (
          <button className="ghost" onClick={p.onSkip}>{t.skip}</button>
        )
      }
    >
      <div className="digits" aria-live="polite">
        {Array.from({ length: RANDOM_N }, (_, i) => {
          const v = d[i];
          const rep = res && i > 0 && d[i] === d[i - 1];
          const step = res && i > 0 && Math.abs(d[i] - d[i - 1]) === 1;
          return (
            <span key={i} className={`${v === undefined ? "empty" : ""} ${step ? "mark" : ""} ${rep ? "rep" : ""}`}>
              {v ?? ""}
            </span>
          );
        })}
      </div>
      {res ? (
        <Verdict t={t} score={res.score} lines={lines} note={t.rndNote} />
      ) : (
        <div className="keypad">
          {KEYS.map((k, i) =>
            k === -1 ? (
              <span key={i} />
            ) : (
              <button key={i} onClick={() => press(k)} aria-label={k === -2 ? "Delete" : String(k)}>
                {k === -2 ? "⌫" : k}
              </button>
            ),
          )}
        </div>
      )}
    </Frame>
  );
}
