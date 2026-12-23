// Budynki (PROTOTYP): ściany budowane ręcznie z atrybutami elewacji (pozycja wzdłuż ściany, wysokość),
// okna/witryny/pasy szkła rysowane w shaderze wg typu budynku, balkony jako instancje, dachy z attyką.
import * as THREE from './lib/three.module.min.js';
import { addChunked } from './chunks.js';

const W = (p) => [p[0], -p[1]];
const STYLE = { apartments: 0, residential: 0, office: 1, retail: 2, commercial: 2, supermarket: 2, warehouse: 3, industrial: 3,
  service: 4, outbuilding: 4, garage: 4, garages: 4, shed: 4, detached: 5, house: 5, semidetached_house: 5, church: 6,
  school: 7, kindergarten: 7, university: 1, college: 1, hospital: 1 };
const PALETTE = {
  0: [0xf1f0ec, 0xe3e1dc, 0xd6d2ca, 0xece3d3, 0xc9ccd0, 0xf3ead8, 0xdcd7cf, 0xbfc3c7],
  1: [0xc7ccd2, 0xb8c0c8], 2: [0xe9e6df, 0xdedad2], 3: [0xb9c3cc, 0xc9cfd3, 0x9fb0bd, 0xd0d0cc],
  4: [0xbdb7ab, 0xc8c2b6], 5: [0xefe6d6, 0xf2efe8], 6: [0xb5653f], 7: [0xf1ede4, 0xe8eef1],
};
const FLOOR = 3.0, COLW = 2.7;
// balustrady balkonów: wesołe, ale nie krzykliwe kolory (jeden kolor na blok)
const BALC_COLORS = [0xffc83d, 0xff8a65, 0x7fd1ae, 0x7cc4f2, 0xf2a7c3, 0xb9a6f0];

const facadeShader = (sh) => {
  sh.vertexShader = 'attribute vec2 aFac; attribute vec3 aB; attribute vec4 aGround; varying vec2 vFac; varying vec3 vB; varying float vNy; varying vec4 vGround;\n' +
    sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFac = aFac; vB = aB; vNy = normal.y; vGround = aGround;');
  sh.fragmentShader = 'varying vec2 vFac; varying vec3 vB; varying float vNy; varying vec4 vGround;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  if (abs(vNy) < 0.5) {
    float a = vFac.x, y = vFac.y, H = vB.x, fl = vB.z;
    int st = int(vB.y + 0.5);
    bool shop = mod(fl, 2.0) > 0.5, balc = fl > 1.5;
    float fy = fract(y / ${FLOOR.toFixed(1)}), col = floor(a / ${COLW}), fx = fract(a / ${COLW});
    vec3 sky = mix(vec3(0.16, 0.24, 0.32), vec3(0.62, 0.75, 0.86), smoothstep(0.15, 0.95, fy));
    vec3 c = diffuseColor.rgb;
    if (vGround.a > 0.5 && y < 3.6 && y > 0.45) c = vGround.rgb; // parter w innym kolorze (ze zdjęcia)
    if (y > H - 0.55) c *= 0.82;                       // attyka
    else if (y < 0.45) c *= 0.62;                      // cokół
    else if (st == 0 || st == 2) {                     // mieszkalne / handlowe
      if (y < 3.6 && (shop || st == 2)) {              // witryny w parterze
        float m = fract(a / 2.0);
        c = (m < 0.03 || y > 3.25 || y < 0.6) ? vec3(0.22, 0.23, 0.25) : mix(vec3(0.12, 0.17, 0.2), vec3(0.5, 0.6, 0.66), smoothstep(0.6, 3.2, y));
      } else if (st == 0 && y >= 3.6) {
        bool bcol = balc && mod(col, 2.0) < 0.5;
        float y0 = bcol ? 0.04 : 0.3, x0 = bcol ? 0.16 : 0.24;
        if (fy > y0 && fy < 0.83 && fx > x0 && fx < 1.0 - x0) {
          float e = min(min(fy - y0, 0.83 - fy) * ${FLOOR.toFixed(1)}, min(fx - x0, 1.0 - x0 - fx) * ${COLW});
          c = (e < 0.07 || abs(fx - 0.5) * ${COLW} < 0.035) ? vec3(0.93) : sky;
        }
      } else if (st == 0 && y < 3.6) {                 // parter mieszkalny: okna + co jakiś czas drzwi klatki
        if (mod(col, 7.0) < 0.5) { if (y < 2.4 && fx > 0.25 && fx < 0.75) c = vec3(0.25, 0.22, 0.2); if (y > 2.4 && y < 2.6) c = vec3(0.3); }
        else if (fy > 0.35 && fy < 0.8 && fx > 0.28 && fx < 0.72) c = sky;
      }
    } else if (st == 1) {                              // biurowiec: pasy szkła z podziałami
      if (fy > 0.18 && fy < 0.92) c = fract(a / 1.35) < 0.04 ? vec3(0.55, 0.58, 0.62) : mix(vec3(0.2, 0.3, 0.4), vec3(0.6, 0.72, 0.82), fy);
    } else if (st == 3) {                              // hala: blacha trapezowa + pas okien
      c *= 0.9 + 0.1 * step(0.5, fract(a / 0.35));
      if (y > 3.4 && y < 4.3 && fract(a / 6.0) < 0.6) c = sky;
      if (y < 4.2 && mod(floor(a / 6.0), 5.0) < 0.5 && fract(a / 6.0) < 0.75) c = vec3(0.55, 0.57, 0.6); // brama
    } else if (st == 5) {                              // dom jednorodzinny
      if (fy > 0.3 && fy < 0.78 && fract(a / 3.4) > 0.3 && fract(a / 3.4) < 0.7) c = fract(a / 3.4) < 0.32 || fract(a / 3.4) > 0.68 ? vec3(0.95) : sky;
    } else if (st == 7) {                              // szkoła / przedszkole: szerokie pasy okien + kolorowe panele
      float k = mod(floor(a / 9.0), 3.0);
      vec3 accent = k < 0.5 ? vec3(0.98, 0.78, 0.24) : (k < 1.5 ? vec3(0.36, 0.74, 0.45) : vec3(0.35, 0.6, 0.86));
      if (fract(a / 9.0) < 0.14) c = accent;
      else if (fy > 0.22 && fy < 0.86 && fract(a / 3.0) > 0.06 && fract(a / 3.0) < 0.94) c = fract(a / 1.5) < 0.04 ? vec3(0.9) : sky;
    } else if (st == 6) {                              // kościół: wysokie okna
      if (y > 2.0 && y < H - 3.0 && fract(a / 4.0) > 0.42 && fract(a / 4.0) < 0.58) c = vec3(0.25, 0.3, 0.42);
    }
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
  const pos = [], nor = [], col = [], fac = [], bAttr = [], gAttr = [];
  const roofG = { pos: [], nor: [], col: [] };
  const homeCenter = new THREE.Vector3();
  const edges = [];
  const balconies = [];
  const tmp = new THREE.Color();
  const signPts = MAP.signs.map((s) => W([s.x, s.y]));

  let curGround = [0, 0, 0, 0];
  const pushV = (p, n, c, f, b) => { pos.push(...p); nor.push(...n); col.push(c.r, c.g, c.b); fac.push(...f); bAttr.push(...b); gAttr.push(...curGround); };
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
    let base = bd.c ? tmp.set(bd.c).clone() : tmp.setHex(pal[(idx * 7) % pal.length]).clone();
    const fz = FACADES[bd.id]; // kolor odczytany ze zdjęć ulicy (Mapillary)
    if (fz) base = tmp.set(fz.c).clone();
    else if (bd.home) base = tmp.setHex(0xf0c48a).clone();
    if (fz?.g) { const gc = new THREE.Color(fz.g); curGround = [gc.r, gc.g, gc.b, 1]; } else curGround = [0, 0, 0, 0];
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
      const balc = st === 0 && levels >= 4 && l >= 9;
      const flags = (hasShop ? 1 : 0) + (balc ? 2 : 0);
      const A = [a[0], 0, a[1]], B = [b[0], 0, b[1]], Ct = [b[0], wallTop, b[1]], D = [a[0], wallTop, a[1]];
      const fA = [along, 0], fB = [along + l, 0], fC = [along + l, wallTop], fD = [along, wallTop];
      const bb = [wallTop, st, flags], n = [nx, 0, nz];
      // kolejność wierzchołków tak, by przód ściany był na zewnątrz
      const cross = -dz * nx + dx * nz > 0; // (B-A)x(D-A) ~ (-dz, 0, dx)
      const tris = cross ? [[A, fA], [B, fB], [D, fD], [B, fB], [Ct, fC], [D, fD]] : [[A, fA], [D, fD], [B, fB], [B, fB], [D, fD], [Ct, fC]];
      for (const [p, f] of tris) pushV(p, n, base, f, bb);
      // balkony: co druga kolumna okien, od 2. piętra (parter i 1. piętro bez balkonów); kolor balustrady wspólny dla bloku
      if (balc) {
        const bcol = BALC_COLORS[(idx * 5 + 3) % BALC_COLORS.length];
        const c0 = Math.ceil(along / COLW), c1 = Math.floor((along + l) / COLW) - 1;
        for (let c = c0; c <= c1; c++) {
          if (c % 2 !== 0) continue;
          const t = ((c + 0.5) * COLW - along) / l;
          if (t * l < 1.2 || (1 - t) * l < 1.2) continue;
          for (let f = 2; f < levels; f++) balconies.push({ x: a[0] + dx * t + nx * 0.62, z: a[1] + dz * t + nz * 0.62, y: f * FLOOR, rot: Math.atan2(nx, nz), c: bcol });
        }
      }
      along += l;
    }

    // dach
    const roofCol = tmp.setHex(isHouse ? 0x6d4c3d : bd.home ? 0xc9a27a : 0x9a9c9f).clone();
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
  const wallMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  wallMat.onBeforeCompile = facadeShader;
  scene.add(new THREE.Mesh(g, wallMat));

  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(roofG.pos, 3));
  rg.setAttribute('normal', new THREE.Float32BufferAttribute(roofG.nor, 3));
  rg.setAttribute('color', new THREE.Float32BufferAttribute(roofG.col, 3));
  scene.add(new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));

  // balkony: biała płyta + pełna, kolorowa balustrada z jaśniejszym wierzchem (jak w zabawkowym mieście)
  // 2 pudełka na balkon (tyle samo trójkątów co wcześniej), bez przezroczystości - taniej dla telefonu
  if (balconies.length) {
    const slabGeo = new THREE.BoxGeometry(2.4, 0.2, 1.24);
    const railGeo = new THREE.BoxGeometry(2.4, 1.05, 0.1);
    { // wierzch balustrady jaśniejszy (kolor wierzchołków mnożony przez kolor instancji)
      const pos = railGeo.attributes.position, nor = railGeo.attributes.normal, vc = [];
      for (let i = 0; i < pos.count; i++) { const top = nor.getY(i) > 0.5, k = top ? 1.0 : pos.getY(i) > 0 ? 0.92 : 0.8; vc.push(k, k, k); }
      railGeo.setAttribute('color', new THREE.Float32BufferAttribute(vc, 3));
    }
    const slabMat = new THREE.MeshLambertMaterial({ color: 0xf2efe8 });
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
