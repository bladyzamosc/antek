"""Z surowych odczytów (colors_raw.json) wylicza kolor elewacji i parteru dla każdego budynku -> facades.json.

Uzycie: python -I mly_colors.py <colors_raw.json> <facades.json>
Reguły: zdjęcia w cieniu zaniżają jasność, więc z kandydatów wybieramy pewny i nie za ciemny; potem lekko rozjaśniamy
(słoneczny dzień w grze) i ograniczamy nasycenie (fasady rzadko są jaskrawe).
"""
import colorsys
import json
import sys
from collections import defaultdict


def h2rgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))


def rgb2h(c):
    return "#" + "".join(f"{max(0, min(255, round(v * 255))):02x}" for v in c)


def adjust(hexc):
    h, l, s = colorsys.rgb_to_hls(*h2rgb(hexc))
    l = min(0.92, l * 1.22 + 0.07)
    s = min(s * 1.1, 0.42)
    return rgb2h(colorsys.hls_to_rgb(h, l, s))


def main(src, dst):
    raw = json.load(open(src))
    by = defaultdict(list)
    for r in raw:
        if r.get("a"):
            by[r["bid"]].append(r)
    out, skipped = {}, 0
    for bid, rs in by.items():
        cands = []
        for r in rs:
            a = r["a"]
            for hexc, share in ((a["main"], a["share"]), (a.get("accent"), 0.2)):
                if not hexc:
                    continue
                _, l, _ = colorsys.rgb_to_hls(*h2rgb(hexc))
                if l < 0.26:  # prawie na pewno cień, okna albo drzewa
                    continue
                score = share * a["valid"] + (0.25 if 0.45 <= l <= 0.88 else 0)
                cands.append((score, hexc))
        if not cands:
            skipped += 1
            continue
        cands.sort(reverse=True)
        # zgodność ujęć: gdy dwa zdjęcia dają zupełnie różne kolory główne, nie ufamy żadnemu
        mains = [r["a"]["main"] for r in rs]
        if len(mains) >= 2:
            a, b = h2rgb(mains[0]), h2rgb(mains[1])
            if sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5 > 0.35 and cands[0][0] < 0.6:
                skipped += 1
                continue
        f = {"c": adjust(cands[0][1])}
        gs = [r["g"] for r in rs if r.get("g") and r["g"]["valid"] > 0.6]
        if gs:
            g = max(gs, key=lambda x: x["share"] * x["valid"])
            _, gl, _ = colorsys.rgb_to_hls(*h2rgb(g["main"]))
            if gl >= 0.12:
                f["g"] = adjust(g["main"])
        out[str(bid)] = f
    json.dump(out, open(dst, "w"), indent=0)
    print("budynkow z kolorem:", len(out), "odrzuconych (za ciemne / niepewne):", skipped)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
