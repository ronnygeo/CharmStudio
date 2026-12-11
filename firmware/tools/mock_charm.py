#!/usr/bin/env python3
"""A stand-in for the charm's update mode (StoryPin/net.cpp), for building and testing the phone apps
without the board.

    python3 tools/mock_charm.py [--port 8080] [--pin 123456] [--store /tmp/charm-fs]

Same routes, same PIN rule, same answers as the firmware. Files land in --store as they would on the
charm's LittleFS; firmware uploads are checked for the ESP32 image magic (0xE9) and then discarded.
It does not do mDNS: point the app at <this Mac's IP>:8080.
"""
import argparse
import json
import os
import shutil
import tempfile
import time
from email.parser import BytesHeaderParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ap = argparse.ArgumentParser()
ap.add_argument("--port", type=int, default=8080)
ap.add_argument("--pin", default="123456")
ap.add_argument("--store", default=os.path.join(tempfile.gettempdir(), "charm-fs"))
ap.add_argument("--total", type=int, default=0x1BE0000, help="bytes the store pretends to have")
a = ap.parse_args()
STORE = Path(a.store)
STORE.mkdir(parents=True, exist_ok=True)


def safe(p):  # net.cpp safePath(): starts with /, no "..", under 40 chars
    return p.startswith("/") and ".." not in p and len(p) < 40


class H(BaseHTTPRequestHandler):
    def _q(self):
        return {k: v[0] for k, v in parse_qs(urlparse(self.path).query).items()}

    def _send(self, code, body, ctype="text/plain"):
        b = body.encode() if isinstance(body, str) else body
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _ok(self):
        return self._q().get("pin") == a.pin

    def _upload(self, body):  # the multipart form's file, or None (by hand: Python 3.13 removed the cgi module)
        mark = b"\r\n--" + (self.headers.get_boundary() or "").encode()
        for part in (b"\r\n" + body).split(mark)[1:-1]:
            head, _, data = part.partition(b"\r\n\r\n")
            if BytesHeaderParser().parsebytes(head.lstrip(b"\r\n")).get_filename() is not None:
                return data
        return None

    def do_GET(self):
        route = urlparse(self.path).path
        if not self._ok():
            return self._send(403, "pin")
        if route == "/info":
            used = sum(((f.stat().st_size + 4095) // 4096) * 4096 for f in STORE.rglob("*") if f.is_file())
            return self._send(200, json.dumps({"built": "mock " + time.strftime("%b %d %Y %H:%M:%S"), "used": used, "total": a.total}),
                              "application/json")
        if route == "/manifest":
            m = STORE / "manifest.txt"
            return self._send(200, m.read_bytes() if m.exists() else b"")
        self._send(404, "story pin")

    def do_POST(self):
        route, q = urlparse(self.path).path, self._q()
        # Read it all before answering, as the charm does: hanging up on unread bytes can lose the answer.
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if not self._ok():
            return self._send(403, "pin")
        if route in ("/file", "/firmware"):
            data = self._upload(body)
            if data is None:
                return self._send(500, "failed")
            if route == "/firmware":
                time.sleep(1)
                return self._send(200 if data[:1] == b"\xe9" else 500, "ok, restarting" if data[:1] == b"\xe9" else "failed")
            p = q.get("path", "")
            if not safe(p):
                return self._send(403, "no")
            dst = STORE / p[1:]
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(data)
            print(f"wrote {p} ({len(data)} B)")
            return self._send(200, "ok")
        if route == "/delete":
            p = q.get("path", "")
            if not safe(p):
                return self._send(403, "no")
            (STORE / p[1:]).unlink(missing_ok=True)
            return self._send(200, "ok")
        if route == "/clock":
            print(f"clock t={q.get('t')} off={q.get('off')}")
            return self._send(200, "ok")
        self._send(404, "story pin")

    def log_message(self, *args):
        pass


print(f"mock charm on :{a.port}, PIN {a.pin}, files in {STORE}")
ThreadingHTTPServer(("0.0.0.0", a.port), H).serve_forever()
