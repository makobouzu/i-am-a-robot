"use client";

import { useEffect, useMemo, useState } from "react";
import type { T } from "@/lib/i18n";
import { amount, type Move } from "@/lib/moves";
import MoveView from "./MoveView";
import { machineOf, type Model } from "@/lib/model";
import SEED from "@/lib/model.seed.json";
import { AI_NAME, runOf } from "@/lib/puzzle";
import { CHECKS } from "@/lib/moves";

/** the AI's robot % on the check this move was made on */
const aiPct = (m: { s: number; c: number }) => {
  const r = runOf(m.s)?.results.find((x) => x.id === CHECKS[m.c]);
  return r ? String(Math.round(machineOf(SEED as Model, r.id, r.params))) : null;
};
function Legend({ t, who, m }: { t: T; who: string; m: Omit<Move, "id"> }) {
  const a = aiPct(m);
  return (
    <p className="replayLegend">
      <span className="you">{t.aiScore(who, String(m.r))}</span>
      {a && <span className="ideal">{t.aiScore(AI_NAME, a)}</span>}
    </p>
  );
}

const KEY = "iar.moves"; // the keys to take your own moves back: { id: key }
const readKeys = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
};
const writeKeys = (k: Record<string, string>) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(k));
  } catch {
    /* storage unavailable: it can still be taken back until the page closes */
  }
};

/** Everyone's human moments: a page of small drawings; tap one and it moves again as it did. */
export default function Archive({ t, mine, left, onLeft, onClose }: { t: T; mine: Omit<Move, "id"> | null; left: string | null; onLeft(id: string | null): void; onClose(): void }) {
  const [moves, setMoves] = useState<Move[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [per, setPer] = useState(6);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<Move | null>(null);
  const [run, setRun] = useState(1);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const [keys, setKeys] = useState<Record<string, string>>({});

  useEffect(() => {
    setKeys(readKeys());
    fetch("/api/moves")
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        setMoves(((await r.json()) as { moves: Move[] }).moves);
      })
      .catch(() => {
        setOffline(true);
        setMoves([]);
      });
    const fit = () => setPer(innerWidth >= 760 ? 8 : innerHeight < 620 ? 4 : 6);
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, []);

  // yours first, straight after you leave it (the shared list may lag a few seconds)
  const list = useMemo(() => {
    const all = moves ?? [];
    const own = left && mine ? [{ id: left, ...mine }] : [];
    return [...own, ...all.filter((m) => m.id !== left)];
  }, [moves, left, mine]);
  const preview = useMemo(() => (mine ? { id: "", ...mine } : null), [mine]);
  const pages = Math.max(1, Math.ceil(list.length / per));
  const at = Math.min(page, pages - 1);
  const said = (m: Move) => t.tell[m.k]?.(amount(m.k, m.v)) ?? amount(m.k, m.v);
  const isMine = (m: Move) => m.id === left || m.id in keys;

  const give = async () => {
    if (!mine || busy) return;
    setBusy(true);
    setErr(false);
    try {
      const r = await fetch("/api/moves", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(mine) });
      if (r.status === 503) onLeft("here"); // no storage on this deployment: shown on this screen only
      else if (!r.ok) throw new Error(String(r.status));
      else {
        const j = (await r.json()) as { id: string; key: string };
        const k = { ...readKeys(), [j.id]: j.key };
        writeKeys(k);
        setKeys(k);
        onLeft(j.id);
      }
      setAsk(false);
      setPage(0);
    } catch {
      setErr(true);
    }
    setBusy(false);
  };
  const takeBack = async (m: Move) => {
    if (busy) return;
    setBusy(true);
    setErr(false);
    try {
      if (keys[m.id]) {
        const r = await fetch("/api/moves", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: m.id, key: keys[m.id] }) });
        if (!r.ok) throw new Error(String(r.status));
        const k = { ...readKeys() };
        delete k[m.id];
        writeKeys(k);
        setKeys(k);
      }
      setMoves((a) => (a ?? []).filter((x) => x.id !== m.id));
      if (m.id === left) onLeft(null);
      setOpen(null);
    } catch {
      setErr(true);
    }
    setBusy(false);
  };

  return (
    <div className="archive" role="dialog" aria-modal="true" aria-label={t.arTitle}>
      <header>
        <h2>{t.arTitle}</h2>
        <button onClick={onClose} aria-label={t.close}>×</button>
      </header>
      <p className="arLead">{offline ? t.arOffline : t.arLead}</p>

      {moves === null ? (
        <div className="arEmpty"><span className="spin big" /></div>
      ) : list.length === 0 ? (
        <div className="arEmpty">{t.arEmpty}</div>
      ) : (
        <ul className={`arGrid n${per}`}>
          {list.slice(at * per, at * per + per).map((m) => (
            <li key={m.id}>
              <button onClick={() => { setErr(false); setOpen(m); setRun((r) => r + 1); }} aria-label={`${t.names[m.c]}: ${said(m)}`}>
                <MoveView m={m} />
                <span className="arSaid">{said(m)}</span>
                {isMine(m) && <em>{t.you}</em>}
              </button>
            </li>
          ))}
        </ul>
      )}

      <footer>
        {pages > 1 && (
          <div className="arPages">
            <button className="ghost" onClick={() => setPage(at - 1)} disabled={at === 0} aria-label={t.arPrev}>←</button>
            <span>{at + 1} / {pages}</span>
            <button className="ghost" onClick={() => setPage(at + 1)} disabled={at === pages - 1} aria-label={t.arNext}>→</button>
          </div>
        )}
        {mine && !left && <button className="primary" onClick={() => { setErr(false); setAsk(true); }}>{t.arGive}</button>}
      </footer>

      {open && (
        <div className="replaySheet" role="dialog" aria-modal="true" aria-label={said(open)} onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
          <div className="replayCard moveCard">
            <header>
              <b>{said(open)}</b>
              <span>{t.names[open.c]}</span>
            </header>
            <button className="movePlay" onClick={() => setRun((r) => r + 1)} aria-label={t.replay}>
              <MoveView m={open} play={run} ai w={320} h={360} />
            </button>
            <Legend t={t} who={isMine(open) ? t.you : t.arThem} m={open} />
            {err && <p className="arErr" role="alert">{t.arErr}</p>}
            <div className="row">
              {isMine(open) ? <button className="ghost" onClick={() => takeBack(open)} disabled={busy}>{t.arBack}</button> : <button className="ghost" onClick={() => setOpen(null)}>{t.close}</button>}
              <button className="primary" onClick={() => (isMine(open) ? setOpen(null) : setRun((r) => r + 1))}>{isMine(open) ? t.close : t.replay}</button>
            </div>
          </div>
        </div>
      )}

      {ask && mine && (
        <div className="replaySheet" role="dialog" aria-modal="true" aria-label={t.arGive} onClick={(e) => e.target === e.currentTarget && !busy && setAsk(false)}>
          <div className="replayCard moveCard">
            <header><b>{t.arAsk}</b></header>
            <MoveView m={preview!} play={1} ai w={320} h={220} />
            <Legend t={t} who={t.you} m={mine} />
            <p className="arWhat">{t.arWhat}</p>
            {err && <p className="arErr" role="alert">{t.arErr}</p>}
            <div className="row">
              <button className="ghost" onClick={() => setAsk(false)} disabled={busy}>{t.arNo}</button>
              <button className="primary" onClick={give} disabled={busy}>{busy ? "…" : t.arYes}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
