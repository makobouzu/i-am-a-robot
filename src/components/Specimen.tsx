"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { T } from "@/lib/i18n";
import { fmt } from "@/lib/metrics";
import { keepModel, learn, machineOf, type Model } from "@/lib/model";
import { ORDER, yourRun } from "@/lib/recorded";
import { robotPct } from "@/lib/rank";
import type { TestResult } from "./ui";
import Trace from "./Trace";

export interface Kept {
  no: number;
  before: number; // human %
  after: number;
}
const human = (m: Model, results: TestResult[]) =>
  100 - robotPct(ORDER.map((id) => { const r = results.find((x) => x.id === id); return r ? machineOf(m, id, r.params) : 0; }));

/**
 * The ending. In Out of Distribution people collect the failures of an AI; here an AI collects yours.
 * With your consent the model really learns from this attempt, then judges the same movements again.
 */
export default function Specimen(p: {
  t: T;
  model: Model;
  results: TestResult[];
  worst: { test: number; text: string } | null;
  kept: Kept | null;
  onKept(k: Kept): void;
  onClose(): void;
}) {
  const { t, model, results, worst, kept } = p;
  const [busy, setBusy] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const run = useMemo(() => yourRun(), []);
  const numbers = results.reduce((n, r) => n + r.params.length, 0);
  const at = worst?.test ?? 0;

  const give = () => {
    if (busy || kept) return;
    setBusy(true);
    timer.current = window.setTimeout(() => {
      const next = learn(model, results);
      keepModel(next);
      p.onKept({ no: next.learned, before: human(model, results), after: human(next, results) });
      setBusy(false);
    }, 1400);
  };

  return (
    <div className="replaySheet" role="dialog" aria-modal="true" aria-label={t.spTitle} onClick={(e) => e.target === e.currentTarget && !busy && p.onClose()}>
      <div className="replayCard specimen">
        {!kept ? (
          <>
            <header><b>{t.spAsk}</b></header>
            <p>{t.spWhat(numbers)}</p>
            <p className="reportNote left">{t.spLocal}</p>
            <div className="row">
              <button className="ghost" onClick={p.onClose} disabled={busy}>{t.spNo}</button>
              <button className="primary" onClick={give} disabled={busy}>{busy ? t.spBusy : t.spYes}</button>
            </div>
          </>
        ) : (
          <>
            <header>
              <b>{t.spNo_(kept.no)}</b>
              <span>{t.spLabel}</span>
            </header>
            <div className="spCard">
              <Trace rec={run[at]} color="var(--human)" label={t.names[at]} />
              <div>
                <small>{t.names[at]}</small>
                <b>{worst?.text ?? t.noTells}</b>
              </div>
            </div>
            <div className="again" role="status">
              <span>{t.spAgain}</span>
              <p>
                <span>{fmt(kept.before, 2)}%</span> → <b>{fmt(kept.after, 2)}%</b> <small>{t.dialHuman}</small>
              </p>
            </div>
            <p className="spEnd">{t.spEnd}</p>
            <div className="row one">
              <button className="primary" onClick={p.onClose}>{t.close}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
