"""Charm Studio, round two: The Charm, made a real object with a story on its face. Builds on charm.py's palette and star."""
import math
import charm as C
from charm import BG0, BG1, GOLD, GOLD_D, STAR, TEAL, VIOLET, glow, lcg, sparkle, star, star_path

CX, CY, R = 0, 40, 290


def jewel(u, cord=True):
    """The charm as an object: a cord rising from the loop, a bevelled bezel lit from the upper left, an engraved inner
    edge of tiny stars, and glass over the face."""
    flat = C.FLAT
    out = [f'<defs><linearGradient id="bz{u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{STAR}"/><stop offset=".3" stop-color="{GOLD}"/><stop offset=".75" stop-color="{GOLD_D}"/><stop offset="1" stop-color="#7a5524"/></linearGradient>'
           f'<linearGradient id="bi{u}" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="{STAR}"/><stop offset=".4" stop-color="{GOLD}"/><stop offset="1" stop-color="#7a5524"/></linearGradient></defs>']
    if cord:
        out.append(f'<path d="M{CX - 4} {CY - R - 70} C{CX - 30} {CY - R - 170} {CX - 120} {CY - R - 230} {CX - 150} -560" fill="none" stroke="{VIOLET}" stroke-width="10" stroke-linecap="round" opacity="{1 if flat else .8}"/>'
                   f'<path d="M{CX + 4} {CY - R - 70} C{CX + 30} {CY - R - 170} {CX + 120} {CY - R - 230} {CX + 150} -560" fill="none" stroke="{VIOLET}" stroke-width="10" stroke-linecap="round" opacity="{1 if flat else .8}"/>')
    out.append(f'<circle cx="{CX}" cy="{CY - R - 40}" r="34" fill="none" stroke="url(#bz{u})" stroke-width="16"/>'
               f'<rect x="{CX - 22}" y="{CY - R - 16}" width="44" height="30" rx="8" fill="url(#bz{u})"/>')
    return "".join(out)


def bezel(u):
    flat = C.FLAT
    out = [f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="url(#bz{u})" stroke-width="34"/>']
    if not flat:
        out.append(f'<circle cx="{CX}" cy="{CY}" r="{R - 19}" fill="none" stroke="url(#bi{u})" stroke-width="6"/>')
        for i in range(24):
            a = 2 * math.pi * i / 24
            x, y = CX + (R - 34) * math.cos(a), CY + (R - 34) * math.sin(a)
            out.append(sparkle(round(x), round(y), 5 if i % 2 else 8, .55))
        out.append(f'<path d="M{CX - R * .7:.0f} {CY - R * .38:.0f} A{R * .86:.0f} {R * .86:.0f} 0 0 1 {CX - R * .05:.0f} {CY - R * .84:.0f}" fill="none" stroke="#ffffff" stroke-width="10" stroke-linecap="round" opacity=".22"/>'
                   f'<path d="M{CX - R * .55:.0f} {CY - R * .2:.0f} A{R * .66:.0f} {R * .66:.0f} 0 0 1 {CX - R * .2:.0f} {CY - R * .6:.0f}" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity=".12"/>')
    return "".join(out)


def face(u, inner):
    """Clip the scene to the face; the face's own night under it."""
    if C.FLAT:
        return f'<defs><clipPath id="fc{u}"><circle cx="{CX}" cy="{CY}" r="{R - 14}"/></clipPath></defs><g clip-path="url(#fc{u})">{inner}</g>'
    return (f'<defs><radialGradient id="fg{u}" cx="45%" cy="35%" r="80%"><stop offset="0" stop-color="#33296a"/><stop offset=".6" stop-color="{BG1}"/><stop offset="1" stop-color="{BG0}"/></radialGradient>'
            f'<clipPath id="fc{u}"><circle cx="{CX}" cy="{CY}" r="{R - 14}"/></clipPath></defs>'
            f'<g clip-path="url(#fc{u})"><circle cx="{CX}" cy="{CY}" r="{R}" fill="url(#fg{u})"/>{inner}</g>')


def tiny_stars(seed, n, r_max):
    g = lcg(seed)
    out = []
    for _ in range(n):
        a, rr = next(g) * 6.283, r_max * math.sqrt(next(g))
        out.append(f'<circle cx="{CX + rr * math.cos(a):.0f}" cy="{CY + rr * math.sin(a):.0f}" r="{1.5 + 3 * next(g) ** 3:.1f}" fill="{STAR}" opacity="{.25 + .6 * next(g):.2f}"/>')
    return "".join(out)


def window(u):
    """A deep little sky inside the charm: an aurora of teal and violet, one star, and its light spilling past the bezel
    with stardust drifting up and out."""
    inner = ""
    if not C.FLAT:
        inner += (f'<defs><linearGradient id="au{u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{TEAL}" stop-opacity="0"/><stop offset=".45" stop-color="{TEAL}" stop-opacity=".55"/>'
                  f'<stop offset="1" stop-color="{VIOLET}" stop-opacity="0"/></linearGradient><filter id="ab{u}" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="16"/></filter></defs>'
                  f'<path d="M{CX - 300} {CY + 30} C{CX - 160} {CY - 120} {CX + 40} {CY + 60} {CX + 300} {CY - 110}" stroke="url(#au{u})" stroke-width="70" fill="none" filter="url(#ab{u})"/>'
                  + tiny_stars(9, 40, R - 30))
    inner += star(u, CX + 10, CY + 10, 112)
    dust = "" if C.FLAT else "".join(sparkle(x, y, s, o) for x, y, s, o in ((210, -200, 20, .9), (280, -290, 14, .7), (330, -380, 10, .55), (170, -330, 9, .5), (390, -260, 8, .45)))
    spill = "" if C.FLAT else glow(u, "sp", CX, CY, R * 1.55, GOLD, .45)
    return spill + jewel(u) + face(u, inner) + bezel(u) + dust


def dragon(u, x0=CX, y0=CY + 40, s=1.0):
    """A baby dragon curled asleep: a thick curl of body tapering to its tail, a round head with a snout and two nubs of
    horn, a small folded wing, a closed eye. Drawn in gold."""
    fill = GOLD if C.FLAT else f"url(#dg{u})"
    defs = "" if C.FLAT else (f'<defs><linearGradient id="dg{u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{STAR}"/><stop offset=".5" stop-color="{GOLD}"/>'
                              f'<stop offset="1" stop-color="{GOLD_D}"/></linearGradient></defs>')
    pts = []
    for i in range(80):
        t = i / 79
        a = math.radians(205 + 300 * t)
        r = (118 - 40 * t ** 1.4) * s
        w = (64 - 56 * t ** 1.2) * s
        pts.append((x0 + r * math.cos(a), y0 + r * math.sin(a) * .82, w))
    out = [defs]
    for (xa, ya, wa), (xb, yb, wb) in zip(pts, pts[1:]):
        out.append(f'<line x1="{xa:.1f}" y1="{ya:.1f}" x2="{xb:.1f}" y2="{yb:.1f}" stroke="{fill}" stroke-width="{wa:.1f}" stroke-linecap="round"/>')
    (ax, ay, _), (bx, by, _) = pts[-2], pts[-1]
    L = math.hypot(bx - ax, by - ay) or 1
    ux, uy = (bx - ax) / L, (by - ay) / L
    out.append(f'<path d="M{bx - uy * 16 * s:.1f} {by + ux * 16 * s:.1f} L{bx + ux * 34 * s:.1f} {by + uy * 34 * s:.1f} L{bx + uy * 16 * s:.1f} {by - ux * 16 * s:.1f} Q{bx + ux * 6 * s:.1f} {by + uy * 6 * s:.1f} {bx - uy * 16 * s:.1f} {by + ux * 16 * s:.1f} Z" fill="{fill}"/>')
    hx, hy = pts[0][0] - 6 * s, pts[0][1] - 30 * s
    out.append(f'<ellipse cx="{hx:.0f}" cy="{hy:.0f}" rx="{58 * s:.0f}" ry="{48 * s:.0f}" fill="{fill}"/>'
               f'<ellipse cx="{hx + 52 * s:.0f}" cy="{hy + 14 * s:.0f}" rx="{36 * s:.0f}" ry="{24 * s:.0f}" fill="{fill}"/>'
               f'<path d="M{hx - 30 * s:.0f} {hy - 34 * s:.0f} L{hx - 50 * s:.0f} {hy - 78 * s:.0f} L{hx - 8 * s:.0f} {hy - 44 * s:.0f} Z" fill="{fill}"/>'
               f'<path d="M{hx + 4 * s:.0f} {hy - 44 * s:.0f} L{hx + 6 * s:.0f} {hy - 88 * s:.0f} L{hx + 28 * s:.0f} {hy - 42 * s:.0f} Z" fill="{fill}"/>')
    wx, wy = x0 + 30 * s, y0 - 70 * s
    out.append(f'<path d="M{wx - 40 * s:.0f} {wy + 30 * s:.0f} Q{wx + 10 * s:.0f} {wy - 70 * s:.0f} {wx + 80 * s:.0f} {wy - 40 * s:.0f} Q{wx + 50 * s:.0f} {wy - 10 * s:.0f} {wx + 60 * s:.0f} {wy + 20 * s:.0f} Q{wx + 20 * s:.0f} {wy + 5 * s:.0f} {wx - 40 * s:.0f} {wy + 30 * s:.0f} Z" fill="{fill}"/>')
    if not C.FLAT:
        out.append(f'<path d="M{wx - 30 * s:.0f} {wy + 24 * s:.0f} Q{wx + 20 * s:.0f} {wy - 30 * s:.0f} {wx + 72 * s:.0f} {wy - 36 * s:.0f}" fill="none" stroke="{GOLD_D}" stroke-width="{4 * s:.1f}" opacity=".7"/>'
                   f'<path d="M{hx + 6 * s:.0f} {hy - 2 * s:.0f} q{12 * s:.0f} {10 * s:.0f} {24 * s:.0f} 0" fill="none" stroke="#5a3b16" stroke-width="{5 * s:.1f}" stroke-linecap="round"/>')
    return "".join(out)


def sleeping_dragon(u):
    """A baby dragon curled asleep on the charm's face, its lost spark glowing just above it."""
    inner = ("" if C.FLAT else tiny_stars(5, 30, R - 30)) + dragon(u, CX - 10, CY + 55, 1.08)
    sp = "" if C.FLAT else glow(u, "ds", CX + 90, CY - 150, 120, GOLD, .9)
    spark = f'<path d="{star_path(CX + 90, CY - 150, 46)}" fill="{STAR}"/>'
    return jewel(u) + face(u, inner + sp + spark) + bezel(u)


def storybook_night(u):
    """A story about to begin: rolling hills, a small tower with one lit window, a star above."""
    hills, tower = BG0 if not C.FLAT else GOLD, "#120e24" if not C.FLAT else GOLD
    inner = "" if C.FLAT else tiny_stars(13, 36, R - 30) + glow(u, "hz", CX, CY + 160, 260, VIOLET, .35)
    inner += star(u, CX - 90, CY - 110, 74)
    inner += (f'<path d="M{CX - 320} {CY + 150} Q{CX - 150} {CY + 60} {CX + 20} {CY + 140} Q{CX + 170} {CY + 210} {CX + 320} {CY + 110} L{CX + 320} {CY + 340} L{CX - 320} {CY + 340} Z" fill="{"#2a2150" if not C.FLAT else GOLD}"/>'
              f'<path d="M{CX - 320} {CY + 210} Q{CX - 120} {CY + 150} {CX + 80} {CY + 220} Q{CX + 220} {CY + 260} {CX + 320} {CY + 200} L{CX + 320} {CY + 340} L{CX - 320} {CY + 340} Z" fill="{hills}"/>')
    tx, ty = CX + 120, CY + 150
    inner += (f'<rect x="{tx - 32}" y="{ty - 150}" width="64" height="170" fill="{tower}"/>'
              f'<path d="M{tx - 46} {ty - 148} L{tx} {ty - 240} L{tx + 46} {ty - 148} Z" fill="{tower}"/>'
              f'<rect x="{tx - 40}" y="{ty - 160}" width="80" height="16" fill="{tower}"/>')
    if not C.FLAT:
        inner += glow(u, "tw", tx, ty - 90, 70, GOLD, .9) + f'<path d="M{tx - 10} {ty - 76} L{tx - 10} {ty - 100} Q{tx} {ty - 114} {tx + 10} {ty - 100} L{tx + 10} {ty - 76} Z" fill="{GOLD}"/>'
    return jewel(u) + face(u, inner) + bezel(u)


OPTIONS = [("window", "Glowing Window", window), ("dragon", "Sleeping Dragon", sleeping_dragon), ("night", "Storybook Night", storybook_night),
           ("charm", "The Charm (round one)", C.the_charm)]
