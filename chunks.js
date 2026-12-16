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
    scene.add(mesh);
    registry.push({ mesh, x: cx / list.length, z: cz / list.length, maxDist });
  }
}

// pojedyncze obiekty (szyldy, przystanki, światła...) - ukrywane, gdy są daleko
export function registerFar(obj, maxDist) { registry.push({ mesh: obj, x: obj.position.x, z: obj.position.z, maxDist: maxDist - CHUNK * 0.7 }); }

export function updateChunks(camera) {
  for (const c of registry) c.mesh.visible = Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < c.maxDist + CHUNK * 0.7;
}
