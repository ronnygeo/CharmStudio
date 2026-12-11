"""Build Charm Studio's icons: iOS appiconset, Android adaptive + legacy + Play Store, and standalone SVG sources."""
import io
import json
import shutil
import sys
from pathlib import Path
from PIL import Image, ImageDraw
import charm as C
import charm3 as C3

OUT = Path(sys.argv[1])
IOS = OUT / "apps/ios/Resources/Assets.xcassets/AppIcon.appiconset"
RES = OUT / "apps/android/app/src/main/res"
SRC = OUT / "icon"
SAFE = 66 / 108 / .74              # WHY: the mark spans about 74% of the tile; Android keeps it inside 66 of 108 dp
ICON = next(d for k, _, d in C3.OPTIONS if k == "z130")   # WHY: the pick, 1.3x round two's framing
DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def png(svg, px):
    return Image.open(io.BytesIO(C.png(svg, px))).convert("RGBA")


def save(im, p):
    p.parent.mkdir(parents=True, exist_ok=True)
    im.save(p, optimize=True)


def flat_rgb(im):
    bg = Image.new("RGB", im.size, (0, 0, 0)); bg.paste(im, (0, 0), im); return bg


def cut(im, shape):
    """Mask to a soft-cornered square or a circle, drawn at 4x and scaled down so the edge is smooth."""
    n = im.size[0]
    m = Image.new("L", (n * 4, n * 4), 0)
    box = (0, 0, n * 4 - 1, n * 4 - 1)
    (ImageDraw.Draw(m).ellipse(box, fill=255) if shape == "round" else ImageDraw.Draw(m).rounded_rectangle(box, radius=round(n * 4 * .18), fill=255))
    out = im.copy()
    out.putalpha(m.resize((n, n), Image.LANCZOS))
    return out


def write(p, text):
    p.parent.mkdir(parents=True, exist_ok=True); p.write_text(text)


# sources
svgs = {"charm-studio-icon.svg": C.svg(ICON, "ios"), "charm-studio-icon-dark.svg": C.svg(ICON, "iosd", "dark"),
        "charm-studio-icon-tinted.svg": C.svg(ICON, "iost", "tinted"),
        "android-foreground.svg": C.svg(C3.ANDROID, "afg", "fg", scale=SAFE),
        "android-background.svg": C.svg(lambda u: "", "abg")}
C.FLAT = True
svgs["android-monochrome.svg"] = C.svg(C3.ANDROID, "amono", "fg", scale=SAFE).replace(C.GOLD, "#ffffff").replace(C.VIOLET, "#ffffff")
C.FLAT = False
for n, s in svgs.items():
    write(SRC / n, s)

# iOS
save(flat_rgb(png(svgs["charm-studio-icon.svg"], 1024)), IOS / "AppIcon.png")
save(flat_rgb(png(svgs["charm-studio-icon-dark.svg"], 1024)), IOS / "AppIcon-Dark.png")
save(flat_rgb(png(svgs["charm-studio-icon-tinted.svg"], 1024)), IOS / "AppIcon-Tinted.png")
write(IOS / "Contents.json", json.dumps({"images": [
    {"filename": "AppIcon.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"},
    {"appearances": [{"appearance": "luminosity", "value": "dark"}], "filename": "AppIcon-Dark.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"},
    {"appearances": [{"appearance": "luminosity", "value": "tinted"}], "filename": "AppIcon-Tinted.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"}],
    "info": {"author": "xcode", "version": 1}}, indent=2) + "\n")

# Android adaptive layers, per density (108 dp canvas)
fg_big, bg_big = png(svgs["android-foreground.svg"], 432 * 2), png(svgs["android-background.svg"], 432 * 2)
mono = png(svgs["android-monochrome.svg"], 432 * 2)
a = mono.getchannel("A").point(lambda v: 255 if v > 100 else 0)
mono_w = Image.new("RGBA", mono.size, (255, 255, 255, 0)); mono_w.putalpha(a)
for d, k in DENS.items():
    px = round(108 * k)
    save(fg_big.resize((px, px), Image.LANCZOS), RES / f"mipmap-{d}/ic_launcher_foreground.png")
    save(bg_big.resize((px, px), Image.LANCZOS).convert("RGB"), RES / f"mipmap-{d}/ic_launcher_background.png")
    save(mono_w.resize((px, px), Image.LANCZOS), RES / f"mipmap-{d}/ic_launcher_monochrome.png")
    # legacy launchers (before API 26): 48 dp, the full composition, square with soft corners and round
    lp = round(48 * k)
    full = Image.alpha_composite(bg_big, fg_big).crop((round(864 * 18 / 108), round(864 * 18 / 108), round(864 * 90 / 108), round(864 * 90 / 108)))
    full = full.resize((lp, lp), Image.LANCZOS)
    for name, shape in (("ic_launcher", "square"), ("ic_launcher_round", "round")):
        save(cut(full, shape), RES / f"mipmap-{d}/{name}.png")
XML = ('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
       '    <background android:drawable="@mipmap/ic_launcher_background" />\n    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n'
       '    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />\n</adaptive-icon>\n')
write(RES / "mipmap-anydpi-v26/ic_launcher.xml", XML)
write(RES / "mipmap-anydpi-v26/ic_launcher_round.xml", XML)
save(flat_rgb(png(svgs["charm-studio-icon.svg"], 512)), OUT / "store/play-store-icon-512.png")

# the generator itself, so the open-source repo can rebuild everything
here, tools = Path(__file__).resolve().parent, (SRC / "tools").resolve()
if here != tools:
    tools.mkdir(parents=True, exist_ok=True)
    for f in ("charm.py", "charm2.py", "charm3.py", "build.py"):
        shutil.copy(here / f, tools / f)
write(SRC / "README.md", """# Charm Studio app icon

A baby dragon asleep in a gold charm, its lost spark glowing above it. The charm's own palette: night #0e0b1a / #1a1530,
gold #f0c86e, star white #fff7cf, teal #4fd1b8, soft violet #a89fc9.

- `charm-studio-icon.svg`: the iOS icon (also the Play Store icon). `-dark` and `-tinted` are its iOS appearances.
- `android-background.svg`, `android-foreground.svg`, `android-monochrome.svg`: the adaptive icon's three layers on the
  108 dp canvas; the charm sits inside the 66 dp safe zone. The monochrome layer is a flat silhouette for themed icons.
- `tools/`: the Python that draws them (needs `resvg` and Pillow). `python3 tools/build.py OUT` rebuilds every PNG,
  the iOS `AppIcon.appiconset` and the Android `res/mipmap-*` folders; output is the same on every run.
""")
print("ok")
