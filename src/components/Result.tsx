"use client";

import { useEffect, useMemo, useState } from "react";
import type { T } from "@/lib/i18n";
import { fmt, humanScore, type Param } from "@/lib/metrics";
import { observerStats } from "@/lib/observer";
import type { TestResult } from "./ui";

const ORDER = ["checkbox", "grid", "text", "slide", "rotate"];

const show = (p: Param) => `${fmt(p.v, p.d)}${p.unit === "×" ? "×" : ` ${p.unit}`}`;

export default function Result(p: { t: T; results: TestResult[]; onAgain(): void }) {
  const { t } = p;
  const rows = ORDER.map((id, i) => ({ id, name: t.names[i], r: p.results.find((x) => x.id === id) }));
  const score = humanScore(rows.map((r) => r.r?.score ?? 0)); // skipped = 0% machine
  const robot = score === 0;
  const scoreTxt = score.toFixed(1);
  const stats = useMemo(() => observerStats(), []);
  const serial = useMemo(() => Math.floor(Math.random() * 1e8).toString().padStart(8, "0"), []);
  const [copied, setCopied] = useState(false);
  const [cert, setCert] = useState<{ blob: Blob; url: string } | null>(null);
  const [certOpen, setCertOpen] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => () => { if (cert) URL.revokeObjectURL(cert.url); }, [cert]);

  const url = typeof window !== "undefined" ? window.location.origin : "";
  const share = async () => {
    const text = t.shareText(scoreTxt);
    try {
      if (navigator.share) {
        await navigator.share({ title: "i am (not) a robot", text, url });
        return;
      }
    } catch {
      return; // cancelled
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  };
  const openCert = async () => {
    setCertOpen(true);
    if (cert) return;
    const blob = await certificate({ t, scoreTxt, robot, stats, url, rows, serial });
    if (blob) setCert({ blob, url: URL.createObjectURL(blob) });
  };
  const save = async () => {
    if (!cert) return;
    const file = new File([cert.blob], `i-am-not-a-robot-${serial}.png`, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "i am (not) a robot" });
        return;
      }
    } catch {
      return;
    }
    const a = document.createElement("a");
    a.href = cert.url;
    a.download = file.name;
    a.click();
  };

  return (
    <section className={`reveal ${robot ? "robot" : "human"}`}>
      <div className="scoreRow">
        <div className="score">
          <small>{t.scoreLabel}</small>
          <b>{scoreTxt}</b>
        </div>
        <div className="verdictText">
          <b>{robot ? t.bot : t.human}</b>
          <span>{robot ? t.welcome : t.denied}</span>
        </div>
      </div>
      <div className="scale" aria-hidden>
        <span>0.0</span>
        <i>
          <em style={{ left: `${score * 100}%` }} />
        </i>
        <span>1.0</span>
      </div>
      <p className="scoreNote">{t.scoreNote}</p>

      <h2 className="watched">{t.watched}</h2>
      <p className="stats">{t.stats(stats.moves, stats.hesitations, fmt(stats.meanPause / 1000, 2))}</p>

      <div className="report" aria-label={t.tellsTitle}>
        {rows.map((row) => (
          <button
            key={row.id}
            className={`test ${row.r ? "" : "skipped"} ${open === row.id ? "open" : ""}`}
            onClick={() => setOpen(open === row.id ? null : row.id)}
            aria-expanded={open === row.id}
          >
            <span className="testHead">
              <b>{row.name}</b>
              <span>{row.r ? t.robotPct(fmt(row.r.score, 0)) : t.skipped}</span>
            </span>
            <span className="gauge" aria-hidden>
              <small>{t.gRobot}</small>
              <i>
                <em style={{ left: `${100 - (row.r?.score ?? 0)}%` }} />
              </i>
              <small>{t.gHuman}</small>
            </span>
            {row.r && (
              <span className="chips">
                {row.r.params.map((pm) => (
                  <span key={pm.k} className="chip" style={{ ["--a" as string]: pm.acc / 100 }} title={t.params[pm.k]}>
                    <span className="short">{open === row.id ? t.params[pm.k] : t.short[pm.k]}:</span>
                    <span className="val">{show(pm)}</span>
                  </span>
                ))}
              </span>
            )}
          </button>
        ))}
        <p className="reportHint">{t.tapHint}</p>
      </div>

      <div className="actions">
        <button className="ghost" onClick={p.onAgain}>{t.again}</button>
        <button className="ghost" onClick={openCert}>{t.cert}</button>
        <button className="primary" onClick={share}>{copied ? t.copied : t.share}</button>
      </div>

      {certOpen && (
        <div
          className="certSheet"
          role="dialog"
          aria-modal="true"
          aria-label={robot ? t.certTitleBot : t.certTitle}
          onClick={(e) => e.target === e.currentTarget && setCertOpen(false)}
        >
          {cert ? <img src={cert.url} alt={robot ? t.certTitleBot : t.certTitle} /> : <span className="placeholder">…</span>}
          <div className="row">
            <button className="ghost" onClick={() => setCertOpen(false)}>{t.close}</button>
            <button className="ghost" onClick={save} disabled={!cert}>{t.save}</button>
            <button className="primary" onClick={share}>{copied ? t.copied : t.share}</button>
          </div>
        </div>
      )}
    </section>
  );
}

/** 1080×1350 PNG certificate: stamp, score and every measured parameter (drawn locally) */
async function certificate(o: {
  t: T;
  scoreTxt: string;
  robot: boolean;
  stats: ReturnType<typeof observerStats>;
  url: string;
  rows: { name: string; r?: TestResult }[];
  serial: string;
}) {
  await document.fonts?.ready;
  const W = 1080, H = 1350, M = 88;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const font = getComputedStyle(document.documentElement).getPropertyValue("--font").trim() || "Roboto, Arial, sans-serif";
  const ink = "#202124", dim = "#5f6368", line = "#dadce0", accent = o.robot ? "#1a73e8" : "#d93025";
  const F = (w: number, px: number) => `${w} ${px}px ${font}`;

  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = ink;
  g.lineWidth = 2;
  g.strokeRect(44, 44, W - 88, H - 88);

  g.fillStyle = dim;
  g.font = F(400, 24);
  g.fillText(o.robot ? o.t.certTitleBot : o.t.certTitle, M, 132);
  g.textAlign = "right";
  g.fillText(`No. ${o.serial}  ·  ${new Date().toISOString().slice(0, 10)}`, W - M, 132);
  g.textAlign = "left";
  g.fillStyle = ink;
  g.font = F(400, 60);
  g.fillText("i am (not) a robot", M - 3, 214);

  g.fillStyle = dim;
  g.font = F(400, 24);
  g.fillText(o.t.scoreLabel, M, 286);
  g.fillStyle = ink;
  g.font = F(400, 132);
  g.fillText(o.scoreTxt, M - 6, 400);
  g.font = F(500, 34);
  g.fillText(o.robot ? o.t.bot : o.t.human, 400, 344);
  g.fillStyle = accent;
  g.font = F(400, 30);
  g.fillText(o.robot ? o.t.welcome : o.t.denied, 400, 388);

  g.fillStyle = ink;
  g.font = F(400, 24);
  g.fillText(o.t.certBody, M, 470, W - 2 * M);
  let y = 534;
  const colV = W - M;
  for (const row of o.rows) {
    g.strokeStyle = line;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(M, y - 34);
    g.lineTo(W - M, y - 34);
    g.stroke();
    g.fillStyle = row.r ? ink : dim;
    g.font = F(500, 26);
    g.fillText(row.name, M, y);
    g.textAlign = "right";
    g.font = F(400, 24);
    g.fillStyle = dim;
    g.fillText(row.r ? o.t.robotPct(fmt(row.r.score, 0)) : o.t.skipped, colV, y);
    g.textAlign = "left";
    y += 34;
    for (const pm of row.r?.params ?? []) {
      g.fillStyle = dim;
      g.font = F(400, 22);
      g.fillText(o.t.params[pm.k], M, y, 560);
      g.fillStyle = ink;
      g.textAlign = "right";
      g.fillText(show(pm), colV, y);
      g.textAlign = "left";
      y += 28;
    }
    y += 22;
  }

  g.fillStyle = dim;
  g.font = F(400, 20);
  g.fillText(o.t.stats(o.stats.moves, o.stats.hesitations, fmt(o.stats.meanPause / 1000, 2)), M, H - 112, W - 2 * M);
  g.fillText(o.url.replace(/^https?:\/\//, ""), M, H - 80);
  g.textAlign = "right";
  g.fillText("Not affiliated with any CAPTCHA provider.", W - M, H - 80);
  return new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
}
