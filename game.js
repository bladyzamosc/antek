// PROTOTYP (spike) - jazda po Odolanach. Kod do wyrzucenia/przepisania po ocenie.
import * as THREE from './lib/three.module.min.js';
import { makeCar, carThumbnail } from './cars.js';
import { buildDetails, LAMP_POINTS } from './details.js';
import { buildBuildings } from './buildings.js';
import { buildTrees, TREE_POINTS } from './trees.js';
import { buildParking } from './parking.js';
import { updateChunks, splitLargeMeshes, setViewScale } from './chunks.js';
import { buildSky, SKY } from './sky.js';
import { loadLogos } from './logos.js';
import { Missions, speak } from './missions.js';
import { Extras } from './extras.js';
import { applyMapEdits, buildEditFeatures } from './map-edits.js';
import { buildTraffic } from './traffic.js';
import { buildTrams } from './trams.js';
import * as estakada from './estakada.js';
import { Fuel } from './fuel.js';
import { flyStars, loseStar, hop, dealIn } from './ui.js';

// komunikaty na ekranie ładowania + chwila dla przeglądarki na odświeżenie ekranu między etapami
const loadMsgEl = document.getElementById('loadMsg');
const step = (t) => { loadMsgEl.textContent = t; return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); };
await step('Wczytuję logo sklepów…');
await loadLogos();

const SOUND = false; // dźwięk wyłączony na razie

const MAP = window.MAP;
applyMapEdits(MAP); // ręczne zmiany z uwag do mapy (map-edits.js)
estakada.markBridgeRoads(MAP); // jezdnie na estakadzie al. Prymasa Tysiąclecia (estakada.js) - ziemia ich nie rysuje
const W = (p) => [p[0], -p[1]]; // OSM (wschód, północ) -> świat (x, z)

// ---------- auta ----------
const CARS = [
  { brand: 'cupra', name: 'Cupra Terramar', owner: 'Nasza', title: 'Cupra Taty', color: 0x4e5359 },
  { brand: 'audi', name: 'Audi Q5', owner: 'Hipsza', title: 'Audica Pawła', color: 0x4e5359 },
  { brand: 'skoda', name: 'Skoda Enyaq', owner: 'Marcina Mocko', title: 'Elektryk Marcina', color: 0x6b6b3a },
  { brand: 'mini', name: 'Mini Cooper', owner: 'Jara', title: 'Miniak Jara', color: 0xc0262d },
];

// ---------- renderer / scena ----------
const isTouch = matchMedia('(pointer: coarse)').matches;
// tryb lekki (telefony, albo ?lite): niższa rozdzielczość, bez wygładzania krawędzi, krótszy zasięg widzenia
const LITE = (isTouch || new URLSearchParams(location.search).has('lite')) && !new URLSearchParams(location.search).has('full');
const renderer = new THREE.WebGLRenderer({ antialias: !LITE, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, LITE ? 1 : 2));
renderer.setSize(innerWidth, innerHeight);
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY.horizon);
scene.fog = LITE ? new THREE.Fog(SKY.horizon, 90, 240) : new THREE.Fog(SKY.horizon, 160, 420); // mgiełka chowa granicę rysowania
if (LITE) setViewScale(0.55);
window.__LITE = LITE; // trees.js: bez cieni pod drzewami
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 1, 3000);
scene.add(new THREE.HemisphereLight(0xdff1ff, 0x99aa77, 1.9));
const sun = new THREE.DirectionalLight(0xfff0d0, 2.6); // słonecznie
sun.position.set(-160, 200, 120);
scene.add(sun);
const sky = buildSky(scene, sun.position);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- budowanie scalonej geometrii ----------
class Batch {
  constructor() { this.pos = []; this.nor = []; this.col = []; }
  addGeometry(g, colorFn) {
    if (g.index) g = g.toNonIndexed();
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      this.pos.push(p[i], p[i + 1], p[i + 2]);
      this.nor.push(n[i], n[i + 1], n[i + 2]);
      const c = colorFn(n[i + 1]);
      this.col.push(c.r, c.g, c.b);
    }
    g.dispose();
  }
  tri(a, b, c, y, col) { // płaski trójkąt (x,z) skierowany w górę
    for (const p of [a, c, b]) { this.pos.push(p[0], y, p[1]); this.nor.push(0, 1, 0); this.col.push(col.r, col.g, col.b); }
  }
  mesh(material, tile) { // tile [m] = współrzędne tekstury z położenia w świecie (powtarzalna tekstura nawierzchni)
    const g = new THREE.BufferGeometry();
    if (tile) { const uv = []; for (let i = 0; i < this.pos.length; i += 3) uv.push(this.pos[i] / tile, this.pos[i + 2] / tile); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return new THREE.Mesh(g, material);
  }
}

function ribbon(batch, pts, w, y, col, caps) {
  const P = pts.map(W), half = w / 2, L = [], R = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    const nx = -dz, nz = dx;
    let s = half;
    if (i > 0 && i < P.length - 1) {
      let ex = P[i][0] - P[i - 1][0], ez = P[i][1] - P[i - 1][1];
      const el = Math.hypot(ex, ez) || 1;
      s = half / Math.max(nx * (-ez / el) + nz * (ex / el), 0.5);
    }
    L.push([P[i][0] + nx * s, P[i][1] + nz * s]);
    R.push([P[i][0] - nx * s, P[i][1] - nz * s]);
  }
  for (let i = 0; i < P.length - 1; i++) {
    batch.tri(L[i], R[i], R[i + 1], y, col);
    batch.tri(L[i], R[i + 1], L[i + 1], y, col);
  }
  const capIdx = caps === 'all' ? P.map((_, i) => i) : [0, P.length - 1];
  for (const i of capIdx) disc(batch, P[i], half, y, col);
}

function disc(batch, c, r, y, col, seg = 12) {
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    batch.tri(c, [c[0] + Math.cos(a0) * r, c[1] + Math.sin(a0) * r], [c[0] + Math.cos(a1) * r, c[1] + Math.sin(a1) * r], y, col);
  }
}

const C = (hex) => new THREE.Color(hex);
const flatMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

await step('Maluję ulice i chodniki…');
// ---------- teren ----------
// Nawierzchnie: kolor z wierzchołków × jasna powtarzalna tekstura (ziarno asfaltu, kostka, źdźbła trawy).
// Tekstury rysowane na canvasie raz przy starcie, mapowane wg położenia w świecie (bez rozciągania).
const rnd = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
function surfaceTex(size, draw) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}
const speckle = (g, n, size, r, colors) => { for (let i = 0; i < n; i++) { g.fillStyle = colors[Math.floor(rnd() * colors.length)]; g.fillRect(rnd() * size, rnd() * size, r * (0.5 + rnd()), r * (0.5 + rnd())); } };
// plamy (łaty, przetarcia, kępy) - zawinięte na brzegach, żeby kafelek łączył się bez szwu
const blots = (g, n, size, rMin, rMax, colors) => {
  for (let i = 0; i < n; i++) {
    const x = rnd() * size, y = rnd() * size, r = rMin + rnd() * (rMax - rMin), c = colors[Math.floor(rnd() * colors.length)];
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
    }
  }
};
const TEX = {
  // asfalt: drobne ziarno + ciemniejsze łaty i jaśniejsze przetarcia (kafelek 6 m)
  asphalt: surfaceTex(512, (g, S) => {
    g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, S, S);
    blots(g, 14, S, 40, 120, ['rgba(120,120,120,0.18)', 'rgba(255,255,255,0.25)']);
    speckle(g, 26000, S, 1.6, ['#bdbdbd', '#cfcfcf', '#f7f7f7', '#a8a8a8']);
  }),
  // kostka betonowa 20×10 cm na mijankę, z jaśniejszymi/ciemniejszymi kostkami (kafelek 1,6 m)
  pavers: surfaceTex(512, (g, S) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, S, S);
    const bw = S / 8, bh = S / 16;
    for (let r = 0; r < 16; r++) for (let c = -1; c < 9; c++) {
      const x = c * bw + (r % 2 ? bw / 2 : 0), y = r * bh, v = 222 + Math.floor((rnd() - 0.5) * 26);
      g.fillStyle = `rgb(${v},${v},${v - 4})`; g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
    speckle(g, 6000, S, 1.4, ['rgba(0,0,0,0.08)', 'rgba(255,255,255,0.12)']);
  }),
  // trawa: kępy jaśniejsze/ciemniejsze + kreseczki źdźbeł (kafelek 8 m)
  grass: surfaceTex(512, (g, S) => {
    g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, S, S);
    blots(g, 40, S, 30, 110, ['rgba(255,255,230,0.35)', 'rgba(60,70,40,0.22)', 'rgba(200,190,140,0.25)']);
    for (let i = 0; i < 16000; i++) {
      const x = rnd() * S, y = rnd() * S, v = 170 + Math.floor(rnd() * 85);
      g.strokeStyle = `rgba(${v},${v},${v - 20},0.55)`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y - 2 - rnd() * 4); g.stroke();
    }
  }),
};
const texMat = (map) => new THREE.MeshLambertMaterial({ vertexColors: true, map, side: THREE.DoubleSide });

const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: 0xa9b98a, map: TEX.grass }));
TEX.grassGround = TEX.grass.clone(); ground.material.map = TEX.grassGround; TEX.grassGround.repeat.set(500, 500);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// [kolor, wysokość, tekstura]; kolory stonowane (zdjęcia ulic), tekstura dodaje fakturę
const AREA_STYLE = {
  rail: [0xb5a48f, 0.03], dirt: [0xb9a07c, 0.03, 'grass'], grass: [0x93b36c, 0.05, 'grass'], flower: [0xd9a0bf, 0.07, 'grass'],
  wood: [0x6a9455, 0.07, 'grass'], sand: [0xe8d6a0, 0.07], playground: [0xe8c27a, 0.09], pitch: [0x5fae7f, 0.09],
  water: [0x6aa9d9, 0.09], parking: [0x8d9197, 0.205, 'asphalt'],
};
{
  const plain = new Batch(), grassB = new Batch(), asphaltB = new Batch(), paversB = new Batch();
  const byTex = { grass: grassB, asphalt: asphaltB };
  for (const a of MAP.areas) {
    const [hex, y, tex] = AREA_STYLE[a.k] || [0x93b36c, 0.05, 'grass'];
    const col = C(hex);
    const shape = new THREE.Shape(a.p.map((p) => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    (byTex[tex] || plain).addGeometry(g, () => col);
  }
  // nawierzchnie: chodnik = szara kostka, droga rowerowa = czerwony asfalt (jak w Warszawie), alejki = żwir, schody = beton
  const PATH = { f: [2.4, 0xc9c7c1, 0.15, paversB], c: [2.0, 0xa9463c, 0.16, asphaltB], p: [1.8, 0xd2c29c, 0.14, asphaltB], s: [2.2, 0xd2d2cf, 0.15, paversB] };
  for (const p of MAP.paths) { const [w, hex, y, b] = PATH[p.k] || PATH.f; ribbon(b, p.p, w, y, C(hex)); }
  for (const p of MAP.rails) ribbon(plain, p, 3, 0.17, C(0x8a7a6a));
  for (const r of MAP.roads) if (!r.bridge) ribbon(asphaltB, r.p, r.w, 0.2, C(r.w >= 9 ? 0x62666d : 0x6d7178), 'all');
  scene.add(plain.mesh(flatMat), grassB.mesh(texMat(TEX.grass), 8), asphaltB.mesh(texMat(TEX.asphalt), 6), paversB.mesh(texMat(TEX.pavers), 1.6));
}

await step('Stawiam bloki…');
// ---------- budynki ----------
const FACADES = await fetch('./facades.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})); // kolory ze zdjęć ulicy
const { homeCenter, edges: buildingEdges } = buildBuildings(scene, MAP, FACADES);

await step('Wieszam szyldy i stawiam przystanki…');
const details = buildDetails(scene, MAP);
await step('Parkuję auta i sadzę żywopłoty…');

// siatka krawędzi budynków do kolizji
const CELL = 20, grid = new Map();
for (const e of buildingEdges) {
  const x0 = Math.floor(Math.min(e[0][0], e[1][0]) / CELL), x1 = Math.floor(Math.max(e[0][0], e[1][0]) / CELL);
  const z0 = Math.floor(Math.min(e[0][1], e[1][1]) / CELL), z1 = Math.floor(Math.max(e[0][1], e[1][1]) / CELL);
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    const k = x + ',' + z;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(e);
  }
}
// płoty, murki, żywopłoty - też kolizje (pomijamy odcinki leżące na jezdni, np. przy bramach)
{
  const roadSegs = new Map();
  for (const r of MAP.roads) {
    const P = r.p.map(W);
    for (let i = 1; i < P.length; i++) {
      const k = Math.floor((P[i][0] + P[i - 1][0]) / 2 / CELL) + ',' + Math.floor((P[i][1] + P[i - 1][1]) / 2 / CELL);
      if (!roadSegs.has(k)) roadSegs.set(k, []);
      roadSegs.get(k).push([P[i - 1], P[i], r.w]);
    }
  }
  const onRoad = (x, z) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b, w] of roadSegs.get((cx + i) + ',' + (cz + j)) || []) if (distSeg(x, z, a, b) < w / 2 + 1.0) return true;
    return false;
  };
  const KIND = { fence: 'żywopłot', wall: 'murek', hedge: 'żywopłot', retaining_wall: 'murek' };
  for (const bar of MAP.barriers) {
    const P = bar.p.map(W);
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 2));
      for (let k = 0; k < n; k++) { // dzielimy na 2-metrowe kawałki, żeby wyciąć tylko fragmenty na jezdni
        const p0 = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], p1 = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n];
        if (onRoad((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)) continue;
        const e = [p0, p1]; e.kind = KIND[bar.k] || 'płot';
        const k2 = Math.floor((p0[0] + p1[0]) / 2 / CELL) + ',' + Math.floor((p0[1] + p1[1]) / 2 / CELL);
        if (!grid.has(k2)) grid.set(k2, []);
        grid.get(k2).push(e);
      }
    }
  }
  // ogrodzenia placów zabaw, zabawki, mury cmentarzy i fortu, granice lasu - przeszkody
  const editEdges = buildEditFeatures(scene, MAP, details.nearestRoad);
  editEdges.push(...estakada.buildEstakada(scene, MAP)); // pomost, barierki, filary (filary = przeszkody)
  for (const [p0, p1, kind] of [...details.playFences, ...details.toyEdges.map(([a, b]) => [a, b, 'zabawka na placu zabaw']), ...editEdges]) {
    const e = [p0, p1]; e.kind = kind || 'płotek placu zabaw';
    const k2 = Math.floor((p0[0] + p1[0]) / 2 / CELL) + ',' + Math.floor((p0[1] + p1[1]) / 2 / CELL);
    if (!grid.has(k2)) grid.set(k2, []);
    grid.get(k2).push(e);
  }
  // parkingi z zaparkowanymi autami (nie na jezdni) - auta też są przeszkodą
  const onRoadCore = (x, z) => { // środek auta wyraźnie na jezdni (zatoki przylegają do jezdni - to OK)
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b, w] of roadSegs.get((cx + i) + ',' + (cz + j)) || []) if (distSeg(x, z, a, b) < w / 2 - 0.6) return true;
    return false;
  };
  const parking = buildParking(scene, MAP, onRoadCore);
  for (const e of parking.edges) {
    e.kind = 'zaparkowane auto';
    const k2 = Math.floor((e[0][0] + e[1][0]) / 2 / CELL) + ',' + Math.floor((e[0][1] + e[1][1]) / 2 / CELL);
    if (!grid.has(k2)) grid.set(k2, []);
    grid.get(k2).push(e);
  }
}
function distSeg(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2));
  return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz);
}
let traffic = null, trams = null; // ruch uliczny i tramwaje - ustawiane niżej
function hitsBuilding(x, z, r) {
  if (traffic && traffic.hit(x, z, r)) return 'auto';
  if (trams && trams.hit(x, z, r)) return 'tramwaj';
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const list = grid.get((cx + i) + ',' + (cz + j));
    if (list) for (const e of list) if (distSeg(x, z, e[0], e[1]) < r) return e.kind || 'budynek';
  }
  return false;
}

traffic = buildTraffic(scene, MAP); // ruch uliczny (traffic.js)
trams = buildTrams(scene, window.TRAMS); // tory i tramwaje (trams.js, tram-data.js)
await step('Sadzę drzewa…');
// ---------- drzewa (gatunki z inwentaryzacji) ----------
buildTrees(scene, MAP.trees, details.nearestRoad);
// drzewa, krzaki i latarnie - auto się od nich odbija (punkt = odcinek zerowej długości; promień pnia dodajemy przesunięciem)
for (const [pts, kind] of [[TREE_POINTS, 'drzewo'], [LAMP_POINTS.map(([x, z]) => [x, z, 0.15]), 'latarnia']]) {
  for (const [x, z, r] of pts) {
    const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
    const e = [[x - r, z], [x + r, z]]; e.kind = kind; // krótki odcinek o długości średnicy pnia
    if (!grid.has(k)) grid.set(k, []); grid.get(k).push(e);
  }
}

// ---------- miejsca (punkty do zebrania) ----------
const POI_STYLE = {
  przedszkole: ['🧸', '#ff7eb6'], apteka: ['💊', '#2ecc71'], sklep: ['🛒', '#3498db'], piekarnia: ['🥖', '#e67e22'],
  silownia: ['🏋️', '#9b59b6'], lody: ['🍦', '#ff8fd8'], stacja: ['⛽', '#e74c3c'], ladowarka: ['🔌', '#1abc9c'],
  plac: ['🎠', '#f1c40f'], myjnia: ['🧽', '#00bcd4'], szkola: ['🏫', '#795548'], lekarz: ['🩺', '#e74c3c'],
  weterynarz: ['🐶', '#8d6e63'], poczta: ['📮', '#ff5722'], kawiarnia: ['☕', '#6d4c41'], dom: ['🏠', '#ff9800'],
};
const texCache = {};
function iconTexture(cat) {
  if (texCache[cat]) return texCache[cat];
  const [emoji, color] = POI_STYLE[cat];
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
  g.lineWidth = 9; g.strokeStyle = color; g.stroke();
  g.font = '64px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 64, 70);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return (texCache[cat] = t);
}
// punkty OSM sklepów/przedszkoli leżą często wewnątrz budynków - przenosimy gwiazdkę na najbliższe miejsce,
// gdzie da się wjechać: jezdnia (przy krawędzi od strony miejsca) albo parking, maks. 60 m; inaczej pomijamy
const DRIVE_SEGS = [];
for (const r of MAP.roads) if (r.w >= 4.5 && !r.bridge) { const P = r.p.map(W); for (let i = 1; i < P.length; i++) DRIVE_SEGS.push([P[i - 1], P[i], r.w]); }
const PARK_POLYS = MAP.areas.filter((a) => a.k === 'parking').map((a) => a.p.map(W));
function drivableSpot(x, z) {
  let best = null;
  const consider = (px, pz) => {
    const d = Math.hypot(px - x, pz - z);
    if (d <= 60 && (!best || d < best.d) && !hitsBuilding(px, pz, 1.8)) best = { x: px, z: pz, d };
  };
  for (const [a, b, w] of DRIVE_SEGS) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
    const cx = a[0] + t * dx, cz = a[1] + t * dz;
    if (Math.abs(cx - x) > 70 || Math.abs(cz - z) > 70) continue;
    const l = Math.sqrt(l2), nx = -dz / l, nz = dx / l, side = Math.sign((x - cx) * nx + (z - cz) * nz) || 1;
    const off = Math.max(0, w / 2 - 1.5); // 1,5 m od krawędzi jezdni, od strony miejsca
    consider(cx + nx * side * off, cz + nz * side * off);
  }
  for (const P of PARK_POLYS) {
    const cx = P.reduce((s, q) => s + q[0], 0) / P.length, cz = P.reduce((s, q) => s + q[1], 0) / P.length;
    if (Math.abs(cx - x) > 80 || Math.abs(cz - z) > 80) continue;
    for (let i = 0; i < P.length; i++) { // najbliższy punkt brzegu, przesunięty 1,5 m do środka parkingu
      const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
      let px = a[0] + t * dx, pz = a[1] + t * dz;
      const tx = cx - px, tz = cz - pz, tl = Math.hypot(tx, tz) || 1;
      px += (tx / tl) * Math.min(1.5, tl); pz += (tz / tl) * Math.min(1.5, tl);
      consider(px, pz);
    }
  }
  return best;
}
// mniej gwiazdek: połowa punktów - najpierw miejsca, które Antek zna i lubi, rozłożone co min. 35 m
const POI_PRIORITY = { przedszkole: 10, plac: 9, lody: 9, piekarnia: 8, apteka: 7, sklep: 6, ladowarka: 3, myjnia: 3, stacja: 2 };
const MAX_STARS = Math.round(MAP.pois.length / 2), MIN_GAP = 35; // połowa wszystkich, równomiernie
const poiCands = [];
for (const p of MAP.pois) {
  const [ox, oz] = W([p.x, p.y]);
  const dHome = Math.hypot(ox, oz); // dom = początek układu
  const score = (POI_PRIORITY[p.c] || 1) + (dHome < 700 ? 4 : dHome < 1200 ? 2 : 0) + (p.c === 'sklep' && dHome < 500 ? 3 : 0);
  poiCands.push({ p, ox, oz, score });
}
poiCands.sort((a, b) => b.score - a.score);
const pois = [];
for (const c of poiCands) {
  if (pois.length >= MAX_STARS) break;
  if (pois.some((q) => Math.hypot(q.x - c.ox, q.z - c.oz) < MIN_GAP)) continue;
  const spot = drivableSpot(c.ox, c.oz);
  if (!spot || pois.some((q) => Math.hypot(q.x - spot.x, q.z - spot.z) < MIN_GAP)) continue; // brak miejsca do podjechania - pomijamy
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTexture(c.p.c), depthTest: true }));
  sp.position.set(spot.x, 7, spot.z); sp.scale.set(6, 6, 1);
  scene.add(sp);
  pois.push({ ...c.p, x: spot.x, z: spot.z, sprite: sp, done: false });
}
const homeSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTexture('dom') }));
homeSprite.position.set(homeCenter.x, homeCenter.y + 6, homeCenter.z); homeSprite.scale.set(10, 10, 1);
scene.add(homeSprite);

// ---------- start: ulica najbliżej domu ----------
function findStart() {
  let best = null;
  for (const r of MAP.roads) {
    if (r.w < 6) continue;
    const P = r.p.map(W);
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((homeCenter.x - a[0]) * dx + (homeCenter.z - a[1]) * dz) / l2));
      const x = a[0] + t * dx, z = a[1] + t * dz, d = Math.hypot(x - homeCenter.x, z - homeCenter.z);
      if (!best || d < best.d) best = { d, x, z, heading: Math.atan2(dx, dz) };
    }
  }
  return best;
}
const start = findStart();

// ---------- dźwięk ----------
let audio = null, engineOsc = null, engineGain = null;
function initAudio() {
  if (audio || !SOUND) return;
  audio = new (window.AudioContext || window.webkitAudioContext)();
  engineOsc = audio.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 40;
  const f = audio.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
  engineGain = audio.createGain(); engineGain.gain.value = 0;
  engineOsc.connect(f).connect(engineGain).connect(audio.destination); engineOsc.start();
}
function tone(freqs, dur, type = 'sine', vol = 0.25) {
  if (!audio) return;
  const t0 = audio.currentTime;
  freqs.forEach((fr, i) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = fr;
    g.gain.setValueAtTime(vol, t0 + i * dur); g.gain.exponentialRampToValueAtTime(0.001, t0 + (i + 1) * dur);
    o.connect(g).connect(audio.destination); o.start(t0 + i * dur); o.stop(t0 + (i + 1) * dur + 0.05);
  });
}
const ding = () => tone([880, 1175, 1568], 0.13, 'triangle', 0.3);
let hornT = 0, hornHook = null;
const horn = () => { if (hornT > 0) return; hornT = 0.5; hornHook?.(); tone([392], 0.45, 'square', 0.12); tone([494], 0.45, 'square', 0.08); };
const bump = () => tone([90], 0.15, 'sine', 0.4);

// ---------- sterowanie ----------
const keys = {};
addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Space') horn(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
const touch = { L: false, R: false, G: false, B: false };
for (const [id, k] of [['bL', 'L'], ['bR', 'R'], ['bG', 'G'], ['bB', 'B']]) {
  const el = document.getElementById(id);
  const on = (v) => (e) => { e.preventDefault(); touch[k] = v; el.classList.toggle('on', v); };
  el.addEventListener('pointerdown', on(true));
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, on(false));
}
document.getElementById('bH').addEventListener('pointerdown', (e) => { e.preventDefault(); horn(); });
document.getElementById('bM').addEventListener('pointerdown', (e) => { e.preventDefault(); showMenu(); });

function readInput() {
  let steer = 0, gas = 0;
  if (keys.ArrowLeft || keys.KeyA || touch.L) steer += 1;
  if (keys.ArrowRight || keys.KeyD || touch.R) steer -= 1;
  if (keys.ArrowUp || keys.KeyW || touch.G) gas += 1;
  if (keys.ArrowDown || keys.KeyS || touch.B) gas -= 1;
  for (const pad of navigator.getGamepads ? navigator.getGamepads() : []) {
    if (!pad) continue;
    const ax = pad.axes[0] || 0;
    if (Math.abs(ax) > 0.15) steer -= ax;
    if (pad.buttons[14]?.pressed) steer += 1;
    if (pad.buttons[15]?.pressed) steer -= 1;
    gas += Math.max(pad.buttons[7]?.value || 0, pad.buttons[0]?.pressed ? 1 : 0);
    gas -= Math.max(pad.buttons[6]?.value || 0, pad.buttons[1]?.pressed ? 1 : 0);
    if (pad.buttons[3]?.pressed || pad.buttons[2]?.pressed) horn();
  }
  return { steer: Math.max(-1, Math.min(1, steer)), gas: Math.max(-1, Math.min(1, gas)) };
}

await step('Myję auta…');
// ---------- menu: wybór auta, potem koloru ----------
const COLORS = [
  { name: 'Grafitowy', hex: 0x4e5359 }, { name: 'Biały', hex: 0xf2f2f2 }, { name: 'Czarny', hex: 0x1c1d20 },
  { name: 'Czerwony', hex: 0xc0262d }, { name: 'Niebieski', hex: 0x2c6fbb }, { name: 'Oliwkowy', hex: 0x6b6b3a },
];
const menu = document.getElementById('menu'), carsEl = document.getElementById('cars'), titleEl = document.getElementById('menuTitle');
const colorStep = document.getElementById('colorStep'), previewEl = document.getElementById('preview'), swatchesEl = document.getElementById('swatches');
let menuStep = 'car', menuSel = 0, colorSel = 0, playing = false, started = false, car = null;
CARS.forEach((c, i) => {
  const b = document.createElement('div');
  b.className = 'car-btn sticker press'; b.tabIndex = 0;
  b.innerHTML = `<img class="thumb" src="${carThumbnail(c)}" alt=""><b>${c.title || (c.owner === 'Nasza' ? 'Tata' : c.owner)}</b><small>${c.name}</small>`;
  b.addEventListener('click', () => { menuSel = i; openColors(); });
  carsEl.appendChild(b);
});
COLORS.forEach((c, i) => {
  const d = document.createElement('div');
  d.className = 'swatch'; d.title = c.name; d.tabIndex = 0;
  d.style.background = '#' + c.hex.toString(16).padStart(6, '0');
  d.addEventListener('click', () => { colorSel = i; updatePreview(); hop(previewEl); });
  swatchesEl.appendChild(d);
});
document.getElementById('goBtn').addEventListener('click', () => startGame());
document.getElementById('backBtn').addEventListener('click', () => showMenu());
function highlightMenu() { [...carsEl.children].forEach((el, i) => el.classList.toggle('sel', i === menuSel)); }
function openColors() {
  menuStep = 'color';
  const cur = COLORS.findIndex((c) => c.hex === CARS[menuSel].color);
  colorSel = cur >= 0 ? cur : 0;
  carsEl.style.display = 'none'; colorStep.style.display = 'flex';
  titleEl.textContent = 'Jaki kolor?';
  updatePreview();
}
function updatePreview() {
  CARS[menuSel].color = COLORS[colorSel].hex;
  previewEl.src = carThumbnail(CARS[menuSel], 640, 360);
  [...swatchesEl.children].forEach((el, i) => el.classList.toggle('sel', i === colorSel));
  carsEl.children[menuSel].querySelector('img').src = carThumbnail(CARS[menuSel]);
}
highlightMenu();
document.body.classList.remove('loading');
dealIn([...carsEl.children]);

const state = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, onBridge: false, elev: 0, pitch: 0 }; // onBridge/elev/pitch: estakada (estakada.js)
function startGame() {
  const i = menuSel;
  initAudio(); audio?.resume();
  if (isTouch && document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  }
  if (car) scene.remove(car);
  car = makeCar(CARS[i]);
  scene.add(car);
  fuel.setCar(CARS[i]);
  if (!started) Object.assign(state, { x: start.x, z: start.z, heading: start.heading, speed: 0, onBridge: false, elev: 0 });
  started = true;
  menu.style.display = 'none';
  document.body.classList.add('playing');
  playing = true;
  showBanner(CARS[i].title ? `Jedziemy: ${CARS[i].title}! 🚗` : `Jedziemy autem ${CARS[i].owner === 'Nasza' ? 'taty' : CARS[i].owner}! 🚗`);
}
function showMenu() {
  menuStep = 'car'; carsEl.style.display = 'flex'; colorStep.style.display = 'none';
  titleEl.textContent = 'Którym autem jedziemy?'; highlightMenu(); dealIn([...carsEl.children]);
  menu.style.display = 'flex'; document.body.classList.remove('playing'); playing = false;
}

let padPrev = {};
function menuPad() {
  for (const pad of navigator.getGamepads ? navigator.getGamepads() : []) {
    if (!pad) continue;
    const now = { l: pad.buttons[14]?.pressed || pad.axes[0] < -0.5, r: pad.buttons[15]?.pressed || pad.axes[0] > 0.5, a: pad.buttons[0]?.pressed, b: pad.buttons[1]?.pressed };
    const step = (d) => {
      if (menuStep === 'car') { menuSel = (menuSel + CARS.length + d) % CARS.length; highlightMenu(); }
      else { colorSel = (colorSel + COLORS.length + d) % COLORS.length; updatePreview(); hop(previewEl); }
    };
    if (now.l && !padPrev.l) step(-1);
    if (now.r && !padPrev.r) step(1);
    if (now.a && !padPrev.a) (menuStep === 'car' ? openColors() : startGame());
    if (now.b && !padPrev.b && menuStep === 'color') showMenu();
    padPrev = now;
  }
}

// ---------- HUD ----------
const bannerEl = document.getElementById('banner'), starsEl = document.getElementById('stars'), speedEl = document.getElementById('speed');
let bannerT = 0, stars = 0, penaltyT = 0;
function showBanner(txt) { bannerEl.textContent = txt; bannerEl.classList.add('show'); bannerT = 2.6; }

const mm = document.getElementById('minimap'), mg = mm.getContext('2d');
const MM_SCALE = 0.2; // px na metr przy powiększeniu minimapy
function drawMinimap() {
  const g = mg; g.fillStyle = '#e8e3d3'; g.fillRect(0, 0, 360, 260);
  g.save(); g.translate(180, 130); g.rotate(state.heading + Math.PI); g.scale(MM_SCALE * 2.2, MM_SCALE * 2.2); g.translate(-state.x, -state.z);
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#7d828a';
  for (const r of MAP.roads) {
    g.lineWidth = r.w; g.beginPath();
    r.p.forEach((p, i) => { const [x, z] = W(p); i ? g.lineTo(x, z) : g.moveTo(x, z); }); g.stroke();
  }
  g.fillStyle = '#c9b8a3';
  for (const b of MAP.buildings) { g.beginPath(); b.p.forEach((p, i) => { const [x, z] = W(p); i ? g.lineTo(x, z) : g.moveTo(x, z); }); g.fill(); }
  for (const p of pois) { g.fillStyle = p.done ? '#bbb' : POI_STYLE[p.c][1]; g.beginPath(); g.arc(p.x, p.z, 7, 0, 7); g.fill(); }
  g.fillStyle = '#ff9800'; g.fillRect(homeCenter.x - 9, homeCenter.z - 9, 18, 18);
  if (missions.target) { g.fillStyle = '#ffb400'; g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.arc(missions.target.x, missions.target.z, 16, 0, 7); g.fill(); g.stroke(); }
  g.restore();
  g.fillStyle = '#e53935'; g.beginPath(); g.moveTo(180, 116); g.lineTo(190, 142); g.lineTo(170, 142); g.fill();
}

const addStars = (n) => flyStars(n, [innerWidth / 2, 48], () => { stars++; starsEl.textContent = stars; });
const missions = new Missions({ scene, state, homeCenter, MAP, showBanner, addStars });
// telefon, pasażerowie, skutki misji, machanie z balkonu, parkowanie, brud/myjnia, album
missions.findSpot = drivableSpot; // przedmioty w mini-grach lądują tam, gdzie da się wjechać
const extras = new Extras({ scene, state, missions, MAP, showBanner, addStars, getCar: () => car });
const fuel = new Fuel({ state, missions, extras, MAP, showBanner, addStars, speak }); // bak i tankowanie (fuel.js)
extras.fuel = fuel;
hornHook = () => extras.onHorn();

// ---------- pętla gry ----------
const ROAD_Y = 0.21;
// granice mapy z danych (zasięg ulic) z marginesem
const BOUNDS = (() => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const r of MAP.roads) for (const [e, n] of r.p) { x0 = Math.min(x0, e); x1 = Math.max(x1, e); z0 = Math.min(z0, -n); z1 = Math.max(z1, -n); }
  return { x0: x0 + 10, x1: x1 - 10, z0: z0 + 10, z1: z1 - 10 }; })();
const MAX_FWD = 80 / 3.6, MAX_REV = 5; // m/s - ograniczenie 80 km/h
const clock = new THREE.Clock();
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camInit = false, mmT = 0;

// ---------- animacja zderzenia: potrząśnięcie kamery, odbicie auta, chmurka "BUM!" ----------
const calmMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const hit = { shake: 0, amp: 0, t: 9, tilt: 0, dir: 1, cool: 0 };
const _v = new THREE.Vector3();
function impact(kind, speed, x, z, dir) {
  if (speed < 2 || hit.cool > 0) return;          // przy bardzo małej prędkości bez animacji
  hit.cool = 0.35;
  const k = Math.min(1, speed / 14);              // skala zależna od prędkości
  if (!calmMotion()) { hit.shake = 0.25; hit.amp = 0.12 + 0.35 * k; }
  hit.t = 0; hit.tilt = 0.05 + 0.12 * k; hit.dir = dir;
  // chmurka w miejscu kontaktu
  _v.set(x, 1.6, z).project(camera);
  if (_v.z > 1) return;
  const sx = (_v.x * 0.5 + 0.5) * innerWidth, sy = (-_v.y * 0.5 + 0.5) * innerHeight;
  const label = kind === 'zaparkowane auto' ? 'BUM! 💫' : kind === 'żywopłot' ? 'Szur! 🌿' : 'BUM! 💥';
  const el = document.createElement('div'); el.className = 'boom sticker'; el.textContent = label;
  el.style.left = sx + 'px'; el.style.top = sy + 'px'; el.style.fontSize = Math.round(22 + 20 * k) + 'px';
  document.body.appendChild(el);
  const anim = calmMotion() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'translate(-50%,-50%) scale(.3) rotate(-12deg)', opacity: 0 },
    { transform: 'translate(-50%,-80%) scale(1.1) rotate(4deg)', opacity: 1, offset: 0.3 }, { transform: 'translate(-50%,-140%) scale(.9)', opacity: 0 }];
  el.animate(anim, { duration: 650, easing: 'cubic-bezier(.34,1.56,.64,1)' }).onfinish = () => el.remove();
  // iskierki / listki
  if (calmMotion()) return;
  const bits = kind === 'żywopłot' ? '🍃' : kind === 'zaparkowane auto' ? '✨' : '💫';
  for (let i = 0; i < 4 + Math.round(4 * k); i++) {
    const b = document.createElement('div'); b.className = 'fly'; b.textContent = bits; b.style.fontSize = '24px';
    document.body.appendChild(b);
    const a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 70 * (0.5 + k);
    b.animate([{ transform: `translate(${sx - 12}px, ${sy - 12}px) scale(.5)`, opacity: 1 },
      { transform: `translate(${sx - 12 + Math.cos(a) * r}px, ${sy - 12 + Math.sin(a) * r * 0.6 + 40}px) scale(1) rotate(${Math.random() * 360}deg)`, opacity: 0 }],
    { duration: 550 + Math.random() * 250, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => b.remove();
  }
}
function applyHitAnim(dt) {
  hit.cool -= dt;
  car.rotation.order = 'YXZ'; // przechył względem osi auta
  if (hit.shake > 0) { // potrząśnięcie kamery ~250 ms
    hit.shake -= dt;
    const a = hit.amp * Math.max(0, hit.shake / 0.25);
    camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a;
  }
  if (hit.t < 0.6) { // sprężynowe odbicie auta ~400 ms
    hit.t += dt;
    const sp = Math.exp(-hit.t * 9) * Math.cos(hit.t * 26);
    car.rotation.x = -hit.tilt * sp * hit.dir;  // przechył przód/tył
    car.rotation.z = hit.tilt * 0.5 * sp;
    car.position.y = ROAD_Y + state.elev + Math.max(0, hit.tilt * 2.2 * sp);
  } else { car.rotation.x = -state.pitch; car.rotation.z = 0; } // na rampie estakady auto pochylone
}

function update(dt) {
  const inp = missions.blocking ? { steer: 0, gas: 0 } : readInput();
  if (missions.blocking) state.speed *= 0.8;
  // prędkość
  if (inp.gas > 0) state.speed += (state.speed < 0 ? 12 : (state.speed < 8 ? 6.5 : 4.5)) * inp.gas * dt;
  else if (inp.gas < 0) state.speed += (state.speed > 0 ? 14 : 3) * inp.gas * dt;
  else state.speed -= Math.sign(state.speed) * Math.min(Math.abs(state.speed), 3.5 * dt);
  state.speed = Math.max(-MAX_REV, Math.min(MAX_FWD, state.speed));
  // skręt
  state.steer += (inp.steer - state.steer) * Math.min(1, dt * 6);
  const maxSteer = 0.55 - 0.37 * Math.min(1, Math.abs(state.speed) / MAX_FWD); // przy dużej prędkości łagodniej
  const yaw = (state.speed * Math.tan(state.steer * maxSteer)) / 2.9;
  const nh = state.heading + yaw * dt;
  const fx = Math.sin(nh), fz = Math.cos(nh);
  const nx = state.x + fx * state.speed * dt, nz = state.z + fz * state.speed * dt;
  // przeszkoda dla auta w (x, z) z kierunkiem h: na estakadzie tylko barierki i auta na górze, na ziemi wszystko (także filary)
  const hitAt = (x, z, h) => {
    const F = [x + Math.sin(h) * 1.4, z + Math.cos(h) * 1.4], B = [x - Math.sin(h) * 1.4, z - Math.cos(h) * 1.4];
    if (estakada.at(F[0], F[1], state.onBridge).rail || estakada.at(B[0], B[1], state.onBridge).rail) return 'barierka';
    const e = estakada.at(x, z, state.onBridge);
    if (e.on && e.y > 2.5) return traffic.hit(F[0], F[1], 1.1, e.y) || traffic.hit(B[0], B[1], 1.1, e.y) ? 'auto' : false;
    return hitsBuilding(F[0], F[1], 1.1) || hitsBuilding(B[0], B[1], 1.1);
  };
  const blocked = (x, z, h) => hitAt(x, z, h) || x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1;
  // już stoimy w przeszkodzie (np. auto z ruchu wjechało w nas) - pozwalamy wyjechać w każdą stronę, inaczej gra "zawiesza się"
  const stuck = blocked(state.x, state.z, state.heading);
  if (stuck || !blocked(nx, nz, nh)) { state.x = nx; state.z = nz; state.heading = nh; }
  else if (!blocked(nx, state.z, state.heading)) { state.x = nx; state.speed *= 0.9; }
  else if (!blocked(state.x, nz, state.heading)) { state.z = nz; state.speed *= 0.9; }
  else {
    if (Math.abs(state.speed) > 2) bump();
    const kind = hitAt(nx, nz, nh);
    const dirSign = state.speed >= 0 ? 1 : -1;
    impact(kind, Math.abs(state.speed), state.x + Math.sin(state.heading) * 2.4 * dirSign, state.z + Math.cos(state.heading) * 2.4 * dirSign, dirSign);
    if (kind && kind !== 'budynek' && kind !== 'barierka' && Math.abs(state.speed) > 3 && penaltyT <= 0) {
      stars = Math.max(0, stars - 1); starsEl.textContent = stars; penaltyT = 2; loseStar();
      showBanner(`Ups! ${kind[0].toUpperCase() + kind.slice(1)}! -1 ⭐`);
    }
    state.speed *= kind && kind !== 'budynek' && kind !== 'barierka' ? -0.45 : -0.25; // od płotów i żywopłotów mocniej odbija
  }
  penaltyT -= dt;
  { // estakada: czy jesteśmy na pomoście i na jakiej wysokości
    const e = estakada.at(state.x, state.z, state.onBridge);
    state.onBridge = e.on && !e.rail; state.elev = state.onBridge ? e.y : 0;
    state.pitch = state.onBridge ? estakada.pitchAt(state.x, state.z, state.heading) : 0;
  }

  details.update(state.x, state.z, dt);
  traffic.update(dt, state.x, state.z, state.heading, state.elev);
  trams.update(dt, state.x, state.z);
  fuel.update(dt, playing);
  missions.update(dt, clock.elapsedTime);
  car.position.set(state.x, ROAD_Y + state.elev, state.z); // jezdnia leży 20 cm nad gruntem (+ wysokość estakady)
  car.rotation.y = state.heading;
  for (const w of car.userData.wheels) {
    if (w.front) w.wg.rotation.y = state.steer * 0.5;
    w.spin.rotation.x += (state.speed * dt) / 0.38;
  }
  speedEl.textContent = Math.round(Math.abs(state.speed) * 3.6);

  // kamera za autem
  const camDist = 9 + Math.abs(state.speed) * 0.2;
  const desired = new THREE.Vector3(state.x - Math.sin(state.heading) * camDist, 4.2 + state.elev + Math.abs(state.speed) * 0.05, state.z - Math.cos(state.heading) * camDist);
  const fov = 60 + Math.abs(state.speed) * 0.6;
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * 0.1; camera.updateProjectionMatrix(); }
  const look = new THREE.Vector3(state.x + Math.sin(state.heading) * 5, 1.2 + state.elev, state.z + Math.cos(state.heading) * 5);
  if (!camInit) { camPos.copy(desired); camLook.copy(look); camInit = true; }
  const k = 1 - Math.exp(-dt * 5);
  camPos.lerp(desired, k); camLook.lerp(look, k);
  camera.position.copy(camPos); camera.lookAt(camLook);
  applyHitAnim(dt);

  // punkty
  for (const p of pois) {
    if (p.done) continue;
    if (Math.hypot(p.x - state.x, p.z - state.z) < 10) {
      p.done = true;
      flyStars(1, [innerWidth / 2, 48], () => { stars++; starsEl.textContent = stars; }); // startuje z napisu u góry
      p.sprite.material = p.sprite.material.clone(); p.sprite.material.opacity = 0.35; p.sprite.material.transparent = true;
      showBanner(`⭐ ${p.n}!`); ding();
    }
  }
  if (Math.hypot(homeCenter.x - state.x, homeCenter.z - state.z) < 25 && Math.abs(state.speed) < 0.5 && stars > 0 && !state.homeShown) {
    state.homeShown = true; showBanner('🏠 Jesteśmy w domu!'); ding();
  }
  if (Math.hypot(homeCenter.x - state.x, homeCenter.z - state.z) > 40) state.homeShown = false;

  if (engineOsc) {
    engineOsc.frequency.value = 38 + Math.abs(state.speed) * 9;
    engineGain.gain.value = 0.04 + Math.abs(state.speed) * 0.008;
  }
}

function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  if (playing) update(dt);
  else {
    menuPad();
    if (engineGain) engineGain.gain.value = 0;
    // w menu kamera krąży nad domem
    camera.position.set(homeCenter.x + Math.sin(t * 0.15) * 120, 70, homeCenter.z + Math.cos(t * 0.15) * 120);
    camera.lookAt(homeCenter.x, 10, homeCenter.z);
    camInit = false;
  }
  for (const p of pois) p.sprite.position.y = 7 + Math.sin(t * 2 + p.x) * 0.6;
  if (hornT > 0) hornT -= dt;
  extras.update(dt, t, stars, playing);
  if (bannerT > 0 && (bannerT -= dt) <= 0) bannerEl.classList.remove('show');
  if (playing && (mmT -= dt) <= 0) { drawMinimap(); mmT = 0.1; }
  if (auto !== null) document.title = (window.__stats || '') + ` dbg x=${state.x.toFixed(1)} z=${state.z.toFixed(1)} v=${state.speed.toFixed(2)} y=${state.elev.toFixed(2)} t=${t.toFixed(1)} hit=${hitsBuilding(state.x, state.z, 1.5)} tr=${traffic.cars.filter((c) => c.on).slice(0, 3).map((c) => c.x.toFixed(0) + ':' + c.z.toFixed(0) + '@' + c.v.toFixed(1)).join(',')}`;
  sky.update(camera, dt);
  updateChunks(camera);
  renderer.render(scene, camera);
  if (window.__wantStats && !window.__stats) {
    const rows = [];
    scene.traverseVisible((o) => { if (!o.isMesh) return; const g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); rows.push([Math.round(t), (o.isInstancedMesh ? 'I' : '') + (o.material.type || '').replace('Mesh', '').slice(0, 6) + ':' + (g.type || '').slice(0, 8)]); });
    const agg = {}; for (const [t, k] of rows) agg[k] = (agg[k] || 0) + t;
    window.__stats = `tris=${renderer.info.render.triangles} calls=${renderer.info.render.calls} ` + Object.entries(agg).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + '=' + v).join(' ');
  }
  requestAnimationFrame(loop);
}

splitLargeMeshes(scene, 430); // budynki, jezdnie, trawniki... w kwadratach - rysujemy tylko widoczne

// tryb testowy: ?auto=N startuje od razu autem N
const auto = new URLSearchParams(location.search).get('auto');
const pick = new URLSearchParams(location.search).get('pick');
if (pick !== null) { menuSel = +pick; openColors(); }
if (auto !== null) {
  car = makeCar(CARS[+auto || 0]); scene.add(car);
  Object.assign(state, { x: start.x, z: start.z, heading: start.heading, speed: 0, onBridge: false, elev: 0 });
  menu.style.display = 'none'; document.body.classList.add('playing'); playing = true; started = true;
  const qs = new URLSearchParams(location.search);
  if (qs.has('stop')) { const st = MAP.stops[+qs.get('stop')]; Object.assign(state, { x: st.x + 14, z: -st.y + 6, heading: -2.0 }); }
  if (qs.has('mission')) missions.start((await import('./missions.js')).MISSIONS[+qs.get('mission')]);
  if (qs.has('dice')) missions.dice('Jeśli zgadniesz, Marcin może iść na piwo!');
  if (qs.has('near')) { state.x = missions.target.x + 8; state.z = missions.target.z + 8; missions.update(0.016, 0); if (qs.has('ask')) document.querySelector('#talk .opt').click(); }
  if (qs.has('at')) { const [ax, az, ah] = qs.get('at').split(',').map(Number); Object.assign(state, { x: ax, z: az, heading: ah }); const e = estakada.at(ax, az, true); if (e.on && !e.rail) Object.assign(state, { onBridge: true, elev: e.y }); }
  if (qs.has('stats')) window.__wantStats = true;
  if (qs.has('poi')) {
    const near = [...pois].sort((a, b) => Math.hypot(a.x - start.x, a.z - start.z) - Math.hypot(b.x - start.x, b.z - start.z));
    const p = near[+qs.get('poi')];
    let bx = p.x - 16, bz = p.z; for (const [ox, oz] of [[-16, 0], [16, 0], [0, -16], [0, 16]]) if (!hitsBuilding(p.x + ox, p.z + oz, 2)) { bx = p.x + ox; bz = p.z + oz; break; }
    Object.assign(state, { x: bx, z: bz, heading: Math.atan2(p.x - bx, p.z - bz) });
    window.__stats = `pois=${pois.length}/${MAP.pois.length} hit=${hitsBuilding(p.x, p.z, 1.8)}`;
  }
  if (qs.has('drive')) { // test: jazda na wprost (opcjonalnie skręt: 1 lewo, -1 prawo) przez N s; ślad: n:wysokość[B = na estakadzie]
    const [sec, st] = qs.get('drive').split(',').map(Number), tr = [];
    keys.ArrowUp = true; if (st) keys[st > 0 ? 'ArrowLeft' : 'ArrowRight'] = true;
    for (let i = 0; i < sec * 30; i++) { update(1 / 30); if (i % 30 === 0) tr.push(`${(-state.z).toFixed(0)}:${state.elev.toFixed(1)}${state.onBridge ? 'B' : ''}`); }
    keys.ArrowUp = keys.ArrowLeft = keys.ArrowRight = false; window.__stats = 'drive ' + tr.join(' ');
  }
  if (qs.has('crash')) { state.heading = Math.atan2(homeCenter.x - state.x, homeCenter.z - state.z); state.speed = 12; for (let i = 0; i < 90 && hit.t > 0.6; i++) update(1 / 30); for (let i = 0; i < 3; i++) update(1 / 30); window.__stats = `crash t=${hit.t.toFixed(2)} tilt=${hit.tilt.toFixed(2)} boom=${document.querySelectorAll('.boom').length} rotX=${car.rotation.x.toFixed(3)}`; }
  // testy toru A (hold = dymki i telefon nie znikają same)
  if (qs.has('hold')) extras.hold = true;
  if (qs.has('phone')) extras.ring(extras.pickCall());
  if (qs.has('album')) { extras.total = 25; extras.openAlbum(); }
  if (qs.has('dirt')) extras.dirt = +qs.get('dirt');
  if (qs.has('wash')) { extras.dirt = 0.8; extras.washGame(); }
  if (qs.has('charge')) extras.chargeGame();
  if (qs.has('wave')) { const p = missions.place(qs.get('wave')); Object.assign(state, { x: p.x + 20, z: p.z + 20, heading: Math.atan2(-20, -20) }); update(1 / 30); hornT = 0; horn(); }
  if (qs.has('effects')) { extras.effect('marcinPiwo', true); const p = missions.place('kufloteka'); extras.effect('knoppers', { x: p.x + 25, z: p.z - 10 }); extras.effect('ogrodek', false);
    Object.assign(state, { x: p.x + 30, z: p.z + 25, heading: Math.atan2(-30, -25) }); }
  if (qs.has('veg')) { // warzywa: czy leżą w miejscach dostępnych autem
    const c = missions.place('worcella3a'); const res = [];
    missions.collect(['🥕', '🥦', '🍅'], 'worcella3a', 'test');
    for (const it of missions.items) res.push(`${Math.round(Math.hypot(it.x - c.x, it.z - c.z))}m/${hitsBuilding(it.x, it.z, 1.8) ? 'KOLIZJA' : 'ok'}`);
    window.__stats = 'veg ' + res.join(' ');
    const it = missions.items[0]; Object.assign(state, { x: it.x + 12, z: it.z, heading: -Math.PI / 2 });
  }
  if (qs.has('domcheck')) setTimeout(() => { const mi = document.getElementById('mini'), al = document.getElementById('album');
    window.__stats = `mini=${mi.style.display}/${mi.querySelectorAll('.spot').length}spots album=${al.style.display}/${al.querySelectorAll('.stk').length}stk/${al.querySelectorAll('.unl').length}unl dirtBox=${document.getElementById('dirtBox').className} dirt=${extras.dirt.toFixed(2)} pois=${pois.length}`; }, 500);
  if (qs.has('chat')) { missions.passenger('🐶', 'pies'); extras.chatT = 0; }
  if (qs.has('gas')) keys.ArrowUp = true;
  if (qs.has('left')) keys.ArrowLeft = true;
  for (let i = 0; i < (+qs.get('sim') || 0); i++) update(1 / 30);
}
loop();
