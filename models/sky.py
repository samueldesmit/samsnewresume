"""Paints the evening sky: towers of cloud built from thousands of small puffs.

Run: uv run --with numpy --with pillow models/sky.py <output.png>, then save it as public/media/sky.avif.
"""
import sys
import numpy as np
from PIL import Image

W, H = 4096, 2048
rng = np.random.default_rng(21)
hexa = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
yy = np.linspace(0, 1, H, dtype=np.float32)[:, None]

def ramp(t, stops):
    xs = [s[0] for s in stops]
    cs = np.array([hexa(s[1]) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, k]) for k in range(3)], -1).astype(np.float32)

sky = np.repeat(ramp(yy[:, 0], [(0, '#1d3a8c'), (.22, '#2f62bd'), (.42, '#5f9be0'), (.58, '#a9c9ee'), (.68, '#f6cfd0'), (.78, '#ffc9a0'), (.88, '#ffe3b5'), (1, '#ffeccb')])[:, None], W, 1)

def value_noise(cells, seed):
    r = np.random.default_rng(seed)
    g = r.random((cells + 2, cells * 2 + 2), np.float32)
    y, x = np.linspace(0, cells, H, False), np.linspace(0, cells * 2, W, False)
    yi, xi = y.astype(int), x.astype(int)
    fy, fx = (y - yi)[:, None], (x - xi)[None]
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a, b, c, d = g[np.ix_(yi, xi)], g[np.ix_(yi, xi + 1)], g[np.ix_(yi + 1, xi)], g[np.ix_(yi + 1, xi + 1)]
    return ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy).astype(np.float32)

SUN = np.array([.62, -.42, .66]); SUN /= np.linalg.norm(SUN)

def bank(img, cx, base, width, height, puffs, tones, haze):
    """One cloud, painted back to front: every puff has a crisp top and melts away below."""
    light = np.zeros((H, W), np.float32)
    mask = np.zeros((H, W), np.float32)
    lobes = [(cx + width * rng.uniform(-.42, .42), rng.uniform(.4, .85), width * rng.uniform(.1, .2)) for _ in range(8)]
    lobes.append((cx + width * rng.uniform(-.1, .1), 1, width * .17))
    todo = []
    for _ in range(puffs):
        lx, lh, lw = lobes[rng.integers(len(lobes))]
        a = rng.uniform(-1, 1)
        up = np.sqrt(max(0, 1 - a * a)) * rng.random() ** .45
        size = np.clip(rng.lognormal(-.35, .6), .22, 2) * height * .085 * (1.15 - .35 * up)
        todo.append((lx + a * lw * 1.35, base - height * lh * up, max(5, size), a, up))
    # Far (high) puffs first, the small ones of the same height on top.
    todo.sort(key=lambda t: t[1] + rng.normal(0, height * .07) - t[2] * .4)
    for x, y, r, a, up in todo:
        x0, x1, y0, y1 = int(max(0, x - r - 1)), int(min(W, x + r + 2)), int(max(0, y - r - 1)), int(min(H, y + r + 2))
        if x0 >= x1 or y0 >= y1: continue
        gx, gy = np.meshgrid((np.arange(x0, x1) - x) / r, (np.arange(y0, y1) - y) / r)
        ang = np.arctan2(gy, gx)
        wob = 1 - .05 * (1 + np.sin(ang * 5 + x)) - .03 * (1 + np.sin(ang * 9 + y))
        d = np.sqrt(gx * gx + gy * gy) / wob
        edge = np.clip((1 - d) * r / 1.6, 0, 1)
        melt = np.clip((.55 - gy) / 1.0, 0, 1)
        nz = np.sqrt(np.clip(1 - d * d, 0, 1))
        l = .4 * (gx * SUN[0] + gy * SUN[1] + nz * SUN[2]) + .34 * a + .5 * up - .02
        k = (edge * melt * melt * (3 - 2 * melt)).astype(np.float32)
        q = light[y0:y1, x0:x1]
        m = mask[y0:y1, x0:x1]
        light[y0:y1, x0:x1] = np.where(m > .02, q * (1 - k) + l * k, l)
        mask[y0:y1, x0:x1] = np.maximum(m, edge)
    ys = np.arange(H, dtype=np.float32)[:, None]
    l = light + (value_noise(70, 3) - .5) * .07
    t = np.zeros_like(l)
    for level, soft in ((.08, .09), (.3, .07), (.52, .05), (.72, .04)):
        t += np.clip((l - level + soft) / (2 * soft), 0, 1) / 4
    colour = ramp(t.ravel(), [(k / 4, c) for k, c in enumerate(tones)]).reshape(H, W, 3)
    sink = np.clip((ys - (base - height * .4)) / (height * .4), 0, 1) ** 1.2 * haze
    alpha = (mask * (1 - sink))[..., None]
    return img * (1 - alpha) + colour * alpha

far = ['#a99fd6', '#c9add8', '#efb9c8', '#ffd3c4', '#ffe9d2']
near = ['#7c86cf', '#a79bdc', '#e6acc9', '#ffd2bd', '#fff4e2']
high = ['#8fb0e6', '#b4c4ee', '#e3cfe6', '#ffe6dc', '#fffaf0']
img = sky
# thin streaks high up
def stretched(cells, seed, squash):
    small = Image.fromarray((value_noise(cells, seed) * 255).astype(np.uint8)).resize((W, H * squash), Image.BICUBIC)
    return np.asarray(small, np.float32)[:H] / 255
s = stretched(4, 40, 1) * .55 + value_noise(14, 41) * .3 + value_noise(34, 42) * .15
streak = np.clip((s - .54) * 3, 0, 1) * np.clip(1 - np.abs(yy - .2) * 4.6, 0, 1)
img = img * (1 - streak[..., None] * .45) + hexa('#dfe8fb') * streak[..., None] * .45
for cx, base, w, h, n in ((300, 1560, 900, 420, 1500), (1250, 1580, 1000, 360, 1500), (2350, 1560, 1000, 430, 1600), (3500, 1580, 1100, 400, 1600)):
    img = bank(img, cx, base, w, h, n, far, .95)
for cx, base, w, h, n in ((760, 1700, 1150, 980, 2600), (3180, 1720, 1300, 1120, 3000), (1960, 1740, 900, 520, 1500)):
    img = bank(img, cx, base, w, h, n, near, .9)
for cx, base, w, h, n in ((1720, 520, 420, 130, 500), (2520, 330, 520, 150, 600), (3900, 420, 380, 120, 450), (150, 330, 420, 130, 450)):
    img = bank(img, cx, base, w, h, n, high, .5)
Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(sys.argv[1])
