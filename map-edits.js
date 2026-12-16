// Ręczne zmiany mapy (z uwag zaznaczonych w mapnotes.html -> map_notes.json).
// Nakładane na dane z OSM przy starcie gry, zanim cokolwiek zostanie zbudowane.
// Współrzędne jak w map-data.js: x = wschód, y = północ [m] od domu.
import * as THREE from './lib/three.module.min.js';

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

export function applyMapEdits(MAP) {
  for (const e of MAP_EDITS) {
    const [x0, y0, x1, y1] = e.rect || [0, 0, 0, 0], inR = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    if (e.type === 'trees') {
      let k = 0;
      for (const t of MAP.trees) if (inR(t[0], t[1]) && k++ % e.keepEvery !== 0) t[2] = SHRUB_KIND;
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
  return {
    inBuilding: (x, y, m = 1) => blds.some(({ P, b }) => x > b[0] - m && x < b[2] + m && y > b[1] - m && y < b[3] + m && (inPoly(P, x, y) || edgeDist(P, x, y) < m)),
    nearPath: (x, y, d) => paths.some(([a, b]) => segDist(x, y, a, b) < d),
  };
}

// las: drzewa na siatce ~8 m z losowym przesunięciem; gatunki leśne (dąb, brzoza, świerk, klon, lipa)
function forestTrees(MAP, P) {
  const box = bbox(P), idx = obstacleIndex(MAP, box), out = [], KINDS = [4, 4, 5, 8, 8, 0, 2, 1];
  for (let x = box[0]; x < box[2]; x += 8) for (let y = box[1]; y < box[3]; y += 8) {
    const px = x + (rnd() - 0.5) * 6, py = y + (rnd() - 0.5) * 6;
    if (!inPoly(P, px, py) || idx.inBuilding(px, py, 3) || idx.nearPath(px, py, 2)) continue;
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
  return edges;
}
