# Misja Jana Kazimierza!

Gra dla Antka - jazda autem po Odolanach (Warszawa, Wola) zbudowanych z danych OpenStreetMap, z misjami.

- Zagraj: https://bladyzamosc.github.io/antek/
- Kod gry: `prototyp/` (three.js, bez budowania - wystarczy serwer plików)
- Uwagi do mapy: `prototyp/mapnotes.html` (zapis działa tylko lokalnie, z `tools/fix_server.py`)
- Narzędzia: `tools/` (budowanie mapy z OSM, kolory elewacji z Mapillary)

Uruchomienie lokalnie:

```
python tools/fix_server.py prototyp 8091
```

i otwórz http://127.0.0.1:8091/index.html

Mapa (c) współtwórcy OpenStreetMap (ODbL). Kolory budynków ze zdjęć Mapillary (CC BY-SA).
