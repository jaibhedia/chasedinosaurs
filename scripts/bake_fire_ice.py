"""Bake level layers from the two free itch.io PNGs, outside the repo.
Run with Pillow and server dependencies installed. The TS footprints are
the single source for physics, route planning, rendering and the minimap.
"""

import json
import random
import subprocess
import sys
from PIL import Image, ImageDraw

layout = json.loads(
    subprocess.check_output(
        [
            "server/node_modules/.bin/tsx",
            "-e",
            """
    import {groves} from './src/scene/fjord';
    import {keepRuins} from './src/scene/inferno';
    import {ONLINE_SIZE as s} from './server/src/plains';
    console.log(JSON.stringify({fjord:groves(s.w,s.h),
        inferno:keepRuins().filter(o=>o.id.startsWith('bastion'))}));
    """,
        ]
    )
)


def bake(name, source):
    rng = random.Random(86)
    snow = name == "fjord"
    tiles = Image.open(source).convert("RGBA")
    assert tiles.size == ((456, 608) if snow else (192, 128))
    floor = Image.new("RGBA", (1440, 1792))
    # Only a level composition ships; never include a source tilesheet.
    size = 24 if snow else 16
    for y in range(0, 896, size):
        for x in range(0, 1440, size):
            if snow:
                a, b = (216, 24) if rng.randrange(6) else (120, 24)
                if rng.randrange(14) == 0:
                    a, b = rng.choice([(96, 0), (144, 48), (120, 48)])
            else:
                a, b = (
                    (80, 16) if rng.randrange(5) else (rng.choice([128, 144, 160]), 80)
                )
            floor.paste(tiles.crop((a, b, a + size, b + size)), (x, y))
    for o in layout[name]:
        x, y, w, h = (o[k] // 4 for k in ("x", "y", "width", "height"))
        # Keep the overhang within its own drawing rectangle, including
        # where two perpendicular fortress walls meet.
        img = Image.new("RGBA", (w, h))
        if snow:
            for j in range(0, h, 24):
                for i in range(0, w, 24):
                    a = 288 + (0 if not i else 48 if i == w - 24 else 24)
                    b = 0 if not j else 48 if j == h - 24 else 24
                    if w == 24 or h == 24:
                        a, b = 312, 96
                    img.paste(tiles.crop((a, b, a + 24, b + 24)), (i, j))
        else:
            # A recessed keep, ringed by dressed masonry. Tile the ends
            # separately so only the corners carry the return course.
            for j in range(0, h, 16):
                for i in range(0, w, 16):
                    a = 16 if i == 0 else 64 if i + 16 >= w else rng.choice([32, 48])
                    b = 16 if j == 0 else 48 if j + 16 >= h else 32
                    img.paste(tiles.crop((a, b, a + 16, b + 16)), (i, j))
            for i in range(0, w, 16):
                a = 16 if i == 0 else 64 if i + 16 >= w else 32
                img.paste(tiles.crop((a, 48, a + 16, 64)), (i, h - 16))
            # A gold-inlaid iron lintel and a torn standard.
            d = ImageDraw.Draw(img)
            mid = w // 2
            for pos in range(5, w - 5, 12):
                d.rectangle((pos - 3, 2, pos + 3, 8), "#341c29")
                d.rectangle((pos - 3, 1, pos + 3, 5), "#b66345")
                d.line((pos - 2, 1, pos + 2, 1), "#f49755")
            top = h - 24
            d.polygon(
                [
                    (mid - 7, top),
                    (mid + 7, top),
                    (mid + 7, h - 3),
                    (mid, h - 7),
                    (mid - 7, h - 2),
                ],
                "#491c28",
            )
            d.polygon(
                [
                    (mid - 6, top),
                    (mid + 6, top),
                    (mid + 6, h - 5),
                    (mid, h - 9),
                    (mid - 6, h - 4),
                ],
                "#b83138",
            )
            d.rectangle((mid - 8, top, mid + 8, top + 1), "#e49b44")
            for k in [-3, 0, 3]:
                d.line(
                    (mid + k, top + 4, mid + k - 1, top + 10 - abs(k) // 2),
                    "#ffcf69",
                    2,
                )
        # Store foreground in the second half of a single level texture.
        floor.paste(img, (x, y + 896))
    floor.save(f"public/assets/{name}-terrain.webp", lossless=True, method=6)


bake("fjord", sys.argv[1])
bake("inferno", sys.argv[2])
