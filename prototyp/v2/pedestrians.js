// Piesi na chodnikach (v2): dopracowane, gładkie postacie kreskówkowe jak w prototypie
// (proporcje, włosy/czapka, tułów, ręce z dłońmi, nogi z butami, torby/plecaki, animacja chodu).
// Rysowani jako instancje współdzielonych geometrii (kilkanaście wywołań na wszystkich),
// bez kolizji z autem - gdy auto podjeżdża blisko, pieszy zatrzymuje się i odsuwa.
import * as THREE from './lib/three.module.min.js';

const W = (p) => [p[0], -p[1]]; // OSM (wschód, północ) -> świat (x, z)
// stroje jak prawdziwi przechodnie: stonowane + kilka żywych akcentów
const SHIRTS = [0xc94f42, 0x3d6e96, 0x4c8a5a, 0xe0a83d, 0xd97a9e, 0x7a6aa8, 0xd97a3d, 0x2e8a84,
  0xf0eee8, 0x3a4250, 0x8a4a3d, 0x5a7a4a, 0x2c3e5a, 0xb8b0a0];
const PANTS = [0x2b3a55, 0x3d3d42, 0x6b4a2f, 0x274156, 0x715c3a, 0x1f2a44, 0x5a5a5e, 0x7a8a9a];
const SKIN = [0xf2c79b, 0xe8b88a, 0xd69a6b, 0xb87a4f, 0x8d5a3b];
const HAIR = [0x2a2018, 0x4a3220, 0x7a5230, 0xb88a4f, 0xd9c08a, 0x9a9a9a, 0x5a3a2a];
const SHOES = [0xf0f0f0, 0x2a2a2e, 0xc94f42, 0x3d6e96, 0x8a8a8a];
const BAGS = [0xc94f42, 0x3d6e96, 0xe0a83d, 0x4c8a5a, 0x7a4a6e, 0x3a4250];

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
  if (!segs.length) return { update() {}, count: 0, placeRow() {} };

  const mat = () => new THREE.MeshLambertMaterial({ color: 0xffffff });
  // geometrie z osią obrotu w stawie (biodro/bark), żeby wymach wyglądał jak krok
  const capsule = (r, len, seg = 14) => {
    const g = new THREE.CapsuleGeometry(r, len, 6, seg);
    g.translate(0, -(len / 2 + r * 0.4), 0);
    return g;
  };
  const torsoGeo = new THREE.CapsuleGeometry(0.21, 0.34, 8, 18); torsoGeo.scale(1.22, 1, 0.86);
  const hipsGeo = new THREE.SphereGeometry(0.2, 16, 12); hipsGeo.scale(1.05, 0.72, 0.85);
  const headGeo = new THREE.SphereGeometry(0.165, 20, 16); headGeo.scale(0.94, 1.05, 0.98);
  const hairGeo = new THREE.SphereGeometry(0.175, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58);
  hairGeo.scale(0.98, 1.02, 1.0); hairGeo.rotateX(-0.22); // włosy lekko do tyłu
  const capGeo = new THREE.SphereGeometry(0.18, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const brimGeo = new THREE.CylinderGeometry(0.15, 0.17, 0.025, 18); brimGeo.scale(1, 1, 1.25);
  const shoeGeo = new THREE.SphereGeometry(0.09, 14, 10); shoeGeo.scale(0.85, 0.55, 1.55);
  const bagGeo = new THREE.CapsuleGeometry(0.15, 0.2, 6, 14); bagGeo.scale(1.15, 1, 0.62);
  const shadowGeo = new THREE.CircleGeometry(0.42, 24); shadowGeo.rotateX(-Math.PI / 2);
  const parts = {
    torso: new THREE.InstancedMesh(torsoGeo, mat(), N),
    hips: new THREE.InstancedMesh(hipsGeo, mat(), N),
    head: new THREE.InstancedMesh(headGeo, mat(), N),
    hair: new THREE.InstancedMesh(hairGeo, mat(), N),
    cap: new THREE.InstancedMesh(capGeo, mat(), N),
    brim: new THREE.InstancedMesh(brimGeo, mat(), N),
    legL: new THREE.InstancedMesh(capsule(0.085, 0.52), mat(), N),
    legR: new THREE.InstancedMesh(capsule(0.085, 0.52), mat(), N),
    shoeL: new THREE.InstancedMesh(shoeGeo, mat(), N),
    shoeR: new THREE.InstancedMesh(shoeGeo, mat(), N),
    armL: new THREE.InstancedMesh(capsule(0.062, 0.4), mat(), N),
    armR: new THREE.InstancedMesh(capsule(0.062, 0.4), mat(), N),
    handL: new THREE.InstancedMesh(new THREE.SphereGeometry(0.062, 14, 10), mat(), N),
    handR: new THREE.InstancedMesh(new THREE.SphereGeometry(0.062, 14, 10), mat(), N),
    bag: new THREE.InstancedMesh(bagGeo, mat(), N),
    shadow: new THREE.InstancedMesh(shadowGeo,
      new THREE.MeshBasicMaterial({ color: 0x1c2a1c, transparent: true, opacity: 0.18, depthWrite: false }), N),
  };
  parts.shadow.renderOrder = 1;
  for (const m of Object.values(parts)) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }

  const people = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  function dress(p) {
    p.shirt = pick(SHIRTS); p.pants = pick(PANTS); p.skin = pick(SKIN);
    p.hair = pick(HAIR); p.shoes = pick(SHOES); p.bagCol = pick(BAGS);
    p.capCol = pick(SHIRTS);
    p.hasCap = Math.random() < 0.34;
    p.hasBag = Math.random() < 0.45;
    p.scale = Math.random() < 0.14 ? rnd(0.76, 0.86) : rnd(1.0, 1.14); // czasem dziecko; dorośli lekko więksi dla czytelności
  }
  function spawn(p, px, pz, minD) {
    for (let tries = 0; tries < 40; tries++) {
      const s = segs[Math.floor(Math.random() * segs.length)];
      const d = Math.hypot(s.mx - px, s.mz - pz);
      if (d < minD || d > 150) continue;
      p.seg = s; p.t = rnd(0.1, 0.9); p.dir = Math.random() < 0.5 ? 1 : -1;
      p.speed = rnd(1.05, 1.6); p.side = rnd(-0.55, 0.55); p.phase = rnd(0, 6.28);
      dress(p);
      p.on = true;
      return true;
    }
    p.on = false;
    return false;
  }
  for (let i = 0; i < N; i++) people.push({ on: false });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  const v = new THREE.Vector3(), sv = new THREE.Vector3(), col = new THREE.Color();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  // część ciała: pozycja lokalna (x = bok, y = wysokość, z = przód) obrócona o kierunek marszu;
  // swing = wymach w stawie, roll = przechył na boki, s = skala postaci
  function setPart(mesh, i, x, z, heading, lx, ly, lz, swing, s, roll = 0) {
    const fx = Math.sin(heading), fz = Math.cos(heading), sx = fz, sz = -fx;
    v.set(x + (sx * lx + fx * lz) * s, ly * s, z + (sz * lx + fz * lz) * s);
    q.setFromEuler(new THREE.Euler(swing, heading, roll, 'YXZ'));
    m4.compose(v, q, sv.set(s, s, s));
    mesh.setMatrixAt(i, m4);
  }
  const hide = (mesh, i) => mesh.setMatrixAt(i, zero);

  return {
    count: N,
    // test/screenshot: ustaw kilka osób w rządku przed autem, idących w jego stronę
    placeRow(x, z, heading) {
      const fx = Math.sin(heading), fz = Math.cos(heading), sx = fz, sz = -fx;
      for (let i = 0; i < Math.min(8, N); i++) {
        const p = people[i], off = (i - 3.5) * 1.7;
        const ax = x + fx * 9 + sx * off, az = z + fz * 9 + sz * off;
        p.seg = { a: [ax + fx * 30, az + fz * 30], b: [ax - fx * 30, az - fz * 30], l: 60, mx: ax, mz: az };
        p.t = 0.5; p.dir = 1; p.speed = 1.25; p.side = 0; p.phase = i * 0.9;
        dress(p); p.on = true;
      }
    },
    update(dt, px, pz, carSpeed = 0) {
      people.forEach((p, i) => {
        if (!p.on) { spawn(p, px, pz, 25); if (!p.on) { for (const m of Object.values(parts)) hide(m, i); return; } }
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
        p.phase += dt * (scared ? 1.6 : 7.6) * (vNow / 1.3 || 0.22);
        x = s.a[0] + dx * p.t + (-uz) * (p.side + (scared ? Math.sign(p.side || 1) * 0.5 : 0));
        z = s.a[1] + dz * p.t + ux * (p.side + (scared ? Math.sign(p.side || 1) * 0.5 : 0));
        const heading = Math.atan2(ux * p.dir, uz * p.dir);
        const sc = p.scale || 1;
        const ph = p.phase, sw = Math.sin(ph), cw = Math.cos(ph);
        const bob = Math.abs(cw) * 0.045;
        const swing = sw * (scared ? 0.06 : 0.52);
        const lean = scared ? 0 : 0.06 + Math.abs(sw) * 0.03; // lekki pochylenie w marszu
        const roll = cw * (scared ? 0.01 : 0.045);            // kołysanie bioder
        // nogi: biodro na 0,88; but podąża za stopą (przybliżenie łuku kroku)
        for (const [leg, shoe, side, sgn] of [[parts.legL, parts.shoeL, -0.11, 1], [parts.legR, parts.shoeR, 0.11, -1]]) {
          const a = swing * sgn;
          setPart(leg, i, x, z, heading, side, 0.88 + bob * 0.6, 0, a, sc);
          const lift = Math.max(0, Math.cos(ph * sgn)) * 0.07 * (scared ? 0 : 1);
          setPart(shoe, i, x, z, heading, side, 0.055 + lift, Math.sin(a) * 0.72 + 0.05, a * 0.35, sc);
        }
        setPart(parts.hips, i, x, z, heading, 0, 0.92 + bob, 0, lean * 0.4, sc, roll);
        setPart(parts.torso, i, x, z, heading, 0, 1.18 + bob, 0.01, lean, sc, roll * 0.6);
        // ręce: bark na 1,4; wymach przeciwny do nóg, dłoń na końcu ręki
        for (const [arm, hand, side, sgn] of [[parts.armL, parts.handL, -0.27, -1], [parts.armR, parts.handR, 0.27, 1]]) {
          const a = swing * 0.78 * sgn;
          setPart(arm, i, x, z, heading, side, 1.4 + bob, 0, a, sc, side * 0.35);
          setPart(hand, i, x, z, heading, side * 1.12, 1.4 - 0.56 * Math.cos(a) + bob, Math.sin(a) * 0.56, 0, sc);
        }
        const headY = 1.62 + bob * 1.15;
        setPart(parts.head, i, x, z, heading, 0, headY, 0.015, lean * 0.5, sc, roll * 0.4);
        if (p.hasCap) {
          hide(parts.hair, i);
          setPart(parts.cap, i, x, z, heading, 0, headY + 0.035, 0.01, lean * 0.5, sc);
          setPart(parts.brim, i, x, z, heading, 0, headY + 0.055, 0.17, lean * 0.5 - 0.1, sc);
        } else {
          hide(parts.cap, i); hide(parts.brim, i);
          setPart(parts.hair, i, x, z, heading, 0, headY + 0.028, -0.012, lean * 0.5, sc);
        }
        if (p.hasBag) setPart(parts.bag, i, x, z, heading, 0, 1.16 + bob, -0.24, lean, sc, roll * 0.6);
        else hide(parts.bag, i);
        // miękki cień kontaktowy
        m4.compose(v.set(x + 0.14, 0.24, z + 0.1), q.identity(), sv.set(sc, 1, sc * 1.25));
        parts.shadow.setMatrixAt(i, m4);
        parts.torso.setColorAt(i, col.setHex(p.shirt));
        parts.armL.setColorAt(i, col.setHex(p.shirt));
        parts.armR.setColorAt(i, col.setHex(p.shirt));
        parts.hips.setColorAt(i, col.setHex(p.pants));
        parts.legL.setColorAt(i, col.setHex(p.pants));
        parts.legR.setColorAt(i, col.setHex(p.pants));
        parts.head.setColorAt(i, col.setHex(p.skin));
        parts.handL.setColorAt(i, col.setHex(p.skin));
        parts.handR.setColorAt(i, col.setHex(p.skin));
        parts.hair.setColorAt(i, col.setHex(p.hair));
        parts.cap.setColorAt(i, col.setHex(p.capCol));
        parts.brim.setColorAt(i, col.setHex(p.capCol));
        parts.shoeL.setColorAt(i, col.setHex(p.shoes));
        parts.shoeR.setColorAt(i, col.setHex(p.shoes));
        parts.bag.setColorAt(i, col.setHex(p.bagCol));
      });
      for (const m of Object.values(parts)) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
  };
}
