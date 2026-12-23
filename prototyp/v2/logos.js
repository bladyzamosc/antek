// Logotypy marek (v2: pliki logo współdzielone z wersją główną w ../logos/) (SVG): Simple Icons (CC0) + Wikimedia Commons. Ładowane raz przed budową sceny.
export const LOGOS = {};
const NAMES = ['audi', 'cupra', 'skoda', 'zabka', 'pepco', 'rossmann', 'empik', 'orlen', 'inpost', 'shell'];

async function loadBrandLogos() {
  // oficjalne logotypy marek z Wikimedia Commons (wg identyfikatora Wikidanych z OSM), klucz = Q-id
  try {
    const idx = await (await fetch('../logos/brands/index.json')).json();
    await Promise.all(Object.entries(idx).map(async ([q, v]) => {
      try {
        const url = `../logos/brands/${v.file}`;
        if (v.file.endsWith('.svg')) { await withTimeout(loadSvg(q, url)); return; }
        const img = new Image(); img.src = url; await withTimeout(img.decode()); if (img.complete && img.naturalWidth) LOGOS[q] = img;
      } catch (e) { console.warn('logo', q, e); }
    }));
  } catch (e) { console.warn('brak logotypów marek', e); }
}

// każde logo ma maks. 3 s - zepsuty plik nie może zatrzymać startu gry
const withTimeout = (p, ms = 3000) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

export async function loadLogos() {
  await withTimeout(Promise.all([...NAMES.map((n) => withTimeout(loadSvg(n, `../logos/${n}.svg`))), loadBrandLogos()]), 8000);
}

async function loadSvg(n, url) {
  {
    try {
      let svg = await (await fetch(url)).text();
      const vb = svg.match(/viewBox="([\d.\-\s]+)"/);
      let w = 300, h = 150;
      if (vb) { const p = vb[1].trim().split(/\s+/).map(Number); w = p[2]; h = p[3]; }
      const scale = 1024 / Math.max(w, h);
      // wymuszamy rozmiar w pikselach, żeby rysowanie na canvasie było ostre
      svg = svg.replace(/<svg([^>]*?)\s(width|height)="[^"]*"/g, '<svg$1').replace(/<svg([^>]*?)\s(width|height)="[^"]*"/g, '<svg$1');
      svg = svg.replace('<svg', `<svg width="${Math.round(w * scale)}" height="${Math.round(h * scale)}"`);
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await img.decode();
      LOGOS[n] = img;
    } catch (e) { console.warn('logo', n, e); }
  }
}

// Rysuje logo wpisane w prostokąt (cx, cy = środek). color = przemalowanie na jeden kolor (dla ikon jednokolorowych).
export function drawLogo(g, name, cx, cy, maxW, maxH, color, crop = [0, 0, 1, 1]) {
  const img = LOGOS[name];
  if (!img) return false;
  const sx = img.width * crop[0], sy = img.height * crop[1], sw = img.width * (crop[2] - crop[0]), sh = img.height * (crop[3] - crop[1]);
  const k = Math.min(maxW / sw, maxH / sh), w = sw * k, h = sh * k;
  if (!color) { g.drawImage(img, sx, sy, sw, sh, cx - w / 2, cy - h / 2, w, h); return true; }
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const t = c.getContext('2d');
  t.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  t.globalCompositeOperation = 'source-in'; t.fillStyle = color; t.fillRect(0, 0, c.width, c.height);
  g.drawImage(c, cx - w / 2, cy - h / 2, w, h);
  return true;
}
