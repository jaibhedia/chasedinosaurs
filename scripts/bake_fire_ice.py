"""Build the two arena paintings and depth-sorted scenery. See README for inputs.

All distances, shorelines and object bases are sampled from the game.
Inferno uses one pixel per three world units. The Fjord has its own print bake.
"""

import json
import random
import subprocess
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt as distance

W, H = 1920, 1195
Y, X = np.indices((H, W))
# Retain the original snow argument slot for existing two-pack commands.
fire = Image.open(sys.argv[2]).convert("RGBA")
assert fire.size == (192, 128)
out = Path("public/assets")


def survey(name):
    code = """
    import {spires,fjordCoast,iceDistance} from './src/scene/fjord';
    import {keepCoast,keepRuins,riverX,bridges,falls} from './src/scene/inferno';
    import {landmarks,ONLINE_SIZE} from './server/src/plains';
    const {w,h}=ONLINE_SIZE, arena=process.argv[1], cold=arena==='fjord';
    const paths=cold?fjordCoast(w,h):keepCoast;
    const objects=cold?spires(w,h):keepRuins();
    const gates=landmarks(w,h,arena).portals;
    const spans=bridges.filter(Boolean).flatMap(y=>[-1,1].map(s=>[w/2+s*riverX(y),h/2+y]));
    const river=Array.from({length:Math.ceil(h/3)},(_,i)=>riverX(i*3-h/2)/3);
    const mask=Buffer.alloc(Math.ceil(w/3)*Math.ceil(h/3));
    if(cold) for(let y=0;y<h;y+=3)for(let x=0;x<w;x+=3)
        mask[y/3*w/3+x/3]=Number(iceDistance(x-w/2,y-h/2)<0);
    console.log(JSON.stringify({paths,objects,gates,spans,river,falls}));
    process.stdout.write(mask);
    """
    raw = subprocess.check_output(["server/node_modules/.bin/tsx", "-e", code, name])
    data, bits = raw.split(b"\n", 1)
    return json.loads(data), np.frombuffer(bits, dtype=np.uint8).reshape(H, W).astype(bool)


def noise(cell, stretch=1):
    sample = gen.random((H // cell + 1, int(W / (cell * stretch)) + 1), dtype=np.float32)
    return np.asarray(Image.fromarray(sample).resize((W, H), Image.Resampling.BICUBIC)) - 0.5


def paint(img, mask, color):
    img.paste("#" + color, (0, 0, W, H), Image.fromarray(mask))


def shade(field, colors):
    return Image.fromarray(
        np.array([list(bytes.fromhex(c)) for c in colors.split()], dtype=np.uint8)[
            np.clip(field, 0, len(colors.split()) - 1).astype(int)
        ]
    )


def ocean(cold, coast, land):
    # One uninterrupted layer below everything, including the two hot
    # channels. No seam at the mouth and no strokes across the outflow.
    ripple = noise(3, 5) * 1.25 + noise(10, 3) * 1.6 + noise(36, 2) * 1.6
    if cold:
        img = shade(2 + ripple + 2 * np.exp(-coast / 20), "122849 15355b 1b476a 246086 307a9e 5bb6cc a6edee")
    else:
        current = noise(20, 1.3) + 0.42 * noise(8) + 0.19 * noise(3)
        img = shade(
            3.1 + current * 3 + ripple + 2.6 * np.exp(-coast / 9),
            "771f39 9c2635 c43426 e54920 f96021 ff8821 ffb52f ffdb55 fff29b",
        )
        paint(img, (np.abs(current) < 0.019) & (ripple > -0.25), "ffbb39")
    draw = ImageDraw.Draw(img)
    for _ in range(7200):
        x, y = r.randrange(W), r.randrange(H)
        if coast[y, x] < 7 or (not cold and land[y, x]):
            continue
        if r.randrange(8):
            draw.line(
                (x, y, x + r.randrange(3, 15), y),
                "#" + r.choice(["3990b4", "225579", "529abb"] if cold else ["ff9331", "ffb333", "ec591e"]),
            )
        else:
            a, b = r.randint(5, 20), r.randint(3, 8)
            pts = [
                (x - a, y),
                (x - a // 2, y - b),
                (x + a - 3, y - b + 1),
                (x + a, y - 1),
                (x + a // 2, y + b),
                (x - a + 2, y + b - 1),
            ]
            for dy, col in [
                (4, "21557a" if cold else "ffad23"),
                (3, "5b9ac1" if cold else "58182a"),
                (0, "cdeef3" if cold else "87243a"),
            ]:
                draw.polygon([(i, j + dy) for i, j in pts], "#" + col)
            draw.line(pts[:3], "#f4ffff" if cold else "#bf3d2c")
    return img


def frost(ice):
    snow = Image.open(sys.argv[1]).convert("RGBA")
    assert snow.size == (456, 608)
    # Wind-scoured snow with the pack's soft stipple, no tree-tile matte.
    grain = noise(5, 3) + noise(19, 2) + noise(68)
    ground = shade(2.5 + grain * 1.8, "98bfd7 b2d4e5 c6e2ed d8eef1 e4f6f4 f7fffd")
    pattern = Image.new("RGB", (W, H))
    for y in range(0, H, 24):
        for x in range(0, W, 24):
            u, v = r.choice([(120, 24), (216, 24), (216, 24), (216, 24), (216, 24), (120, 48)])
            pattern.paste(snow.crop((u, v, u + 24, v + 24)), (x, y))
    ground = Image.blend(ground, pattern, 0.29)
    d = distance(ice) - distance(~ice)
    # Several broken layers of slush give way to long crystalline planes.
    frost = noise(4) * 4 + noise(1) * 2
    facets = noise(17, 3) * 1.9 + noise(64) * 1.7 + noise(3, 7) * 0.4
    lake = shade(
        2.1 + facets + 1.4 * np.exp(-np.maximum(0, d) / 16), "347bb5 418fc3 50a6d1 66bbdc 81d6e6 a2e8ee"
    )
    ground.paste(lake, (0, 0), Image.fromarray(ice))
    paint(ground, (d > 0) & (d + frost < 5), "95e2ee")
    paint(ground, (d > 0) & (d + frost < 2.6), "4185af")
    paint(ground, (d < 0) & (-d + frost < 5), "effffb")
    paint(ground, (d < -8) & (d > -13) & (grain > 0.75), "9ac4dd")
    draw = ImageDraw.Draw(ground)
    for _ in range(11000):
        x, y = r.randrange(W), r.randrange(H)
        if d[y, x] < 12:
            continue
        if r.randrange(11):
            wide = r.randrange(5, 21)
            for j in range(r.randrange(1, 4)):
                draw.line(
                    (x + j * 5, y - j * 2, x + j * 5 + wide, y - j * 2),
                    r.choice(["#8dd6e9", "#abe9ef", "#65b8dc"]),
                )
        else:
            for j in range(r.randrange(3, 8)):
                a, b = x + r.randint(-8, 12), y + r.randint(2, 7)
                if not (0 < a < W and b < H and d[b, a] > 2):
                    break
                draw.line((x, y, a, b), "#377bb0")
                draw.line((x + 1, y, a + 1, b), "#adecf7")
                if j == 2:
                    draw.line((a, b, a - 9, b + 2), "#4387bb")
                x, y = a, b
    return ground


def keep(layout):
    img = Image.new("RGB", (W, H), "#322639")
    draw = ImageDraw.Draw(img)
    # Each stone is one material. Paths wear into the courtyard rather
    # than stopping at a rectangular boundary in the middle of a tile.
    worn = noise(52) + noise(9) * 0.44
    for y in range(0, H, 14):
        x = -r.randrange(28)
        while x < W:
            a = r.randint(17, 33)
            col = r.choice(["#574351", "#584350", "#614958", "#5c4653", "#503f50"])
            if worn[y, max(0, x)] > 0.28:
                col = r.choice(["#674b50", "#704e50", "#624652"])
            draw.rounded_rectangle((x, y, x + a - 2, y + 12), radius=r.choice([1, 1, 2, 3]), fill=col)
            draw.line((x + 2, y, x + a - 4, y), "#816064")
            draw.line((x + 2, y + 12, x + a - 4, y + 12), "#403043")
            if r.random() < 0.35:
                draw.line((x + 2, y + 1, x + 7, y + 1), "#a97b6e")
            if r.random() < 0.24:
                draw.line([(x + 7, y), (x + 4, y + 4), (x + 10, y + 6), (x + 9, y + 9)], "#3d2e3d")
            if r.random() < 0.2:
                # Keep the tile's patina inside one block, clear of mortar.
                stain = fire.crop((128, 80, 144, 96)).resize((a - 5, 10), Image.Resampling.NEAREST)
                img.paste(stain, (x + 2, y + 2), stain.getchannel("A").point(lambda v: v // 4))
            x += a
    # A bronze compass set into the floor of the central forge.
    x, y = W // 2, H // 2
    for rad, col in [
        (117, "#332339"),
        (113, "#c68754"),
        (110, "#3b2939"),
        (94, "#835045"),
        (92, "#312435"),
        (86, "#ac6d4a"),
    ]:
        draw.ellipse((x - rad, y - rad, x + rad, y + rad), outline=col, width=3)
    for j in range(32):
        angle = j * np.pi / 16
        u, v = int(x + 102 * np.cos(angle)), int(y + 102 * np.sin(angle))
        a = 6 if j % 4 == 0 else 3
        draw.polygon([(u - a, v), (u, v - a), (u + a, v), (u, v + a)], "#edab54" if j % 4 == 0 else "#986347")
    return img


def shelf(layout, cold, ice):
    mask = Image.new("L", (W, H))
    for i, path in enumerate(layout["paths"]):
        ImageDraw.Draw(mask).polygon([(p["x"] / 3, p["y"] / 3) for p in path], 0 if i else 255)
    land = np.array(mask) > 0
    channel = np.abs(np.abs(X - W / 2) - np.array(layout["river"])[:, None])
    solid = land if cold else land & (channel > 91 / 3)
    coast = distance(~solid)
    img = ocean(cold, coast, land)
    rim = distance(solid)
    ground = frost(ice) if cold else keep(layout)
    rough = noise(5) * 3 + noise(1) * 2
    if cold:
        for edge, col in [(9, "b1d3e6"), (6, "f5ffff"), (1, "93cbdc")]:
            paint(ground, rim + rough <= edge, col)
    else:
        # Reflected heat catches the faces of stones near the rim.
        glow = np.clip((46 - rim + rough * 2) // 8, 0, 5).astype("uint8") * 13
        ground.paste("#ff7936", (0, 0, W, H), Image.fromarray(glow))
        for edge, col in [(9, "3c2838"), (7, "795053"), (5, "ad6a50"), (2, "45283b")]:
            paint(ground, rim + rough <= edge, col)
        for edge, col in [(5, "f7612c"), (2, "ffd956")]:
            paint(img, coast + rough < edge, col)
    # Extrude only south-facing exposed rock. Interior lava stays at
    # floor height, and meets the caldera through the SAME opening.
    rng = gen.integers(0, 4, W // 8 + 1)
    draw = ImageDraw.Draw(img)
    for y, x in np.argwhere(solid[:-1] & ~land[1:]):
        y, x = int(y), int(x)
        col = x // 8
        depth = 38 + int(rng[col]) * 3 + (x // 3) % 2
        for j in range(depth):
            k = (x + int(j * 0.12) + int(rng[col])) % 9
            shadeIndex = int(rng[col]) + (2 if k < 2 else -1 if k > 6 else 0)
            if cold:
                palette = ["#173661", "#245084", "#316b9a", "#4584b4", "#66abd1", "#91d3e8"]
                shadeIndex += 2 if j < 5 else -1 if j > depth - 7 else 0
            else:
                palette = ["#211627", "#342032", "#4c2939", "#663140", "#873b39", "#bb4a2d"]
                shadeIndex += -2 if j < 7 or (j + col * 3) % 17 < 2 else 0
            draw.point((x, y + j), palette[max(0, min(5, shadeIndex))])
        draw.line((x, y + depth - 4, x, y + depth), "#2c668d" if cold else "#d03b24")
        draw.line((x, y + depth, x, y + depth + 1), "#a5ebed" if cold else "#ffb832")
        if cold and x % 5 == 0:
            draw.polygon([(x - 2, y), (x + 2, y), (x, y + r.randint(6, 26))], "#b2e7f2")
    img.paste(ground, (0, 0), Image.fromarray(solid))
    if not cold:
        for mouth in layout["falls"]:
            # The upper river drops the height of the cliff into the basin.
            x, y = round(mouth["x"] / 3), round(mouth["y"] / 3)
            for i in range(-30, 31):
                j = r.randint(-2, 2)
                z = y + 42 + j
                color = ["#e5401a", "#f95815", "#ff821a", "#ffac1d", "#ffce32"][
                    int(rng[(i + 30) // 3]) + 1 if i % 4 else 0
                ]
                draw.line((x + i, y + j, x + i, z), color)
                draw.line((x + i, y + j, x + i, y + 4 + j), "#ffb322")
                if i % 3:
                    draw.line((x + i, y + j, x + i, y + j + 1), "#ffe65d")
                draw.line((x + i, z - r.randrange(8), x + i, z + 3), "#ffba22")
            for _ in range(47):
                a, b = x + r.randint(-36, 34), y + 42 + r.randint(-3, 6)
                draw.line((a, b, a + r.randint(2, 9), b), r.choice(["#ffec65", "#ff8e12", "#ffd73a"]), 2)
        for u, v in layout["spans"]:
            x, y = round(u / 3), round(v / 3)
            draw.rectangle((x - 72, y - 31, x + 72, y + 39), "#301e2f")
            for j in range(-72, 72, 12):
                draw.rectangle((x + j, y - 30, x + j + 10, y + 30), "#845853")
                draw.line((x + j, y - 29, x + j, y + 29), "#ca8962", 2)
                for dy in [-28, 22]:
                    draw.rectangle((x + j, y + dy, x + j + 11, y + dy + 6), "#402736")
                    draw.rectangle((x + j + 4, y + dy + 1, x + j + 6, y + dy + 4), "#e6a452")
    return img.convert("RGBA")


def pine():
    # Build overlapping drooping boughs, with a snow load on each one.
    # Transparent air between branches rather than square ground tiles.
    img = Image.new("RGBA", (84, 108))
    d = ImageDraw.Draw(img)
    d.rectangle((37, 70, 47, 102), "#1a304a")
    d.rectangle((39, 72, 43, 101), "#805759")
    d.line((40, 87, 40, 99), "#cf9275")
    tiers = r.choice([5, 6, 6])
    for tier in range(tiers):
        z = 91 - tier * 12
        half = 5 + (tiers - tier - 1) * 4
        lean = r.randint(-2, 2)
        for j in [-1, 1, -0.54, 0.54, 0]:
            x = 42 + int(half * j) + lean
            y = z - int(abs(j) * 8) + r.randint(-3, 3)
            a = 42 + lean
            width = max(3, int(half * 0.31))
            for shift, col in [
                (8, "#16374a"),
                (5, "#216069"),
                (2, "#388284"),
                (-1, "#88bad0"),
                (-4, "#cee7ef"),
            ]:
                d.polygon(
                    [
                        (a, z - 23 + shift),
                        (x - width, y - 2 + shift),
                        (x - 2, y + shift),
                        (x, y + 2 + shift),
                        (x + width, y - 2 + shift),
                    ],
                    col,
                )
            d.line([(a, z - 27), (x - width, y - 7), (x - 2, y - 5)], "#f6fffc", 2)
            d.line([(x + width - 1, y - 4), (x + width - 3, y), (x + width - 5, y - 1)], "#739fbc", 2)
            if tier < 4:
                for k in range(4):
                    b = x + r.randint(-width, width)
                    d.line((b, y + 5, b - 1, y + 8 + r.randint(0, 2)), "#20505c")
    return img, 102


def crystal():
    img = Image.new("RGBA", (48, 64))
    d = ImageDraw.Draw(img)
    for x, y, h, w, s in [
        (12, 52, 33, 9, -7),
        (34, 50, 36, 9, 6),
        (21, 54, 51, 11, 0),
        (31, 59, 22, 7, 6),
        (12, 58, 17, 6, -5),
    ]:
        tip = (x + s, y - h)
        d.polygon([(x - w, y), (x - w + s, y - h + 10), tip, (x + w + s, y - h + 9), (x + w, y)], "#283968")
        d.polygon(
            [(x - w + 2, y - 2), (x - w + s + 2, y - h + 10), tip, (x + s, y - h + 14), (x, y - 4)], "#6d85db"
        )
        d.polygon(
            [(x + 1, y - 3), (x + s, y - h + 14), (x + w + s - 1, y - h + 10), (x + w - 2, y - 1)], "#494e9a"
        )
        d.polygon(
            [(x - w + s + 2, y - h + 10), tip, (x + w + s - 1, y - h + 10), (x + s, y - h + 14)], "#addffa"
        )
        d.line([(x - w + 2, y - 10), (x - w + s + 2, y - h + 10), tip], "#efffff", 2)
    return img, 52


def masonry(d, x, y, w, h):
    d.rectangle((x, y, x + w - 1, y + h - 1), "#241b2c")
    for j in range(1, h - 3, 8):
        for k in range(-7 if j % 16 == 1 else 1, w - 2, 16):
            a, b = x + max(1, k), x + min(w - 2, k + 14)
            d.rectangle(
                (a, y + j, b, y + min(j + 6, h - 2)), r.choice(["#683c45", "#7c4544", "#603847", "#553346"])
            )
            d.line((a, y + j, b, y + j), "#ac6451")
            d.line((a, y + j + 5, b, y + j + 5), "#422335")


def tower(img, x, y, w, h):
    d = ImageDraw.Draw(img)
    masonry(d, x, y, w, h)
    for j, col in enumerate(["#26172a", "#a6634e", "#56313f"]):
        d.rectangle((x - 1 + j, y - 5 + j, x + w - j, y + 6 - j), col)
    for u in range(x, x + w - 4, 10):
        d.rectangle((u, y - 8, u + 6, y + 1), "#2c1c2e")
        d.rectangle((u + 1, y - 8, u + 5, y - 3), "#8d504a")
        d.line((u + 1, y - 8, u + 5, y - 8), "#da8c59")
    for pos in (x + 2, x + w - 7):
        d.rectangle((pos, y + 7, pos + 4, y + h - 2), "#382134")
        d.line((pos, y + 8, pos, y + h - 3), "#a05442")
    mid = x + w // 2
    d.rectangle((mid - 3, y + 11, mid + 3, y + 24), "#261928")
    d.rectangle((mid - 1, y + 13, mid + 1, y + 22), "#ff6626")
    d.line((mid, y + 17, mid, y + 22), "#ffdf75")
    d.rectangle((x - 1, y + h - 5, x + w, y + h - 1), "#402438")
    d.line((x, y + h - 5, x + w - 1, y + h - 5), "#ca7554")


def fort(o):
    w, h = round(o["width"] / 3), round(o["height"] / 3)
    img = Image.new("RGBA", (w + 10, h + 50))
    d = ImageDraw.Draw(img)
    if w < h:
        masonry(d, 6, 30, w - 2, h + 16)
        for z in range(25, h + 12, 12):
            d.rectangle((10, z, w - 1, z + 10), "#352035")
            d.line((10, z, w - 1, z), "#80504e", 2)
        tower(img, 4, 12, w + 2, 44)
        tower(img, 4, h - 4, w + 2, 50)
    else:
        masonry(d, 5, 37, w, h + 8)
        for i in range(0, w, 16):
            img.alpha_composite(fire.crop((32, 16, 48, 32)), (i + 5, 27))
        for i in range(7, w - 3, 12):
            d.rectangle((i, 22, i + 8, 31), "#301b2b")
            d.rectangle((i + 1, 21, i + 7, 26), "#8c5144")
            d.line((i + 1, 21, i + 7, 21), "#d48856")
        for x in [3, w - 25]:
            tower(img, x, 12, 30, h + 34)
        for x in range(5 + w // 2, w - 23, 60):
            d.polygon([(x - 8, 33), (x + 8, 33), (x + 8, h + 38), (x, h + 32), (x - 8, h + 38)], "#771e36")
            d.rectangle((x - 6, 34, x + 3, h + 26), "#bd343d")
            d.rectangle((x - 10, 33, x + 10, 35), "#e59048")
            for j in [-3, 0, 3]:
                d.line((x + j, 41, x + j - 2, 50 - abs(j)), "#ffce65", 2)
    return img, 45 + h // 2


def monument(idol):
    # Braziers and horned basalt masks share a bevelled plinth. The bowl
    # sits 32 art pixels above the anchor to meet the runtime flames.
    img = Image.new("RGBA", (56, 88))
    d = ImageDraw.Draw(img)
    a = 20 if idol else 14
    for y, w, h in [(68, a, 14), (49, a - 4, 22), (40, a - 1, 12)]:
        d.rectangle((28 - w, y, 28 + w, y + h), "#211727")
        d.rectangle((29 - w, y + 2, 26 + w, y + h - 3), "#603440")
        d.rectangle((31 - w, y + 2, 22 + w, y + h - 4), "#995245")
        d.line((30 - w, y + 2, 26 + w, y + 2), "#eb9753", 2)
        for x in range(34 - w, 27 + w, 6):
            d.line((x, y + 5, x, y + h - 4), "#422136", 2)
    if not idol:
        d.polygon([(10, 33), (46, 33), (39, 46), (17, 46)], "#26172a")
        d.line((11, 35, 45, 35), "#ffbf5c", 2)
        d.line((14, 39, 42, 39), "#995146", 2)
        return img, 67
    # Sculpt the left half, then mirror it across the brow.
    for path, color in [
        ([(28, 5), (18, 11), (3, 5), (8, 23), (3, 32), (14, 45), (17, 57), (28, 61)], "#201728"),
        ([(28, 8), (18, 15), (6, 9), (12, 24), (7, 32), (17, 42), (19, 54), (28, 57)], "#70404a"),
        ([(28, 9), (19, 17), (7, 10), (14, 23), (9, 32), (18, 28), (28, 33)], "#b77051"),
        ([(7, 10), (20, 18), (15, 20)], "#ffc274"),
        ([(14, 24), (26, 30), (22, 37), (14, 33)], "#271a2e"),
        ([(16, 28), (23, 31), (21, 34), (18, 33)], "#ff6023"),
        ([(17, 29), (22, 31), (20, 32)], "#ffef87"),
        ([(28, 22), (23, 38), (17, 42), (19, 50), (28, 52)], "#a75b45"),
        ([(28, 26), (24, 39), (19, 43), (28, 42)], "#dc8a58"),
        ([(20, 44), (24, 45), (24, 49), (21, 48)], "#422134"),
        ([(14, 39), (10, 53), (20, 43)], "#f4bf79"),
    ]:
        d.polygon(path, color)
    img.paste(img.crop((0, 0, 28, 61)).transpose(Image.Transpose.FLIP_LEFT_RIGHT), (28, 0))
    return img, 67


def landing(img, x, y, cold):
    # Wide, worn approach steps taper into broken paving/snow at the sides.
    d = ImageDraw.Draw(img)
    dark, face, lip, top = (
        ("#527fa7", "#8db1ce", "#f5ffff", "#c7e2ed") if cold else ("#281a29", "#764046", "#d28454", "#945b50")
    )
    for j in range(5):
        v = y + 26 - j * 9
        w = 62 - 2 * j
        d.rectangle((x - w, v, x + w, v + 10), dark)
        d.rectangle((x - w + 1, v + 1, x + w - 1, v + 8), face)
        d.rectangle((x - w + 1, v + 1, x + w - 1, v + 5), top)
        d.line((x - w + 1, v + 5, x + w - 1, v + 5), lip)
        for k in range(-w + 9 + (j % 2) * 10, w, 22):
            d.line((x + k, v, x + k, v + 9), dark)
            d.line((x + k + 1, v + 1, x + k + 1, v + 4), lip)
        for s in (-1, 1):
            u = x + s * w
            if cold:
                for n in range(8):
                    a, b = u + r.randint(-7, 4), v + r.randint(-6, 6)
                    d.ellipse((a, b, a + 9, b + 6), top)
                    d.line((a + 2, b, a + 6, b), lip, 2)
            else:
                d.rectangle((u - 4, v, u + 4, v + 9), dark)
                d.rectangle((u - 3, v + 1, u + 3, v + 6), face)
                d.line((u - 3, v + 1, u + 3, v + 1), lip)
                d.rectangle((u - 1, v + 3, u + 1, v + 5), "#ffb73a")


def arch(cold):
    # A recessed threshold flanked by two solid piers. The negative space
    # under the lintel is the same width as the passage between colliders.
    img = Image.new("RGBA", (108, 116))
    d = ImageDraw.Draw(img)
    stone = (
        ["#193759", "#476997", "#80accc", "#e9ffff"] if cold else ["#28172b", "#613142", "#ab5744", "#eda557"]
    )
    light = ["#226cbb", "#48d6ff", "#cefaff"] if cold else ["#c73019", "#ff8223", "#ffe490"]
    for j in range(6):
        w = 35 - j * 3
        top = 11 + 4 * j
        d.polygon(
            [
                (54 - w, 102),
                (54 - w, top + 23),
                (54 - w // 2, top + 5),
                (54, top),
                (54 + w // 2, top + 5),
                (54 + w, top + 23),
                (54 + w, 102),
            ],
            stone[0] if j % 2 == 0 else stone[1],
        )
    for j in range(4):
        w = 20 - j * 4
        top = 36 + 7 * j
        d.polygon(
            [(54 - w, 98), (54 - w, top + 17), (54, top), (54 + w, top + 17), (54 + w, 98)],
            [light[1], stone[0], light[0], stone[0]][j],
        )
    for j in range(6):
        w = 14 + j * 3
        d.rectangle((54 - w, 85 + 4 * j, 54 + w, 88 + 4 * j), stone[0])
        d.line((54 - w, 85 + 4 * j, 54 + w, 85 + 4 * j), light[j % 3])
    for side in [-1, 1]:
        x = 54 + 35 * side
        if cold:
            for i in range(6):
                y = 28 + i * 13
                d.rounded_rectangle((x - 13, y, x + 13, y + 14), 3, stone[1], stone[0], 2)
                d.line((x - 10, y + 2, x + 10, y + 2), stone[2], 2)
                d.line((x - 8, y + 6, x - 8, y + 10), stone[3], 2)
            d.polygon([(x - 17, 33), (x - 12, 21), (x, 10), (x + 15, 26), (x + 16, 36)], stone[2])
            d.line([(x - 15, 30), (x - 11, 21), (x, 10), (x + 15, 26)], stone[3], 5)
        else:
            tower(img, x - 14, 23, 28, 84)
            d.polygon([(x - 9, 17), (x + side * 13, 2), (x + 7, 16)], stone[2])
        for j in range(6):
            u = 54 + side * (5 + j * 5)
            y = 14 + j * j // 2
            d.rectangle((u - 3, y, u + 3, y + 14), stone[0])
            d.rectangle((u - 2, y + 1, u + 2, y + 10), stone[2])
            d.line((u - 2, y + 1, u + 2, y + 1), stone[3], 2)
        d.rectangle((x - 4, 56, x + 4, 79), stone[0])
        d.polygon([(x, 57), (x - 3, 67), (x, 78), (x + 3, 67)], light[1])
    for size, col in [(14, stone[0]), (11, stone[2]), (8, stone[0]), (6, light[1]), (3, light[2])]:
        d.polygon([(54, 21 - size), (54 + size, 21), (54, 21 + size), (54 - size, 21)], col)
    if cold:
        for x in [12, 20, 25, 77, 87, 92]:
            d.polygon([(x, 31), (x + 4, 31), (x + 1, r.randint(38, 53))], stone[3])
    return img, 98


def bake(name):
    global r, gen
    r = random.Random(421)
    gen = np.random.default_rng(711)
    cold = name == "fjord"
    layout, ice = survey(name)
    img = shelf(layout, cold, ice)
    sprites = Image.new("RGBA", (1024, 1536))
    shadow = Image.new("RGBA", img.size)
    d = ImageDraw.Draw(shadow)
    frames = []
    u = v = row = 0

    def place(art, x, y, width, depth):
        nonlocal u, v, row
        piece, anchor = art
        w, h = piece.size
        if u + w + 2 > sprites.width:
            v += row + 2
            u = row = 0
        assert v + h <= sprites.height
        sprites.alpha_composite(piece, (u, v))
        frames.append([u, v, w, h, round(x), round(y), anchor])
        u += w + 2
        row = max(h, row)
        x, y = round(x / 3), round(y / 3)
        a, b = round(width / 6), round(depth / 6)
        if cold:
            d.polygon(
                [(x - a, y), (x + 12, y - 8), (x + 44, y + 17), (x + 15, y + 12), (x, y + 10)], "#33679b66"
            )
        else:
            d.rectangle((x - a, y - b, x + a + 14, y + b + 6), "#180f2499")
        d.ellipse((x - a - 3, y - b, x + a + 4, y + b + 2), "#28427666" if cold else "#20152688")

    for o in layout["objects"]:
        kind = o["id"].split("-")[0]
        if kind == "jamb":
            continue
        if kind == "pine":
            art = pine()
        elif kind == "spire":
            art = crystal()
        elif kind == "bastion":
            art = fort(o)
        elif kind in ("pillar", "idol"):
            art = monument(kind == "idol")
        else:
            raise ValueError(o["id"])
        place(art, o["x"] + o["width"] / 2, o["y"] + o["height"] / 2, o["width"], o["height"])
    for p in layout["gates"]:
        x, y = round(p["x"] / 3), round(p["y"] / 3)
        landing(img, x, y, cold)
        place(arch(cold), p["x"], p["y"], 284, 68)
    img.alpha_composite(shadow)
    img.convert("RGB").save(out / f"{name}-terrain.webp", lossless=True, method=6)
    sprites.crop((0, 0, 1024, v + row)).save(out / f"{name}-scenery.webp", lossless=True, method=6)
    Path(f"src/scene/{name}Frames.json").write_text(json.dumps(frames) + "\n")


for arena in sys.argv[3:] or ["fjord", "inferno"]:
    if arena == "fjord":
        from bake_undertow import bake as bake_fjord

        bake_fjord()
    else:
        bake(arena)
