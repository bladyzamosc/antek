"""Konwertuje dane OSM (Overpass JSON, 'out tags geom') na plik map-data.js dla gry.

Uzycie: python -I build_map.py <area.json> <extra.json> <map-data.js> [bdot_missing.json]
Uklad wspolrzednych: metry od domu (Jana Kazimierza 50), e = wschod, n = polnoc.
"""
import json
import math
import sys

ORIGIN_LAT, ORIGIN_LON = 52.2230676, 20.9387141  # blok Jana Kazimierza 50
M_PER_DEG_LAT = 111_132.0
M_PER_DEG_LON = 111_320.0 * math.cos(math.radians(ORIGIN_LAT))

ROAD_WIDTH = {
    "primary": 14, "primary_link": 8, "secondary": 12, "secondary_link": 8, "tertiary": 10, "tertiary_link": 7,
    "unclassified": 7, "residential": 7, "living_street": 6, "service": 4.5,
}
PATH_TYPES = {"footway", "path", "cycleway", "pedestrian", "steps", "track", "platform"}

AREA_KIND = {
    ("landuse", "grass"): "grass", ("landuse", "flowerbed"): "flower",
    ("landuse", "recreation_ground"): "grass", ("landuse", "cemetery"): "grass",
    ("landuse", "allotments"): "grass", ("landuse", "farmland"): "grass",
    ("landuse", "forest"): "wood", ("landuse", "railway"): "rail",
    ("landuse", "construction"): "dirt", ("landuse", "brownfield"): "dirt",
    ("leisure", "garden"): "grass", ("leisure", "park"): "grass",
    ("leisure", "playground"): "playground", ("leisure", "pitch"): "pitch",
    ("leisure", "dog_park"): "grass",
    ("natural", "wood"): "wood", ("natural", "scrub"): "wood",
    ("natural", "grassland"): "grass", ("natural", "sand"): "sand",
    ("natural", "water"): "water", ("amenity", "parking"): "parking",
}

# rodzaj miejsca -> (kategoria w grze, podpis domyslny)
POI_KIND = {
    ("amenity", "kindergarten"): ("przedszkole", "Przedszkole"),
    ("amenity", "pharmacy"): ("apteka", "Apteka"),
    ("shop", "supermarket"): ("sklep", "Sklep"),
    ("shop", "convenience"): ("sklep", "Sklep"),
    ("shop", "bakery"): ("piekarnia", "Piekarnia"),
    ("leisure", "fitness_centre"): ("silownia", "Siłownia"),
    ("amenity", "ice_cream"): ("lody", "Lody"),
    ("amenity", "fuel"): ("stacja", "Stacja paliw"),
    ("amenity", "charging_station"): ("ladowarka", "Ładowarka"),
    ("leisure", "playground"): ("plac", "Plac zabaw"),
    ("amenity", "car_wash"): ("myjnia", "Myjnia"),
    ("amenity", "school"): ("szkola", "Szkoła"),
    ("amenity", "doctors"): ("lekarz", "Lekarz"),
    ("amenity", "clinic"): ("lekarz", "Przychodnia"),
    ("amenity", "veterinary"): ("weterynarz", "Weterynarz"),
    ("amenity", "post_office"): ("poczta", "Poczta"),
    ("amenity", "cafe"): ("kawiarnia", "Kawiarnia"),
}


def to_local(lat, lon):
    return [round((lon - ORIGIN_LON) * M_PER_DEG_LON, 1), round((lat - ORIGIN_LAT) * M_PER_DEG_LAT, 1)]


def line(geom):
    return [to_local(p["lat"], p["lon"]) for p in geom]


def closed_ring(pts):
    if len(pts) >= 2 and pts[0] == pts[-1]:
        pts = pts[:-1]
    return pts if len(pts) >= 3 else None


def centroid(pts):
    n = len(pts)
    return [round(sum(p[0] for p in pts) / n, 1), round(sum(p[1] for p in pts) / n, 1)]


# rodzaj drzewa -> archetyp kształtu w grze (gatunki z inwentaryzacji Warszawy w OSM)
TREE_GENUS = {
    "Acer": 0, "Fraxinus": 1, "Tilia": 2, "Thuja": 3, "Juniperus": 3, "Taxus": 3, "Chamaecyparis": 3,
    "Quercus": 4, "Betula": 5, "Malus": 6, "Prunus": 6, "Pyrus": 6, "Sorbus": 6, "Crataegus": 6,
    "Populus": 7, "Picea": 8, "Pinus": 8, "Abies": 8, "Larix": 8, "Ulmus": 9, "Celtis": 9, "Aesculus": 11,
    "Robinia": 1, "Gleditsia": 1, "Platanus": 2, "Carpinus": 2, "Salix": 9,
}


def tree_kind(t):
    sp = t.get("species") or t.get("taxon") or t.get("genus") or ""
    genus = sp.split(" ")[0] if sp else ""
    if genus == "Acer" and ("saccharinum" in sp or "negundo" in sp):
        return 10
    if genus == "Malus" and "purpurea" in sp:
        return 12
    if genus in TREE_GENUS:
        return TREE_GENUS[genus]
    if t.get("leaf_type") == "needleleaved":
        return 8
    return -1  # nieznany - gra losuje spośród pospolitych


def building_height(t):
    try:
        if "height" in t:
            return max(3.0, float(t["height"].split()[0]))
        if "building:levels" in t:
            return max(1, float(t["building:levels"])) * 3.0 + 1.0
    except ValueError:
        pass
    return {"garage": 3, "garages": 3, "shed": 3, "house": 7}.get(t.get("building"), 10)


BRAND_SKIP_SHOPS = {"vacant", None}


def main(src, extra, dst):
    elements = json.load(open(src, encoding="utf-8"))["elements"]
    extra_el = json.load(open(extra, encoding="utf-8"))["elements"]
    roads, paths, rails, buildings, areas, trees, pois = [], [], [], [], [], [], []
    seen_poi = set()

    for e in elements:
        t = e.get("tags", {})
        if e["type"] == "way" and "geometry" in e:
            pts = line(e["geometry"])
            hw = t.get("highway")
            if hw in ROAD_WIDTH:
                w = ROAD_WIDTH[hw]
                try:  # szerokość jezdni z liczby pasów (3,25 m na pas), jeśli podana
                    if "lanes" in t and hw not in ("service", "living_street"):
                        w = max(5.5, int(t["lanes"].split(";")[0]) * 3.25 + 0.5)
                except ValueError:
                    pass
                r = {"w": round(w, 1), "p": pts}
                try:
                    if "lanes" in t:
                        r["ln"] = int(t["lanes"].split(";")[0])
                    if "lanes:forward" in t:
                        r["lf"] = int(t["lanes:forward"])
                except ValueError:
                    pass
                if t.get("oneway") == "yes":
                    r["one"] = 1
                roads.append(r)
                continue
            if hw in PATH_TYPES:
                # typ nawierzchni: c = droga rowerowa (czerwona), f = chodnik (szara kostka), p = alejka w parku/ścieżka, s = schody
                if hw == "cycleway" or (hw == "path" and t.get("bicycle") == "designated" and t.get("foot") != "designated"):
                    kind = "c"
                elif hw == "steps":
                    kind = "s"
                elif hw in ("path", "track") or t.get("surface") in ("gravel", "fine_gravel", "dirt", "ground", "compacted"):
                    kind = "p"
                else:
                    kind = "f"
                paths.append({"k": kind, "p": pts})
                continue
            if t.get("railway") == "rail":
                rails.append(pts)
                continue
            if "building" in t:
                ring = closed_ring(pts)
                if ring:
                    b = {"h": round(building_height(t), 1), "p": ring, "t": t.get("building", "yes"), "id": e["id"]}
                    if "building:levels" in t:
                        try:
                            b["l"] = int(float(t["building:levels"]))
                        except ValueError:
                            pass
                    if "building:colour" in t:
                        b["c"] = t["building:colour"]
                    if t.get("addr:street") == "Jana Kazimierza" and t.get("addr:housenumber") == "50":
                        b["home"] = 1
                    buildings.append(b)
            for (k, v), kind in AREA_KIND.items():
                if t.get(k) == v:
                    ring = closed_ring(pts)
                    if ring:
                        areas.append({"k": kind, "p": ring})
                    break
            pos = centroid(pts) if pts else None
        elif e["type"] == "node":
            if t.get("natural") == "tree":
                trees.append(to_local(e["lat"], e["lon"]) + [tree_kind(t)])
                continue
            pos = to_local(e["lat"], e["lon"])
        else:
            continue

        for (k, v), (cat, label) in POI_KIND.items():
            if t.get(k) == v and pos:
                name = t.get("name") or label
                key = (cat, name, round(pos[0] / 30), round(pos[1] / 30))
                if key in seen_poi:
                    break
                seen_poi.add(key)
                pois.append({"c": cat, "n": name, "x": pos[0], "y": pos[1]})
                break

    crossings, stops, gates, lamps, signals, barriers, lockers, signs = [], [], [], [], [], [], [], []
    seen_sign = set()
    for e in extra_el:
        t = e.get("tags", {})
        if e["type"] == "way":
            b = t.get("barrier")
            if b in ("fence", "wall", "hedge", "retaining_wall") and "geometry" in e:
                barriers.append({"k": b, "p": line(e["geometry"])})
            continue
        pos = to_local(e["lat"], e["lon"])
        hw, bar = t.get("highway"), t.get("barrier")
        if hw == "crossing":
            crossings.append(pos)
        elif hw == "bus_stop":
            stops.append({"n": t.get("name", "Przystanek"), "x": pos[0], "y": pos[1]})
        elif hw == "street_lamp":
            lamps.append(pos)
        elif hw == "traffic_signals":
            signals.append(pos)
        elif bar == "lift_gate":
            gates.append(pos)
        elif t.get("amenity") == "parcel_locker":
            lockers.append({"b": t.get("brand", ""), "x": pos[0], "y": pos[1]})
        name = t.get("name")
        kind = t.get("shop") or t.get("amenity")
        if name and kind and t.get("shop") not in BRAND_SKIP_SHOPS | {"vacant"} or (name and t.get("amenity") in (
                "pharmacy", "restaurant", "cafe", "fast_food", "post_office", "kindergarten", "clinic",
                "doctors", "dentist", "veterinary", "ice_cream", "bank", "pub", "fuel", "car_wash")):
            key = (name, round(pos[0]), round(pos[1]))
            if key not in seen_sign:
                seen_sign.add(key)
                sg = {"n": name, "b": t.get("brand", ""), "k": kind, "x": pos[0], "y": pos[1]}
                if t.get("brand:wikidata"):
                    sg["q"] = t["brand:wikidata"]
                signs.append(sg)

    # młode, mniejsze drzewa przy ul. Jana Kazimierza (szpaler przyuliczny)
    jk_lines = [line(e["geometry"]) for e in elements if e["type"] == "way" and e.get("tags", {}).get("name") == "Jana Kazimierza" and "geometry" in e]
    def near_jk(p):
        for P in jk_lines:
            for i in range(1, len(P)):
                ax, ay = P[i - 1]; bx, by = P[i]; dx, dy = bx - ax, by - ay; l2 = dx * dx + dy * dy or 1
                t = max(0, min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / l2))
                if math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy) < 14:
                    return True
        return False
    for t in trees:
        if near_jk(t):
            t.append(1)

    # budynki brakujące w OSM, dociągnięte z państwowej bazy BDOT10k (GUGiK) - opcjonalny plik
    if len(sys.argv) > 4:
        FUNC = {"budynki mieszkalne": "apartments", "budynki biurowe": "office", "budynki handlowo-usługowe": "retail",
                "budynki oświaty, nauki i kultury oraz budynki sportowe": "school", "budynki szpitali i inne budynki opieki zdrowotnej": "hospital",
                "budynki przemysłowe": "industrial", "zbiorniki, silosy i budynki magazynowe": "warehouse",
                "budynki transportu i łączności": "garage", "budynki produkcyjne, usługowe i gospodarcze dla rolnictwa": "service"}
        added = 0
        for m in json.load(open(sys.argv[4], encoding="utf-8")):
            if m.get("k") == "zniszczony":
                continue
            lv = int(m["l"]) if (m.get("l") or "").isdigit() else 1
            t = FUNC.get(m.get("f"), "yes")
            if t == "apartments" and lv < 3:
                t = "house"
            buildings.append({"h": round(lv * 3.0 + 1.0, 1), "p": m["p"], "t": t, "l": lv, "id": "bdot-" + (m.get("id") or str(added))})
            added += 1
        print("dodano budynkow z BDOT10k:", added)

    data = {"roads": roads, "paths": paths, "rails": rails, "buildings": buildings,
            "areas": areas, "trees": trees, "pois": pois, "crossings": crossings, "stops": stops,
            "gates": gates, "lamps": lamps, "signals": signals, "barriers": barriers,
            "lockers": lockers, "signs": signs}
    with open(dst, "w", encoding="utf-8") as f:
        f.write("// Wygenerowane z OpenStreetMap (c) OpenStreetMap contributors, ODbL\n")
        f.write("window.MAP = ")
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    print({k: len(v) for k, v in data.items()})


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3])
