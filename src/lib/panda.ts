/**
 * Noise tiles with a panda written into the least significant bit of each pixel.
 * The change is ±1 grey level out of 255: invisible to the eye, trivial for a machine (v & 1).
 */

export const TILE = 96;
const NOISE_SD = 34;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => {
  // Box–Muller
  const u = Math.max(1e-9, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
};

/** +1 for the face, −1 for ears, eye patches and nose, 0 elsewhere (unit square) */
function pandaMask(x: number, y: number, cx: number, cy: number, s: number) {
  const u = (x - cx) / s;
  const v = (y - cy) / s;
  const inC = (a: number, b: number, r: number) => (u - a) ** 2 + (v - b) ** 2 <= r * r;
  const inE = (a: number, b: number, rx: number, ry: number) => ((u - a) / rx) ** 2 + ((v - b) / ry) ** 2 <= 1;
  if (inE(-0.12, 0.0, 0.07, 0.09) || inE(0.12, 0.0, 0.07, 0.09) || inC(0, 0.13, 0.045)) return -1;
  if (inC(0, 0.04, 0.3)) return 1;
  if (inC(-0.24, -0.24, 0.12) || inC(0.24, -0.24, 0.12)) return -1;
  return 0;
}

export interface Tile {
  seed: number;
  panda: boolean;
  data: Uint8ClampedArray; // RGBA
}

export function makeTiles(n = 9, seed = Date.now()): Tile[] {
  const r = rng(seed);
  // 3–5 pandas, never 0 or all
  const k = 3 + Math.floor(r() * 3);
  const idx = Array.from({ length: n }, (_, i) => i).sort(() => r() - 0.5);
  const pandaSet = new Set(idx.slice(0, k));
  return Array.from({ length: n }, (_, i) => {
    const s = Math.floor(r() * 1e9);
    return { seed: s, panda: pandaSet.has(i), data: renderTile(s, pandaSet.has(i)) };
  });
}

function renderTile(seed: number, panda: boolean) {
  const r = rng(seed);
  const cx = 0.38 + r() * 0.24;
  const cy = 0.42 + r() * 0.2;
  const sc = 0.95 + r() * 0.35;
  const out = new Uint8ClampedArray(TILE * TILE * 4);
  for (let j = 0; j < TILE; j++) {
    for (let i = 0; i < TILE; i++) {
      let v = Math.round(Math.min(254, Math.max(1, 128 + gauss(r) * NOISE_SD)));
      const m = panda ? pandaMask(i / TILE, j / TILE, cx, cy, sc) : 0;
      if (m) v = (v & ~1) | (m > 0 ? 1 : 0); // face: odd · ears, eyes & nose: even · elsewhere: random
      const o = (j * TILE + i) * 4;
      out[o] = out[o + 1] = out[o + 2] = v;
      out[o + 3] = 255;
    }
  }
  return out;
}

/** "Machine view": read the last bit of every pixel, then a 3×3 average to calm the random bits. */
export function machineView(src: Uint8ClampedArray) {
  const W = TILE;
  const bit = new Uint8Array(W * W);
  for (let i = 0; i < bit.length; i++) bit[i] = src[i * 4] & 1;
  const out = new Uint8ClampedArray(W * W * 4);
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < W && yy < W) { s += bit[yy * W + xx]; n++; }
        }
      const o = (y * W + x) * 4;
      out[o] = out[o + 1] = out[o + 2] = (s / n) * 255;
      out[o + 3] = 255;
    }
  return out;
}
