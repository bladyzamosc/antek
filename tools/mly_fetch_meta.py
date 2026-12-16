"""Pobiera opisy zdjęć Mapillary (pozycja, kierunek, data, adres miniatury) dla obszaru mapy, kafelkami.

Uzycie: python -I mly_fetch_meta.py <katalog_wyjsciowy>
Token czytany z pliku C:/projects/private/antek/.mapillary-token (nie wypisywany).
"""
import json
import os
import ssl
import sys
import urllib.parse
import urllib.request

TOKEN = open("C:/projects/private/antek/.mapillary-token", encoding="utf-8").read().strip()
FIELDS = "id,captured_at,compass_angle,computed_compass_angle,computed_geometry,is_pano,thumb_1024_url,width,height"
W, S, E, N = 20.925, 52.217, 20.970, 52.237
STEP_LON, STEP_LAT = 0.004, 0.003  # małe kafle, żeby nie przekroczyć limitu 2000 zdjęć na zapytanie


def fetch(bbox):
    q = urllib.parse.urlencode({"access_token": TOKEN, "fields": FIELDS, "bbox": ",".join(f"{v:.5f}" for v in bbox), "limit": 2000})
    ctx = ssl.create_default_context()
    with urllib.request.urlopen("https://graph.mapillary.com/images?" + q, timeout=120, context=ctx) as r:
        return json.load(r)


def main(out):
    os.makedirs(out, exist_ok=True)
    total, full = 0, 0
    lon = W
    while lon < E - 1e-9:
        lat = S
        while lat < N - 1e-9:
            f = os.path.join(out, f"t_{lon:.3f}_{lat:.3f}.json")
            if not os.path.exists(f):
                try:
                    d = fetch((lon, lat, min(lon + STEP_LON, E), min(lat + STEP_LAT, N)))
                except Exception as e:  # noqa: BLE001 - sieć bywa kapryśna, kafel pominiemy i ponowimy przy następnym uruchomieniu
                    print("blad", f, type(e).__name__, str(e)[:120])
                    lat += STEP_LAT
                    continue
                json.dump(d, open(f, "w", encoding="utf-8"))
            d = json.load(open(f, encoding="utf-8"))
            n = len(d.get("data", []))
            total += n
            full += n >= 2000
            lat += STEP_LAT
        lon += STEP_LON
    print("zdjec:", total, "kafli z limitem 2000:", full)


if __name__ == "__main__":
    main(sys.argv[1])
