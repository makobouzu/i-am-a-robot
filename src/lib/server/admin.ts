import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { dbEnabled, get, increment } from "./firestore";
import { clientIp } from "./guard";

/**
 * Admin access. Set ADMIN_PASSWORD in the Vercel project's environment variables.
 * Unset = the admin API answers 404, as if it did not exist.
 * The password travels only in a request header (never in a URL) and is compared in constant time.
 *
 * After MAX_WRONG wrong passwords in an hour an address is locked out until the hour is over, and even the right
 * password is refused meanwhile: otherwise the limit would not slow anyone who keeps guessing.
 * Wrong tries are counted in this server's memory and, with Firestore, across all servers (admin_guard). The address
 * itself is never stored, only a keyed hash of it, and only when a password was wrong.
 */
const secret = String(process.env.ADMIN_PASSWORD ?? "").trim();
export const adminEnabled = () => secret.length > 0;

const MAX_WRONG = 10;
const HOUR = 60 * 60 * 1000;
const GUARD = "admin_guard";

const digest = (s: string) => createHash("sha256").update(s).digest();
const pepper = () => String(process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_PRIVATE_KEY || "local");
const slot = (ip: string) => `${createHmac("sha256", pepper()).update(ip).digest("hex").slice(0, 32)}-${Math.floor(Date.now() / HOUR)}`;

const wrong = new Map<string, number>();
async function wrongTries(id: string) {
  const here = wrong.get(id) ?? 0;
  if (here >= MAX_WRONG || !dbEnabled()) return here;
  try {
    return Math.max(here, Number((await get(GUARD, id))?.n ?? 0));
  } catch (e) {
    console.error("admin guard", e);
    return here;
  }
}
async function countWrong(id: string) {
  if (wrong.size > 5000) wrong.clear();
  wrong.set(id, (wrong.get(id) ?? 0) + 1);
  if (dbEnabled()) await increment(GUARD, id, "n").catch((e) => console.error("admin guard", e));
}

/** "ok" | "off" (no admin configured) | "denied" | "slow" (locked out: too many wrong tries from this address). */
export async function checkAdmin(req: Request): Promise<"ok" | "off" | "denied" | "slow"> {
  if (!adminEnabled()) return "off";
  const given = req.headers.get("x-admin-key") ?? "";
  if (!given) return "denied";
  const id = slot(clientIp(req));
  if ((await wrongTries(id)) >= MAX_WRONG) return "slow";
  // checked again without waiting in between, so requests sent all at once cannot slip past the count
  if ((wrong.get(id) ?? 0) >= MAX_WRONG) return "slow";
  if (timingSafeEqual(digest(given), digest(secret))) return "ok";
  await countWrong(id);
  return "denied";
}

export const adminHeaders = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
