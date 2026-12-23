"""Original relief-print drawings for the Undertow bake. Coordinates are in world pixels."""

import io
import math
import random

import numpy as np
import resvg_py
from PIL import Image
from scipy.interpolate import CubicSpline

ink, dark, teal, ice, snow, cream, red = (
    "#092b3c",
    "#12475a",
    "#25747d",
    "#88bfba",
    "#e4f1df",
    "#fff9db",
    "#b84130",
)


def render(w, h, art, size=None):
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}"
        width="{w * 2}" height="{h * 2}" stroke-linejoin="round" stroke-linecap="round">
        {art}</svg>"""
    png = resvg_py.svg_to_bytes(svg_string=svg, skip_system_fonts=True)
    return Image.open(io.BytesIO(png)).convert("RGBA").resize(size or (w, h), Image.Resampling.LANCZOS)


def path(d, fill, stroke="none", width=1):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'


def line(d, stroke, width):
    return path(d, "none", stroke, width)


def poly(points, fill):
    return path("M" + " ".join(f"{x:.2f},{y:.2f}" for x, y in points) + "Z", fill)


def group(art, x, y, angle=0, sx=1, sy=None):
    return f'<g transform="translate({x} {y}) rotate({angle}) scale({sx} {sx if sy is None else sy})">{art}</g>'


def fossil():
    """The full skeleton is one continuous drawing underneath the surface scuffs."""
    rng = random.Random(12)
    bone, cut = "#082d44", "#6fb7b8"

    def joint(a, b, w):
        x, y = a
        dx, dy = b[0] - x, b[1] - y
        length = math.hypot(dx, dy)
        shaft = path(
            f"M0 {-w*.75}Q{length*.43} {-w*.14} {length} {-w*.7} Q{length+w*.6} 0 {length} {w*.78}"
            f"Q{length*.43} {w*.3} 0 {w*.86}Q{-w*.6} 0 0 {-w*.75}",
            bone,
        )
        return group(
            shaft + line(f"M4 {-w*.4}L{length*.6} -1", cut, 1.5), x, y, math.degrees(math.atan2(dy, dx))
        )

    z = ""
    for x, y, v in [(592, 358, 1), (667, 374, -1)]:
        a, b, c = (x + v * 100, y + 152), (x - v * 52, y + 276), (x + v * 6, y + 365)
        z += (
            joint((x, y), a, 39)
            + joint(a, b, 25)
            + joint((a[0] - 13, a[1] + 11), (b[0] - 6, b[1] - 8), 9)
            + joint(b, c, 17)
        )
        for h in range(3):
            u = (c[0] + 46, c[1] + (h - 1) * 22)
            z += joint(c, u, 10) + joint((u[0] + 2, u[1]), (u[0] + 30, u[1] + (h - 1) * 5), 7)
            z += group(path("M0 -6 Q24 -5 31 8 L3 4Z", bone), u[0] + 32, u[1] + (h - 1) * 5)
    z += path("M478 313 Q553 290 676 322 L713 343 678 358 648 351 587 349 569 364 489 353Z", bone)
    z += path("M554 345 L595 372 L685 478 L652 462 L598 407 L516 472 L535 414Z", bone)
    z += '<ellipse cx="584" cy="363" rx="20" ry="17" fill="#74c1c1"/>'
    for k in range(12):
        x, y = 666 + k * 24, 301 + 5 * math.cos(k / 3)
        end = 203 - (k - 4) ** 2 * 2
        z += group(
            path(f"M-7 0 C-8 44 74 111 -53 {end} C52 104 -19 53 -14 7Z", bone, bone, 2), x, y, k * 1.6 - 8
        )
    for a, b, c in [((873, 354), (951, 466), (1041, 441)), ((880, 392), (913, 539), (1019, 525))]:
        z += joint(a, b, 16) + joint(b, c, 9)
        for j in (0, 1):
            z += joint(c, (c[0] + 31, c[1] + j * 22 - 10), 6) + group(
                path("M0 -5 Q28 -6 32 22 Q20 5 0 5", bone), c[0] + 31, c[1] + j * 22 - 10
            )
    pts = np.array(
        [(24, 674), (220, 645), (370, 503), (548, 343), (794, 288), (944, 307), (1042, 386), (1123, 345)]
    )
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    spine = CubicSpline(t, pts, bc_type="natural")(np.arange(0, t[-1], 23))
    for j, ((x, y), (u, v)) in enumerate(zip(spine, spine[1:])):
        f = 0.78 if j > len(spine) - 10 else min(1, 0.12 + j / 29)
        sh = rng.uniform(30, 64)
        plate = path(f"M-12 -7 L-21 {-sh} -12 {-sh+2} 0 -12 12 -17 17 14 3 9 -5 30 -13 11Z", bone)
        plate += line("M-13 -9L1 -6 7 -10", cut, 2)
        if j % 2:
            plate += line("M-6 2L4 -2", "#ffe6a3", 3)
        z += group(plate, x, y, math.degrees(math.atan2(v - y, u - x)), 1, f)
    skull = path(
        "M2 88 L-12 42 12 19 42 -5 82 1 106 16 174 21 220 36 246 61 251 87 235 110 185 98 123 86 65 99 42 134 23 124Z",
        bone,
    )
    skull += path(
        "M18 47 L28 26 44 21 33 64 21 72ZM56 54 Q48 19 77 17 Q104 16 95 44 L76 73 60 70ZM104 66 L115 32 Q186 34 185 77Z M204 48Q239 49 228 70 L204 65Z",
        cut,
    )
    skull += path("M39 139 L81 116 L127 135 190 147 218 150 207 169 166 173 91 152 62 161 24 149Z", bone)
    skull += path("M63 139L86 130L129 148L87 142Z", cut)
    for j in range(14):
        x, y = 91 + j * 10.6, 85 + abs(j - 3) * 1.8
        skull += group(path(f"M0 -2 L6 {rng.uniform(13,27)} 11 -2Z", bone), x, y)
        if j < 10:
            skull += group(path(f"M0 1L1 {-rng.uniform(8,22)} 10 4Z", bone), x + 14, 132 + 2 * j)
    for _ in range(50):
        skull += line(f"M{rng.uniform(0,210)} {rng.uniform(12,94)}l{rng.uniform(3,15)} -4", cut, 1)
    skull += """<radialGradient id="amber">
        <stop stop-color="#ffda6b"/><stop offset="1" stop-color="#ffda6b" stop-opacity="0"/>
        </radialGradient><circle cx="76" cy="44" r="32" fill="url(#amber)"/>"""
    skull += path("M76 21L79 40L92 44L79 47L74 63L72 47L61 44L72 41Z", "#fff5bd")
    z += group(skull, 1060, 294, -11, 1.29)
    return render(1400, 800, z, (1036, 592))


def pine(seed):
    rng = random.Random(seed)
    h, w = rng.uniform(177, 231), rng.uniform(57, 85)
    tilt = rng.uniform(-0.16, 0.12)
    z = path("M-29 12L-14 -7L-9 -146L7 -160L14 -4L26 13Z", ink)
    z += path("M-23 6L-8 -6L-6 -49L-2 -8L-5 6Z", teal)
    for j in range(9):
        y = -h * (0.23 + 0.096 * j)
        t = tilt * y + math.sin(y * 0.03) * 6
        for side in [-1, 1]:
            a = side * w * (1 - j * 0.10) * rng.uniform(0.86, 1.05)
            pts = [
                (t + a * 0.11, y - 32),
                (t + (0 if j == 8 else side * 3), y - 45),
                (t - side * 5, y + 10),
            ]
            for k in range(7):
                d = k / 7
                pts.append((t + d * a, y + rng.uniform(-7, 8) + d * 8))
                pts.append((t + (d + 0.17) * a, y + rng.uniform(9, 22) + d * 3))
            pts.extend([(t + a * 1.04, y + 6), (t + 0.45 * a, y - 19)])
            z += poly(pts, ink)
            z += poly([(t, y - 25), (t + a, y + 8), (t + a * 0.27, y - 2), (t + a * 0.2, y + 6)], dark)
            if side < 0 or j % 3 == 0:
                z += poly(
                    [
                        (t - 1, y - 34),
                        (t + 0.75 * a, y - 11),
                        (t + a * 1.04, y + 1),
                        (t + a * 0.5, y - 6),
                        (t + a * 0.63, y + 1),
                        (t + a * 0.14, y - 13),
                    ],
                    snow,
                )
            for _ in range(8):
                u = rng.uniform(0.16, 0.9)
                z += line(
                    f"M{t+u*a} {y-9+u*8}l{a*.08} {rng.uniform(6,18)+u*3}",
                    rng.choice([teal, dark, ice]),
                    rng.uniform(0.7, 1.6),
                )
    return z + path("M-45 14L-24 3L-6 10L14 8L36 1L49 14L-8 20Z", snow)


def ridge(points, seed):
    """Project a single continuous snow cap up from the collision contour.
    Only the south-facing edges expose ice. Narrow chisel marks catch light
    from the upper left; the rest of each face falls into deep blue shadow.
    """
    rng = random.Random(92 + seed)
    z = poly(points, ink)
    rise = [54, 42, 77, 86, 59, 68, 57][seed]
    lid = [(x + 3, y - rise) for x, y in points]
    for i, (x, y) in enumerate(points):
        u, v = points[i - 1]
        if x <= u:
            continue
        face = rng.choice([dark, "#0a354d", "#18596d"])
        z += poly([(u - 1, v - rise), (x + 4, y - rise), (x, y - 5), (u - 1, v - 3)], face)
        n = max(1, round((x - u) / 22))
        for j in range(n):
            f = j / n
            a, b = u + f * (x - u), v + f * (y - v)
            w = (x - u) / n
            h = (y - v) / n
            z += poly(
                [
                    (a, b - rise),
                    (a + w + 3, b + h - rise),
                    (a + w - 4, b + h - rng.uniform(3, 26)),
                    (a + 1, b - 4),
                ],
                rng.choice([teal, ink, dark, "#367f89"]),
            )
            z += poly(
                [(a, b - rise), (a + w, b + h - rise), (a, b - rng.uniform(9, 30))],
                rng.choice([ice, teal, "#639fa3"]),
            )
            if rng.random() < 0.48:
                z += poly(
                    [(a - 2, b - rise), (a + 5, b - rise - 1), (a - 3, b - rng.uniform(6, 33))], cream
                )
        z += line(f"M{u} {v}L{x} {y}", cream, 1.8)
    z += poly(lid, snow)
    # Cut the snow into larger planes. Clip the wind streaks to the cornice.
    z += f'<clipPath id="cap">{poly(lid,cream)}</clipPath><g clip-path="url(#cap)">'
    for x, y in lid:
        l = rng.randint(42, 128)
        z += poly(
            [(x - l, y + 5), (x + l, y - 38), (x + 13, y - 10), (x + 31, y - 8), (x - 60, y + 17)],
            rng.choice([cream, "#b4d5cd", "#d1e3da"]),
        )
        for k in range(5):
            z += line(
                f"M{x+rng.uniform(-26,26)} {y+k*3-10}l{rng.uniform(10,57)} -8",
                rng.choice([ice, cream]),
                1.1,
            )
    z += "</g>"
    return z + path("M" + " ".join(f"{x} {y}" for x, y in lid) + "Z", "none", cream, 3)


def bridge(width, height):
    """Two open approaches, beams beneath the deck and rope lashings on the sides."""
    across = width > height
    w, h = sorted((width, height))
    rng = random.Random(h)
    z = path(f"M0 0H{w}V{h}H0Z", ink)
    for x in (7, w - 20):
        z += path(f"M{x} 0h13v{h}h-13Z", "#734130")
    for y in range(0, h - 1, 21):
        k = min(19, h - y)
        x = rng.randrange(1, 7)
        z += path(f"M{x} {y}H{w-x}v{k}H{x}Z", rng.choice(["#765849", "#a07455", "#805340", "#976c53"]))
        z += line(f"M{x} {y+1}H{w-x}", "#e1af7d", 2)
        z += path(f"M{w-43} {y}l39 2v16h-25Z", "#594338")
        for _ in range(5):
            a = rng.randrange(10, w - 60)
            z += line(f"M{a} {y+rng.randrange(4,17)}h{rng.randrange(6,57)}", "#794437", 1.3)
        for a in (16, w - 16):
            z += f'<circle cx="{a}" cy="{y+9}" r="2.8" fill="{ink}"/>'
    for side in (-1, 1):
        edge = line(f"M6 0V{h}", ink, 10) + line(f"M6 0V{h}", cream, 3)
        for y in range(6, h, 62):
            edge += path(f"M0 {y}h17v18H0Z", dark, ink, 2)
            edge += line(f"M1 {y+1}l12 11M14 {y+1}l-12 11", "#deb374", 2)
            if rng.random() < 0.7:
                edge += path(f"M0 {y}l{rng.randint(14,25)} -4l-9 10l-8 5L2 {y+21}Z", snow)
        z += group(edge, 0 if side == 1 else w, 0, 0, side, 1)
        # Snow drifts overlap the first planks on both banks.
        lip = [(i, rng.randint(4, 20) + 32 * (abs(i - w / 2) / (w / 2)) ** 5) for i in range(0, w + 12, 12)]
        lip.extend([(w + 12, -1), (-2, -1)])
        z += group(group(poly(lip, ice), 0, 5) + poly(lip, snow), 0, 0 if side == 1 else h, 0, 1, side)
    return render(width, height, group(z, width, 0, 90) if across else z)


def horn(side):
    z = path("M-116 6 Q-123 -130 -56 -167 L-2 -186 Q-74 -115 -58 3Z", "#a0bfb6", ink, 4)
    z += path("M-90 -5 Q-78 -125 -20 -171 Q-76 -94 -58 3Z", "#507981")
    z += path("M-107 -29 Q-113 -121 -38 -162 Q-91 -121 -107 -29Z", cream)
    rng = random.Random(side)
    for _ in range(26):
        y = rng.uniform(9, 139)
        x = -108 + y * y / 340 + rng.uniform(1, 32 - y * 0.14)
        z += line(f"M{x} {-y}l{1+y*.04} {-rng.uniform(3,24)}", dark, rng.uniform(0.7, 2.1))
    # A cut-stone socket with snow caught on the bevel. Keep the opening clear.
    z += path("M-122 -31 L-55 -25 -49 10 -111 17 -128 4Z", ink)
    z += path("M-122 -30L-103 -20 -111 14 -126 3Z", teal)
    z += path("M-102 -20L-57 -24 -51 7 -109 14Z", dark)
    z += path("M-104 -18L-80 -20 -108 13ZM-72 -20L-55 -22 -62 8Z", ink)
    z += path("M-126 -32L-114 -34 -98 -27 -76 -25 -100 -19Z", snow)
    z += line("M-122 -30L-102 -20 -58 -23 M-111 12L-104 -15", ice, 1.6)
    for k in range(3):
        z += line(f"M-115 {-35-9*k}l56 7", ink, 6) + line(f"M-115 {-37-9*k}l56 7", cream, 1.8)
    return group(z, 0, 0, 0, side, 1)


def gate():
    z = horn(1) + horn(-1)
    z += path("M0 -208 L25 -182 L14 -159 L0 -143 L-20 -166 L-24 -183Z", ink, cream, 3)
    z += path("M0 -197L12 -180L0 -157L-12 -180Z", "#77f5ef")
    z += line("M0 -196L0 -163", cream, 3)
    for side in (-1, 1):
        z += group(
            path("M-104 -114L-120 -51L-128 -68L-148 -47L-122 -108Z", red, ink, 2)
            + line("M-113 -91L-129 -78L-125 -90", cream, 2),
            0,
            0,
            0,
            side,
            1,
        )
    return group(z, 0, 0, 0, 1.18, 1.24)


def rune(seed):
    marks = [
        "M-16 -78L12 -111L10 -49L-15 -77",
        "M0 -47V-116M-23 -96L0 -74L22 -94",
        "M-19 -56L18 -110M-17 -111L20 -57",
        "M0 -44V-110L17 -92L0 -78L19 -53",
    ]
    z = path("M-46 17L-38 -99L-22 -135L22 -129L39 -102L48 21L-20 27Z", dark, ink, 4)
    z += path("M-37 -106L-18 -121L-25 7L-41 13ZM20 -124L39 -98L46 21L24 14Z", teal)
    z += path("M-42 -99L-28 -139L20 -135L42 -112L-6 -120L-19 -108Z", snow)
    z += line(marks[seed % 4], "#aaf2da", 5)
    z += line("M-31 -36L0 -22L27 -37 M-35 -27L0 -13L29 -28", ice, 2)
    return z + path("M-67 21L-42 1L-13 13L18 11L47 -3L61 20L-10 30Z", snow)


def shield(x, y, c):
    return group(
        f'<circle r="16" fill="{c}" stroke="{ink}" stroke-width="3"/>'
        + path("M0 0L-14 -4Q-13 -14 0 -14ZM0 0L14 4Q13 13 0 14Z", cream)
        + f'<circle r="5" fill="{ink}"/>',
        x,
        y,
    )


def hall(seed):
    z = path("M-128 -106H128V36L99 49H-128Z", "#774439", ink, 5)
    for x in range(-124, 120, 11):
        z += line(f"M{x} -96V36", ink, 3)
    z += path("M-146 -48L-101 -167L104 -167L153 -51L0 -32Z", ink, ink, 4)
    z += path("M-147 -62L-110 -170L110 -170L150 -57L97 -82L59 -68L-74 -72L-110 -63Z", snow)
    z += path(
        "M-143 -67L-102 -156L-118 -88L-91 -118L-109 -62ZM78 -94L108 -160L149 -58L113 -95L100 -80Z", ice
    )
    for side in (-1, 1):
        z += group(
            path("M-138 -159L-150 -208L-113 -182L-91 -164L-51 -170L-26 -148L-79 -152Z", ink)
            + line("M-138 -190L-125 -165L-81 -159", cream, 3),
            0,
            0,
            0,
            side,
            1,
        )
        z += group(
            path("M67 -43H101V-12H67Z", "#ffa24b", ink, 3) + line("M83 -42V-12M68 -28H99", ink, 3),
            0,
            0,
            0,
            side,
            1,
        )
        for j in (0, 1):
            z += shield(side * (66 + j * 36), 13, red if j == seed else teal)
    z += path("M-54 42V-55L0 -139L54 -55V42Z", dark, ink, 5)
    z += path("M-34 39V-39L0 -69L34 -39V39Z", ink)
    z += line("M-65 -40L9 -162M65 -40L-9 -162", "#a3422b", 11)
    z += line("M-72 -47L3 -164M72 -47L-3 -164", cream, 5)
    z += line("M0 -114L14 -91L0 -77L-14 -91Z", cream, 4)
    z += path("M-21 -21L0 -45L22 -21L22 36H-21Z", "#e57735")
    z += line("M0 -40V35M-22 9H21", ink, 5)
    return z + path(
        "M-147 42L-130 22L-82 41L-43 32L-24 53L-117 52ZM28 46L51 28L105 39L127 30L151 48Z", snow
    )


def ship():
    z = path("M-176 3 Q-88 -40 173 6 L117 41 L-121 41Z", ink)
    z += path(
        "M-163 -43 Q-111 40 146 -4 L166 -72 L176 -92 L209 -86 L204 -69 L188 -72 Q176 32 97 56 L-101 56 Q-161 47 -177 -58 L-190 -83 L-165 -75Z",
        "#864734",
        ink,
        6,
    )
    z += line("M-155 -19Q-115 30 146 1L168 -27M-133 22Q-18 62 132 26", cream, 4)
    z += line("M0 -211V3M-107 -177L108 -185", ink, 9)
    z += line("M-156 -14L0 -199L164 -48", ink, 2)
    z += path("M0 -216L-102 -208L-58 -198L-92 -191L0 -201Z", red)
    for i in range(8):
        z += group(
            path("M0 0Q-34 89 3 144L29 145Q-8 88 26 -1Z", red if i % 2 else cream), -101 + i * 25, -175 - i
        )
    z += line("M-100 -176Q-136 -102 -97 -31L105 -38Q72 -106 99 -184Z", ink, 4)
    z += path("M-16 -144L19 -108L-15 -59L-52 -108Z", ink) + line(
        "M-14 -134L7 -107L-15 -70L-39 -107Z", cream, 4
    )
    for j in range(7):
        z += shield(-112 + j * 37, 17 - (j - 3) ** 2, red if j % 2 else teal)
    return render(440, 300, group(z, 220, 225), (365, 249))


def landing():
    z = ""
    for i in range(4):
        y = 76 - i * 22
        w = 143 - i * 10
        z += poly([(-w, y), (w, y), (w - 11, y - 29), (-w + 11, y - 29)], dark)
        z += poly([(-w, y - 8), (w, y - 8), (w - 11, y - 29), (-w + 11, y - 29)], ice)
        z += line(f"M{-w} {y-8}H{w}", cream, 3)
    z += path("M-73 0L0 -30L73 0L0 33Z", ink, cream, 4)
    z += path("M-47 0L0 -20L47 0L0 21Z", "#58cfca") + line("M-24 0L0 -11L24 0L0 11Z", cream, 4)
    return render(300, 126, group(z, 150, 41))


def scenery(kind, seed):
    if kind == "fir":
        return (
            render(
                210, 315, group(pine(seed), 105, 285, 0, [0.72, 0.89, 0.57, 1, 0.68, 0.92, 0.8][seed % 7])
            ),
            285,
        )
    if kind == "horn":
        z = group(horn(seed), 92 * seed, 0, 0, 1, 0.63)
        z += group(
            path("M-66 -90L-19 -77L0 -76V-70L-28 -73Z", ink) + path("M-56 -85L-31 -81L-40 -49Z", red),
            92 * seed,
            0,
            0,
            seed,
            1,
        )
        # Each half is independently depth-sorted at the foot of its post.
        return render(202, 172, group(z, 101, 143)), 143
    art, w, h, anchor = {
        "pine": (pine, 222, 318, 288),
        "spire": (rune, 144, 186, 148),
        "hall": (hall, 326, 280, 218),
        "gate": (lambda _: gate(), 368, 312, 270),
    }[kind]
    return render(w, h, group(art(seed), w / 2, anchor)), anchor
