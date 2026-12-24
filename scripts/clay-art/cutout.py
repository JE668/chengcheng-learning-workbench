#!/usr/bin/env python3
"""毛毡/黏土立绘切图：纯白底 PNG -> 透明 WebP。

冒险地图那批五张立绘的切图逻辑，抽成可复用脚本。
先按四边泛洪去掉白底（不是按颜色阈值全图抠，避免误伤模型内部的白色高光），
再把边缘像素的颜色用主体内部颜色反扩散重算一遍——毛毡有绒毛，
直接抠会留一圈白毛，这一步是能不能无缝放进彩色背景的关键。

用法：
  python3 scripts/clay-art/cutout.py --src /tmp/adv-art/clay --out public/clay
  python3 scripts/clay-art/cutout.py --src ... --out ... --names house,castle --height 900

输入约定：--src 目录下的 <name>.png 或 <name>-clay.png（1760x2368 白底）。
输出约定：--out 目录下的 <name>.webp（RGBA，统一 --height 高，带 alpha）。
"""
import argparse
import os
from collections import deque

import numpy as np
from PIL import Image


def flood_bg(rgb, tol=20, floor=176):
    """四边泛洪：只有「和大块白底连通」的像素才算背景。"""
    h, w, _ = rgb.shape
    mx = rgb.max(axis=2).astype(np.int16)
    mn = rgb.min(axis=2).astype(np.int16)
    bg_like = (mx - mn <= tol) & (mn >= floor)
    bg = np.zeros((h, w), dtype=bool)
    dq = deque()
    for x in range(w):
        for y in (0, h - 1):
            if bg_like[y, x] and not bg[y, x]:
                bg[y, x] = True
                dq.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if bg_like[y, x] and not bg[y, x]:
                bg[y, x] = True
                dq.append((y, x))
    while dq:
        y, x = dq.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and bg_like[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True
                dq.append((ny, nx))
    return bg, bg_like


def erode(mask, it=1):
    m = mask.copy()
    for _ in range(it):
        p = np.pad(m, 1, mode='constant', constant_values=False)
        m = p[1:-1, 1:-1] & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    return m


def box_blur(a, r):
    if r <= 0:
        return a
    k = 2 * r + 1
    p = np.pad(a, ((r, r), (0, 0)), mode='edge')
    c = np.cumsum(p, axis=0, dtype=np.float64)
    c = np.concatenate([np.zeros((1, a.shape[1])), c], axis=0)
    a = ((c[k:] - c[:-k]) / k).astype(np.float32)
    p = np.pad(a, ((0, 0), (r, r)), mode='edge')
    c = np.cumsum(p, axis=1, dtype=np.float64)
    c = np.concatenate([np.zeros((a.shape[0], 1)), c], axis=1)
    return ((c[:, k:] - c[:, :-k]) / k).astype(np.float32)


def blur_f(arr, r):
    rr = max(1, int(round(r)))
    out = arr.astype(np.float32)
    for _ in range(3):
        out = box_blur(out, rr)
    return out


def rgb_blur(arr, r):
    return np.stack([blur_f(arr[..., c], r) for c in range(arr.shape[2])], axis=2)


def cut_one(path, dst, target_h, pad=8, alpha_lo=0.16, alpha_span=0.74, quality=92):
    rgb = np.array(Image.open(path).convert('RGB')).astype(np.float32)
    u8 = rgb.astype(np.uint8)
    bg, bg_like = flood_bg(u8)
    final = ~bg & ~bg_like
    edge = erode(final, 1)
    final = edge | (final & ~edge & (u8.min(axis=2) < 150))
    core = erode(final, 5)
    w = blur_f(core.astype(np.float32), 4)
    bleed = rgb_blur(rgb * core[..., None], 4) / np.maximum(w[..., None], 1e-4)
    clean = rgb.copy()
    band = final & ~core
    clean[band] = bleed[band]
    ys, xs = np.nonzero(final)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    y0 = max(0, y0 - pad)
    x0 = max(0, x0 - pad)
    y1 = min(final.shape[0], y1 + pad)
    x1 = min(final.shape[1], x1 + pad)
    ch = y1 - y0
    cw = x1 - x0
    tw = int(round(cw * target_h / ch))
    cimg = Image.fromarray(np.clip(clean[y0:y1, x0:x1], 0, 255).astype(np.uint8)).resize(
        (tw, target_h), Image.LANCZOS
    )
    aimg = Image.fromarray((final[y0:y1, x0:x1] * 255).astype(np.uint8)).resize(
        (tw, target_h), Image.LANCZOS
    )
    a = np.array(aimg).astype(np.float32) / 255.0
    a = np.clip((a - alpha_lo) / alpha_span, 0, 1)
    a = np.clip(box_blur(a, 1), 0, 1)
    out = np.dstack([np.array(cimg), (a * 255 + 0.5).astype(np.uint8)])
    Image.fromarray(out, mode='RGBA').save(dst, 'WEBP', quality=quality, method=6)
    return tw, target_h, os.path.getsize(dst)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', required=True, help='白底 PNG 目录')
    ap.add_argument('--out', required=True, help='透明 WebP 输出目录')
    ap.add_argument('--names', default='', help='逗号分隔的子集，默认全目录')
    ap.add_argument('--height', type=int, default=720)
    ap.add_argument('--quality', type=int, default=92)
    args = ap.parse_args()

    os.makedirs(args.out, exist_ok=True)
    wanted = [n.strip() for n in args.names.split(',') if n.strip()]
    found = {}
    for f in sorted(os.listdir(args.src)):
        if not f.lower().endswith('.png'):
            continue
        name = f[:-4]
        if name.endswith('-clay'):
            name = name[: -len('-clay')]
        if wanted and name not in wanted:
            continue
        found[name] = os.path.join(args.src, f)

    if not found:
        raise SystemExit('没有找到待切图的 PNG：' + args.src)

    for name, path in found.items():
        dst = os.path.join(args.out, name + '.webp')
        tw, th, size = cut_one(path, dst, args.height, quality=args.quality)
        print('%-12s %4dx%-4d %6.1fKB' % (name, tw, th, size / 1024))


if __name__ == '__main__':
    main()