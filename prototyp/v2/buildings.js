// Budynki (PROTOTYP): ściany budowane ręcznie z atrybutami elewacji (pozycja wzdłuż ściany, wysokość),
// okna/witryny/pasy szkła rysowane w shaderze wg typu budynku, balkony jako instancje, dachy z attyką.
import * as THREE from './lib/three.module.min.js';
import { addChunked } from './chunks.js';

const W = (p) => [p[0], -p[1]];
const STYLE = { apartments: 0, residential: 0, office: 1, retail: 2, commercial: 2, supermarket: 2, warehouse: 3, industrial: 3,
  service: 4, outbuilding: 4, garage: 4, garages: 4, shed: 4, detached: 5, house: 5, semidetached_house: 5, church: 6,
  school: 7, kindergarten: 7, university: 1, college: 1, hospital: 1 };
// Kolorystyka PRAWDZIWYCH Odolan (uwaga Emila): nowe osiedla to biel, jasna szarość,
// grafit, beż i cegła z ciemnymi ramami; starsze bloki szare/beżowe. Źródłem prawdy per
// budynek są kolory ze zdjęć Mapillary (facades.json) - paleta poniżej to tylko zapas
// dla budynków bez zdjęcia, w tych samych, rzeczywistych tonach (bez pastelowej fantazji).
const PALETTE = {
  0: [0xf2f2ef, 0xe9e9e5, 0xdededa, 0xd2d2ce, 0xe7e1d3, 0xdbd3c0, 0xcabfa8, 0xbdbdb8, 0xa7abad, 0x7c8085],
  1: [0xe8eaec, 0xd5d9dc, 0x565b61], 2: [0xf0eee8, 0xe3dccb, 0xb98a6d], 3: [0xc9c9c4, 0xb5b0a2],
  4: [0xe6e3da, 0xd6d0c0], 5: [0xf4f1e8, 0xe9dfca, 0xb98a6d], 6: [0xa9714f], 7: [0xf0eee6, 0xe2dcc8, 0xd8d8d2],
};
// akcenty elewacji jak na Odolanach: grafit, cegła, oliwka, stonowany teal, piasek
const ACCENTS = [0x3a3f45, 0x9c5a44, 0x6b7248, 0x4a6b6e, 0xb09a72, 0x5a6270, 0x8a6a52, 0x44586b];
const ROOFS = [0x3c4046, 0x4a4d52, 0x5d5248, 0x33373d, 0x6b5a4a]; // grafitowe/szare dachy i attyki
const hash2 = (x, z, k = 0) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.7) * 43758.5453; return v - Math.floor(v); };
// kolor ze zdjęcia Mapillary bierzemy wiernie; tylko czyszczenie: lekki lift bardzo ciemnych
// i przycięcie przesadnego nasycenia (zdjęcia w cieniu bywają brudne), bez zmiany odcienia
const stylize = (c) => {
  const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(hsl.s, 0.42), Math.max(0.3, Math.min(0.94, hsl.l * 1.04 + 0.02)));
  return c;
};
const FLOOR = 3.4, COLW = 4.7; // duże, czytelne okna prototypu
const BALC_COLORS = [0x3a3f45, 0xf0f0ec, 0x9c5a44, 0x5a6e5a, 0x4a5a6e, 0xb09a72]; // balustrady: grafit/biel/cegła jak na osiedlach

const facadeShader = (sh) => {
  sh.vertexShader = 'attribute vec2 aFac; attribute vec3 aB; attribute vec4 aGround; attribute vec3 aAccent; varying vec2 vFac; varying vec3 vB; varying float vNy; varying vec4 vGround; varying vec3 vAccent;\n' +
    sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFac = aFac; vB = aB; vNy = normal.y; vGround = aGround; vAccent = aAccent;');
  sh.fragmentShader = 'varying vec2 vFac; varying vec3 vB; varying float vNy; varying vec4 vGround; varying vec3 vAccent;\nfloat hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  if (abs(vNy) < 0.5) {
    float a = vFac.x, y = vFac.y, H = vB.x, fl = vB.z;
    int st = int(vB.y + 0.5);
    bool shop = mod(fl, 2.0) > 0.5, balc = fl > 1.5;
    float fy = fract(y / ${FLOOR.toFixed(1)}), col = floor(a / ${COLW}), fx = fract(a / ${COLW});
    vec3 sky = vec3(0.42, 0.56, 0.66); // szkło okien: stonowany błękit-szarość jak w rzeczywistości
    vec3 c = diffuseColor.rgb;
    c *= 0.965 + 0.055 * step(0.5, fract(a / 9.4)); // pionowe panele elewacji
    if (fy < 0.045 && y > 3.6) c *= 0.86; // cień pod stropem piętra
    if (vGround.a > 0.5 && y < 3.6 && y > 0.45) c = mix(c, vGround.rgb, 0.55);
    if (y > H - 0.85) c = vec3(0.23, 0.25, 0.28); // grafitowa attyka
    else if (y > H - 1.25 && H > 7.0) c = mix(c, vAccent, 0.22); // pas gzymsu w kolorze akcentu budynku
    else if (y < 0.4) c = vec3(0.38, 0.37, 0.36); // szary cokół
    else if (st == 0 || st == 2) {                     // mieszkalne / handlowe
      if (y < 3.6 && (shop || st == 2)) {              // witryny w parterze
        float m = fract(a / 2.0);
        float ah = mod(floor(a / 8.0) * 7.0, 5.0);
        vec3 awn = ah < 0.5 ? vec3(0.72, 0.30, 0.22) : ah < 1.5 ? vec3(0.20, 0.45, 0.38) : ah < 2.5 ? vec3(0.82, 0.58, 0.24) : ah < 3.5 ? vec3(0.25, 0.45, 0.58) : vec3(0.62, 0.36, 0.42); // markizy lokali: kolorowe, ale nie neonowe
        if (y > 3.18) c = vAccent; // kolorowy pas nad witryną (pod szyldem)
        else if (y > 2.78) c = fract(a / 0.85) < 0.5 ? awn : vec3(1.0, 0.98, 0.92); // pasiasta markiza
        else if (m < 0.045 || y < 0.55) c = vec3(0.16, 0.18, 0.20); // grafitowe ramy witryn
        else {
          c = mix(vec3(0.52, 0.66, 0.72), vec3(0.78, 0.86, 0.88), y / 2.8); // szkło witryn
          float poster = hash21(vec2(floor(a / 2.0), floor(a / 8.0)));
          if (poster > 0.45 && m > 0.18 && m < 0.72 && y > 0.95 && y < 2.15) c = poster > 0.78 ? vec3(0.92, 0.72, 0.30) : poster > 0.62 ? vec3(0.85, 0.55, 0.55) : vec3(0.45, 0.68, 0.50); // plakaty w witrynie
          if (mod(a, 8.0) > 3.55 && mod(a, 8.0) < 4.45 && y < 2.45) c = vec3(0.20, 0.22, 0.25); // drzwi lokalu
        }
      } else if (st == 0 && y >= 3.6) {
        float y0 = 0.32, x0 = 0.29;
        float lit = hash21(vec2(col * 3.1, floor(y / ${FLOOR.toFixed(1)}) * 7.7));
        if (fy > y0 && fy < 0.78 && fx > x0 && fx < 1.0 - x0) {
          float e = min(min(fy - y0, 0.78 - fy) * ${FLOOR.toFixed(1)}, min(fx - x0, 1.0 - x0 - fx) * ${COLW});
          vec3 glass = lit > 0.86 ? vec3(0.98, 0.80, 0.52) : mix(sky, vec3(0.68, 0.78, 0.84), fy); // część okien ciepło świeci
          c = e < 0.11 ? vec3(0.17, 0.19, 0.22) : glass; // ciemne ramy okien jak na nowych osiedlach
          if (abs(fx - 0.5) < 0.018 && e >= 0.11) c = vec3(0.25, 0.27, 0.30); // słupek okna
        } else if (lit > 0.6 && fy > y0 && fy < 0.78 && ((fx > x0 - 0.13 && fx < x0 - 0.02) || (fx > 1.0 - x0 + 0.02 && fx < 1.0 - x0 + 0.13))) c = mix(c, vAccent, 0.38); // panel elewacji przy oknie (akcent budynku)
      } else if (st == 0 && y < 3.6) {                 // parter mieszkalny: okna + co jakiś czas drzwi klatki
        if (y > 3.05) c = mix(c, vAccent, 0.28); // pas parteru w akcencie budynku
        else if (mod(col, 7.0) < 0.5) { if (y < 2.45 && fx > 0.24 && fx < 0.76) c = vAccent * 0.75; if (y > 2.45 && y < 2.65) c = vec3(0.23, 0.25, 0.28); }
        else if (fy > 0.32 && fy < 0.8 && fx > 0.27 && fx < 0.73) c = hash21(vec2(col, 4.0)) > 0.75 ? vec3(1.0, 0.78, 0.42) : sky;
      }
    } else if (st == 1) {                              // biurowiec: pasy szkła z podziałami
      if (fy > 0.25 && fy < 0.82 && fract(a / 3.2) > 0.12 && fract(a / 3.2) < 0.88) c = sky; // biurowiec: duże okna zamiast pasów szkła
    } else if (st == 3) {                              // hala: blacha trapezowa + pas okien
      c *= 0.9 + 0.1 * step(0.5, fract(a / 0.35));
      if (y > 3.4 && y < 4.3 && fract(a / 6.0) < 0.6) c = sky;
      if (y < 4.2 && mod(floor(a / 6.0), 5.0) < 0.5 && fract(a / 6.0) < 0.75) c = vec3(0.55, 0.57, 0.6); // brama
    } else if (st == 5) {                              // dom jednorodzinny
      if (fy > 0.3 && fy < 0.78 && fract(a / 3.4) > 0.3 && fract(a / 3.4) < 0.7) c = fract(a / 3.4) < 0.32 || fract(a / 3.4) > 0.68 ? vec3(0.95) : sky;
    } else if (st == 7) {                              // szkoła / przedszkole: szerokie pasy okien + kolorowe panele
      float k = mod(floor(a / 9.0), 3.0);
      vec3 accent = k < 0.5 ? vec3(0.85, 0.68, 0.28) : (k < 1.5 ? vec3(0.42, 0.62, 0.42) : vec3(0.38, 0.52, 0.68));
      if (fract(a / 9.0) < 0.14) c = accent;
      else if (fy > 0.22 && fy < 0.86 && fract(a / 3.0) > 0.06 && fract(a / 3.0) < 0.94) c = fract(a / 1.5) < 0.04 ? vec3(0.9) : sky;
    } else if (st == 6) {                              // kościół: wysokie okna
      if (y > 2.0 && y < H - 3.0 && fract(a / 4.0) > 0.42 && fract(a / 4.0) < 0.58) c = vec3(0.25, 0.3, 0.42);
    }
    c *= 0.88 + 0.12 * min(y / 2.2, 1.0); // miękki cień kontaktowy przy ziemi
    diffuseColor.rgb = c;
  }`);
};

function pointInPoly(P, x, z) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
  }
  return c;
}

export function buildBuildings(scene, MAP, FACADES = {}) {
  const pos = [], nor = [], col = [], fac = [], bAttr = [], gAttr = [], accAttr = [], edgePos = [];
  const roofG = { pos: [], nor: [], col: [] };
  const homeCenter = new THREE.Vector3();
  const edges = [];
  const balconies = [];
  const tmp = new THREE.Color();
  const signPts = MAP.signs.map((s) => W([s.x, s.y]));

  let curGround = [0, 0, 0, 0], curAccent = [0.9, 0.36, 0.24];
  const pushV = (p, n, c, f, b) => { pos.push(...p); nor.push(...n); col.push(c.r, c.g, c.b); fac.push(...f); bAttr.push(...b); gAttr.push(...curGround); accAttr.push(...curAccent); };
  const roofTri = (a, b, c, color, n = [0, 1, 0]) => {
    for (const p of [a, b, c]) { roofG.pos.push(...p); roofG.nor.push(...n); roofG.col.push(color.r, color.g, color.b); }
  };

  MAP.buildings.forEach((bd, idx) => {
    const P = bd.p.map(W);
    const type = bd.t || 'yes';
    let st = STYLE[type] ?? (bd.l >= 3 ? 0 : 4);
    if (type === 'yes' && (bd.l || 0) >= 3) st = 0;
    const cx = P.reduce((s, p) => s + p[0], 0) / P.length, cz = P.reduce((s, p) => s + p[1], 0) / P.length;
    if (bd.home) homeCenter.set(cx, bd.h, cz);

    // wiata (np. nad dystrybutorami): tylko dach na słupach, bez kolizji
    if (type === 'roof') {
      const shape = new THREE.Shape(bd.p.map((p) => new THREE.Vector2(p[0], p[1])));
      const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2);
      const top = Math.max(4.5, bd.h), cc = tmp.setHex(0xeeeeee).clone(), p = g.toNonIndexed().attributes.position.array;
      for (let i = 0; i < p.length; i += 9) {
        roofTri([p[i], top, p[i + 2]], [p[i + 3], top, p[i + 5]], [p[i + 6], top, p[i + 8]], cc);
        roofTri([p[i], top - 0.5, p[i + 2]], [p[i + 6], top - 0.5, p[i + 8]], [p[i + 3], top - 0.5, p[i + 5]], cc, [0, -1, 0]);
      }
      for (const q of P) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.35, top, 0.35), new THREE.MeshLambertMaterial({ color: 0xd8d8d8 }));
        col.position.set(q[0] + (cx - q[0]) * 0.08, top / 2, q[1] + (cz - q[1]) * 0.08); scene.add(col);
      }
      return;
    }

    const pal = PALETTE[st];
    const pick = Math.floor(hash2(cx, cz, idx % 13) * pal.length);
    let base = tmp.setHex(pal[pick]).clone();
    const fz = FACADES[bd.id];
    if (fz) base = stylize(tmp.set(fz.c).clone()); // kolor ze zdjęcia Mapillary = prawda o budynku
    else if (bd.c) base = stylize(tmp.set(bd.c).clone());
    if (bd.home && !fz && !bd.c) base = tmp.setHex(0xe8e4da).clone();
    const accent = new THREE.Color(ACCENTS[Math.floor(hash2(cz, cx, 9) * ACCENTS.length)]);
    curAccent = [accent.r, accent.g, accent.b];
    if (fz?.g) { const gc = stylize(new THREE.Color(fz.g)); curGround = [gc.r, gc.g, gc.b, 1]; } else curGround = [accent.r, accent.g, accent.b, st === 0 || st === 2 ? 1 : 0];
    const levels = bd.l || Math.max(1, Math.round(bd.h / FLOOR));
    const isHouse = st === 5;
    const wallTop = isHouse ? Math.max(3, bd.h - 2.5) : bd.h + 0.5; // attyka 0,5 m nad dachem płaskim
    const hasShop = signPts.some(([x, z]) => pointInPoly(P, x, z));
    let along = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 0.01) continue;
      edges.push([a, b]);
      let nx = -dz / l, nz = dx / l;
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (pointInPoly(P, mx + nx * 0.2, mz + nz * 0.2)) { nx = -nx; nz = -nz; }
      const balc = st === 0 && levels >= 3 && l > 11; // kreskówkowe balkony z kolorowymi balustradami
      const flags = (hasShop ? 1 : 0) + (balc ? 2 : 0);
      const A = [a[0], 0, a[1]], B = [b[0], 0, b[1]], Ct = [b[0], wallTop, b[1]], D = [a[0], wallTop, a[1]];
      const fA = [along, 0], fB = [along + l, 0], fC = [along + l, wallTop], fD = [along, wallTop];
      const bb = [wallTop, st, flags], n = [nx, 0, nz];
      // kolejność wierzchołków tak, by przód ściany był na zewnątrz
      const cross = -dz * nx + dx * nz > 0; // (B-A)x(D-A) ~ (-dz, 0, dx)
      const tris = cross ? [[A, fA], [B, fB], [D, fD], [B, fB], [Ct, fC], [D, fD]] : [[A, fA], [D, fD], [B, fB], [B, fB], [D, fD], [Ct, fC]];
      for (const [p, f] of tris) pushV(p, n, base, f, bb);
      if (wallTop > 6) { // granatowy kontur bryły jak w ilustracji prototypu
        const ox = nx * 0.035, oz = nz * 0.035;
        edgePos.push(a[0] + ox, 0.05, a[1] + oz, a[0] + ox, wallTop, a[1] + oz,
                     a[0] + ox, wallTop, a[1] + oz, b[0] + ox, wallTop, b[1] + oz);
      }
      // balkony: co druga kolumna okien, od 2. piętra (parter i 1. piętro bez balkonów); kolor balustrady wspólny dla bloku
      if (balc) {
        const bcol = BALC_COLORS[Math.floor(hash2(cx, cz, 21) * BALC_COLORS.length)];
        const c0 = Math.ceil(along / COLW), c1 = Math.floor((along + l) / COLW) - 1;
        for (let c = c0; c <= c1; c++) {
          if (c % (window.__LITE ? 4 : 3) !== 0) continue;
          const t = ((c + 0.5) * COLW - along) / l;
          if (t * l < 1.2 || (1 - t) * l < 1.2) continue;
          for (let f = 2; f < levels; f++) balconies.push({ x: a[0] + dx * t + nx * 0.78, z: a[1] + dz * t + nz * 0.78, y: f * FLOOR, rot: Math.atan2(nx, nz), c: bcol });
        }
      }
      along += l;
    }

    // dach
    const roofCol = tmp.setHex(isHouse ? 0x7a5a48 : ROOFS[(idx * 3 + 1) % ROOFS.length]).clone();
    if (isHouse) { // dach kopertowy do środka
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length];
        const A = [a[0], wallTop, a[1]], B = [b[0], wallTop, b[1]], T = [cx, bd.h, cz];
        const n = new THREE.Vector3().crossVectors(new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]), new THREE.Vector3(T[0] - A[0], T[1] - A[1], T[2] - A[2])).normalize();
        if (n.y < 0) roofTri(A, T, B, roofCol, [-n.x, -n.y, -n.z]); else roofTri(A, B, T, roofCol, [n.x, n.y, n.z]);
      }
    } else {
      const g = new THREE.ShapeGeometry(new THREE.Shape(bd.p.map((p) => new THREE.Vector2(p[0], p[1]))));
      g.rotateX(-Math.PI / 2);
      const p = g.toNonIndexed().attributes.position.array;
      for (let i = 0; i < p.length; i += 9) roofTri([p[i], bd.h, p[i + 2]], [p[i + 3], bd.h, p[i + 5]], [p[i + 6], bd.h, p[i + 8]], roofCol);
      // maszynownia windy na wyższych budynkach
      if (bd.h > 14 && pointInPoly(P, cx, cz)) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.6, 3.5), new THREE.MeshLambertMaterial({ color: base.clone().multiplyScalar(0.9) }));
        m.position.set(cx, bd.h + 1.3, cz); scene.add(m);
      }
    }
  });

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aFac', new THREE.Float32BufferAttribute(fac, 2));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(bAttr, 3));
  g.setAttribute('aGround', new THREE.Float32BufferAttribute(gAttr, 4));
  g.setAttribute('aAccent', new THREE.Float32BufferAttribute(accAttr, 3));
  const wallMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  wallMat.onBeforeCompile = facadeShader;
  scene.add(new THREE.Mesh(g, wallMat));
  const eg = new THREE.BufferGeometry();
  eg.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
  scene.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x2c3138, transparent: true, opacity: 0.16 }))); // delikatny kontur bryły

  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(roofG.pos, 3));
  rg.setAttribute('normal', new THREE.Float32BufferAttribute(roofG.nor, 3));
  rg.setAttribute('color', new THREE.Float32BufferAttribute(roofG.col, 3));
  scene.add(new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));

  // balkony: biała płyta + pełna, kolorowa balustrada z jaśniejszym wierzchem (jak w zabawkowym mieście)
  // 2 pudełka na balkon (tyle samo trójkątów co wcześniej), bez przezroczystości - taniej dla telefonu
  if (balconies.length) {
    const slabGeo = new THREE.BoxGeometry(2.7, 0.22, 1.3);
    const railGeo = new THREE.BoxGeometry(2.7, 1.1, 0.12);
    { // wierzch balustrady jaśniejszy (kolor wierzchołków mnożony przez kolor instancji)
      const pos = railGeo.attributes.position, nor = railGeo.attributes.normal, vc = [];
      for (let i = 0; i < pos.count; i++) { const top = nor.getY(i) > 0.5, k = top ? 1.0 : pos.getY(i) > 0 ? 0.92 : 0.8; vc.push(k, k, k); }
      railGeo.setAttribute('color', new THREE.Float32BufferAttribute(vc, 3));
    }
    const slabMat = new THREE.MeshLambertMaterial({ color: 0xe9e9e6 });
    const railMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    const slabs = [], rails = [];
    for (const bl of balconies) {
      q.setFromAxisAngle(up, bl.rot);
      const sx = Math.sin(bl.rot), sz = Math.cos(bl.rot);
      slabs.push({ x: bl.x, z: bl.z, matrix: new THREE.Matrix4().compose(new THREE.Vector3(bl.x, bl.y + 0.1, bl.z), q, one) });
      rails.push({ x: bl.x, z: bl.z, color: new THREE.Color(bl.c), matrix: new THREE.Matrix4().compose(new THREE.Vector3(bl.x + sx * 0.57, bl.y + 0.2 + 0.52, bl.z + sz * 0.57), q, one) });
    }
    addChunked(scene, slabGeo, slabMat, slabs, 300);
    addChunked(scene, railGeo, railMat, rails, 260);
  }
  return { homeCenter, edges, balconyCount: balconies.length };
}
