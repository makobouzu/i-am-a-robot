"use client";

import { useEffect, useMemo, useState } from "react";
import type { T } from "@/lib/i18n";
import { fmt, humanScore, type Param } from "@/lib/metrics";
import { observerStats } from "@/lib/observer";
import type { TestResult } from "./ui";

const ORDER = ["checkbox", "grid", "text", "slide", "rotate"];

const show = (p: Param) => `${fmt(p.v, p.d)}${p.unit === "×" ? "×" : ` ${p.unit}`}`;
/** one glyph per measured quantity: target · time · path · rhythm · correction · angle · speed */
const GLYPH: Record<string, string> = {
  offset: "◎", tileOffset: "◎", targetOffset: "◎",
  hold: "◷", firstTap: "◷", firstKey: "◷",
  detour: "↝", rhythm: "♩", keyJitter: "♩",
  reversals: "↺", angleOffset: "∠", speed: "≈",
};
const ideal = (p: Param) => `0${p.unit === "×" ? "×" : ` ${p.unit}`}`;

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
                    <span className="glyph">{GLYPH[pm.k]}</span>
                    {open === row.id && <span className="full">{t.params[pm.k]}</span>}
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
  const W = 1080, H = 1350, M = 76;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const css = getComputedStyle(document.documentElement);
  const mono = css.getPropertyValue("--font-mono").trim() || "monospace";
  const disp = css.getPropertyValue("--font-display").trim() || mono;
  const sans = css.getPropertyValue("--font-parody").trim() || "sans-serif";
  const ink = "#101012", dim = "rgba(16,16,18,0.55)", accent = o.robot ? "#2443ff" : "#ff2a3d";

  g.fillStyle = "#f7f6f1";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(16,16,18,0.05)";
  g.lineWidth = 1;
  for (let x = 0; x < W; x += 30) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); g.stroke(); }
  for (let y = 0; y < H; y += 30) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke(); }
  g.strokeStyle = ink;
  g.lineWidth = 3;
  g.strokeRect(36, 36, W - 72, H - 72);
  g.lineWidth = 1;
  g.strokeRect(46, 46, W - 92, H - 92);

  g.fillStyle = ink;
  g.font = `600 30px ${mono}`;
  g.fillText(o.robot ? o.t.certTitleBot : o.t.certTitle, M, 118);
  g.fillStyle = dim;
  g.font = `400 22px ${mono}`;
  g.textAlign = "right";
  g.fillText(`No. ${o.serial} · ${new Date().toISOString().slice(0, 10)}`, W - M, 118);
  g.textAlign = "left";
  g.fillStyle = ink;
  g.font = `400 56px ${disp}`;
  g.fillText("i am (not) a robot", M - 4, 206);

  g.fillStyle = dim;
  g.font = `400 22px ${mono}`;
  g.fillText(o.t.scoreLabel, M, 268);
  g.fillStyle = accent;
  g.font = `600 140px ${mono}`;
  g.fillText(o.scoreTxt, M - 8, 392);
  g.fillStyle = ink;
  g.font = `600 30px ${mono}`;
  g.fillText(o.robot ? o.t.bot : o.t.human, 420, 326);
  g.fillStyle = accent;
  g.font = `400 26px ${mono}`;
  g.fillText(o.robot ? o.t.welcome : o.t.denied, 420, 368);

  // the report
  g.fillStyle = ink;
  g.font = `400 22px ${sans}`;
  g.fillText(o.t.certBody, M, 452, W - 2 * M);
  let y = 500;
  const colV = 600, colB = 830, bw = W - M - colB;
  for (const row of o.rows) {
    g.fillStyle = row.r ? ink : dim;
    g.font = `600 24px ${mono}`;
    g.fillText(row.name, M, y);
    g.textAlign = "right";
    g.fillText(row.r ? `${fmt(row.r.score, 0)}%` : o.t.skipped, W - M, y);
    g.textAlign = "left";
    g.strokeStyle = "rgba(16,16,18,0.2)";
    g.beginPath();
    g.moveTo(M, y + 10);
    g.lineTo(W - M, y + 10);
    g.stroke();
    y += 38;
    for (const pm of row.r?.params ?? []) {
      g.fillStyle = ink;
      g.font = `400 20px ${mono}`;
      g.fillText(o.t.params[pm.k], M + 16, y, colV - M - 30);
      g.fillText(`${show(pm)} → ${ideal(pm)}`, colV, y, colB - colV - 16);
      g.fillStyle = "rgba(16,16,18,0.12)";
      g.fillRect(colB, y - 14, bw, 12);
      g.fillStyle = accent;
      g.fillRect(colB, y - 14, (bw * pm.acc) / 100, 12);
      y += 30;
    }
    y += 14;
  }

  g.fillStyle = dim;
  g.font = `400 20px ${mono}`;
  g.fillText(o.t.stats(o.stats.moves, o.stats.hesitations, fmt(o.stats.meanPause / 1000, 2)), M, H - 108, W - 2 * M);
  g.fillText(o.url.replace(/^https?:\/\//, ""), M, H - 74);
  g.textAlign = "right";
  g.fillText("Not affiliated with any CAPTCHA provider.", W - M, H - 74);

  // stamp
  g.save();
  g.translate(W - 250, 236);
  g.rotate(-0.12);
  g.globalAlpha = 0.9;
  g.strokeStyle = accent;
  g.fillStyle = accent;
  g.lineWidth = 7;
  g.font = `600 40px ${mono}`;
  const label = o.robot ? o.t.stampBot : o.t.stampHuman;
  const tw = g.measureText(label).width + 44;
  g.strokeRect(-tw / 2, -42, tw, 84);
  g.lineWidth = 2;
  g.strokeRect(-tw / 2 + 8, -34, tw - 16, 68);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(label, 0, 2);
  g.restore();
  return new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
}
