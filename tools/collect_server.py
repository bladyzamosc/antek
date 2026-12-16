"""Lokalny serwer (tylko 127.0.0.1): serwuje pliki z katalogu i zapisuje wyniki wysłane POST-em na /result."""
import http.server
import sys
import functools

ROOT, PORT, OUT = sys.argv[1], int(sys.argv[2]), sys.argv[3]


class H(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        open(OUT, "wb").write(self.rfile.read(n))
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
        print("ZAPISANO", OUT, n, flush=True)

    def log_message(self, *a):
        pass


http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=ROOT)).serve_forever()
