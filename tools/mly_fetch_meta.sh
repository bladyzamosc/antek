#!/bin/sh
# Pobiera opisy zdjęć Mapillary (pozycja, kierunek, data, miniatura) dla całej mapy, kafelkami.
T=$(cat /c/projects/private/antek/.mapillary-token)
OUT=/c/projects/private/antek/downloads/streetphotos/meta
mkdir -p $OUT
for lon in 0.925 0.931 0.937 0.943 0.949 0.955 0.961 0.967; do
  for lat in 0.217 0.221 0.225 0.229 0.233; do

    LO1="20$lon"; LA1="52$lat"; LO2=$(python -c "print(round(20$lon+0.006,3))"); LA2=$(python -c "print(round(52$lat+0.004,3))")
    f="$OUT/t_${LO1#20}_${LA1#52}.json"
    [ -s "$f" ] && continue
    curl -sS --ssl-no-revoke -m 90 -G "https://graph.mapillary.com/images" --data-urlencode "access_token=$T" \
      --data-urlencode "fields=id,captured_at,compass_angle,computed_compass_angle,computed_geometry,is_pano,thumb_1024_url,width,height" \
      --data-urlencode "bbox=20$lon,$LA1,$LO2,$LA2" --data-urlencode "limit=2000" -o "$f"
    echo "$f $(head -c 30 $f | tr -d '\n')"
  done
done
