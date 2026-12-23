"""Illustrated Fjord preview. Run from the repo root with Pillow and resvg-py.

Draw in world units, supersample the curves, then pack regular Phaser sheets.
There is no SVG renderer or extra animation logic in the game loop.
"""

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


# Ink, skin highlight, midtone, shade, crest, crest shade.
cast = {
    "doux": "143662 8cf6ff 21b9f4 1765bd ce98ff 663ab7",
    "mort": "571c37 ffaa72 ff5048 b81b38 b9f363 268572",
    "tard": "683023 fff38c ffb32a e36818 66deff 3760bb",
    "vita": "124837 d9ff7c 8cdc39 28a363 ff9877 dd3453",
    "mira": "56205d ffb8e1 ff64ad b72c88 fbb1fe 8740ca",
    "doux_powered": "10266e 55dfff 2679ff 3033b3 d5ffff 09dce9",
    "mort_powered": "471b35 ff6c3d d93228 801638 fff19b ff6408",
    "tard_powered": "0a4039 9cfb93 22bf85 007163 ffe47c be701e",
    "vita_powered": "372169 de9aff a163ff 5837c7 ffddff 50efff",
    "mira_powered": "35206b ec97ff 9d48ed 6a26b3 8dfbff 17a7de",
}


def dino(name, frame):
    base = name.split("_")[0]
    power = name != base
    ink, light, mid, shade, fin, tip = cast[name].split()
    belly = "fffce0 ffde96 f79857" if not power else "ffffff bffffc 49d4f1"
    run = frame >= 16
    t = math.tau * ((frame - 16) / 12 if run else frame / 16)
    stride = math.sin(t) if run else 0
    lift = -3 * stride**2 if run else math.sin(t) * 1.15
    wag = 10 * math.sin(t + 0.8) if run else 6 * math.cos(t)
    tilt = 4 + 2 * math.cos(2 * t) if run else 2 * math.sin(t)
    art = [
        gradient("skin", f"{light} {mid} {mid} {shade}", True),
        gradient("fin", f"{fin} {tip}"),
        gradient("body", f"{shade} {mid} {shade}"),
        gradient("belly", belly),
        gradient("iris", "10142e 182342 3a5984"),
    ]

    def path(d, fill="url(#skin)", stroke=2.1):
        art.append(f'<path d="{d}" fill="{fill}" stroke="#{ink}" stroke-width="{stroke}"/>')

    def spot(x, y, rx, ry, fill, opacity=1):
        art.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}" opacity="{opacity}"/>')

    def limb(x, y, angle, near):
        art.append(f'<g transform="translate({x} {y}) rotate({angle})">')
        path(
            "M-6 0 Q-6 -7 3 -6 Q8 -5 6 5 C14 6 13 13 9 14 L-3 14 Q-9 14 -6 0Z",
            "url(#skin)" if near else f"#{shade}",
        )
        path("M4 13 Q4 8 7 9 L8 13 M8.5 13 Q9 8 10 10 L11 12", "#fff3cb", 0)
        art.append("</g>")

    hop = 7 * math.cos(t) if run else 0
    limb(49 - 12 * stride if run else 56, 67 - max(0, hop), stride * 30, False)
    art.append(f'<g transform="translate(0 {lift})">')
    # Tail, dorsal plates and far arm sit behind the rounded torso.
    for i in range(3):
        art.append(
            f'<g transform="translate({13+i*9} {58+wag*(1-i*.45) if i<2 else 53}) rotate({i*21-53})">'
        )
        path("M-4 4 Q-6 -7 -1 -8 Q3 -9 6 3Z", "url(#fin)", 1.7)
        art.append("</g>")
    path(f"M40 45 Q28 {68+wag*.5} 9 {53+wag} C-1 {45+wag} 5 69 25 72 Q35 76 46 70Z", "url(#body)")
    path("M57 53 Q70 67 72 56 Q74 49 61 49Z", f"#{shade}")
    if power and base == "tard":
        path("M42 42 C13 30 10 77 32 73 Q46 63 42 42Z", "url(#fin)")
        path("M29 45 L36 50 L32 61 L23 61 L22 51Z", "#008574", 1)
    path("M39 39 C34 49 24 57 32 68 C38 79 63 78 65 64 Q67 53 57 44Z", "url(#body)")
    path("M59 50 C45 52 44 68 48 74 C63 75 70 63 59 50Z", "url(#belly)", 0)
    spot(30, 63, 2.5, 2.1, f"#{light}", 0.8)
    spot(23, 66, 1.7, 1.4, f"#{light}", 0.8)
    art.append("</g>")
    limb(45 + 12 * stride if run else 39, 68 + min(0, hop), -stride * 30, True)
    art.append(f'<g transform="translate(0 {lift})">')
    art.append(f'<g transform="rotate({stride * 46} 43 56)">')
    path("M39 55 C33 64 49 68 51 61 Q52 57 46 58 L46 56", "url(#skin)", 1.6)
    art.append("</g>")
    art.append(f'<g transform="rotate({tilt} 52 44)">')
    # Silhouettes stay distinct, even at match zoom.
    if base == "mira" or (power and base == "doux"):
        path("M41 23 C29 10 12 6 13 11 Q21 29 34 31 Q7 18 12 27 Q22 42 34 40Z", "url(#fin)")
        path("M36 25 Q26 16 19 14 L30 27Z", "#fff6ad", 0)
    elif power and base in ("mort", "vita"):
        for x in (27, 49):
            art.append(f'<g transform="translate({x} 24)">')
            path("M-3 3 Q-11 -8 -7 -16 Q-1 -9 12 -4 L12 6Z", "url(#fin)")
            art.append("</g>")
    else:
        for x, y, angle in [(32, 35, -74), (34, 26, -47), (44, 21, -23)]:
            art.append(f'<g transform="translate({x} {y}) rotate({angle})">')
            path(
                (
                    "M-6 3 Q-9 -9 -2 -10 Q5 -10 7 4Z"
                    if base in ("tard", "doux")
                    else "M-7 3 Q-11 -12 -7 -11 Q3 -10 8 4Z"
                ),
                "url(#fin)",
            )
            art.append("</g>")
    # A big soft cranium, protruding muzzle and a pale lower jaw.
    path(
        "M29 40 C22 20 39 12 54 15 Q69 16 72 27 C86 26 91 33 89 42 Q88 48 83 49 C81 57 69 58 55 56 Q32 57 29 40Z"
    )
    path("M37 47 Q47 42 60 46 Q69 51 84 46 Q81 59 53 55 Q43 54 37 47Z", "url(#belly)", 0)
    path("M59 44 Q67 51 86 45 Q74 56 64 49Z", "#6c2943", 1.1)
    path("M67 48 L74 48 Q70 57 67 48", "#fffeec", 0.7)
    path("M57 46 Q57 43 61 43", "none", 1.6)
    spot(78, 35, 2, 2.5, f"#{ink}")
    spot(85, 34, 1.2, 1.9, f"#{ink}")
    spot(75, 30.4, 5.6, 1.3, "white", 0.56)
    spot(41, 43, 5.5, 2.5, "#ff8580", 0.64)
    for x, y in [(35, 35), (38, 38), (34, 40)]:
        spot(x, y, 1.3, 1.3, f"#{light}")
    if frame == 12:
        path("M43 35 Q49 28 56 35", "none", 3)
    else:
        path("M42 32 C42 19 58 19 58 32 C58 44 42 45 42 32Z", "white", 1.8)
        spot(52, 32, 5.8, 8, "url(#iris)")
        spot(50, 28.7, 2.55, 2.6, "white")
        spot(54, 35, 1.15, 1.15, "#bdfaff")
    if base == "tard":
        path("M56 16 Q65 5 68 8 Q72 12 66 19Z", "url(#belly)", 1.5)
        path("M73 28 Q80 17 83 20 Q85 24 82 29Z", "url(#belly)", 1.5)
    if base == "mort":
        path("M41 20 L57 25 Q51 18 41 20", f"#{ink}")
    else:
        path("M42 22 Q46 18 51 20", "none", 1.9)
    if base in ("vita", "mira") and frame != 12:
        path("M44 28 Q40 27 39 24 M45 26 Q41 24 42 22", "none", 2)
    path("M35 24 Q39 17 52 17 Q42 18 35 24", "#fff", 0)
    art.append("</g></g>")
    return render(96, 96, "".join(art), (128, 128))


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
        sheet = Image.new("RGBA", (14 * 128, 256))
        for frame in range(28):
            sheet.paste(dino(name, frame), (frame % 14 * 128, frame // 14 * 128))
        sheet.save(out / f"dino_{name}.webp", quality=95, method=6)


if __name__ == "__main__":
    characters()
