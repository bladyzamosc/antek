// Ruch uliczny: auta jeżdżące prawym pasem po ulicach z OSM, skręcające na skrzyżowaniach.
// Auta krążą wokół gracza (dalekie są przenoszone bliżej), hamują przed graczem i przed sobą.
// Rysowane jako instancje (3 typy nadwozia jak na parkingach) - kilka wywołań rysowania na cały ruch.
import * as THREE from './lib/three.module.min.js';
import { makeGenericCarGeometry } from './cars.js';
import { trafficHeight, trafficPitch } from './estakada.js';

const W = (p) => [p[0], -p[1]];
const COLORS = [0xf7f3e8, 0xe8413c, 0x2c7fbf, 0xffc83d, 0x2dbe6c, 0xff8a3d, 0x8e5bd6, 0x1abc9c, 0xff7eb6, 0x34495e, 0xc0262d, 0xf2f2f2];
const N = 25, NEAR = 260, Y = 0.215; // 25 aut w ruchu (było 36 - mniej o 30%)

export function buildTraffic(scene, MAP) {
  // ulice (bez bardzo wąskich dojazdów) i wierzchołki wspólne - tam można skręcić
  const roads = MAP.roads.filter((r) => r.w >= 5).map((r) => ({ P: r.p.map(W), w: r.w, one: !!r.one, bridge: !!r.bridge }));
  const key = (p) => Math.round(p[0] * 2) + ',' + Math.round(p[1] * 2);
  const at = new Map(); // klucz wierzchołka -> [[droga, indeks]]
  roads.forEach((r, ri) => r.P.forEach((p, i) => { const k = key(p); if (!at.has(k)) at.set(k, []); at.get(k).push([ri, i]); }));
  const verts = [...at.values()].map((l) => roads[l[0][0]].P[l[0][1]]);

  const TYPES = [makeGenericCarGeometry('audi', { low: true }), makeGenericCarGeometry('cupra', { low: true }), makeGenericCarGeometry('skoda', { sL: 0.9, sH: 0.92, low: true })];
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const meshes = TYPES.map((g) => { const m = new THREE.InstancedMesh(g, mat, N); m.frustumCulled = false; scene.add(m); return m; });
  const cars = [];
  const eul = new THREE.Euler(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();

  // pozycja na pasie: odcinek i -> i+dir, przesunięcie w prawo o ćwierć szerokości (jednokierunkowe: środek)
  function place(c) {
    const r = roads[c.r], a = r.P[c.i], b = r.P[c.i + c.dir], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const off = r.one ? 0 : r.w / 4;
    // prawa strona przy kierunku (dx,dz) w układzie three.js (patrząc w +z, +x jest po lewej) = (-dz, dx)
    c.x = a[0] + dx * c.t + (-dz / l) * off; c.z = a[1] + dz * c.t + (dx / l) * off;
    c.h = Math.atan2(dx, dz); c.segLen = l;
    c.y = r.bridge ? trafficHeight(c.x, c.z) : 0; c.pitch = r.bridge ? trafficPitch(c.z, c.h) : 0; // estakada
  }
  function spawn(c, px, pz, minD) {
    for (let tries = 0; tries < 60; tries++) {
      const v = verts[Math.floor(Math.random() * verts.length)], d = Math.hypot(v[0] - px, v[1] - pz);
      if (d < minD || d > NEAR - 20) continue;
      const opts = at.get(key(v)), [ri, i] = opts[Math.floor(Math.random() * opts.length)], r = roads[ri];
      const dirs = [1, -1].filter((dd) => i + dd >= 0 && i + dd < r.P.length && !(r.one && dd < 0));
      if (!dirs.length) continue;
      Object.assign(c, { r: ri, i, dir: dirs[Math.floor(Math.random() * dirs.length)], t: 0, v: 0, vmax: 7 + Math.random() * 4 });
      place(c); return true;
    }
    return false;
  }
  for (let k = 0; k < N; k++) {
    const c = { type: k % 3, color: COLORS[Math.floor(Math.random() * COLORS.length)], on: false };
    cars.push(c);
  }
  // indeks instancji w obrębie typu
  const perType = [0, 0, 0]; for (const c of cars) c.slot = perType[c.type]++;
  meshes.forEach((m, ti) => { m.count = perType[ti]; });

  // koniec odcinka: dalej tą samą ulicą albo skręt w inną ulicę przecinającą się w tym wierzchołku
  function nextSegment(c) {
    const r = roads[c.r], j = c.i + c.dir, opts = at.get(key(r.P[j])) || [];
    const cont = j + c.dir >= 0 && j + c.dir < r.P.length;
    const turns = [];
    for (const [ri, i] of opts) {
      if (ri === c.r) continue;
      const rr = roads[ri];
      for (const dd of [1, -1]) if (i + dd >= 0 && i + dd < rr.P.length && !(rr.one && dd < 0)) turns.push([ri, i, dd]);
    }
    if (turns.length && (!cont || Math.random() < 0.35)) { const [ri, i, dd] = turns[Math.floor(Math.random() * turns.length)]; Object.assign(c, { r: ri, i, dir: dd }); }
    else if (cont) c.i = j;
    else if (!r.one) { c.i = j; c.dir = -c.dir; } // ślepa ulica: zawracamy
    else return false;
    c.t = 0; return true;
  }

  return {
    cars,
    // gracz: px, pz; zwraca nic. Auta hamują, gdy przed nimi jest gracz albo inne auto.
    update(dt, px, pz, ph, py = 0) {
      for (const c of cars) {
        if (!c.on || Math.hypot(c.x - px, c.z - pz) > NEAR + 40) { c.on = spawn(c, px, pz, c.on ? 140 : 40); if (!c.on) continue; }
        const fx = Math.sin(c.h), fz = Math.cos(c.h);
        let gap = 1e9; // odległość do przeszkody przed autem (w jego pasie)
        const ahead = (x, z, y = 0) => { if (Math.abs(y - (c.y || 0)) > 2.5) return; const dx = x - c.x, dz = z - c.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (along > 0 && side < 2.6) gap = Math.min(gap, along); };
        ahead(px, pz, py); // gracz: środek, przód i tył auta (szerszy margines - żeby nie wjeżdżać w nas z boku)
        if (ph !== undefined) for (const s of [-2, 2]) ahead(px + Math.sin(ph) * s, pz + Math.cos(ph) * s, py);
        for (const o of cars) if (o !== c && o.on) ahead(o.x, o.z, o.y || 0);
        const target = gap < 7 ? 0 : gap < 18 ? c.vmax * (gap - 7) / 11 : c.vmax;
        c.v += Math.max(-9 * dt, Math.min(3 * dt, target - c.v));
        c.t += (c.v * dt) / c.segLen;
        while (c.t >= 1) { const over = (c.t - 1) * c.segLen; if (!nextSegment(c)) { c.on = false; break; } place(c); c.t = over / c.segLen; }
        if (!c.on) continue;
        place(c);
        if (c.y) q.setFromEuler(eul.set(-c.pitch, c.h, 0, 'YXZ')); else q.setFromAxisAngle(up, c.h);
        m4.compose(new THREE.Vector3(c.x, Y + (c.y || 0), c.z), q, one);
        meshes[c.type].setMatrixAt(c.slot, m4); meshes[c.type].setColorAt(c.slot, col.setHex(c.color));
      }
      for (const c of cars) if (!c.on) { m4.makeScale(0, 0, 0); meshes[c.type].setMatrixAt(c.slot, m4); }
      for (const m of meshes) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    },
    // czy punkt (x,z) z promieniem r dotyka któregoś auta (prostokąt 4,3 x 1,8 m)
    hit(x, z, r, y = 0) { // y: wysokość gracza (estakada) - auta na innym poziomie się nie liczą
      for (const c of cars) {
        if (!c.on || Math.abs((c.y || 0) - y) > 2.5) continue;
        const dx = x - c.x, dz = z - c.z, fx = Math.sin(c.h), fz = Math.cos(c.h);
        if (Math.abs(dx * fx + dz * fz) < 2.15 + r && Math.abs(dx * fz - dz * fx) < 0.9 + r) return true;
      }
      return false;
    },
  };
}
