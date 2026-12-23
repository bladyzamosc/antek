// Modele aut (PROTOTYP): sylwetka z profilu bocznego + tekstury przodu/tyłu rysowane na canvasie.
import * as THREE from './lib/three.module.min.js';
import { drawLogo } from './logos.js';

const hexStr = (h) => '#' + h.toString(16).padStart(6, '0');

// ---------- rysowanie przodu / tyłu ----------
function canvasTex(w, h, bg, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const poly = (g, pts, fill, stroke, lw = 3) => {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
};
const mirror = (pts, w) => pts.map(([x, y]) => [w - x, y]);
const both = (g, w, pts, fill, stroke, lw) => { poly(g, pts, fill, stroke, lw); poly(g, mirror(pts, w), fill, stroke, lw); };
const text = (g, s, x, y, font, color, spacing = 0) => {
  g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  if ('letterSpacing' in g) g.letterSpacing = spacing + 'px';
  g.fillText(s, x, y);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
};
const mesh = (g, x0, y0, x1, y1, color, step = 12) => {
  g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
  g.strokeStyle = color; g.lineWidth = 2;
  for (let x = x0 - 200; x < x1; x += step) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x + (y1 - y0), y1); g.stroke(); g.beginPath(); g.moveTo(x + (y1 - y0), y0); g.lineTo(x, y1); g.stroke(); }
  g.restore();
};
function audiRings(g, cx, cy, r, color) {
  g.strokeStyle = color; g.lineWidth = r * 0.28;
  for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(cx + (i - 1.5) * r * 1.45, cy, r, 0, Math.PI * 2); g.stroke(); }
}
function cupraLogo(g, cx, cy, s, color) {
  g.fillStyle = color;
  for (const k of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx + k * 0.08 * s, cy + 0.5 * s); g.lineTo(cx + k * 0.75 * s, cy - 0.5 * s);
    g.lineTo(cx + k * 0.45 * s, cy - 0.5 * s); g.lineTo(cx + k * 0.08 * s, cy + 0.05 * s); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(cx + k * 0.08 * s, cy - 0.15 * s); g.lineTo(cx + k * 0.3 * s, cy - 0.5 * s); g.lineTo(cx + k * 0.08 * s, cy - 0.5 * s); g.closePath(); g.fill();
  }
}
// MINI: koło z napisem MINI i skrzydła z poziomych pasków (rysowane, bez pliku z logo)
function miniLogo(g, cx, cy, r, color, bg) {
  g.fillStyle = color;
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) {
    const y = cy - r * 0.55 + i * r * 0.32, len = r * (1.5 - i * 0.28);
    g.beginPath(); g.moveTo(cx + k * r * 0.9, y); g.lineTo(cx + k * (r * 0.9 + len), y - r * 0.12);
    g.lineTo(cx + k * (r * 0.9 + len), y + r * 0.04); g.lineTo(cx + k * r * 0.9, y + r * 0.2); g.closePath(); g.fill();
  }
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  g.beginPath(); g.arc(cx, cy, r * 0.8, 0, 7); g.fillStyle = bg; g.fill();
  text(g, 'MINI', cx, cy + r * 0.04, `800 ${Math.round(r * 0.62)}px "Segoe UI",sans-serif`, color, 1);
}
const LIGHT = '#ffffff', RED = '#f0202c', DARK = '#14161a', CHROME = '#eef2f6', COPPER = '#e08a4a'; // mocniejszy kontrast detali w nowym stylu

const clipPoly = (g, pts, draw) => {
  g.save(); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip(); draw(); g.restore();
};
const vbars = (g, x0, x1, y0, y1, step, color, lw) => {
  g.strokeStyle = color; g.lineWidth = lw;
  for (let x = x0; x <= x1; x += step) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
};

const FRONT = {
  // Cupra Terramar: miedziane logo na krawędzi maski, wąskie ostre światła, trapezowy grill w trójkąty, pionowe wloty po bokach
  cupra(g, w) {
    both(g, w, [[14, 34], [160, 56], [150, 66], [20, 54]], '#dff2ff', LIGHT, 2);
    both(g, w, [[30, 44], [140, 60]], null, '#ffffff', 3);
    const grille = [[128, 74], [384, 74], [356, 154], [156, 154]];
    poly(g, grille, DARK);
    clipPoly(g, grille, () => {
      g.fillStyle = '#3b3e44';
      for (let y = 82; y < 154; y += 24) for (let x = 120; x < 400; x += 26) {
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18, y); g.lineTo(x + 9, y + 14); g.closePath(); g.fill();
      }
    });
    both(g, w, [[44, 78], [100, 78], [112, 154], [60, 154]], DARK);
    if (!drawLogo(g, 'cupra', 256, 24, 60, 40, COPPER, [0, 0, 1, 0.7])) cupraLogo(g, 256, 24, 22, COPPER);
  },
  // Audi Q5 (8R lift, S line) - proporcje z rzutu przodu (1 jedn. ≈ 3,7 mm w poziomie, 4 mm w pionie):
  // szeroki sześciokątny singleframe ze ściętymi górnymi rogami, cienka chromowana ramka, gęste pionowe żeberka,
  // reflektory z falistym pasem LED u dołu, boczne wloty z plastrem miodu, chromową listwą i okrągłym halogenem
  audi(g, w) {
    // boczne wloty (pod reflektorami, obok grilla)
    const intake = [[30, 98], [138, 96], [146, 140], [40, 142]];
    both(g, w, intake, '#1d1f23');
    for (const flip of [false, true]) {
      const pts = flip ? mirror(intake, w) : intake;
      clipPoly(g, pts, () => mesh(g, 20, 90, w, 150, '#33363b', 9));
    }
    both(g, w, [[34, 112], [140, 110], [141, 115], [35, 117]], CHROME);           // chromowana listwa S line
    for (const x of [104, w - 104]) {                                              // halogeny w chromowanych oczkach
      g.beginPath(); g.arc(x, 127, 10, 0, 7); g.fillStyle = '#eef3f7'; g.fill(); g.lineWidth = 3; g.strokeStyle = CHROME; g.stroke();
    }
    // dolny wlot i spoiler
    poly(g, [[150, 144], [362, 144], [352, 154], [160, 154]], '#1d1f23');
    poly(g, [[40, 154], [472, 154], [468, 160], [44, 160]], '#2a2c30');
    // singleframe
    const grille = [[172, 22], [340, 22], [368, 50], [360, 138], [152, 138], [144, 50]];
    poly(g, grille, '#141518');
    clipPoly(g, grille, () => { vbars(g, 148, 366, 22, 140, 7, '#5d636a', 2.5); g.fillStyle = '#5d636a'; g.fillRect(140, 78, 240, 3); });
    poly(g, grille, null, CHROME, 4);
    // tablica rejestracyjna (PL)
    g.fillStyle = '#f4f4f0'; g.fillRect(190, 100, 132, 26);
    g.fillStyle = '#1f4ea3'; g.fillRect(190, 100, 13, 26);
    g.strokeStyle = '#222'; g.lineWidth = 1.5; g.strokeRect(190, 100, 132, 26);
    text(g, 'WI 4Q5', 264, 114, '700 18px "Segoe UI",sans-serif', '#1c1c1c', 2);
    if (!drawLogo(g, 'audi', 256, 52, 96, 30, CHROME)) audiRings(g, 256, 52, 11, CHROME);
    // reflektory: prosta górna krawędź, dolna z "falą", pas LED wzdłuż dolnej krawędzi
    const head = [[20, 22], [140, 30], [140, 46], [118, 50], [96, 60], [30, 62], [18, 46]];
    both(g, w, head, '#cfdbe4', '#8f969d', 2);
    both(g, w, [[30, 34], [124, 38], [120, 46], [34, 48]], '#9fb0bd');
    for (const flip of [false, true]) {                                            // pas LED
      g.save(); if (flip) { g.translate(w, 0); g.scale(-1, 1); }
      g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(26, 56); g.bezierCurveTo(60, 58, 90, 56, 104, 52); g.bezierCurveTo(116, 47, 128, 44, 136, 42); g.stroke();
      g.beginPath(); g.arc(46, 44, 9, 0, 7); g.fillStyle = '#f4fbff'; g.fill();
      g.restore();
    }
  },
  // Skoda Enyaq: podświetlany grill z pionowymi pręcikami, wąskie światła
  skoda(g, w) {
    g.fillStyle = DARK; g.beginPath(); g.roundRect(146, 30, 220, 92, 16); g.fill();
    g.strokeStyle = '#e8f6ff'; g.lineWidth = 4; g.stroke();
    vbars(g, 160, 352, 38, 114, 12, '#d8f1ff', 4);
    both(g, w, [[14, 34], [134, 42], [136, 62], [22, 58]], '#cfe6f5', LIGHT, 3);
    if (!drawLogo(g, 'skoda', 256, 15, 26, 26, CHROME)) { g.beginPath(); g.arc(256, 14, 9, 0, 7); g.fillStyle = CHROME; g.fill(); }
    poly(g, [[110, 134], [402, 134], [388, 154], [124, 154]], DARK);
  },
  // Mini Cooper R56 (2010): duże okrągłe reflektory na krawędzi maski, sześciokątny grill w chromowanej ramce,
  // cienka górna szczelina z chromem, logo MINI na masce, okrągłe halogeny w zderzaku.
  // Jednostki tekstury: ~3,3 mm w poziomie, ~4,1 mm w pionie - koła rysujemy jako elipsy (ry = 0,8 rx).
  mini(g, w) {
    for (const x of [78, w - 78]) {                                                  // reflektory
      g.beginPath(); g.ellipse(x, 34, 40, 32, 0, 0, 7); g.fillStyle = CHROME; g.fill();
      g.beginPath(); g.ellipse(x, 34, 34, 27, 0, 0, 7); g.fillStyle = '#dbe7ef'; g.fill();
      g.beginPath(); g.ellipse(x + (x < 256 ? 6 : -6), 36, 15, 12, 0, 0, 7); g.fillStyle = LIGHT; g.fill();
      g.beginPath(); g.ellipse(x + (x < 256 ? -16 : 16), 26, 8, 6, 0, 0, 7); g.fillStyle = '#f7c96a'; g.fill(); // kierunkowskaz
    }
    poly(g, [[176, 42], [336, 42], [326, 54], [186, 54]], DARK, CHROME, 4);             // górna szczelina
    const grille = [[150, 70], [362, 70], [384, 104], [356, 142], [156, 142], [128, 104]]; // sześciokątny grill
    poly(g, grille, '#141518');
    clipPoly(g, grille, () => { g.fillStyle = '#4a4f56'; for (let y = 78; y < 142; y += 10) g.fillRect(120, y, 272, 3); });
    poly(g, grille, null, CHROME, 5);
    g.fillStyle = '#f4f4f0'; g.fillRect(190, 90, 132, 24);                             // tablica (PL)
    g.fillStyle = '#1f4ea3'; g.fillRect(190, 90, 12, 24);
    g.strokeStyle = '#222'; g.lineWidth = 1.5; g.strokeRect(190, 90, 132, 24);
    text(g, 'WE 1JAR', 264, 103, '700 17px "Segoe UI",sans-serif', '#1c1c1c', 2);
    for (const x of [92, w - 92]) {                                                  // halogeny
      g.beginPath(); g.ellipse(x, 124, 15, 12, 0, 0, 7); g.fillStyle = '#1d1f23'; g.fill();
      g.beginPath(); g.ellipse(x, 124, 10, 8, 0, 0, 7); g.fillStyle = '#eef3f7'; g.fill();
    }
    poly(g, [[40, 148], [472, 148], [462, 160], [50, 160]], '#2a2c30');               // dół zderzaka
    if (!drawLogo(g, 'mini', 256, 20, 90, 22, CHROME)) miniLogo(g, 256, 20, 11, CHROME, DARK);
  },
};

const REAR = {
  // Cupra: pas świateł przez całą szerokość, trójkątne końcówki, napis CUPRA
  cupra(g, w) {
    poly(g, [[16, 42], [496, 42], [496, 52], [16, 52]], RED);
    both(g, w, [[14, 34], [96, 34], [40, 72]], RED, '#ff7070', 2);
    drawLogo(g, 'cupra', 256, 47, 34, 30, COPPER, [0, 0, 1, 0.7]);
    if (!drawLogo(g, 'cupra', 256, 98, 240, 30, COPPER, [0, 0.76, 1, 1])) text(g, 'CUPRA', 256, 96, '600 38px "Segoe UI",sans-serif', COPPER, 16);
    poly(g, [[60, 140], [452, 140], [440, 156], [72, 156]], DARK);
  },
  // Audi Q5: poziome lampy, 4 koła na środku, Q5, podwójne końcówki wydechu
  // (wg rzutu tyłu: klinowe lampy na błotnikach i klapie, odblaski w zderzaku, tablica pod logo, końcówki po obu stronach)
  audi(g, w) {
    both(g, w, [[10, 30], [150, 38], [160, 46], [150, 56], [20, 64]], '#b3131b', '#e04a4a', 2);
    both(g, w, [[26, 44], [146, 46]], null, '#ff6b6b', 3);                         // pas LED
    both(g, w, [[150, 38], [152, 58]], null, '#3a1012', 2);                        // podział lampy (klapa)
    if (!drawLogo(g, 'audi', 256, 40, 96, 30, CHROME)) audiRings(g, 256, 40, 11, CHROME);
    text(g, 'Q5', 380, 70, '700 18px "Segoe UI",sans-serif', CHROME, 2);
    text(g, 'quattro', 140, 70, 'italic 600 15px "Segoe UI",sans-serif', CHROME, 1);
    g.fillStyle = '#f4f4f0'; g.fillRect(196, 64, 120, 28);
    g.fillStyle = '#1f4ea3'; g.fillRect(196, 64, 12, 28);
    text(g, 'WI 4Q5', 266, 79, '700 17px "Segoe UI",sans-serif', '#1c1c1c', 2);
    both(g, w, [[40, 112], [120, 112], [120, 118], [40, 118]], '#9b1a1f');        // odblaski
    poly(g, [[60, 128], [452, 128], [446, 158], [66, 158]], '#2a2c30');           // dyfuzor
    poly(g, [[70, 140], [442, 140], [440, 144], [72, 144]], CHROME);
    for (const x of [96, w - 96]) { g.beginPath(); g.roundRect(x - 22, 146, 44, 10, 5); g.fillStyle = CHROME; g.fill(); g.fillStyle = '#111'; g.fillRect(x - 18, 148, 36, 6); }
  },
  // Skoda Enyaq: klinowe lampy wskazujące do środka, Š K O D A pomiędzy
  skoda(g, w) {
    both(g, w, [[12, 40], [158, 46], [172, 54], [150, 62], [18, 70]], RED, '#ff8080', 2);
    text(g, 'Š K O D A', 256, 54, '700 30px "Segoe UI",sans-serif', CHROME, 10);
    text(g, 'ENYAQ', 120, 100, '600 18px "Segoe UI",sans-serif', CHROME, 3);
    poly(g, [[40, 136], [472, 136], [462, 158], [50, 158]], '#2a2d31');
    poly(g, [[60, 130], [452, 130], [452, 134], [60, 134]], RED);
  },
  // Mini R56: pionowe owalne lampy w chromowanej ramce na narożnikach, logo nad tablicą, napis COOPER, czarny dół zderzaka
  mini(g, w) {
    for (const x of [44, w - 44]) {
      g.beginPath(); g.ellipse(x, 52, 30, 46, 0, 0, 7); g.fillStyle = CHROME; g.fill();
      g.beginPath(); g.ellipse(x, 52, 25, 40, 0, 0, 7); g.fillStyle = '#b3131b'; g.fill();
      g.beginPath(); g.ellipse(x, 52, 14, 22, 0, 0, 7); g.strokeStyle = '#ff6b6b'; g.lineWidth = 4; g.stroke();
      g.beginPath(); g.ellipse(x, 72, 10, 6, 0, 0, 7); g.fillStyle = '#f2f2f2'; g.fill(); // cofania
    }
    if (!drawLogo(g, 'mini', 256, 30, 90, 22, CHROME)) miniLogo(g, 256, 30, 12, CHROME, DARK);
    text(g, 'COOPER', 390, 58, '700 18px "Segoe UI",sans-serif', CHROME, 4);
    g.fillStyle = '#f4f4f0'; g.fillRect(196, 62, 120, 28);
    g.fillStyle = '#1f4ea3'; g.fillRect(196, 62, 12, 28);
    text(g, 'WE 1JAR', 266, 77, '700 17px "Segoe UI",sans-serif', '#1c1c1c', 2);
    poly(g, [[30, 116], [482, 116], [470, 160], [42, 160]], '#25272b');               // czarny dół zderzaka
    both(g, w, [[60, 124], [110, 124], [110, 130], [60, 130]], '#9b1a1f');            // odblaski
    g.beginPath(); g.roundRect(300, 136, 40, 14, 7); g.fillStyle = CHROME; g.fill();   // końcówka wydechu
    g.fillStyle = '#111'; g.beginPath(); g.roundRect(304, 139, 32, 8, 4); g.fill();
  },
};

// ---------- felgi ----------
function rimTexture(style) {
  return canvasTex(128, 128, '#00000000', (g) => {
    g.clearRect(0, 0, 128, 128);
    g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fillStyle = style.base; g.fill();
    g.strokeStyle = style.spoke; g.lineCap = 'round';
    for (let i = 0; i < style.n; i++) {
      const a = (i / style.n) * Math.PI * 2, da = style.pairs ? 0.13 : 0; // pairs = podwójne ramiona (5×2)
      for (const s of da ? [-1, 1] : [0]) {
        const a1 = a + s * da * 0.45, a2 = a + s * da;
        g.lineWidth = style.lw; g.beginPath(); g.moveTo(64 + Math.cos(a1) * 14, 64 + Math.sin(a1) * 14); g.lineTo(64 + Math.cos(a2) * 58, 64 + Math.sin(a2) * 58); g.stroke();
      }
    }
    g.beginPath(); g.arc(64, 64, 14, 0, 7); g.fillStyle = style.hub; g.fill();
    if (style.ring) { g.beginPath(); g.arc(64, 64, 56, 0, 7); g.lineWidth = 5; g.strokeStyle = style.ring; g.stroke(); }
  });
}

// ---------- sylwetki: nadwozie z przekrojów poprzecznych (loft) ----------
// u = od tyłu (0) do przodu (L), v = wysokość [m]. Profile odczytane ze zdjęć (proporcje przybliżone).
const WR = 0.37;
// Profile odczytane z rzutów bocznych (the-blueprints.com, skala 1:25) w pikselach rysunku:
// xf = przód auta, xr = tył, ground = linia podłoża. Przeliczane na metry wg długości L.
const BP = {
  cupra: { L: 4.519, W: 1.869, xf: 58, xr: 838, ground: 331, wf: 220, wr: 680, wheelR: 0.36, tumble: 0.66,
    top: [[58, 205], [64, 185], [80, 171], [110, 158], [150, 152], [200, 146], [260, 141], [295, 138], [500, 136], [700, 128], [790, 124], [812, 128], [838, 142]],
    roof: [[295, 138], [310, 128], [330, 114], [350, 101], [370, 90], [400, 76], [425, 64], [460, 59], [520, 57], [600, 58], [640, 60], [700, 66], [740, 70], [765, 74], [778, 84], [792, 124]],
    bottomF: 277, bottomR: 273, clear: 285, pillarB: 490, pillarC: 640, rf: 0.42, rr: 0.3,
    cladding: false, rails: '#1a1a1a', trim: '#1a1a1a' },
  audi: { L: 4.629, W: 1.898, xf: 17, xr: 813, ground: 330, wf: 175, wr: 655, wheelR: 0.37, tumble: 0.7,
    top: [[17, 200], [22, 182], [40, 168], [100, 152], [180, 140], [250, 130], [500, 133], [690, 128], [785, 130], [800, 152], [813, 190]],
    roof: [[250, 130], [280, 122], [300, 110], [320, 96], [340, 86], [360, 74], [380, 64], [410, 56], [440, 49], [480, 47], [540, 47], [600, 52], [650, 55], [690, 58], [700, 62], [730, 85], [760, 110], [785, 130]],
    bottomF: 262, bottomR: 268, clear: 289, pillarB: 470, pillarC: 612, rf: 0.34, rr: 0.32,
    cladding: false, rails: '#c0c4c9', trim: '#d6d9de' },
  skoda: { L: 4.648, W: 1.879, xf: 31, xr: 829, ground: 328, wf: 180, wr: 655, wheelR: 0.37, tumble: 0.64,
    top: [[31, 200], [40, 178], [60, 170], [110, 166], [200, 160], [235, 142], [400, 136], [600, 128], [760, 118], [790, 122], [810, 130], [829, 150]],
    roof: [[235, 142], [250, 128], [270, 117], [290, 107], [320, 97], [350, 84], [380, 68], [410, 57], [450, 53], [520, 52], [590, 55], [640, 59], [690, 63], [740, 68], [770, 72], [780, 80], [792, 122]],
    bottomF: 288, bottomR: 252, clear: 287, pillarB: 470, pillarC: 615, rf: 0.4, rr: 0.3,
    cladding: true, rails: '#c0c4c9', trim: '#1a1a1a' },
  // Mini Cooper R56 (2010) - z wymiarów katalogowych (1 px = 5 mm), bez rysunku: krótki, pudełkowy 3-drzwiowy hatchback,
  // prawie pionowa klapa, płaski dach w kontrastowym kolorze, czarne słupki ("pływający dach"), czarne nakładki nadkoli
  mini: { L: 3.714, W: 1.683, xf: 0, xr: 743, ground: 300, wf: 124, wr: 617, wheelR: 0.3, tumble: 0.82,
    top: [[0, 162], [14, 142], [40, 130], [80, 124], [160, 114], [230, 104], [400, 101], [600, 100], [715, 100], [732, 110], [743, 150]],
    roof: [[230, 104], [250, 86], [272, 66], [296, 46], [320, 30], [345, 22], [400, 19], [500, 18], [600, 19], [660, 22], [690, 30], [706, 48], [716, 72], [722, 100]],
    bottomF: 250, bottomR: 246, clear: 270, pillarB: 470, pillarC: 615, rf: 0.44, rr: 0.26,
    cladding: true, rails: null, trim: '#1a1a1a', roofColor: '#f2f2f2', blackPillars: true, doors: 2 },
};
const RIMS = {
  cupra: { base: '#1d1f22', spoke: '#7a8089', hub: '#e08a4a', ring: '#e08a4a', n: 10, lw: 7 },
  audi: { base: '#2b2e33', spoke: '#d9dde1', hub: '#b9bfc5', ring: '#c9ced3', n: 5, lw: 8, pairs: true },
  skoda: { base: '#22252a', spoke: '#e6ebf0', hub: '#3a3f45', ring: '#d8f1ff', n: 6, lw: 9 },
  mini: { base: '#2a2c30', spoke: '#cfd4d9', hub: '#9aa0a6', ring: '#c9ced3', n: 7, lw: 11 },
};
function fromBlueprint(b) {
  const k = b.L / (b.xr - b.xf);
  const U = (x) => +((b.xr - x) * k).toFixed(3), V = (y) => +((b.ground - y) * k).toFixed(3);
  const pts = (arr) => arr.map(([x, y]) => [U(x), V(y)]).sort((p, q) => p[0] - q[0]);
  return {
    L: b.L, W: b.W, ur: U(b.wr), uf: U(b.wf), wheelR: b.wheelR, tumble: b.tumble, rf: b.rf, rr: b.rr,
    top: pts(b.top), roof: pts(b.roof), bottomF: V(b.bottomF), bottomR: V(b.bottomR), clear: V(b.clear),
    pillarB: U(b.pillarB), pillarC: U(b.pillarC), cladding: b.cladding, rails: b.rails, trim: b.trim,
    roofColor: b.roofColor, blackPillars: b.blackPillars, doors: b.doors || 4,
  };
}
const MODELS = {};
for (const k of Object.keys(BP)) MODELS[k] = { ...fromBlueprint(BP[k]), rim: RIMS[k] };

const lerpPts = (pts, u) => {
  if (u <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) {
    const [u0, v0] = pts[i - 1], [u1, v1] = pts[i];
    const t = (u - u0) / (u1 - u0), s = t * t * (3 - 2 * t); // gładkie przejście
    return v0 + (v1 - v0) * (0.5 * t + 0.5 * s);
  }
  return pts[pts.length - 1][1];
};

function carShape(m) {
  const { L, W } = m;
  const halfW = (u) => {
    const h = W / 2;
    if (u > L - m.rf) { const d = u - (L - m.rf); return h - m.rf + Math.sqrt(Math.max(0, m.rf * m.rf - d * d)); }
    if (u < m.rr) { const d = m.rr - u; return h - m.rr + Math.sqrt(Math.max(0, m.rr * m.rr - d * d)); }
    return h;
  };
  const bottom = (u) => {
    const c = m.clear;
    let b = c;
    if (u < 0.5) b = m.bottomR - (m.bottomR - c) * (u / 0.5);
    if (u > L - 0.5) b = c + (m.bottomF - c) * ((u - (L - 0.5)) / 0.5);
    return b;
  };
  const arch = (u) => {
    let b = bottom(u);
    const R = m.wheelR + 0.07;
    for (const uc of [m.ur, m.uf]) { const d = Math.abs(u - uc); if (d < R) b = Math.max(b, m.wheelR + Math.sqrt(R * R - d * d)); }
    return b;
  };
  const top = (u) => lerpPts(m.top, u);
  const roof = (u) => lerpPts(m.roof, u);
  return { halfW, bottom, arch, top, roof };
}

// pierścień przekroju dolnej części nadwozia: środek spodu -> prawa strona (z wnęką koła) -> dach maski -> lewa strona
// indeksy: 0 spód, 1-9 prawa, 10 środek góry, 11-19 lewa
function bodyRing(hw, b0, bA, t) {
  const right = [[hw - 0.36, b0], [hw - 0.34, bA], [hw - 0.1, bA], [hw - 0.01, bA + 0.05], [hw, bA + 0.3 * (t - bA)],
    [hw, bA + 0.7 * (t - bA)], [hw - 0.03, t - 0.07], [hw - 0.1, t - 0.015], [hw - 0.22, t]];
  return [[0, b0], ...right, [0, t], ...right.slice().reverse().map(([x, y]) => [-x, y])];
}
// pierścień kabiny (otwarty od dołu)
function cabinRing(hwB, base, r, tumble) {
  const hwT = hwB * tumble;
  const right = [[hwB, base], [hwB - 0.01, base + 0.035], [hwB - 0.5 * (hwB - hwT), base + 0.5 * (r - base)],
    [hwT, r - 0.05], [hwT - 0.12, r - 0.005]];
  return [...right, [0, r], ...right.slice().reverse().map(([x, y]) => [-x, y])];
}

function loftGeometry(rings, us, colorFn, closed, uvFn) {
  const pos = [], col = [], idx = [], uvs = [], n = rings[0].length;
  rings.forEach((ring, i) => ring.forEach(([x, y], j) => {
    pos.push(x, y, us[i]);
    if (uvFn) uvs.push(...uvFn(x, y));
    const c = colorFn(us[i], j, x, y); col.push(c.r, c.g, c.b);
  }));
  const segs = closed ? n : n - 1;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < segs; j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n), c = (i + 1) * n + ((j + 1) % n), d = (i + 1) * n + j;
    idx.push(a, b, d, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (uvFn) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function capGeometry(ring, z, flip, uvFn) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([x, y]) => new THREE.Vector2(x, y))));
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, ...uvFn(p.getX(i), p.getY(i)));
  if (flip) g.rotateY(Math.PI);
  g.translate(0, 0, z);
  return g;
}

export function makeCar(def) {
  const m = MODELS[def.brand], { L } = m, S = carShape(m);
  const group = new THREE.Group();
  const inner = new THREE.Group(); inner.position.z = -L / 2; group.add(inner);
  const paintC = new THREE.Color(def.color), blackC = new THREE.Color(0x1a1b1d), glassC = new THREE.Color(0x5d8fb8);
  const trimC = new THREE.Color(m.trim), whiteC = new THREE.Color(0xffffff);
  // dach w kontrastowym kolorze (Mini): biały, a przy białym lakierze czarny
  const roofC = m.roofColor ? new THREE.Color(def.color === 0xf2f2f2 ? 0x1c1d20 : m.roofColor) : paintC;
  const pillarCol = m.blackPillars ? blackC : paintC;
  const lit = new THREE.MeshLambertMaterial({ vertexColors: true }); // gładkie nadwozie jak w prototypie
  const black = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });

  // dolna część nadwozia: 3 odcinki - tył i przód z teksturą (światła, grill, logo), środek z kolorami wierzchołków
  const ringAt = (u) => bodyRing(S.halfW(u), S.bottom(u), S.arch(u), S.top(u));
  const range = (u0, u1, step) => { const a = []; for (let u = u0; u < u1 - 1e-6; u += step) a.push(u); a.push(u1); return a; };
  const uR = m.rr + 0.12, uF = L - m.rf - 0.12;
  const DARKJ = new Set([0, 1, 2, 3, 17, 18, 19]);
  const midColor = (u, j, x, y) => {
    if (DARKJ.has(j)) return blackC;                                   // spód i wnęki kół
    const b = S.arch(u);
    if (y < b + 0.07 && u > 0.35 && u < L - 0.35) return blackC;        // próg
    if (m.cladding) for (const uc of [m.ur, m.uf]) if (Math.hypot(u - uc, y - m.wheelR) < m.wheelR + 0.17 && y < 0.95) return blackC;
    return paintC;
  };
  const usM = range(uR, uF, 0.04);
  inner.add(new THREE.Mesh(loftGeometry(usM.map(ringAt), usM, midColor, true), lit));

  const bg = hexStr(def.color), Wd = m.W;
  const fy0 = m.bottomF - 0.03, fy1 = S.top(L - 0.3) + 0.02;
  const ry0 = m.bottomR - 0.03, ry1 = S.top(0.25) + 0.02;
  const fUV = (x, y) => [(x + Wd / 2) / Wd, (y - fy0) / (fy1 - fy0)];
  const rUV = (x, y) => [(Wd / 2 - x) / Wd, (y - ry0) / (ry1 - ry0)];
  const fTex = canvasTex(1024, Math.round(1024 * (fy1 - fy0) / Wd), bg, (g, w, h) => { g.save(); g.scale(w / 512, h / 160); FRONT[def.brand](g, 512); g.restore(); });
  const rTex = canvasTex(1024, Math.round(1024 * (ry1 - ry0) / Wd), bg, (g, w, h) => {
    g.save(); g.scale(w / 512, (h * 0.8) / 160); REAR[def.brand](g, 512); g.restore();
    g.fillStyle = '#1b1c1f'; g.fillRect(0, h * 0.86, w, h * 0.14);
  });
  const skin = (tex) => new THREE.MeshLambertMaterial({ map: tex, vertexColors: true });
  const darkOnly = (u, j) => (DARKJ.has(j) ? blackC : whiteC);
  const usF = range(uF, L, 0.03), usR = range(0, uR, 0.03);
  inner.add(new THREE.Mesh(loftGeometry(usF.map(ringAt), usF, darkOnly, true, fUV), skin(fTex)));
  inner.add(new THREE.Mesh(loftGeometry(usR.map(ringAt), usR, darkOnly, true, rUV), skin(rTex)));
  inner.add(new THREE.Mesh(capGeometry(ringAt(L), L, false, fUV), new THREE.MeshLambertMaterial({ map: fTex })));
  inner.add(new THREE.Mesh(capGeometry(ringAt(0), 0, true, (x, y) => rUV(-x, y)), new THREE.MeshLambertMaterial({ map: rTex })));

  // kabina (szyby, słupki, dach)
  const rp = m.roof, cu0 = rp[0][0], cu1 = rp[rp.length - 1][0];
  const rMax = Math.max(...rp.map((p) => p[1]));
  const cus = []; for (let u = cu0; u <= cu1 + 1e-6; u += 0.03) cus.push(Math.min(u, cu1));
  let roofR = cu1, roofF = cu0;
  for (let u = cu0; u <= cu1; u += 0.01) if (S.roof(u) > rMax - 0.07) { roofR = Math.min(roofR, u); roofF = Math.max(roofF, u); }
  const cab = new THREE.Mesh(loftGeometry(cus.map((u) => cabinRing(S.halfW(u) - 0.06, S.top(u) - 0.01, Math.max(S.roof(u), S.top(u)), m.tumble / 0.94)), cus,
    (u, j, x, y) => {
      if (j === 0 || j === 10) return trimC;                                 // listwa pod szybami
      const isTop = j >= 4 && j <= 6;
      if (isTop) return u > roofF + 0.05 || u < roofR - 0.05 ? glassC : roofC; // dach vs szyba przednia/tylna
      if (u > roofF + 0.02) return pillarCol;                                   // słupek A
      if (u < roofR + 0.02) return pillarCol;                                   // słupek D
      if (Math.abs(u - m.pillarB) < 0.07 || Math.abs(u - m.pillarC) < 0.05) return blackC; // słupki B/C (czarne)
      return glassC;
    }, false), lit);
  inner.add(cab);

  // linie drzwi i klamki
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x15171a });
  const doorU = [S && m.roof[m.roof.length - 1][0] - 0.05, m.pillarB, ...(m.doors === 2 ? [] : [m.pillarC + 0.05])];
  for (const s of [-1, 1]) {
    for (const u of doorU) {
      const b = S.bottom(u) + 0.12, t = S.top(u) - 0.03;
      const ln = new THREE.Mesh(new THREE.BoxGeometry(0.012, t - b, 0.018), lineMat);
      ln.position.set(s * (S.halfW(u) + 0.002), (b + t) / 2, u); inner.add(ln);
    }
    for (const u of m.doors === 2 ? [m.pillarB + 0.28] : [m.pillarB + 0.28, m.pillarC + 0.32]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.18), new THREE.MeshLambertMaterial({ color: m.trim === '#d6d9de' ? 0xd6d9de : def.color }));
      h.position.set(s * (S.halfW(u) + 0.012), S.top(u) - 0.17, u); inner.add(h);
    }
    // lusterka
    const uM = m.roof[m.roof.length - 1][0] - 0.12;
    // lusterko przy dole słupka A: nóżka od drzwi + obudowa (spłaszczona kula)
    const hwM = S.halfW(uM) - 0.06, yM = S.top(uM);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.08), black);
    foot.position.set(s * (hwM + 0.05), yM + 0.04, uM); inner.add(foot);
    const mirGeo = new THREE.SphereGeometry(1, 18, 12); mirGeo.scale(0.11, 0.07, 0.065);
    const mir = new THREE.Mesh(mirGeo, new THREE.MeshLambertMaterial({ color: m.roofColor ? roofC : def.color }));
    mir.position.set(s * (hwM + 0.15), yM + 0.08, uM - 0.02); inner.add(mir);
    // relingi: biegną po dachu (śledzą jego profil) na nóżkach na końcach
    if (m.rails) {
      const r0 = Math.max(cu0 + 0.08, roofR - 0.25), r1 = Math.min(cu1 - 0.05, roofF + 0.1);
      const railMat = new THREE.MeshLambertMaterial({ color: m.rails });
      const xr = (u) => s * ((S.halfW(u) - 0.06) * m.tumble / 0.94 - 0.12);
      const yr = (u) => Math.max(S.roof(u), S.top(u)) - 0.005;
      const pts = []; for (let u = r0; u <= r1 + 1e-6; u += 0.1) pts.push(new THREE.Vector3(xr(u), yr(u) + 0.045, u));
      inner.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.022, 8), railMat));
      for (const u of [r0 + 0.03, r1 - 0.03]) {
        const ft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.1), railMat);
        ft.position.set(xr(u), yr(u) + 0.025, u); inner.add(ft);
      }
    }
  }

  // koła
  const WRm = m.wheelR, tyreGeo = new THREE.CylinderGeometry(WRm, WRm, 0.25, 32); tyreGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshLambertMaterial({ map: rimTexture(m.rim), transparent: true });
  const rimGeo = new THREE.CircleGeometry(WRm * 0.74, 36);
  const wheels = [];
  for (const [s, u] of [[-1, m.uf], [1, m.uf], [-1, m.ur], [1, m.ur]]) {
    const wg = new THREE.Group(); wg.position.set(s * (m.W / 2 - 0.14), WRm, u);
    const spin = new THREE.Group(); wg.add(spin);
    spin.add(new THREE.Mesh(tyreGeo, black));
    const rim = new THREE.Mesh(rimGeo, rimMat); rim.position.x = s * 0.13; rim.rotation.y = s * Math.PI / 2; spin.add(rim);
    inner.add(wg); wheels.push({ wg, spin, front: u > L / 2 });
  }
  group.userData.wheels = wheels;
  return group;
}

// ---------- auta "ogólne" (bez marki) do parkingów: jedna scalona geometria z kolorami wierzchołków ----------
// Lakier jest biały w geometrii - właściwy kolor nadaje instancja (InstancedMesh.setColorAt).
export function makeGenericCarGeometry(base, opt = {}) {
  const src = MODELS[base], sL = opt.sL ?? 1, sH = opt.sH ?? 1;
  const m = { ...src, L: src.L * sL, ur: src.ur * sL, uf: src.uf * sL, pillarB: src.pillarB * sL, pillarC: src.pillarC * sL,
    top: src.top.map(([u, v]) => [u * sL, v * sH]), roof: src.roof.map(([u, v]) => [u * sL, v * sH]), rf: src.rf * sL, rr: src.rr * sL };
  const S = carShape(m), L = m.L;
  const C = (h) => new THREE.Color(h);
  const PAINT = C(0xffffff), BLACK = C(0x1a1b1d), GLASS = C(0x7fc4e8), LF = C(0xfff0b0), LR = C(0xe63b2e), CHR = C(0xc9d6e2);
  const DARKJ = new Set([0, 1, 2, 3, 17, 18, 19]);
  const faceColor = (u, x, y) => {
    const hw = S.halfW(u), t = S.top(u);
    if (u > L - 0.28 && y > t - 0.17 && y < t - 0.03 && Math.abs(x) > hw * 0.5) return LF;          // reflektory
    if (u > L - 0.05 && Math.abs(x) < hw * 0.42 && y < t - 0.08 && y > m.bottomF + 0.1) return BLACK; // grill
    if (u < 0.24 && y > t - 0.22 && y < t - 0.07 && Math.abs(x) > hw * 0.45) return LR;               // tylne lampy
    if ((u > L - 0.32 || u < 0.32) && y < Math.max(m.bottomF, m.bottomR) + 0.1) return BLACK;        // zderzaki
    return null;
  };
  const ringAt = (u) => bodyRing(S.halfW(u), S.bottom(u), S.arch(u), S.top(u));
  // próbkowanie wzdłuż auta: gęsto przy nadkolach i końcach, rzadko na prostych bokach (wersja low = mniej trójkątów)
  const dense = (u) => u < 0.4 || u > L - 0.4 || Math.abs(u - m.ur) < m.wheelR + 0.1 || Math.abs(u - m.uf) < m.wheelR + 0.1;
  const us = []; for (let u = 0; u < L;) { us.push(u); u += opt.low ? (dense(u) ? 0.09 : 0.35) : 0.05; } us.push(L);
  const geos = [];
  geos.push(loftGeometry(us.map(ringAt), us, (u, j, x, y) => {
    if (DARKJ.has(j)) return BLACK;
    if (y < S.arch(u) + 0.07 && u > 0.35 && u < L - 0.35) return BLACK;
    return faceColor(u, x, y) || PAINT;
  }, true));
  for (const [u, flip] of [[L, false], [0, true]]) {
    const g = capGeometry(ringAt(u), u, flip, () => [0, 0]);
    const p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) { const c = faceColor(u, flip ? -p.getX(i) : p.getX(i), p.getY(i)) || PAINT; col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    geos.push(g);
  }
  // kabina
  const rp = m.roof, cu0 = rp[0][0], cu1 = rp[rp.length - 1][0], rMax = Math.max(...rp.map((q) => q[1]));
  let roofR = cu1, roofF = cu0;
  for (let u = cu0; u <= cu1; u += 0.02) if (S.roof(u) > rMax - 0.07) { roofR = Math.min(roofR, u); roofF = Math.max(roofF, u); }
  const cus = []; for (let u = cu0; u < cu1; u += opt.low ? 0.14 : 0.04) cus.push(u); cus.push(cu1);
  geos.push(loftGeometry(cus.map((u) => cabinRing(S.halfW(u) - 0.06, S.top(u) - 0.01, Math.max(S.roof(u), S.top(u)), m.tumble / 0.94)), cus, (u, j) => {
    if (j === 0 || j === 10) return BLACK;
    if (j >= 4 && j <= 6) return u > roofF + 0.05 || u < roofR - 0.05 ? GLASS : PAINT;
    if (u > roofF + 0.02 || u < roofR + 0.02) return PAINT;
    if (Math.abs(u - m.pillarB) < 0.07) return BLACK;
    return GLASS;
  }, false));
  // koła, felgi, lusterka
  const add = (g, col, x, y, z) => {
    g.translate(x, y, z);
    const c = []; for (let i = 0; i < g.attributes.position.count; i++) c.push(col.r, col.g, col.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geos.push(g);
  };
  const WRm = m.wheelR;
  for (const [sx, u] of [[-1, m.uf], [1, m.uf], [-1, m.ur], [1, m.ur]]) {
    const ty = new THREE.CylinderGeometry(WRm, WRm, 0.24, opt.low ? 16 : 28); ty.rotateZ(Math.PI / 2); add(ty, BLACK, sx * (m.W / 2 - 0.14), WRm, u);
    const rim = new THREE.CylinderGeometry(WRm * 0.68, WRm * 0.68, 0.02, opt.low ? 16 : 28); rim.rotateZ(Math.PI / 2); add(rim, CHR, sx * (m.W / 2 - 0.01), WRm, u);
  }
  const uM = rp[rp.length - 1][0] - 0.12;
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.2, 0.13, 0.11), PAINT, sx * (S.halfW(uM) + 0.08), S.top(uM) + 0.1, uM);
  // scalenie
  const pos = [], nor = [], col = [], idx = [];
  for (const g0 of geos) {
    if (!g0.attributes.normal) g0.computeVertexNormals();
    const base = pos.length / 3;
    pos.push(...g0.attributes.position.array); nor.push(...g0.attributes.normal.array); col.push(...g0.attributes.color.array);
    if (g0.index) for (const i of g0.index.array) idx.push(i + base);
    else for (let i = 0; i < g0.attributes.position.count; i++) idx.push(i + base);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setIndex(idx);
  out.translate(0, 0, -L / 2);
  return out;
}

// miniaturki do menu
let thumbRenderer = null;
export function carThumbnail(def, w = 320, h = 190) {
  if (!thumbRenderer) {
    thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  }
  thumbRenderer.setSize(w, h);
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xeaf6ff, 0x9ab87a, 2.4));
  const d = new THREE.DirectionalLight(0xffffff, 1.8); d.position.set(3, 5, 4); sc.add(d);
  sc.add(makeCar(def));
  const cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 50);
  cam.position.set(3.9, 1.7, 5.2); cam.lookAt(0, 0.75, 0.1);
  thumbRenderer.render(sc, cam);
  return thumbRenderer.domElement.toDataURL();
}
