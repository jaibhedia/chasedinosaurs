"""Bake the illustrated Fjord. Same dependencies as smooth_art.py plus numpy and scipy.

Run `python3 scripts/smooth_fjord.py` from the repo root. The linework,
depth anchors and ice boundary use the playable map's geometry.
"""

import json
import math
import random
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter
from smooth_art import gradient, out, render

W, H = 3840, 2390
scale = 1.5
r = random.Random(9284)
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


def noise(cell, stretch=1):
    a = gen.random((H // cell + 1, int(W / cell / stretch) + 1), dtype=np.float32)
    return np.asarray(Image.fromarray(a).resize((W, H), Image.Resampling.BICUBIC)) - 0.5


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


def shore(layout):
    land = Image.new("L", (W, H))
    for i, path in enumerate(layout["paths"]):
        pts = [(p["x"] / scale, p["y"] / scale) for p in path]
        ImageDraw.Draw(land).polygon(pts, 255 if not i else 0)
    inside = np.asarray(land) > 0
    edge = distance_transform_edt(inside) - distance_transform_edt(~inside)
    return gaussian_filter(edge.astype(np.float32), 1.6) + noise(23) * 4


def sea(edge):
    # The lower edge of the glacier casts a long, soft shadow into the sea.
    lip = np.roll(edge, 62, axis=0)
    surf = np.maximum(lip, edge)
    light = 0.20 + noise(115) * 0.32 + noise(15, 5) * 0.16 + noise(4, 7) * 0.09
    light += 0.59 * np.exp(np.minimum(surf, 0) / 54)
    light += 0.19 * np.cos(surf * 0.38 + noise(14) * 4) * np.exp(-abs(surf) / 22)
    ocean = ramp(light, "113366 155292 0d85bc 1cbadc 8cf7ff eaffff")
    d = ImageDraw.Draw(ocean, "RGBA")
    for _ in range(5400):
        x, y = r.randrange(W), r.randrange(H)
        if surf[y, x] > -10:
            continue
        a = r.randrange(5, 35)
        if r.random() < 0.09:
            b = a * 0.58
            pts = [
                (x - a, y),
                (x - a * 0.6, y - b),
                (x + a * 0.55, y - b * 0.8),
                (x + a, y),
                (x + a * 0.28, y + b),
                (x - a * 0.75, y + b * 0.7),
            ]
            for dy, color in ((10, "#173d7555"), (7, "#3972aa"), (3, "#64c5f8"), (0, "#cef6ff")):
                d.polygon([(u, v + dy) for u, v in pts], color)
            d.line(pts[:3], "white", 2)
        else:
            d.ellipse((x - a, y, x + a, y + r.uniform(0.6, 2.4)), (147, 237, 255, r.randrange(20, 100)))
    # Fluted, semi-transparent ice under the snow cap.
    vertical = np.maximum(-edge, 0) / np.maximum(lip - edge, 1)
    facets = noise(65, 0.2) * 0.28 + noise(96, 0.055) * 0.18 + noise(31, 0.12) * 0.09
    face = ramp(0.85 - 0.75 * vertical + facets, "244384 3265b7 3babe4 7ee8ff daffff")
    face.paste("#28508b", (0, 0, W, H), mask(0.48 * np.exp(-abs(edge + 7) / 5)))
    ocean.paste(face, (0, 0), mask(lip + 1))
    return ocean


def ice_sheet(dist):
    # Long glints refracted through blue ice. Leave the darker, branching
    # fissures to Icequake so normal skate marks never read as a hazard.
    haze = noise(129) * 0.48 + noise(56, 2) * 0.23 + noise(9, 6) * 0.07
    y, x = np.ogrid[:H, :W]
    beam = (x + 0.63 * y).astype(np.float32)
    shine = np.maximum(np.sin(beam / 81 + np.cos(beam / 27)), 0)
    light = 0.33 + haze + 0.12 * shine**7 + 0.075 * shine
    light += 0.42 * np.exp(np.minimum(dist, 0) / 48)
    lake = ramp(light, "3876bf 458fd7 55b6e7 8ce7fa b8fcfc")
    d = ImageDraw.Draw(lake, "RGBA")
    for _ in range(7400):
        x, y = r.randrange(W), r.randrange(H)
        if dist[y, x] > -5:
            continue
        a = r.randrange(5, 58)
        if r.random() < 0.15:
            # Little bubbles suspended in the ice.
            for j in range(3):
                b = r.uniform(1, 4)
                u, v = x + r.uniform(-8, 8), y + r.uniform(-6, 6)
                d.ellipse((u - b, v - b * 0.7, u + b, v + b * 0.7), (208, 255, 255, r.randint(50, 130)))
        elif r.random() < 0.09:
            for j in (0, 5):
                d.arc(
                    (x - a * 4, y - a + j, x + a * 4, y + a + j),
                    r.randint(10, 45),
                    r.randint(76, 138),
                    (216, 255, 255, 70),
                )
        else:
            d.polygon(
                [(x - a, y), (x + a * 0.65, y - 1.4), (x + a, y), (x - a * 0.3, y + 1.7)],
                (222, 255, 255, r.randint(22, 70)),
            )
    for _ in range(150):
        x, y = r.randrange(W), r.randrange(H)
        if dist[y, x] > -15:
            continue
        b = r.randint(4, 9)
        for a in (0, math.pi / 2):
            d.polygon(
                [
                    (x + math.cos(a + j * math.pi / 4) * v, y + math.sin(a + j * math.pi / 4) * v)
                    for j, v in enumerate([b, 1.5, b * 0.8, 1.5, b, 1.5, b * 0.8, 1.5])
                ],
                (252, 255, 255, 180),
            )
    return lake


def ground(edge, dist):
    ocean = sea(edge)
    lake = ice_sheet(dist)
    # Banks are shallow enough to skate across; bevel their powdery edges.
    rough = noise(15) * 6 + noise(5) * 2
    bank = dist + rough
    depth = np.minimum(bank, edge * scale)
    dy, dx = np.gradient(gaussian_filter(depth, 3))
    light = 0.69 + noise(74, 1.7) * 0.32 + noise(23, 1.6) * 0.13 + noise(8) * 0.034
    light += (0.27 * dx + 0.36 * dy) * np.exp(-abs(depth - 9) / 13)
    light -= 0.38 * np.exp(-abs(depth) / 4)
    snow = ramp(light, "5989c8 99c4ed cce4fc eefaff fffffa")
    # Wind-scoured hollows break up the large snowfields.
    detail = ImageDraw.Draw(snow, "RGBA")
    for _ in range(2800):
        x, y = r.randrange(W), r.randrange(H)
        if depth[y, x] < 16:
            continue
        a = r.randrange(5, 20)
        detail.arc((x - a, y - 2, x + a, y + 4), 190, 316, (93, 146, 220, 82), 2)
        detail.arc((x - a, y - 4, x + a, y + 1), 200, 310, (255, 255, 255, 220), 2)
        for _ in range(4):
            u, v = x + r.randint(-16, 16), y + r.randint(-7, 7)
            detail.ellipse((u, v, u + 3, v + 2), (129, 185, 227, 75))
    snow = snow.filter(ImageFilter.GaussianBlur(0.85))
    lake.paste("#14548f", (0, 0, W, H), mask(0.57 * np.exp(-abs(bank + 4) / 10)))
    lake.paste("#e6ffff", (0, 0, W, H), mask(0.55 * np.exp(-abs(bank + 11 + rough) / 1.9)))
    lake.paste(snow, (0, 0), mask(bank + 1))
    ocean.paste(lake, (0, 0), mask(edge + 1))
    return ocean


def tree(seed):
    rand = random.Random(seed)
    art = [
        gradient("bark", "352744 8c5442 55344a"),
        gradient("fir", ["4eacc6 126887 12405d", "43c5b3 11797e 134057", "64b4e1 346293 273f71"][seed % 3]),
        gradient("snow", "fffffe eaf9ff b1dbfc 729adb"),
        gradient("cap", "ffffff f3fdff cfefff 89b8ee", True),
        '<path fill="url(#bark)" stroke="#233956" stroke-width="4" d="M102 217L150 217Q143 287 161 301Q127 318 91 301Q104 281 102 217"/>',
        '<path fill="#e49551" d="M105 248L114 249L107 296L100 299Z"/>',
        '<path fill="url(#snow)" d="M76 307Q80 294 101 298Q115 309 147 299Q172 291 178 306Q142 322 76 307"/>',
    ]
    # Drooping layered tiers. The dark needles under each snow pillow form
    # the silhouette; their undersides pick up the blue reflected light.
    height = rand.uniform(0.72, 1.02)
    width = rand.uniform(0.75, 1.04)
    lean = rand.uniform(-0.15, 0.15)
    load = rand.uniform(0.68, 0.93)
    for i, (y, w, h) in enumerate(
        [(268, 111, 111), (224, 96, 110), (181, 80, 99), (142, 61, 89), (100, 44, 86)]
    ):
        u = 126 + lean * (268 - y)
        v = 269 - (268 - y) * height
        art.append(
            f'<g transform="translate({u} {v}) scale({w*width/100} {h*height/100}) rotate({rand.uniform(-4,4)})">'
        )
        art.append(
            """<path fill="#203c68" opacity=".4" d="M-94 -29 Q-99 4 -55 -1 Q-29 13 0 10 Q65 10 92 -12L0 -80Z"/>
          <path fill="url(#fir)" stroke="#164461" stroke-width="3" d="M-3 -84 Q-32 -57 -98 -28 Q-108 -22 -80 -19 L-91 -10 Q-84 -5 -68 -10 L-71 -3 Q-59 0 -43 -6 L-46 1 Q-38 3 -20 -1 L-11 7 L-8 2 L0 10 L11 2 L17 5 L27 -3 L44 1 L42 -6 L69 -2 L65 -10 Q79 -6 88 -11 L79 -20 Q107 -18 97 -29 Q38 -51 3 -84Z"/>
          <path fill="#8ce4e5" opacity=".55" d="M-83 -17L-52 -34L-68 -18L-60 -19L-72 -13L-70 -17ZM-38 -9L-22 -28L-28 -11L-24 -14L-29 -6Z M48 -13L31 -32L36 -15L29 -18L39 -9L38 -14Z"/>"""
        )
        art.append(f'<g transform="translate(0 {-100*(1-load)}) scale({rand.uniform(.88,.98)} {load})">')
        art.append(
            """
          <path fill="url(#snow)" d="M-9 -92Q0 -111 10 -92C33 -57 69 -50 93 -32Q107 -18 84 -15Q67 -11 53 -18Q38 -4 20 -12Q2 11 -23 -9Q-50 -5 -61 -16Q-106 -5 -97 -29C-77 -49 -44 -51 -9 -92Z"/>"""
        )
        for j in (-2, -1, 0, 1, 2):
            x = j * 34 + rand.uniform(-6, 6)
            y1 = -18 - abs(j) * 6 + rand.uniform(-9, 6)
            art.append(f'<g transform="translate({x} {y1}) rotate({j*13})">')
            art.append(
                f'<path fill="url(#cap)" d="M-24 -10 Q-24 -24 1 {-64+abs(j)*21} Q23 -30 25 -11 C30 18 -29 15 -24 -10Z"/></g>'
            )
        art.append("</g>")
        if seed % 3 == 1 and i < 4:
            x = rand.choice([-1, 1]) * rand.randint(23, 62)
            for dx, dy in [(0, 0), (6, 6), (10, -2)]:
                art.append(
                    f'<circle cx="{x+dx}" cy="{dy-9}" r="4.5" fill="#af3152"/><circle cx="{x+dx-1}" cy="{dy-11}" r="2.6" fill="#ff8468"/>'
                )
        art.append("</g>")
    return render(252, 324, "".join(art)), 298


def crystal(seed):
    colors = ["ceffff 4df0fd 168ae3 404bb4", "f7ffff 7ddfff 4c80f4 5148ae", "e2ffff 4efbea 0db5ee 4455cd"]
    art = [
        gradient("gem", colors[seed % 3]),
        gradient("snow", "faffff bdeaff 83baf2"),
        '<g transform="translate(16 0)">',
    ]
    for x, y, h, w, angle in [
        (34, 148, 93 - seed * 10, 33, -17),
        (100, 150, 95 + seed * 9, 36, 15),
        (68, 164, 150 - seed * 14, 55, seed * 5 - 7),
        (98, 168, 62, 32, 23),
        (45, 168, 44, 26, -26),
    ]:
        art.append(f'<g transform="translate({x} {y}) rotate({angle}) scale({w/40} {h/100})">')
        art.append(
            """<path fill="url(#gem)" stroke="#2567af" stroke-width="2" d="M-17 0L-21 -81L-4 -100L19 -85L17 -7Z"/>
          <path fill="#dcffff" d="M-21 -81L-4 -100L-9 -74L-16 -12Z"/>
          <path fill="#2253ba" opacity=".65" d="M6 -75L19 -85L17 -7L4 -1Z"/>
          <path fill="#fff" opacity=".84" d="M-4 -100L6 -75L-9 -74ZM-11 -49L6 -68L6 -59L-10 -40Z"/>
          <path fill="none" stroke="#e3ffff" stroke-width="1.4" d="M-21 -81L-9 -74L6 -75L19 -85M-9 -74L-7 -9"/></g>"""
        )
    art.append(
        '<path fill="url(#snow)" d="M11 166Q17 151 41 157Q58 145 74 156Q87 152 99 160Q124 148 132 168Q79 193 11 166Z"/>'
    )
    return render(176, 192, "".join(art) + "</g>"), 156


def landing():
    art = [gradient("tread", "95badf e0f4ff f9fdff"), gradient("base", "728dbe 4e72a9")]
    for i in range(4):
        y = 78 - i * 21
        width = 271 - i * 18
        art.append(f'<g transform="translate({100-width/2} {y})">')
        for j in range(5):
            w = width / 5
            art.append(f'<rect x="{w*j}" width="{w}" height="28" rx="4" fill="url(#base)"/>')
            art.append(f'<rect x="{w*j+1}" width="{w-2}" height="21" rx="3" fill="url(#tread)"/>')
        art.append("</g>")
    art.append(
        """<path fill="#92bcd9" d="M24 33L100 7L176 33L100 73Z"/>
       <path fill="#efffff" d="M38 33L100 12L162 33L100 65Z"/>
       <path fill="#3ab2ee" d="M53 33L100 17L147 33L100 57Z"/>
       <path fill="#9fffff" d="M53 33L100 17L147 33L100 40Z"/>"""
    )
    return render(288, 114, '<g transform="translate(44 0)">' + "".join(art) + "</g>", (192, 76))


def gate():
    art = [
        gradient("stone", "d6f4ff 88bbeb 6083b6 3b5085"),
        gradient("gold", "fff8bf fcc362 c2793c"),
        gradient("cap", "ffffff e2f7ff 97c9ff"),
        gradient("gem", "d5ffff 3cfff7 009fcf 1451a3"),
    ]
    for s in (1, -1):
        art.append(f'<g transform="translate(162 294) scale({s} 1)" stroke="#273e70" stroke-width="4">')
        art.append(
            """<path fill="#324579" d="M0 -229Q125 -229 125 -126V15H68V-100Q66 -166 0 -166"/>
          <path fill="url(#stone)" d="M0 -253Q134 -243 134 -125H71Q71 -189 0 -189"/>
          <path fill="none" stroke="#80ffff" stroke-width="5" d="M1 -197Q77 -195 82 -126"/>
          <path fill="none" d="M45 -242L31 -185 M96 -217L57 -165 M124 -172L69 -147"/>
          <path fill="url(#stone)" d="M76 -127H133V13H76Z"/>
          <path fill="#385487" d="M90 -102L104 -111L117 -103V-25L104 -16L90 -25Z"/>
          <path fill="url(#gem)" stroke="#9bffff" stroke-width="2" d="M104 -94L112 -67L104 -44L96 -67Z"/>
          <path fill="url(#stone)" d="M65 -132H145V-112H65ZM64 -18H145V21H64Z"/>
          <path fill="url(#gold)" d="M63 -130H145V-121H63ZM69 -24H140V-12H69Z"/>
          <path fill="url(#cap)" stroke="none" d="M0 -265Q79 -274 126 -206Q153 -160 141 -147Q132 -138 125 -161Q113 -150 107 -170Q105 -187 84 -199Q64 -213 56 -208Q25 -221 0 -215Z"/>
          <path fill="url(#cap)" stroke="none" d="M52 20Q56 5 72 11Q107 -1 116 12Q140 -3 154 20Q125 38 52 27Z"/></g>"""
        )
    art.append(
        """<path fill="url(#gold)" stroke="#253f74" stroke-width="5" d="M162 8L203 60L162 128L121 60Z"/>
        <path fill="url(#gem)" stroke="#304c80" stroke-width="4" d="M162 24L188 61L162 107L136 61Z"/>
        <path fill="white" opacity=".8" d="M162 26L158 63L138 61Z"/>
        <path fill="#0da5dc" d="M158 63L186 61L162 105Z"/>"""
    )
    return render(324, 348, "".join(art)), 294


def bake():
    out.mkdir(exist_ok=True)
    layout, dist = survey()
    img = ground(shore(layout), dist)
    atlas = Image.new("RGBA", (2048, 1024))
    frames = []
    stamps = {}
    u = v = row = 0
    shadows = Image.new("L", img.size)
    contact = Image.new("L", img.size)
    d = ImageDraw.Draw(contact)

    def place(kind, seed, x, y):
        nonlocal u, v, row
        if (kind, seed) not in stamps:
            art, anchor = {"pine": tree, "spire": crystal, "gate": lambda _: gate()}[kind](seed)
            w, h = art.size
            if u + w > atlas.width:
                u, v, row = 0, v + row + 4, 0
            assert v + h <= atlas.height
            atlas.paste(art, (u, v))
            stamps[kind, seed] = (u, v, w, h, anchor)
            u += w + 4
            row = max(row, h)
        a, b, w, h, anchor = stamps[kind, seed]
        frames.append([a, b, w, h, x, y, anchor])
        x, y = round(x / scale), round(y / scale)
        alpha = atlas.crop((a, b, a + w, b + h)).getchannel("A")
        shade = alpha.transpose(Image.Transpose.FLIP_TOP_BOTTOM).resize((int(w * 0.61), int(h * 0.27)))
        shade = shade.transform(
            (shade.width + 120, shade.height), Image.Transform.AFFINE, (1, -1.3, 0, 0, 1, 0)
        )
        shadows.paste(
            108,
            (
                x - int(w * 0.305),
                y - int((h - anchor) * 0.27),
                x - int(w * 0.305) + shade.width,
                y - int((h - anchor) * 0.27) + shade.height,
            ),
            shade,
        )
        for dx in ([-69, 69] if kind == "gate" else [0]):
            d.ellipse((x + dx - 38, y - 12, x + dx + 38, y + 19), 166)

    for i, o in enumerate(layout["objects"]):
        kind = o["id"].split("-")[0]
        if kind == "jamb":
            continue
        seed = r.randrange(9) if kind == "pine" else i % 4
        place(kind, seed, int(o["x"] + o["width"] / 2), int(o["y"] + o["height"] / 2))
    for p in layout["gates"]:
        x, y = p["x"], p["y"]
        steps = landing()
        img.paste(steps, (round(x / scale) - 96, round(y / scale) - 26), steps)
        place("gate", 0, x, y)
    for layer, col, blur in [(shadows, "#385ca4", 6), (contact, "#263973", 9)]:
        img.paste(col, (0, 0, W, H), layer.filter(ImageFilter.GaussianBlur(blur)))
    img.save(out / "fjord-terrain.webp", quality=91, method=6)
    atlas.crop((0, 0, 2048, v + row)).save(out / "fjord-scenery.webp", quality=95, method=6)
    Path("src/scene/smoothFjord.json").write_text(json.dumps(frames) + "\n")


if __name__ == "__main__":
    bake()
