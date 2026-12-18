"""Serwer narzędzia do poprawiania kolorów (tylko 127.0.0.1).
Serwuje katalog prototyp; POST /notes zapisuje uwagi do mapy (map_notes.json); POST /save zapisuje ręczne poprawki i składa facades.json = automat + poprawki (poprawki wygrywają)."""
import functools
import http.server
import json
import os
import sys

ROOT = sys.argv[1]
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8091
AUTO, MANUAL, OUT = (os.path.join(ROOT, n) for n in ("facades_auto.json", "facades_manual.json", "facades.json"))
NOTES = os.path.join(ROOT, "map_notes.json")


def merge():
    auto = json.load(open(AUTO)) if os.path.exists(AUTO) else {}
    man = json.load(open(MANUAL)) if os.path.exists(MANUAL) else {}
    out = dict(auto)
    for k, v in man.items():
        if v is None or v.get("skip"):
            out.pop(k, None)          # "pomiń" = kolor domyślny osiedla
        else:
            out[k] = {**out.get(k, {}), **v}
    json.dump(out, open(OUT, "w"), indent=0)
    return len(out)


class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):  # bez cache: po zmianie kodu przeglądarka zawsze bierze nową wersję
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if self.path.startswith("/notes"):  # uwagi do mapy z mapnotes.html
            json.dump(json.loads(body), open(NOTES, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
            self.send_response(200); self.end_headers(); self.wfile.write(b'{"ok":true}')
            return
        json.dump(json.loads(body), open(MANUAL, "w"), indent=0)
        n = merge()
        self.send_response(200); self.end_headers(); self.wfile.write(json.dumps({"ok": True, "total": n}).encode())

    def log_message(self, *a):
        pass


merge()
http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=ROOT)).serve_forever()
