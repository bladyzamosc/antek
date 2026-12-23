// Detale miasta z OSM (PROTOTYP): oznakowanie, zebry, przystanki, szlabany, latarnie, sygnalizacja,
// płoty/murki/żywopłoty, paczkomaty, szyldy sklepów.
import * as THREE from './lib/three.module.min.js';
import { drawLogo, LOGOS } from './logos.js';
import { registerFar } from './chunks.js';
import { STREET_LINES } from './streets.js';

const W = (p) => [p[0], -p[1]];
const C = (hex) => new THREE.Color(hex);

// ---------- pomocnicze: geometria płaska / pionowa ----------
class Batch {
  constructor() { this.pos = []; this.nor = []; this.col = []; }
  v(x, y, z, n, c) { this.pos.push(x, y, z); this.nor.push(n[0], n[1], n[2]); this.col.push(c.r, c.g, c.b); }
  flatQuad(a, b, c, d, y, col) { // punkty (x,z) w dowolnej kolejności obiegu - trójkąty zawsze zwrócone do góry
    const n = [0, 1, 0];
    for (const t of [[a, b, c], [a, c, d]]) {
      const up = (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) - (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) > 0;
      for (const p of up ? t : [t[0], t[2], t[1]]) this.v(p[0], y, p[1], n, col);
    }
  }
  wall(a, b, y0, y1, col) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, n = [-dz / l, 0, dx / l];
    const P = [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.v(...P[i], n, col);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return new THREE.Mesh(g, mat);
  }
}

function lineLength(P) { let s = 0; for (let i = 1; i < P.length; i++) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return s; }
function subLine(P, d0, d1) { // fragment łamanej między odległościami d0..d1
  const out = []; let acc = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l === 0) continue;
    const s0 = Math.max(d0, acc), s1 = Math.min(d1, acc + l);
    if (s1 > s0) {
      const p = (s) => [a[0] + (b[0] - a[0]) * ((s - acc) / l), a[1] + (b[1] - a[1]) * ((s - acc) / l)];
      if (!out.length) out.push(p(s0));
      out.push(p(s1));
    }
    acc += l;
  }
  return out;
}
function offsetLine(P, d) {
  return P.map((p, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [p[0] - (dz / l) * d, p[1] + (dx / l) * d];
  });
}
function stripe(batch, P, w, y, col) {
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
    batch.flatQuad([a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz], y, col);
  }
}

function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function fitText(g, s, maxW, size, weight = 800) {
  let f = size;
  do { g.font = `${weight} ${f}px "Segoe UI","Arial",sans-serif`; f -= 2; } while (g.measureText(s).width > maxW && f > 10);
}

// ---------- szyldy: kolory marek ----------
const BRANDS = [
  [/żabka/i, { bg: '#0b8a3e', fg: '#ffffff', icon: '🐸', text: 'żabka', logo: 'zabka', logoColor: '#ffffff', blade: '🐸' }],
  [/biedronka/i, { bg: '#e30613', fg: '#ffe600', icon: '🐞', text: 'Biedronka', blade: '🐞' }],
  [/pepco/i, { bg: '#2a6be0', fg: '#ffffff', text: 'PEPCO', logo: 'pepco' }],
  [/rossmann/i, { bg: '#c8102e', fg: '#ffffff', text: 'ROSSMANN', logo: 'rossmann', logoColor: '#ffffff', logoLeft: true, blade: 'logo' }],
  [/hebe/i, { bg: '#e5007d', fg: '#ffffff', text: 'hebe', blade: 'hebe' }],
  [/delikatesy centrum/i, { bg: '#d71920', fg: '#ffffff', text: 'Delikatesy Centrum' }],
  [/carrefour/i, { bg: '#0055a5', fg: '#ffffff', text: 'Carrefour Express' }],
  [/lewiatan/i, { bg: '#e2001a', fg: '#ffffff', text: 'Lewiatan' }],
  [/empik/i, { bg: '#111111', fg: '#ffffff', text: 'empik', logo: 'empik', logoColor: '#ffffff' }],
  [/orlen/i, { bg: '#ffffff', fg: '#e30613', text: 'ORLEN', logo: 'orlen' }],
  [/shell/i, { bg: '#fbce07', fg: '#dd1d21', text: 'Shell', logo: 'shell', logoColor: '#dd1d21', logoLeft: true }],
  [/poczta/i, { bg: '#e30613', fg: '#ffd500', text: 'Poczta Polska', blade: '📯' }],
  [/zdrofit/i, { bg: '#2b2b2b', fg: '#ffb000', text: 'ZDROFIT' }],
  [/oskroba/i, { bg: '#7a1f1f', fg: '#ffe7b0', icon: '🥖', text: 'Oskroba' }],
  [/putka/i, { bg: '#f6e7c8', fg: '#6b3b16', icon: '🥐', text: 'Putka' }],
  [/gromulski/i, { bg: '#5a3420', fg: '#ffe7c2', icon: '🥖', text: 'Gromulski' }],
  [/sokołów/i, { bg: '#c00d1e', fg: '#ffffff', text: 'Sokołów' }],
  [/mcdonald/i, { bg: '#da291c', fg: '#ffc72c', text: "McDonald's" }],
  [/kfc/i, { bg: '#a3080c', fg: '#ffffff', text: 'KFC' }],
];
const KIND_STYLE = {
  pharmacy: { bg: '#ffffff', fg: '#109447', icon: '✚', pre: 'Apteka ', blade: 'cross' },
  kindergarten: { bg: '#ffe1ef', fg: '#c2185b', icon: '🧸', pre: 'Przedszkole ' },
  bakery: { bg: '#fff4e0', fg: '#8a4b14', icon: '🥖' },
  restaurant: { bg: '#3b2a20', fg: '#ffe7c2', icon: '🍽️' }, fast_food: { bg: '#3b2a20', fg: '#ffe7c2', icon: '🍔' },
  cafe: { bg: '#4a3326', fg: '#ffe7c2', icon: '☕' }, ice_cream: { bg: '#ffd6ec', fg: '#b0186b', icon: '🍦' },
  hairdresser: { bg: '#ffffff', fg: '#9b2c6f', icon: '✂️' }, beauty: { bg: '#ffffff', fg: '#9b2c6f', icon: '💅' },
  florist: { bg: '#eaf7e4', fg: '#2e7d32', icon: '🌷' }, supermarket: { bg: '#ffffff', fg: '#1f5fa8', icon: '🛒' },
  convenience: { bg: '#ffffff', fg: '#1f5fa8', icon: '🛒' }, dentist: { bg: '#ffffff', fg: '#0277bd', icon: '🦷' },
  clinic: { bg: '#ffffff', fg: '#0277bd', icon: '🩺' }, doctors: { bg: '#ffffff', fg: '#0277bd', icon: '🩺' },
  veterinary: { bg: '#ffffff', fg: '#6d4c41', icon: '🐶' }, pet: { bg: '#ffffff', fg: '#6d4c41', icon: '🐾' },
  car_repair: { bg: '#263238', fg: '#ffffff', icon: '🔧' }, car_wash: { bg: '#e1f5fe', fg: '#0277bd', icon: '🧽' },
};
function signStyle(s) {
  if (s.q && LOGOS[s.q]) { // oficjalne logo marki - kaseton z logo na białym tle
    const base = BRANDS.find(([re]) => re.test(s.b) || re.test(s.n));
    return { ...(base ? base[1] : {}), bg: '#ffffff', fg: '#222', text: s.b || s.n, brand: true, qlogo: s.q, blade: base?.[1].blade || (KIND_STYLE[s.k]?.blade) || 'qlogo' };
  }
  for (const [re, st] of BRANDS) if (re.test(s.b) || re.test(s.n)) return { ...st, brand: true };
  const k = KIND_STYLE[s.k] || { bg: '#ffffff', fg: '#263238' };
  let text = s.n;
  if (k.pre && !text.toLowerCase().startsWith(k.pre.trim().toLowerCase())) text = k.pre + text;
  return { ...k, text };
}
const signTexCache = new Map();
function signTexture(st, aspect) {
  const key = (st.qlogo || '') + st.text + '|' + st.bg + '|' + aspect.toFixed(1);
  if (signTexCache.has(key)) return signTexCache.get(key);
  const w = 1024, h = Math.max(96, Math.round(w / aspect));
  const t = canvasTexture(w, h, (g) => {
    g.fillStyle = st.bg; g.fillRect(0, 0, w, h);
    if (!st.brand) { // zwykły sklep: jasne tło, kolorowy pasek branży z ikoną po lewej
      g.fillStyle = st.fg; g.fillRect(0, 0, h * 1.1, h);
      g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, h * 0.86, w, h * 0.14);
      if (st.icon) { g.font = `${Math.round(h * 0.6)}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(st.icon, h * 0.55, h * 0.54); }
      g.fillStyle = st.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      fitText(g, st.text, w - h * 1.5, Math.round(h * 0.58), 800); g.fillText(st.text, h * 1.1 + (w - h * 1.1) / 2, h * 0.5);
      return;
    }
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
    g.textBaseline = 'middle'; g.fillStyle = st.fg;
    if (st.qlogo) { drawLogo(g, st.qlogo, w / 2, h / 2, w * 0.9, h * 0.8); return; }
    if (st.logo && LOGOS[st.logo]) {
      if (!st.logoLeft) { drawLogo(g, st.logo, w / 2, h / 2, w * 0.86, h * 0.74, st.logoColor); return; }
      drawLogo(g, st.logo, h * 0.6, h / 2, h * 0.8, h * 0.8, st.logoColor);
      g.textAlign = 'center'; fitText(g, st.text, w - h * 1.4, Math.round(h * 0.6)); g.fillText(st.text, w / 2 + h * 0.5, h * 0.55);
      return;
    }
    let x = w / 2;
    if (st.icon) {
      g.font = `${Math.round(h * 0.62)}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`;
      g.textAlign = 'center'; g.fillText(st.icon, h * 0.55, h * 0.54);
      x = w / 2 + h * 0.4;
    }
    g.textAlign = 'center';
    fitText(g, st.text, w - (st.icon ? h * 1.25 : 30), Math.round(h * 0.6));
    g.fillText(st.text, x, h * 0.55);
  });
  signTexCache.set(key, t);
  return t;
}

const bladeCache = new Map();
function bladeTexture(st) {
  const key = (st.qlogo || '') + st.text + st.blade;
  if (bladeCache.has(key)) return bladeCache.get(key);
  const t = canvasTexture(256, 256, (g) => {
    if (st.blade === 'cross') { // zielony krzyż apteki
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#16a34a'; g.fillRect(88, 28, 80, 200); g.fillRect(28, 88, 200, 80);
      return;
    }
    g.fillStyle = st.bg; g.fillRect(0, 0, 256, 256);
    if (st.qlogo && (st.blade === 'qlogo' || st.blade === 'logo') && drawLogo(g, st.qlogo, 128, 128, 230, 230)) return;
    if (st.blade === 'logo' && drawLogo(g, st.logo, 128, 128, 200, 200, st.logoColor)) return;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (st.blade.length <= 2) { g.font = '170px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.fillText(st.blade, 128, 140); return; }
    g.fillStyle = st.fg; fitText(g, st.blade, 220, 110); g.fillText(st.blade, 128, 132);
  });
  bladeCache.set(key, t);
  return t;
}

// ---------- główna funkcja ----------
// słupy latarni (x, z) - do kolizji w game.js
export const LAMP_POINTS = [];

export function buildDetails(scene, MAP) {
  const roads = MAP.roads.map((r) => ({ w: r.w, one: !!r.one, ln: r.ln, lf: r.lf, bridge: !!r.bridge, P: r.p.map(W) }));
  // siatka odcinków ulic - szybkie szukanie najbliższej ulicy (ważne przy dużej mapie)
  const RC = 30, rgrid = new Map();
  for (const r of roads) for (let i = 1; i < r.P.length; i++) {
    const a = r.P[i - 1], b = r.P[i];
    const x0 = Math.floor(Math.min(a[0], b[0]) / RC), x1 = Math.floor(Math.max(a[0], b[0]) / RC);
    const z0 = Math.floor(Math.min(a[1], b[1]) / RC), z1 = Math.floor(Math.max(a[1], b[1]) / RC);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const k = gx + ',' + gz; if (!rgrid.has(k)) rgrid.set(k, []); rgrid.get(k).push([a, b, r.w, r.bridge]);
    }
  }
  function nearestRoad(x, z, minW = 0, maxD = 15) {
    let best = null;
    const n = Math.ceil(maxD / RC), cx = Math.floor(x / RC), cz = Math.floor(z / RC);
    for (let gx = cx - n; gx <= cx + n; gx++) for (let gz = cz - n; gz <= cz + n; gz++) {
      for (const [a, b, w, br] of rgrid.get(gx + ',' + gz) || []) {
        if (w < minW) continue;
        const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
        const px = a[0] + t * dx, pz = a[1] + t * dz, d = Math.hypot(x - px, z - pz);
        if (d < maxD && (!best || d < best.d)) { const l = Math.sqrt(l2); best = { d, cx: px, cz: pz, w, bridge: br, dir: [dx / l, dz / l], n: [-dz / l, dx / l] }; }
      }
    }
    return best;
  }
  const flatMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

  // --- krawężniki, linie na jezdni, zebry ---
  const marks = new Batch(), WHITE = C(0xffffff), KERB = C(0xf7ead0);
  for (const r of roads) {
    if (r.bridge) continue; // estakada ma własne linie (estakada.js)
    if (r.w >= 6) { // krawężnik: jasny pas wzdłuż krawędzi jezdni
      for (const s of [-1, 1]) stripe(marks, offsetLine(r.P, s * (r.w / 2 + 0.15)), 0.3, 0.19, KERB); // pod asfaltem (0.2) - widać tylko przy krawędzi
    }
    const L = lineLength(r.P);
    if (L < 16) continue;
    const a = 7, b = L - 7; // linie kończą się przed skrzyżowaniami
    const dashed = (P) => { for (let d = a; d < b; d += 8) { const seg = subLine(P, d, Math.min(d + 3, b)); if (seg.length > 1) stripe(marks, seg, 0.18, 0.225, WHITE); } };
    const solid = (P) => { const seg = subLine(P, a, b); if (seg.length > 1) stripe(marks, seg, 0.18, 0.225, WHITE); };
    const n = r.ln || (r.w >= 9 ? 2 : 0);
    if (n < 1) continue;
    const laneW = r.w / n, at = (k) => -r.w / 2 + k * laneW; // dodatni offset = prawa strona jezdni
    if (r.one) { for (let k = 1; k < n; k++) dashed(offsetLine(r.P, at(k))); continue; }
    if (n < 2) continue;
    const f = Math.min(n - 1, r.lf || Math.ceil(n / 2)), bk = n - f;
    const c = at(bk); // oś: między pasami "pod prąd" (lewe) a "z prądem" (prawe)
    if (n <= 3) dashed(offsetLine(r.P, c));
    else { solid(offsetLine(r.P, c - 0.12)); solid(offsetLine(r.P, c + 0.12)); }
    for (let k = 1; k < bk; k++) dashed(offsetLine(r.P, at(k)));
    for (let k = bk + 1; k < n; k++) dashed(offsetLine(r.P, at(k)));
  }
  const zebraAt = [];
  for (const [e, n] of MAP.crossings) {
    const [x, z] = W([e, n]);
    const r = nearestRoad(x, z, 4.5, 6);
    if (!r || r.bridge || zebraAt.some((p) => Math.hypot(p[0] - r.cx, p[1] - r.cz) < 5)) continue;
    zebraAt.push([r.cx, r.cz]);
    for (let t = -r.w / 2 + 0.5; t <= r.w / 2 - 0.4; t += 1.0) {
      const cx = r.cx + r.n[0] * t, cz = r.cz + r.n[1] * t;
      const ax = r.dir[0] * 2, az = r.dir[1] * 2, bx = r.n[0] * 0.25, bz = r.n[1] * 0.25;
      marks.flatQuad([cx - ax - bx, cz - az - bz], [cx + ax - bx, cz + az - bz], [cx + ax + bx, cz + az + bz], [cx - ax + bx, cz - az + bz], 0.226, WHITE);
    }
  }
  scene.add(marks.mesh(flatMat));

  // --- płoty (ażurowe, z prętów), murki, żywopłoty + ogrodzenia placów zabaw ---
  const walls = new Batch();
  const BAR = { wall: [1.8, 0xf0dcb0], hedge: [1.1, 0x2fae4f], retaining_wall: [0.8, 0xd8c8a8] };
  const fence = { pos: [], uv: [], nor: [] };
  const fenceSeg = (a, b, h) => { // pionowy pas z UV: u = metry wzdłuż, v = 0..1 wysokości
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, n = [-dz / l, 0, dx / l];
    const P = [[a[0], 0, a[1], 0, 0], [b[0], 0, b[1], l, 0], [b[0], h, b[1], l, 1], [a[0], h, a[1], 0, 1]];
    for (const k of [0, 1, 2, 0, 2, 3]) { fence.pos.push(P[k][0], P[k][1], P[k][2]); fence.uv.push(P[k][3] / 0.9, P[k][4]); fence.nor.push(...n); }
  };
  for (const b of MAP.barriers) {
    const P = b.p.map(W);
    // na osiedlu w większości są żywopłoty - płoty z OSM pokazujemy jako przycięty żywopłot
    const kind = b.k === 'fence' ? 'hedge' : b.k;
    const [h, hex] = BAR[kind]; const col = C(hex);
    // dzielimy na ~2-metrowe kawałki i pomijamy te, które leżą na jezdni (np. płot z OSM przecinający wjazd)
    const pieces = [];
    for (let i = 1; i < P.length; i++) {
      const a0 = P[i - 1], b0 = P[i], l = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]), n = Math.max(1, Math.ceil(l / 2));
      for (let k = 0; k < n; k++) {
        const p0 = [a0[0] + (b0[0] - a0[0]) * k / n, a0[1] + (b0[1] - a0[1]) * k / n], p1 = [a0[0] + (b0[0] - a0[0]) * (k + 1) / n, a0[1] + (b0[1] - a0[1]) * (k + 1) / n];
        const r = nearestRoad((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 0, 12);
        if (r && r.d < r.w / 2 + 1.0) continue;
        pieces.push([p0, p1]);
      }
    }
    for (let i = 0; i < pieces.length; i++) {
      const [pa, pb] = pieces[i];
      walls.wall(pa, pb, 0, h, col);
      if (kind === 'hedge') { // grubszy żywopłot: druga ściana + wierzch
        const o = offsetLine([pa, pb], 0.6);
        walls.wall(o[0], o[1], 0, h, col);
        walls.flatQuad(pa, pb, o[1], o[0], h, C(0x5ed95e));
      }
    }
  }
  // place zabaw: niski kolorowy płotek dookoła (z furtką na najdłuższym boku)
  const playFences = [];
  for (const a of MAP.areas) {
    if (a.k !== 'playground') continue;
    const P = a.p.map(W);
    let gate = 0, gl = 0;
    for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - P[i][0], q[1] - P[i][1]); if (l > gl) { gl = l; gate = i; } }
    for (let i = 0; i < P.length; i++) {
      const p0 = P[i], p1 = P[(i + 1) % P.length];
      if (i === gate && gl > 4) { // furtka 1,5 m na środku najdłuższego boku
        const t0 = 0.5 - 0.75 / gl, t1 = 0.5 + 0.75 / gl;
        const m0 = [p0[0] + (p1[0] - p0[0]) * t0, p0[1] + (p1[1] - p0[1]) * t0], m1 = [p0[0] + (p1[0] - p0[0]) * t1, p0[1] + (p1[1] - p0[1]) * t1];
        playFences.push([p0, m0], [m1, p1]);
      } else playFences.push([p0, p1]);
    }
  }
  const playMesh = { pos: [], uv: [], nor: [] };
  for (const [a, b] of playFences) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, n = [-dz / l, 0, dx / l], h = 1.0;
    const P = [[a[0], 0, a[1], 0, 0], [b[0], 0, b[1], l, 0], [b[0], h, b[1], l, 1], [a[0], h, a[1], 0, 1]];
    for (const k of [0, 1, 2, 0, 2, 3]) { playMesh.pos.push(P[k][0], P[k][1], P[k][2]); playMesh.uv.push(P[k][3] / 1.2, P[k][4]); playMesh.nor.push(...n); }
  }
  const barsTex = (bar, top, bg) => {
    const t = canvasTexture(128, 128, (g) => {
      g.clearRect(0, 0, 128, 128);
      g.fillStyle = top; g.fillRect(0, 0, 128, 12); g.fillRect(0, 116, 128, 12);   // poręcze
      g.fillStyle = bar; for (let x = 6; x < 128; x += 21) g.fillRect(x, 0, 7, 128); // pręty
      if (bg) { g.fillStyle = bg; g.fillRect(0, 12, 128, 4); }
    });
    t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const meshFrom = (d, mat) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(d.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
    return new THREE.Mesh(g, mat);
  };
  scene.add(meshFrom(fence, new THREE.MeshLambertMaterial({ map: barsTex('#4d5a55', '#3e4a45'), alphaTest: 0.5, side: THREE.DoubleSide })));
  scene.add(meshFrom(playMesh, new THREE.MeshLambertMaterial({ map: barsTex('#2f9e5a', '#ffc83d'), alphaTest: 0.5, side: THREE.DoubleSide })));
  scene.add(walls.mesh(flatMat));
  const toyEdges = buildPlaygroundToys(scene, MAP);

  // --- latarnie (instancje) ---
  {
    const n = MAP.lamps.length;
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.12, 7, 6), new THREE.MeshLambertMaterial({ color: 0x274156 }), n);
    const head = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.18, 0.9), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    MAP.lamps.forEach((p, i) => {
      let [x, z] = W(p);
      const onRoad = nearestRoad(x, z, 0, 20); // każda jezdnia, także wąska
      if (onRoad && onRoad.d < onRoad.w / 2 + 0.7) {
        const side = Math.sign((x - onRoad.cx) * onRoad.n[0] + (z - onRoad.cz) * onRoad.n[1]) || 1;
        x = onRoad.cx + onRoad.n[0] * side * (onRoad.w / 2 + 0.9); z = onRoad.cz + onRoad.n[1] * side * (onRoad.w / 2 + 0.9);
      }
      const r = nearestRoad(x, z, 4.5, 20);
      if (r && r.d < r.w / 2 + 0.7) { // latarnia na jezdni (niedokładny punkt w OSM) -> przesuwamy na krawędź
        const side = Math.sign((x - r.cx) * r.n[0] + (z - r.cz) * r.n[1]) || 1;
        x = r.cx + r.n[0] * side * (r.w / 2 + 0.9); z = r.cz + r.n[1] * side * (r.w / 2 + 0.9);
        r.d = r.w / 2 + 0.9;
      }
      const toRoad = r ? (Math.sign((r.cx - x) * r.n[0] + (r.cz - z) * r.n[1]) || 1) : 1;
      const ang = r ? Math.atan2(r.n[0] * toRoad, r.n[1] * toRoad) : 0; // główka latarni nad jezdnią
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang);
      m.compose(new THREE.Vector3(x, 3.5, z), q, one); pole.setMatrixAt(i, m);
      LAMP_POINTS.push([x, z]);
      const hx = x + Math.sin(ang) * 0.5, hz = z + Math.cos(ang) * 0.5;
      m.compose(new THREE.Vector3(hx, 7, hz), q, one); head.setMatrixAt(i, m);
    });
    scene.add(pole, head);
  }

  // --- sygnalizacja świetlna ---
  for (const p of MAP.signals) {
    const [x, z] = W(p);
    const r = nearestRoad(x, z, 6, 12);
    if (!r) continue;
    const px = r.cx + r.n[0] * (r.w / 2 + 0.7), pz = r.cz + r.n[1] * (r.w / 2 + 0.7);
    const g = new THREE.Group(); g.position.set(px, 0, pz);
    g.rotation.y = Math.atan2(-r.dir[0], -r.dir[1]);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.2, 6), new THREE.MeshLambertMaterial({ color: 0x2b2f33 }));
    pole.position.y = 1.6; g.add(pole);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.05, 0.3), new THREE.MeshLambertMaterial({ color: 0x1b1d1f }));
    box.position.y = 3.5; g.add(box);
    [0xff2b2b, 0xffc21a, 0x2bd65a].forEach((c, i) => {
      const l = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), new THREE.MeshBasicMaterial({ color: c }));
      l.position.set(0, 3.82 - i * 0.32, 0.16); g.add(l);
    });
    scene.add(g); registerFar(g, 260);
  }

  // --- przystanki autobusowe: wiata + znak D-15 ---
  const busTex = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#1f5fbf'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(6, 6, 116, 116);
    g.font = '76px "Segoe UI Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🚌', 64, 70);
  });
  const alu = new THREE.MeshLambertMaterial({ color: 0xb8bcc2 });
  const graphite = new THREE.MeshLambertMaterial({ color: 0x3a3f45 });
  const benchMat = new THREE.MeshLambertMaterial({ color: 0xb07a45 });
  const sedumMat = new THREE.MeshLambertMaterial({ map: canvasTexture(128, 64, (c) => {
    c.fillStyle = '#6e9b3a'; c.fillRect(0, 0, 128, 64);
    const cols = ['#89b04a', '#4f7d2a', '#b5643a', '#d9c23a', '#7aa63f', '#a0442c'];
    for (let i = 0; i < 500; i++) { c.fillStyle = cols[i % cols.length]; c.fillRect((i * 37) % 128, (i * 53) % 64, 3, 3); }
  }) });
  const glassMat = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.85, depthWrite: false, map: canvasTexture(256, 128, (c) => {
    c.fillStyle = 'rgba(190,225,240,0.35)'; c.fillRect(0, 0, 256, 128);
    c.fillStyle = 'rgba(40,50,60,0.55)';
    for (let y = 4; y < 128; y += 8) for (let x = 4; x < 256; x += 8) { c.beginPath(); c.arc(x, y, 1.4, 0, 7); c.fill(); }
  }) });
  const timetableTex = canvasTexture(128, 160, (c) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 160); c.fillStyle = '#c8102e'; c.fillRect(0, 0, 128, 22);
    c.fillStyle = '#fff'; c.font = '700 14px sans-serif'; c.fillText('ZTM', 8, 16); c.fillStyle = '#999';
    for (let y = 32; y < 150; y += 9) c.fillRect(8, y, 40 + ((y * 7) % 70), 3);
  });
  for (const s of MAP.stops) {
    const [x, z] = W([s.x, s.y]);
    const r = nearestRoad(x, z, 4.5, 25);
    if (!r) continue;
    const side = Math.sign((x - r.cx) * r.n[0] + (z - r.cz) * r.n[1]) || 1;
    const off = Math.max(r.w / 2 + 2.2, r.d);
    const px = r.cx + r.n[0] * side * off, pz = r.cz + r.n[1] * side * off;
    const g = new THREE.Group(); g.position.set(px, 0, pz);
    g.rotation.y = Math.atan2(-r.n[0] * side, -r.n[1] * side); // przód wiaty (+z) w stronę jezdni
    // wiata typu SAWA (Tejbrant): aluminiowy szkielet, zielony dach z rozchodnika, szyby w kropki dla ptaków
    const add = (geo, mat, x0, y0, z0) => { const mm = new THREE.Mesh(geo, mat); mm.position.set(x0, y0, z0); g.add(mm); return mm; };
    add(new THREE.BoxGeometry(4.6, 0.16, 1.9), alu, 0, 2.55, 0);                 // rama dachu
    add(new THREE.BoxGeometry(4.4, 0.1, 1.7), sedumMat, 0, 2.68, 0);              // rozchodnik
    for (const x of [-2.15, 2.15]) for (const z of [-0.75]) add(new THREE.BoxGeometry(0.09, 2.5, 0.09), graphite, x, 1.25, z);
    add(new THREE.BoxGeometry(0.09, 2.5, 0.09), graphite, 0, 1.25, -0.75);
    add(new THREE.BoxGeometry(4.3, 2.1, 0.03), glassMat, 0, 1.2, -0.75);          // tylna szyba
    add(new THREE.BoxGeometry(0.03, 2.1, 1.1), glassMat, -2.15, 1.2, -0.2);        // boczne szyby
    add(new THREE.BoxGeometry(0.03, 2.1, 1.1), glassMat, 2.15, 1.2, -0.2);
    add(new THREE.BoxGeometry(1.9, 0.06, 0.4), benchMat, -0.6, 0.48, -0.5);        // ławka
    for (const x of [-1.4, 0.2]) add(new THREE.BoxGeometry(0.05, 0.46, 0.3), graphite, x, 0.24, -0.5);
    const table = add(new THREE.PlaneGeometry(0.9, 1.2), new THREE.MeshBasicMaterial({ map: timetableTex }), 1.35, 1.4, -0.73);
    // tablica SIP (elektroniczne odjazdy)
    add(new THREE.BoxGeometry(1.4, 0.38, 0.12), graphite, 0.9, 2.28, 0.55);
    const sipTex = canvasTexture(256, 64, (c) => {
      c.fillStyle = '#0b0b0b'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#ffb020'; c.font = '700 22px monospace'; c.textBaseline = 'middle';
      c.fillText('136  Ordona   2 min', 8, 18); c.fillText('149  Wola    7 min', 8, 46);
    });
    add(new THREE.PlaneGeometry(1.3, 0.3), new THREE.MeshBasicMaterial({ map: sipTex }), 0.9, 2.28, 0.615);
    // słupek ze znakiem D-15 i nazwą przystanku
    add(new THREE.CylinderGeometry(0.05, 0.05, 3, 8), alu, 2.9, 1.5, 0.7);
    const sign = add(new THREE.PlaneGeometry(0.6, 0.6), new THREE.MeshBasicMaterial({ map: busTex, side: THREE.DoubleSide }), 2.9, 2.75, 0.76);
    const nameTex = canvasTexture(512, 64, (c) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, 512, 64); c.fillStyle = '#1b1b1b'; c.textAlign = 'center'; c.textBaseline = 'middle';
      fitText(c, s.n, 490, 40, 800); c.fillText(s.n, 256, 34);
    });
    add(new THREE.PlaneGeometry(1.6, 0.22), new THREE.MeshBasicMaterial({ map: nameTex, side: THREE.DoubleSide }), 2.9, 2.3, 0.76);
    scene.add(g); registerFar(g, 260);
  }

  // --- szlabany (otwierają się, gdy auto podjeżdża) ---
  const boomTex = canvasTexture(256, 16, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e53935'; g.fillRect(i * 32, 0, 32, 16); } });
  const gates = [];
  for (const p of MAP.gates) {
    const [x, z] = W(p);
    const r = nearestRoad(x, z, 0, 8);
    if (!r) continue;
    const len = Math.max(3.5, r.w + 0.6);
    const px = r.cx + r.n[0] * (len / 2), pz = r.cz + r.n[1] * (len / 2);
    const base = new THREE.Group(); base.position.set(px, 0, pz);
    base.rotation.y = Math.atan2(r.n[1], -r.n[0]); // lokalne +x -> wzdłuż ramienia (w poprzek jezdni)
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.1, 0.35), new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }));
    post.position.y = 0.55; base.add(post);
    const hinge = new THREE.Group(); hinge.position.y = 1.0; base.add(hinge);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.1), new THREE.MeshLambertMaterial({ map: boomTex }));
    boom.position.x = len / 2; hinge.add(boom);
    scene.add(base); registerFar(base, 220);
    gates.push({ x: r.cx, z: r.cz, hinge, angle: 0 });
  }

  // --- paczkomaty ---
  for (const l of MAP.lockers) {
    const [x, z] = W([l.x, l.y]);
    const brand = /orlen/i.test(l.b) ? ['#e30613', '#ffffff', 'ORLEN Paczka'] : /allegro/i.test(l.b) ? ['#ff5a00', '#ffffff', 'Allegro'] :
      /dhl/i.test(l.b) ? ['#ffcc00', '#d40511', 'DHL'] : ['#ffcd00', '#1d1d1b', 'InPost'];
    const tex = canvasTexture(256, 192, (g) => {
      g.fillStyle = brand[0]; g.fillRect(0, 0, 256, 192);
      g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 2;
      for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(i * 42, 40); g.lineTo(i * 42, 192); g.stroke(); }
      for (let j = 1; j < 5; j++) { g.beginPath(); g.moveTo(0, 40 + j * 30); g.lineTo(256, 40 + j * 30); g.stroke(); }
      g.fillStyle = brand[1]; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (!(brand[2] === 'InPost' && drawLogo(g, 'inpost', 128, 22, 220, 34))) { fitText(g, brand[2], 230, 30); g.fillText(brand[2], 128, 22); }
    });
    const r = nearestRoad(x, z, 0, 40);
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 0.7), [
      new THREE.MeshLambertMaterial({ color: brand[0] }), new THREE.MeshLambertMaterial({ color: brand[0] }),
      new THREE.MeshLambertMaterial({ color: 0x777777 }), new THREE.MeshLambertMaterial({ color: 0x777777 }),
      new THREE.MeshLambertMaterial({ map: tex }), new THREE.MeshLambertMaterial({ color: brand[0] })]);
    box.position.set(x, 0.95, z);
    if (r) box.rotation.y = Math.atan2(r.cx - x, r.cz - z);
    scene.add(box); registerFar(box, 200);
  }

  // --- szyldy na budynkach ---
  const blds = MAP.buildings.map((b) => {
    const P = b.p.map(W);
    const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]);
    return { P, h: b.h, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), used: new Map() };
  });
  const inside = (P, x, z) => {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
    }
    return c;
  };
  const signFrame = new THREE.MeshLambertMaterial({ color: 0x17324f }); // granatowa ramka jak kontury UI prototypu

  // --- partery: prawdziwe markizy, donice z kwiatami, ławki, słupki (jedna scalona geometria) ---
  const propGeos = [];
  const propAdd = (g, color) => { // zachowujemy indeksy i normalne = gładkie bryły
    if (!g.attributes.normal) g.computeVertexNormals();
    const c = C(color), col = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); propGeos.push(g);
  };
  const AWN = [0xb84a3c, 0x2e7d6b, 0xd1922e, 0x3d6e96, 0xa85a72, 0x5d8a44]; // markizy lokali: kolorowe, stonowane
  const FLOWERS = [0xd95a72, 0xe8b83d, 0xe07a3d, 0xa87ab8, 0xffffff];
  let signIdx = 0;

  for (const s of MAP.signs) {
    const [x, z] = W([s.x, s.y]);
    // najbliższa ściana budynku; preferujemy ściany od strony ulicy
    let best = null;
    for (const b of blds) {
      if (x < b.x0 - 25 || x > b.x1 + 25 || z < b.z0 - 25 || z > b.z1 + 25) continue;
      for (let i = 0; i < b.P.length; i++) {
        const a = b.P[i], c = b.P[(i + 1) % b.P.length], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz);
        if (l < 3) continue;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l)));
        const px = a[0] + t * dx, pz = a[1] + t * dz;
        let nx = -dz / l, nz = dx / l;
        if (inside(b.P, px + nx * 0.3, pz + nz * 0.3)) { nx = -nx; nz = -nz; }
        const road = nearestRoad(px + nx * 3, pz + nz * 3, 4.5, 35);
        const score = Math.hypot(x - px, z - pz) * 0.6 + (road ? road.d : 40); // ściana od ulicy wygrywa z podwórkiem
        if (!best || score < best.score) best = { score, b, i, a, dx, dz, l, t, nx, nz };
      }
    }
    if (!best || best.score > 55) continue;
    const st = signStyle(s);
    const sw = Math.min(best.l * 0.92, st.brand ? 8 : Math.max(3.4, 1.6 + st.text.length * 0.32)), sh = st.brand ? 1.25 : 0.95;
    // kolejne szyldy na tej samej ścianie - przesuwamy wzdłuż ściany
    const key = best.i, used = best.b.used.get(key) || [];
    let center = Math.max(sw / 2, Math.min(best.l - sw / 2, best.t * best.l));
    for (let k = 0; k < 8 && used.some(([c, w]) => Math.abs(c - center) < (w + sw) / 2 + 0.3); k++) {
      center += (k % 2 ? -1 : 1) * (k + 1) * (sw / 2 + 0.4);
    }
    if (center < sw / 2 - 0.01 || center > best.l - sw / 2 + 0.01 || used.some(([c, w]) => Math.abs(c - center) < (w + sw) / 2)) continue;
    used.push([center, sw]); best.b.used.set(key, used);
    const ux = best.dx / best.l, uz = best.dz / best.l;
    const px = best.a[0] + ux * center + best.nx * 0.18, pz = best.a[1] + uz * center + best.nz * 0.18;
    const g = new THREE.Group(); g.position.set(px, Math.min(4.25, best.b.h - sh / 2 - 0.2), pz); // nad witryną (szyba do 3,6 m)
    g.rotation.y = Math.atan2(best.nx, best.nz);
    const back = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.1, sh + 0.1, 0.22), signFrame);
    back.position.z = -0.1; g.add(back);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: signTexture(st, sw / sh) }));
    face.position.z = 0.03; g.add(face); // przed ramką
    // kaseton w poprzek chodnika (dwustronny) - widoczny z daleka podczas jazdy wzdłuż ulicy
    if (st.blade) {
      const bl = new THREE.Group(); bl.position.set(sw / 2 + 0.3, -1.1, 0.55); bl.rotation.y = Math.PI / 2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.1), signFrame); arm.position.set(0, 0.55, -0.05); arm.rotation.y = Math.PI / 2; bl.add(arm);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.16), signFrame); bl.add(box);
      for (const side of [1, -1]) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.88), new THREE.MeshBasicMaterial({ map: bladeTexture(st) }));
        f.position.z = side * 0.085; if (side < 0) f.rotation.y = Math.PI; bl.add(f);
      }
      g.add(bl);
    }
    scene.add(g); registerFar(g, 230);
    // markiza + donice + ławka + słupki przy witrynie (lokalny układ: x wzdłuż ściany, z na zewnątrz)
    {
      const si = signIdx++;
      const rotY = Math.atan2(best.nx, best.nz);
      const at = (lx, lz) => [px + ux * lx + best.nx * lz, pz + uz * lx + best.nz * lz];
      const awnW = Math.min(sw + 1.2, 8), awnCol = AWN[si % AWN.length];
      const segs = Math.max(4, Math.round(awnW / 0.62));
      for (let k = 0; k < segs; k++) { // pasiasta, pochyła markiza wystająca ze ściany
        const x0 = -awnW / 2 + (awnW * k) / segs, x1 = -awnW / 2 + (awnW * (k + 1)) / segs;
        const A = at(x0, 0.12), B = at(x1, 0.12), D = at(x1, 1.35), E = at(x0, 1.35);
        const gq = new THREE.BufferGeometry();
        gq.setAttribute('position', new THREE.Float32BufferAttribute([
          A[0], 3.18, A[1], B[0], 3.18, B[1], D[0], 2.62, D[1],
          A[0], 3.18, A[1], D[0], 2.62, D[1], E[0], 2.62, E[1],
          E[0], 2.62, E[1], D[0], 2.62, D[1], D[0], 2.38, D[1],
          E[0], 2.62, E[1], D[0], 2.38, D[1], E[0], 2.38, E[1]], 3));
        propAdd(gq, k % 2 ? 0xfff6e8 : awnCol);
      }
      const boxAt = (w, h, d, color, lx, y, lz) => {
        const [wx, wz] = at(lx, lz);
        const bg = new THREE.BoxGeometry(w, h, d); bg.rotateY(rotY); bg.translate(wx, y, wz); propAdd(bg, color);
      };
      for (const sd of [-1, 1]) { // donice z zielenią i kwiatami po bokach witryny
        const lx = sd * (awnW / 2 - 0.35);
        boxAt(0.95, 0.55, 0.55, 0xb85c38, lx, 0.28, 0.62);
        for (let b = 0; b < 3; b++) {
          const [wx, wz] = at(lx - 0.28 + b * 0.28, 0.62);
          const blob = new THREE.SphereGeometry(0.3, 14, 10); blob.scale(1, 0.75, 1); blob.translate(wx, 0.72, wz);
          propAdd(blob, b % 2 ? 0x5d9a4a : 0x4c8a42);
          if (!window.__LITE) for (let f = 0; f < 3; f++) {
            const fl = new THREE.SphereGeometry(0.07, 10, 8);
            fl.translate(wx + Math.sin(si * 7 + b * 3 + f * 2.1) * 0.2, 0.88 + (f % 2) * 0.08, wz + Math.cos(si * 5 + f * 1.7) * 0.18);
            propAdd(fl, FLOWERS[(si + b + f) % FLOWERS.length]);
          }
        }
      }
      if (si % 3 === 0) { // ławka przy witrynie
        boxAt(1.9, 0.09, 0.5, 0xb07a45, 0, 0.48, 1.05);
        boxAt(1.9, 0.42, 0.08, 0xb07a45, 0, 0.78, 0.82);
        for (const sd of [-0.8, 0.8]) boxAt(0.09, 0.46, 0.44, 0x274156, sd, 0.23, 1.05);
      }
      if (!window.__LITE) for (let bx = -awnW / 2; bx <= awnW / 2; bx += 1.9) { // słupki chodnikowe (tylko poza jezdnią)
        const [wx, wz] = at(bx, 2.35);
        const rr = nearestRoad(wx, wz, 0, 14);
        if (rr && rr.d < rr.w / 2 + 1.1) continue;
        const post = new THREE.CylinderGeometry(0.09, 0.11, 0.85, 14); post.translate(wx, 0.43, wz); propAdd(post, 0x274156);
        const band = new THREE.CylinderGeometry(0.1, 0.1, 0.16, 14); band.translate(wx, 0.68, wz); propAdd(band, 0xffffff);
      }
    }
  }
  if (propGeos.length) {
    const pos = [], nor = [], col = [], idx = [];
    for (const g of propGeos) {
      const base = pos.length / 3;
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array);
      if (g.index) for (const i of g.index.array) idx.push(i + base);
      else for (let i = 0; i < g.attributes.position.count; i++) idx.push(i + base);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    pg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    pg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    pg.setIndex(idx);
    scene.add(new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  }

  // aktualizacja co klatkę: szlabany
  return {
    playFences,
    toyEdges,
    nearestRoad,
    update(carX, carZ, dt) {
      for (const gt of gates) {
        const target = Math.hypot(gt.x - carX, gt.z - carZ) < 22 ? Math.PI * 0.45 : 0;
        gt.angle += Math.sign(target - gt.angle) * Math.min(Math.abs(target - gt.angle), dt * 1.6);
        gt.hinge.rotation.z = gt.angle;
      }
    },
  };
}


// ---------- zabawki na placach zabaw (uwaga 2 z map_notes.json) ----------
// Huśtawka, zjeżdżalnia z wieżyczką, piaskownica, bujak na sprężynie, ważka, karuzela.
// Wszystko scalone w jedną geometrię z kolorami wierzchołków (1 wywołanie rysowania na całą mapę).
function buildPlaygroundToys(scene, MAP) {
  const geos = [], edges = [];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const PAL = [0xe8413c, 0xffc83d, 0x2f9e5a, 0x2c6fbb, 0xff7eb6, 0x8e5bd6];
  const WOOD = 0x9b6b3f, METAL = 0x6d7a80, SAND = 0xe8d6a0, DARK = 0x2b2f33;
  let ox = 0, oz = 0, rot = 0; // bieżące położenie i obrót zabawki
  const put = (g, color, x, y, z) => { // x,y,z w układzie zabawki
    g.translate(x, y, z); g.rotateY(rot); g.translate(ox, 0, oz);
    const gg = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color), n = gg.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    gg.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(gg);
  };
  const box = (w, h, d, color, x, y, z, rx = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); put(g, color, x, y, z); };
  const post = (r, h, color, x, y, z, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(r, r, h, 6); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); put(g, color, x, y, z); };
  const footprint = (hw, hd) => { // kolizja: prostokąt wokół zabawki
    const c = Math.cos(rot), s = Math.sin(rot), P = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => [ox + x * c + z * s, oz - x * s + z * c]);
    for (let i = 0; i < 4; i++) edges.push([P[i], P[(i + 1) % 4]]);
  };
  const TOYS = {
    swing(col) { // huśtawka: dwie ramy A + belka + 2 siedziska
      for (const x of [-1.6, 1.6]) for (const s of [-1, 1]) post(0.06, 2.5, METAL, x, 1.2, s * 0.45, s * 0.38);
      post(0.07, 3.3, col, 0, 2.35, 0, 0, Math.PI / 2);
      for (const x of [-0.7, 0.7]) { for (const z of [-0.18, 0.18]) post(0.012, 1.8, DARK, x, 1.45, z); box(0.5, 0.05, 0.25, PAL[(PAL.indexOf(col) + 1) % PAL.length], x, 0.5, 0); }
      footprint(1.8, 0.8);
    },
    slide(col) { // wieżyczka z daszkiem, drabinka i zjeżdżalnia
      for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) post(0.06, 2.9, WOOD, x, 1.45, z);
      box(1.3, 0.1, 1.3, WOOD, 0, 1.4, 0);
      const roof = new THREE.ConeGeometry(1.05, 0.7, 4); roof.rotateY(Math.PI / 4); put(roof, col, 0, 3.2, 0);
      for (const z of [-0.6, 0.6]) box(0.05, 0.6, 0.05, WOOD, 0.6, 1.75, z);
      box(0.6, 0.06, 2.4, 0xffc83d === col ? 0xe8413c : 0xffc83d, 0, 0.75, 1.75, -0.6);   // ślizg
      for (const x of [-0.3, 0.3]) box(0.06, 0.2, 2.4, 0xffc83d === col ? 0xe8413c : 0xffc83d, x, 0.85, 1.75, -0.6);
      for (const x of [-0.3, 0.3]) post(0.04, 1.6, METAL, x, 0.75, -0.95, 0.35);          // drabinka
      for (let k = 0; k < 4; k++) post(0.03, 0.6, METAL, 0, 0.3 + k * 0.33, -0.75 - k * 0.12, 0, Math.PI / 2);
      footprint(0.8, 2.9);
    },
    sandbox() { // piaskownica w drewnianej ramie
      box(3, 0.12, 3, SAND, 0, 0.06, 0);
      for (const s of [-1, 1]) { box(3.2, 0.3, 0.15, WOOD, 0, 0.15, s * 1.52); box(0.15, 0.3, 3.2, WOOD, s * 1.52, 0.15, 0); }
      box(0.3, 0.15, 0.2, 0xe8413c, 0.6, 0.2, 0.4); post(0.12, 0.25, 0x2c6fbb, -0.7, 0.2, -0.5);   // wiaderko i łopatka
      footprint(1.6, 1.6);
    },
    spring(col) { // bujak na sprężynie
      post(0.1, 0.5, DARK, 0, 0.25, 0);
      const b = new THREE.SphereGeometry(0.45, 16, 12); b.scale(1.3, 0.8, 0.7); put(b, col, 0, 0.75, 0);
      const h = new THREE.SphereGeometry(0.25, 16, 12); put(h, col, 0.55, 1.1, 0);
      post(0.03, 0.5, DARK, 0.45, 1.05, 0, Math.PI / 2);
      footprint(0.7, 0.4);
    },
    seesaw(col) { // ważka
      box(0.3, 0.45, 0.3, METAL, 0, 0.22, 0);
      box(3.2, 0.08, 0.3, col, 0, 0.5, 0, 0, 0.12);
      for (const x of [-1.4, 1.4]) post(0.025, 0.5, DARK, x, 0.6 + x * 0.12, 0, Math.PI / 2);
      footprint(1.6, 0.3);
    },
    carousel(col) { // karuzela
      post(0.08, 1.1, METAL, 0, 0.55, 0);
      const d = new THREE.CylinderGeometry(1.1, 1.1, 0.12, 12); put(d, col, 0, 0.3, 0);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; post(0.03, 0.75, METAL, Math.cos(a) * 0.9, 0.7, Math.sin(a) * 0.9); post(0.03, 0.9, METAL, Math.cos(a) * 0.45, 1.05, Math.sin(a) * 0.45, 0, Math.PI / 2 + a); }
      footprint(1.1, 1.1);
    },
  };
  const SIZE = { swing: 2.2, slide: 2.6, sandbox: 2.0, spring: 0.9, seesaw: 1.8, carousel: 1.4 }; // promień zajętego miejsca
  const ORDER = ['slide', 'swing', 'sandbox', 'spring', 'carousel', 'seesaw', 'spring'];
  const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const edgeDist = (P, x, z) => { let d = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)); d = Math.min(d, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)); } return d; };
  for (const a of MAP.areas) {
    if (a.k !== 'playground') continue;
    const P = a.p.map(W), xs = P.map((p) => p[0]), zs = P.map((p) => p[1]);
    const X0 = Math.min(...xs), X1 = Math.max(...xs), Z0 = Math.min(...zs), Z1 = Math.max(...zs);
    const placed = [], start = Math.floor(rnd() * 3);
    for (let k = 0; k < ORDER.length; k++) {
      const kind = ORDER[(k + start) % ORDER.length], r = SIZE[kind];
      for (let tries = 0; tries < 40; tries++) {
        const x = X0 + rnd() * (X1 - X0), z = Z0 + rnd() * (Z1 - Z0);
        if (!inPoly(P, x, z) || edgeDist(P, x, z) < r + 0.6) continue;
        if (placed.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + r + 0.8)) continue;
        placed.push([x, z, r]); ox = x; oz = z; rot = rnd() * Math.PI * 2;
        TOYS[kind](PAL[Math.floor(rnd() * PAL.length)]);
        break;
      }
    }
  }
  if (!geos.length) return edges;
  const pos = [], nor = [], col = [];
  for (const g of geos) { g.computeVertexNormals(); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(out, new THREE.MeshLambertMaterial({ vertexColors: true })));
  return edges;
}


// ---------- warszawskie tabliczki z nazwami ulic (styl MSI) + znaki D-6 ----------
// Białe tablice, granatowy napis „ul. …”, na słupkach przy jezdni; pozycje z przebiegu ulic OSM (streets.js).
export function buildWarsawSigns(scene, MAP) {
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x5a6672 });
  const backMat = new THREE.MeshLambertMaterial({ color: 0xf4f1e8 });
  const texCache = {};
  const msiTex = (name) => {
    if (texCache[name]) return texCache[name];
    const t = canvasTexture(640, 112, (g) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 640, 112);
      g.strokeStyle = '#17324f'; g.lineWidth = 7; g.strokeRect(5, 5, 630, 102);
      g.fillStyle = '#c8102e'; g.fillRect(5, 5, 16, 102); // czerwony akcent MSI
      g.fillStyle = '#17324f'; g.textBaseline = 'middle';
      g.font = '700 34px "Baloo 2", sans-serif'; g.fillText('ul.', 36, 58);
      fitText(g, name, 500, 52, 800); g.fillText(name, 96, 58);
    });
    return (texCache[name] = t);
  };
  let count = 0;
  for (const [name, segs] of STREET_LINES) {
    const tex = msiTex(name);
    for (const seg of segs) {
      const P = seg.map(W);
      let acc = 40 + (name.length * 13) % 60; // pierwszy słupek nie na samym skrzyżowaniu
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
        if (!l) continue;
        while (acc < l) {
          const t = acc / l, cx = a[0] + dx * t, cz = a[1] + dz * t;
          const nx = -dz / l, nz = dx / l, side = (count % 2) ? 1 : -1;
          const px = cx + nx * side * 7.5, pz = cz + nz * side * 7.5;
          if (Math.hypot(px, pz) < 1050) {
            const g = new THREE.Group(); g.position.set(px, 0, pz);
            g.rotation.y = Math.atan2(-nx * side, -nz * side); // przód tablicy w stronę jezdni
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.1, 8), poleMat);
            pole.position.y = 1.55; g.add(pole);
            const plate = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.6, 0.07), backMat);
            plate.position.y = 2.85; g.add(plate);
            for (const sd of [1, -1]) {
              const face = new THREE.Mesh(new THREE.PlaneGeometry(3.34, 0.56), new THREE.MeshBasicMaterial({ map: tex }));
              face.position.set(0, 2.85, sd * 0.045); if (sd < 0) face.rotation.y = Math.PI; g.add(face);
            }
            scene.add(g); registerFar(g, 240); count++;
          }
          acc += 210;
        }
        acc -= l;
      }
    }
  }
  // znaki D-6 „przejście dla pieszych” przy zebrach (niebieski kwadrat, biały trójkąt)
  const d6 = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#1f5fbf'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(4, 4, 120, 120);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64, 16); g.lineTo(112, 104); g.lineTo(16, 104); g.closePath(); g.fill();
    g.font = '52px "Segoe UI Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🚶', 64, 78);
  });
  MAP.crossings.forEach(([e, n], i) => {
    if (i % 5 !== 0) return;
    const [x, z] = W([e, n]);
    if (Math.hypot(x, z) > 800) return;
    const g = new THREE.Group(); g.position.set(x + 5.5, 0, z + 5.5);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.9, 8), poleMat);
    pole.position.y = 1.45; g.add(pole);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), new THREE.MeshBasicMaterial({ map: d6, side: THREE.DoubleSide }));
    sign.position.y = 2.7; g.add(sign);
    scene.add(g); registerFar(g, 220);
  });
  return count;
}
