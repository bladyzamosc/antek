// Dzielenie instancji (drzewa, auta) na kwadraty terenu: dalekie kwadraty i te poza ekranem nie są rysowane.
import * as THREE from './lib/three.module.min.js';

const registry = [];
const CHUNK = 160;

// items: [{ x, z, matrix: Matrix4, color?: Color }]
export function addChunked(scene, geo, mat, items, maxDist, opts = {}) {
  const groups = new Map();
  for (const it of items) {
    const k = Math.floor(it.x / CHUNK) + ',' + Math.floor(it.z / CHUNK);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }
  for (const [, list] of groups) {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    let cx = 0, cz = 0;
    list.forEach((it, i) => { mesh.setMatrixAt(i, it.matrix); if (it.color) mesh.setColorAt(i, it.color); cx += it.x; cz += it.z; });
    mesh.computeBoundingSphere(); // pozwala Three.js pominąć kwadrat poza ekranem
    if (opts.renderOrder) mesh.renderOrder = opts.renderOrder;
    if (opts.tag) mesh.userData.tag = opts.tag; // np. 'tree' - do podglądu stylów (style.js)
    scene.add(mesh);
    registry.push({ mesh, x: cx / list.length, z: cz / list.length, maxDist });
  }
}

// pojedyncze obiekty (szyldy, przystanki, światła...) - ukrywane, gdy są daleko
export function registerFar(obj, maxDist) { registry.push({ mesh: obj, x: obj.position.x, z: obj.position.z, maxDist: maxDist - CHUNK * 0.7 }); }

export function updateChunks(camera) {
  for (const c of registry) c.mesh.visible = Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < c.maxDist * VIEW + CHUNK * 0.7;
}

// zasięg widzenia (1 = pełny; na telefonach mniej - patrz game.js)
let VIEW = 1;
export function setViewScale(s) { VIEW = s; }

// Duże sklejone bryły (wszystkie budynki, jezdnie, trawniki...) tniemy na kwadraty CHUNK x CHUNK,
// żeby Three.js mógł pominąć te za kamerą / za mgłą (inaczej cała mapa jest rysowana zawsze).
export function splitLargeMeshes(scene, maxDist, minRadius = CHUNK) {
  const big = [];
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry?.attributes?.position) return;
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (tris > 3000 && g.boundingSphere.radius > minRadius && o.parent === scene && o.position.lengthSq() === 0 && o.rotation.x === 0 && o.rotation.y === 0 && o.rotation.z === 0) big.push(o);
  });
  for (const o of big) {
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, P = g.attributes.position.array;
    const names = Object.keys(g.attributes), cells = new Map(), tris = P.length / 9;
    for (let t = 0; t < tris; t++) {
      const cx = (P[t * 9] + P[t * 9 + 3] + P[t * 9 + 6]) / 3, cz = (P[t * 9 + 2] + P[t * 9 + 5] + P[t * 9 + 8]) / 3;
      const k = Math.floor(cx / CHUNK) + ',' + Math.floor(cz / CHUNK);
      if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t);
    }
    if (cells.size < 2) continue;
    for (const [, list] of cells) {
      const sub = new THREE.BufferGeometry();
      for (const n of names) {
        const a = g.attributes[n], s = a.itemSize, src = a.array, dst = new src.constructor(list.length * 3 * s);
        list.forEach((t, i) => dst.set(src.subarray(t * 3 * s, (t + 1) * 3 * s), i * 3 * s));
        sub.setAttribute(n, new THREE.BufferAttribute(dst, s, a.normalized));
      }
      sub.computeBoundingSphere();
      const m = new THREE.Mesh(sub, o.material); m.renderOrder = o.renderOrder; m.userData = o.userData;
      scene.add(m);
      registry.push({ mesh: m, x: sub.boundingSphere.center.x, z: sub.boundingSphere.center.z, maxDist: maxDist + sub.boundingSphere.radius - CHUNK * 0.7 });
    }
    scene.remove(o); if (g !== o.geometry) g.dispose(); o.geometry.dispose();
  }
}
