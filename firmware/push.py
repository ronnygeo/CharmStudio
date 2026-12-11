#!/usr/bin/env python3
"""Send new story files or new firmware to the Story Pin over Wi-Fi.

On the charm: open Settings, tap Update, read the PIN off the screen (direct link: add --host 192.168.4.1). Then:

    ./push.py 123456              story files that changed (and the clock)
    ./push.py 123456 --code       the firmware in build/ (run ./install.sh --code once, or arduino-cli compile)
    ./push.py 123456 --all        both, story first

Only changed files travel: the pin keeps /manifest.txt (path + sha1) from the last push.
--host changes the address (default storypin.local; the pin also shows its IP).
--data <dir> sends that story folder (story.json and its files, e.g. apps/core/cli.mjs output). Default: data/.
"""
import argparse
import hashlib
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
FIRMWARE = HERE / "build" / "StoryPin.ino.bin"

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("pin")
ap.add_argument("--code", action="store_true")
ap.add_argument("--all", action="store_true")
ap.add_argument("--host", default="storypin.local")
ap.add_argument("--data")
a = ap.parse_args()
DATA = Path(a.data).resolve() if a.data else HERE / "data"
BASE = f"http://{a.host}"


def url(route, **q):
    return f"{BASE}{route}?" + urllib.parse.urlencode({**q, "pin": a.pin})


def get(route):
    with urllib.request.urlopen(url(route), timeout=15) as r:
        return r.read().decode()


def post(route, **q):
    urllib.request.urlopen(urllib.request.Request(url(route, **q), data=b"", method="POST"), timeout=15).read()


def upload(route, file, **q):
    # curl streams the file as multipart; --fail turns a 403/500 into a non-zero exit.
    r = subprocess.run(["curl", "-sS", "--fail", "-m", "600", "-F", f"f=@{file}", url(route, **q)], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"sending {file.name} failed: {r.stderr.strip() or r.stdout.strip()}")


try:
    print("pin:", get("/info"))
except Exception as e:  # wrong PIN, not in update mode, or not on this Wi-Fi
    sys.exit(f"Can't reach the pin at {BASE} ({e}). Is Update open on its screen, and is the PIN right?")

if not a.code or a.all:
    local = {"/" + p.relative_to(DATA).as_posix(): hashlib.sha1(p.read_bytes()).hexdigest()
             for p in sorted(DATA.rglob("*")) if p.is_file() and not p.name.startswith(".") and p.name != "manifest.txt"}
    if not local or not (DATA / "story.json").exists():
        sys.exit(f"{DATA} has no story: build one (node ../apps/core/cli.mjs build <story.md> --out data) or pass --data")
    there = dict(line.split(" ", 1) for line in get("/manifest").splitlines() if " " in line)
    send = [p for p, h in local.items() if there.get(p) != h]
    gone = [p for p in there if p not in local]
    print(f"story: {len(send)} to send, {len(gone)} to remove, {len(local) - len(send)} already there")
    for p in gone:
        post("/delete", path=p)
    for i, p in enumerate(send, 1):
        print(f"  {i}/{len(send)} {p}")
        upload("/file", DATA / p[1:], path=p)
    manifest = HERE / "build" / "manifest.txt"
    manifest.parent.mkdir(exist_ok=True)
    manifest.write_text("".join(f"{p} {h}\n" for p, h in local.items()))
    upload("/file", manifest, path="/manifest.txt")   # last, so a broken push is retried in full next time
    post("/clock", t=int(time.time()), off=time.localtime().tm_gmtoff)
    print("story sent, clock set")

if a.code or a.all:
    if not FIRMWARE.exists():
        sys.exit("no build/StoryPin.ino.bin: build first (./install.sh --code builds and flashes over USB)")
    print(f"firmware: {FIRMWARE.stat().st_size // 1024} KB")
    upload("/firmware", FIRMWARE)
    print("firmware sent; the pin restarts into it")
