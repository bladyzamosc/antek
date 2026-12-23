// Piesi na chodnikach (v2): mała pula osób chodzących po ścieżkach z OSM (MAP.paths)
// w pobliżu gracza. Rysowani jako instancje (6 wywołań rysowania na wszystkich),
// bez kolizji z autem - gdy auto podjeżdża blisko, pieszy zatrzymuje się i odsuwa.
import * as THREE from './lib/three.module.min.js';

const W = (p) => [p[0], -p[1]]; // OSM (wschód, północ) -> świat (x, z)
const SHIRTS = [0xe8413c, 0x2c6fbb, 0x2dbe6c, 0xffc83d, 0xff7eb6, 0x8e5bd6, 0xff8a3d, 0x1abc9c, 0xf2f2f2, 0x34495e];
const PANTS = [0x2b3a55, 0x4a4a4a, 0x6b4a2f, 0x274156, 0x715c3a, 0x1f2a44];
const SKIN = [0xf2c79b, 0xe0ac7e, 0xc68863, 0x8d5a3b];

export function buildPedestrians(scene, MAP, lite) {
  const N = lite ? 14 : 28;
  // odcinki chodników/alejek (bez dróg rowerowych i schodów), tylko sensownej długości
  const segs = [];
  for (const p of MAP.paths) {
    if (p.k !== 'f' && p.k !== 'p') continue;
    const P = p.p.map(W);
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 7) continue;
      segs.push({ a, b, l, mx: (a[0] + b[0]) / 2, mz: (a[1] + b[1]) / 2 });
    }
  }
  if (!segs.length) return { update() {}, count: 0 };

  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const parts = {
    body: new THREE.InstancedMesh(new THREE.CylinderGeometry(0.21, 0.27, 0.72, 8), mat, N),
    head: new THREE.InstancedMesh(new THREE.SphereGeometry(0.19, 10, 8), mat.clone(), N),
    legL: new THREE.InstancedMesh(new THREE.BoxGeometry(0.15, 0.78, 0.17), mat.clone(), N),
    legR: new THREE.InstancedMesh(new THREE.BoxGeometry(0.15, 0.78, 0.17), mat.clone(), N),
    armL: new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.62, 0.13), mat.clone(), N),
    armR: new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.62, 0.13), mat.clone(), N),
    cap: new THREE.InstancedMesh(new THREE.SphereGeometry(0.21, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat.clone(), N),
  };
  for (const m of Object.values(parts)) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }

  const people = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  function spawn(p, px, pz, minD) {
    for (let tries = 0; tries < 40; tries++) {
      const s = segs[Math.floor(Math.random() * segs.length)];
      const d = Math.hypot(s.mx - px, s.mz - pz);
      if (d < minD || d > 150) continue;
      p.seg = s; p.t = rnd(0.1, 0.9); p.dir = Math.random() < 0.5 ? 1 : -1;
      p.speed = rnd(1.05, 1.6); p.side = rnd(-0.55, 0.55); p.phase = rnd(0, 6.28);
      p.shirt = SHIRTS[Math.floor(Math.random() * SHIRTS.length)];
      p.pants = PANTS[Math.floor(Math.random() * PANTS.length)];
      p.skin = SKIN[Math.floor(Math.random() * SKIN.length)];
      p.on = true;
      return true;
    }
    p.on = false;
    return false;
  }
  for (let i = 0; i < N; i++) { const p = { on: false }; people.push(p); }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  // część ciała: pozycja lokalna (x = bok, y = wysokość, z = przód) obrócona o kierunek marszu + wymach kończyny
  function setPart(mesh, i, x, z, heading, lx, ly, lz, swing) {
    const fx = Math.sin(heading), fz = Math.cos(heading), sx = fz, sz = -fx;
    v.set(x + sx * lx + fx * lz, ly, z + sz * lx + fz * lz);
    q.setFromEuler(new THREE.Euler(swing, heading, 0, 'YXZ'));
    m4.compose(v, q, one);
    mesh.setMatrixAt(i, m4);
  }

  return {
    count: N,
    update(dt, px, pz, carSpeed = 0) {
      people.forEach((p, i) => {
        if (!p.on) { spawn(p, px, pz, 25); if (!p.on) { for (const m of Object.values(parts)) m.setMatrixAt(i, zero); return; } }
        const s = p.seg;
        const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1];
        const ux = dx / s.l, uz = dz / s.l;
        let x = s.a[0] + dx * p.t + (-uz) * p.side, z = s.a[1] + dz * p.t + ux * p.side;
        const distCar = Math.hypot(x - px, z - pz);
        if (distCar > 190) { spawn(p, px, pz, 60); return; }
        // auto blisko: pieszy staje i odsuwa się na bok chodnika (bez kolizji)
        const scared = distCar < 5.5 && Math.abs(carSpeed) > 1;
        const vNow = scared ? 0 : p.speed;
        p.t += (p.dir * vNow * dt) / s.l;
        if (p.t > 1 || p.t < 0) { spawn(p, px, pz, 35); return; }
        p.phase += dt * (scared ? 2 : 7.5) * (vNow / 1.3 || 0.25);
        x = s.a[0] + dx * p.t + (-uz) * (p.side + (scared ? Math.sign(p.side || 1) * 0.5 : 0));
        z = s.a[1] + dz * p.t + ux * (p.side + (scared ? Math.sign(p.side || 1) * 0.5 : 0));
        const heading = Math.atan2(ux * p.dir, uz * p.dir);
        const bob = Math.abs(Math.sin(p.phase)) * 0.05;
        const swing = Math.sin(p.phase) * (scared ? 0.08 : 0.55);
        setPart(parts.body, i, x, z, heading, 0, 1.12 + bob, 0, 0);
        setPart(parts.head, i, x, z, heading, 0, 1.68 + bob, 0, 0);
        // nogi/ręce: środek obrotu przesunięty tak, by wymach wyglądał jak krok
        setPart(parts.legL, i, x, z, heading, -0.13, 0.42 + bob * 0.5, Math.sin(p.phase) * 0.22, swing * 0.7);
        setPart(parts.legR, i, x, z, heading, 0.13, 0.42 + bob * 0.5, -Math.sin(p.phase) * 0.22, -swing * 0.7);
        setPart(parts.armL, i, x, z, heading, -0.32, 1.08 + bob, -Math.sin(p.phase) * 0.16, -swing * 0.6);
        setPart(parts.armR, i, x, z, heading, 0.32, 1.08 + bob, Math.sin(p.phase) * 0.16, swing * 0.6);
        setPart(parts.cap, i, x, z, heading, 0, 1.76 + bob, 0, 0);
        parts.body.setColorAt(i, col.setHex(p.shirt));
        parts.armL.setColorAt(i, col.setHex(p.shirt));
        parts.armR.setColorAt(i, col.setHex(p.shirt));
        parts.head.setColorAt(i, col.setHex(p.skin));
        parts.legL.setColorAt(i, col.setHex(p.pants));
        parts.legR.setColorAt(i, col.setHex(p.pants));
        parts.cap.setColorAt(i, col.setHex(p.pants));
      });
      for (const m of Object.values(parts)) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
  };
}
