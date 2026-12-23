import { randomBytes } from "node:crypto";
import { dbEnabled } from "@/lib/server/firestore";
import { addSample } from "@/lib/server/archive";
import { clientIp, rateLimited, sameOrigin } from "@/lib/server/guard";
import { checkSample } from "@/lib/samples";

export const runtime = "nodejs";

/** From /record only: one person's measurements, to train the judge on real people. Numbers only. */
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  if (!dbEnabled()) return json({ error: "offline" }, 503);
  // people in one room may share an address
  if (rateLimited(`samples:${clientIp(req)}`, 40, 60 * 60 * 1000)) return json({ error: "slow_down" }, 429);
  const text = await req.text();
  if (text.length > 4000) return json({ error: "too_big" }, 413);
  let s = null;
  try {
    s = checkSample(JSON.parse(text));
  } catch {}
  if (!s) return json({ error: "bad_request" }, 400);
  try {
    return json({ n: await addSample(randomBytes(9).toString("base64url").replace(/^[-_]/, "a"), s) });
  } catch (e) {
    console.error("samples create", e);
    return json({ error: "storage" }, 500);
  }
}
