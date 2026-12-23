// Wersja 2 gry (folder v2/): ta sama mapa Odolan z OSM i te same misje Antka co w wersji głównej,
// plus bezpieczniejszy start, miększe kolizje, piesi i publiczny tryb Lokalni+ (?tryb=lokalni).
// Mapa, dane tramwajów, fonty, logo i three.js współdzielone z katalogu nadrzędnego (../).
import * as THREE from './lib/three.module.min.js';
import { makeCar, carThumbnail } from './cars.js';
import { buildDetails, buildWarsawSigns, LAMP_POINTS } from './details.js';
import { STREET_LINES } from './streets.js';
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
import { flyStars, loseStar, hop, dealIn, confetti } from './ui.js';
import { buildPedestrians } from './pedestrians.js';

// ---------- tryb gry: Antek v2 (domyślnie) albo publiczny Lokalni+ v1 ----------
const QS = new URLSearchParams(location.search);
const LOKALNI = QS.get('tryb') === 'lokalni';
document.body.classList.toggle('lokalni', LOKALNI);

// komunikaty na ekranie ładowania + chwila dla przeglądarki na odświeżenie ekranu między etapami
const loadMsgEl = document.getElementById('loadMsg');
const step = (t) => { loadMsgEl.textContent = t; return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); };
await step('Wczytuję logo sklepów…');
await loadLogos();


const MAP = window.MAP;
applyMapEdits(MAP); // ręczne zmiany z uwag do mapy (map-edits.js)
estakada.markBridgeRoads(MAP); // jezdnie na estakadzie al. Prymasa Tysiąclecia (estakada.js) - ziemia ich nie rysuje
const W = (p) => [p[0], -p[1]]; // OSM (wschód, północ) -> świat (x, z)

// ---------- auta ----------
const CARS = LOKALNI ? [ // tryb publiczny: neutralne nazwy, bez rodzinnych określeń
  { brand: 'cupra', name: 'SUV', owner: '', title: 'Cupra Terramar', color: 0x4e5359 },
  { brand: 'audi', name: 'SUV', owner: '', title: 'Audi Q5', color: 0x4e5359 },
  { brand: 'skoda', name: 'Elektryk', owner: '', title: 'Skoda Enyaq', color: 0x6b6b3a },
  { brand: 'mini', name: 'Auto miejskie', owner: '', title: 'Mini Cooper', color: 0xc0262d },
] : [
  { brand: 'cupra', name: 'Cupra Terramar', owner: 'Nasza', title: 'Cupra Taty', color: 0x4e5359 },
  { brand: 'audi', name: 'Audi Q5', owner: 'Hipsza', title: 'Audica Pawła', color: 0x4e5359 },
  { brand: 'skoda', name: 'Skoda Enyaq', owner: 'Marcina Mocko', title: 'Elektryk Marcina', color: 0x6b6b3a },
  { brand: 'mini', name: 'Mini Cooper', owner: 'Jara', title: 'Miniak Jara', color: 0xc0262d },
];

// ---------- renderer / scena ----------
const isTouch = matchMedia('(pointer: coarse)').matches;
// tryb lekki (telefony, albo ?lite): krótszy zasięg widzenia i mniej detali,
// ale wygładzanie krawędzi ZOSTAJE (uwaga Emila: w prototypie wszystko jest gładkie)
const LITE = (isTouch || new URLSearchParams(location.search).has('lite')) && !new URLSearchParams(location.search).has('full');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, LITE ? 1.75 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping; // płaskie, nasycone kolory jak w prototypie (bez filmowej korekcji)
renderer.setSize(innerWidth, innerHeight);
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY.horizon);
scene.fog = new THREE.Fog(0xcdeffd, LITE ? 150 : 260, LITE ? 380 : 620); // lekka mgła w kolorze nieba
if (LITE) setViewScale(0.55);
window.__LITE = LITE; // trees.js: bez cieni pod drzewami
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.5, 3000);
scene.add(new THREE.HemisphereLight(0xdcefff, 0xcfc8b8, 0.95)); // niebo + odbicie od ziemi, neutralnie
scene.add(new THREE.AmbientLight(0xfff6e8, 0.34)); // płaskie doświetlenie kreskówki
const sun = new THREE.DirectionalLight(0xfff1d6, 1.12);
const fill = new THREE.DirectionalLight(0xbfe0ff, 0.16); fill.position.set(140, 90, -120); scene.add(fill);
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
  tri(a, b, c, y, col) { // płaski trójkąt (x,z) skierowany w górę (kolejność wierzchołków zawsze CCW z góry)
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (const p of area > 0 ? [a, c, b] : [a, b, c]) { this.pos.push(p[0], y, p[1]); this.nor.push(0, 1, 0); this.col.push(col.r, col.g, col.b); }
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

// pas przesunięty względem osi ulicy (droga rowerowa i chodnik po obu stronach jezdni, jak w prototypie)
function offsetRibbon(batch, pts, off, w, y, col) {
  const P = pts.map(W), L = [], R = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    const nx = -dz, nz = dx;
    L.push([P[i][0] + nx * (off - w / 2), P[i][1] + nz * (off - w / 2)]);
    R.push([P[i][0] + nx * (off + w / 2), P[i][1] + nz * (off + w / 2)]);
  }
  for (let i = 0; i < P.length - 1; i++) {
    if (off < 0) { batch.tri(L[i], R[i], R[i + 1], y, col); batch.tri(L[i], R[i + 1], L[i + 1], y, col); }
    else { batch.tri(R[i], L[i], L[i + 1], y, col); batch.tri(R[i], L[i + 1], R[i + 1], y, col); } // przód trójkąta w górę po obu stronach
  }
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
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, S, S);
    blots(g, 14, S, 40, 120, ['rgba(120,120,120,0.10)', 'rgba(255,255,255,0.2)']);
    speckle(g, 26000, S, 1.6, ['#bdbdbd', '#cfcfcf', '#f7f7f7', '#a8a8a8']);
  }),
  // kostka betonowa 20×10 cm na mijankę, z jaśniejszymi/ciemniejszymi kostkami (kafelek 1,6 m)
  pavers: surfaceTex(512, (g, S) => {
    g.fillStyle = '#a8a59c'; g.fillRect(0, 0, S, S); // fugi szarej kostki
    const bw = S / 8, bh = S / 16;
    for (let r = 0; r < 16; r++) for (let c = -1; c < 9; c++) {
      const x = c * bw + (r % 2 ? bw / 2 : 0), y = r * bh, v = 202 + Math.floor((rnd() - 0.5) * 22);
      g.fillStyle = `rgb(${v},${v},${v - 4})`; g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
    speckle(g, 6000, S, 1.4, ['rgba(0,0,0,0.08)', 'rgba(255,255,255,0.12)']);
  }),
  // trawa: kępy jaśniejsze/ciemniejsze + kreseczki źdźbeł (kafelek 8 m)
  grass: surfaceTex(512, (g, S) => {
    g.fillStyle = '#f2f2e8'; g.fillRect(0, 0, S, S);
    blots(g, 40, S, 30, 110, ['rgba(255,255,210,0.35)', 'rgba(40,90,40,0.08)', 'rgba(190,230,140,0.25)']);
    for (let i = 0; i < 16000; i++) {
      const x = rnd() * S, y = rnd() * S, v = 170 + Math.floor(rnd() * 85);
      g.strokeStyle = `rgba(${v},${v},${v - 20},0.55)`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y - 2 - rnd() * 4); g.stroke();
    }
  }),
};
const texMat = (map) => new THREE.MeshLambertMaterial({ vertexColors: true, map, side: THREE.DoubleSide });

const groundTex = TEX.grass.clone(); groundTex.repeat.set(320, 320); groundTex.needsUpdate = true;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: 0x74a856, map: groundTex })); // trawnik jak na Odolanach
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// [kolor, wysokość, tekstura]; kolory stonowane (zdjęcia ulic), tekstura dodaje fakturę
const AREA_STYLE = { // kolory jak w rzeczywistości + lekka faktura trawy/asfaltu
  rail: [0xb3a58c, 0.03], dirt: [0xcbb894, 0.03], grass: [0x74a856, 0.05, 'grass'], flower: [0x9db873, 0.07, 'grass'],
  wood: [0x5d9450, 0.07, 'grass'], sand: [0xd9c69a, 0.07], playground: [0xd8b25e, 0.09], pitch: [0x5da24f, 0.09, 'grass'],
  water: [0x5b9db8, 0.09], parking: [0x555b61, 0.205, 'asphalt'],
};
{
  const plain = new Batch(), grassB = new Batch(), asphaltB = new Batch(), paversB = new Batch();
  const byTex = { grass: grassB, asphalt: asphaltB };
  for (const a of MAP.areas) {
    const [hex, y, tex] = AREA_STYLE[a.k] || [0x74a856, 0.05, 'grass'];
    const col = C(hex);
    const shape = new THREE.Shape(a.p.map((p) => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    (byTex[tex] || plain).addGeometry(g, () => col);
  }
  // nawierzchnie: chodnik = szara kostka, droga rowerowa = czerwony asfalt (jak w Warszawie), alejki = żwir, schody = beton
  const PATH = { f: [2.6, 0xd8d5cc, 0.15, paversB], c: [2.2, 0xb84a3c, 0.16, asphaltB], p: [2.0, 0xd6c9a8, 0.14, plain], s: [2.4, 0xcac7be, 0.15, paversB] }; // szara kostka, warszawska czerwień rowerowa, żwir
  for (const p of MAP.paths) { const [w, hex, y, b] = PATH[p.k] || PATH.f; ribbon(b, p.p, w, y, C(hex)); }
  for (const p of MAP.rails) ribbon(plain, p, 3, 0.17, C(0x8a7f6e));
  for (const r of MAP.roads) {
    if (r.bridge) continue;
    if (r.w >= 6) { // czerwone drogi rowerowe i jasne chodniki po obu stronach jezdni (znak rozpoznawczy prototypu)
      for (const sd of [-1, 1]) {
        offsetRibbon(paversB, r.p, sd * (r.w / 2 + 2.9), 2.6, 0.17, C(0xd8d5cc)); // chodnik z szarej kostki
        offsetRibbon(asphaltB, r.p, sd * (r.w / 2 + 0.85), 1.7, 0.185, C(0xb84a3c)); // czerwona droga rowerowa
      }
    }
    ribbon(asphaltB, r.p, r.w, 0.2, C(0x3f444a), 'all'); // ciemnoszary asfalt
  }
  scene.add(plain.mesh(flatMat));
  scene.add(grassB.mesh(texMat(TEX.grass), 8));
  scene.add(asphaltB.mesh(texMat(TEX.asphalt), 6));
  scene.add(paversB.mesh(texMat(TEX.pavers), 2.6));
}

await step('Stawiam bloki…');
// ---------- budynki ----------
const FACADES = await fetch('../facades.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})); // kolory ze zdjęć ulicy
const { homeCenter, edges: buildingEdges } = buildBuildings(scene, MAP, FACADES);

await step('Wieszam szyldy i stawiam przystanki…');
const details = buildDetails(scene, MAP);
buildWarsawSigns(scene, MAP); // tabliczki MSI + znaki D-6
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
// ---------- JEDEN system znaczników (jak w prototypie) ----------
// Ta sama forma wszędzie: okrągły medalion z ogonkiem-pinezką, biały środek, ten sam
// granatowy kontur i miękki cień; w środku ikona Lokalni+ albo emoji kategorii,
// mała odznaka kategorii w rogu. Ten sam styl na minimapie i w HUD.
const PIN_INK = '#16202e';
function drawPin(g, { ring, emoji, img, badge, done }) {
  const W2 = 256, cx = 128, cy = 116, R = 92;
  g.clearRect(0, 0, W2, 320);
  g.save();
  g.shadowColor = 'rgba(18,28,40,0.35)'; g.shadowBlur = 14; g.shadowOffsetY = 7;
  g.beginPath(); // ogonek pinezki + medalion jedną ścieżką
  g.moveTo(cx - 34, cy + R - 26);
  g.quadraticCurveTo(cx - 8, cy + R + 52, cx, 306);
  g.quadraticCurveTo(cx + 8, cy + R + 52, cx + 34, cy + R - 26);
  g.arc(cx, cy, R, Math.PI * 0.32, Math.PI * 0.68, true);
  g.closePath();
  g.fillStyle = done ? '#e8eae6' : '#fffdf7'; g.fill();
  g.restore();
  g.lineWidth = 9; g.strokeStyle = done ? '#8a929c' : PIN_INK; g.stroke();
  g.beginPath(); g.arc(cx, cy, R - 13, 0, Math.PI * 2);
  g.lineWidth = 7; g.strokeStyle = done ? '#b6bcc2' : ring; g.stroke();
  if (img && img.complete && img.naturalWidth) {
    g.save();
    g.beginPath(); g.arc(cx, cy, R - 20, 0, Math.PI * 2); g.clip();
    if (done) g.globalAlpha = 0.45;
    g.drawImage(img, cx - (R - 20), cy - (R - 20), (R - 20) * 2, (R - 20) * 2);
    g.restore();
  } else if (emoji) {
    g.font = '92px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (done) g.globalAlpha = 0.5;
    g.fillText(emoji, cx, cy + 6);
    g.globalAlpha = 1;
  }
  if (badge) { // odznaka kategorii / zaliczenia - ten sam kontur i cień
    const bx = cx + R - 26, by = cy + R - 30;
    g.save(); g.shadowColor = 'rgba(18,28,40,0.3)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
    g.beginPath(); g.arc(bx, by, 34, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.restore();
    g.lineWidth = 6; g.strokeStyle = done ? '#8a929c' : PIN_INK; g.stroke();
    g.font = '38px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(badge, bx, by + 3);
  }
}
const pinCanvases = [];
let lokalniImg = null;
function ensureLokalniImg() {
  if (!lokalniImg && window.LOKALNI_ICON) {
    lokalniImg = new Image();
    lokalniImg.onload = () => { for (const c of pinCanvases) { if (c.opts.useImg) c.opts.img = lokalniImg; drawPin(c.g, c.opts); c.tex.needsUpdate = true; } };
    lokalniImg.src = window.LOKALNI_ICON;
  }
}
const pinCache = {};
function pinTexture(key, opts) {
  if (pinCache[key]) return pinCache[key];
  ensureLokalniImg();
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 320;
  const g = cv.getContext('2d');
  const full = { ...opts, img: opts.useImg ? lokalniImg : null };
  drawPin(g, full);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  pinCanvases.push({ g, opts: full, tex: t });
  return (pinCache[key] = t);
}
// znacznik miejsca: Antek = emoji kategorii, Lokalni+ = ikona ze strony + odznaka kategorii
const poiTexture = (cat, done = false) => LOKALNI
  ? pinTexture(`lok-${cat}-${done}`, { ring: '#f06d51', useImg: true, badge: done ? '✅' : (POI_STYLE[cat] || ['📍'])[0], done })
  : pinTexture(`ant-${cat}-${done}`, { ring: (POI_STYLE[cat] || ['📍', '#e63b2e'])[1], emoji: (POI_STYLE[cat] || ['📍'])[0], badge: done ? '✅' : null, done });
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
// Lokalni+: pieczątki tylko w lokalnych miejscach; znane sieci pomijamy po nazwie
const LOKALNI_CATS = { piekarnia: 10, kawiarnia: 10, lody: 9, sklep: 7, apteka: 6 };
const CHAIN_RE = /żabka|biedronka|lidl|carrefour|rossmann|pepco|hebe|empik|delikatesy centrum|lewiatan|netto|auchan|kaufland|aldi|orlen|shell|mcdonald|kfc|cefarm|doz apteka|apteka gemini|super-pharm|media expert|rtv euro|action\b|dealz|tedi|kik\b/i;
const LOKALNI_ANCHOR = (() => { const sgn = MAP.signs.find((x) => /kufloteka/i.test(x.n)); return sgn ? { x: sgn.x, z: -sgn.y } : { x: 285, z: -140 }; })();
const MAX_STARS = LOKALNI ? 42 : Math.round(MAP.pois.length / 2), MIN_GAP = LOKALNI ? 55 : 35;
const poiCands = [];
for (const p of MAP.pois) {
  if (LOKALNI && (!(p.c in LOKALNI_CATS) || CHAIN_RE.test(p.n || ''))) continue;
  const [ox, oz] = W([p.x, p.y]);
  const dHome = Math.hypot(ox, oz); // dom = początek układu
  const dAnchor = Math.hypot(ox - LOKALNI_ANCHOR.x, oz - LOKALNI_ANCHOR.z);
  if (LOKALNI && dAnchor > 1100) continue; // pieczątki w zasięgu spaceru/jazdy od startu
  const score = LOKALNI
    ? LOKALNI_CATS[p.c] * 100 - dAnchor / 10
    : (POI_PRIORITY[p.c] || 1) + (dHome < 700 ? 4 : dHome < 1200 ? 2 : 0) + (p.c === 'sklep' && dHome < 500 ? 3 : 0);
  poiCands.push({ p, ox, oz, score });
}
poiCands.sort((a, b) => b.score - a.score);
const pois = [];
for (const c of poiCands) {
  if (pois.length >= MAX_STARS) break;
  if (pois.some((q) => Math.hypot(q.x - c.ox, q.z - c.oz) < MIN_GAP)) continue;
  const spot = drivableSpot(c.ox, c.oz);
  if (!spot || pois.some((q) => Math.hypot(q.x - spot.x, q.z - spot.z) < MIN_GAP)) continue; // brak miejsca do podjechania - pomijamy
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: poiTexture(c.p.c), depthTest: true, transparent: true }));
  sp.center.set(0.5, 0.04); // czubek pinezki w punkcie miejsca
  sp.position.set(spot.x, 0.4, spot.z); sp.scale.set(4.4, 5.5, 1);
  scene.add(sp);
  pois.push({ ...c.p, x: spot.x, z: spot.z, sprite: sp, done: false });
}
const homeSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: poiTexture('dom'), depthTest: true, transparent: true }));
homeSprite.center.set(0.5, 0.04);
homeSprite.position.set(homeCenter.x, 0.4, homeCenter.z); homeSprite.scale.set(5.2, 6.5, 1);
if (!LOKALNI) scene.add(homeSprite); // tryb publiczny: bez znacznika domu

// ---------- kolizje auta (v2): węższy hitbox, dwa koła o promieniu 0,95 m ----------
const CAR_R = 0.95, CAR_HALF = 1.25;
function hitAtCar(x, z, h, onBridge = false) {
  const F = [x + Math.sin(h) * CAR_HALF, z + Math.cos(h) * CAR_HALF], B = [x - Math.sin(h) * CAR_HALF, z - Math.cos(h) * CAR_HALF];
  if (estakada.at(F[0], F[1], onBridge).rail || estakada.at(B[0], B[1], onBridge).rail) return 'barierka';
  const e = estakada.at(x, z, onBridge);
  if (e.on && e.y > 2.5) return traffic.hit(F[0], F[1], CAR_R, e.y) || traffic.hit(B[0], B[1], CAR_R, e.y) ? 'auto' : false;
  return hitsBuilding(F[0], F[1], CAR_R) || hitsBuilding(B[0], B[1], CAR_R);
}

// ---------- start (v2): bezpieczne miejsce na prawym pasie, z wolną przestrzenią przed autem ----------
function findStart(anchor) {
  let best = null;
  for (const r of MAP.roads) {
    if (r.w < 6 || r.bridge) continue;
    const P = r.p.map(W);
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 12) continue;
      const ux = dx / l, uz = dz / l;
      for (const dir of r.one ? [1] : [1, -1]) {
        const hx = ux * dir, hz = uz * dir, heading = Math.atan2(hx, hz);
        const rx = -hz, rz = hx; // prawa strona kierunku jazdy
        const off = Math.min(r.w / 4, r.w / 2 - 1.35);
        for (const t of [0.25, 0.4, 0.55, 0.7]) {
          const x = a[0] + dx * t + rx * off, z = a[1] + dz * t + rz * off;
          const d = Math.hypot(x - anchor.x, z - anchor.z);
          if (d > 420) continue;
          if (hitAtCar(x, z, heading)) continue;
          // wolny pas przed autem (i trochę za nim), żeby ruszyć bez ocierania się o zaparkowane auta
          let clear = true;
          for (const ahead of [-5, 5, 9, 13, 17]) if (hitAtCar(x + hx * ahead, z + hz * ahead, heading)) { clear = false; break; }
          if (!clear) continue;
          const score = d + (r.w < 7 ? 25 : 0);
          if (!best || score < best.score) best = { score, d, x, z, heading };
        }
      }
    }
  }
  if (best) return best;
  return { x: anchor.x, z: anchor.z, heading: 0, d: 0 }; // awaryjnie: sam punkt kotwiczny
}
const start = findStart(LOKALNI ? LOKALNI_ANCHOR : homeCenter);
const orbitCenter = LOKALNI ? { x: start.x, y: 0, z: start.z } : homeCenter; // kamera menu
const pedestrians = buildPedestrians(scene, MAP, LITE);

// ---------- dźwięk (z pierwszej wersji / prototypu Agenta + oryginału Emila) ----------
// Silnik, klakson, sukces i pieczątka: prototyp (triangle 55 Hz + lowpass, beep-y).
// Lektor misji: oryginał Emila (missions.js speak). Zderzenie: oryginał (niski ton).
let audio = null, masterGain = null, engineOsc = null, engineOsc2 = null, engineGain = null, engineFilter = null;
let muted = false;
try { muted = localStorage.getItem('dzwiek') === '0'; } catch (e) { /* brak localStorage */ }
function initAudio() { // odblokowanie pierwszym gestem (iOS): wywołuj z kliknięcia/dotknięcia/klawisza
  if (audio) { if (audio.state === 'suspended') audio.resume().catch(() => {}); return; }
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audio.createGain();
    masterGain.gain.value = muted ? 0 : 0.9;
    masterGain.connect(audio.destination);
    // silnik jak w prototypie: trójkąt + cichy piłokształtny harmoniczny, filtr dolnoprzepustowy
    engineOsc = audio.createOscillator(); engineOsc.type = 'triangle'; engineOsc.frequency.value = 52;
    engineOsc2 = audio.createOscillator(); engineOsc2.type = 'sawtooth'; engineOsc2.frequency.value = 104;
    const g2 = audio.createGain(); g2.gain.value = 0.25;
    engineFilter = audio.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420; engineFilter.Q.value = 0.6;
    engineGain = audio.createGain(); engineGain.gain.value = 0; // start bez trzasku: gain rośnie płynnie w updateEngine
    engineOsc.connect(engineFilter); engineOsc2.connect(g2); g2.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(masterGain);
    engineOsc.start(); engineOsc2.start();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch (e) { audio = null; }
}
addEventListener('pointerdown', initAudio, { passive: true });
addEventListener('keydown', initAudio);
function beep(freq, dur, type = 'sine', vol = 0.16, delay = 0) {
  if (!audio || muted) return;
  const t = audio.currentTime + delay;
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012); // miękki atak, bez trzasku
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(masterGain); o.start(t); o.stop(t + dur + 0.03);
}
const sndClick = () => beep(700, 0.07, 'triangle', 0.1);                       // prototyp
const sndStart = () => [523, 659, 784].forEach((f, i) => beep(f, 0.22, 'triangle', 0.14, i * 0.09));
const sndSuccess = () => [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.28, 'triangle', 0.17, i * 0.11)); // prototyp: misja/gwiazdka
const sndStamp = () => { beep(140, 0.16, 'sine', 0.3); beep(880, 0.22, 'triangle', 0.15, 0.1); beep(1175, 0.3, 'triangle', 0.15, 0.2); }; // prototyp: stempel
const sndBadge = () => [659, 784, 1047, 1319, 1568].forEach((f, i) => beep(f, 0.34, 'triangle', 0.17, i * 0.12));
const sndPhone = () => { beep(1047, 0.14, 'sine', 0.11); beep(1319, 0.14, 'sine', 0.11, 0.18); beep(1047, 0.14, 'sine', 0.11, 0.36); }; // prototyp
const ding = sndSuccess;
let hornT = 0, hornHook = null;
const horn = () => { if (hornT > 0) return; hornT = 0.5; initAudio(); hornHook?.();
  beep(392, 0.34, 'square', 0.09); beep(494, 0.34, 'square', 0.09); };          // prototyp + oryginał (te same tony)
const bump = (hard = true) => { beep(hard ? 82 : 110, 0.18, 'sine', hard ? 0.32 : 0.16);
  if (hard) beep(55, 0.24, 'triangle', 0.22, 0.02); };                          // oryginał: niski ton zderzenia
let lastGas = 0;
function updateEngine(speed, gas, on) {
  if (!audio || !engineOsc) return;
  const t = audio.currentTime, v = Math.abs(speed);
  const freq = 52 + v * 6.5 + (gas > 0 ? 14 : 0);                               // prototyp: 52 + |v|*6,5 + gaz
  engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
  engineOsc2.frequency.setTargetAtTime(freq * 2.02, t, 0.08);
  engineFilter.frequency.setTargetAtTime(380 + v * 55 + (gas > 0 ? 160 : 0), t, 0.1);
  const target = muted || !on ? 0 : 0.016 + v * 0.0016 + (gas > 0 ? 0.006 : 0); // prototyp, umiarkowana głośność
  engineGain.gain.setTargetAtTime(target, t, 0.12);                             // płynnie, bez trzasków
}
function setMuted(m) {
  muted = m;
  try { localStorage.setItem('dzwiek', m ? '0' : '1'); } catch (e) { /* brak localStorage */ }
  if (masterGain) masterGain.gain.setTargetAtTime(m ? 0 : 0.9, audio.currentTime, 0.03);
  const b = document.getElementById('soundBtn');
  if (b) b.innerHTML = m ? '🔇<span>Cisza</span>' : '🔊<span>Dźwięk</span>';
}
{
  const b = document.getElementById('soundBtn');
  if (b) {
    if (muted) b.innerHTML = '🔇<span>Cisza</span>';
    b.addEventListener('click', () => { initAudio(); setMuted(!muted); if (!muted) sndClick(); });
  }
}

// ---------- sterowanie ----------
const keys = {};
const touch = { L: false, R: false, G: false, B: false };
const CTL = [['bL', 'L'], ['bR', 'R'], ['bG', 'G'], ['bB', 'B']];
const syncCtl = () => { // wyraźny stan wciśnięcia także przy klawiaturze, jak w prototypie
  const kb = { L: keys.ArrowLeft || keys.KeyA, R: keys.ArrowRight || keys.KeyD, G: keys.ArrowUp || keys.KeyW, B: keys.ArrowDown || keys.KeyS };
  for (const [id, k] of CTL) document.getElementById(id).classList.toggle('on', !!(touch[k] || kb[k]));
};
addEventListener('keydown', (e) => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if ((e.code === 'Space' || e.code === 'KeyH') && !e.repeat) horn();
  syncCtl();
});
addEventListener('keyup', (e) => { keys[e.code] = false; syncCtl(); });
// multitouch jak w prototypie: każdy przycisk łapie swój pointer (capture), palec może się przesuwać
for (const [id, k] of CTL) {
  const el = document.getElementById(id), pointers = new Set();
  const set = () => { touch[k] = pointers.size > 0; syncCtl(); };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); pointers.add(e.pointerId); try { el.setPointerCapture(e.pointerId); } catch (err) {} set(); });
  const off = (e) => { pointers.delete(e.pointerId); set(); };
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('lostpointercapture', off);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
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
const swatchesEl = document.getElementById('swatches'), colorLabel = document.getElementById('colorLabel');
let menuSel = 0, colorSel = 0, playing = false, started = false, car = null;
// kreskówkowe sylwetki aut z boku, jak w prototypie, ale charakterystyczne dla modelu
function carSideSVG(c) {
  const fill = '#' + c.color.toString(16).padStart(6, '0'), ink = '#17324f', glass = '#9fd4ec';
  const wheel = (x) => `<circle cx="${x}" cy="86" r="17" fill="${ink}"/><circle cx="${x}" cy="86" r="8" fill="#fff"/>`;
  const shadow = '<ellipse cx="110" cy="104" rx="88" ry="7" fill="rgba(23,50,79,.16)"/>';
  const body = {
    cupra: `<path d="M14 78 Q12 62 30 57 L62 51 Q80 24 106 21 L146 21 Q168 23 180 42 L196 55 Q208 59 207 72 L206 80 Q205 86 198 86 L188 86 A18 18 0 0 0 152 86 L76 86 A18 18 0 0 0 40 86 L22 86 Q14 86 14 78Z" fill="${fill}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>
      <path d="M70 50 L94 27 L112 26 L112 50Z M120 26 L144 26 Q160 28 170 43 L176 50 L120 50Z" fill="${glass}" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M20 66 L44 63" stroke="#ffd94d" stroke-width="6" stroke-linecap="round"/><path d="M30 74 L196 74" stroke="#b87333" stroke-width="3"/>
      <path d="M186 60 L203 64" stroke="#e63b2e" stroke-width="5" stroke-linecap="round"/>${wheel(58)}${wheel(170)}`,
    audi: `<path d="M16 78 Q14 62 34 57 L64 52 Q82 26 108 23 L148 23 Q170 25 182 44 L196 56 Q207 60 206 73 L205 80 Q204 86 197 86 L188 86 A18 18 0 0 0 152 86 L76 86 A18 18 0 0 0 40 86 L24 86 Q16 86 16 78Z" fill="${fill}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>
      <path d="M72 51 L96 29 L113 28 L113 51Z M121 28 L146 28 Q162 30 172 45 L178 51 L121 51Z" fill="${glass}" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/>
      <rect x="17" y="62" width="10" height="14" rx="3" fill="#d7dee5" stroke="${ink}" stroke-width="3"/>
      <circle cx="34" cy="69" r="3" fill="none" stroke="#d7dee5" stroke-width="2"/><circle cx="41" cy="69" r="3" fill="none" stroke="#d7dee5" stroke-width="2"/>
      <path d="M188 62 L203 65" stroke="#e63b2e" stroke-width="5" stroke-linecap="round"/>${wheel(58)}${wheel(170)}`,
    skoda: `<path d="M14 76 Q16 60 38 55 L70 50 Q88 23 114 20 L150 21 Q172 24 184 43 L198 56 Q208 61 207 73 L206 80 Q205 86 198 86 L188 86 A18 18 0 0 0 152 86 L76 86 A18 18 0 0 0 40 86 L22 86 Q14 84 14 76Z" fill="${fill}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>
      <path d="M78 49 L102 26 L117 25 L117 49Z M125 25 L148 26 Q164 28 174 43 L180 49 L125 49Z" fill="${glass}" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M20 62 L46 59" stroke="#bfe6f7" stroke-width="6" stroke-linecap="round"/>
      <path d="M112 56 L100 72 L110 72 L102 84 L124 66 L113 66 L122 56Z" fill="#ffc93c" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>${wheel(58)}${wheel(170)}`,
    mini: `<path d="M34 78 Q30 62 46 57 L62 54 L74 34 Q77 27 86 27 L140 27 Q150 27 156 36 L168 52 L188 57 Q202 61 201 74 L200 80 Q199 86 192 86 L184 86 A18 18 0 0 0 148 86 L84 86 A18 18 0 0 0 48 86 L42 86 Q35 86 34 78Z" fill="${fill}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>
      <rect x="72" y="20" width="82" height="10" rx="5" fill="#fff" stroke="${ink}" stroke-width="4"/>
      <path d="M82 52 L92 35 L112 34 L112 52Z M119 34 L140 34 Q148 35 154 44 L160 52 L119 52Z" fill="${glass}" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/>
      <circle cx="44" cy="62" r="8" fill="#fff3b0" stroke="${ink}" stroke-width="4"/>
      <path d="M186 60 L199 64" stroke="#fff" stroke-width="5" stroke-linecap="round"/>${wheel(66)}${wheel(166)}`,
  }[c.brand];
  return `<svg viewBox="0 0 220 112" role="img" aria-label="${c.name}">${shadow}${body}</svg>`;
}
function renderCarCards() {
  [...carsEl.children].forEach((el, i) => { el.querySelector('.thumb').innerHTML = carSideSVG(CARS[i]); el.classList.toggle('sel', i === menuSel); });
}
CARS.forEach((c, i) => {
  const b = document.createElement('div');
  b.className = 'car-btn sticker press'; b.tabIndex = 0;
  b.innerHTML = `<div class="thumb"></div><b>${c.title}</b><small>${c.name}</small>`;
  b.addEventListener('click', () => { initAudio(); sndClick(); selectCar(i); });
  carsEl.appendChild(b);
});
COLORS.forEach((c, i) => {
  const d = document.createElement('div');
  d.className = 'swatch'; d.title = c.name; d.tabIndex = 0;
  d.style.background = '#' + c.hex.toString(16).padStart(6, '0');
  d.addEventListener('click', () => { initAudio(); sndClick(); colorSel = i; applyColor(); hop(d); });
  swatchesEl.appendChild(d);
});
document.getElementById('goBtn').addEventListener('click', () => { initAudio(); sndStart(); startGame(); });
function selectCar(i) {
  menuSel = i;
  const cur = COLORS.findIndex((c) => c.hex === CARS[i].color);
  colorSel = cur >= 0 ? cur : 0;
  applyColor();
}
function applyColor() {
  CARS[menuSel].color = COLORS[colorSel].hex;
  colorLabel.textContent = 'Kolor auta: ' + COLORS[colorSel].name.toLowerCase();
  [...swatchesEl.children].forEach((el, i) => el.classList.toggle('sel', i === colorSel));
  renderCarCards();
}
function highlightMenu() { renderCarCards(); }
function openColors() { selectCar(menuSel); } // zgodność z parametrem testowym ?pick
selectCar(0);
highlightMenu();
document.body.classList.remove('loading');
dealIn([...carsEl.children]);

const state = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, onBridge: false, elev: 0, pitch: 0 }; // onBridge/elev/pitch: estakada (estakada.js)
function startGame() {
  const i = menuSel;
  initAudio();
  if (isTouch && document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  }
  if (car) scene.remove(car);
  car = makeCar(CARS[i]);
  scene.add(car);
  if (!LOKALNI) fuel.setCar(CARS[i]);
  if (!started) Object.assign(state, { x: start.x, z: start.z, heading: start.heading, speed: 0, onBridge: false, elev: 0 });
  started = true;
  menu.style.display = 'none';
  document.body.classList.add('playing');
  playing = true;
  if (LOKALNI) showBanner(stamps >= 5 ? '🏅 Masz już odznakę „Odkrywca okolicy”! Jedź dalej — rabaty i pieczątki czekają w lokalach z okolicy' : `Podjeżdżaj do lokali z ikoną Lokalni+ i zbieraj pieczątki: ${stamps}/5 do odznaki „Odkrywca okolicy”`);
  else showBanner(CARS[i].title ? `Jedziemy: ${CARS[i].title}! 🚗` : `Jedziemy autem ${CARS[i].owner === 'Nasza' ? 'taty' : CARS[i].owner}! 🚗`);
}
function showMenu() {
  highlightMenu(); dealIn([...carsEl.children]);
  menu.style.display = 'flex'; document.body.classList.remove('playing'); playing = false;
}

let padPrev = {};
function menuPad() {
  for (const pad of navigator.getGamepads ? navigator.getGamepads() : []) {
    if (!pad) continue;
    const now = { l: pad.buttons[14]?.pressed || pad.axes[0] < -0.5, r: pad.buttons[15]?.pressed || pad.axes[0] > 0.5, a: pad.buttons[0]?.pressed, b: pad.buttons[1]?.pressed };
    const step = (d) => selectCar((menuSel + CARS.length + d) % CARS.length);
    if (now.l && !padPrev.l) step(-1);
    if (now.r && !padPrev.r) step(1);
    if (now.a && !padPrev.a) startGame();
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
  const g = mg; g.fillStyle = '#e9efe3'; g.fillRect(0, 0, 360, 260);
  g.save(); g.translate(180, 130); g.rotate(state.heading + Math.PI); g.scale(MM_SCALE * 2.2, MM_SCALE * 2.2); g.translate(-state.x, -state.z);
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#ffffff';
  for (const r of MAP.roads) {
    g.lineWidth = r.w; g.beginPath();
    r.p.forEach((p, i) => { const [x, z] = W(p); i ? g.lineTo(x, z) : g.moveTo(x, z); }); g.stroke();
  }
  g.fillStyle = '#cfd0cb'; // budynki na minimapie: jasna szarość jak elewacje
  for (const b of MAP.buildings) { g.beginPath(); b.p.forEach((p, i) => { const [x, z] = W(p); i ? g.lineTo(x, z) : g.moveTo(x, z); }); g.fill(); }
  // znaczniki minimapy: ta sama pinezka-medalion co w świecie (biały środek, kontur, ogonek)
  const mmPin = (x, z, ring, img, emoji, done) => {
    g.save(); if (done) g.globalAlpha = 0.45;
    g.beginPath(); g.moveTo(x - 7, z + 8); g.lineTo(x, z + 24); g.lineTo(x + 7, z + 8); g.closePath();
    g.fillStyle = '#fffdf7'; g.fill(); g.lineWidth = 3; g.strokeStyle = PIN_INK; g.stroke();
    g.beginPath(); g.arc(x, z, 15, 0, 7); g.fillStyle = '#fffdf7'; g.fill(); g.stroke();
    g.beginPath(); g.arc(x, z, 11.5, 0, 7); g.lineWidth = 3.5; g.strokeStyle = ring; g.stroke();
    if (img && img.complete && img.naturalWidth) {
      g.save(); g.beginPath(); g.arc(x, z, 10.5, 0, 7); g.clip(); g.drawImage(img, x - 10.5, z - 10.5, 21, 21); g.restore();
    } else if (emoji) { g.font = '15px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, x, z + 1); }
    g.restore();
  };
  for (const p of pois) {
    if (LOKALNI) mmPin(p.x, p.z, '#f06d51', lokalniImg, null, p.done);
    else mmPin(p.x, p.z, POI_STYLE[p.c][1], null, POI_STYLE[p.c][0], p.done);
  }
  if (!LOKALNI) mmPin(homeCenter.x, homeCenter.z, '#ff9800', null, '🏠', false);
  // nazwy ulic na minimapie (najbliższe, wzdłuż przebiegu ulicy)
  {
    const labels = [];
    for (const [name, segs] of STREET_LINES) {
      let best = null;
      for (const seg of segs) for (let i = 1; i < seg.length; i++) {
        const [ax, az] = W(seg[i - 1]), [bx, bz] = W(seg[i]);
        const mx = (ax + bx) / 2, mz = (az + bz) / 2, d = Math.hypot(mx - state.x, mz - state.z);
        if (d < 300 && (!best || d < best.d)) best = { d, mx, mz, ang: Math.atan2(bz - az, bx - ax) };
      }
      if (best) labels.push({ name, ...best });
    }
    labels.sort((a, b) => a.d - b.d);
    g.font = '800 25px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const lb of labels.slice(0, 4)) {
      g.save(); g.translate(lb.mx, lb.mz); g.rotate(lb.ang);
      g.lineWidth = 7; g.strokeStyle = 'rgba(255,253,244,0.9)'; g.strokeText(lb.name, 0, 0);
      g.fillStyle = '#17324f'; g.fillText(lb.name, 0, 0); g.restore();
    }
  }
  if (missions.target) mmPin(missions.target.x, missions.target.z, '#e63b2e', null, '⭐', false); // cel misji: ta sama pinezka
  g.restore();
  g.fillStyle = '#e53935'; g.beginPath(); g.moveTo(180, 116); g.lineTo(190, 142); g.lineTo(170, 142); g.fill();
}

const addStars = (n) => flyStars(n, [innerWidth / 2, 48], () => { stars++; starsEl.textContent = stars; });
const missions = new Missions({ scene, state, homeCenter, MAP, showBanner, addStars });
// telefon, pasażerowie, skutki misji, machanie z balkonu, parkowanie, brud/myjnia, album
missions.findSpot = drivableSpot; // przedmioty w mini-grach lądują tam, gdzie da się wjechać
// tryb Lokalni+: żadnych misji rodzinnych, telefonu, albumu ani baku - tylko pieczątki (niżej)
const extras = LOKALNI
  ? { update() {}, onHorn() {}, ring() {}, pickCall() { return null; }, openAlbum() {}, effect() {}, washGame() {}, chargeGame() {}, dirt: 0, total: 0, hold: false }
  : new Extras({ scene, state, missions, MAP, showBanner, addStars, getCar: () => car });
const fuel = LOKALNI ? { setCar() {}, update() {} } : new Fuel({ state, missions, extras, MAP, showBanner, addStars, speak });
if (!LOKALNI) { extras.fuel = fuel; hornHook = () => extras.onHorn(); }

// ---------- Lokalni+: karty lokali, pieczątki i odznaka „Odkrywca okolicy” ----------
// Jak w aplikacji: każdy lokal ma własną kartę pieczątek (10 pól), ofertę % z kodem QR
// potwierdzanym PIN-em, a odznaka jest za 5 różnych lokali. Komunikaty ze strony lokalniplus.pl.
let stamps = 0, badgeShown = false, pendingBadge = false;
const STAMP_KEY = 'lokalniPieczatkiV1';       // stary zapis: lista odwiedzonych lokali
const CARD_KEY = 'lokalniKartyV2';            // nowy zapis: { cards: {id: liczba pieczątek}, visited: [id] }
const venueCards = {};                        // id lokalu -> pieczątki na jego karcie (0-10)
function stampId(p) { return `${p.n}|${Math.round(p.x)},${Math.round(p.z)}`; }
function renderStamps() {
  starsEl.textContent = stamps;
  const dots = document.getElementById('stampDots');
  if (dots) dots.innerHTML = [0, 1, 2, 3, 4].map((i) => `<i class="${i < Math.min(stamps, 5) ? 'on' : ''}">${i < Math.min(stamps, 5) ? `<img src="${window.LOKALNI_ICON}" alt="">` : ''}</i>`).join('') + '<b class="pct">%</b>';
}
function saveCards() {
  try {
    localStorage.setItem(CARD_KEY, JSON.stringify({ cards: venueCards, visited: pois.filter((p) => p.done).map(stampId) }));
  } catch (e) { /* localStorage niedostępny - postęp liczy się tylko w tej sesji */ }
}
if (LOKALNI) {
  document.querySelector('#starBox .ico').innerHTML = `<img src="${window.LOKALNI_ICON}" alt="Lokalni+">`;
  let visited = [];
  try {
    const v2 = JSON.parse(localStorage.getItem(CARD_KEY) || 'null');
    if (v2) { Object.assign(venueCards, v2.cards || {}); visited = v2.visited || []; }
    else visited = JSON.parse(localStorage.getItem(STAMP_KEY) || '[]'); // migracja ze starego zapisu
  } catch (e) { visited = []; }
  for (const p of pois) if (visited.includes(stampId(p))) {
    p.done = true;
    p.sprite.material.map = poiTexture(p.c, true);
    if (!venueCards[stampId(p)]) venueCards[stampId(p)] = 1;
  }
  stamps = pois.filter((p) => p.done).length;
  badgeShown = stamps >= 5;
  // parametr testowy: ?pieczatki=4 ustawia postęp na N lokali (bez zapisu), do testu odznaki
  const seed = parseInt(QS.get('pieczatki') || '', 10);
  if (!Number.isNaN(seed) && seed > stamps) {
    for (const p of [...pois].reverse()) { // od końca listy, żeby najbliższy lokal został do zdobycia w teście
      if (stamps >= seed) break;
      if (!p.done) { p.done = true; stamps++; venueCards[stampId(p)] = 1; p.sprite.material.map = poiTexture(p.c, true); }
    }
    badgeShown = stamps >= 5;
  }
  renderStamps();
  const panel = document.createElement('div');
  panel.id = 'badgePanel';
  panel.innerHTML = `<div class="box sticker">
    <div class="badge-logo"><img src="${window.LOKALNI_LOGO}" alt="Lokalni+"></div>
    <div class="stamp-row">${`<i class="on"><img src="${window.LOKALNI_ICON}" alt=""></i>`.repeat(5)}</div>
    <h2>Odkrywca okolicy!</h2>
    <p>Odwiedziłeś 5 lokali na Odolanach i zebrałeś 5 pieczątek. Tak działa Lokalni+:
       rabaty i oferty % z kodem QR przy kasie, cyfrowe pieczątki bez papierowych kart
       i nagrody w lokalach z Twojej okolicy — tylko lokalne biznesy, bez wielkich sieci.
       A obok lokali akcje sąsiedzkie, bo lokalnie znaczy też: razem.</p>
    <div class="badge-btns">
      <a class="mbtn go sticker press" href="https://lokalniplus.pl" target="_blank" rel="noopener">Poznaj Lokalni+</a>
      <div class="mbtn sticker press" id="badgeClose" tabindex="0">Jadę dalej 🚗</div>
    </div></div>`;
  document.body.appendChild(panel);
  panel.querySelector('#badgeClose').onclick = () => { sndClick(); panel.style.display = 'none'; };
}
// nagrody i oferty kategorii: ogólnie, bez obiecywania konkretnej nagrody w konkretnym lokalu z OSM
const VENUE_CAT = {
  piekarnia: ['Piekarnia', 'Chleb gratis', 10], kawiarnia: ['Kawiarnia', 'Kawa gratis', 10],
  lody: ['Lodziarnia', 'Gałka lodów gratis', 15], sklep: ['Sklep osiedlowy', 'Produkt gratis', 10],
  apteka: ['Apteka', 'Witaminy gratis', 10], silownia: ['Siłownia', 'Wejście gratis', 15],
  przedszkole: ['Przedszkole', 'Dzień próbny gratis', 10], szkola: ['Szkoła', 'Zajęcia gratis', 10],
  lekarz: ['Przychodnia', 'Konsultacja gratis', 10], weterynarz: ['Weterynarz', 'Przegląd pupila gratis', 10],
  poczta: ['Poczta', 'Wysyłka gratis', 10], stacja: ['Stacja', 'Mycie auta gratis', 10],
  ladowarka: ['Ładowarka', 'Ładowanie gratis', 15], myjnia: ['Myjnia', 'Mycie gratis', 15],
  plac: ['Plac zabaw', 'Atrakcja gratis', 10], dom: ['Dom', 'Nagroda gratis', 10],
};
const LOKALNI_INFO = [
  'Pieczątki są cyfrowe, bez papierowych kart — każdy lokal ma w aplikacji osobną kartę.',
  'Gdy zapełnisz kartę pieczątek, nagrodę odbierzesz w tym samym lokalu.',
  'Wspierasz lokalny biznes: skupiamy lokale z okolicy, bez wielkich sieci.',
  'Lokalnie znaczy też: razem — obok lokali akcje sąsiedzkie, zbiórki i wydarzenia z okolicy.',
  'Startujemy na Odolanach, w okolicy ul. Jana Kazimierza. Kolejne okolice wkrótce.',
  'Dla mieszkańców wszystko jest darmowe, a oferty przeglądasz bez zakładania konta.',
];
let venueCardT = 0, qrT = 0, infoIdx = 0;
function drawQr(p) { // dekoracyjny kod QR (jak w aplikacji: pokazujesz przy kasie, lokal potwierdza PIN-em)
  const cv = document.getElementById('vcQrCanvas'); if (!cv) return;
  const g = cv.getContext('2d'), N = 25, cell = cv.width / N;
  let seed = 0; for (const ch of stampId(p)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#131720';
  const finder = (x, y) => { g.fillRect(x * cell, y * cell, 7 * cell, 7 * cell); g.fillStyle = '#fff';
    g.fillRect((x + 1) * cell, (y + 1) * cell, 5 * cell, 5 * cell); g.fillStyle = '#131720';
    g.fillRect((x + 2) * cell, (y + 2) * cell, 3 * cell, 3 * cell); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if ((x < 8 && y < 8) || (x > N - 9 && y < 8) || (x < 8 && y > N - 9)) continue;
    if (Math.abs(x - 12) < 3 && Math.abs(y - 12) < 3) continue; // miejsce na ikonę Lokalni+
    if (rnd() < 0.46) g.fillRect(x * cell, y * cell, cell, cell);
  }
  finder(0, 0); finder(N - 7, 0); finder(0, N - 7);
}
function closeVenueCard() {
  const el = document.getElementById('venueCard');
  if (el) el.classList.remove('show');
  clearTimeout(venueCardT); clearInterval(qrT);
  if (pendingBadge) {
    pendingBadge = false;
    const panel = document.getElementById('badgePanel');
    if (panel) setTimeout(() => { panel.style.display = 'flex'; sndBadge(); }, 350);
  }
}
function openVenueCard(p, stampedNow) {
  const el = document.getElementById('venueCard'); if (!el) return;
  const [catName, reward, pct] = VENUE_CAT[p.c] || ['Lokal z okolicy', 'Nagroda gratis', 10];
  const count = Math.min(venueCards[stampId(p)] || 0, 10);
  document.getElementById('vcIco').src = window.LOKALNI_ICON;
  document.getElementById('vcQrIco').src = window.LOKALNI_ICON;
  document.getElementById('vcName').textContent = p.n;
  document.getElementById('vcCat').textContent = `${catName} • Odolany`;
  document.getElementById('vcPct').textContent = `-${pct}%`;
  document.getElementById('vcOfferTitle').textContent = `-${pct}% z kodem QR`;
  document.getElementById('vcOfferSub').textContent = 'Pokaż kod przy kasie, lokal potwierdzi PIN-em.';
  document.getElementById('vcChip').textContent = count >= 10 ? 'NAGRODA!' : 'ZBIERASZ';
  document.getElementById('vcReward').textContent = count >= 10
    ? `🎁 Karta pełna! Nagroda: ${reward} — odbierasz ją w tym lokalu.`
    : `🎁 Nagroda za pełną kartę: ${reward}`;
  document.getElementById('vcGrid').innerHTML = Array.from({ length: 10 }, (_, i) =>
    i < count
      ? `<div class="vc-cell on${stampedNow && i === count - 1 ? ' stamp-in' : ''}"><img src="${window.LOKALNI_ICON}" alt="pieczątka"></div>`
      : `<div class="vc-cell">${i === 9 ? '🎁' : ''}</div>`).join('');
  document.getElementById('vcCount').textContent = `${count} / 10 pieczątek`;
  document.getElementById('vcLeft').textContent = count >= 10 ? '· karta pełna!' : `· jeszcze ${10 - count} do nagrody`;
  document.getElementById('vcInfo').textContent = LOKALNI_INFO[infoIdx++ % LOKALNI_INFO.length];
  document.getElementById('vcQr').classList.remove('show');
  document.getElementById('offerBtn').textContent = 'Skorzystaj z oferty';
  drawQr(p);
  el.classList.add('show');
  window.__venueCard = p.n; // do testów headless
  clearTimeout(venueCardT);
  venueCardT = setTimeout(closeVenueCard, 11000); // karta nie blokuje jazdy na długo
}
{
  const offerBtn = document.getElementById('offerBtn');
  if (offerBtn) offerBtn.addEventListener('click', () => {
    initAudio(); sndClick();
    const qr = document.getElementById('vcQr');
    const show = !qr.classList.contains('show');
    qr.classList.toggle('show', show);
    offerBtn.textContent = show ? 'Ukryj kod' : 'Skorzystaj z oferty';
    clearInterval(qrT);
    if (show) { // pasek ważności kodu (2 minuty w aplikacji; w grze szybciej, żeby było widać)
      const bar = document.getElementById('vcQrBar'); let left = 120;
      bar.style.width = '100%';
      qrT = setInterval(() => { left -= 1; bar.style.width = Math.max(0, left / 120 * 100) + '%'; if (left <= 0) clearInterval(qrT); }, 1000);
      clearTimeout(venueCardT); venueCardT = setTimeout(closeVenueCard, 30000);
    }
  });
  for (const id of ['vcClose', 'vcGo']) {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', () => { initAudio(); sndClick(); closeVenueCard(); });
  }
}
function collectStamp(p) {
  const id = stampId(p), firstVisit = !p.done;
  if (firstVisit) { p.done = true; stamps++; p.sprite.material.map = poiTexture(p.c, true); }
  venueCards[id] = Math.min((venueCards[id] || 0) + 1, 10); // pieczątka na karcie tego lokalu
  renderStamps();
  saveCards();
  sndStamp();
  openVenueCard(p, true);
  if (stamps === 5 && !badgeShown) {
    badgeShown = true; pendingBadge = true; // panel odznaki po zamknięciu karty lokalu
    confetti();
    showBanner('🏅 Odznaka „Odkrywca okolicy” zdobyta!');
  }
}

// ---------- pętla gry ----------
const ROAD_Y = 0.21;
// granice mapy z danych (zasięg ulic) z marginesem
const BOUNDS = (() => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const r of MAP.roads) for (const [e, n] of r.p) { x0 = Math.min(x0, e); x1 = Math.max(x1, e); z0 = Math.min(z0, -n); z1 = Math.max(z1, -n); }
  return { x0: x0 + 10, x1: x1 - 10, z0: z0 + 10, z1: z1 - 10 }; })();
const MAX_FWD = 17, MAX_REV = 6.5; // m/s - czucie jazdy prototypu (ok. 61 km/h, cofanie 23 km/h)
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
  lastGas = inp.gas;
  if (missions.blocking) state.speed *= 0.8;
  // prędkość jak w prototypie: płynny gaz, mocny STOP, potem cofanie, łagodny wybieg
  if (inp.gas > 0) state.speed += 11.5 * inp.gas * dt;
  else if (inp.gas < 0) state.speed += (state.speed > 0.6 ? 19 : 8.5) * inp.gas * dt;
  else { state.speed -= state.speed * 0.55 * dt; if (Math.abs(state.speed) < 0.06) state.speed = 0; }
  state.speed = Math.max(-MAX_REV, Math.min(MAX_FWD, state.speed));
  // skręt jak w prototypie: wygładzany, proporcjonalny do prędkości, wybaczający przy wolnej jeździe
  state.steer += (inp.steer - state.steer) * Math.min(1, dt * 7);
  const blocked = (x, z, h) => hitAtCar(x, z, h, state.onBridge) || x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1;
  const steps = Math.max(1, Math.ceil(Math.abs(state.speed * dt) / 0.35));
  const sdt = dt / steps;
  let crashKind = null, crashSpeed = 0, crashDir = 1;
  for (let i = 0; i < steps; i++) {
    const yaw = Math.abs(state.speed) > 0.25 ? state.steer * 1.55 * Math.min(1, Math.abs(state.speed) / 6) * Math.sign(state.speed) : 0;
    const nh = state.heading + yaw * sdt;
    const nx = state.x + Math.sin(nh) * state.speed * sdt;
    const nz = state.z + Math.cos(nh) * state.speed * sdt;
    // już stoimy w przeszkodzie (np. auto z ruchu wjechało w nas) - pozwalamy wyjechać w każdą stronę
    const stuck = blocked(state.x, state.z, state.heading);
    if (stuck || !blocked(nx, nz, nh)) { state.x = nx; state.z = nz; state.heading = nh; continue; }
    // ślizg wzdłuż przeszkody: próbujemy ruch po jednej osi i bez zmiany kierunku
    const slides = [[nx, state.z, nh], [state.x, nz, nh], [nx, state.z, state.heading], [state.x, nz, state.heading], [nx, nz, state.heading]];
    const slide = slides.find(([x, z, h]) => (x !== state.x || z !== state.z) && !blocked(x, z, h));
    if (slide) {
      state.x = slide[0]; state.z = slide[1]; state.heading = slide[2];
      state.speed *= 0.985; // otarcie tylko lekko hamuje, bez kary i bez odbicia
      continue;
    }
    crashKind = hitAtCar(nx, nz, nh, state.onBridge) || 'budynek';
    crashSpeed = Math.abs(state.speed); crashDir = Math.sign(state.speed) || 1;
    // miękkie zatrzymanie: przy mocnym uderzeniu mały odskok, przy wolnym po prostu stajemy
    state.speed = crashSpeed > 8 ? -state.speed * 0.08 : 0;
    break;
  }
  if (crashKind) {
    if (crashSpeed > 2) bump(crashSpeed > 5); // mocne uderzenie = niższy ton
    const dirSign = crashDir;
    impact(crashKind, crashSpeed, state.x + Math.sin(state.heading) * 2.3, state.z + Math.cos(state.heading) * 2.3, dirSign);
    // kara tylko za mocne uderzenie w coś twardego; żywopłot i otarcia bez kary, w Lokalni+ bez kar w ogóle
    const soft = crashKind === 'żywopłot' || crashKind === 'płot' || crashKind === 'płotek placu zabaw';
    if (!LOKALNI && !soft && crashKind !== 'budynek' && crashKind !== 'barierka' && crashSpeed > 8 && penaltyT <= 0) {
      stars = Math.max(0, stars - 1); starsEl.textContent = stars; penaltyT = 2; loseStar();
      showBanner(`Ups! ${crashKind[0].toUpperCase() + crashKind.slice(1)}! -1 ⭐`);
    }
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
  const portrait = innerHeight > innerWidth;
  const camDist = portrait ? 17.5 : 15.5, camH = portrait ? 10.5 : 8.6; // kamera prototypu
  const desired = new THREE.Vector3(state.x - Math.sin(state.heading) * camDist, camH + state.elev, state.z - Math.cos(state.heading) * camDist);
  const look = new THREE.Vector3(state.x + Math.sin(state.heading) * 7, 1.6 + state.elev, state.z + Math.cos(state.heading) * 7);
  if (!camInit) { camPos.copy(desired); camLook.copy(look); camInit = true; }
  const k = Math.min(1, dt * 3.4);
  camPos.lerp(desired, k); camLook.lerp(look, k);
  camera.position.copy(camPos); camera.lookAt(camLook);
  applyHitAnim(dt);

  // punkty: gwiazdki (Antek) albo karta lokalu z pieczątką (Lokalni+)
  for (const p of pois) {
    const dPoi = Math.hypot(p.x - state.x, p.z - state.z);
    if (dPoi > 17) { p.inside = false; continue; }
    if (dPoi >= 10 || p.inside) continue;
    p.inside = true;
    if (LOKALNI) {
      const now = performance.now();
      if (!p.lastVisit || now - p.lastVisit > 25000) { p.lastVisit = now; collectStamp(p); } // wizyta = pieczątka na karcie lokalu
      else openVenueCard(p, false); // szybki powrót: tylko podgląd karty, bez kolejnej pieczątki
    } else if (!p.done) {
      p.done = true;
      p.sprite.material.map = poiTexture(p.c, true);
      flyStars(1, [innerWidth / 2, 48], () => { stars++; starsEl.textContent = stars; });
      showBanner(`⭐ ${p.n}!`); ding();
    }
  }
  if (!LOKALNI && Math.hypot(homeCenter.x - state.x, homeCenter.z - state.z) < 25 && Math.abs(state.speed) < 0.5 && stars > 0 && !state.homeShown) {
    state.homeShown = true; showBanner('🏠 Jesteśmy w domu!'); ding();
  }
  if (Math.hypot(homeCenter.x - state.x, homeCenter.z - state.z) > 40) state.homeShown = false;

  updateEngine(state.speed, lastGas, true);
}

function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  if (playing) update(dt);
  else {
    menuPad();
    updateEngine(0, 0, false); // w menu silnik cichnie płynnie
    // w menu kamera krąży nad okolicą startu (Antek: dom, Lokalni+: okolice Kufloteki)
    camera.position.set(orbitCenter.x + Math.sin(t * 0.15) * 120, 70, orbitCenter.z + Math.cos(t * 0.15) * 120);
    camera.lookAt(orbitCenter.x, 10, orbitCenter.z);
    camInit = false;
  }
  for (const p of pois) { // znaczniki: rozmiar ekranowy (rosną z odległością, z limitem), lekki puls
    const d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z);
    const base = Math.max(3.6, Math.min(11, d * 0.105)) * (p.done ? 0.72 : 1);
    const s = base * (p.done ? 1 : 1 + Math.sin(t * 2.6 + p.x * 0.7) * 0.045);
    p.sprite.scale.set(s * 0.8, s, 1);
    p.sprite.position.y = 0.4 + (p.done ? 0 : Math.abs(Math.sin(t * 2 + p.x)) * 0.35);
  }
  if (!LOKALNI) { const d = Math.hypot(homeCenter.x - camera.position.x, homeCenter.z - camera.position.z);
    const s = Math.max(4.4, Math.min(12, d * 0.11)); homeSprite.scale.set(s * 0.8, s, 1); }
  pedestrians.update(playing ? dt : dt * 0.6, playing ? state.x : orbitCenter.x, playing ? state.z : orbitCenter.z, playing ? state.speed : 0);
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
  if (qs.has('mission') && !LOKALNI) missions.start((await import('./missions.js')).MISSIONS[+qs.get('mission')]);
  if (qs.has('nearpoi')) { // test: ustaw auto przed najbliższym niezdobytym punktem/pieczątką
    const p = [...pois].filter((q) => !q.done).sort((a, b) => Math.hypot(a.x - state.x, a.z - state.z) - Math.hypot(b.x - state.x, b.z - state.z))[0];
    if (p) { let bx = p.x - 14, bz = p.z; for (const [ox, oz] of [[-14, 0], [14, 0], [0, -14], [0, 14]]) if (!hitsBuilding(p.x + ox, p.z + oz, 1.6)) { bx = p.x + ox; bz = p.z + oz; break; }
      Object.assign(state, { x: bx, z: bz, heading: Math.atan2(p.x - bx, p.z - bz) }); window.__stats = `nearpoi ${p.n} stamps=${stamps} pois=${pois.length}`; }
  }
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
  if (qs.has('phone') && !LOKALNI) extras.ring(extras.pickCall());
  if (qs.has('album') && !LOKALNI) { extras.total = 25; extras.openAlbum(); }
  if (qs.has('dirt')) extras.dirt = +qs.get('dirt');
  if (qs.has('wash') && !LOKALNI) { extras.dirt = 0.8; extras.washGame(); }
  if (qs.has('charge') && !LOKALNI) extras.chargeGame();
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
  if (qs.has('ludzie')) pedestrians.placeRow(state.x, state.z, state.heading);
  if (qs.has('karta') && LOKALNI && pois.length) {
    const p = pois.reduce((a, b) => (Math.hypot(b.x - state.x, b.z - state.z) < Math.hypot(a.x - state.x, a.z - state.z) ? b : a));
    venueCards[stampId(p)] = 3; p.lastVisit = performance.now();
    collectStamp(p); // karta z animacją przybicia 4. pieczątki
    if (qs.has('qr')) setTimeout(() => document.getElementById('offerBtn')?.click(), 450);
  }
  if (qs.has('domcheck')) setTimeout(() => { const mi = document.getElementById('mini'), al = document.getElementById('album');
    window.__stats = `tryb=${LOKALNI ? 'lokalni' : 'antek'} stamps=${stamps} badge=${document.getElementById('badgePanel')?.style.display || '-'} mini=${mi?.style.display}/${mi?.querySelectorAll('.spot').length}spots album=${al?.style.display}/${al?.querySelectorAll('.stk').length}stk dirt=${extras.dirt.toFixed(2)} pois=${pois.length} spawnHit=${hitAtCar(start.x, start.z, start.heading)} peds=${pedestrians.count}`; }, 500);
  if (qs.has('chat') && !LOKALNI) { missions.passenger('🐶', 'pies'); extras.chatT = 0; }
  if (qs.has('gas')) keys.ArrowUp = true;
  if (qs.has('left')) keys.ArrowLeft = true;
  for (let i = 0; i < (+qs.get('sim') || 0); i++) update(1 / 30);
}
loop();
