// Parkingi z OSM: białe linie miejsc + zaparkowane auta (instancje). Zwraca prostokąty aut do kolizji.
import * as THREE from './lib/three.module.min.js';
import { makeGenericCarGeometry } from './cars.js';
import { addChunked } from './chunks.js';

const W = (p) => [p[0], -p[1]];
const R = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const CAR_COLORS = [0xf7f3e8, 0xe8413c, 0x2c7fbf, 0xffc83d, 0x2dbe6c, 0xff8a3d, 0x8e5bd6, 0x1abc9c, 0xff7eb6, 0x34495e, 0xe8e4d8, 0x4e5359];

// najmniejszy prostokąt obejmujący wielokąt (sprawdzamy kierunki krawędzi)
function minRect(P) {
  let best = null;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.5) continue;
    const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, vx = -uz, vz = ux;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of P) { const u = p[0] * ux + p[1] * uz, v = p[0] * vx + p[1] * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, ux, uz, vx, vz, u0, u1, v0, v1 };
  }
  if (!best) return null;
  // oś "u" = dłuższy bok
  if (best.u1 - best.u0 < best.v1 - best.v0) {
    const b = best;
    return { ux: b.vx, uz: b.vz, vx: -b.ux, vz: -b.uz, u0: b.v0, u1: b.v1, v0: -b.u1, v1: -b.u0 };
  }
  return best;
}

const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };

export function buildParking(scene, MAP, avoid) {
  const lines = [], cars = [];
  // budynki w siatce 30 m - auta i linie nie mogą wchodzić w budynek
  const BC = 30, bgrid = new Map();
  for (const b of MAP.buildings) {
    if (b.t === 'roof') continue; // wiata - pod nią można stać
    const P = b.p.map(W), xs = P.map((q) => q[0]), zs = P.map((q) => q[1]);
    for (let gx = Math.floor(Math.min(...xs) / BC); gx <= Math.floor(Math.max(...xs) / BC); gx++)
      for (let gz = Math.floor(Math.min(...zs) / BC); gz <= Math.floor(Math.max(...zs) / BC); gz++) { const k = gx + ',' + gz; if (!bgrid.has(k)) bgrid.set(k, []); bgrid.get(k).push(P); }
  }
  const inBuilding = (x, z) => (bgrid.get(Math.floor(x / BC) + ',' + Math.floor(z / BC)) || []).some((P) => inPoly(P, x, z));
  const lots = MAP.areas.filter((a) => a.k === 'parking');
  lots.forEach((lot, li) => {
    const P = lot.p.map(W), r = minRect(P);
    if (!r) return;
    const L = r.u1 - r.u0, D = r.v1 - r.v0;
    if (L < 4 || D < 1.8) return;
    const at = (u, v) => [r.ux * u + r.vx * v, r.uz * u + r.vz * v];
    const rows = [];
    if (D < 3.8) rows.push({ v0: r.v0, v1: r.v1, parallel: true });                       // równoległe wzdłuż ulicy
    else if (D < 11) rows.push({ v0: r.v0, v1: r.v0 + Math.min(D, 5.2), parallel: false }); // jeden rząd prostopadle
    else { rows.push({ v0: r.v0, v1: r.v0 + 5.0, parallel: false }); rows.push({ v0: r.v1 - 5.0, v1: r.v1, parallel: false }); }
    for (const row of rows) {
      const step = row.parallel ? 5.6 : 2.5, n = Math.floor(L / step), off = (L - n * step) / 2;
      for (let k = 0; k <= n; k++) { // linie między miejscami (tylko w obrysie parkingu, nie w budynku)
        const u = r.u0 + off + k * step, l0 = at(u, row.v0), l1 = at(u, row.v1), m = [(l0[0] + l1[0]) / 2, (l0[1] + l1[1]) / 2];
        if (!inPoly(P, ...m) || inBuilding(...m)) continue;
        lines.push([l0, l1]);
      }
      for (let k = 0; k < n; k++) {
        const seed = li * 131 + k * 7 + (row.v0 > r.v0 ? 3 : 0);
        if (R(seed, 1) > 0.43) continue; // ok. 43% miejsc zajętych (o 30% mniej aut niż było)
        const u = r.u0 + off + (k + 0.5) * step, v = (row.v0 + row.v1) / 2;
        const [x, z] = at(u, v);
        if (avoid && avoid(x, z)) continue; // nie stawiamy aut na jezdni
        const rot = row.parallel ? Math.atan2(r.ux, r.uz) : Math.atan2(r.vx, r.vz) + (R(seed, 2) > 0.5 ? Math.PI : 0);
        // środek w obrysie parkingu, a środek i narożniki auta (4,3 x 1,8 m) poza budynkami
        const fx = Math.sin(rot), fz = Math.cos(rot), pts = [[0, 0], [2.1, 0.85], [2.1, -0.85], [-2.1, 0.85], [-2.1, -0.85]].map(([a2, b2]) => [x + fx * a2 + fz * b2, z + fz * a2 - fx * b2]);
        if (!inPoly(P, x, z) || pts.some((q) => inBuilding(...q))) continue;
        cars.push({ x, z, rot, color: CAR_COLORS[Math.floor(R(seed, 3) * CAR_COLORS.length)], type: Math.floor(R(seed, 4) * 3) });
      }
    }
  });

  // linie miejsc parkingowych (płaskie paski)
  const pos = [], up = [0, 1, 0];
  const nor = [];
  for (const [a, b] of lines) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * 0.06, nz = (dx / l) * 0.06;
    const q = [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]];
    for (const t of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
      const upw = (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) - (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) > 0;
      for (const p of upw ? t : [t[0], t[2], t[1]]) { pos.push(p[0], 0.215, p[1]); nor.push(...up); }
    }
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  lg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  scene.add(new THREE.Mesh(lg, new THREE.MeshLambertMaterial({ color: 0xf4f4f4 })));

  // zaparkowane auta: 3 typy nadwozia (SUV, crossover, kompakt) jako instancje, kolor z instancji
  const TYPES = [makeGenericCarGeometry('audi', { low: true }), makeGenericCarGeometry('cupra', { low: true }), makeGenericCarGeometry('skoda', { sL: 0.9, sH: 0.92, low: true })];
  const carMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), axis = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  TYPES.forEach((geo, ti) => {
    const items = cars.filter((car) => car.type === ti).map((car) => {
      q.setFromAxisAngle(axis, car.rot);
      return { x: car.x, z: car.z, matrix: new THREE.Matrix4().compose(new THREE.Vector3(car.x, 0.215, car.z), q, one), color: new THREE.Color(car.color) };
    });
    if (items.length) addChunked(scene, geo, carMat, items, 230); // auta widać do ok. 230 m
  });
  // prostokąty aut do kolizji (krawędzie)
  const edges = [];
  for (const car of cars) {
    const fx = Math.sin(car.rot), fz = Math.cos(car.rot), sx = fz, sz = -fx, hl = 2.15, hw = 0.89;
    const pts = [[hl, hw], [hl, -hw], [-hl, -hw], [-hl, hw]].map(([a, b]) => [car.x + fx * a + sx * b, car.z + fz * a + sz * b]);
    for (let i = 0; i < 4; i++) edges.push([pts[i], pts[(i + 1) % 4]]);
  }
  return { count: cars.length, edges };
}
