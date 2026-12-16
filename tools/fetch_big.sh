#!/bin/sh
# Pobiera większy obszar (Odolany + Ordona) z ponawianiem, gdy serwer Overpass jest przeciążony.
BB="52.2170,20.9250,52.2370,20.9700"
Q1="[out:json][timeout:180][bbox:$BB];(way[\"highway\"];way[\"building\"];way[\"landuse\"];way[\"leisure\"];way[\"natural\"];way[\"railway\"=\"rail\"];way[\"amenity\"=\"parking\"];node[\"amenity\"];node[\"shop\"];node[\"leisure\"];node[\"natural\"=\"tree\"];way[\"amenity\"][\"name\"];way[\"shop\"][\"name\"];way[\"leisure\"][\"name\"];);out tags geom;"
Q2="[out:json][timeout:180][bbox:$BB];(node[\"highway\"];node[\"barrier\"];way[\"barrier\"];node[\"public_transport\"];node[\"amenity\"=\"parcel_locker\"];node[\"shop\"];node[\"amenity\"][\"name\"];);out tags geom;"
for f in area_big extra_big; do
  [ "$f" = area_big ] && Q="$Q1" || Q="$Q2"
  for i in 1 2 3 4 5 6 7 8; do
    for srv in https://overpass-api.de/api/interpreter https://overpass.private.coffee/api/interpreter https://maps.mail.ru/osm/tools/overpass/api/interpreter; do
      curl -sS --ssl-no-revoke -m 240 -A "osm-recon-script" --data-urlencode "data=$Q" "$srv" -o "$f.json.tmp"
      if head -c 20 "$f.json.tmp" | grep -q '{'; then mv "$f.json.tmp" "$f.json"; echo "$f OK z $srv ($(wc -c < $f.json) B)"; break 2; fi
      echo "$f: $srv zajęty, próba $i"
    done
    sleep $((i * 20))
  done
done
