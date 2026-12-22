import { scene } from "@/components/Replay";
import type { T } from "./i18n";
import { fmt } from "./metrics";
import { AI_NAME } from "./puzzle";
import { machineOfCheck, robotShown, type Scored } from "./rank";

/** You and the AI on one sheet: the five checks as they ended, and both overall scores. 1080 × 1280 px. */
export async function comparison(t: T, yours: Scored[], ai: Scored[] | null): Promise<Blob | null> {
  const sc = scene(t);
  if (!sc) return null;
  await document.fonts?.ready;
  const css = getComputedStyle(document.documentElement);
  const v = (k: string, d: string) => css.getPropertyValue(k).trim() || d;
  const red = v("--human", "#d93025"), blue = v("--machine", "#1a73e8"), fg = v("--fg", "#202124"), muted = v("--muted", "#5f6368");
  const bg = v("--bg", "#f3f3ee"), soft = v("--soft", "#f1f3f4"), line = v("--line", "#dadce0"), font = v("--font", "sans-serif");
  // laid out at 540 × 640 and drawn at twice the size
  const W = 540, H = 640, M = 24, G = 12;
  const c = document.createElement("canvas");
  c.width = W * 2;
  c.height = H * 2;
  const g = c.getContext("2d")!;
  g.scale(2, 2);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const text = (s: string, x: number, y: number, size: number, col: string, weight = 400, maxW = W) => {
    g.font = `${weight} ${size}px ${font}`;
    g.fillStyle = col;
    g.fillText(s, x, y, maxW);
  };
  text("i am (not) a robot", M, 44, 22, fg, 500);
  g.textAlign = "right";
  text(location.host, W - M, 44, 11, muted, 400, W / 2);
  g.textAlign = "left";

  const pw = (W - 2 * M - 2 * G) / 3, ph = 220, rowH = 284, top = 68;
  const pct = (l: Scored[], i: number) => (l.some((x) => ORDER[i] === x.id) ? `${fmt(machineOfCheck(l, i), 0)}%` : t.skipped);
  for (let i = 0; i < 5; i++) {
    const x = M + (i % 3) * (pw + G), y = top + Math.floor(i / 3) * rowH;
    text(t.names[i], x, y + 12, 12, fg, 500, pw);
    g.save();
    g.beginPath();
    g.rect(x, y + 20, pw, ph);
    g.clip();
    g.fillStyle = soft;
    g.fillRect(x, y + 20, pw, ph);
    g.translate(x, y + 20);
    const plan = sc.plans.find((q) => q.ph === i);
    if (plan) sc.paint(g, plan, Infinity, pw, ph);
    g.restore();
    g.strokeStyle = line;
    g.lineWidth = 1;
    g.strokeRect(x + 0.5, y + 20.5, pw - 1, ph - 1);
    text(pct(yours, i), x, y + ph + 38, 14, red, 700, pw / 2);
    if (ai) {
      g.textAlign = "right";
      text(pct(ai, i), x + pw, y + ph + 38, 14, blue, 700, pw / 2);
      g.textAlign = "left";
    }
  }
  // the sixth place: who is who, and the overall scores
  const all = (l: Scored[]) => `${robotShown(ORDER.map((id) => l.find((q) => q.id === id)?.score ?? 0))}%`;
  const x = M + 2 * (pw + G), y = top + rowH;
  text(t.scoreLabel, x, y + 12, 12, fg, 500, pw);
  text(t.you, x, y + 60, 13, red, 500, pw);
  text(all(yours), x, y + 104, 44, red, 700, pw);
  if (ai) {
    text(AI_NAME, x, y + 156, 13, blue, 500, pw);
    text(all(ai), x, y + 200, 44, blue, 700, pw);
  }
  return new Promise((res) => c.toBlob(res, "image/png"));
}
const ORDER = ["checkbox", "grid", "text", "slide", "rotate"];
