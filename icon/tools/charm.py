"""Charm Studio app icon options. Standalone: its own palette (the charm's), its own sky, no outside kit. SVG -> resvg."""
import math
import subprocess
import tempfile
from pathlib import Path

BG0, BG1 = "#0e0b1a", "#1a1530"
GOLD, STAR, TEAL, VIOLET = "#f0c86e", "#fff7cf", "#4fd1b8", "#a89fc9"
GOLD_D = "#b8873a"
FLAT = False                       # WHY: the themed (monochrome) icon is a silhouette: no glow, no filled face


def lcg(seed):
    s = seed
    while True:
        s = (s * 1103515245 + 12345) & 0x7FFFFFFF
        yield s / 0x7FFFFFFF


def sky(u, w=1024, h=1024):
    g = lcg(3)
    stars = "".join(f'<circle cx="{next(g) * w - w / 2:.0f}" cy="{next(g) * h - h / 2:.0f}" r="{1.4 + 2.6 * next(g) ** 3:.1f}" fill="{STAR}" opacity="{.15 + .45 * next(g):.2f}"/>' for _ in range(70))
    return (f'<defs><radialGradient id="bg{u}" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#2a2150"/><stop offset=".55" stop-color="{BG1}"/><stop offset="1" stop-color="{BG0}"/></radialGradient>'
            f'<radialGradient id="nb{u}"><stop offset="0" stop-color="{VIOLET}" stop-opacity=".22"/><stop offset="1" stop-color="{VIOLET}" stop-opacity="0"/></radialGradient></defs>'
            f'<rect x="{-w / 2}" y="{-h / 2}" width="{w}" height="{h}" fill="url(#bg{u})"/><ellipse cx="-180" cy="-220" rx="420" ry="300" fill="url(#nb{u})"/>{stars}')


def glow(u, n, x, y, r, c, op=1.0):
    if FLAT:
        return ""
    return (f'<defs><radialGradient id="{n}{u}"><stop offset="0" stop-color="{c}" stop-opacity=".85"/><stop offset=".3" stop-color="{c}" stop-opacity=".35"/>'
            f'<stop offset="1" stop-color="{c}" stop-opacity="0"/></radialGradient></defs><circle cx="{x}" cy="{y}" r="{r}" fill="url(#{n}{u})" opacity="{op}"/>')


def star_path(x, y, R, r=None, pts=5, rot=-90, round_=.18):
    """A soft five-point star: points rounded a little, so it is a storybook star, not a badge."""
    r = r or R * .48
    P = []
    for i in range(pts * 2):
        a = math.radians(rot + i * 180 / pts)
        rr = R if i % 2 == 0 else r
        P.append((x + rr * math.cos(a), y + rr * math.sin(a)))
    d = ""
    n = len(P)
    for i in range(n):
        p0, p1, p2 = P[i - 1], P[i], P[(i + 1) % n]
        a = (p1[0] + (p0[0] - p1[0]) * round_, p1[1] + (p0[1] - p1[1]) * round_)
        b = (p1[0] + (p2[0] - p1[0]) * round_, p1[1] + (p2[1] - p1[1]) * round_)
        d += (f"M{a[0]:.1f} {a[1]:.1f}" if i == 0 else f" L{a[0]:.1f} {a[1]:.1f}") + f" Q{p1[0]:.1f} {p1[1]:.1f} {b[0]:.1f} {b[1]:.1f}"
    return d + " Z"


def star(u, x, y, R, op=1.0):
    return (f'<defs><radialGradient id="st{u}{int(x)}{int(y)}" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="{STAR}"/><stop offset="1" stop-color="{GOLD}"/></radialGradient></defs>'
            + glow(u, f"sg{int(x)}{int(y)}", x, y, R * 2.6, GOLD, .9 * op) + f'<path d="{star_path(x, y, R)}" fill="url(#st{u}{int(x)}{int(y)})" opacity="{op}"/>')


def sparkle(x, y, s, op=.9):
    return f'<path d="M{x} {y - s} Q{x} {y} {x + s} {y} Q{x} {y} {x} {y + s} Q{x} {y} {x - s} {y} Q{x} {y} {x} {y - s} Z" fill="{STAR}" opacity="{op}"/>'


def charm_body(u, cx=0, cy=30, R=300, bail=True, face=True):
    """The round charm: a night face and a gold bezel lit from the upper left, a small loop at the top."""
    out = [f'<defs><linearGradient id="bz{u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{STAR}"/><stop offset=".35" stop-color="{GOLD}"/><stop offset="1" stop-color="{GOLD_D}"/></linearGradient>'
           f'<radialGradient id="fc{u}" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#2c2457"/><stop offset="1" stop-color="{BG0}"/></radialGradient></defs>']
    if bail:
        out.append(f'<circle cx="{cx}" cy="{cy - R - 34}" r="40" fill="none" stroke="url(#bz{u})" stroke-width="18"/>')
    if face and not FLAT:
        out.append(f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="url(#fc{u})"/>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="url(#bz{u})" stroke-width="30"/>'
               f'<circle cx="{cx}" cy="{cy}" r="{R - 26}" fill="none" stroke="{GOLD}" stroke-width="3" opacity=".45"/>'
               + ("" if FLAT else f'<path d="M{cx - R * .62:.0f} {cy - R * .55:.0f} A{R * .82:.0f} {R * .82:.0f} 0 0 1 {cx + R * .1:.0f} {cy - R * .8:.0f}" fill="none" stroke="#ffffff" stroke-width="7" stroke-linecap="round" opacity=".18"/>'))
    return "".join(out)


def the_charm(u):
    """The pendant itself, one star on its night face."""
    return charm_body(u) + star(u, 0, 40, 130) + sparkle(-150, -90, 22) + sparkle(160, 150, 16, .7) + sparkle(130, -120, 12, .6)


def sent(u):
    """A shooting star arcs in from the upper left and lands in the charm: the story, sent with a tap."""
    cx, cy, R = 70, 90, 250
    f = lambda t: (-400 + (cx + 400) * t, -380 + (cy + 380) * t - 260 * math.sin(math.pi * t) * (1 - t))  # noqa: E731
    ts = [i / 60 * .84 for i in range(61)]
    P = [f(t) for t in ts]
    top, bot = [], []
    for i, (t, (x, y)) in enumerate(zip(ts, P)):
        (ax, ay), (bx, by) = P[max(0, i - 1)], P[min(len(P) - 1, i + 1)]
        L = math.hypot(bx - ax, by - ay) or 1
        nx, ny = -(by - ay) / L, (bx - ax) / L
        w = 1 + 22 * (t / .84) ** 1.4
        top.append((x + nx * w, y + ny * w))
        bot.append((x - nx * w, y - ny * w))
    poly = " ".join(f"{x:.1f},{y:.1f}" for x, y in top + bot[::-1])
    (x0, y0), (x1, y1) = P[0], P[-1]
    trail = [f'<defs><linearGradient id="tr{u}" gradientUnits="userSpaceOnUse" x1="{x0:.0f}" y1="{y0:.0f}" x2="{x1:.0f}" y2="{y1:.0f}"><stop offset="0" stop-color="{GOLD}" stop-opacity="0"/>'
             f'<stop offset=".6" stop-color="{GOLD}" stop-opacity=".55"/><stop offset="1" stop-color="{STAR}"/></linearGradient></defs>'
             f'<polygon points="{poly}" fill="{GOLD if FLAT else f"url(#tr{u})"}"/>']
    return charm_body(u, cx, cy, R) + "".join(trail) + star(u, cx, cy, 104) + sparkle(-260, -180, 18, .7) + sparkle(-120, -300, 12, .5)


def storybook(u):
    """An open book, its pages lit, and a star rising from it."""
    out = [f'<defs><linearGradient id="pg{u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{STAR}"/><stop offset="1" stop-color="{GOLD}"/></linearGradient></defs>']
    out.append(glow(u, "bk", 0, 170, 360, GOLD, .55))
    for s in (-1, 1):
        out.append(f'<path d="M0 290 C{s * 90} 230 {s * 230} 230 {s * 330} 260 L{s * 330} 110 C{s * 230} 80 {s * 90} 80 0 140 Z" fill="url(#pg{u})"/>')
        for k in range(4):
            y = 150 + 30 * k
            out.append(f'<path d="M{s * 40} {y + 8} C{s * 120} {y - 24} {s * 220} {y - 24} {s * 300} {y - 6}" fill="none" stroke="{GOLD_D}" stroke-width="5" stroke-linecap="round" opacity=".45"/>')
    out.append(f'<path d="M0 140 L0 290" stroke="{GOLD_D}" stroke-width="6" opacity=".7"/>')
    trail = "".join(sparkle(x, y, s, o) for x, y, s, o in ((-30, 60, 14, .8), (40, 10, 18, .9), (-10, -50, 12, .7)))
    return "".join(out) + trail + star(u, 20, -190, 120)


def star_pieces(u):
    """A star in three pieces, coming back together on the charm's face, joined in light."""
    cx, cy = 0, 30
    body = charm_body(u)
    R = 165
    d = star_path(cx, cy + 10, R)
    pieces = []
    cuts = [(-15, -30), (60, 120)]
    clips = [
        f"M{cx} {cy - 400} L{cx - 40} {cy + 30} L{cx - 400} {cy - 400} Z",
        f"M{cx} {cy - 400} L{cx - 40} {cy + 30} L{cx + 110} {cy + 400} L{cx + 400} {cy + 400} L{cx + 400} {cy - 400} Z",
        f"M{cx - 400} {cy - 400} L{cx - 40} {cy + 30} L{cx + 110} {cy + 400} L{cx - 400} {cy + 400} Z"]
    offs = [(-10, -10), (12, -4), (-6, 12)]
    out = [glow(u, "pc", cx, cy + 10, R * 2.4, GOLD, .8),
           f'<defs><radialGradient id="ps{u}" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="{STAR}"/><stop offset="1" stop-color="{GOLD}"/></radialGradient></defs>']
    for i, (c, (dx, dy)) in enumerate(zip(clips, offs)):
        out.append(f'<defs><clipPath id="cp{u}{i}"><path d="{c}"/></clipPath></defs><g clip-path="url(#cp{u}{i})" transform="translate({dx} {dy})"><path d="{d}" fill="url(#ps{u})"/></g>')
    out.append("" if FLAT else f'<path d="M{cx + 2} {cy - 180} L{cx - 40} {cy + 30} L{cx + 100} {cy + 200}" fill="none" stroke="{TEAL}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>')
    return body + "".join(out)


OPTIONS = [("charm", "The Charm", the_charm), ("sent", "Sent", sent), ("book", "Storybook", storybook), ("pieces", "Star Pieces", star_pieces)]

MONO = ('<defs><filter id="mono{u}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".30 .59 .11 0 0  .30 .59 .11 0 0  .30 .59 .11 0 0  0 0 0 1 0"/>'
        '<feComponentTransfer><feFuncR type="gamma" exponent=".7"/><feFuncG type="gamma" exponent=".7"/><feFuncB type="gamma" exponent=".7"/></feComponentTransfer></filter></defs>')


def svg(draw, key, variant="default", scale=1.0, size=1024, back=True):
    """variant: default (the night sky), dark (plain near-black ground), tinted (luminance on black), fg (foreground only)."""
    u = f"{key}{variant}{size}"
    inner = draw(u)
    ground = sky(u) if variant == "default" else ("" if variant == "fg" else f'<rect x="-512" y="-512" width="1024" height="1024" fill="{"#000000" if variant == "tinted" else BG0}"/>')
    filt = f' filter="url(#mono{u})"' if variant == "tinted" else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-512 -512 1024 1024" width="{size}" height="{size}">'
            + (MONO.format(u=u) if variant == "tinted" else "") + (ground if back else "")
            + f'<g{filt}><g transform="scale({scale})">{inner}</g></g></svg>')


def png(s, px):
    with tempfile.TemporaryDirectory() as t:
        a, b = Path(t) / "a.svg", Path(t) / "b.png"
        a.write_text(s)
        subprocess.run(["resvg", "-w", str(px), str(a), str(b)], check=True, capture_output=True)
        return b.read_bytes()
