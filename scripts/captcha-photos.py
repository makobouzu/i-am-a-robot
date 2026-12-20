"""Procedural CAPTCHA-style street photos: 8 kinds x 5. Drawn as simple scenes, then degraded like
low-resolution JPEG tiles (blur, noise, colour cast, heavy compression, upscaling)."""
import math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import cv2

OUT = sys.argv[1]
S = 1024  # drawing size (supersampled)
FINAL = 400

def rgb(c, j=0):
    return tuple(int(max(0, min(255, v + random.uniform(-j, j)))) for v in c)

def noise_field(h, w, scale, seed=None):
    rs = np.random.RandomState(seed)
    small = rs.rand(max(2, h // scale), max(2, w // scale)).astype(np.float32)
    return cv2.resize(small, (w, h), interpolation=cv2.INTER_CUBIC)

def fractal(h, w, seed):
    acc = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for i, sc in enumerate([256, 128, 64, 32, 16, 8]):
        acc += noise_field(h, w, sc, seed + i) * amp
        tot += amp
        amp *= 0.55
    return acc / tot

def blend(img, color, mask):
    a = np.asarray(img).astype(np.float32)
    m = mask[..., None]
    a = a * (1 - m) + np.array(color, np.float32) * m
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))

def textured(img, box, base, var, seed, scale=1.0):
    """Fill a rectangle with a noisy texture of colour base ± var."""
    x0, y0, x1, y1 = [int(v) for v in box]
    h, w = y1 - y0, x1 - x0
    if h <= 0 or w <= 0:
        return
    f = fractal(h, w, seed) - 0.5
    fine = (np.random.rand(h, w).astype(np.float32) - 0.5) * 0.6
    t = (f * 2 + fine * 0.5) * scale
    patch = np.array(base, np.float32)[None, None, :] + t[..., None] * np.array(var, np.float32)[None, None, :]
    img.paste(Image.fromarray(patch.clip(0, 255).astype(np.uint8)), (x0, y0))

# ---------------------------------------------------------------- backgrounds
def sky(img, horizon, seed):
    d = np.zeros((horizon, S, 3), np.float32)
    top = np.array(rgb(random.choice([(92, 140, 205), (120, 160, 210), (150, 175, 205), (170, 185, 200)]), 10), np.float32)
    bot = np.array(rgb((205, 215, 228), 8), np.float32)
    t = np.linspace(0, 1, horizon, dtype=np.float32)[:, None, None]
    d[:] = top * (1 - t) + bot * t
    clouds = fractal(horizon, S, seed)
    cl = np.clip((clouds - random.uniform(0.45, 0.6)) * 3, 0, 1)[..., None]
    d = d * (1 - cl * 0.85) + 238 * cl * 0.85
    img.paste(Image.fromarray(d.clip(0, 255).astype(np.uint8)), (0, 0))

def buildings(img, base_y, seed):
    dr = ImageDraw.Draw(img)
    x = random.randint(-80, 0)
    while x < S:
        w = random.randint(140, 320)
        h = random.randint(160, 520)
        col = rgb(random.choice([(150, 140, 130), (175, 165, 150), (120, 118, 120), (190, 180, 165), (140, 120, 105)]), 14)
        textured(img, (x, base_y - h, min(S, x + w), base_y), col, (14, 14, 14), seed + x)
        win = rgb((70, 80, 95), 12)
        for wy in range(base_y - h + 30, base_y - 40, random.choice([46, 56, 64])):
            for wx in range(x + 18, x + w - 30, random.choice([38, 48, 58])):
                dr.rectangle([wx, wy, wx + 20, wy + 26], fill=win)
        x += w + random.randint(0, 20)

def road(img, y0, seed):
    textured(img, (0, y0, S, S), rgb((92, 92, 96), 10), (22, 22, 22), seed)
    dr = ImageDraw.Draw(img)
    if random.random() < 0.7:
        ly = y0 + (S - y0) * random.uniform(0.45, 0.7)
        for x in range(-40, S, 160):
            dr.rectangle([x, ly, x + 90, ly + 10], fill=rgb((215, 210, 190), 8))

def sidewalk(img, y0, y1, seed):
    textured(img, (0, y0, S, y1), rgb((168, 162, 152), 10), (16, 16, 16), seed)
    dr = ImageDraw.Draw(img)
    for x in range(random.randint(-60, 0), S, 140):
        dr.line([x, y0, x - 60, y1], fill=(130, 126, 118), width=3)
    dr.line([0, y1 - 2, S, y1 - 2], fill=(120, 118, 112), width=6)

def grass(img, y0, seed, y1=S):
    textured(img, (0, y0, S, y1), rgb((88, 128, 60), 14), (30, 34, 20), seed, 1.2)

def water(img, y0, seed):
    h = S - y0
    base = np.array(rgb(random.choice([(60, 105, 140), (70, 120, 150), (55, 95, 120)]), 10), np.float32)
    f = fractal(h, S, seed)
    rip = np.sin(np.linspace(0, 80, h)[:, None] + f * 9) * 0.5 + 0.5
    t = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    lum = (rip * 30 - 15) * (0.4 + t) + (1 - t) * 35
    patch = base[None, None, :] + lum[..., None]
    img.paste(Image.fromarray(patch.clip(0, 255).astype(np.uint8)), (0, y0))

def treeline(img, y, seed):
    h = random.randint(120, 260)
    f = fractal(h, S, seed)
    top = (f.mean(0) * h * 0.9).astype(int)
    a = np.asarray(img).copy()
    g = np.array(rgb((60, 90, 48), 10), np.float32)
    for x in range(S):
        y_top = y - h + int(top[x] * 0.7)
        seg = a[max(0, y_top):y, x].astype(np.float32)
        if len(seg):
            shade = (fractal(len(seg), 1, seed + x % 7)[:, 0][:, None] - 0.5) * 40 if False else 0
            a[max(0, y_top):y, x] = (g + (np.random.rand(len(seg), 1) - 0.5) * 34).clip(0, 255)
    img.paste(Image.fromarray(a))

BASE = []
POST = []   # effects that sit around objects (shadows, glows), applied after materialize, outside the object mask
MASK = []

def depth(img, seed):
    """Background out of focus and a little hazy, as with a phone camera focused on the subject."""
    rs = np.random.RandomState(seed + 3)
    img = img.filter(ImageFilter.GaussianBlur(rs.uniform(3.5, 7)))
    a = np.asarray(img).astype(np.float32)
    haze = np.array([200, 205, 212], np.float32)
    a = a * 0.88 + haze * 0.12
    out = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    BASE[:] = [out.copy()]
    return out

def materialize(img, base, seed):
    """Turn flat drawn shapes into surfaces: find what was drawn over the background, then add material texture,
    soft relief light from the upper left, darker edges (ambient occlusion) and a slight softness."""
    a = np.asarray(img).astype(np.float32)
    b = np.asarray(base).astype(np.float32)
    m = (np.abs(a - b).max(2) > 6).astype(np.float32)
    if m.sum() < 10:
        return img
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    tex = (fractal(S, S, seed + 21) - 0.5) * 0.35 + (np.random.rand(S, S).astype(np.float32) - 0.5) * 0.16
    soft = cv2.GaussianBlur(m, (0, 0), 14)
    gy, gx = np.gradient(soft)
    relief = np.clip((-gx - gy) * 60, -0.35, 0.35)
    ao = np.clip(1 - cv2.GaussianBlur(m, (0, 0), 6), 0, 1) * m
    lum = 1 + tex + relief - ao * 0.45
    shaded = a * lum[..., None]
    blur = cv2.GaussianBlur(shaded, (0, 0), 1.3)
    mm = cv2.GaussianBlur(m, (0, 0), 1.0)[..., None]
    out = blur * mm + a * (1 - mm)
    MASK[:] = [m]
    return Image.fromarray(out.clip(0, 255).astype(np.uint8))

def contact_shadow(img, cx, gy, w, strength=150, color=(25, 25, 25)):
    def run(im):
        sh = Image.new("L", (S, S), 0)
        ImageDraw.Draw(sh).ellipse([cx - w / 2, gy - 18, cx + w / 2, gy + 22], fill=strength)
        sh = np.asarray(sh.filter(ImageFilter.GaussianBlur(18))).astype(np.float32) / 255
        if MASK:
            sh = sh * (1 - MASK[0])
        a = np.asarray(im).astype(np.float32)
        a = a * (1 - sh[..., None]) + np.array(color, np.float32) * sh[..., None]
        return Image.fromarray(a.clip(0, 255).astype(np.uint8))
    POST.append(run)

def glow(cx, cy, r, color):
    def run(im):
        g = Image.new("L", (S, S), 0)
        ImageDraw.Draw(g).ellipse([cx - r, cy - r, cx + r, cy + r], fill=110)
        g = np.asarray(g.filter(ImageFilter.GaussianBlur(r * 0.45))).astype(np.float32) / 255
        if MASK:
            g = g * (1 - MASK[0] * 0.7)
        a = np.asarray(im).astype(np.float32)
        a = a * (1 - g[..., None]) + np.array(color, np.float32) * g[..., None]
        return Image.fromarray(a.clip(0, 255).astype(np.uint8))
    POST.append(run)

# ---------------------------------------------------------------- objects
def shade_rect(img, box, col, axis="x", strength=0.45):
    x0, y0, x1, y1 = [int(v) for v in box]
    w, h = x1 - x0, y1 - y0
    if w <= 0 or h <= 0:
        return
    t = np.linspace(-1, 1, w if axis == "x" else h, dtype=np.float32)
    prof = 1 - strength * (t ** 2) + 0.18 * (-t)
    patch = np.array(col, np.float32)[None, None, :] * (prof[None, :, None] if axis == "x" else prof[:, None, None])
    patch = np.broadcast_to(patch, (h, w, 3))
    img.paste(Image.fromarray(patch.clip(0, 255).astype(np.uint8)), (x0, y0))

def traffic_light(img, cx, top, scale, lit):
    dr = ImageDraw.Draw(img)
    w, h = 150 * scale, 400 * scale
    # pole
    shade_rect(img, (cx - 18 * scale, top + h - 20, cx + 18 * scale, S), (70, 72, 74))
    body = random.choice([(28, 28, 30), (40, 40, 38), (190, 160, 40)])
    shade_rect(img, (cx - w / 2, top, cx + w / 2, top + h), body)
    dr.rectangle([cx - w / 2 - 14 * scale, top - 10 * scale, cx + w / 2 + 14 * scale, top + h + 10 * scale], outline=(20, 20, 20), width=int(10 * scale))
    cols = [(220, 40, 30), (240, 170, 20), (40, 200, 120)]
    for i in range(3):
        cy = top + h * (0.18 + i * 0.32)
        r = w * 0.32
        on = i == lit
        c = cols[i] if on else tuple(int(v * 0.25) for v in cols[i])
        if on:
            glow(cx, cy, r * 2.2, c)
        dr.ellipse([cx - r, cy - r, cx + r, cy + r], fill=c, outline=(15, 15, 15), width=int(6 * scale))
        dr.ellipse([cx - r * 0.45, cy - r * 0.55, cx - r * 0.05, cy - r * 0.2], fill=tuple(min(255, v + 60) for v in c))
        # visor
        dr.arc([cx - r * 1.25, cy - r * 1.3, cx + r * 1.25, cy + r * 1.1], 190, 350, fill=(18, 18, 18), width=int(16 * scale))

def bicycle(img, cx, gy, scale, frame_col):
    dr = ImageDraw.Draw(img)
    R = 150 * scale
    lw, rw = (cx - 230 * scale, gy - R), (cx + 230 * scale, gy - R)
    for (wx, wy) in (lw, rw):
        dr.ellipse([wx - R, wy - R, wx + R, wy + R], outline=(25, 25, 25), width=int(22 * scale))
        dr.ellipse([wx - R + 14 * scale, wy - R + 14 * scale, wx + R - 14 * scale, wy + R - 14 * scale], outline=(150, 150, 150), width=int(5 * scale))
        for k in range(18):
            a = k / 18 * math.pi * 2
            dr.line([wx, wy, wx + math.cos(a) * (R - 16 * scale), wy + math.sin(a) * (R - 16 * scale)], fill=(170, 170, 170), width=max(1, int(2 * scale)))
        dr.ellipse([wx - 12 * scale, wy - 12 * scale, wx + 12 * scale, wy + 12 * scale], fill=(90, 90, 90))
    crank = (cx - 20 * scale, gy - R)
    seat = (cx - 70 * scale, gy - R - 230 * scale)
    head = (cx + 160 * scale, gy - R - 220 * scale)
    fw = int(20 * scale)
    for a, b in [(lw, crank), (crank, seat), (seat, lw), (seat, head), (crank, head), (head, rw)]:
        dr.line([a, b], fill=frame_col, width=fw)
    dr.line([seat, (seat[0] - 10 * scale, seat[1] - 40 * scale)], fill=(40, 40, 40), width=fw)
    dr.rounded_rectangle([seat[0] - 70 * scale, seat[1] - 62 * scale, seat[0] + 50 * scale, seat[1] - 34 * scale], radius=int(14 * scale), fill=(25, 25, 25))
    dr.line([head, (head[0] - 10 * scale, head[1] - 60 * scale)], fill=(40, 40, 40), width=fw)
    dr.line([(head[0] - 70 * scale, head[1] - 70 * scale), (head[0] + 50 * scale, head[1] - 56 * scale)], fill=(30, 30, 30), width=int(16 * scale))
    dr.ellipse([crank[0] - 34 * scale, crank[1] - 34 * scale, crank[0] + 34 * scale, crank[1] + 34 * scale], outline=(60, 60, 60), width=int(10 * scale))

def car(img, cx, gy, scale, col, rear=False):
    dr = ImageDraw.Draw(img)
    if rear:
        w, h = 560 * scale, 330 * scale
        x0, y0 = cx - w / 2, gy - h - 40 * scale
        shade_rect(img, (x0, y0 + h * 0.35, x0 + w, y0 + h), col)
        dr.polygon([(x0 + w * 0.12, y0 + h * 0.36), (x0 + w * 0.22, y0), (x0 + w * 0.78, y0), (x0 + w * 0.88, y0 + h * 0.36)], fill=tuple(int(v * 0.9) for v in col))
        dr.polygon([(x0 + w * 0.18, y0 + h * 0.33), (x0 + w * 0.26, y0 + h * 0.06), (x0 + w * 0.74, y0 + h * 0.06), (x0 + w * 0.82, y0 + h * 0.33)], fill=(55, 65, 75))
        for sx in (x0 + w * 0.04, x0 + w * 0.8):
            dr.rectangle([sx, y0 + h * 0.45, sx + w * 0.16, y0 + h * 0.58], fill=(200, 30, 30))
        dr.rectangle([cx - 70 * scale, y0 + h * 0.62, cx + 70 * scale, y0 + h * 0.76], fill=(235, 235, 225), outline=(60, 60, 60), width=3)
        for sx in (x0 + w * 0.06, x0 + w * 0.8):
            dr.rectangle([sx, y0 + h, sx + w * 0.14, y0 + h + 40 * scale], fill=(20, 20, 20))
        return
    w, h = 820 * scale, 270 * scale
    x0, y0 = cx - w / 2, gy - h - 60 * scale
    shade_rect(img, (x0, y0 + h * 0.4, x0 + w, y0 + h), col, axis="y", strength=0.5)
    dr.polygon([(x0 + w * 0.2, y0 + h * 0.42), (x0 + w * 0.32, y0), (x0 + w * 0.68, y0), (x0 + w * 0.82, y0 + h * 0.42)], fill=tuple(int(v * 0.92) for v in col))
    dr.polygon([(x0 + w * 0.25, y0 + h * 0.4), (x0 + w * 0.34, y0 + h * 0.08), (x0 + w * 0.49, y0 + h * 0.08), (x0 + w * 0.49, y0 + h * 0.4)], fill=(60, 72, 84))
    dr.polygon([(x0 + w * 0.52, y0 + h * 0.4), (x0 + w * 0.52, y0 + h * 0.08), (x0 + w * 0.66, y0 + h * 0.08), (x0 + w * 0.77, y0 + h * 0.4)], fill=(60, 72, 84))
    dr.rectangle([x0 + w * 0.94, y0 + h * 0.5, x0 + w, y0 + h * 0.62], fill=(240, 235, 200))
    dr.rectangle([x0, y0 + h * 0.5, x0 + w * 0.03, y0 + h * 0.62], fill=(190, 30, 30))
    for wx in (x0 + w * 0.2, x0 + w * 0.8):
        r = 78 * scale
        dr.ellipse([wx - r, gy - 60 * scale - r * 0.9, wx + r, gy - 60 * scale + r * 1.1], fill=(22, 22, 22))
        dr.ellipse([wx - r * 0.5, gy - 60 * scale - r * 0.4, wx + r * 0.5, gy - 60 * scale + r * 0.6], fill=(150, 150, 155))
    contact_shadow(img, cx, gy - 30 * scale, w + 40, 170)

def tree(img, cx, gy, scale, seed):
    trunk_w = 60 * scale
    contact_shadow(img, cx + 40 * scale, gy, 420 * scale, 120)
    shade_rect(img, (cx - trunk_w / 2, gy - 520 * scale, cx + trunk_w / 2, gy), rgb((95, 70, 50), 10))
    R = 330 * scale
    mask = np.zeros((S, S), np.float32)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    rs = random.Random(seed)
    for _ in range(26):
        bx = cx + rs.uniform(-R, R) * 0.8
        by = gy - 620 * scale + rs.uniform(-R, R) * 0.6
        br = rs.uniform(0.3, 0.55) * R
        mask = np.maximum(mask, np.clip(1 - ((xx - bx) ** 2 + (yy - by) ** 2) / br ** 2, 0, 1))
    f = fractal(S, S, seed)
    m = np.clip((mask * 1.6 + (f - 0.5) * 1.2) - 0.35, 0, 1)
    m = (m > 0.15).astype(np.float32)
    m = cv2.GaussianBlur(m, (0, 0), 2)
    leaf = np.array(rgb(rs.choice([(62, 104, 46), (78, 118, 52), (52, 90, 42), (110, 120, 50)]), 8), np.float32)
    tex = (fractal(S, S, seed + 9) - 0.5) * 70 + (np.random.rand(S, S) - 0.5) * 40
    light = np.clip((gy - 700 * scale - yy) / (R * 2), -0.5, 0.5) * 50
    col = leaf[None, None, :] + (tex + light)[..., None]
    a = np.asarray(img).astype(np.float32)
    a = a * (1 - m[..., None]) + col * m[..., None]
    img.paste(Image.fromarray(a.clip(0, 255).astype(np.uint8)))

def house(img, cx, gy, scale):
    dr = ImageDraw.Draw(img)
    w, h = 700 * scale, 420 * scale
    x0, y0 = cx - w / 2, gy - h
    wall = rgb(random.choice([(220, 210, 190), (200, 190, 175), (180, 140, 110), (230, 225, 215), (170, 180, 175)]), 8)
    textured(img, (x0, y0, x0 + w, gy), wall, (8, 8, 8), int(cx))
    roof = rgb(random.choice([(120, 60, 50), (70, 70, 75), (90, 60, 40), (60, 80, 100)]), 8)
    dr.polygon([(x0 - 50 * scale, y0), (cx, y0 - 280 * scale), (x0 + w + 50 * scale, y0)], fill=roof)
    for k in range(1, 8):
        yk = y0 - 280 * scale * (1 - k / 8)
        dr.line([(cx - (cx - x0 + 50 * scale) * k / 8, yk), (cx + (cx - x0 + 50 * scale) * k / 8, yk)], fill=tuple(int(v * 0.8) for v in roof), width=3)
    for i, fx in enumerate([0.12, 0.38, 0.72]):
        wx = x0 + w * fx
        if i == 1:
            dr.rectangle([wx, gy - 240 * scale, wx + 120 * scale, gy], fill=rgb((110, 70, 45), 10))
            dr.ellipse([wx + 90 * scale, gy - 130 * scale, wx + 104 * scale, gy - 116 * scale], fill=(200, 180, 80))
        else:
            ww, wh = 150 * scale, 150 * scale
            wy = y0 + 90 * scale
            dr.rectangle([wx - 8, wy - 8, wx + ww + 8, wy + wh + 8], fill=(245, 245, 240))
            dr.rectangle([wx, wy, wx + ww, wy + wh], fill=rgb((90, 110, 130), 10))
            dr.line([wx + ww / 2, wy, wx + ww / 2, wy + wh], fill=(245, 245, 240), width=6)
            dr.line([wx, wy + wh / 2, wx + ww, wy + wh / 2], fill=(245, 245, 240), width=6)
    dr.rectangle([x0 + w * 0.68, y0 - 230 * scale, x0 + w * 0.76, y0 - 120 * scale], fill=tuple(int(v * 0.7) for v in roof))

def hydrant(img, cx, gy, scale, col):
    dr = ImageDraw.Draw(img)
    w = 170 * scale
    shade_rect(img, (cx - w / 2, gy - 420 * scale, cx + w / 2, gy - 30 * scale), col, strength=0.6)
    shade_rect(img, (cx - w * 0.75, gy - 40 * scale, cx + w * 0.75, gy), tuple(int(v * 0.85) for v in col), strength=0.6)
    shade_rect(img, (cx - w * 0.62, gy - 430 * scale, cx + w * 0.62, gy - 390 * scale), tuple(int(v * 0.85) for v in col), strength=0.6)
    dr.pieslice([cx - w * 0.5, gy - 520 * scale, cx + w * 0.5, gy - 340 * scale], 180, 360, fill=tuple(int(v * 0.95) for v in col))
    dr.rectangle([cx - 16 * scale, gy - 560 * scale, cx + 16 * scale, gy - 515 * scale], fill=tuple(int(v * 0.7) for v in col))
    for side in (-1, 1):
        nx = cx + side * w * 0.5
        shade_rect(img, (min(nx, nx + side * 90 * scale), gy - 300 * scale, max(nx, nx + side * 90 * scale), gy - 220 * scale), tuple(int(v * 0.9) for v in col), axis="y")
        dr.rectangle([nx + side * 80 * scale - 10 * scale, gy - 312 * scale, nx + side * 80 * scale + 10 * scale, gy - 208 * scale], fill=tuple(int(v * 0.65) for v in col))
    dr.ellipse([cx - 55 * scale, gy - 230 * scale, cx + 55 * scale, gy - 120 * scale], fill=tuple(int(v * 0.85) for v in col), outline=tuple(int(v * 0.6) for v in col), width=8)
    contact_shadow(img, cx + w * 0.3, gy, w * 2.6, 160)

def boat(img, cx, wl, scale, sail):
    dr = ImageDraw.Draw(img)
    w = 700 * scale
    hull = rgb(random.choice([(235, 235, 230), (40, 60, 110), (180, 40, 40), (230, 230, 220)]), 6)
    dr.polygon([(cx - w / 2, wl - 110 * scale), (cx + w / 2, wl - 110 * scale), (cx + w * 0.38, wl + 20 * scale), (cx - w * 0.42, wl + 20 * scale)], fill=hull)
    dr.line([(cx - w / 2, wl - 70 * scale), (cx + w * 0.47, wl - 70 * scale)], fill=rgb((30, 60, 120), 10) if hull[0] > 150 else (230, 230, 230), width=int(14 * scale))
    if sail:
        dr.line([(cx, wl - 110 * scale), (cx, wl - 720 * scale)], fill=(200, 200, 200), width=int(10 * scale))
        dr.polygon([(cx + 8, wl - 700 * scale), (cx + 8, wl - 140 * scale), (cx + w * 0.42, wl - 140 * scale)], fill=(245, 245, 240))
        dr.polygon([(cx - 8, wl - 620 * scale), (cx - 8, wl - 150 * scale), (cx - w * 0.3, wl - 150 * scale)], fill=(232, 232, 228))
    else:
        dr.rectangle([cx - w * 0.25, wl - 230 * scale, cx + w * 0.12, wl - 110 * scale], fill=(240, 240, 235))
        for i in range(4):
            x = cx - w * 0.22 + i * 60 * scale
            dr.rectangle([x, wl - 205 * scale, x + 40 * scale, wl - 165 * scale], fill=(60, 75, 90))
    # reflection
    a = np.asarray(img).copy()
    top, bot = int(wl + 20 * scale), int(min(S, wl + 220 * scale))
    src_top = int(wl - 200 * scale)
    for y in range(top, bot):
        sy = src_top + (top - y) * -1
        sy = int(wl + 20 * scale) - (y - top) - 10
        if 0 <= sy < S:
            row = a[sy].astype(np.float32)
            a[y] = (a[y].astype(np.float32) * 0.7 + row * 0.3 + np.random.randn(S, 1) * 6).clip(0, 255)
    img.paste(Image.fromarray(a))

def bench(img, cx, gy, scale):
    dr = ImageDraw.Draw(img)
    w = 760 * scale
    wood = rgb(random.choice([(140, 95, 55), (120, 80, 45), (160, 115, 70), (60, 90, 60)]), 10)
    metal = (40, 40, 42)
    for side in (-1, 1):
        lx = cx + side * w * 0.38
        dr.line([(lx, gy), (lx, gy - 260 * scale)], fill=metal, width=int(22 * scale))
        dr.line([(lx - 40 * scale, gy), (lx + 40 * scale, gy - 200 * scale)], fill=metal, width=int(14 * scale))
        dr.line([(lx, gy - 380 * scale), (lx, gy - 520 * scale)], fill=metal, width=int(16 * scale))
        dr.line([(lx - 60 * scale, gy - 300 * scale), (lx + 60 * scale, gy - 300 * scale)], fill=metal, width=int(18 * scale))
    for i in range(3):  # seat slats
        y = gy - 300 * scale + i * 34 * scale
        textured(img, (cx - w / 2, y, cx + w / 2, y + 26 * scale), tuple(int(v * (1 - 0.08 * i)) for v in wood), (14, 10, 6), int(cx) + i)
    for i in range(3):  # back slats
        y = gy - 530 * scale + i * 50 * scale
        textured(img, (cx - w / 2, y, cx + w / 2, y + 38 * scale), wood, (14, 10, 6), int(cx) + 10 + i)

# ---------------------------------------------------------------- finishing: make it look like a CAPTCHA tile
def finish(img, seed):
    rs = np.random.RandomState(seed)
    a = np.asarray(img).astype(np.float32)
    # colour cast and contrast
    cast = rs.uniform(-10, 10, 3)
    a = (a - 128) * rs.uniform(0.85, 1.05) + 128 + cast
    # vignette and directional sunlight
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S - 0.5
    a *= (1 - (xx ** 2 + yy ** 2) * rs.uniform(0.2, 0.5))[..., None]
    ang = rs.uniform(0, math.pi * 2)
    a *= (1 + (xx * math.cos(ang) + yy * math.sin(ang)) * rs.uniform(0.15, 0.3))[..., None]
    # camera-like colour: slightly desaturated, warm or cool white balance
    g = a.mean(2, keepdims=True)
    a = g + (a - g) * rs.uniform(0.7, 0.88)
    a[..., 0] *= rs.uniform(0.97, 1.05)
    a[..., 2] *= rs.uniform(0.95, 1.04)
    # chromatic aberration
    a[..., 0] = np.roll(a[..., 0], 2, axis=1)
    a[..., 2] = np.roll(a[..., 2], -2, axis=1)
    # sensor noise, stronger in the shadows
    a += rs.randn(S, S, 3) * (10 - a.mean(2, keepdims=True) / 40)
    img = Image.fromarray(a.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rs.uniform(1.0, 2.2)))
    small = img.resize((int(rs.uniform(104, 128)),) * 2, Image.BILINEAR)
    import io
    buf = io.BytesIO()
    small.save(buf, "JPEG", quality=int(rs.uniform(28, 42)))
    small = Image.open(io.BytesIO(buf.getvalue()))
    out = small.resize((FINAL, FINAL), Image.BICUBIC).filter(ImageFilter.UnsharpMask(1.2, 40, 2))
    return out

def crop_zoom(img, rs):
    """CAPTCHA tiles are often a crop: zoom into part of the scene."""
    z = rs.uniform(1.0, 1.35)
    if z < 1.05:
        return img
    size = int(S / z)
    x = rs.randint(0, S - size + 1)
    y = rs.randint(0, S - size + 1)
    return img.crop((x, y, x + size, y + size)).resize((S, S), Image.BICUBIC)

def scene(kind, i):
    seed = hash((kind, i)) % 100000
    random.seed(seed)
    np.random.seed(seed % 2**31)
    rs = np.random.RandomState(seed)
    img = Image.new("RGB", (S, S))
    BASE.clear(); POST.clear(); MASK.clear()
    if kind == "light":
        hz = random.randint(600, 900)
        sky(img, S, seed)
        if random.random() < 0.6:
            buildings(img, S + 50, seed)
        img = depth(img, seed)
        n = random.choice([1, 1, 2])
        for k in range(n):
            traffic_light(img, random.randint(300, 720) if n == 1 else 260 + k * 480, random.randint(120, 360), random.uniform(0.9, 1.3) if n == 1 else 0.8, random.randint(0, 2))
    elif kind == "bike":
        sky(img, 400, seed)
        textured(img, (0, 120, S, 760), rgb(random.choice([(170, 150, 130), (140, 140, 140), (180, 170, 160)]), 10), (16, 16, 16), seed)
        sidewalk(img, 700, S, seed)
        img = depth(img, seed)
        bx, by = random.randint(440, 580), random.randint(900, 960)
        contact_shadow(img, bx + 20, by, 700)
        bicycle(img, bx, by, random.uniform(0.85, 1.05), rgb(random.choice([(30, 60, 140), (170, 30, 30), (30, 30, 30), (40, 120, 80), (220, 220, 220)]), 10))
    elif kind == "car":
        sky(img, 500, seed)
        buildings(img, 560, seed)
        sidewalk(img, 520, 600, seed)
        road(img, 600, seed)
        img = depth(img, seed)
        col = rgb(random.choice([(200, 30, 30), (230, 230, 230), (30, 30, 35), (40, 80, 150), (150, 150, 155)]), 10)
        car(img, random.randint(440, 580), random.randint(900, 980), random.uniform(0.9, 1.15), col, rear=random.random() < 0.4)
    elif kind == "tree":
        hz = random.randint(620, 760)
        sky(img, hz, seed)
        if random.random() < 0.5:
            treeline(img, hz, seed)
        grass(img, hz, seed)
        img = depth(img, seed)
        n = random.choice([1, 1, 2])
        for k in range(n):
            tree(img, random.randint(400, 620) if n == 1 else 300 + k * 430, random.randint(880, 960), random.uniform(0.9, 1.2) if n == 1 else 0.75, seed + k)
    elif kind == "house":
        hz = 700
        sky(img, hz, seed)
        treeline(img, hz, seed)
        grass(img, hz, seed)
        img = depth(img, seed)
        house(img, random.randint(460, 560), random.randint(780, 860), random.uniform(0.95, 1.2))
    elif kind == "hydrant":
        hz = random.randint(420, 560)
        if random.random() < 0.5:
            sky(img, hz, seed)
            treeline(img, hz, seed)
            grass(img, hz, seed)
        else:
            textured(img, (0, 0, S, hz), rgb((150, 145, 140), 10), (16, 16, 16), seed)
            sidewalk(img, hz, S, seed)
        img = depth(img, seed)
        col = rgb(random.choice([(200, 35, 30), (210, 40, 35), (230, 190, 40), (220, 200, 60), (190, 30, 40)]), 8)
        hydrant(img, random.randint(440, 580), random.randint(880, 960), random.uniform(0.95, 1.25), col)
    elif kind == "boat":
        hz = random.randint(420, 560)
        sky(img, hz, seed)
        if random.random() < 0.5:
            treeline(img, hz, seed)
        water(img, hz, seed)
        img = depth(img, seed)
        boat(img, random.randint(420, 600), random.randint(hz + 220, hz + 380), random.uniform(0.8, 1.1), sail=random.random() < 0.5)
    elif kind == "bench":
        hz = random.randint(420, 560)
        sky(img, hz, seed)
        treeline(img, hz + 40, seed)
        if random.random() < 0.5:
            grass(img, hz, seed)
        else:
            grass(img, hz, seed, 740)
            textured(img, (0, 740, S, S), rgb((175, 160, 135), 10), (18, 16, 12), seed)
        img = depth(img, seed)
        bx, by = random.randint(460, 560), random.randint(880, 960)
        contact_shadow(img, bx + 30, by, 820)
        bench(img, bx, by, random.uniform(0.95, 1.2))
    img = materialize(img, BASE[0], seed) if BASE else img
    for fx in POST:
        img = fx(img)
    img = crop_zoom(img, rs)
    return finish(img, seed)

if __name__ == "__main__":
    kinds = sys.argv[2].split(",") if len(sys.argv) > 2 else ["light", "bike", "car", "tree", "house", "hydrant", "boat", "bench"]
    for k in kinds:
        os.makedirs(os.path.join(OUT, k), exist_ok=True)
        for i in range(5):
            scene(k, i).save(os.path.join(OUT, k, f"{k}-{i + 1}.jpg"), "JPEG", quality=88)
        print("done", k)
