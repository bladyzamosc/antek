// Tramwaje: tory z OSM (tram-data.js) + jeżdżące tramwaje (3 człony, warszawskie barwy żółto-czerwone).
// Trasa tramwaju = kolejne odcinki torów połączone końcami; na przystankach tramwaj staje na chwilę.
import * as THREE from './lib/three.module.min.js';

const W = (p) => [p[0], -p[1]];
const SEG = 10.5, GAP = 0.5, N_TRAMS = 6, Y = 0.22;

// polilinia -> punkty co ~1 m z długością łuku (do ustawiania członów)
function resample(P) {
  const out = [{ x: P[0][0], z: P[0][1], s: 0 }];
  let s = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l));
    for (let k = 1; k <= n; k++) { s += l / n; out.push({ x: a[0] + (b[0] - a[0]) * k / n, z: a[1] + (b[1] - a[1]) * k / n, s }); }
  }
  return out;
}
function pointAt(R, s) {
  s = Math.max(0, Math.min(R[R.length - 1].s, s));
  let lo = 0, hi = R.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R[m].s < s) lo = m; else hi = m; }
  const a = R[lo], b = R[hi], t = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
  return [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
}

export function buildTrams(scene, TRAMS) {
  if (!TRAMS) return { update() {}, hit() { return false; } };
  const tracks = TRAMS.tracks.map((t) => t.map(W)).filter((t) => t.length > 1);

  // ---- tory: dwie szyny (stal) na ciemniejszym pasie torowiska ----
  const pos = [], col = [];
  const strip = (P, off, w, y, c) => {
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      const q = (p, s) => [p[0] + nx * (off + s * w / 2), y, p[1] + nz * (off + s * w / 2)];
      for (const v of [q(a, -1), q(b, -1), q(b, 1), q(a, -1), q(b, 1), q(a, 1)]) { pos.push(...v); col.push(c.r, c.g, c.b); }
    }
  };
  const BED = new THREE.Color(0x55585c), RAIL = new THREE.Color(0xb9bec4);
  for (const P of tracks) { strip(P, 0, 2.2, 0.205, BED); strip(P, -0.72, 0.09, 0.215, RAIL); strip(P, 0.72, 0.09, 0.215, RAIL); }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tg.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  tg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));

  // ---- graf: koniec toru -> tory zaczynające się w pobliżu ----
  const starts = tracks.map((t) => t[0]);
  const nextOf = tracks.map((t) => { const e = t[t.length - 1]; return starts.map((s, j) => [j, Math.hypot(s[0] - e[0], s[1] - e[1])]).filter(([, d]) => d < 3).map(([j]) => j); });
  const stops = TRAMS.stops.map((s) => W([s.x, s.y]));
  function route(first) { // łańcuch torów od 'first', max ~3 km
    const pts = [...tracks[first]]; let cur = first, len = 0;
    for (let k = 0; k < 40 && len < 3000; k++) {
      const nx = nextOf[cur].filter((j) => j !== cur); if (!nx.length) break;
      cur = nx[Math.floor(Math.random() * nx.length)]; pts.push(...tracks[cur].slice(1));
      len += tracks[cur].reduce((s, p, i, a) => (i ? s + Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) : 0), 0);
    }
    const R = resample(pts);
    // przystanki leżące przy trasie (po długości łuku)
    const st = [];
    for (const [sx, sz] of stops) { let best = null; for (const p of R) { const d = Math.hypot(p.x - sx, p.z - sz); if (d < 6 && (!best || d < best.d)) best = { d, s: p.s }; } if (best) st.push(best.s); }
    return { R, stops: st.sort((a, b) => a - b), len: R[R.length - 1].s };
  }

  // ---- model członu (żółty, czerwony dół, ciemne okna, szary dach) ----
  const seg = new THREE.Group();
  const box = (w, h, d, c, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c })); m.position.y = y; seg.add(m); };
  box(2.4, 0.9, SEG, 0xd0102a, 0.75);     // czerwony dół
  box(2.42, 1.2, SEG - 0.2, 0x1e2a36, 1.8); // pas okien
  box(2.4, 0.5, SEG, 0xffc800, 2.6);      // żółty pas pod dachem
  box(2.4, 0.35, SEG, 0xffc800, 1.25);    // żółty pas pod oknami
  box(2.0, 0.3, SEG * 0.6, 0x9aa0a6, 3.0); // urządzenia na dachu

  const trams = [];
  for (let k = 0; k < N_TRAMS; k++) {
    const parts = [0, 1, 2].map(() => { const g = seg.clone(); scene.add(g); return g; });
    trams.push({ parts, r: null, s: 0, v: 0, wait: 0, nextStop: 0 });
  }
  const startTram = (t) => {
    for (let tries = 0; tries < 20; tries++) {
      const r = route(Math.floor(Math.random() * tracks.length));
      if (r.len > 300) { t.r = r; t.s = 3 * SEG + 5 + Math.random() * Math.min(800, r.len / 2); t.v = 8; t.wait = 0; t.nextStop = r.stops.findIndex((x) => x > t.s); return; }
    }
  };
  trams.forEach(startTram);

  const api = {
    update(dt, px, pz) {
      for (const t of trams) {
        if (!t.r) continue;
        // hamowanie przed graczem stojącym na torach przed tramwajem
        const [hx, hz] = pointAt(t.r.R, t.s), [ax, az] = pointAt(t.r.R, t.s + 2), fx = ax - hx, fz = az - hz, fl = Math.hypot(fx, fz) || 1;
        const dx = px - hx, dz = pz - hz, along = (dx * fx + dz * fz) / fl, side = Math.abs(dx * fz - dz * fx) / fl;
        const blocked = along > 0 && along < 22 && side < 2.6;
        if (t.wait > 0) { t.wait -= dt; t.v = 0; }
        else {
          const ns = t.r.stops[t.nextStop], toStop = ns !== undefined ? ns - t.s : 1e9;
          const target = blocked ? 0 : toStop < 40 ? Math.max(1.2, toStop * 0.3) : 11;
          t.v += Math.max(-4 * dt, Math.min(1.5 * dt, target - t.v));
          t.s += t.v * dt;
          if (ns !== undefined && t.s >= ns) { t.wait = 8; t.nextStop++; }
        }
        if (t.s >= t.r.len) startTram(t);
        t.parts.forEach((g, i) => { // człony jeden za drugim po torze
          const s0 = t.s - i * (SEG + GAP), [x0, z0] = pointAt(t.r.R, s0), [x1, z1] = pointAt(t.r.R, s0 - SEG);
          g.position.set((x0 + x1) / 2, Y, (z0 + z1) / 2); g.rotation.y = Math.atan2(x0 - x1, z0 - z1);
        });
      }
    },
    hit(x, z, r) {
      for (const t of trams) for (const g of t.parts) {
        const dx = x - g.position.x, dz = z - g.position.z, fx = Math.sin(g.rotation.y), fz = Math.cos(g.rotation.y);
        if (Math.abs(dx * fx + dz * fz) < SEG / 2 + r && Math.abs(dx * fz - dz * fx) < 1.2 + r) return true;
      }
      return false;
    },
  };
  api.update(0, 1e9, 1e9); // ustawienie członów na torach od razu (zanim ruszy gra)
  return api;
}
