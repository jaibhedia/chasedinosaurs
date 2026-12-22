"""Compile the playable Ruins from Rafael Matos's Ancient Ruins demo.

python3 scripts/bake_ruins.py /path/to/demo.zip  (Pillow)
Keep the source pack outside the repository. Coordinates below are relative
to the egg. A plan cell spans 128 world pixels, or four 32px art tiles.
"""

import io
import json
import random
import sys
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

archive = zipfile.ZipFile(sys.argv[1])
rng = random.Random(42)
W, H = 2880, 1792
floor = {}


def sheet(name):
    path = next(p for p in archive.namelist() if p.endswith("/" + name + ".png"))
    return Image.open(io.BytesIO(archive.read(path))).convert("RGBA")


def room(left, top, right, bottom, material="court"):
    for x in range(left, right + 1):
        for y in range(top, bottom + 1):
            floor[x, y] = material


# Altar: a narrow direct dash across the water. Side doors lead onto the
# upper and lower crossings, where a pursuer can cut across the carrier.
room(-3, -3, 3, 3)
room(-12, 0, 12, 0, "bridge")
room(-1, -6, 0, -3, "bridge")
room(0, 3, 1, 6, "bridge")

# North cloister: the upper gallery has two entrances to the inner court.
room(-9, -10, 4, -7)
room(-8, -6, -7, -3, "grass")
room(-7, -4, -3, -3, "bridge")
room(-11, -9, -9, -8, "bridge")
room(4, -9, 11, -8, "bridge")
room(4, -7, 6, -3)
room(3, -4, 4, -3, "bridge")
room(6, -5, 10, -4, "bridge")

# West orchard wraps around the sunken well. Stagger the two entrances
# so neither gives a straight line from the orchard to the north gate.
room(-18, -5, -12, 5, "grass")
room(-15, -9, -11, -5, "grass")
room(-13, -6, -9, -5, "grass")
room(-13, -5, -8, -4, "grass")
room(-12, -1, -9, 1)
room(-14, 4, -8, 5, "bridge")
room(-9, 3, -5, 7, "grass")
room(-5, 3, -3, 4, "bridge")
room(-6, 0, -5, 3, "bridge")

# East archive: high and low lanes around the reflecting pool, a dogleg
# between the inner causeway and the raised gallery.
room(10, -10, 15, -4)
room(14, -5, 15, -2, "bridge")
room(9, -1, 11, 4)
room(11, -2, 17, -1)
room(15, -4, 17, -2)
room(16, -1, 18, 5)
room(11, 3, 16, 4, "bridge")
room(15, 2, 16, 3)
room(6, 0, 7, 5, "bridge")
room(6, 4, 9, 5)
room(3, 3, 6, 3, "bridge")
room(4, 2, 5, 3)

# South shrine and aqueduct. Short zigzag through the colonnade, or
# commit to the long return past the terraces.
room(-5, 7, 4, 10)
room(-8, 7, -5, 8, "bridge")
room(-4, 5, 3, 7)
room(4, 8, 14, 9, "bridge")
room(12, 6, 16, 10, "grass")
room(14, 4, 15, 6, "bridge")
room(6, 5, 7, 8, "bridge")

# Two gated cuts to the upper gallery and two forgotten service stairs
# under cracked masonry on the lower circuit.
room(-5, -2, -5, -1, "bridge")
room(6, -3, 6, -1, "bridge")
room(-10, 2, -10, 3, "bridge")
room(10, 5, 10, 7, "bridge")


def xy(x, y):
    return W // 2 + x // 2, H // 2 + y // 2


# Outline the union, including counter-wound pool holes. The same contours
# drive movement, dash/blink, safe spawns, camera and minimap.
edges = {}
for x, y in floor:
    square = [(x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)]
    for a, b in zip(square, square[1:] + square[:1]):
        if (b, a) in edges:
            del edges[b, a]
        else:
            edges[a, b] = True
walk = dict(edges.keys())
assert len(walk) == len(edges), "Two rooms touch only at a corner"
paths = []
while walk:
    path = []
    p = next(iter(walk))
    while p in walk:
        path.append(p)
        p = walk.pop(p)
    assert p == path[0]
    paths.append(
        [
            [W + 128 * x - 64, H + 128 * y - 64]
            for i, (x, y) in enumerate(path)
            if path[i - 1][0] != path[(i + 1) % len(path)][0]
            and path[i - 1][1] != path[(i + 1) % len(path)][1]
        ]
    )

atlas = sheet("Atlas-Props")
tile = sheet("Tileset-Terrain2")
water = sheet("Tileset-Animated Terrains-8 frames-")
altar = sheet("altar 224x288 - standing on grass").crop((0, 0, 224, 288))
fountain = sheet("shrine or fountain 160x128-on grass").crop((0, 0, 160, 128))
world = Image.new("RGBA", (W, H))
draw = ImageDraw.Draw(world)
# Keep cosmetic variation independent of the original scenery seed.
weather = random.Random(718)


def canals():
    # Shade the water from the same plan as the stone. The south faces
    # reach the waterline 46 pixels below the walkable lip.
    bank = Image.new("L", (W, H))
    pen = ImageDraw.Draw(bank)
    for x, y in floor:
        u, v = xy(x * 128 - 64, y * 128 - 64)
        pen.rectangle((u, v, u + 63, v + 63 + 46), 255)
    waves = [water.crop((i, 32, i + 32, 64)) for i in range(0, 256, 32)]
    for y in range(0, H, 32):
        for x in range(0, W, 32):
            world.paste(weather.choice(waves), (x, y))
    # Broad teal shallows with a much tighter cast shadow under the masonry.
    # Stepped values preserve the tileset's pixel palette at game scale.
    world.paste(
        (33, 104, 146),
        (0, 0, W, H),
        bank.filter(ImageFilter.BoxBlur(96)).point(
            lambda a: max(0, 120 - (a // 20) * 22)
        ),
    )
    world.paste(
        (92, 247, 249),
        (0, 0, W, H),
        bank.filter(ImageFilter.BoxBlur(38)).point(lambda a: min(174, (a // 23) * 32)),
    )
    shade = Image.new("L", (W, H))
    shade.paste(bank, (9, 13))
    world.paste(
        (25, 67, 126),
        (0, 0, W, H),
        shade.filter(ImageFilter.BoxBlur(7)).point(lambda a: (a // 48) * 32),
    )


canals()
# Outlets beneath the orchard, galleries and aqueduct. Each has open
# water below it, clear of the walkable ledge and of the next bank.
outlets = {
    (-10, -4),
    (-4, -7),
    (2, -7),
    (8, -8),
    (9, -4),
    (14, -1),
    (-7, 0),
    (8, 0),
    (-15, 5),
    (-12, 5),
    (5, 3),
    (6, 9),
    (10, 9),
    (-3, 10),
    (2, 10),
    (14, 10),
}
spouts = []

# Cut stone retaining walls, with cut-outs for the bridges. Draw all faces
# before the ground so adjacent cells never occlude a walkable surface.
for x, y in floor:
    u, v = xy(x * 128 - 64, y * 128 + 64)
    if (x, y + 1) not in floor:
        for d, color in [
            (49, "#70d8d0"),
            (46, "#25435f"),
            (40, "#433150"),
            (33, "#866263"),
        ]:
            draw.rectangle((u, v, u + 63, v + d), color)
        for i in (0, 32):
            world.alpha_composite(tile.crop((0, 320, 32, 380)), (u + i, v - 18))
        if (x, y) in outlets:
            world.alpha_composite(tile.crop((160, 352, 192, 380)), (u + 16, v + 14))
            spouts.append([2 * (u + 32), 2 * (v + 34)])
        # Let a few strands of ivy trail below the repeated stone course.
        for _ in range(weather.randrange(4)):
            a = u + weather.randrange(4, 60)
            for j in range(weather.randrange(2, 7)):
                b = v + 32 + j * 2
                a += weather.choice([-1, 0, 1])
                draw.line((a, b, a, b + 2), "#293941")
                draw.line((a, b, a + (-2 if j % 2 else 2), b + 1), "#68a253")
        for i in range(8):
            a = u + rng.randrange(60)
            b = v + 45 + rng.randrange(8)
            draw.line((a, b, a + 6, b), "#a4ecdc")

# Carry the wear from exposed bridge stones into their approaches, even
# where several bridges intersect. Use the local paving underneath.
wear = Image.new("L", (W, H))
for (x, y), material in floor.items():
    if material == "bridge":
        u, v = xy(x * 128 - 64, y * 128 - 64)
        wear.paste(92, (u, v, u + 64, v + 64))
wear = wear.filter(ImageFilter.BoxBlur(34)).point(lambda a: a // 12 * 12)

for (x, y), material in floor.items():
    u, v = xy(x * 128 - 64, y * 128 - 64)
    turf = material == "grass"
    tx = 576 + 32 * rng.randrange(4) if turf else 736 + 32 * rng.randrange(3)
    ty = 160 + 32 * rng.randrange(2) if turf else 384
    ground = tile.crop((tx, ty, tx + 64, ty + 64))
    if not turf:
        if y < -5:
            ground = Image.blend(ground, Image.new("RGBA", (64, 64), "#7791ab"), 0.32)
        elif x >= 9:
            ground = Image.blend(ground, Image.new("RGBA", (64, 64), "#c78053"), 0.28)
        ground.paste("#a67848", (0, 0, 64, 64), wear.crop((u, v, u + 64, v + 64)))
    world.paste(ground, (u, v))
    if not turf and material != "bridge" and rng.randrange(4) == 0:
        i, j = 832 + 32 * rng.randrange(3), 288 + 32 * rng.randrange(3)
        world.alpha_composite(
            tile.crop((i, j, i + 32, j + 32)),
            (u + rng.randrange(33), v + rng.randrange(33)),
        )
    if turf and (y in (-4, 4) or x in (-16, -12)):
        world.alpha_composite(tile.crop((608, 288, 672, 352)), (u, v))
    for dx, dy in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
        if (x + dx, y + dy) in floor:
            continue
        for j in range(0, 64, 16):
            a = u + (j if dy else 0 if dx < 0 else 56)
            b = v + (j if dx else 0 if dy < 0 else 56)
            width, height = (15, 7) if dy else (7, 15)
            draw.rectangle((a, b, a + width, b + height), "#725162")
            draw.rectangle((a + 1, b + 1, a + width - 1, b + height - 2), "#e0c08d")
            if material == "bridge":
                draw.rectangle((a + 2, b + 2, a + 4, b + 4), "#906048")
            elif rng.randrange(3) == 0:
                world.alpha_composite(
                    atlas.crop((322, 65, 347, 97)).resize((15, 18), Image.NEAREST),
                    (a - 4, b - 11),
                )
    if turf:
        for _ in range(4):
            a, b = u + rng.randrange(48), v + rng.randrange(46)
            world.alpha_composite(
                atlas.crop(
                    rng.choice(
                        [(39, 195, 62, 211), (101, 195, 120, 210), (322, 65, 347, 97)]
                    )
                ),
                (a, b),
            )

# Four clipped beds, bounded by a double stone border. Tile transitions
# belong to the bed, not to the order in which the floor cells are laid.
for x in (-275, 275):
    for y in (-275, 275):
        u, v = xy(x, y)
        for r, color in [
            (60, "#926859"),
            (57, "#f6d790"),
            (53, "#645349"),
            (51, "#789641"),
        ]:
            draw.polygon(
                [
                    (u - r, v - 26),
                    (u - 26, v - r),
                    (u + 26, v - r),
                    (u + r, v - 26),
                    (u + r, v + 26),
                    (u + 26, v + r),
                    (u - 26, v + r),
                    (u - r, v + 26),
                ],
                color,
            )
        for _ in range(48):
            a, b = u + rng.randint(-37, 37), v + rng.randint(-37, 37)
            draw.line((a, b, a + 3, b), rng.choice(["#6a8636", "#8fa84d", "#93b54e"]))
        world.alpha_composite(atlas.crop((263, 63, 319, 99)), (u - 32, v - 21))
        world.alpha_composite(atlas.crop((322, 65, 347, 97)), (u + 12, v - 6))

objects = []
pieces = []
lights = []
# Depth-sorted scenery occupies a separate, level-specific texture. Every
# solid piece has a footprint, anchored at its base, not at its canopy.
foreground = Image.new("RGBA", (1536, 2048))
sx = sy = height = 0


def solid(kind, img, x, y, width, depth, anchor):
    global sx, sy, height
    u, v = xy(x, y)
    if sx + img.width > foreground.width:
        sx, sy, height = 0, sy + height + 2, 0
    assert sy + img.height <= foreground.height
    foreground.alpha_composite(img, (sx, sy))
    pieces.append(
        [sx, sy, img.width, img.height, 2 * u - img.width, 2 * v - 2 * anchor, 2 * v]
    )
    sx += img.width + 2
    height = max(height, img.height)
    objects.append([kind, 2 * u - width // 2, 2 * v - depth // 2, width, depth])
    if kind not in ("jamb", "obelisk"):
        # Contact shade and a short cast silhouette instead of an opaque
        # oval (particularly conspicuous under the broken walls).
        shadow = img.getchannel("A").resize(
            (img.width, img.height // 3), Image.Resampling.NEAREST
        )
        shadow = shadow.transform(
            (img.width + anchor // 3, shadow.height),
            Image.Transform.AFFINE,
            (1, 1, -anchor // 3, 0, 1, 0),
        )
        shadow = shadow.transpose(Image.Transpose.FLIP_TOP_BOTTOM).point(
            lambda a: a * 0.32
        )
        world.paste(
            "#362843", (u - img.width // 2, v - (img.height - anchor) // 3), shadow
        )
        contact = Image.new("L", (width // 2 + 10, depth // 2 + 4))
        ImageDraw.Draw(contact).ellipse(
            (0, 0, contact.width - 1, contact.height - 1), 122
        )
        world.paste(
            "#342640", (u - contact.width // 2, v - contact.height // 2), contact
        )


def terrace(x, y):
    # Lay the floor and stairs flush with the path. Only the obelisks
    # are solid. Separate their upper sections for proper occlusion.
    slab = altar.copy()
    for i, base in [(51, 95), (169, 95), (51, 196), (169, 196)]:
        pillar = altar.crop((i - 11, base - 59, i + 11, base + 7))
        # Restore the tiles below the obelisk, leaving transparent air
        # above the top of the dais so a runner can pass behind the stone.
        source = (
            altar.crop((i - 34, base - 59, i - 12, base + 7))
            if i > 100
            else altar.crop((i + 12, base - 59, i + 34, base + 7))
        )
        slab.paste(source, (i - 11, base - 59))
        solid("obelisk", pillar, x + 2 * (i - 111), y + 2 * (base - 140), 40, 36, 59)
    world.alpha_composite(slab, (xy(x, y)[0] - 111, xy(x, y)[1] - 140))


terrace(0, 0)
terrace(-1540, -828)
terrace(1590, -900)
terrace(1750, 976)

# Built gates: a stepped threshold in the paving, solid jambs and a
# carved lintel. The active light runs through the stone channels.
for x, y in [(-1920, 0), (2176, 0), (0, -1088), (0, 1088)]:
    u, v = xy(x, y)
    world.alpha_composite(tile.crop((352, 143, 448, 208)), (u - 48, v - 14))
    # Single carved arch, with a clear opening between the two feet.
    arch = Image.new("RGBA", (152, 138))
    for side in (-1, 1):
        a = 6 if side == -1 else 106
        arch.alpha_composite(atlas.crop((204, 205, 244, 283)), (a, 44))
        arch.alpha_composite(
            atlas.crop((258, 112, 321, 191)).resize((40, 48), Image.NEAREST), (a, 15)
        )
        arch.alpha_composite(
            atlas.crop((385, 146, 446, 192)).resize((48, 32), Image.NEAREST),
            (a - 4, 105),
        )
    ink = ImageDraw.Draw(arch)
    for step in range(4):
        a = 32 + step * 10
        top = 21 - step * 5
        ink.rectangle((a, top, 151 - a, 65 - step * 8), "#49394a")
        ink.rectangle((a + 1, top + 1, 150 - a, 61 - step * 8), "#b98754")
        ink.rectangle((a + 2, top + 2, 149 - a, 58 - step * 8), "#ebc477")
        for u0 in (a + 3, 144 - a):
            ink.line((u0, top + 6, u0, 57 - step * 8), "#af8053", 2)
    ink.polygon([(76, 0), (88, 13), (76, 34), (64, 13)], "#563953")
    ink.polygon([(76, 4), (84, 13), (76, 27), (68, 13)], "#ffdc75")
    solid("jamb", arch, x, y, 64, 62, 120)
    objects[-1][1] -= 100
    objects.append(["jamb", 2 * u + 68, 2 * v - 31, 64, 62])

# West garden: trunk pairs, not an invisible hedge. All perimeter trees
# sit on actual ground and use the same solid() path as interior trees.
for x, y in [
    (-17, -4),
    (-17, 0),
    (-17, 2),
    (-17, 4),
    (-13, -3),
    (-14, 2),
    (-12, 4),
    (-14, -8),
    (-11, -7),
    (-9, -5),
    (-8, 4),
    (-6, 7),
    (-8, -9),
    (3, -9),
    (11, -9),
    (15, -5),
    (18, 4),
    (16, 8),
    (12, 8),
    (-4, 9),
]:
    tree = atlas.crop(rng.choice([(8, 0, 114, 188), (136, 0, 242, 188)]))
    solid("trunk", tree, x * 128, y * 128, 64, 62, 160)
    # Small autumn leaf drifts where the canopy hangs over the paving.
    u, v = xy(x * 128, y * 128)
    for _ in range(18):
        a = u + weather.randrange(-50, 78)
        b = v + weather.randrange(-18, 43)
        if ((a - W // 2 + 32) // 64, (b - H // 2 + 32) // 64) not in floor:
            continue
        draw.line((a, b + 1, a + 3, b + 1), "#794742")
        draw.line(
            (a + 1, b, a + 3, b - 1), weather.choice(["#e5973e", "#fdc756", "#bc6937"])
        )
    world.alpha_composite(
        atlas.crop((263, 63, 319, 99)), xy(x * 128 - 96, y * 128 - 34)
    )

# Reflecting pools, market arcade, broken colonnade. Fountains have a
# solid raised basin; cobbles, steps and dais floors remain traversable.
for x, y in [(-1860, -420), (-1000, 750), (1450, -580), (-680, -1080), (240, 800)]:
    solid("basin", fountain, x, y, 180, 146, 66)
    lights.append([W + x, H + y])
for x, y in [
    (-920, -1170),
    (-720, -1170),
    (1430, -1140),
    (1670, -1140),
    (1260, 248),
    (2220, 466),
    (-340, 790),
    (384, 1200),
]:
    solid("column", atlas.crop((258, 112, 321, 191)), x, y, 96, 62, 60)
for x, y in [
    (-1400, -190),
    (-1400, 190),
    (1390, -204),
    (1320, 388),
    (-220, 1220),
    (-880, -920),
    (700, -720),
    (1800, -730),
]:
    solid("wall", atlas.crop((257, 229, 352, 284)), x, y, 166, 60, 35)


for x, y in [(-1280, 320), (1280, 768)]:
    # Same silhouette as a solid wall, but cracked through the middle.
    stone = atlas.crop((257, 229, 352, 284))
    ImageDraw.Draw(stone).line(
        [(46, 12), (50, 19), (44, 24), (49, 33), (47, 41)], "#ffdb88", 2
    )
    solid("passage", stone, x, y, 166, 60, 35)
    objects.pop()  # Occludes runners, never obstructs them.


def save(img, name):
    # Dusk palette; preserve the different values of foliage and stone.
    def dusk(r, g, b, a):
        if g > r and b < g:
            return int(r * 0.48), int(g * 0.71), int(g * 0.58 + b * 0.20), a
        if b > r and g > r:
            return int(r * 0.62), int(g * 0.51), int(b * 0.78), a
        return int(r * 0.94), int(g * 0.84), min(255, int(b * 0.87 + 32)), a

    palette = {p: dusk(*p) for _, p in img.getcolors(1 << 24)}
    img.putdata([palette[p] for p in img.getdata()])
    img.save("public/assets/" + name + ".webp", lossless=True, method=6)


save(world, "whispering-ruins")
save(foreground, "ruins-overhang")
Path("src/scene/ruinsLayout.json").write_text(
    json.dumps(
        dict(paths=paths, objects=objects, pieces=pieces, lights=lights, spouts=spouts)
    )
    + "\n"
)
