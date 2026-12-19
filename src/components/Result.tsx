"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { T } from "@/lib/i18n";
import { fmt, humanScore } from "@/lib/metrics";
import { getEvents, observerStats, type Ev } from "@/lib/observer";
import { useSquare } from "./ui";
import type { TestResult } from "./ui";

const ORDER = ["checkbox", "grid", "text", "slide", "rotate"];
// one ink per phase: landing, then each test
const INKS = ["#9a9a9a", "#ff2a3d", "#2443ff", "#101012", "#ff7a00", "#00a37a"];
const REPLAY_MS = 5200;

export default function Result(p: { t: T; results: TestResult[]; onAgain(): void }) {
  const { t } = p;
  const rows = ORDER.map((id, i) => ({ id, name: t.names[i], r: p.results.find((x) => x.id === id) }));
  const score = humanScore(rows.map((r) => r.r?.score ?? 0)); // skipped = 0% machine
  const robot = score === 0;
  const scoreTxt = score.toFixed(1);
  const stats = useMemo(() => observerStats(), []);
  const events = useMemo(() => getEvents().slice(), []);
  const [copied, setCopied] = useState(false);
  const [run, setRun] = useState(0);
  const [boxRef, size] = useSquare<HTMLDivElement>(420);
  const cv = useRef<HTMLCanvasElement>(null);

  // the replay — your hand, time-compressed
  useEffect(() => {
    const c = cv.current;
    if (!c || !size || !events.length) return;
    const aspect = innerWidth / innerHeight;
    const W = aspect > 1 ? size : Math.round(size * aspect);
    const H = aspect > 1 ? Math.round(size / aspect) : size;
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = W * dpr;
    c.height = H * dpr;
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const T = events[events.length - 1].t || 1;
    let i = 1;
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const until = ((now - start) / REPLAY_MS) * T;
      drawRange(g, events, i, until, W, H);
      while (i < events.length && events[i].t <= until) i++;
      if (i < events.length) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [size, events, run]);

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
  const serial = useMemo(() => Math.floor(Math.random() * 1e8).toString().padStart(8, "0"), []);
  const [cert, setCert] = useState<{ blob: Blob; url: string } | null>(null);
  const [certOpen, setCertOpen] = useState(false);
  useEffect(() => () => { if (cert) URL.revokeObjectURL(cert.url); }, [cert]);
  const openCert = async () => {
    setCertOpen(true);
    if (cert) return;
    const blob = await certificate({ t, events, scoreTxt, robot, stats, url, rows, serial });
    if (blob) setCert({ blob, url: URL.createObjectURL(blob) });
  };
  const save = async () => {
    if (!cert) return;
    const blob = cert.blob;
    const file = new File([blob], `i-am-not-a-robot-${serial}.png`, { type: "image/png" });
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
      <div className="replay" ref={boxRef}>
        <canvas ref={cv} aria-label={t.portrait} />
      </div>
      <p className="stats">
        {t.stats(stats.moves, stats.hesitations, fmt(stats.meanPause / 1000, 2))}
      </p>

      <ul className="tells" aria-label={t.tellsTitle}>
        {rows.map((row, i) => (
          <li key={row.id} className={row.r ? "" : "skipped"}>
            <i style={{ background: INKS[i === 0 ? 0 : i] }} />
            <b>{row.name}</b>
            <span>{row.r ? row.r.tell : t.skipped}</span>
          </li>
        ))}
      </ul>

      <div className="actions">
        <button className="ghost" onClick={p.onAgain}>{t.again}</button>
        <button className="ghost" onClick={() => setRun((n) => n + 1)}>{t.replay}</button>
        <button className="ghost" onClick={openCert}>{t.cert}</button>
        <button className="primary" onClick={share}>{copied ? t.copied : t.share}</button>
      </div>

      {certOpen && (
        <div className="certSheet" role="dialog" aria-modal="true" aria-label={robot ? t.certTitleBot : t.certTitle} onClick={(e) => e.target === e.currentTarget && setCertOpen(false)}>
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

function drawRange(g: CanvasRenderingContext2D, ev: Ev[], from: number, until: number, W: number, H: number, lw = 1.2) {
  for (let i = from; i < ev.length && ev[i].t <= until; i++) {
    const a = ev[i - 1], b = ev[i];
    const ink = INKS[Math.min(INKS.length - 1, b.p)];
    if (b.k === 1) {
      g.fillStyle = ink;
      g.beginPath();
      g.arc(b.x * W, b.y * H, lw * 2.4, 0, Math.PI * 2);
      g.fill();
      continue;
    }
    if (b.k !== 0 || a.k === 3 || b.t - a.t > 400) continue; // don't connect across lifts and pauses
    g.strokeStyle = ink;
    g.globalAlpha = 0.75;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(a.x * W, a.y * H);
    g.lineTo(b.x * W, b.y * H);
    g.stroke();
    g.globalAlpha = 1;
  }
}

/** 1080×1350 PNG certificate: stamp, score, the portrait of your noise and what gave you away (drawn locally) */
async function certificate(o: {
  t: T;
  events: Ev[];
  scoreTxt: string;
  robot: boolean;
  stats: ReturnType<typeof observerStats>;
  url: string;
  rows: { name: string; r?: TestResult }[];
  serial: string;
}) {
  await document.fonts?.ready;
  const W = 1080, H = 1350, M = 64;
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
  g.fillText(o.robot ? o.t.certTitleBot : o.t.certTitle, M + 12, 118);
  g.fillStyle = dim;
  g.font = `400 22px ${mono}`;
  g.textAlign = "right";
  g.fillText(`No. ${o.serial} · ${new Date().toISOString().slice(0, 10)}`, W - M - 12, 118);
  g.textAlign = "left";
  g.fillStyle = ink;
  g.font = `400 56px ${disp}`;
  g.fillText("i am (not) a robot", M + 8, 206);

  // score
  g.fillStyle = dim;
  g.font = `400 22px ${mono}`;
  g.fillText(o.t.scoreLabel, M + 12, 270);
  g.fillStyle = accent;
  g.font = `600 140px ${mono}`;
  g.fillText(o.scoreTxt, M + 4, 396);
  g.fillStyle = ink;
  g.font = `600 30px ${mono}`;
  g.fillText(o.robot ? o.t.bot : o.t.human, 420, 330);
  g.fillStyle = accent;
  g.font = `400 26px ${mono}`;
  g.fillText(o.robot ? o.t.welcome : o.t.denied, 420, 372);

  // portrait
  const bx = M + 12, by = 432, bw = W - 2 * (M + 12), bh = 470;
  g.fillStyle = "#fff";
  g.fillRect(bx, by, bw, bh);
  g.strokeStyle = "rgba(16,16,18,0.25)";
  g.strokeRect(bx, by, bw, bh);
  const aspect = innerWidth / innerHeight;
  let pw = bw - 40, ph = pw / aspect;
  if (ph > bh - 40) { ph = bh - 40; pw = ph * aspect; }
  g.save();
  g.translate(bx + (bw - pw) / 2, by + (bh - ph) / 2);
  drawRange(g, o.events, 1, Infinity, pw, ph, 2);
  g.restore();
  g.fillStyle = dim;
  g.font = `400 20px ${mono}`;
  g.fillText(o.t.fig, bx, by + bh + 32);
  g.fillText(o.t.stats(o.stats.moves, o.stats.hesitations, fmt(o.stats.meanPause / 1000, 2)), bx, by + bh + 62);

  // what gave you away
  g.fillStyle = ink;
  g.font = `400 22px ${sans}`;
  g.fillText(o.t.certBody, bx, 1030, bw);
  let y = 1076;
  o.rows.forEach((row, i) => {
    g.fillStyle = INKS[i];
    g.fillRect(bx, y - 14, 12, 12);
    g.fillStyle = row.r ? ink : dim;
    g.font = `600 21px ${mono}`;
    g.fillText(row.name, bx + 24, y);
    g.font = `400 21px ${mono}`;
    g.fillText(row.r ? row.r.tell : o.t.skipped, bx + 270, y, bw - 270);
    y += 36;
  });

  // stamp
  g.save();
  g.translate(W - 250, 690);
  g.rotate(-0.12);
  g.globalAlpha = 0.9;
  g.strokeStyle = accent;
  g.fillStyle = accent;
  g.lineWidth = 7;
  g.font = `600 44px ${mono}`;
  const label = o.robot ? o.t.stampBot : o.t.stampHuman;
  const tw = g.measureText(label).width + 48;
  g.strokeRect(-tw / 2, -46, tw, 92);
  g.lineWidth = 2;
  g.strokeRect(-tw / 2 + 8, -38, tw - 16, 76);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(label, 0, 2);
  g.restore();

  g.fillStyle = dim;
  g.font = `400 20px ${mono}`;
  g.fillText(o.url.replace(/^https?:\/\//, ""), bx, H - 70);
  g.textAlign = "right";
  g.fillText("Not affiliated with any CAPTCHA provider.", W - M - 12, H - 70);
  return new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
}
