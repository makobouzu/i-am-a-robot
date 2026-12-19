// Scans public/grid/<kind>/ and public/brand/ and writes src/lib/assets.generated.json.
// Runs automatically before `dev` and `build`, so adding photos is just dropping files in.
import { readdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const IMG = /\.(jpe?g|png|webp|avif)$/i;
const KINDS = ["light", "bike", "car", "tree", "house", "hydrant", "boat", "bench"];

const photos = {};
for (const k of KINDS) {
  const dir = join(root, "public/grid", k);
  photos[k] = existsSync(dir) ? readdirSync(dir).filter((f) => IMG.test(f)).sort().map((f) => `/grid/${k}/${encodeURIComponent(f)}`) : [];
}
const brandDir = join(root, "public/brand");
const brandFile = existsSync(brandDir) ? readdirSync(brandDir).find((f) => /^logo\.(png|svg|webp)$/i.test(f)) : undefined;
const out = { brand: brandFile ? `/brand/${brandFile}` : null, photos };
writeFileSync(join(root, "src/lib/assets.generated.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`assets: brand=${out.brand ?? "none"} · ` + KINDS.map((k) => `${k}:${photos[k].length}`).join(" "));
