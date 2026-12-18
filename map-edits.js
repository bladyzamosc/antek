// Ręczne zmiany mapy (z uwag zaznaczonych w mapnotes.html -> map_notes.json).
// Nakładane na dane z OSM przy starcie gry, zanim cokolwiek zostanie zbudowane.
// Współrzędne jak w map-data.js: x = wschód, y = północ [m] od domu.
import * as THREE from './lib/three.module.min.js';
import { KW_STREETS } from './kw-streets.js';

export const MAP_EDITS = [
  // uwaga 1: pas zieleni przy sklepach (Non Stop, Żabka...) - mniej drzew, zamiast nich duże krzewy
  { type: 'trees', rect: [-184.9, 38.1, -130.9, 144.9], keepEvery: 3, rest: 'shrub' },
  // uwaga 3: zachodnia część bloku przy Active Zone ma 10 pięter
  { type: 'buildingPart', rect: [-100.6, -133.8, -78.9, -111.3], levels: 10 },
  // uwaga 2 (zabawki na wszystkich placach zabaw) - w details.js, buildPlaygroundToys
  // uwagi 4 i 5: cmentarze (nagrobki w rzędach, mur dookoła - nie wjeżdżamy)
  { type: 'cemetery', poly: [[-248.2, 625.4], [-216.8, 503.2], [-38.2, 541.8], [-71.1, 666.8]] },
  { type: 'cemetery', poly: [[-263.2, 598.9], [-238.2, 496.1], [-375.4, 466.1], [-308.2, 203.9], [-453.9, 138.9], [-470.4, 528.9]] },
  // uwaga 6: Fort Wola - ceglany mur, wał ziemny w środku
  { type: 'fort', name: 'Fort Wola', poly: [[-803.3, 183.1], [-783.1, 116.6], [-743.5, 133], [-700.1, 42.4], [-867.9, -12.6], [-972, 146.5], [-951.8, 168.7], [-936.4, 169.6], [-930.6, 145.5]] },
  // uwagi 7 i 8: las - gęste drzewa, nie wjeżdżamy
  { type: 'forest', poly: [[-114.9, -206.4], [-291.3, -312.5], [-326, -332.7], [-301, -425.3], [-252.8, -402.1], [-166, -392.5], [-168.9, -357.8], [-108.1, -335.6]] },
  { type: 'forest', poly: [[963.1, 165.8], [1017.1, 0.9], [509, -162], [544.6, -318.2], [552.3, -412.7], [350.8, -340.4], [289.1, -364.5], [327.7, -527.5], [301.7, -567], [-115.8, -498.5], [-75.3, -396.3], [-62.8, -364.5], [-5.9, -343.3], [-14.6, -203.5], [50, -203.5], [146.4, -309.6], [183.1, -326], [291, -281.6], [369.1, -164.9], [329.6, -78.2]] },
  // uwaga 10: kościół mormonów (Kościół Jezusa Chrystusa Świętych w Dniach Ostatnich, OSM 83698042) - biała wieża ze szpicem
  { type: 'spire', building: 83698042, name: 'Kościół Jezusa Chrystusa Świętych w Dniach Ostatnich' },
  // uwaga 11: Miejsce kaźni mieszkańców Woli - pomnik z tablicą (jak tablice Tchorka), znicze i kwiaty
  { type: 'memorial', at: [-257.7, 448.5], text: ['MIEJSCE UŚWIĘCONE', 'MĘCZEŃSKĄ ŚMIERCIĄ', 'MIESZKAŃCÓW WOLI', 'SIERPIEŃ 1944'] },
  // uwagi 12 i 13: warsztaty samochodowe (misje: warsztat, opony)
  { type: 'sign', building: 988453400, text: 'WARSZTAT SAMOCHODOWY', bg: '#1f4ea3', fg: '#ffffff' },
  { type: 'sign', building: 277438555, text: 'MB-AUTO SERWIS · OPONY', bg: '#111111', fg: '#ffc800' },
  // uwaga 14: nowy blok już stoi - pełna wysokość (9 pięter)
  { type: 'building', id: 1421831910, h: 28, l: 9, t: 'apartments' },
  // uwaga 15: teren budowy - płot z paneli, dźwig, szkielet budynku, koparka, kontenery
  { type: 'construction', rect: [-147.3, 113.4, 34.2, 220.8] },
  // uwaga 16: budynek City - napis na dachu
  { type: 'sign', building: 970647364, text: 'CITY', roof: true, bg: '#0b2a4a', fg: '#ffffff' },
  // uwaga 17: Naczelny Sąd Administracyjny - tablica i flagi
  { type: 'sign', building: 134574645, text: 'NACZELNY SĄD ADMINISTRACYJNY', bg: '#f2efe6', fg: '#7a1f1f', flags: true },
  // uwaga 18: cerkiew prawosławna - złote kopuły z krzyżami
  { type: 'domes', building: 274245158 },
  // uwaga 19: park - trawa, drzewa, ławki, alejki zostają z OSM
  { type: 'park', name: 'Park', poly: [[762.3, 499.6], [536.4, 458.5], [535.2, 469.1], [739.9, 617.7]] },
  // uwaga 20: Keggs (konkurencja Kufloteki) - szyld, misja z beczkami
  { type: 'sign', at: [-623.9, -177.8], text: 'KEGGS', bg: '#2a1a10', fg: '#f2b233' },
  // uwaga 22: stacja kontroli pojazdów (misja: przegląd)
  { type: 'sign', building: 265765419, text: 'STACJA KONTROLI POJAZDÓW', bg: '#c8102e', fg: '#ffffff' },
];

export const SHRUB_KIND = 13; // trees.js: KINDS[13] = duży krzew

// przycięcie wielokąta półpłaszczyzną a*x + b*y <= c (Sutherland-Hodgman)
function clipHalf(P, a, b, c) {
  const out = [], inside = (p) => a * p[0] + b * p[1] <= c + 1e-9;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], pin = inside(p), qin = inside(q);
    if (pin) out.push(p);
    if (pin !== qin) {
      const t = (c - a * p[0] - b * p[1]) / (a * (q[0] - p[0]) + b * (q[1] - p[1]));
      out.push([+(p[0] + t * (q[0] - p[0])).toFixed(2), +(p[1] + t * (q[1] - p[1])).toFixed(2)]);
    }
  }
  return out;
}
const area = (P) => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
const clipAll = (P, planes) => planes.reduce((acc, [a, b, c]) => (acc.length ? clipHalf(acc, a, b, c) : acc), P);

// podział budynku prostokątem: część w środku dostaje nową wysokość, reszta (4 kawałki dookoła) zostaje jak była
function splitBuilding(bd, [x0, y0, x1, y1], levels) {
  const L = [1, 0, x0], R = [-1, 0, -x1], B = [0, 1, y0], T = [0, -1, -y1]; // x<=x0, x>=x1, y<=y0, y>=y1
  const inX = [[-1, 0, -x0], [1, 0, x1]], inY = [[0, -1, -y0], [0, 1, y1]];
  const parts = [
    { p: clipAll(bd.p, [...inX, ...inY]), inner: true },
    { p: clipAll(bd.p, [L]) }, { p: clipAll(bd.p, [R]) },
    { p: clipAll(bd.p, [...inX, B]) }, { p: clipAll(bd.p, [...inX, T]) },
  ].filter((q) => q.p.length >= 3 && area(q.p) > 0.5);
  return parts.map((q) => (q.inner ? { ...bd, p: q.p, h: levels * 3, l: levels } : { ...bd, p: q.p }));
}

// ---------- uwaga 25: tylko ten obszar jest dostępny - reszta mapy wycięta (mniej do rysowania) ----------
export const PLAY_AREA = [[-1228.3, 779.9], [-677.5, -763.2], [1462, -374.7], [1660.9, 145.1], [1617.1, 579.2], [1611.6, 1111.8], [1201.2, 944], [827.3, 717.8], [546.4, 1722.9], [-1000.3, 1713.7]];

// polilinia -> kawałki leżące w wielokącie (przecięcia z brzegiem liczone dokładnie)
function clipLine(P, A) {
  const runs = []; let cur = null;
  const cuts = (a, b) => { // parametry t przecięć odcinka a-b z bokami A
    const ts = [];
    for (let i = 0, j = A.length - 1; i < A.length; j = i++) {
      const p = A[j], q = A[i], rx = b[0] - a[0], ry = b[1] - a[1], sx = q[0] - p[0], sy = q[1] - p[1], d = rx * sy - ry * sx;
      if (Math.abs(d) < 1e-12) continue;
      const t = ((p[0] - a[0]) * sy - (p[1] - a[1]) * sx) / d, u = ((p[0] - a[0]) * ry - (p[1] - a[1]) * rx) / d;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
    }
    return ts.sort((x, y) => x - y);
  };
  const at = (a, b, t) => [+(a[0] + (b[0] - a[0]) * t).toFixed(2), +(a[1] + (b[1] - a[1]) * t).toFixed(2)];
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], ts = [0, ...cuts(a, b), 1];
    for (let k = 1; k < ts.length; k++) {
      const p0 = at(a, b, ts[k - 1]), p1 = at(a, b, ts[k]), m = at(a, b, (ts[k - 1] + ts[k]) / 2);
      if (inPoly(A, m[0], m[1])) { if (!cur) { cur = [p0]; runs.push(cur); } cur.push(p1); } else cur = null;
    }
  }
  return runs.filter((r) => r.length > 1);
}
function clipToArea(MAP, A) {
  const inA = (x, y) => inPoly(A, x, y);
  const cen = (P) => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
  const lines = (list, get, set) => list.flatMap((o) => clipLine(get(o), A).map((p) => set(o, p)));
  MAP.roads = lines(MAP.roads, (r) => r.p, (r, p) => ({ ...r, p }));
  MAP.paths = lines(MAP.paths, (r) => r.p, (r, p) => ({ ...r, p }));
  MAP.barriers = lines(MAP.barriers, (r) => r.p, (r, p) => ({ ...r, p }));
  MAP.rails = lines(MAP.rails, (r) => r, (r, p) => p);
  MAP.buildings = MAP.buildings.filter((b) => inA(...cen(b.p)));
  MAP.areas = MAP.areas.filter((a) => inA(...cen(a.p)));
  for (const k of ['trees', 'crossings', 'gates', 'lamps', 'signals']) MAP[k] = MAP[k].filter((p) => inA(p[0], p[1]));
  for (const k of ['pois', 'stops', 'lockers', 'signs']) MAP[k] = MAP[k].filter((p) => inA(p.x, p.y));
  const T = typeof window !== 'undefined' && window.TRAMS;
  if (T) { T.tracks = T.tracks.flatMap((t) => clipLine(t, A)); if (T.stops) T.stops = T.stops.filter((s) => Array.isArray(s) ? inA(s[0], s[1]) : inA(s.x, s.y)); }
}

// Pasy ruchu (uwaga): TYLKO Kasprzaka i Wolska mają na całej długości 3 pasy w każdą stronę (razem 6);
// wszystkie inne ulice najwyżej 2 pasy (dwukierunkowa: po 1 w każdą stronę; jednokierunkowa jezdnia: 2).
function fixLanes(MAP) {
  const CELL = 50, grid = new Map(), key = (x, y) => Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
  for (const P of KW_STREETS) for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])], [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++) for (let gy = Math.floor(y0 / CELL); gy <= Math.floor(y1 / CELL); gy++) {
      const k = gx + ',' + gy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([a, b]);
    }
  }
  const onKW = (p) => (grid.get(key(p[0], p[1])) || []).some(([a, b]) => segDist(p[0], p[1], a, b) < 2);
  for (const r of MAP.roads) {
    if (r.w < 5) continue; // wąskie dojazdy, alejki - bez zmian
    if (r.p.every(onKW)) { Object.assign(r, r.one ? { ln: 3, w: 10.2 } : { ln: 6, w: 20 }); delete r.lf; }
    else if (r.ln > 2 || r.w > 7) { Object.assign(r, { ln: r.one ? 2 : 2, w: 7 }); delete r.lf; }
  }
}

export function applyMapEdits(MAP) {
  fixLanes(MAP);
  clipToArea(MAP, PLAY_AREA);
  for (const e of MAP_EDITS) {
    const [x0, y0, x1, y1] = e.rect || [0, 0, 0, 0], inR = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    if (e.type === 'trees') {
      let k = 0;
      for (const t of MAP.trees) if (inR(t[0], t[1]) && k++ % e.keepEvery !== 0) t[2] = SHRUB_KIND;
    } else if (e.type === 'building') {
      const b = MAP.buildings.find((q) => q.id === e.id); if (b) Object.assign(b, { h: e.h, l: e.l, t: e.t || b.t });
    } else if (e.type === 'park') {
      MAP.areas.push({ k: 'grass', p: e.poly });
      MAP.trees.push(...forestTrees(MAP, e.poly, 15, [0, 2, 4, 10, 11, 1]));
    } else if (e.type === 'construction') {
      const box = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      const cen = (P) => [P.reduce((a, p) => a + p[0], 0) / P.length, P.reduce((a, p) => a + p[1], 0) / P.length];
      MAP.buildings = MAP.buildings.filter((b) => !inR(...cen(b.p)));
      MAP.areas = MAP.areas.filter((a) => !inR(...cen(a.p)));
      MAP.trees = MAP.trees.filter((t) => !inR(t[0], t[1]));
      MAP.areas.push({ k: 'dirt', p: box });
    } else if (e.type === 'forest') {
      MAP.trees.push(...forestTrees(MAP, e.poly));
    } else if (e.type === 'buildingPart') {
      const out = [];
      for (const bd of MAP.buildings) {
        const touches = bd.p.some((p) => inR(p[0], p[1])) && bd.t !== 'roof';
        if (touches) out.push(...splitBuilding(bd, e.rect, e.levels)); else out.push(bd);
      }
      MAP.buildings = out;
    }
  }
  // uwaga: mniej latarni (~40%) i mniej drzew (~30%) - przerzedzanie równomierne, zawsze te same
  MAP.lamps = MAP.lamps.filter((_, i) => i % 5 >= 2);   // zostają 3 z 5
  MAP.trees = MAP.trees.filter((_, i) => i % 10 >= 3);  // zostaje 7 z 10
}


// ---------- pomocnicze ----------
const inPoly = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const segDist = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const edgeDist = (P, x, y) => { let d = 1e9; for (let i = 0; i < P.length; i++) d = Math.min(d, segDist(x, y, P[i], P[(i + 1) % P.length])); return d; };
const bbox = (P) => { const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
let seed = 99; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// siatka do szybkiego sprawdzania: czy punkt leży w budynku / blisko ścieżki (współrzędne mapy)
function obstacleIndex(MAP, box) {
  const [x0, y0, x1, y1] = box, near = (P) => { const b = bbox(P); return b[2] > x0 - 5 && b[0] < x1 + 5 && b[3] > y0 - 5 && b[1] < y1 + 5; };
  const blds = MAP.buildings.filter((b) => near(b.p)).map((b) => ({ P: b.p, b: bbox(b.p) }));
  const paths = []; for (const p of MAP.paths) if (near(p.p)) for (let i = 1; i < p.p.length; i++) paths.push([p.p[i - 1], p.p[i]]);
  const parks = MAP.areas.filter((a) => a.k === 'parking' && near(a.p)).map((a) => a.p);
  return {
    inParking: (x, y) => parks.some((P) => inPoly(P, x, y)),
    inBuilding: (x, y, m = 1) => blds.some(({ P, b }) => x > b[0] - m && x < b[2] + m && y > b[1] - m && y < b[3] + m && (inPoly(P, x, y) || edgeDist(P, x, y) < m)),
    nearPath: (x, y, d) => paths.some(([a, b]) => segDist(x, y, a, b) < d),
  };
}

// las: drzewa na siatce ~8 m z losowym przesunięciem; gatunki leśne (dąb, brzoza, świerk, klon, lipa)
function forestTrees(MAP, P, step = 8, KINDS = [4, 4, 5, 8, 8, 0, 2, 1]) {
  const box = bbox(P), idx = obstacleIndex(MAP, box), out = [];
  for (let x = box[0]; x < box[2]; x += step) for (let y = box[1]; y < box[3]; y += step) {
    const px = x + (rnd() - 0.5) * step * 0.75, py = y + (rnd() - 0.5) * step * 0.75;
    if (!inPoly(P, px, py) || idx.inBuilding(px, py, 3) || idx.nearPath(px, py, 2) || idx.inParking(px, py)) continue;
    out.push([+px.toFixed(1), +py.toFixed(1), KINDS[Math.floor(rnd() * KINDS.length)]]);
  }
  return out;
}

// ---------- cmentarze, fort, granice lasu: geometria + przeszkody (kolizje) ----------
// nearestRoad(x, z, ...) z details.js (współrzędne świata: z = -y). Zwraca krawędzie przeszkód [[x,z],[x,z],rodzaj].
export function buildEditFeatures(scene, MAP, nearestRoad) {
  const W = (p) => [p[0], -p[1]];
  const onRoad = (x, y, m = 1.5) => { const r = nearestRoad(x, -y, 0, 25); return r && r.d < r.w / 2 + m; };
  const edges = [];
  // obwód wielokąta w kawałkach ~2 m; kawałki na jezdni pomijamy (przejazd); cb(a, b) dla każdego kawałka
  const perimeter = (P, cb, step = 2) => {
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / step));
      for (let k = 0; k < n; k++) {
        const p0 = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], p1 = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n];
        if (onRoad((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)) continue;
        cb(p0, p1, i);
      }
    }
  };
  const wallGeos = { plaster: [], brick: [] };
  const wallPiece = (list, p0, p1, h, th) => {
    const [ax, az] = W(p0), [bx, bz] = W(p1), l = Math.hypot(bx - ax, bz - az);
    const g = new THREE.BoxGeometry(l + 0.05, h, th); g.rotateY(-Math.atan2(bz - az, bx - ax)); g.translate((ax + bx) / 2, h / 2, (az + bz) / 2); list.push(g);
  };
  const merge = (list) => {
    const pos = [], nor = [], uv = [];
    for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return out;
  };
  const canvasTex = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };

  // nagrobki (instancje): stojąca płyta + leżąca płyta; kolory granitu
  const graves = [];
  for (const e of MAP_EDITS) {
    if (e.type === 'forest') perimeter(e.poly, (a, b) => edges.push([W(a), W(b), 'las']));
    if (e.type === 'cemetery') {
      const P = e.poly, box = bbox(P), idx = obstacleIndex(MAP, box);
      // rzędy równolegle do najdłuższego boku
      let best = 0, ang = 0;
      for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
      const c = Math.cos(ang), s = Math.sin(ang), cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, R = Math.hypot(box[2] - box[0], box[3] - box[1]) / 2;
      for (let v = -R, row = 0; v < R; v += 3.2, row++) {
        if (row % 7 === 6) continue;                    // aleja co 6 rzędów
        for (let u = -R, col = 0; u < R; u += 1.7, col++) {
          if (col % 14 === 13) continue;                // przejście w poprzek
          const x = cx + u * c - v * s, y = cy + u * s + v * c;
          if (!inPoly(P, x, y) || edgeDist(P, x, y) < 3 || onRoad(x, y, 2) || idx.nearPath(x, y, 1.4) || idx.inBuilding(x, y, 1)) continue;
          graves.push([x, y, ang, rnd()]);
        }
      }
      perimeter(P, (a, b) => { wallPiece(wallGeos.plaster, a, b, 2.0, 0.4); edges.push([W(a), W(b), 'mur cmentarza']); });
    }
    if (e.type === 'fort') {
      const P = e.poly;
      let gate = 0, gl = 0; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - P[i][0], q[1] - P[i][1]); if (l > gl) { gl = l; gate = i; } }
      const ga = P[gate], gb = P[(gate + 1) % P.length], gm = [(ga[0] + gb[0]) / 2, (ga[1] + gb[1]) / 2];
      perimeter(P, (a, b) => {
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (Math.hypot(m[0] - gm[0], m[1] - gm[1]) < 4) return; // brama ~8 m
        wallPiece(wallGeos.brick, a, b, 4.5, 1.2); edges.push([W(a), W(b), 'mur fortu']);
      });
      // trawiasty majdan w środku (ciemniejsza zieleń)
      const shape = new THREE.Shape(P.map((p) => new THREE.Vector2(p[0], p[1]))), g = new THREE.ShapeGeometry(shape);
      g.rotateX(-Math.PI / 2); g.translate(0, 0.08, 0);
      scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x6f9a55 })));
      // tablica nad bramą
      const tex = canvasTex(512, 128, (g2, w, h) => { g2.fillStyle = '#f3ead2'; g2.fillRect(0, 0, w, h); g2.strokeStyle = '#5a2a1a'; g2.lineWidth = 10; g2.strokeRect(5, 5, w - 10, h - 10);
        g2.fillStyle = '#5a2a1a'; g2.font = 'bold 72px "Segoe UI",sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(e.name.toUpperCase(), w / 2, h / 2 + 4); });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
      const [gx, gz] = W(gm), [ax, az] = W(ga), [bx, bz] = W(gb);
      sign.position.set(gx, 6.2, gz); sign.rotation.y = -Math.atan2(bz - az, bx - ax); scene.add(sign);
      for (const k of [-1, 1]) { // filary bramy
        const t = k * 4.6 / gl, px = gx + (bx - ax) * t, pz = gz + (bz - az) * t;
        const pil = new THREE.Mesh(new THREE.BoxGeometry(1.6, 7, 1.6), null); pil.position.set(px, 3.5, pz); pil.userData.brick = true; scene.add(pil);
      }
    }
  }
  for (const e of MAP_EDITS) {
    if (e.type === 'spire') { // wieża przy kościele: kwadratowa podstawa + smukły szpic
      const b = MAP.buildings.find((q) => q.id === e.building); if (!b) continue;
      const P = b.p.map(W), cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length;
      // wieża przy najdalszym od środka narożniku budynku, lekko w środku obrysu
      let far = P[0]; for (const p of P) if (Math.hypot(p[0] - cx, p[1] - cz) > Math.hypot(far[0] - cx, far[1] - cz)) far = p;
      const tx = cx + (far[0] - cx) * 0.7, tz = cz + (far[1] - cz) * 0.7;
      const white = new THREE.MeshLambertMaterial({ color: 0xf4f2ec });
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 12, 3.4), white); base.position.set(tx, 6, tz); scene.add(base);
      const mid = new THREE.Mesh(new THREE.BoxGeometry(2.4, 4, 2.4), white); mid.position.set(tx, 14, tz); scene.add(mid);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(1.5, 14, 4), white); sp.rotation.y = Math.PI / 4; sp.position.set(tx, 23, tz); scene.add(sp);
      const tex = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b3a55'; g.font = 'bold 44px "Segoe UI",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e.name, w / 2, h / 2); });
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.25), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
      const r = nearestRoad(cx, cz, 0, 60), ang = r ? Math.atan2(r.cx - cx, r.cz - cz) : 0;
      sg.position.set(cx + Math.sin(ang) * 14, 1.6, cz + Math.cos(ang) * 14); sg.rotation.y = ang; scene.add(sg);
      for (const k of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.6, 0.15), new THREE.MeshLambertMaterial({ color: 0x8a8d91 })); leg.position.set(sg.position.x + Math.cos(ang) * k * 4.6, 0.8, sg.position.z - Math.sin(ang) * k * 4.6); scene.add(leg); }
      for (const [a, b] of [[[-1.7, -1.7], [1.7, -1.7]], [[1.7, -1.7], [1.7, 1.7]], [[1.7, 1.7], [-1.7, 1.7]], [[-1.7, 1.7], [-1.7, -1.7]]]) edges.push([[tx + a[0], tz + a[1]], [tx + b[0], tz + b[1]], 'wieża kościoła']);
    }
    if (e.type === 'memorial') { // pomnik: kamienny mur z tablicą (krzyż + napis), plac z kostki, znicze i kwiaty
      const [mx, mz] = W(e.at), r = nearestRoad(mx, mz, 0, 80), ang = r ? Math.atan2(r.cx - mx, r.cz - mz) : 0; // przodem do ulicy
      const g = new THREE.Group(); g.position.set(mx, 0, mz); g.rotation.y = ang; scene.add(g);
      const add = (geo, color, x, y, z) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color })); m.position.set(x, y, z); g.add(m); return m; };
      add(new THREE.CylinderGeometry(6, 6, 0.12, 24), 0xbdbab3, 0, 0.1, 1);            // plac
      add(new THREE.BoxGeometry(5, 2.6, 0.8), 0x5d6064, 0, 1.3, 0);                     // granitowy mur
      add(new THREE.BoxGeometry(5.4, 0.25, 1.0), 0x4a4d51, 0, 2.7, 0);                  // daszek muru
      const tex = canvasTex(512, 384, (c, w, h) => {
        c.fillStyle = '#d8d2c2'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8b8577'; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16);
        c.fillStyle = '#5a5246'; c.fillRect(w / 2 - 9, 30, 18, 90); c.fillRect(w / 2 - 38, 55, 76, 16);            // krzyż
        c.font = 'bold 34px "Segoe UI",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        e.text.forEach((t, i) => c.fillText(t, w / 2, 160 + i * 52));
      });
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.95), new THREE.MeshLambertMaterial({ map: tex }));
      plaque.position.set(0, 1.45, 0.41); g.add(plaque);
      for (let i = 0; i < 9; i++) { // znicze
        const x = -2 + i * 0.5, z = 0.9 + (i % 2) * 0.35;
        add(new THREE.CylinderGeometry(0.08, 0.09, 0.22, 8), i % 3 ? 0xc8102e : 0xf2f2f2, x, 0.27, z);
        add(new THREE.SphereGeometry(0.05, 6, 4), 0xffc040, x, 0.42, z);
      }
      for (const x of [-1.2, 1.2]) { // wieńce biało-czerwone
        add(new THREE.TorusGeometry(0.4, 0.12, 6, 16), 0x2f7a3a, x, 0.55, 0.55);
        const rb = add(new THREE.BoxGeometry(0.16, 0.6, 0.02), 0xffffff, x - 0.05, 0.35, 0.62); rb.rotation.z = 0.2;
        const rr = add(new THREE.BoxGeometry(0.16, 0.6, 0.02), 0xc8102e, x + 0.1, 0.35, 0.62); rr.rotation.z = -0.2;
      }
      const c = Math.cos(ang), s2 = Math.sin(ang), P = [[-2.7, -0.5], [2.7, -0.5], [2.7, 0.5], [-2.7, 0.5]].map(([x, z]) => [mx + x * c + z * s2, mz - x * s2 + z * c]);
      for (let i = 0; i < 4; i++) edges.push([P[i], P[(i + 1) % 4], 'pomnik']);
    }
  }
  // ---------- szyldy, kopuły, park, budowa ----------
  const bCenter = (b) => { const P = b.p.map(W); return [P.reduce((a, p) => a + p[0], 0) / P.length, P.reduce((a, p) => a + p[1], 0) / P.length, P]; };
  const signTex = (text, bg, fg) => canvasTex(1024, 192, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 120; do { g.font = `800 ${fs}px "Segoe UI",sans-serif`; fs -= 4; } while (g.measureText(text).width > w - 60 && fs > 20);
    g.fillText(text, w / 2, h / 2 + 4);
  });
  const signMesh = (e, wM) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(wM, wM * 192 / 1024), new THREE.MeshBasicMaterial({ map: signTex(e.text, e.bg || '#1f2a44', e.fg || '#fff'), side: THREE.DoubleSide })); scene.add(m); return m; };
  // ściana budynku najbliższa ulicy: środek, kierunek na zewnątrz, długość
  const frontWall = (P, cx, cz) => {
    const r = nearestRoad(cx, cz, 0, 120); let best = null;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 4) continue;
      const d = r ? Math.hypot(mx - r.cx, mz - r.cz) : -l;
      if (!best || d < best.d) { let nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if ((mx - cx) * nx + (mz - cz) * nz < 0) { nx = -nx; nz = -nz; } best = { d, mx, mz, l, nx, nz }; }
    }
    return best;
  };
  for (const e of MAP_EDITS) {
    if (e.type === 'sign') {
      if (e.at) { // wolnostojący szyld na słupkach (np. lokal w parterze)
        const [x, z] = W(e.at), r = nearestRoad(x, z, 0, 60), ang = r ? Math.atan2(r.cx - x, r.cz - z) : 0;
        const m = signMesh(e, 5); m.position.set(x + Math.sin(ang) * 3, 3.2, z + Math.cos(ang) * 3); m.rotation.y = ang;
        for (const k of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3, 0.12), new THREE.MeshLambertMaterial({ color: 0x333333 })); leg.position.set(m.position.x + Math.cos(ang) * k * 2.3, 1.5, m.position.z - Math.sin(ang) * k * 2.3); scene.add(leg); }
        continue;
      }
      const b = MAP.buildings.find((q) => q.id === e.building); if (!b) continue;
      const [cx, cz, P] = bCenter(b), f = frontWall(P, cx, cz); if (!f) continue;
      const ang = Math.atan2(f.nx, f.nz), wM = Math.min(f.l * 0.8, e.roof ? 22 : 16);
      const m = signMesh(e, wM);
      if (e.roof) { m.position.set(f.mx - f.nx * 2, b.h + wM * 0.1 + 0.6, f.mz - f.nz * 2); }
      else m.position.set(f.mx + f.nx * 0.2, Math.min(b.h - 1.2, 5.5), f.mz + f.nz * 0.2);
      m.rotation.y = ang;
      if (e.flags) for (const [k, col] of [[-1, 0], [1, 1]]) { // dwa maszty z flagami (Polska, UE)
        const px = f.mx + f.nx * 6 + Math.cos(ang) * k * (wM / 2), pz = f.mz + f.nz * 6 - Math.sin(ang) * k * (wM / 2);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 9, 6), new THREE.MeshLambertMaterial({ color: 0xd6d9de })); pole.position.set(px, 4.5, pz); scene.add(pole);
        const ft = canvasTex(96, 64, (g) => { if (col === 0) { g.fillStyle = '#fff'; g.fillRect(0, 0, 96, 32); g.fillStyle = '#dc143c'; g.fillRect(0, 32, 96, 32); } else { g.fillStyle = '#003399'; g.fillRect(0, 0, 96, 64); g.fillStyle = '#ffcc00'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.arc(48 + Math.cos(a) * 20, 32 + Math.sin(a) * 20, 3, 0, 7); g.fill(); } } });
        const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2), new THREE.MeshLambertMaterial({ map: ft, side: THREE.DoubleSide }));
        fl.position.set(px + Math.cos(ang) * 0.95, 8.3, pz - Math.sin(ang) * 0.95); fl.rotation.y = ang - Math.PI / 2; scene.add(fl);
      }
    }
    if (e.type === 'domes') { // cerkiew: bęben + złota kopuła cebulasta + krzyż, główna i dwie mniejsze
      const b = MAP.buildings.find((q) => q.id === e.building); if (!b) continue;
      const [cx, cz, P] = bCenter(b), f = frontWall(P, cx, cz);
      const gold = new THREE.MeshLambertMaterial({ color: 0xe0b03a }), white = new THREE.MeshLambertMaterial({ color: 0xf2efe6 });
      const onion = (x, z, y, R) => {
        const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, r = R * (t < 0.55 ? Math.sin(t / 0.55 * Math.PI * 0.62) * 1.05 : (1 - t) / 0.45 * 0.95); pts.push(new THREE.Vector2(Math.max(0.02, r), t * R * 2.4)); }
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.75, R * 0.75, R * 1.2, 12), white); drum.position.set(x, y + R * 0.6, z); scene.add(drum);
        const d = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), gold); d.position.set(x, y + R * 1.2, z); scene.add(d);
        const cy = y + R * 1.2 + R * 2.4;
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 0.08), gold); c1.position.set(x, cy + 0.7, z); scene.add(c1);
        for (const [yy, w] of [[1.05, 0.7], [0.75, 0.45]]) { const c2 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.08), gold); c2.position.set(x, cy + yy, z); scene.add(c2); }
      };
      onion(cx, cz, b.h, 2.2);
      if (f) for (const k of [-1, 1]) onion(f.mx - f.nx * 2 + f.nz * k * f.l * 0.3, f.mz - f.nz * 2 - f.nx * k * f.l * 0.3, b.h, 1.1);
    }
    if (e.type === 'park') { // ławki przy alejkach + tablica
      const box = bbox(e.poly), benchMat = new THREE.MeshLambertMaterial({ color: 0x8a5a33 }), legMat = new THREE.MeshLambertMaterial({ color: 0x2b2f33 });
      let placed = 0;
      for (const pth of MAP.paths) for (let i = 1; i < pth.p.length && placed < 40; i++) {
        const a = pth.p[i - 1], b = pth.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let d = 10; d < l && placed < 40; d += 30) {
          const t = d / l, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
          if (x < box[0] || x > box[2] || y < box[1] || y > box[3] || !inPoly(e.poly, x, y)) continue;
          const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, [wx, wz] = W([x + nx * 2.2, y + ny * 2.2]);
          const g = new THREE.Group(); g.position.set(wx, 0, wz); g.rotation.y = Math.atan2(-nx, ny); scene.add(g);
          const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.45), benchMat); seat.position.y = 0.45; g.add(seat);
          const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 0.06), benchMat); back.position.set(0, 0.75, -0.22); g.add(back);
          for (const k of [-0.75, 0.75]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.45), legMat); leg.position.set(k, 0.22, 0); g.add(leg); }
          placed++;
        }
      }
    }
    if (e.type === 'construction') buildConstruction(e.rect);
  }
  // budowa: płot z paneli, żuraw wieżowy, szkielet budynku, koparka, kontenery, hałda piasku
  function buildConstruction([x0, y0, x1, y1]) {
    const P = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const panelTex = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#1f4ea3'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.fillRect(0, h * 0.42, w, h * 0.16); g.fillStyle = '#ffc800'; g.font = 'bold 30px "Segoe UI"'; g.textAlign = 'center'; g.fillText('TEREN BUDOWY', w / 2, h * 0.3); g.fillStyle = '#fff'; g.fillText('WSTĘP WZBRONIONY', w / 2, h * 0.85); });
    const fence = [];
    perimeter(P, (a, b) => { wallPiece(fence, a, b, 2.2, 0.08); edges.push([W(a), W(b), 'płot budowy']); }, 3);
    if (fence.length) scene.add(new THREE.Mesh(merge(fence), new THREE.MeshLambertMaterial({ map: panelTex })));
    const [cx, cz] = W([(x0 + x1) / 2, (y0 + y1) / 2]), grey = new THREE.MeshLambertMaterial({ color: 0xa9aaa6 }), yellow = new THREE.MeshLambertMaterial({ color: 0xf2b300 });
    const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
    // szkielet budynku: 5 stropów na słupach (40 x 16 m)
    const bx = cx - 30, bz = cz + 10, BW = 40, BD = 16;
    for (let f = 0; f < 5; f++) {
      add(new THREE.BoxGeometry(BW, 0.3, BD), grey, bx, 3 * f + 0.15, bz);
      if (f < 4) for (let i = 0; i <= 8; i++) for (let j = 0; j <= 2; j++) add(new THREE.BoxGeometry(0.4, 3, 0.4), grey, bx - BW / 2 + i * BW / 8, 3 * f + 1.5, bz - BD / 2 + j * BD / 2);
    }
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b2]) => [bx + a * BW / 2, bz + b2 * BD / 2]);
    for (let i = 0; i < 4; i++) edges.push([corners[i], corners[(i + 1) % 4], 'budowa']);
    // żuraw wieżowy
    const tx = cx + 20, tz = cz - 8, H = 42, mast = new THREE.MeshLambertMaterial({ color: 0xf2b300 });
    add(new THREE.BoxGeometry(2, H, 2), mast, tx, H / 2, tz);
    add(new THREE.BoxGeometry(4, 1, 4), new THREE.MeshLambertMaterial({ color: 0x777777 }), tx, 0.5, tz);
    add(new THREE.BoxGeometry(50, 1.2, 1.2), mast, tx - 15, H + 0.6, tz);                 // wysięgnik
    add(new THREE.BoxGeometry(3, 2.5, 2.5), new THREE.MeshLambertMaterial({ color: 0x6d7a80 }), tx + 13, H - 0.5, tz); // przeciwwaga
    add(new THREE.BoxGeometry(2.2, 2.2, 2.2), new THREE.MeshLambertMaterial({ color: 0xffffff }), tx + 1.5, H - 1.5, tz + 1.4); // kabina
    add(new THREE.ConeGeometry(1.2, 6, 4), mast, tx, H + 3.5, tz, Math.PI / 4);
    add(new THREE.CylinderGeometry(0.03, 0.03, 20, 4), new THREE.MeshLambertMaterial({ color: 0x222222 }), tx - 28, H - 10, tz); // lina
    add(new THREE.BoxGeometry(3, 0.4, 1.2), grey, tx - 28, H - 20, tz);                    // ładunek
    edges.push([[tx - 2, tz - 2], [tx + 2, tz - 2], 'dźwig'], [[tx + 2, tz - 2], [tx + 2, tz + 2], 'dźwig'], [[tx + 2, tz + 2], [tx - 2, tz + 2], 'dźwig'], [[tx - 2, tz + 2], [tx - 2, tz - 2], 'dźwig']);
    // koparka
    const ex0 = cx + 5, ez0 = cz + 25;
    add(new THREE.BoxGeometry(3, 0.8, 4), new THREE.MeshLambertMaterial({ color: 0x222222 }), ex0, 0.4, ez0);
    add(new THREE.BoxGeometry(2.6, 1.4, 3), yellow, ex0, 1.5, ez0);
    add(new THREE.BoxGeometry(1.2, 1.4, 1.2), new THREE.MeshLambertMaterial({ color: 0x9fc4d8 }), ex0 + 0.6, 2.7, ez0 + 0.6);
    const arm = add(new THREE.BoxGeometry(0.5, 0.5, 4.5), yellow, ex0, 3, ez0 + 3.2); arm.rotation.x = -0.5;
    add(new THREE.BoxGeometry(1.2, 1, 0.8), new THREE.MeshLambertMaterial({ color: 0x555555 }), ex0, 1.2, ez0 + 5.4);
    // hałda piasku i kontenery
    add(new THREE.ConeGeometry(6, 3.5, 10), new THREE.MeshLambertMaterial({ color: 0xd9c08a }), cx + 30, 1.75, cz + 30);
    for (const [i, c] of [[0, 0x2c6fbb], [1, 0xc0262d], [2, 0x2f9e5a]]) add(new THREE.BoxGeometry(6, 2.6, 2.4), new THREE.MeshLambertMaterial({ color: c }), cx - 40 + i * 6.5, 1.3, cz - 35);
  }
  const brickTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#d8c8b0'; g.fillRect(0, 0, w, h);
    const bh = h / 16, bw = w / 4;
    for (let r = 0; r < 16; r++) for (let k = -1; k < 5; k++) { const v = Math.floor(rnd() * 30); g.fillStyle = `rgb(${150 + v},${62 + v / 2},${44 + v / 3})`; g.fillRect(k * bw + (r % 2 ? bw / 2 : 0) + 2, r * bh + 2, bw - 4, bh - 4); }
  });
  brickTex.wrapS = brickTex.wrapT = THREE.RepeatWrapping;
  const brickMat = new THREE.MeshLambertMaterial({ map: brickTex });
  scene.traverse((o) => { if (o.userData.brick) o.material = brickMat; });
  if (wallGeos.brick.length) scene.add(new THREE.Mesh(merge(wallGeos.brick), brickMat));
  if (wallGeos.plaster.length) scene.add(new THREE.Mesh(merge(wallGeos.plaster), new THREE.MeshLambertMaterial({ color: 0xd9d2c3 })));
  if (graves.length) {
    const stone = new THREE.InstancedMesh(new THREE.BoxGeometry(0.75, 1.0, 0.14).translate(0, 0.5, -0.95), new THREE.MeshLambertMaterial(), graves.length);
    const slab = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.25, 1.9).translate(0, 0.125, 0), new THREE.MeshLambertMaterial(), graves.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
    const GRANITE = [0x2b2d30, 0x55585c, 0x8a8d91, 0xb9b4aa, 0x3d3a37, 0xd6d1c6];
    graves.forEach(([x, y, ang, r], i) => {
      const [wx, wz] = W([x, y]);
      q.setFromAxisAngle(up, ang + Math.PI / 2); m.compose(new THREE.Vector3(wx, 0, wz), q, one);
      stone.setMatrixAt(i, m); slab.setMatrixAt(i, m);
      col.setHex(GRANITE[Math.floor(r * GRANITE.length)]); stone.setColorAt(i, col); slab.setColorAt(i, col);
    });
    stone.computeBoundingSphere(); slab.computeBoundingSphere();
    scene.add(stone, slab);
  }
  // granica dostępnego obszaru: niewidzialna ściana dookoła, na jezdniach biało-czerwone zapory
  const stripes = canvasTex(128, 32, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#d7261e'; g.fillRect(i * w / 8, 0, w / 8, h); } });
  const barrierGeos = [];
  for (let i = 0; i < PLAY_AREA.length; i++) {
    const a = PLAY_AREA[i], b = PLAY_AREA[(i + 1) % PLAY_AREA.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 2);
    for (let k = 0; k < n; k++) {
      const p0 = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], p1 = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n];
      edges.push([W(p0), W(p1), 'koniec mapy']);
      if (onRoad((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 0.5)) {
        const [ax, az] = W(p0), [bx, bz] = W(p1), ang = -Math.atan2(bz - az, bx - ax);
        const g = new THREE.BoxGeometry(Math.hypot(bx - ax, bz - az) + 0.05, 0.35, 0.12); g.rotateY(ang); g.translate((ax + bx) / 2, 1.0, (az + bz) / 2); barrierGeos.push(g);
        if (k % 2 === 0) { const s = new THREE.BoxGeometry(0.12, 1.0, 0.12); s.translate(ax, 0.5, az); barrierGeos.push(s); }
      }
    }
  }
  if (barrierGeos.length) scene.add(new THREE.Mesh(merge(barrierGeos), new THREE.MeshLambertMaterial({ map: stripes })));
  return edges;
}
