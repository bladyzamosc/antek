# Misja Jana Kazimierza!

Gra dla Antka - jazda autem po Odolanach (Warszawa, Wola) zbudowanych z danych OpenStreetMap, z misjami.

- Zagraj: https://bladyzamosc.github.io/antek/
- Antek wersja 2: https://bladyzamosc.github.io/antek/v2/ (bezpieczniejszy start, miększe kolizje, piesi; te same misje i mapa)
- Lokalni+ wersja 1: https://bladyzamosc.github.io/antek/lokalni/ (publiczna wersja promocyjna na tej samej mapie Odolan: pieczątki w lokalach i odznaka „Odkrywca okolicy”)
- Kod gry: `prototyp/` (three.js, bez budowania - wystarczy serwer plików); wersja 2 w `prototyp/v2/`, przekierowanie Lokalni+ w `prototyp/lokalni/` (mapa i assety współdzielone z wersją główną)
- Uwagi do mapy: `prototyp/mapnotes.html` (zapis działa tylko lokalnie, z `tools/fix_server.py`)
- Narzędzia: `tools/` (budowanie mapy z OSM, kolory elewacji z Mapillary)

Uruchomienie lokalnie:

```
python tools/fix_server.py prototyp 8091
```

i otwórz http://127.0.0.1:8091/index.html

Mapa (c) współtwórcy OpenStreetMap (ODbL). Kolory budynków ze zdjęć Mapillary (CC BY-SA).
