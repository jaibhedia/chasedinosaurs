"""Run from the root with Pillow, numpy, scipy and resvg-py. No source art packs needed."""

import json
import random
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter

import undertow as art

W, H = 3840, 2390
scale = 1.5
out = Path("public/assets")
r = random.Random(517)
gen = np.random.default_rng(142)


def survey():
    code = """
    import { spires, fjordCoast, iceDistance } from './src/scene/fjord';
    import { landmarks, ONLINE_SIZE } from './server/src/plains';
    const {w,h}=ONLINE_SIZE;
    console.log(JSON.stringify({paths:fjordCoast(w,h),objects:spires(w,h),gates:landmarks(w,h,'fjord').portals}));
    const mask=Buffer.alloc(Math.ceil(w/3)*Math.ceil(h/3));
    for(let y=0;y<h;y+=3)for(let x=0;x<w;x+=3)
        mask[y/3*w/3+x/3]=Math.max(0, Math.min(255,Math.round(128+iceDistance(x-w/2,y-h/2))));
    process.stdout.write(mask);
    """
    raw = subprocess.check_output(["server/node_modules/.bin/tsx", "-e", code])
    data, bits = raw.split(b"\n", 1)
    ice = Image.frombytes("L", (W // 2, H // 2), bits).resize((W, H), Image.Resampling.BICUBIC)
    return json.loads(data), np.asarray(ice, dtype=np.float32) - 128


def noise(cell, stretch=1, size=(W, H)):
    w, h = size
    a = gen.standard_normal((h // cell + 1, int(w / cell / stretch) + 1), dtype=np.float32)
    return np.asarray(Image.fromarray(a).resize(size, Image.Resampling.BICUBIC))


def ramp(field, colors):
    colors = [bytes.fromhex(s) for s in colors.split()]
    lookup = np.stack(
        [
            np.interp(np.linspace(0, 1, 256), np.linspace(0, 1, len(colors)), channel)
            for channel in zip(*colors)
        ],
        axis=1,
    ).astype(np.uint8)
    return Image.fromarray(lookup[np.clip(field * 255, 0, 255).astype(np.uint8)])


def mask(a):
    return Image.fromarray(np.clip(255 * a, 0, 255).astype(np.uint8))


def coastline(layout):
    land = Image.new("L", (W, H))
    for i, path in enumerate(layout["paths"]):
        pts = [(p["x"] / scale, p["y"] / scale) for p in path]
        ImageDraw.Draw(land).polygon(pts, 255 if not i else 0)
    inside = np.asarray(land) > 0
    edge = distance_transform_edt(inside) - distance_transform_edt(~inside)
    return gaussian_filter(edge.astype(np.float32), 1.6) + noise(23) * 1.6


def sea(edge):
    # Deep cut faces on the impassable coast, including both inland coves.
    lip = np.roll(edge, 61, axis=0)
    surf = np.maximum(lip, edge)
    light = 0.24 + noise(106) * 0.1 + noise(12, 5) * 0.08 + noise(3, 7) * 0.04
    light += 0.45 * np.exp(np.minimum(surf, 0) / 49)
    ocean = ramp(light, "061b31 092e44 115169 20717a 55b3ad 99dbca")
    d = ImageDraw.Draw(ocean, "RGBA")
    for _ in range(21000):
        x, y = r.randrange(W), r.randrange(H)
        if surf[y, x] > -9:
            continue
        a = r.randrange(4, 39)
        if r.random() < 0.024:
            b = a * 0.48
            pts = [
                (x - a, y),
                (x - a * 0.6, y - b),
                (x + a * 0.45, y - b * 0.8),
                (x + a, y),
                (x + a * 0.28, y + b),
                (x - a * 0.75, y + b * 0.7),
            ]
            for dy, c in [(10, art.ink), (7, art.teal), (0, art.ice)]:
                d.polygon([(u, v + dy) for u, v in pts], c)
            d.polygon(pts[:4], art.snow)
        else:
            d.polygon([(x - a, y + 3), (x + a, y - 3), (x, y + 1)], (170, 238, 226, r.randint(24, 93)))
    vertical = np.maximum(-edge, 0) / np.maximum(lip - edge, 1)
    # Draw the facets against a sheared grid so the tapers meet at the waterline.
    y, x = np.ogrid[:H, :W]
    cell = ((x + 0.13 * y + 4 * noise(85, 0.32)) % 18).astype(np.float32) / 18
    facets = noise(69, 0.25) * 0.12 + noise(102, 0.047) * 0.08
    face = ramp(
        0.57 - 0.58 * vertical + facets + 0.4 * (cell < 0.68 - 0.73 * vertical),
        "062238 113d54 186079 50969d 9fcfc0 f9fbe1",
    )
    face.paste(art.ink, (0, 0, W, H), mask((vertical - 0.74 + noise(30, 0.57) * 0.08) * 10))
    ocean.paste(face, (0, 0), mask(lip + 1))
    for shift, alpha in [(0, 0.92), (5, 0.39), (11, 0.16)]:
        ocean.paste(art.snow, (0, 0, W, H), mask(alpha * np.exp(-abs(surf + shift) / 1.25)))
    return ocean


def glacier(dist):
    y, x = np.ogrid[:H, :W]
    beam = (x + 0.7 * y).astype(np.float32)
    light = (
        0.36 + noise(174) * 0.125 + noise(44) * 0.074 + noise(9, 6) * 0.034 + 0.23 * np.sin(beam / 128) ** 4
    )
    light += 0.18 * np.exp(np.minimum(dist, 0) / 25)
    lake = ramp(light, "166784 348e9e 5db6b9 95d6c9 e7f7e1")
    # The imprint belongs to the rink, not to a runner. Lay it below the
    # refraction strokes and only on playable ice, before the snow is printed.
    fossil = art.fossil()
    alpha = np.asarray(fossil.getchannel("A")) / 255
    mist = 0.84 + noise(35, size=fossil.size) * 0.05 + noise(3, 5, fossil.size) * 0.06
    lake.paste(fossil, ((W - fossil.width) // 2 - 13, (H - fossil.height) // 2), mask(alpha * mist))
    d = ImageDraw.Draw(lake, "RGBA")
    for _ in range(26800):
        u, v = r.randrange(W), r.randrange(H)
        if dist[v, u] > -1:
            continue
        a = r.randrange(4, 50)
        color = r.choice([(222, 255, 244), (8, 55, 75)])
        d.polygon(
            [(u, v), (u + a, v - a * 0.22), (u + a * 0.45, v - a * 0.1 + r.uniform(0.4, 1.4))],
            (*color, r.randrange(18, 88)),
        )
        if r.random() < 0.04:
            d.polygon(
                [(u, v), (u + 62, v - 84), (u + 119, v - 158), (u + 59, v - 59)],
                (221, 255, 245, r.randrange(9, 41)),
            )
        if r.random() < 0.036:
            for _ in range(7):
                a, b = u + r.randint(-16, 16), v + r.randint(-9, 9)
                d.ellipse(
                    (a, b, a + r.randint(1, 4), b + r.randint(1, 3)), (225, 255, 243, r.randrange(65, 174))
                )
    return lake


def ground(layout, dist):
    edge = coastline(layout)
    ocean = sea(edge)
    lake = glacier(dist)
    # Snow is traversable. Use a shallow ink seam, never the tall ocean cliffs.
    bank = dist + noise(12) * 1.7 + noise(4) * 0.7
    snow = ramp(
        0.61 + noise(94) * 0.13 + noise(24) * 0.05 + noise(7) * 0.022, "76aaa8 accfc4 d8ebe0 fff9df fffff1"
    )
    d = ImageDraw.Draw(snow, "RGBA")
    for _ in range(5500):
        x, y = r.randrange(W), r.randrange(H)
        if edge[y, x] < 0 or dist[y, x] < 0:
            continue
        a = r.randint(7, 46)
        d.polygon(
            [(x - a, y + 8), (x + a, y - 9), (x + 9, y + 5), (x - 5, y + 2)],
            r.choice(["#549d9e43", "#ffffe9ed"]),
        )
        for k in range(r.randrange(2, 6)):
            u = x + r.randrange(-10, 9)
            d.line([(u, y + 3 * k), (u + r.randrange(6, 27), y + 3 * k - 5)], "#28728366", 1)
    for depth in [edge, bank]:
        snow.paste(art.ice, (0, 0, W, H), mask(0.65 * np.exp(-abs(depth - 6) / 9)))
        snow.paste(art.cream, (0, 0, W, H), mask(1.9 * np.exp(-abs(depth - 2) / 2)))
    lake.paste(art.dark, (0, 0, W, H), mask(0.86 * np.exp(-abs(bank + 2) / 5)))
    lake.paste(art.cream, (0, 0, W, H), mask(0.7 * np.exp(-abs(bank + 8) / 1.2)))
    lake.paste(snow, (0, 0), mask(bank + 1))
    # The northern ice runs right up to open sea; give it a visible lip too.
    lake.paste(art.cream, (0, 0, W, H), mask(1.35 * np.exp(-abs(edge - 1) / 2.4)))
    ocean.paste(lake, (0, 0), mask(edge + 1))
    ship = art.ship()
    # Moored in the eastern tarn, wholly outside the playable shoreline.
    x, y = round((2880 + 1012) / scale), round((1792 + 115) / scale)
    d = ImageDraw.Draw(ocean, "RGBA")
    for i in range(6):
        d.arc((x - 130 + i * 4, y - 31 + i * 4, x + 133 - i * 4, y + 38 + i * 6), 18, 160, "#ace2ceaa", 2)
    ocean.paste(ship, (x - 121, y - 124), ship)
    return ocean


def grain(im):
    # Roughen the ink before encoding. No noise shader or per-frame image work.
    w, h = im.size
    y, x = np.ogrid[:h, :w]

    def jitter(axis, limit):
        offset = noise(1, size=im.size) * 0.45 + noise(4, size=im.size) * 0.55
        return np.rint(axis + offset).clip(0, limit - 1).astype(np.int32)

    pixels = np.asarray(im)[jitter(y, h), jitter(x, w)]
    grain = noise(1, size=im.size) * 6.4 + noise(3, size=im.size) * 3 + noise(11, size=im.size) * 2.7
    result = Image.fromarray((pixels[:, :, :3] + grain[:, :, None]).clip(0, 255).astype(np.uint8))
    if im.mode == "RGBA":
        result.putalpha(Image.fromarray(pixels[:, :, 3]))
    return result


def bake():
    layout, dist = survey()
    img = ground(layout, dist)
    atlas = Image.new("RGBA", (2048, 2048))
    frames = []
    stamps = {}
    u = v = row = 0
    shadows = Image.new("L", img.size)
    contact = Image.new("L", img.size)
    d = ImageDraw.Draw(contact)

    def place(kind, seed, x, y):
        nonlocal u, v, row
        if (kind, seed) not in stamps:
            piece, anchor = art.scenery(kind, seed)
            w, h = piece.size
            if u + w > atlas.width:
                u, v, row = 0, v + row + 5, 0
            assert v + h <= atlas.height
            atlas.paste(piece, (u, v))
            stamps[kind, seed] = (u, v, w, h, anchor)
            u += w + 5
            row = max(row, h)
        a, b, w, h, anchor = stamps[kind, seed]
        frames.append([a, b, w, h, x, y, anchor])
        x, y = round(x / scale), round(y / scale)
        alpha = atlas.crop((a, b, a + w, b + h)).getchannel("A")
        shade = alpha.transpose(Image.Transpose.FLIP_TOP_BOTTOM).resize((int(w * 0.63), int(h * 0.22)))
        shade = shade.transform(
            (shade.width + 148, shade.height), Image.Transform.AFFINE, (1, -1.6, 0, 0, 1, 0)
        )
        left, top = x - int(w * 0.315), y - int((h - anchor) * 0.22)
        shadows.paste(111, (left, top, left + shade.width, top + shade.height), shade)
        for dx in ([-69, 69] if kind == "gate" else [0]):
            radius = {"hall": 97, "bluff": 55, "horn": 24}.get(kind, 34)
            d.ellipse((x + dx - radius, y - 10, x + dx + radius, y + 17), 152)

    counts = {}
    for o in layout["objects"]:
        kind = o["id"].split("-")[0]
        if kind == "jamb":
            continue
        n = counts.get(kind, 0)
        counts[kind] = n + 1
        seed = {"horn": 1 - 2 * n, "spire": n % 4, "pine": n % 10}.get(kind, n)
        place(kind, seed, int(o["x"] + o["width"] / 2), int(o["y"] + o["height"] / 2))
    for p in layout["gates"]:
        x, y = p["x"], p["y"]
        steps = art.landing()
        img.paste(steps, (round(x / scale) - 100, round(y / scale) - 27), steps)
        place("gate", 0, x, y)
    for layer, col, blur in [(shadows, art.teal, 1), (contact, art.ink, 5)]:
        img.paste(col, (0, 0, W, H), layer.filter(ImageFilter.GaussianBlur(blur)))
    grain(img).save(out / "fjord-terrain.webp", quality=82, method=5)
    grain(atlas.crop((0, 0, 2048, v + row))).save(out / "fjord-scenery.webp", quality=92, method=5)
    Path("src/scene/fjordFrames.json").write_text(json.dumps(frames) + "\n")


if __name__ == "__main__":
    bake()
