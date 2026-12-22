import { dbEnabled, get, increment } from "@/lib/server/firestore";
import { clientIp, rateLimited, sameOrigin } from "@/lib/server/guard";

export const runtime = "nodejs";

/**
 * Everyone's robot scores, as a histogram only: 20 bins of 5 points of "robot %" (0–100) and a count.
 * Nothing else is kept — no movement data, no time, no address, no identifier.
 * GET → { n, bins }   ·   POST { robot: 0–100 } → adds one score, returns the updated histogram.
 */
const BINS = 20;
// one histogram per way of scoring: when the scoring changes, a new document starts the count again
// (hist: arithmetic mean, before 2026-12-21 · hist2: geometric mean · hist3: from the robot % headline, 2026-12-21 18:05 JST)
// v2: judged by a learned model, so it never shares a histogram with the published version
const DOC = "v2_hist1";
const key = (i: number) => `b${String(i).padStart(2, "0")}`;
const json = (data: unknown, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": cache } });

async function read() {
  const d = (await get("robot_world", DOC)) ?? {};
  const bins = Array.from({ length: BINS }, (_, i) => Math.max(0, Number(d[key(i)] ?? 0)));
  return { n: bins.reduce((a, b) => a + b, 0), bins };
}

export async function GET() {
  if (!dbEnabled()) return json({ error: "offline" }, 503);
  try {
    return json(await read(), 200, "public, s-maxage=60, stale-while-revalidate=300");
  } catch (e) {
    console.error("world", e);
    return json({ error: "storage" }, 500);
  }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  if (!dbEnabled()) return json({ error: "offline" }, 503);
  if (rateLimited(`world:${clientIp(req)}`, 6, 10 * 60 * 1000)) return json({ error: "slow_down" }, 429);
  let robot = NaN;
  try {
    robot = Number(((await req.json()) as { robot?: unknown }).robot);
  } catch {}
  if (!Number.isFinite(robot) || robot < 0 || robot > 100) return json({ error: "bad_request" }, 400);
  try {
    await increment("robot_world", DOC, key(Math.min(BINS - 1, Math.floor(robot / (100 / BINS)))), 1);
    return json(await read());
  } catch (e) {
    console.error("world", e);
    return json({ error: "storage" }, 500);
  }
}
