"""Bake Chase's arena from Rafael Matos's Ancient Ruins free demo.

Run from repo root: python3 scripts/bake_ruins.py /path/to/demo.zip (Pillow).
Keep source sheets outside the public repo. Only the assembled level ships.
"""

import io
import json
import math
import random
import sys
import zipfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

archive = zipfile.ZipFile(sys.argv[1])


def sheet(name):
    path = next(p for p in archive.namelist() if p.endswith("/" + name + ".png"))
    return Image.open(io.BytesIO(archive.read(path))).convert("RGBA")


rng = random.Random(42)
atlas = sheet("Atlas-Props")
tile = sheet("Tileset-Terrain2")
water = sheet("Tileset-Animated Terrains-8 frames-")
altar = sheet("altar 224x288 - standing on grass").crop((0, 0, 224, 288))
fountain = sheet("shrine or fountain 160x128-on grass").crop((0, 0, 160, 128))
tower = sheet("generic_estructure1-1-on grass")
chalice = sheet("golden chalice 64x64-spirits").crop((0, 0, 64, 64))
merchant = sheet("NPC Merchant-idle").crop((0, 0, 110, 110))
creature = sheet("luck creature-idle").crop((0, 0, 96, 96))
W, H = 2880, 1792


def xy(x, y):
    return W // 2 + x // 2, H // 2 + y // 2


# Raised island with separate gardens and asymmetric bays.
coast = [
    (-2340, -510),
    (-2040, -760),
    (-2010, -1130),
    (-1260, -1130),
    (-1020, -1420),
    (-380, -1310),
    (0, -1550),
    (760, -1410),
    (1100, -1220),
    (1800, -1250),
    (1910, -810),
    (2330, -590),
    (2430, 120),
    (2240, 650),
    (1870, 780),
    (1720, 1170),
    (980, 1160),
    (690, 1430),
    (-150, 1370),
    (-840, 1490),
    (-1370, 1190),
    (-1970, 1050),
    (-1990, 620),
    (-2370, 550),
]
outline = [xy(*p) for p in coast]
mask = Image.new("L", (W, H))
ImageDraw.Draw(mask).polygon(outline, 255)


def repeat(img):
    layer = Image.new("RGBA", (W, H))
    for y in range(0, H, img.height):
        for x in range(0, W, img.width):
            layer.paste(img, (x, y))
    return layer


world = repeat(water.crop((0, 32, 32, 64)))
grass = repeat(tile.crop((576, 160, 736, 256)))
for offset, col in [
    (28, "#77e3d1"),
    (24, "#327c85"),
    (20, "#56475b"),
    (14, "#8c6a63"),
    (8, "#bc956f"),
    (4, "#596940"),
]:
    ImageDraw.Draw(world).polygon([(x, y + offset) for x, y in outline], col)
world.paste(grass, (0, 0), mask)
for a, b in zip(outline, outline[1:] + outline[:1]):
    for j in range(int(math.dist(a, b) / 5)):
        t = rng.random()
        x = int(a[0] * (1 - t) + b[0] * t)
        y = int(a[1] * (1 - t) + b[1] * t)
        ImageDraw.Draw(world).rectangle(
            (x - 4, y - 3, x + 5, y + 4), rng.choice(["#8ea84d", "#71863f", "#a8b657"])
        )

paths = Image.new("L", (W, H))
pen = ImageDraw.Draw(paths)
for line, width in [
    ([(-2010, 0), (2010, 0)], 94),
    ([(0, -1330), (0, 1200)], 96),
    (
        [
            (-1610, -50),
            (-1280, -550),
            (-730, -770),
            (0, -850),
            (850, -670),
            (1400, -430),
            (1700, 10),
        ],
        62,
    ),
    (
        [
            (-1780, 0),
            (-1360, 620),
            (-810, 810),
            (0, 850),
            (770, 860),
            (1450, 580),
            (1640, 0),
        ],
        62,
    ),
    ([(-930, 0), (-540, 370), (0, 520), (550, 345), (950, 0)], 48),
    ([(-970, 0), (-480, -420), (0, -540), (540, -420), (970, 0)], 48),
]:
    pen.line([xy(*p) for p in line], fill=255, width=width, joint="curve")
edge = paths.filter(ImageFilter.MaxFilter(15))
paving = repeat(tile.crop((736, 384, 864, 448)))
world.paste(paving, (0, 0), paths)
for _ in range(30000):
    x, y = rng.randrange(W), rng.randrange(H)
    if edge.getpixel((x, y)) and not paths.getpixel((x, y)):
        world.alpha_composite(tile.crop((736, 288, 768, 320)), (x - 16, y - 16))

objects = []
layers = []


def prop(img, x, y, scale=1, base=None):
    if scale != 1:
        img = img.resize(
            (round(img.width * scale), round(img.height * scale)), Image.NEAREST
        )
    u, v = xy(x, y)
    layers.append((v + img.height // 2, img, u - img.width // 2, v - img.height // 2))
    if base:
        dx, dy, w, h = base
        objects.append([2 * u + dx - w // 2, 2 * v + dy - h // 2, w, h])


# Golden altar and its four obelisks; open paths on every side.
prop(altar, 0, 10, 1.5)
for x in (-180, 180):
    for y in (-130, 170):
        objects.append([W + x - 28, H + y - 25, 56, 50])
for x, y in [(-1000, 0), (1000, 0), (0, -860), (0, 860)]:
    prop(tower, x, y - 95, 0.82)
    for side in (-1, 1):
        objects.append([W + x + side * 84 - 20, H + y - 45, 40, 64])
    prop(tile.crop((352, 143, 448, 208)), x, y + 124, 0.9)

for x, y in [(-610, -695), (620, 685), (-1480, 355), (1450, -430)]:
    prop(fountain, x, y, 1, (0, 0, 166, 124))
    prop(chalice, x, y - 40, 0.85)
for x, y in [(-1560, -720), (1250, 790)]:
    prop(tower, x, y, 1.2, (0, 120, 260, 110))
    prop(merchant, x + 182, y + 140)
for x, y in [(-1250, 850), (910, -970)]:
    prop(altar, x, y, 0.85, (0, 0, 235, 130))
    prop(chalice, x, y - 30)
for x, y in [
    (-520, 200),
    (520, -200),
    (-880, 620),
    (1090, -540),
    (-1660, -230),
    (1700, 290),
]:
    prop(atlas.crop((258, 112, 321, 191)), x, y, 1, (0, 44, 90, 54))
for x, y in [
    (-365, -400),
    (390, 420),
    (-1100, -440),
    (1130, 550),
    (-1590, 650),
    (1560, -730),
]:
    prop(atlas.crop((204, 205, 244, 283)), x, y, 1.1, (0, 49, 64, 50))
for x, y in [
    (-705, 250),
    (705, -305),
    (-1280, -300),
    (1310, 320),
    (-1760, 130),
    (1780, -170),
]:
    prop(atlas.crop((257, 229, 352, 284)), x, y, 1, (0, 20, 162, 62))
for x, y in [
    (-385, 475),
    (445, -340),
    (780, 245),
    (-780, -265),
    (-1690, 320),
    (1300, -210),
]:
    prop(creature, x, y)

trees = [atlas.crop((8, 0, 114, 188)), atlas.crop((136, 0, 242, 188))]
for x, y in [
    (-1900, -480),
    (-1300, 535),
    (-860, -510),
    (-580, 785),
    (540, -920),
    (900, 530),
    (1340, -735),
    (1670, 615),
    (-325, -820),
    (335, 785),
    (-1470, -270),
    (1400, 60),
    (-480, 1270),
    (570, 1270),
    (-430, -1170),
    (390, -1170),
]:
    prop(rng.choice(trees), x, y - 115, 1, (0, 115, 62, 64))
    prop(atlas.crop((263, 63, 319, 99)), x - 55, y + 5)
for a, b in zip(outline, outline[1:] + outline[:1]):
    for j in range(int(math.dist(a, b) / 42)):
        t = rng.random()
        x = int(a[0] * (1 - t) + b[0] * t) - W // 2
        y = int(a[1] * (1 - t) + b[1] * t) - H // 2
        prop(rng.choice(trees), 2 * x, 2 * y - 135, rng.choice([0.8, 1, 1.15]))
for _ in range(1500):
    x, y = rng.randrange(W), rng.randrange(H)
    if not mask.getpixel((x, y)) or edge.getpixel((x, y)):
        continue
    crop = rng.choice(
        [
            (39, 195, 62, 213),
            (101, 195, 120, 210),
            (322, 65, 347, 97),
            (352, 62, 386, 100),
            (135, 258, 182, 284),
            (263, 63, 319, 99),
            (287, 0, 321, 63),
        ]
    )
    prop(atlas.crop(crop), 2 * x - W, 2 * y - H, rng.choice([0.55, 0.8, 1]))
for _, img, x, y in sorted(layers, key=lambda layer: layer[0]):
    world.alpha_composite(img, (x, y))


# Twilight: jade moss and violet stone shadows, amber canopies left bright.
def twilight(rgb):
    r, g, b = rgb
    if g > r and b < g:
        return (int(r * 0.46), int(g * 0.72), int(g * 0.64 + b * 0.20))
    if b > r and g > r:
        return (int(r * 0.65), int(g * 0.54), int(b * 0.80))
    return (int(r * 0.95), int(g * 0.82), min(255, int(b * 0.79 + 53)))


world = world.convert("RGB")
palette = {color: twilight(color) for _, color in world.getcolors(1 << 24)}
world.putdata([palette[p] for p in world.getdata()])
world.save("public/assets/whispering-ruins.webp", lossless=True, method=6)
Path("src/scene/ruinsLayout.json").write_text(
    json.dumps({"coast": [[x * 2, y * 2] for x, y in outline], "objects": objects})
    + "\n"
)
