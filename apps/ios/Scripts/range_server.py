#!/usr/bin/env python3
"""Test server for the voice downloader: serves one file at /blob with HTTP Range, logs each Range header.
    range_server.py <file> <port> <log>"""
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

path, port, log = sys.argv[1], int(sys.argv[2]), sys.argv[3]
data = open(path, "rb").read()


class H(BaseHTTPRequestHandler):
    def do_GET(self):
        rng = self.headers.get("Range")
        open(log, "a").write(f"range: {rng}\n")
        if rng and rng.startswith("bytes="):
            start = int(rng[6:].split("-")[0])
            body = data[start:]
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {start}-{len(data) - 1}/{len(data)}")
        else:
            body = data
            self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
