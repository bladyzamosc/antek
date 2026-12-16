"""Tory i przystanki tramwajowe z OSM (osm-data/trams.json) -> prototyp/tram-data.js (window.TRAMS), współrzędne mapy jak w build_map.py."""
import json
import math
import sys

ORIGIN_LAT, ORIGIN_LON = 52.2230676, 20.9387141
M_LON = 111_320.0 * math.cos(math.radians(ORIGIN_LAT))
M_LAT = 111_132.0


def xy(lat, lon):
    return [round((lon - ORIGIN_LON) * M_LON, 1), round((lat - ORIGIN_LAT) * M_LAT, 1)]


src, dst = sys.argv[1], sys.argv[2]
el = json.load(open(src, encoding="utf-8"))["elements"]
tracks = [[xy(g["lat"], g["lon"]) for g in e["geometry"]] for e in el if e["type"] == "way" and e.get("geometry")]
stops = [{"n": e.get("tags", {}).get("name", ""), "x": xy(e["lat"], e["lon"])[0], "y": xy(e["lat"], e["lon"])[1]} for e in el if e["type"] == "node"]
with open(dst, "w", encoding="utf-8") as f:
    f.write("// Wygenerowane z OpenStreetMap (c) OpenStreetMap contributors, ODbL - tools/build_trams.py\n")
    f.write("window.TRAMS = " + json.dumps({"tracks": tracks, "stops": stops}, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(tracks), "torów", len(stops), "przystanków")
