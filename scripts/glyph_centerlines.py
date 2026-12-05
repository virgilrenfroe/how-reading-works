#!/usr/bin/env python3
"""Rebuild content/letters/*.json stroke paths from Andika's own lowercase glyphs.

Build machine only (not shipped). Needs Pillow, scikit-image and fontTools (+brotli for WOFF2):
  ../how-reading-works-tools/.venv/bin/python scripts/glyph_centerlines.py [--preview out.png]

How it works:
  1. Render each glyph from the shipped fonts/Andika-Regular.woff2 (unmodified) at high resolution.
  2. Skeletonize the ink to get the stroke centerline.
  3. Follow the centerline between handwriting waypoints (start, via, end) so each stroke
     runs in the direction a child writes it (s starts at the top right).
  4. Smooth, resample evenly, and convert font coordinates (y down) to the scene (y up):
     baseline at y = 0.7, x-height = 1.25 scene units, centered on the glyph.
"""
import argparse, heapq, json, math, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from skimage.morphology import skeletonize, medial_axis
from skimage.measure import label
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
WOFF2 = ROOT / "fonts/Andika-Regular.woff2"
BASELINE_Y, XH_WORLD = 0.7, 1.25
S = 1600  # font size in px for rasterizing

# Waypoints in x-height units: u = right from glyph center, v = up from baseline.
# kind: E = snap to the nearest centerline end, P = nearest centerline point.
# mode: curve = follow the centerline; line = straight between the two ends; dot = tap.
SPECS = {
    # Handwriting stroke order for Andika lowercase. Waypoints are in x-height units
    # (u right of glyph centre, v up from baseline). kind E = nearest end, P = nearest point.
    "a": [
        dict(badge="up-left", mode="curve", way=[("P", 0.18, 0.99), ("P", -0.1, 1.0), ("P", -0.48, 0.5), ("P", -0.05, 0.0), ("P", 0.2, 0.17)]),
        dict(badge="up-right", mode="curve", way=[("P", 0.36, 1.02), ("E", 0.55, 0.0)]),
    ],
    "b": [
        # Stem bottom is not a skeleton end (it joins the bowl), so snap with P.
        dict(badge="up-left", mode="line", way=[("E", -0.35, 1.5), ("P", -0.35, 0.02)]),
        dict(badge="right", mode="curve", way=[("P", -0.35, 0.55), ("P", 0.05, 1.0), ("P", 0.45, 0.55), ("P", 0.05, 0.05), ("P", -0.32, 0.2)]),
    ],
    "c": [dict(badge="up-right", mode="curve", way=[("E", 0.35, 0.85), ("P", -0.05, 1.0), ("P", -0.42, 0.5), ("P", -0.05, 0.0), ("E", 0.35, 0.15)])],
    "d": [
        dict(badge="up-left", mode="curve", way=[("P", 0.28, 0.75), ("P", -0.1, 1.0), ("P", -0.45, 0.5), ("P", -0.05, 0.05), ("P", 0.28, 0.35)]),
        dict(badge="up-right", mode="line", way=[("E", 0.35, 1.5), ("E", 0.35, 0.0)]),
    ],
    "e": [dict(badge="up-right", mode="curve", way=[("P", 0.0, 0.55), ("P", 0.42, 0.55), ("P", 0.15, 1.0), ("P", -0.42, 0.55), ("P", 0.0, 0.0), ("E", 0.38, 0.18)])],
    "f": [
        dict(badge="up-right", mode="curve", way=[("E", 0.3, 1.45), ("P", -0.05, 1.55), ("P", -0.25, 1.3), ("E", -0.2, 0.0)]),
        dict(badge="left", mode="line", way=[("E", -0.4, 0.95), ("E", 0.25, 0.95)]),
    ],
    "g": [
        dict(badge="up-left", mode="curve", way=[("P", 0.28, 0.75), ("P", -0.1, 1.0), ("P", -0.4, 0.5), ("P", -0.05, 0.05), ("P", 0.28, 0.35)]),
        dict(badge="up-right", mode="curve", way=[("P", 0.32, 1.0), ("P", 0.32, 0.0), ("P", 0.15, -0.35), ("P", -0.25, -0.4), ("E", -0.35, -0.15)]),
    ],
    "h": [
        dict(badge="up-left", mode="line", way=[("E", -0.35, 1.5), ("E", -0.35, 0.0)]),
        dict(badge="up-right", mode="curve", way=[("P", -0.35, 0.55), ("P", 0.0, 1.0), ("P", 0.38, 0.6), ("E", 0.38, 0.0)]),
    ],
    "i": [
        dict(badge="up-left", mode="line", way=[("E", 0.0, 1.0), ("E", 0.0, 0.0)]),
        dict(badge="up-right", mode="dot"),
    ],
    "j": [
        dict(badge="up-left", mode="curve", way=[("E", 0.05, 1.0), ("P", 0.05, 0.0), ("P", -0.05, -0.35), ("E", -0.3, -0.4)]),
        dict(badge="up-right", mode="dot"),
    ],
    "k": [
        dict(badge="up-left", mode="line", way=[("E", -0.3, 1.5), ("P", -0.3, 0.02)]),
        dict(badge="up-right", mode="curve", way=[("P", 0.38, 1.0), ("P", -0.22, 0.5)]),
        dict(badge="right", mode="curve", way=[("P", -0.18, 0.48), ("P", 0.4, 0.02)]),
    ],
    "l": [dict(badge="up-left", mode="line", way=[("E", 0.0, 1.5), ("E", 0.0, 0.0)])],
    "m": [
        dict(badge="up-left", mode="line", way=[("E", -0.6, 1.0), ("E", -0.6, 0.0)]),
        dict(badge="up-right", mode="curve", way=[("P", -0.6, 0.55), ("P", -0.3, 1.0), ("P", 0.0, 0.55), ("E", 0.0, 0.0)]),
        dict(badge="up-right", mode="curve", way=[("P", 0.0, 0.55), ("P", 0.3, 1.0), ("P", 0.6, 0.55), ("E", 0.6, 0.0)]),
    ],
    "n": [
        dict(badge="up-left", mode="line", way=[("E", -0.4, 1.0), ("E", -0.4, 0.0)]),
        dict(badge="up-right", mode="curve", way=[("P", -0.4, 0.62), ("P", 0.0, 1.0), ("P", 0.42, 0.6), ("E", 0.42, 0.0)]),
    ],
    "o": [dict(badge="up-left", mode="curve", way=[("P", 0.0, 1.0), ("P", -0.45, 0.5), ("P", 0.0, 0.0), ("P", 0.45, 0.5), ("P", 0.0, 1.0)])],
    "p": [
        dict(badge="up-left", mode="line", way=[("E", -0.4, 1.0), ("E", -0.4, -0.5)]),
        dict(badge="right", mode="curve", way=[("P", -0.4, 0.72), ("P", 0.0, 1.0), ("P", 0.5, 0.5), ("P", 0.0, 0.0), ("P", -0.38, 0.15)]),
    ],
    "q": [
        dict(badge="up-left", mode="curve", way=[("P", 0.3, 0.85), ("P", -0.05, 1.0), ("P", -0.4, 0.5), ("P", -0.05, 0.0), ("P", 0.3, 0.2)]),
        # Descender tip is an end; the join with the bowl is not — use P at the top.
        dict(badge="up-right", mode="line", way=[("P", 0.32, 0.95), ("E", 0.32, -0.45)]),
    ],
    "r": [
        dict(badge="up-left", mode="line", way=[("E", -0.25, 1.0), ("E", -0.25, 0.0)]),
        dict(badge="up-right", mode="curve", way=[("P", -0.25, 0.55), ("P", 0.05, 1.0), ("E", 0.35, 0.85)]),
    ],
    "s": [dict(badge="up-right", mode="curve", balance=True, way=[("E", 0.45, 0.85), ("E", -0.45, 0.12)])],
    "t": [
        dict(badge="up-left", mode="curve", way=[("E", -0.1, 1.45), ("E", 0.45, 0.05)]),
        dict(badge="left", mode="line", way=[("E", -0.5, 1.0), ("E", 0.5, 1.0)]),
    ],
    "u": [
        dict(badge="up-left", mode="curve", way=[("E", -0.4, 1.0), ("P", -0.4, 0.25), ("P", 0.0, 0.0), ("P", 0.4, 0.25), ("E", 0.4, 1.0)]),
        dict(badge="up-right", mode="line", way=[("E", 0.4, 0.55), ("E", 0.4, 0.0)]),
    ],
    "v": [dict(badge="up-left", mode="curve", way=[("P", -0.45, 1.0), ("P", 0.0, 0.05), ("P", 0.45, 1.0)])],
    "w": [dict(badge="up-left", mode="curve", way=[("P", -0.65, 1.0), ("P", -0.22, 0.05), ("P", 0.0, 0.55), ("P", 0.22, 0.05), ("P", 0.65, 1.0)])],
    "x": [
        dict(badge="up-left", mode="curve", way=[("P", -0.4, 1.0), ("P", 0.0, 0.5), ("P", 0.4, 0.0)]),
        dict(badge="up-right", mode="curve", way=[("P", 0.4, 1.0), ("P", 0.0, 0.5), ("P", -0.4, 0.0)]),
    ],
    "y": [
        dict(badge="up-left", mode="curve", way=[("P", -0.45, 1.0), ("P", 0.0, 0.4)]),
        dict(badge="up-right", mode="curve", way=[("P", 0.45, 1.0), ("P", 0.05, 0.35), ("P", -0.05, -0.15), ("E", -0.35, -0.4)]),
    ],
    "z": [
        dict(badge="right", mode="line", way=[("P", -0.4, 0.98), ("P", 0.4, 0.98)]),
        dict(badge="up-left", mode="curve", way=[("P", 0.38, 0.95), ("P", 0.0, 0.5), ("P", -0.38, 0.05)]),
        dict(badge="right", mode="line", way=[("P", -0.4, 0.02), ("P", 0.4, 0.02)]),
    ],
}

NB = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


def render(font_path, ch, xh_px):
    W, H = int(S * 1.4), int(S * 1.6)
    base = int(H * 0.72)
    im = Image.new("L", (W, H), 0)
    ImageDraw.Draw(im).text((W / 2, base), ch, font=ImageFont.truetype(str(font_path), S), fill=255, anchor="ms")
    ink = np.array(im) > 127
    return ink, base


def neighbors(sk, y, x):
    for dy, dx in NB:
        yy, xx = y + dy, x + dx
        if 0 <= yy < sk.shape[0] and 0 <= xx < sk.shape[1] and sk[yy, xx]:
            yield (yy, xx), (1.4142 if dy and dx else 1.0)


def shortest(sk, a, b):
    dist = {a: 0.0}
    prev = {}
    q = [(0.0, a)]
    while q:
        d, p = heapq.heappop(q)
        if p == b:
            break
        if d > dist[p]:
            continue
        for n, w in neighbors(sk, *p):
            nd = d + w
            if nd < dist.get(n, 1e18):
                dist[n] = nd
                prev[n] = p
                heapq.heappush(q, (nd, n))
    if b not in dist:
        raise RuntimeError("waypoints are not connected on the centerline")
    path = [b]
    while path[-1] != a:
        path.append(prev[path[-1]])
    return path[::-1]


def smooth(pts, win):
    pts = np.asarray(pts, float)
    out = pts.copy()
    n = len(pts)
    for i in range(n):
        k = min(win, i, n - 1 - i)  # shrink near the ends so the ends stay put
        out[i] = pts[i - k:i + k + 1].mean(axis=0)
    return out


def resample(pts, step):
    pts = np.asarray(pts, float)
    seg = np.hypot(*np.diff(pts, axis=0).T)
    cum = np.concatenate([[0], np.cumsum(seg)])
    total = cum[-1]
    n = max(2, int(round(total / step)) + 1)
    ts = np.linspace(0, total, n)
    return np.stack([np.interp(ts, cum, pts[:, 0]), np.interp(ts, cum, pts[:, 1])], axis=1)


def build(ch, font_path, xh_px):
    ink, base = render(font_path, ch, xh_px)
    comps = label(ink, connectivity=2)
    ys, xs = np.nonzero(ink)
    # Glyph center from the main body (largest component), so the dot of i does not shift it.
    sizes = np.bincount(comps.ravel())
    sizes[0] = 0
    body = comps == sizes.argmax()
    bys, bxs = np.nonzero(body)
    cx = (bxs.min() + bxs.max()) / 2
    sk = skeletonize(body)
    _, dist = medial_axis(body, return_distance=True)
    sky, skx = np.nonzero(sk)
    deg = np.array([sum(1 for _ in neighbors(sk, y, x)) for y, x in zip(sky, skx)])
    ends = [(y, x) for y, x, d in zip(sky, skx, deg) if d == 1]

    def to_px(u, v):
        return (base - v * xh_px, cx + u * xh_px)

    def snap(kind, u, v):
        py, px = to_px(u, v)
        cands = ends if kind == "E" and ends else list(zip(sky, skx))
        return min(cands, key=lambda p: (p[0] - py) ** 2 + (p[1] - px) ** 2)

    def world(pts_px):
        # Clamp to the Trace stage bounds used by scripts/check-content.mjs (|x|<=1.2, 0<=y<=2.6).
        out = []
        for y, x in pts_px:
            wx = max(-1.15, min(1.15, (x - cx) / xh_px * XH_WORLD))
            wy = max(0.02, min(2.58, BASELINE_Y + (base - y) / xh_px * XH_WORLD))
            out.append([round(wx, 3), round(wy, 3), 0])
        return out

    strokes = []
    for i, spec in enumerate(SPECS[ch]):
        if spec["mode"] == "dot":
            dot = (comps > 0) & ~body
            dy, dx = np.nonzero(dot)
            y0, x0 = dy.mean(), dx.mean()
            h = 0.06 * xh_px
            pts = world([(y0 - h / 2, x0), (y0 + h / 2, x0)])
            strokes.append(dict(id=i + 1, badge=spec["badge"], dot=True, points=pts))
            continue
        snapped = [snap(*w) for w in spec["way"]]
        if spec["mode"] == "line":
            (y1, x1), (y2, x2) = snapped
            if abs(x2 - x1) < abs(y2 - y1):  # vertical: one x for the whole stem
                x1 = x2 = (x1 + x2) / 2
            else:  # horizontal crossbar: one y
                y1 = y2 = (y1 + y2) / 2
            line = [(y1 + (y2 - y1) * t, x1 + (x2 - x1) * t) for t in np.linspace(0, 1, 4)]
            strokes.append(dict(id=i + 1, badge=spec["badge"], points=world(line)))
            continue
        path = [snapped[0]]
        for a, b in zip(snapped, snapped[1:]):
            path += shortest(sk, a, b)[1:]
        hw = float(np.median([dist[y, x] for y, x in path]))  # half the stroke width, px
        path = np.asarray(path, float)
        # A skeleton bends toward the corners of a cut terminal. Drop that last bit and
        # continue the stroke along its own direction instead.
        for end, kind in ((0, spec["way"][0][0]), (-1, spec["way"][-1][0])):
            if kind != "E":
                continue
            seq = path if end == -1 else path[::-1]
            seg = np.hypot(*np.diff(seq, axis=0).T)
            back = np.concatenate([[0], np.cumsum(seg[::-1])])[::-1]  # arc length to the end
            keep = back >= 1.3 * hw
            cut = seq[keep]
            ref = cut[np.argmin(np.abs(back[keep] - (back[keep].min() + 1.2 * hw)))]
            tip = cut[-1]
            dvec = tip - ref
            dvec /= np.linalg.norm(dvec) or 1
            ext = [tip + dvec * (1.1 * hw) * t for t in np.linspace(0.25, 1, 4)]
            seq = np.vstack([cut, ext])
            path = seq if end == -1 else seq[::-1]
        pts = smooth(path, int(0.06 * xh_px))
        pts = resample(pts, 0.05 * xh_px)
        if spec.get("balance"):
            c = pts.mean(axis=0)
            pts = (pts + (2 * c - pts[::-1])) / 2
        pts = smooth(pts, 2)
        # Soften sharp corners so check-content's 40° kink rule passes on bowls.
        for _ in range(4):
            changed = False
            for k in range(1, len(pts) - 1):
                a = math.atan2(pts[k][1] - pts[k - 1][1], pts[k][0] - pts[k - 1][0])
                b = math.atan2(pts[k + 1][1] - pts[k][1], pts[k + 1][0] - pts[k][0])
                d = abs(b - a)
                if d > math.pi:
                    d = 2 * math.pi - d
                if d > (32 * math.pi) / 180:
                    pts[k] = (pts[k - 1] + pts[k] + pts[k + 1]) / 3
                    changed = True
            if not changed:
                break
        strokes.append(dict(id=i + 1, badge=spec["badge"], points=world([tuple(p) for p in pts])))
    return strokes, ink, sk, base, cx


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview", help="write a PNG overlaying the new paths on the glyphs")
    ap.add_argument("--letters", default="", help="letters to rebuild (default: all SPECS keys)")
    args = ap.parse_args()
    f = TTFont(str(WOFF2))
    upm, xh = f["head"].unitsPerEm, f["OS/2"].sxHeight
    xh_px = xh / upm * S
    with tempfile.TemporaryDirectory() as td:
        ttf = Path(td) / "a.ttf"
        f.flavor = None
        f.save(str(ttf))
        tiles = []
        letters = args.letters or "".join(SPECS.keys())
        for ch in letters:
            strokes, ink, sk, base, cx = build(ch, ttf, xh_px)
            p = ROOT / f"content/letters/{ch}.json"
            d = json.loads(p.read_text()) if p.exists() else {"letter": ch}
            d["strokes"] = strokes
            d["source"] = "Centerline of Andika 7.000 Regular lowercase glyph (scripts/glyph_centerlines.py)"
            p.write_text(json.dumps(d, indent=1, ensure_ascii=False) + "\n")
            print(ch, [(s["id"], s["badge"], len(s["points"])) for s in strokes])
            if args.preview:
                rgb = np.full(ink.shape + (3,), 255, np.uint8)
                rgb[ink] = (225, 215, 200)
                im = Image.fromarray(rgb)
                dr = ImageDraw.Draw(im)
                cols = [(196, 74, 46), (47, 95, 179)]
                for s in strokes:
                    px = [(cx + q[0] / XH_WORLD * xh_px, base - (q[1] - BASELINE_Y) / XH_WORLD * xh_px) for q in s["points"]]
                    c = cols[(s["id"] - 1) % 2]
                    dr.line(px, fill=c, width=14, joint="curve")
                    r = 34
                    dr.ellipse([px[0][0] - r, px[0][1] - r, px[0][0] + r, px[0][1] + r], fill=c)
                    if len(px) > 2:
                        a, b = px[-2], px[-1]
                        ang = math.atan2(b[1] - a[1], b[0] - a[0])
                        L = 60
                        dr.polygon([b, (b[0] - L * math.cos(ang - 0.45), b[1] - L * math.sin(ang - 0.45)), (b[0] - L * math.cos(ang + 0.45), b[1] - L * math.sin(ang + 0.45))], fill=c)
                tiles.append(im.resize((im.width // 4, im.height // 4)))
        if args.preview:
            sheet = Image.new("RGB", (sum(t.width for t in tiles), tiles[0].height), "white")
            x = 0
            for t in tiles:
                sheet.paste(t, (x, 0))
                x += t.width
            sheet.save(args.preview)


if __name__ == "__main__":
    sys.exit(main())
