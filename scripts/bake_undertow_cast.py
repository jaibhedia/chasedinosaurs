"""Bake the Undertow cast with the same ink and cut shapes as the Fjord.

Run from the root with the terrain bake's Python dependencies. All coordinates
are for a right-facing runner. Phaser mirrors the whole pose for left turns.
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter
from scipy.interpolate import CubicSpline

from undertow import group, line, path, poly, render

OUT = Path("public/assets/undertow")
INK, PAPER = "#0c2432", "#fff9d8"
# Pigment, shadow, crest, reflected light. Order is normal, then transformed.
PALETTES = {
    "doux": ("138edd 174586 162b49 69cdf4", "225bda 202773 37eaff cafffa"),
    "mort": ("ef502b 962229 3c2330 ff9945", "d92827 731539 ff8b17 ffe665"),
    "tard": ("ffb426 b8511f 27486a ffe680", "29c595 086167 f4a830 b8ffdf"),
    "vita": ("b6d832 396637 23605a dbff75", "ac7af6 5e32ac 60f5ec f7d8ff"),
    "mira": ("f85a99 992567 54245c ffa9cf", "9958ed 52258d 43e9e5 ffa7ea"),
}


def cut(d, color, width=3.6):
    return path(d, color, INK, width)


def spot(x, y, rx, ry, color=INK):
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{color}"/>'


# Ankle and toe pitch through one 192-world-unit stride. One drawing unit
# travels 0.6 world units. At contact the sole is level; for each 8 units
# the hip travels, the ankle gives up exactly 8. After toe-off the heel
# kicks UP before the knee drives forward. The other leg leads by 12 poses.
RUN = 24
PLANT = 5
STEP = 8 / 0.6
SWING = CubicSpline(
    [5, 7, 9, 12, 15, 18, 20, 22, 24],
    [
        [31 - PLANT * STEP, 46, 0],
        [-51, 29, 42],
        [-54, 13, 64],
        [-32, 14, 48],
        [0, 21, 19],
        [26, 23, -6],
        [43, 28, -15],
        [48, 38, -10],
        [31, 46, 0],
    ],
    bc_type=((1, [-STEP, -8, 19]), (1, [-STEP, 3, 5])),
)


def ankle(frame):
    if frame <= PLANT:
        return 31 - frame * STEP, 46, 0
    return SWING(frame)


class Drawing:
    def __init__(self, name, power, frame):
        self.name = name
        self.power = power
        self.skin, self.shade, self.fin, self.light = ("#" + c for c in PALETTES[name][power].split())
        self.run = 10 <= frame < 58
        self.carry = 34 <= frame < 58
        self.iced = frame >= 58
        self.blink = frame == 7
        self.phase = (frame - 10) % RUN
        t = math.tau * (self.phase / RUN if self.run else frame / 10)
        self.drive = math.cos(t + 0.95) if self.run else 0
        # Compression follows contact; the body is highest in flight.
        bounce = {"doux": 8, "mort": 5, "tard": 5, "vita": 11, "mira": 9}[name]
        self.lift = -bounce * (1 - math.cos(2 * t - 1.05)) / 2 if self.run else 2 * math.sin(t)
        self.pitch = 2 + 2 * math.sin(2 * t) if self.run else -6 + 3 * math.sin(t)
        self.wag = 6 * math.sin(t - 0.7)
        if self.iced:
            self.lift, self.pitch, self.wag = -1, -9 + 4 * (frame % 2), -4

    def leg(self, near):
        skin, shade = (self.skin, self.shade) if near else (self.shade, INK)
        if self.run:
            dx, y, pitch = ankle((self.phase + (0 if near else 12)) % RUN)
        else:
            dx, y, pitch = (-9 if near else 13), 46, 0
        # Drive the knee forward as the heel tucks under the tail.
        hx, hy = (-16 if near else -7), 6 + self.lift
        x, y = hx + dx, y - (0 if near else 2)
        kx = hx + dx * 0.62 + 13 + (46 - y) * 0.32
        ky = hy + (y - hy) * 0.5 + max(0, -dx) * 0.16
        width = {"mort": 15, "tard": 16, "vita": 10}.get(self.name, 12)
        # Outline both segments together. The calf retains its thickness
        # even when the shin is nearly horizontal during recovery.
        shin = f"M{kx} {ky}L{x} {y}"
        thigh = f"M{hx} {hy}L{kx} {ky}"
        z = line(shin, INK, 18) + line(thigh, INK, width * 1.6 + 6)
        z += line(shin, skin, 12) + line(thigh, skin, width * 1.6)
        z += poly([(hx - width * 0.7, hy + 3), (kx - 1, ky + 3), (x, y), (kx - 5, ky + 6)], shade)
        z += line(f"M{hx-4} {hy-4}l6 -1", self.light if near else skin, 2.3)
        foot = cut("M-9 -3L3 -6 10 -2 21 0 24 7 17 10 -6 10 -11 6Z", skin, 3)
        foot += path("M-8 2L-1 6 19 6 16 9 -5 9 -9 5Z", shade)
        foot += path("M11 1L16 2 17 6 12 5ZM18 1L21 2 23 6 19 6Z", PAPER)
        return z + group(foot, x, y, pitch)

    def eye(self, x, y):
        if self.iced:
            return group(line("M-9 -7L3 0 -10 6", INK, 5), x, y)
        if self.blink:
            return group(line("M-11 2Q0 8 10 0", INK, 4), x, y)
        shape, pupil = {
            "doux": ("M-15 -6Q-6 -17 7 -10Q16 1 9 8Q-4 17 -13 7Z", 5),
            "mort": ("M-17 -8L16 0Q0 21 -17 -8Z", 6),
            "tard": ("M-12 -4L11 -7Q14 9 2 10Q-10 10 -12 -4Z", 4),
            "vita": ("M-9 -2Q-8 -14 2 -12Q12 -9 9 4Q8 14 -3 10Q-10 7 -9 -2Z", 3),
            "mira": ("M-17 -5Q-7 0 12 -7Q11 10 1 11Q-10 12 -17 -5Z", 5),
        }[self.name]
        if self.carry:
            pupil = -5
        low = 3 if self.name == "mort" else 1
        z = cut(shape, PAPER, 2.8) + spot(pupil, low, 4.3, 6.6) + spot(pupil + 1, low - 3, 1.35, 1.5, PAPER)
        if self.name == "mort":
            z += path("M-22 -18L20 -1 -14 -6Z", INK)
        elif self.name != "vita":
            z += path("M-16 -12L-5 -20 2 -18Z", INK)
        for j in range(3):
            u = -20 - j * 5
            z += poly([(u, 1), (u + 2, 6), (u - 4, 7)], PAPER)
        return group(z, x, y)

    def doux(self):
        s, b, f, h = self.skin, self.shade, self.fin, self.light
        z = cut("M29 -31Q9 -62 -40 -57L-24 -42 -53 -45 -16 -15 -57 -15 -40 6Z", f)
        if self.power:
            z += cut("M7 -47L-73 -65 -40 -46 -86 -43 -24 -22 -42 -39Z", h, 2.6)
        z += cut("M-41 -3L-10 -39 28 -43 53 -22 79 -27 89 -13 81 0 41 7 20 21 -24 16 -51 12Z", s)
        z += path("M-48 11L-24 3 -10 -18 13 -33 5 -8 -11 11 15 10 -16 15Z", b)
        z += path("M-2 5L19 -5 44 -6 76 -13 80 -4 58 1 34 7 17 18Z", PAPER)
        z += path("M-11 -36L27 -41 40 -28 19 -35ZM54 -20L78 -25 82 -20Z", h)
        z += path("M37 -8L58 -10 45 -3Z", INK) + spot(69, -19, 3, 2)
        return z + self.eye(23, -23)

    def mort(self):
        s, b, f, h = self.skin, self.shade, self.fin, self.light
        z = cut("M-71 -2L-79 -18 -63 -16 -66 -33 -46 -30 -46 -53 -22 -46 -7 -63 3 -46 20 -54 31 -34Z", f)
        if self.power:
            z += cut("M-58 -21L-84 -48 -47 -39 -58 -67 -14 -41 -1 -68 12 -37Z", h, 2.5)
        z += cut(
            "M-53 9L-35 -36 -20 -45 12 -46 26 -35 68 -41 80 -30 79 -6 64 1 77 8 62 22 25 23 -20 27 -55 14Z",
            s,
        )
        z += path("M-52 10L-33 -6 -23 -29 -23 -3 5 9 31 8 33 19 -18 25Z", b)
        z += path("M-30 -36L-18 -44 11 -44 16 -39 -16 -39ZM27 -32L67 -39 74 -30 65 -34Z", h)
        z += path("M2 -3L76 -14 58 3 74 7 68 15 24 13Z", INK)
        z += cut("M14 4L44 8 69 4 75 12 63 24 23 21Z", PAPER)
        z += cut("M47 10L56 -5 61 8M26 -5L32 4 37 -8M65 -11L69 -5 75 -12", PAPER, 1.6)
        return z + spot(61, -28, 4, 3) + self.eye(6, -23)

    def tard(self):
        s, b, f, h = self.skin, self.shade, self.fin, self.light
        z = cut("M-39 19L-62 2 -55 -9 -69 -26 -53 -31 -52 -51 -32 -49 -20 -65 0 -54 19 -59 32 -31 4 10Z", f)
        z += path("M-54 -23L-30 -18 -47 -14ZM-45 -45L-21 -25 -30 -43ZM-19 -58L-9 -33 -3 -49Z", h)
        if self.power:
            z += cut("M-62 -27L-79 -45 -45 -37ZM-34 -50L-41 -71 -11 -53ZM3 -52L23 -73 22 -40Z", PAPER, 2.5)
        z += cut("M-46 5L-27 -30 -5 -42 30 -37 48 -19 73 -20 86 -7 75 14 43 23 -3 22 -42 16Z", s)
        z += path("M-42 6L-20 -21 -25 1 4 16 36 20 -18 20Z", b)
        z += cut("M-9 -30L8 -54 42 -66 23 -40 13 -28ZM46 -16L74 -40 65 -13Z", PAPER, 3)
        z += path("M5 -41L37 -63 18 -40 2 -34ZM52 -15L71 -36 61 -18Z", h)
        z += path("M18 8L56 2 79 -3 70 13 43 20 21 18Z", PAPER)
        z += cut("M56 2L84 -8 89 4 76 16 74 7Z", f, 2.6)
        z += line("M34 10L55 8 64 6", INK, 3)
        return z + spot(65, -8, 3, 2) + self.eye(23, -12)

    def vita(self):
        s, b, f, h = self.skin, self.shade, self.fin, self.light
        z = cut("M-52 6L-63 -9 -47 -6 -44 -21 -33 -14 -32 -28 -19 -16 -4 -25 -4 0Z", f)
        z += cut("M15 -29Q-19 -43 4 -55L22 -47Q6 -74 31 -59L44 -39Z", f)
        if self.power:
            z += cut("M21 -34L-40 -62 -1 -57 -20 -72 25 -58 34 -41Z", h, 2.4)
        z += cut(
            "M-54 9Q-34 -14 -19 -11Q8 -9 15 -34Q10 -54 44 -50Q57 -47 59 -35Q87 -42 79 -23Q75 -14 43 -15Q32 3 2 17Q-30 32 -56 15Z",
            s,
        )
        z += path("M-52 10L-30 -4 -35 10 -7 6Q16 4 25 -16L23 1 -4 17 -28 21 -53 15Z", b)
        z += path("M63 -24L78 -26Q71 -15 42 -17Q25 12 -9 18Q15 7 31 -23Z", PAPER)
        z += path("M19 -41Q27 -52 45 -47L52 -41 36 -46Z", h)
        z += path("M48 -27Q57 -22 74 -29Q54 -7 48 -27Z", INK)
        return z + spot(70, -34, 2, 2) + self.eye(37, -37)

    def mira(self):
        s, b, f, h = self.skin, self.shade, self.fin, self.light
        z = cut("M-35 6L-75 -19 -42 -21 -68 -60 -23 -48 -32 -69 15 -49 40 -37 17 -4Z", f)
        z += path("M-57 -52L-31 -44 -22 -29ZM-23 -61L4 -48 -10 -46Z", h)
        if self.power:
            z += cut("M-36 -5L-95 -32 -57 -30 -84 -58 -33 -33 -54 -29Z", h, 2.5)
        z += cut(
            "M-48 1L-26 -13 -8 -37 23 -45 39 -39 52 -24 80 -28 90 -17 75 -3 48 2 11 20 -29 17 -52 12Z", s
        )
        z += path("M-45 1L-4 -26 29 -30 45 -25 16 -8 -14 -6 -36 9Z", f)
        z += path("M-43 10L-18 3 -9 -3 13 4 38 -1 10 16 -27 15Z", b)
        z += path("M2 13L38 -10 81 -15 72 -5 48 0 12 17Z", PAPER)
        z += path("M-3 -34L23 -43 39 -37 16 -37ZM54 -22L79 -26 84 -21Z", h)
        z += line("M39 -9Q49 -3 68 -12", INK, 3) + cut("M49 -7L55 -1 59 -9Z", PAPER, 1.5)
        return z + spot(74, -20, 3, 2) + self.eye(21, -20)

    def torso(self):
        s, b, f, h = self.skin, self.shade, self.fin, self.light
        tail = {
            "doux": "M-15 10L-58 24 -83 19 -105 5 -76 11 -40 -4 -21 -15Z",
            "mort": "M-24 26L-74 17 -99 -13 -76 0 -44 -10 -28 -12Z",
            "tard": "M-16 24L-71 19 -98 -3 -74 1 -44 -11 -20 -10Z",
            "vita": "M-23 21Q-92 24 -96 -21Q-74 9 -42 1L-13 -4Z",
            "mira": "M-11 14Q-74 47 -99 4L-83 8 -101 -17 -67 0 -28 -6Z",
        }[self.name]
        z = cut(tail, s) + path("M-79 10L-53 8 -40 -3 -19 12 -51 17Z", b)
        if self.name == "mira":
            z += path("M-95 -10L-72 2 -76 11 -85 6Z", f)
        else:
            z += path("M-70 4L-56 1 -54 11ZM-54 0L-44 -4 -42 6Z", h)
        # Overlap the root with the haunch so the tail can counterbalance the stride.
        z = group(z, 0, 0, self.wag) + getattr(self, self.name)()
        if self.power:
            z += path("M-35 0L-13 -9 -18 -2 -3 -6 -28 10 -23 2Z", h)
        arm = cut("M7 6Q14 -3 25 6L37 15 47 11 56 15 54 23 38 29 16 22Z", s, 3)
        arm += path("M11 9L25 17 39 23 51 18 52 22 38 27 17 20Z", b)
        arm += line("M47 13L50 18M42 15L45 19", INK, 1.9)
        size = {"mort": 0.73, "tard": 0.82, "vita": 0.76}.get(self.name, 0.91)
        if self.carry:
            # Tuck the arm against the chest to look back at the pursuer.
            return z + group(arm, 10, 10, -8 + 7 * self.drive, size * 0.86)
        return z + group(arm, 7 - 8 * self.drive, 6, 18 * self.drive + 7, size)

    def image(self):
        art = self.leg(False) + group(self.torso(), 0, self.lift, self.pitch) + self.leg(True)
        img = render(240, 190, group(art, 120, 95), (144, 114))
        # Warm keyline keeps the silhouette readable on the dark fossil and the sea.
        alpha = img.getchannel("A")
        outline = Image.new("RGBA", img.size, PAPER)
        outline.putalpha(alpha.filter(ImageFilter.MaxFilter(5)))
        outline.alpha_composite(img)
        return outline


def bake():
    OUT.mkdir(exist_ok=True)
    shadow = Image.new("L", (108, 40))
    d = ImageDraw.Draw(shadow)
    d.ellipse((10, 12, 99, 30), 83)
    d.ellipse((23, 14, 77, 26), 166)
    shade = Image.new("RGBA", shadow.size, INK)
    shade.putalpha(shadow.filter(ImageFilter.GaussianBlur(3)))
    shade.save(OUT / "shadow.png")
    for name in PALETTES:
        for power in (False, True):
            sheet = Image.new("RGBA", (10 * 144, 6 * 114))
            for i in range(60):
                img = Drawing(name, power, i).image()
                left, top, right, bottom = img.getchannel("A").point(lambda v: 255 * (v > 85)).getbbox()
                assert min(left, top, img.width - right, img.height - bottom) > 0, (name, power, i)
                sheet.paste(img, (i % 10 * 144, i // 10 * 114))
            suffix = "_powered" if power else ""
            sheet.save(OUT / f"dino_{name}{suffix}.webp", quality=91, method=5)


if __name__ == "__main__":
    bake()
