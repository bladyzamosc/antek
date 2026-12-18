// Estakada al. Prymasa Tysiąclecia (uwaga "estakada" z mapnotes): dwie jednokierunkowe jezdnie nad Kasprzaka i rondem,
// z rampami na obu końcach. Wysokość zależy tylko od położenia północ-południe (n = y mapy = -z świata):
//   rampa w górę n Y0..Y1, pomost na wysokości DECK n Y1..Y2, rampa w dół n Y2..Y3.
// Odcinki jezdni na estakadzie dostają w MAP.roads flagę bridge (ziemia ich nie rysuje - robi to ten moduł).
import * as THREE from './lib/three.module.min.js';

export const DECK = 7;
const Y0 = 395, Y1 = 470, Y2 = 600, Y3 = 675;
const SLAB = 0.9;  // grubość pomostu
const W = (p) => [p[0], -p[1]];
const smooth = (t) => t * t * (3 - 2 * t);
export function heightAtN(n) {
  if (n <= Y0 || n >= Y3) return 0;
  if (n < Y1) return DECK * smooth((n - Y0) / (Y1 - Y0));
  if (n <= Y2) return DECK;
  return DECK * smooth((Y3 - n) / (Y3 - Y2));
}
const slopeAtN = (n) => (heightAtN(n + 0.5) - heightAtN(n - 0.5)); // dh/dn na 1 m

// jezdnie estakady z OSM (drogi 5096542 i 5096543 + zjazdy na południe), współrzędne mapy
const REF = [
  [[1192.1, 952.9], [1218.9, 773.4], [1240.8, 618.1], [1254.4, 500.6], [1256.2, 486.8], [1266, 414.9], [1271.4, 375.6]],
  [[1287.4, 391.7], [1272.8, 489.2], [1270.8, 502.3], [1253.3, 618.9], [1229.7, 775], [1202.7, 954.7]],
];
const segDist = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const onRef = (p) => REF.some((L) => L.some((a, i) => i > 0 && segDist(p[0], p[1], L[i - 1], a) < 0.6));

// łamaną dzielimy w miejscach, gdzie n przechodzi przez podane wartości (wspólny punkt podziału - ruch uliczny przejeżdża dalej)
function splitByN(P, cuts) {
  const parts = [[P[0]]];
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i];
    const ts = cuts.map((c) => (c - a[1]) / (b[1] - a[1])).filter((t) => t > 1e-6 && t < 1 - 1e-6).sort((x, y) => x - y);
    for (const t of ts) { const q = [+(a[0] + (b[0] - a[0]) * t).toFixed(2), +(a[1] + (b[1] - a[1]) * t).toFixed(2)]; parts[parts.length - 1].push(q); parts.push([q]); }
    parts[parts.length - 1].push(b);
  }
  return parts.filter((p) => p.length > 1);
}

// wywołać zaraz po applyMapEdits (przed budowaniem czegokolwiek)
export function markBridgeRoads(MAP) {
  const out = [];
  for (const r of MAP.roads) {
    if (!r.p.every(onRef)) { out.push(r); continue; }
    for (const P of splitByN(r.p, [Y0, Y3])) {
      const n = (P[0][1] + P[P.length - 1][1]) / 2, el = n > Y0 && n < Y3;
      const part = { ...r, p: P }; if (el) part.bridge = 1; else delete part.bridge;
      out.push(part);
    }
  }
  MAP.roads = out;
  SEGS.length = 0;
  for (const r of MAP.roads) if (r.bridge) { const P = r.p.map(W); for (let i = 1; i < P.length; i++) SEGS.push([P[i - 1], P[i], r.w]); }
}
const SEGS = []; // odcinki jezdni estakady w układzie świata: [a, b, szerokość]

// najbliższa jezdnia estakady: odległość od osi i n (północ) w punkcie rzutu
function probe(x, z) {
  let best = null;
  for (const [a, b, w] of SEGS) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
    const px = a[0] + t * dx, pz = a[1] + t * dz, d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) best = { d, n: -pz, w };
  }
  return best;
}

// Stan auta gracza w punkcie (x, z). wasOn = auto jest teraz na estakadzie.
//   on: jedzie po estakadzie (y = wysokość jezdni), rail: nie wolno tu wjechać (barierka / bok rampy)
export function at(x, z, wasOn) {
  const p = SEGS.length && probe(x, z);
  if (!p || p.d > p.w / 2 + 3) return { on: false, y: 0, rail: false };
  const h = heightAtN(p.n);
  if (wasOn) {
    if (p.d <= p.w / 2 - 0.8) return { on: true, y: h, rail: false };
    if (h < 0.5) return { on: false, y: 0, rail: false };          // przy ziemi można zjechać na bok
    return { on: true, y: h, rail: true };                          // barierka
  }
  if (p.d <= p.w / 2 && h < 0.5) return { on: true, y: h, rail: false }; // wjazd na rampę od dołu
  if (p.d <= p.w / 2 + 0.5 && h >= 0.5 && h < 4.2) return { on: false, y: 0, rail: true }; // ściana rampy (za nisko, by przejechać pod spodem)
  return { on: false, y: 0, rail: false };                          // pod pomostem przejazd wolny
}
// pochylenie auta na rampie (dodatnie = przód w górę) przy kierunku heading
export function pitchAt(x, z, heading) {
  const p = SEGS.length && probe(x, z);
  return p ? Math.atan(slopeAtN(p.n) * -Math.cos(heading)) : 0;
}
// wysokość dla aut z ruchu ulicznego (jadą po jezdni estakady)
export const trafficHeight = (x, z) => heightAtN(-z);
export const trafficPitch = (z, heading) => Math.atan(slopeAtN(-z) * -Math.cos(heading));

// ---------- wygląd: pomost, barierki, linie, filary ----------
// zwraca krawędzie filarów (kolizje dla aut na ziemi) w układzie świata: [p0, p1, rodzaj]
export function buildEstakada(scene, MAP) {
  const pos = [], nor = [], col = [];
  const C = (hex) => new THREE.Color(hex);
  const ASPH = C(0x5f636b), SIDE = C(0xe9e3d3), UNDER = C(0xb9b2a2), PARA = C(0xf4f0e6), CAP = C(0xe8413c), LINE = C(0xf6f6f6), PILLAR = C(0xd9d2c1), PCAP = C(0xffc83d);
  const tri = (a, b, c, n, k) => { for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); col.push(k.r, k.g, k.b); } };
  const quad = (a, b, c, d, n, k) => { // kolejność wierzchołków tak, by przód ściany patrzył w stronę n (inaczej DoubleSide przyciemnia)
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
    if (gx * n[0] + gy * n[1] + gz * n[2] < 0) { tri(a, c, b, n, k); tri(a, d, c, n, k); } else { tri(a, b, c, n, k); tri(a, c, d, n, k); }
  };
  const UP = [0, 1, 0], DOWN = [0, -1, 0];
  const edges = [];

  // przeszkody na ziemi pod estakadą (filarów tam nie stawiamy): inne jezdnie, tory kolejowe i tramwajowe
  const ground = [];
  for (const r of MAP.roads) if (!r.bridge) { const P = r.p.map(W); for (let i = 1; i < P.length; i++) ground.push([P[i - 1], P[i], r.w / 2 + 1.5]); }
  for (const R of MAP.rails) { const P = R.map(W); for (let i = 1; i < P.length; i++) ground.push([P[i - 1], P[i], 3]); }
  for (const T of (window.TRAMS?.tracks || [])) { const P = T.map(W); for (let i = 1; i < P.length; i++) ground.push([P[i - 1], P[i], 3]); }
  const freeGround = (x, z) => ground.every(([a, b, m]) => segDist(x, z, a, b) >= m);

  for (const r of MAP.roads) {
    if (!r.bridge) continue;
    const P = r.p.map(W), hw = r.w / 2;
    // próbki co <= 2 m
    const S = [];
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 2));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) S.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    let s = 0;
    const R = S.map((p, i) => {
      const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      if (i > 0) s += Math.hypot(p[0] - S[i - 1][0], p[1] - S[i - 1][1]);
      const nx = -dz / l, nz = dx / l, y = heightAtN(-p[1]) + 0.2;
      return { x: p[0], z: p[1], nx, nz, y, s, L: [p[0] + nx * hw, p[1] + nz * hw], Rr: [p[0] - nx * hw, p[1] - nz * hw] };
    });
    for (let i = 1; i < R.length; i++) {
      const a = R[i - 1], b = R[i];
      // jezdnia
      quad([a.L[0], a.y, a.L[1]], [a.Rr[0], a.y, a.Rr[1]], [b.Rr[0], b.y, b.Rr[1]], [b.L[0], b.y, b.L[1]], UP, ASPH);
      // boki i spód pomostu
      for (const [pa, pb, sg] of [[a.L, b.L, 1], [a.Rr, b.Rr, -1]]) {
        const n = [a.nx * sg, 0, a.nz * sg];
        const ya0 = Math.max(0, a.y - SLAB), yb0 = Math.max(0, b.y - SLAB);
        quad([pa[0], ya0, pa[1]], [pb[0], yb0, pb[1]], [pb[0], b.y, pb[1]], [pa[0], a.y, pa[1]], n, SIDE);
        // barierka: niska przy ziemi, 0,9 m wyżej; czerwony daszek
        const ha = Math.min(0.9, (a.y - 0.2) * 1.8), hb = Math.min(0.9, (b.y - 0.2) * 1.8);
        if (ha > 0.05 || hb > 0.05) {
          const ia = [pa[0] - a.nx * sg * 0.3, pa[1] - a.nz * sg * 0.3], ib = [pb[0] - b.nx * sg * 0.3, pb[1] - b.nz * sg * 0.3];
          quad([pa[0], a.y, pa[1]], [pb[0], b.y, pb[1]], [pb[0], b.y + hb, pb[1]], [pa[0], a.y + ha, pa[1]], n, PARA);
          quad([ia[0], a.y, ia[1]], [ib[0], b.y, ib[1]], [ib[0], b.y + hb, ib[1]], [ia[0], a.y + ha, ia[1]], [-n[0], 0, -n[2]], PARA);
          quad([pa[0], a.y + ha, pa[1]], [pb[0], b.y + hb, pb[1]], [ib[0], b.y + hb, ib[1]], [ia[0], a.y + ha, ia[1]], UP, CAP);
        }
      }
      if (a.y - SLAB > 0.05 || b.y - SLAB > 0.05) quad([a.L[0], a.y - SLAB, a.L[1]], [b.L[0], b.y - SLAB, b.L[1]], [b.Rr[0], b.y - SLAB, b.Rr[1]], [a.Rr[0], a.y - SLAB, a.Rr[1]], DOWN, UNDER);
      // linie: krawędziowe ciągłe, środkowa przerywana (3 m kreska co 8 m)
      const y1 = a.y + 0.02, y2 = b.y + 0.02, lw = 0.07;
      for (const off of [hw - 0.4, -(hw - 0.4)]) {
        const o = (p, q) => [p.x + p.nx * (off + q), p.z + p.nz * (off + q)];
        const p1 = o(a, -lw), p2 = o(a, lw), p3 = o(b, lw), p4 = o(b, -lw);
        quad([p1[0], y1, p1[1]], [p2[0], y1, p2[1]], [p3[0], y2, p3[1]], [p4[0], y2, p4[1]], UP, LINE);
      }
      if ((a.s % 8) < 3 && r.ln >= 2) {
        const p1 = [a.x + a.nx * -lw, a.z + a.nz * -lw], p2 = [a.x + a.nx * lw, a.z + a.nz * lw], p3 = [b.x + b.nx * lw, b.z + b.nz * lw], p4 = [b.x + b.nx * -lw, b.z + b.nz * -lw];
        quad([p1[0], y1, p1[1]], [p2[0], y1, p2[1]], [p3[0], y2, p3[1]], [p4[0], y2, p4[1]], UP, LINE);
      }
    }
    // filary co ~25 m pod wysoką częścią (nie na jezdniach i torach); każdy z żółtą głowicą
    let next = 0;
    for (const p of R) {
      if (p.s < next || p.y - SLAB < 3) continue;
      if (!freeGround(p.x, p.z)) continue;
      next = p.s + 25;
      const ax = -p.nz, az = p.nx; // wzdłuż jezdni
      const box = (hx, ha, y0, y1, k, collide) => {
        const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [p.x + p.nx * u * hx + ax * v * ha, p.z + p.nz * u * hx + az * v * ha]);
        for (let i = 0; i < 4; i++) {
          const q0 = c[i], q1 = c[(i + 1) % 4], mx = (q0[0] + q1[0]) / 2 - p.x, mz = (q0[1] + q1[1]) / 2 - p.z, ml = Math.hypot(mx, mz) || 1;
          quad([q0[0], y0, q0[1]], [q1[0], y0, q1[1]], [q1[0], y1, q1[1]], [q0[0], y1, q0[1]], [mx / ml, 0, mz / ml], k);
          if (collide) edges.push([q0, q1, 'filar estakady']);
        }
        quad([c[0][0], y1, c[0][1]], [c[1][0], y1, c[1][1]], [c[2][0], y1, c[2][1]], [c[3][0], y1, c[3][1]], DOWN, k);
      };
      box(0.9, 0.6, 0, p.y - SLAB - 0.5, PILLAR, true);           // słup
      box(hw - 0.6, 0.9, p.y - SLAB - 0.5, p.y - SLAB, PCAP, false); // głowica pod pomostem
    }
  }
  if (pos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  }
  return edges;
}
