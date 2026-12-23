"""Run from the root with Pillow, numpy, scipy and resvg-py. No source art packs needed."""

import json
import random
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter

import undertow as art

W, H = 5760, 3584
out = Path("public/assets")
r = random.Random(517)
gen = np.random.default_rng(142)


def survey():
    code = """
    import { spires, fjordWater, fjordRidges, ridgeFirs, crossings, iceDistance } from './src/scene/fjord';
    import { landmarks, ONLINE_SIZE } from './server/src/plains';
    const {w,h}=ONLINE_SIZE;
    console.log(JSON.stringify({paths:fjordWater(w,h),ridges:fjordRidges(w,h),ridgeFirs,crossings,
        objects:spires(w,h),gates:landmarks(w,h,'fjord').portals}));
    const mask=Buffer.alloc(Math.ceil(w/3)*Math.ceil(h/3));
    for(let y=0;y<h;y+=3)for(let x=0;x<w;x+=3)
        mask[y/3*w/3+x/3]=Math.max(0, Math.min(255,Math.round(128+iceDistance(x-w/2,y-h/2))));
    process.stdout.write(mask);
    """
    raw = subprocess.check_output(["server/node_modules/.bin/tsx", "-e", code])
    data, bits = raw.split(b"\n", 1)
    ice = Image.frombytes("L", (W // 3, (H + 2) // 3), bits).resize((W, H), Image.Resampling.BICUBIC)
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
        pts = [(p["x"], p["y"]) for p in path]
        ImageDraw.Draw(land).polygon(pts, 255 if not i else 0)
    for b in layout["crossings"]:
        x, y = W // 2 + b["x"], H // 2 + b["y"]
        w, h = b["width"] // 2, b["height"] // 2
        # Open the channel beneath the bridge. Keep the abutments on land.
        if w > h:
            w -= 133
        else:
            h -= 102
        ImageDraw.Draw(land).rectangle((x - w, y - h, x + w, y + h), 0)
    inside = np.asarray(land) > 0
    edge = distance_transform_edt(inside) - distance_transform_edt(~inside)
    return gaussian_filter(edge.astype(np.float32), 2.2) + noise(28) * 1.2


def sea(edge):
    # Deep cut faces on the impassable coast, including both inland coves.
    lip = np.roll(edge, 84, axis=0)
    surf = np.maximum(lip, edge)
    light = 0.22 + noise(146) * 0.09 + noise(17, 5) * 0.07 + noise(5, 7) * 0.025
    light += 0.45 * np.exp(np.minimum(surf, 0) / 49)
    ocean = ramp(light, "061b31 092e44 115169 20717a 55b3ad 99dbca")
    d = ImageDraw.Draw(ocean, "RGBA")
    for _ in range(21000):
        x, y = r.randrange(W), r.randrange(H)
        if surf[y, x] > -9:
            continue
        a = r.randrange(9, 58)
        if r.random() < 0.024:
            if abs(x - W // 2 - 1052) < 235 and abs(y - H // 2 - 182) < 150:
                continue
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
    cell = ((x + 0.13 * y + 6 * noise(135, 0.32)) % 29).astype(np.float32) / 29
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
        0.39
        + noise(262) * 0.105
        + noise(68) * 0.069
        + noise(13, 6) * 0.029
        + 0.21 * np.sin(beam / 171) ** 4
    )
    light += 0.18 * np.exp(np.minimum(dist, 0) / 25)
    lake = ramp(light, "166784 348e9e 5db6b9 95d6c9 e7f7e1")
    # The imprint belongs to the rink, not to a runner. Lay it below the
    # refraction strokes and only on playable ice, before the snow is printed.
    fossil = art.fossil()
    alpha = np.asarray(fossil.getchannel("A")) / 255
    mist = 0.82 + noise(55, size=fossil.size) * 0.035 + noise(4, 5, fossil.size) * 0.04
    fx, fy = (W - fossil.width) // 2 - 12, (H - fossil.height) // 2
    lake.paste(
        art.dark,
        (fx + 4, fy + 8, fx + 4 + fossil.width, fy + 8 + fossil.height),
        mask(alpha * 0.32).filter(ImageFilter.GaussianBlur(7)),
    )
    lake.paste(fossil, (fx, fy), mask(alpha * mist))
    d = ImageDraw.Draw(lake, "RGBA")
    # The same reflected light crosses both the ribs and the open water.
    # Long facets and short hairlines sit on the surface above the skeleton.
    for u, v, length in [
        (-465, 164, 305),
        (-302, 82, 488),
        (-165, 156, 529),
        (43, 69, 526),
        (228, 32, 296),
    ]:
        u, v = W // 2 + u, H // 2 + v
        d.polygon([(u, v), (u + length, v - 101), (u + 66, v - 5)], (197, 250, 242, 31))
        d.line([(u + 24, v - 5), (u + length * 0.67, v - 68)], (255, 255, 222, 82))
    for _ in range(26800):
        u, v = r.randrange(W), r.randrange(H)
        if dist[v, u] > -1:
            continue
        a = r.randrange(8, 78)
        color = r.choice([(222, 255, 244), (8, 55, 75)])
        d.polygon(
            [(u, v), (u + a, v - a * 0.22), (u + a * 0.45, v - a * 0.1 + r.uniform(0.4, 1.4))],
            (*color, r.randrange(17, 69)),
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
    bank = dist + noise(23) * 1.2 + noise(7) * 0.35
    snow = ramp(0.61 + noise(143) * 0.115 + noise(42) * 0.037, "76aaa8 accfc4 d8ebe0 fff9df fffff1")
    d = ImageDraw.Draw(snow, "RGBA")
    for _ in range(9300):
        x, y = r.randrange(W), r.randrange(H)
        if edge[y, x] < 0 or dist[y, x] < 0:
            continue
        a = r.randint(8, 69)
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
    x, y = W // 2 + 1052, H // 2 + 182
    d = ImageDraw.Draw(ocean, "RGBA")
    reflection = (
        ship.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        .resize((365, 121))
        .filter(ImageFilter.GaussianBlur(2.5))
    )
    ocean.paste(reflection, (x - 182, y + 18), reflection.getchannel("A").point(lambda a: a * 0.32))
    for i in range(5):
        d.arc(
            (x - 197 + i * 4, y - 31 + i * 4, x + 207 - i * 4, y + 62 + i * 6),
            18 + i * 8,
            155 + i * 3,
            "#ace2ce88",
            2,
        )
    ocean.paste(ship, (x - 182, y - 187), ship)
    for b in layout["crossings"]:
        width, height = b["width"], b["height"]
        x, y = W // 2 + b["x"] - width // 2, H // 2 + b["y"] - height // 2
        deck = art.bridge(width, height)
        # End boards sit flush with the bank. Only the suspended span
        # throws a shadow, tapering out at either landing.
        row, col = np.ogrid[:height, :width]
        along, across = (col, row) if width > height else (row, col)
        run = max(width, height)
        inset = np.minimum(along, run - 1 - along)
        cast = mask(np.broadcast_to((inset - 36) / 63, (height, width)))
        for dx, dy, opacity in [(14, 29, 0.35), (4, 10, 1)]:
            ocean.paste(
                art.ink,
                (x + dx, y + dy, x + dx + width, y + dy + height),
                cast.point(lambda a: a * opacity),
            )
        # The ends rest directly on the snow. Exposed cross-beams and their
        # reflections sit down in the channel, below the playable planks.
        for i in range(3):
            u, v = (x + 151 + i * 130, y + height) if width > height else (x + width, y + 98 + i * 89)
            d.polygon([(u - 16, v - 6), (u + 7, v - 6), (u + 7, v + 44), (u - 11, v + 49)], art.ink)
            d.line((u + 2, v, u + 2, v + 40), "#99624a", 5)
            d.line((u - 16, v + 49, u + 12, v + 48), art.ice, 2)
        feather = mask((inset - 5 + 3 * np.sin(across * 0.17)) / 16)
        ocean.paste(deck, (x, y), feather)
    for i, ridge in enumerate(layout["ridges"]):
        x = int(min(p["x"] for p in ridge)) - 10
        y = int(min(p["y"] for p in ridge)) - 104
        pts = [(p["x"] - x, p["y"] - y) for p in ridge]
        cliff = art.render(
            int(max(u for u, v in pts)) + 78, int(max(v for u, v in pts)) + 68, art.ridge(pts, i)
        )
        shadow = cliff.getchannel("A")
        for dx, dy, blur, opacity in [(40, 34, 13, 0.31), (8, 6, 4, 0.55)]:
            ocean.paste(
                art.ink,
                (x + dx, y + dy, x + dx + cliff.width, y + dy + cliff.height),
                shadow.filter(ImageFilter.GaussianBlur(blur)).point(lambda k: k * opacity),
            )
        ocean.paste(cliff, (x, y), cliff)
    return ocean


def grain(im):
    # Vary the pigment, never displace the edges of the drawing.
    grain = noise(1, size=im.size) * 2.8 + noise(4, size=im.size) * 1.5 + noise(13, size=im.size) * 1.6
    return Image.fromarray((np.asarray(im) + grain[:, :, None]).clip(0, 255).astype(np.uint8))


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
            # The renderer uses frame bounds for occlusion. Trim transparent
            # headroom so a runner well behind a short fir doesn't fade it.
            left, top, right, bottom = piece.getchannel("A").getbbox()
            trim = max(0, min(left, piece.width - right) - 2)
            top = max(0, top - 2)
            piece = piece.crop((trim, top, piece.width - trim, min(piece.height, bottom + 2)))
            anchor -= top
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
        alpha = atlas.crop((a, b, a + w, b + h)).getchannel("A")
        shade = alpha.transpose(Image.Transpose.FLIP_TOP_BOTTOM).resize((w, int(h * 0.32)))
        shade = shade.transform(
            (shade.width + 168, shade.height), Image.Transform.AFFINE, (1, -1.35, 0, 0, 1, 0)
        )
        left, top = x - w // 2 - int((h - anchor) * 0.43), y - int((h - anchor) * 0.32)
        shadows.paste(86, (left, top, left + shade.width, top + shade.height), shade)
        for dx in ([-104, 104] if kind == "gate" else [0]):
            radius = {"hall": 135, "horn": 31, "spire": 45, "fir": 23}.get(kind, 34)
            d.ellipse((x + dx - radius, y - 9, x + dx + radius, y + 19), 163)

    counts = {}
    for o in layout["objects"]:
        kind = o["id"].split("-")[0]
        if kind == "jamb":
            continue
        n = counts.get(kind, 0)
        counts[kind] = n + 1
        seed = {"horn": 1 - 2 * n, "spire": n % 4, "pine": n % 10}.get(kind, n)
        place(kind, seed, int(o["x"] + o["width"] / 2), int(o["y"] + o["height"] / 2))
    for i, (x, y) in enumerate(layout["ridgeFirs"]):
        place("fir", i % 7, x + W // 2, y + H // 2)
    for p in layout["gates"]:
        x, y = p["x"], p["y"]
        steps = art.landing()
        img.paste(steps, (x - 150, y - 41), steps)
        place("gate", 0, x, y)
    for layer, col, blur in [(shadows, art.dark, 1.3), (contact, art.ink, 7)]:
        img.paste(col, (0, 0, W, H), layer.filter(ImageFilter.GaussianBlur(blur)))
    img = grain(img)
    for name, left in [("terrain", 0), ("east", W // 2 - 4)]:
        img.crop((left, 0, left + W // 2 + 4, H)).save(out / f"fjord-{name}.webp", quality=86, method=5)
    atlas.crop((0, 0, 2048, v + row)).save(out / "fjord-scenery.webp", quality=95, method=5)
    Path("src/scene/fjordFrames.json").write_text(json.dumps(frames) + "\n")


if __name__ == "__main__":
    bake()
