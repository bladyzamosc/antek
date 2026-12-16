"""Dla każdego budynku wybiera zdjęcia Mapillary, na których widać jego elewację, i wylicza fragment zdjęcia do odczytu koloru.

Uzycie: python -I mly_select.py <map-data.js> <katalog_meta> <jobs.json>
Założenia kamery (brak kalibracji w danych): poziomy kąt widzenia 70°, wysokość 2 m, aparat poziomo.
"""
import glob
import json
import math
import sys
from collections import defaultdict
from datetime import datetime, timezone

ORIGIN_LAT, ORIGIN_LON = 52.2230676, 20.9387141  # jak w build_map.py
M_LAT = 111_132.0
M_LON = 111_320.0 * math.cos(math.radians(ORIGIN_LAT))
HFOV = math.radians(85)  # przeważają szerokokątne kamery samochodowe
CAM_H = 2.0
STYLE_OK = {"apartments", "residential", "office", "retail", "commercial", "school", "kindergarten", "university",
            "college", "public", "hotel", "yes", "civic", "hospital", "supermarket", "dormitory"}
NOW = datetime(2026, 12, 15, tzinfo=timezone.utc)


def local(lat, lon):
    return ((lon - ORIGIN_LON) * M_LON, (lat - ORIGIN_LAT) * M_LAT)


def inside(P, x, y):
    c = False
    j = len(P) - 1
    for i in range(len(P)):
        if (P[i][1] > y) != (P[j][1] > y) and x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]:
            c = not c
        j = i
    return c


def ang_diff(a, b):
    return (a - b + 180) % 360 - 180


def main(map_js, meta_dir, out, skip_json=None):
    s = open(map_js, encoding="utf-8").read()
    data = json.loads(s[s.index("=") + 1:].rstrip().rstrip(";"))
    photos = []
    seen = set()
    for f in glob.glob(meta_dir + "/*.json"):
        for p in json.load(open(f, encoding="utf-8")).get("data", []):
            if p["id"] in seen or p.get("is_pano") or not p.get("thumb_1024_url") or "computed_geometry" not in p:
                continue
            seen.add(p["id"])
            age = (NOW - datetime.fromtimestamp(p["captured_at"] / 1000, tz=timezone.utc)).days / 365
            if age > (8 if skip_json else 6):
                continue
            lon, lat = p["computed_geometry"]["coordinates"]
            x, y = local(lat, lon)
            comp = p.get("computed_compass_angle", p.get("compass_angle"))
            if comp is None:
                continue
            photos.append({"id": p["id"], "x": x, "y": y, "c": comp, "age": age, "url": p["thumb_1024_url"],
                           "w": p.get("width") or 4, "h": p.get("height") or 3})
    grid = defaultdict(list)
    for i, p in enumerate(photos):
        grid[(int(p["x"] // 25), int(p["y"] // 25))].append(i)
    print("zdjec (nie-pano, do 6 lat):", len(photos))

    skip = set(json.load(open(skip_json)).keys()) if skip_json else set()
    jobs = []
    for b in data["buildings"]:
        if b.get("t") not in STYLE_OK or b["h"] < 5 or str(b.get("id")) in skip:
            continue
        P = b["p"]
        cands = []
        for i in range(len(P)):
            a, c = P[i], P[(i + 1) % len(P)]
            dx, dy = c[0] - a[0], c[1] - a[1]
            l = math.hypot(dx, dy)
            if l < 6:
                continue
            nx, ny = -dy / l, dx / l
            mx, my = (a[0] + c[0]) / 2, (a[1] + c[1]) / 2
            if inside(P, mx + nx * 0.3, my + ny * 0.3):
                nx, ny = -nx, -ny
            gx, gy = int(mx // 25), int(my // 25)
            for ix in range(gx - 3, gx + 4):
                for iy in range(gy - 3, gy + 4):
                    for pi in grid.get((ix, iy), []):
                        p = photos[pi]
                        vx, vy = p["x"] - mx, p["y"] - my
                        dist = math.hypot(vx, vy)
                        if not 6 <= dist <= 60 or (vx * nx + vy * ny) < 2:
                            continue
                        bearing = math.degrees(math.atan2(mx - p["x"], my - p["y"])) % 360
                        diff = ang_diff(bearing, p["c"])
                        if abs(diff) > 31:
                            continue
                        perp = 1 - (-(vx * nx + vy * ny) / dist) * -1  # 0 = na wprost
                        score = abs(diff) / 25 + abs(dist - 20) / 30 + p["age"] * 0.25 + perp * 0.8
                        cands.append((score, i, pi, dist, diff, l))
        if not cands:
            continue
        cands.sort()
        used_photos = set()
        for score, wi, pi, dist, diff, l in cands:
            if pi in used_photos:
                continue
            used_photos.add(pi)
            p = photos[pi]
            vfov = HFOV * p["h"] / p["w"]
            half = min(math.atan((l / 2) / dist), math.radians(12)) * 0.7
            cx = 0.5 + math.radians(diff) / HFOV
            x0, x1 = cx - half / HFOV, cx + half / HFOV
            def yv(hm):
                return 0.5 - math.atan((hm - CAM_H) / dist) / vfov
            top = min(b["h"] - 1.5, 10.0)
            patch = [max(0.02, x0), max(0.02, yv(top)), min(0.98, x1), min(0.98, yv(3.5))]
            ground = [max(0.02, x0), max(0.02, yv(2.8)), min(0.98, x1), min(0.98, yv(0.9))]
            if patch[2] - patch[0] < 0.03 or patch[3] - patch[1] < 0.03:
                continue
            jobs.append({"bid": b["id"], "wall": wi, "photo": p["id"], "url": p["url"], "patch": [round(v, 4) for v in patch],
                         "ground": [round(v, 4) for v in ground], "dist": round(dist, 1), "age": round(p["age"], 1)})
            if len(used_photos) >= 2:
                break
    json.dump(jobs, open(out, "w", encoding="utf-8"))
    print("zadan:", len(jobs), "budynkow ze zdjeciem:", len({j["bid"] for j in jobs}))


if __name__ == "__main__":
    main(*sys.argv[1:5])
