import { createHash, timingSafeEqual } from "node:crypto";
import { clientIp, rateLimited } from "./guard";

/**
 * Admin access. Set ADMIN_PASSWORD in the Vercel project's environment variables.
 * Unset = the admin API answers 404, as if it did not exist.
 * The password travels only in a request header (never in a URL) and is compared in constant time.
 */
const secret = String(process.env.ADMIN_PASSWORD ?? "").trim();
export const adminEnabled = () => secret.length > 0;

const digest = (s: string) => createHash("sha256").update(s).digest();

/** "ok" | "off" (no admin configured) | "denied" | "slow" (too many wrong tries from this address). */
export function checkAdmin(req: Request): "ok" | "off" | "denied" | "slow" {
  if (!adminEnabled()) return "off";
  const ip = clientIp(req);
  const given = req.headers.get("x-admin-key") ?? "";
  if (given && timingSafeEqual(digest(given), digest(secret))) return "ok";
  return rateLimited(`adm:${ip}`, 10, 60 * 60 * 1000) ? "slow" : "denied";
}

export const adminHeaders = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
