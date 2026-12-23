"""Ink and flat colour for the Fjord cast. Run from the repo root with Pillow and resvg-py."""

import io
import math
from pathlib import Path

import resvg_py
from PIL import Image, ImageDraw, ImageFilter

out = Path("public/assets/smooth")


def render(w, h, art, size=None):
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}"
        width="{w * 3}" height="{h * 3}" stroke-linejoin="round" stroke-linecap="round">
        {art}</svg>"""
    png = resvg_py.svg_to_bytes(svg_string=svg, skip_system_fonts=True)
    return Image.open(io.BytesIO(png)).convert("RGBA").resize(size or (w, h), Image.Resampling.LANCZOS)


def gradient(name, colors, radial=False):
    colors = colors.split()
    stops = "".join(
        f'<stop offset="{i / (len(colors) - 1)}" stop-color="#{c}"/>' for i, c in enumerate(colors)
    )
    if radial:
        return f'<radialGradient id="{name}" cx="34%" cy="23%" r="81%">{stops}</radialGradient>'
    return f'<linearGradient id="{name}" x2="18%" y2="100%">{stops}</linearGradient>'


# Ink, skin, shadow, markings, dorsal plates. Keep the same value structure
# across both forms so the silhouette reads even during a palette change.
cast = {
    "doux": "182947 38bef1 1974bc ffe8af 7353b7",
    "mort": "421d31 f45040 b22b33 ffbe76 599042",
    "tard": "4b2b2d fcb934 e07528 ffe9ab 4270b1",
    "vita": "193832 91cf46 39995d ffebac ee5144",
    "mira": "391d48 f769a4 ba3989 ffd089 74369a",
    "doux_powered": "112456 3673ec 3032a9 fffedf 4dffff",
    "mort_powered": "3b162b da362c 842236 ff9547 ffd74e",
    "tard_powered": "163f3d 25c482 087365 b7ffe3 eba238",
    "vita_powered": "331e57 b482ff 7246b6 f5e6fc 7cffff",
    "mira_powered": "311845 b05de9 6628ad ffa6dc 4ef9ee",
}

# Vertical travel, head pitch, reach, hip width, idle blink frame.
gaits = {
    "doux": (4, 7, 12, 1, 13),
    "mort": (2, 5, 9, 1.15, 7),
    "tard": (1.5, 2, 7, 1.16, 11),
    "vita": (5, -2, 11, 0.84, 4),
    "mira": (3, 4, 10, 0.9, 9),
}


class Pose:
    """16 idle frames, 12 chasing, 12 carrying, two shivering."""

    def __init__(self, name, frame):
        base = name.split("_")[0]
        self.power = name != base
        self.ink, self.skin, self.shade, self.belly, self.fin = ("#" + c for c in cast[name].split())
        bounce, pitch, reach, width, blink = gaits[base]
        self.run = 16 <= frame < 40
        self.carry = 28 <= frame < 40
        self.cold = frame >= 40
        self.blink = frame == blink
        self.look = -1 if self.carry else 1
        self.peek = frame in (4, 5, 6, 7)
        t = math.tau * ((frame - 16) / 12 if self.run else frame / 16)
        stride = math.sin(t) if self.run else 0
        self.beat = math.cos(2 * t) if self.run else math.sin(t)
        lift = -bounce * stride**2 if self.run else self.beat * 1.4
        tilt = pitch + self.beat * 2 if self.run else self.beat * 3
        if self.carry:
            tilt -= 4
        wag = 8 * math.cos(t)
        if self.cold:
            lift, tilt, wag = 0, -6 + frame % 2 * 3, -8
        self.art = []
        step = 7 * math.cos(t) if self.run else 0
        self.foot(49 - reach * stride if self.run else 57, 67 - max(0, step), stride * 30, width, False)
        self.start(f"translate(0 {lift})")
        self.tail(base, wag)
        self.start(f"translate(47 64) scale({width} 1) translate(-47 -64)")
        self.path("M54 50 Q62 57 67 54 Q74 53 71 60 Q64 68 54 62", self.shade)
        self.path("M40 31 Q39 45 30 54 Q21 74 46 76 C65 78 69 65 60 44 L59 31Z")
        self.path("M39 43 L62 52 L54 58 L44 54 L32 65 L29 60Z", self.shade, 0)
        self.path("M58 47 Q45 56 47 74 Q67 74 61 55Z", self.belly, 0)
        self.end()
        self.end()
        self.foot(45 + reach * stride if self.run else 37, 68 + min(0, step), -stride * 32, width, True)
        self.start(f"translate(0 {lift})")
        self.start(f"rotate({stride*44} 42 56)")
        if base == "mort":
            self.path("M35 54 Q29 66 42 68 L49 66 L51 59 L44 56 L43 58")
            self.path("M42 67L43 63 M46 66L47 63", "none", 1.5)
        else:
            self.path("M37 54 Q32 59 42 64 L49 63 L48 58 L43 58 L43 56")
        self.end()
        self.start(f"rotate({tilt} 51 42)")
        getattr(self, base)()
        self.end()
        self.end()

    def start(self, transform):
        self.art.append(f'<g transform="{transform}">')

    def end(self):
        self.art.append("</g>")

    def path(self, d, fill=None, stroke=2.6):
        self.art.append(
            f'<path d="{d}" fill="{fill or self.skin}" stroke="{self.ink}" stroke-width="{stroke}"/>'
        )

    def oval(self, x, y, w, h, fill=None, stroke=0):
        self.art.append(
            f'<ellipse cx="{x}" cy="{y}" rx="{w}" ry="{h}" fill="{fill or self.ink}" stroke="{self.ink}" stroke-width="{stroke}"/>'
        )

    def foot(self, x, y, angle, width, near):
        self.start(f"translate({x} {y}) rotate({angle}) scale({width} 1)")
        self.path(
            "M-6 0 Q-6 -7 3 -6 Q8 -5 6 5 L11 7 L13 13 L-5 14 Q-9 10 -6 0", self.skin if near else self.shade
        )
        self.path("M3 12 L5 8 L7 12 M8 12 L9 9 L11 12", "#fff3cb", 0)
        self.end()

    def tail(self, base, wag):
        p = self.path
        self.start(f"rotate({wag} 35 62)")
        if base == "mira":
            p("M38 56 C12 85 1 44 19 42 Q31 42 23 53 Q17 55 18 50 C11 57 21 64 34 48Z")
            p("M10 59 L17 56 L21 61 L15 66Z", self.fin, 0)
        elif base == "doux":
            p("M40 47 L24 55 L5 51 L16 62 L9 63 Q24 73 40 68Z")
            p("M11 54 L24 57 L31 55 L17 60Z", self.belly, 0)
        else:
            p("M15 62 L13 46 L22 51 L24 40 L32 47 L36 35 L44 58Z", self.fin)
            p("M39 44 Q22 64 6 50 Q7 72 38 73Z")
            p("M10 57 Q19 68 33 64 L32 71 Q15 70 10 57", self.shade, 0)
        self.end()
        if base == "tard":
            p("M43 39 Q21 31 16 60 Q20 70 33 71Z", self.fin)
            p("M19 56 L27 49 L33 54 L29 64 L20 61Z", self.shade, 1.6)

    def eye(self, x, y, w, h, shape="round"):
        self.start(f"translate({x} {y}) scale({w/10} {h/10})")
        if self.cold:
            self.path("M-7 -6 L6 1 L-7 7", "none", 3.5)
        elif self.blink:
            self.path("M-9 2 Q-2 5 8 1", "none", 3)
        else:
            if shape == "joy":
                self.path("M-8 3 Q-2 -11 8 3", "none", 4)
            elif shape == "sleep":
                self.path("M-9 0 L10 0 Q8 9 1 9 Q-8 9 -9 0Z", "#fffdeb", 2)
                self.path("M-11 -1 L11 -1", "none", 3)
                self.oval(3, 3, 3, 4)
            elif shape == "glare" and not self.carry:
                self.path("M-10 -6 L10 -1 Q10 10 -1 9 Q-10 8 -10 -6Z", "#fffdeb", 2)
                self.path("M-13 -10 L12 -2 L9 1 L-10 -4Z", self.ink, 0)
                self.oval(4, 3, 3.5, 4.6)
            elif shape == "sly":
                self.path("M-12 -2 Q-5 -6 10 -3 Q9 10 -1 8Z", "#fffdeb", 2)
                self.path("M-14 -7 L-6 -5 L11 -5 L10 -2 L-10 0Z", self.ink, 0)
                self.oval(3 * self.look, 1.6, 2.8, 5.5)
            else:
                self.oval(0, 0, 9.4, 10, "#fffdeb", 2)
                self.oval(4 * self.look, 1, 2.3 if self.carry else 3.8, 5.8)
        self.end()

    def doux(self):
        # A windswept wedge. The cocky grin tightens when sprinting.
        p = self.path
        if self.power:
            p("M47 20 L12 11 L25 24 L6 23 L22 34 L10 36 L38 44Z", self.fin)
        else:
            p("M44 18 L10 14 L25 27 L12 27 L33 42Z", self.fin)
        p("M32 45 L19 39 L26 32 L19 22 Q35 22 46 16 Q62 11 69 25 L84 25 Q92 26 89 40 Q80 56 48 54Z")
        p("M25 39 L46 29 L36 41 L45 39 L39 47Z", self.shade, 0)
        p("M27 32 L43 27 L31 35Z M33 37 L42 34 L37 39Z", self.belly, 0)
        p("M42 45 Q62 39 86 40 Q77 53 48 52Z", self.belly, 0)
        self.eye(53, 30, 10, 10, "glare" if self.run else "round")
        if not self.run:
            p("M42 22 Q47 13 56 18Z", self.ink, 0)
        self.oval(80, 33, 2.1, 1.6)
        if self.cold:
            p("M58 47L63 44L67 47L72 44L77 46", "none", 2)
        elif self.run and not self.carry:
            p("M58 47 Q65 41 83 41 L78 46Z", "#fffdeb", 1.8)
        elif self.peek:
            p("M57 42 Q68 47 82 40", "none", 2.4)
        else:
            p("M54 40 Q68 46 85 39 Q63 56 54 40Z", self.ink, 1)
            p("M62 43 L71 43 L64 47Z", "#fff", 0)

    def mort(self):
        # Low brow and a heavy, square underbite.
        p = self.path
        p("M26 41 L12 30 L25 27 L17 14 L33 18 L31 9 L47 16 L55 10 L65 25Z", self.fin)
        if self.power:
            p("M29 27 Q13 22 14 9 L38 22 M53 20 L59 8 L66 24", self.fin)
        p("M23 44 L25 23 L35 18 L61 18 L68 24 L86 23 L90 29 L88 47 L81 55 L38 56Z")
        p("M25 42 L27 26 L33 23 L32 35 L46 47 L39 54Z", self.shade, 0)
        p("M35 45 L57 43 L89 40 L91 50 L84 59 L44 58Z", self.belly)
        self.eye(51, 30, 12, 11, "joy" if self.carry else "glare")
        self.oval(79, 31, 2.5, 2.5)
        p("M31 34 L38 39 M30 38 L35 42", "none", 1.6)
        if self.carry:
            p("M46 41 Q56 59 84 42Z", self.ink, 1)
        elif self.run:
            p(f"M48 42 L87 39 L83 {52+self.beat*2} L60 52Z", self.ink, 1)
            p("M61 51 Q68 44 78 51Z", "#f37376", 0)
        else:
            p("M48 50 Q55 39 84 43", "none", 3)
        p("M69 45 L76 36 L79 46Z M53 46 L55 39 L61 43Z", "#fffbea", 1.6)

    def tard(self):
        # A sleepy triceratops with a wide scalloped shield and a beak.
        p = self.path
        p("M41 58 Q21 61 23 47 Q8 38 22 31 Q15 17 32 18 Q35 7 45 16 Q56 10 59 26Z", self.fin)
        if self.power:
            p("M22 29L15 19L29 21 M31 18L34 8L43 17 M24 48L13 44L21 37", self.belly, 2)
        p("M24 34 L37 37 L27 40Z M29 24 L39 32 L31 30Z", self.belly, 0)
        p("M36 52 Q27 23 52 23 Q68 23 72 35 Q91 34 88 48 L83 54 Q74 65 48 60Z")
        p("M37 51 Q57 56 83 46 Q82 60 57 59 L46 57Z", self.belly, 0)
        p("M41 27 Q47 16 60 12 L54 27Z M72 36 Q77 26 85 25 L81 38Z", "#fff1c5", 2)
        self.eye(54, 39, 9, 9, "round" if self.run or self.peek else "sleep")
        self.oval(80, 43, 2, 1.4)
        if self.carry or self.cold:
            self.oval(71, 53, 4, 3.6)
        elif self.run:
            p("M60 55 Q68 49 80 51", "none", 2.4)
        else:
            p("M61 51 L79 51", "none", 2.5)
        p("M42 42L46 46 M40 46L43 49", "none", 1.4)

    def vita(self):
        # A high, springy neck, a leaf crest and a long laughing jaw.
        p = self.path
        self.start(f"rotate({self.beat*7} 41 23)")
        if self.power:
            p("M34 37 L13 18 L32 22 L28 8 L45 18 L55 9 L52 29Z", self.fin)
        else:
            p("M34 37 Q4 24 19 16 L34 21 Q19 4 36 10 L48 21 Q58 5 60 19 L52 29Z", self.fin)
        self.end()
        p("M35 50 Q23 37 32 24 Q48 11 60 22 L67 30 Q86 22 86 36 Q87 48 67 49 L60 52 L60 54")
        p("M33 40 Q37 48 51 44 L61 54 L37 50Z", self.shade, 0)
        p("M46 43 Q64 39 83 37 Q78 49 65 48 L60 55Z", self.belly, 0)
        self.eye(48, 31, 9, 12, "joy" if self.carry or self.peek else "round")
        p("M38 26 L34 21 M40 23 L38 18", "none", 2.4)
        for x, y in [(35, 36), (39, 39), (35, 42)]:
            self.oval(x, y, 1.5, 1.5, self.belly)
        self.oval(78, 32, 1.6, 1.7)
        if self.cold:
            self.oval(65, 44, 5, 4)
        elif self.run:
            p("M53 39 Q64 45 82 37 Q67 62 53 39", self.ink, 1)
            p(f"M59 44 Q69 41 70 {50+self.beat*2} Q64 54 59 44", "#ff716a", 1.5)
        else:
            p("M54 39 Q64 50 81 38", "none", 2.5)

    def mira(self):
        # An angular mask and two swept ears echo the curl of the tail.
        p = self.path
        if self.power:
            p("M35 40 L7 34 L20 26 L8 14 L31 19 L26 9 L51 23Z", self.belly)
        p("M31 42 L9 29 L24 28 L12 10 Q38 13 49 24 L58 12 L62 29Z", self.fin)
        p("M19 15 L37 22 L30 27Z", self.belly, 0)
        p("M33 46 L19 37 L32 33 Q44 12 60 21 L67 32 Q87 24 86 38 Q82 50 53 55Z")
        p("M24 37 L50 28 L63 35 L42 43Z", self.shade, 0)
        p("M41 46 L56 39 L86 38 Q77 49 53 53Z", self.belly, 0)
        self.eye(51, 33, 11, 9, "glare" if self.run and not self.carry else "sly")
        p("M39 27 Q47 19 56 25Z", self.ink, 0)
        self.oval(79, 35, 1.8, 1.6)
        if self.cold:
            self.oval(66, 45, 4, 3)
        else:
            p("M54 42 Q63 52 82 40" if self.run else "M52 42 Q57 50 73 43", "none", 2.4)
            p("M59 46 L65 47 L60 51Z", "#fffee1", 1)
        p("M33 42L39 43L36 47Z", self.belly, 0)

    def image(self):
        return render(96, 96, "".join(self.art))


def characters():
    out.mkdir(exist_ok=True)
    shadow = Image.new("L", (100, 44))
    d = ImageDraw.Draw(shadow)
    d.ellipse((14, 12, 88, 34), 72)
    d.ellipse((25, 15, 71, 29), 162)
    rgba = Image.new("RGBA", shadow.size, "#182965")
    rgba.putalpha(shadow.filter(ImageFilter.GaussianBlur(4)))
    rgba.save(out / "shadow.png")
    for name in cast:
        sheet = Image.new("RGBA", (14 * 96, 3 * 96))
        for frame in range(42):
            sheet.paste(Pose(name, frame).image(), (frame % 14 * 96, frame // 14 * 96))
        sheet.save(out / f"dino_{name}.webp", lossless=True, method=4)


if __name__ == "__main__":
    characters()
