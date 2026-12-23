// Drzewa wg gatunków z inwentaryzacji (OSM): każdy rodzaj ma własny kształt korony, kolor i wysokość.
// Korona = kilka "kul" (dwudziestościanów) w układzie typowym dla gatunku; instancje per rodzaj.
import * as THREE from './lib/three.module.min.js';
import { addChunked } from './chunks.js';

// blobs: [x, y, z, sx, sy, sz] w jednostkach wysokości drzewa (H = 1)
const KINDS = {
  0: { name: 'klon', H: 12, hsl: [0.28, 0.62, 0.42], blobs: [[0, .62, 0, .32, .28, .32], [.15, .72, .05, .2, .18, .2], [-.14, .7, -.08, .2, .18, .2], [.05, .82, -.1, .18, .15, .18], [-.08, .55, .15, .2, .16, .2]] },
  1: { name: 'jesion', H: 16, hsl: [0.25, 0.58, 0.48], blobs: [[0, .66, 0, .22, .3, .22], [.16, .75, .06, .15, .2, .15], [-.15, .6, -.05, .15, .18, .15], [.05, .86, -.1, .14, .14, .14], [-.06, .5, .14, .14, .14, .14], [.12, .5, -.12, .12, .12, .12]] },
  2: { name: 'lipa', H: 14, hsl: [0.3, 0.62, 0.37], blobs: [[0, .58, 0, .36, .34, .36], [0, .82, 0, .24, .18, .24], [.18, .6, .1, .2, .2, .2], [-.18, .62, -.08, .2, .2, .2]] },
  3: { name: 'żywotnik', H: 6, hsl: [0.36, 0.45, 0.24], trunk: 0.12, blobs: [[0, .35, 0, .2, .3, .2], [0, .6, 0, .15, .25, .15], [0, .82, 0, .08, .18, .08]] },
  4: { name: 'dąb', H: 15, hsl: [0.27, 0.58, 0.37], blobs: [[0, .6, 0, .4, .25, .4], [.25, .65, .1, .22, .2, .22], [-.25, .63, -.1, .22, .2, .22], [.05, .78, -.15, .25, .17, .25], [-.1, .52, .22, .2, .15, .2]] },
  5: { name: 'brzoza', H: 13, hsl: [0.22, 0.62, 0.52], bark: 0xeeeae2, blobs: [[0, .65, 0, .17, .3, .17], [.08, .82, .04, .1, .14, .1], [-.08, .5, -.05, .12, .16, .12]] },
  6: { name: 'jabłoń', H: 6, hsl: [0.3, 0.45, 0.38], blobs: [[0, .6, 0, .38, .3, .38], [.15, .72, 0, .22, .18, .22], [-.12, .7, .1, .22, .18, .22]] },
  7: { name: 'topola', H: 22, hsl: [0.26, 0.45, 0.36], blobs: [[0, .55, 0, .12, .4, .12], [0, .8, 0, .09, .2, .09], [.04, .35, .02, .11, .2, .11]] },
  8: { name: 'świerk', H: 14, hsl: [0.4, 0.4, 0.22], trunk: 0.15, blobs: [[0, .3, 0, .26, .15, .26], [0, .48, 0, .21, .14, .21], [0, .64, 0, .16, .13, .16], [0, .79, 0, .1, .12, .1], [0, .92, 0, .05, .08, .05]] },
  9: { name: 'wiąz', H: 15, hsl: [0.28, 0.58, 0.4], blobs: [[0, .75, 0, .38, .18, .38], [.2, .66, .05, .2, .16, .2], [-.2, .68, -.05, .2, .16, .2], [0, .85, 0, .22, .12, .22]] },
  10: { name: 'klon srebrzysty', H: 14, hsl: [0.22, 0.4, 0.46], blobs: [[0, .62, 0, .3, .26, .3], [.22, .7, .08, .18, .18, .18], [-.2, .55, -.1, .18, .16, .18], [.05, .82, -.05, .16, .12, .16]] },
  11: { name: 'kasztanowiec', H: 15, hsl: [0.3, 0.62, 0.35], blobs: [[0, .6, 0, .4, .32, .4], [0, .82, 0, .26, .16, .26], [.2, .55, .15, .18, .18, .18]] },
  12: { name: 'jabłoń purpurowa', H: 6, hsl: [0.97, 0.35, 0.32], blobs: [[0, .6, 0, .38, .3, .38], [.15, .72, 0, .22, .18, .22], [-.12, .7, .1, .22, .18, .22]] },
  13: { name: 'duży krzew', H: 1.7, hsl: [0.29, 0.6, 0.38], trunk: 0.02, shrub: true, blobs: [[0, .45, 0, .75, .45, .7], [.55, .35, .2, .5, .35, .5], [-.5, .38, -.15, .55, .38, .5], [.1, .7, -.1, .45, .3, .45]] },
};
const COMMON = [0, 1, 2, 9, 10];

function rand(i, k) { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }

function kindGeometry(kind) {
  const parts = [], col = new THREE.Color();
  const conifer = kind.name === 'świerk' || kind.name === 'żywotnik' || kind.name === 'topola';
  // Korona w proporcjach prototypu: zwarta, okrągła kula (lub kilka kul) wysoko na pniu,
  // a nie szeroki niski kopiec. Wymiary liczymy najpierw po przeskalowaniu brył,
  // żeby dół korony dało się precyzyjnie unieść nad ziemię dla każdego gatunku.
  const rawBlobs = conifer ? kind.blobs : kind.blobs.slice(0, 3);
  const widthScale = kind.shrub ? 0.28 : 0.62;
  const heightScale = kind.shrub ? 0.45 : conifer ? 0.9 : 0.78;
  const offsetScale = kind.shrub ? 0.35 : 0.55;
  let blobs = rawBlobs.map(([x, y, z, sx, sy, sz]) => [
    x * offsetScale, y, z * offsetScale,
    sx * widthScale, sy * heightScale, sz * widthScale,
  ]);
  // Dół korony: min. 38% wysokości drzewa (przy H>=6 m daje >=2,28 m),
  // mały krzew zamieniamy w małe drzewko z dołem korony na 48% z ~5 m, czyli ok. 2,4 m.
  const minBottom = kind.shrub ? 0.48 : 0.38;
  const lift = Math.max(0, minBottom - Math.min(...blobs.map((b) => b[1] - b[4])));
  if (lift > 0) blobs = blobs.map(([x, y, z, sx, sy, sz]) => [x, y + lift, z, sx, sy, sz]);
  const crownBottom = Math.min(...blobs.map((b) => b[1] - b[4]));
  // Wyraźny brązowy pień od ziemi aż w głąb korony + dwa krótkie konary.
  const trunkH = crownBottom + 0.18;
  const trunk = new THREE.CylinderGeometry(0.026, 0.04, trunkH, 12, 1, true);
  trunk.translate(0, trunkH / 2, 0);
  const bark = new THREE.Color(kind.bark ?? 0x7a5a3d);
  parts.push([trunk, () => bark]);
  for (const s of [-1, 1]) {
    const br = new THREE.CylinderGeometry(0.008, 0.014, 0.2, 8);
    br.translate(0, 0.1, 0);
    br.rotateZ(s * 0.65);
    br.translate(0, Math.max(0.3, crownBottom - 0.04), 0);
    parts.push([br, () => bark]);
  }
  blobs.forEach(([x, y, z, sx, sy, sz], bi) => {
    // gładka kula zamiast fasetowanego dwudziestościanu (uwaga Emila: wygładzenie jak w prototypie)
    const g = new THREE.SphereGeometry(1, 18, 14);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    const [h, s, l] = kind.hsl, jit = (rand(bi, 3) - 0.5) * 0.05;
    parts.push([g, (py) => col.setHSL(h + jit * 0.3, Math.min(0.72, s + 0.14), Math.min(0.58, l * (0.86 + 0.38 * Math.max(0, (py - (y - sy)) / (2 * sy))) + jit + 0.03))]);
  });
  // scalenie z zachowaniem indeksów i normalnych = gładkie cieniowanie (smooth normals)
  const pos = [], nor = [], colors = [], idx = [];
  for (const [g0, cf] of parts) {
    const base = pos.length / 3, p = g0.attributes.position.array, n = g0.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]);
      const c = cf(p[i + 1]); colors.push(c.r, c.g, c.b);
    }
    const gi = g0.index.array;
    for (let i = 0; i < gi.length; i++) idx.push(gi[i] + base);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  out.setIndex(idx);
  const radius = Math.max(...blobs.map((b) => Math.hypot(b[0], b[2]) + Math.max(b[3], b[5])));
  return { geo: out, radius };
}

// nearestRoad (z details.js): drzewa stojące na jezdni (niedokładne punkty OSM) pomijamy
// pnie drzew i krzaki (x, z, promień) - do kolizji w game.js
export const TREE_POINTS = [];

export function buildTrees(scene, trees, nearestRoad) {
  const groups = new Map();
  trees.forEach((t, i) => {
    if (t[2] < 0 && i % 3 !== 0) return; // drzewa bez gatunku: co trzecie (te z inwentaryzacji - wszystkie)
    if (nearestRoad) { const r = nearestRoad(t[0], -t[1], 0, 20); if (r && r.d < r.w / 2 + 1.0) return; }
    const k = t[2] >= 0 ? t[2] : COMMON[Math.floor(rand(i, 1) * COMMON.length)];
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push([t[0], -t[1], i, t[3] === 1]);
  });
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); // gładkie cieniowanie koron
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x1f3a1a, transparent: true, opacity: 0.16, depthWrite: false });
  const shadowGeo = new THREE.CircleGeometry(1, 28); shadowGeo.rotateX(-Math.PI / 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  let total = 0;
  for (const [k, list] of groups) {
    const kind = KINDS[k], { geo, radius } = kindGeometry(kind);
    const items = [], shadows = [];
    list.forEach(([x, z, i, young]) => {
      // Wysokości jak w prototypie (nie 12-22 m): korona ma być lizakiem nad chodnikiem,
      // a jej dół (38% H, krzew 48% H) zawsze co najmniej ok. 2,3 m nad ziemią.
      const H = kind.shrub
        ? 4.8 + rand(i, 2) * 0.8
        : Math.min(kind.name === 'topola' || kind.name === 'świerk' ? 11.5 : 9.5,
            Math.max(6, kind.H * (0.75 + rand(i, 2) * 0.5) * (young ? 0.65 : 1)));
      TREE_POINTS.push([x, z, kind.shrub ? 0.9 : 0.35]);
      const sq = 0.9 + rand(i, 4) * 0.25;
      q.setFromAxisAngle(up, rand(i, 5) * Math.PI * 2);
      items.push({ x, z, matrix: new THREE.Matrix4().compose(p.set(x, 0, z), q, s.set(H * sq, H, H * sq)),
        color: new THREE.Color(0.88 + rand(i, 6) * 0.32, 1.0 + rand(i, 7) * 0.18, 0.78 + rand(i, 8) * 0.22) });
      const r = radius * H * sq * 0.9;
      shadows.push({ x, z, matrix: new THREE.Matrix4().compose(p.set(x + 0.6, 0.13, z + 0.4), q.identity(), s.set(r, 1, r)) });
    });
    if (!window.__LITE) addChunked(scene, shadowGeo, shadowMat, shadows, 180, { renderOrder: 1 }); // na telefonie bez cieni (mniej rysowania)
    addChunked(scene, geo, mat, items, 330, { tag: 'tree' });
    total += list.length;
  }
  return total;
}
