"use client";

import { useMemo, useState } from "react";
import type { Lang, T } from "@/lib/i18n";
import { fmt, overall, PASS } from "@/lib/metrics";
import type { TestResult } from "./ui";

const ORDER = ["checkbox", "line", "random", "rhythm", "sign", "panda"];

export default function Result(p: { t: T; lang: Lang; results: TestResult[]; total: number; onAgain(): void }) {
  const { t } = p;
  const rows = ORDER.map((id, i) => ({ id, name: t.names[i], r: p.results.find((x) => x.id === id) }));
  // a skipped test proves nothing: it counts as 0% machine
  const scores = rows.map((r) => r.r?.score ?? 0);
  const score = overall(scores);
  const machine = scores.every((s) => s >= PASS);
  const pct = fmt(score, 1);
  const serial = useMemo(() => Math.floor(Math.random() * 1e8).toString().padStart(8, "0"), []);
  const date = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [copied, setCopied] = useState(false);

  const url = typeof window !== "undefined" ? window.location.origin : "";
  const share = async () => {
    const text = t.shareText(pct);
    try {
      if (navigator.share) {
        await navigator.share({ title: "I am a robot", text, url });
        return;
      }
    } catch {
      return; // user cancelled
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  };

  const save = async () => {
    const blob = await drawCertificate({ t, rows, pct, machine, serial, date, url });
    if (!blob) return;
    const file = new File([blob], `i-am-a-robot-${serial}.png`, { type: "image/png" });
    // phones: the share sheet lets people save to Photos; desktop: download
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "I am a robot" });
        return;
      }
    } catch {
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  return (
    <section className={`cert ${machine ? "pass" : "fail"}`}>
      <header>
        <span>{machine ? t.certTitleMachine : t.certTitle}</span>
        <span>
          {t.serial} {serial} · {date}
        </span>
      </header>
      <div className="certStamp">
        <b>{machine ? t.resMachine : t.resHuman}</b>
        <span>{machine ? t.resWelcome : t.resDenied}</span>
      </div>
      <p className="certPct">{t.resYouAre(pct)}</p>
      <ul className="certRows">
        {rows.map((row) => (
          <li key={row.id} className={row.r ? "" : "skipped"}>
            <span>{row.name}</span>
            <span className="bar">
              <i style={{ transform: `scaleX(${(row.r?.score ?? 0) / 100})` }} />
            </span>
            <span className="v">{row.r ? `${fmt(row.r.score, 1)}%` : "—"}</span>
          </li>
        ))}
      </ul>
      <p className="certNote">{t.resNoise}</p>
      <div className="certActions">
        <button className="ghost" onClick={p.onAgain}>{t.again}</button>
        <button className="ghost" onClick={save}>{t.save}</button>
        <button className="primary" onClick={share}>{copied ? t.copied : t.share}</button>
      </div>
    </section>
  );
}

/** A 1080×1350 PNG of the certificate, drawn on a canvas (no server, no upload). */
async function drawCertificate(o: {
  t: T;
  rows: { name: string; r?: TestResult }[];
  pct: string;
  machine: boolean;
  serial: string;
  date: string;
  url: string;
}) {
  await document.fonts?.ready;
  const W = 1080, H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const css = getComputedStyle(document.documentElement);
  const mono = css.getPropertyValue("--font-mono").trim() || "monospace";
  const disp = css.getPropertyValue("--font-display").trim() || mono;
  const fg = "#101012", paper = "#f6f5f0", red = css.getPropertyValue("--human").trim(), blue = css.getPropertyValue("--machine").trim();
  const accent = o.machine ? blue : red;

  g.fillStyle = paper;
  g.fillRect(0, 0, W, H);
  // grid paper
  g.strokeStyle = "rgba(16,16,18,0.06)";
  g.lineWidth = 1;
  for (let x = 0; x < W; x += 36) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); g.stroke(); }
  for (let y = 0; y < H; y += 36) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke(); }
  g.strokeStyle = fg;
  g.lineWidth = 3;
  g.strokeRect(48, 48, W - 96, H - 96);

  g.fillStyle = fg;
  g.font = `400 34px ${mono}`;
  g.fillText(o.machine ? o.t.certTitleMachine : o.t.certTitle, 96, 130);
  g.fillStyle = "rgba(16,16,18,0.55)";
  g.font = `400 26px ${mono}`;
  g.fillText(`${o.t.serial} ${o.serial} · ${o.date}`, 96, 172);

  g.fillStyle = fg;
  g.font = `400 92px ${disp}`;
  g.fillText("i am a robot", 92, 300);

  // stamp
  g.save();
  g.translate(W / 2, 470);
  g.rotate(-0.05);
  g.strokeStyle = accent;
  g.fillStyle = accent;
  g.lineWidth = 8;
  g.strokeRect(-410, -82, 820, 164);
  g.font = `600 76px ${mono}`;
  g.textAlign = "center";
  g.fillText(o.machine ? o.t.resMachine : o.t.resHuman, 0, 26);
  g.restore();

  g.fillStyle = fg;
  g.textAlign = "left";
  g.font = `600 52px ${mono}`;
  g.fillText(o.t.resYouAre(o.pct), 96, 660);

  let y = 760;
  for (const row of o.rows) {
    g.font = `400 30px ${mono}`;
    g.fillStyle = row.r ? fg : "rgba(16,16,18,0.4)";
    g.fillText(row.name, 96, y);
    g.fillStyle = "rgba(16,16,18,0.12)";
    g.fillRect(520, y - 22, 320, 18);
    g.fillStyle = accent;
    g.fillRect(520, y - 22, 320 * ((row.r?.score ?? 0) / 100), 18);
    g.fillStyle = fg;
    g.textAlign = "right";
    g.fillText(row.r ? `${fmt(row.r.score, 1)}%` : "—", W - 96, y);
    g.textAlign = "left";
    y += 64;
  }

  g.fillStyle = "rgba(16,16,18,0.55)";
  g.font = `400 26px ${mono}`;
  g.fillText(o.url.replace(/^https?:\/\//, ""), 96, H - 96);
  return new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
}
