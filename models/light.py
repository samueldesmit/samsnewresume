"""Turns the baked light (models/*.exr) into 8 bit pictures for the site.

Run: Blender --background --factory-startup --python models/light.py -- <output folder>, then save them as avif.
Light is divided by RANGE and stored as sRGB; the site multiplies it back.
"""
import os, sys
import bpy
import numpy as np

HERE, OUT = os.path.dirname(os.path.abspath(__file__)), sys.argv[-1]
RANGE = 1.25

def blur(a, step):
    """Edge-keeping blur against render noise; run with growing steps."""
    out, weight = a.copy(), np.ones(a.shape[:2] + (1,), a.dtype)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
        b = np.roll(a, (dy * step, dx * step), (0, 1))
        w = np.exp(-np.abs(b - a).sum(2, keepdims=True) / (a.sum(2, keepdims=True) * .22 + .02))
        out += b * w; weight += w
    return out / weight

for name in ('inside', 'outside', 'ground'):
    for kind in ('light', 'shade'):
        img = bpy.data.images.load(os.path.join(HERE, f'{name}-{kind}.exr'))
        w, h = img.size
        a = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(a)
        a = a.reshape(h, w, 4)[..., :3]
        lit = a[a.sum(2) > 0]
        print('LIGHT', name, kind, 'p50/p90/p99', np.percentile(lit, (50, 90, 99)).round(3))
        for step in (1, 2, 4, 1): a = blur(a, step)
        # White balance: the camera is set for lamp light, so it reads warm, not orange.
        if kind == 'light': a = np.clip(a * (.9, 1.12, 1.62) / RANGE, 0, 1)
        a = np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-8, 1) ** (1 / 2.4) - .055) if kind == 'light' else np.clip(a, 0, 1)
        out = bpy.data.images.new('o', w, h, alpha=False)
        out.colorspace_settings.name = 'Non-Color'
        out.pixels.foreach_set(np.dstack([a, np.ones((h, w))]).astype(np.float32).ravel())
        out.filepath_raw, out.file_format = os.path.join(OUT, f'{name}-{kind}.png'), 'PNG'
        out.save()
