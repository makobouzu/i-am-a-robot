import { randomBytes } from "node:crypto";
import { dbEnabled } from "@/lib/server/firestore";
import { addMove, listMoves } from "@/lib/server/archive";
import { clientIp, rateLimited, sameOrigin } from "@/lib/server/guard";
import { checkMove, HUMAN_MAX } from "@/lib/moves";

export const runtime = "nodejs";

/**
 * The archive of human moves. Only what a visitor chose to leave: one check's positions and timing (numbers only).
 * No name, no address, no time of day. Removing one is done on /admin.
 */
const json = (data: unknown, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": cache } });

export async function GET() {
  if (!dbEnabled()) return json({ error: "offline" }, 503);
  try {
    return json({ moves: await listMoves(96) }, 200, "public, s-maxage=5, stale-while-revalidate=30");
  } catch (e) {
    console.error("moves list", e);
    return json({ error: "storage" }, 500);
  }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  if (!dbEnabled()) return json({ error: "offline" }, 503);
  if (rateLimited(`moves:${clientIp(req)}`, 4, 10 * 60 * 1000)) return json({ error: "slow_down" }, 429);
  const text = await req.text();
  if (text.length > 24_000) return json({ error: "too_big" }, 413);
  let m = null;
  try {
    m = checkMove(JSON.parse(text));
  } catch {}
  if (!m || m.r > HUMAN_MAX) return json({ error: "bad_request" }, 400);
  const id = randomBytes(9).toString("base64url").replace(/^[-_]/, "a");
  try {
    return json({ id, no: await addMove(id, m) });
  } catch (e) {
    console.error("moves create", e);
    return json({ error: "storage" }, 500);
  }
}
