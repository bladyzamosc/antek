// Dodatki do misji i jazdy: telefon, gadający pasażerowie, skutki misji na mapie, machanie z balkonu,
// idealne parkowanie, brudne auto + myjnia/ładowarka, album naklejek i dodatki do auta.
import * as THREE from './lib/three.module.min.js';
import { MISSIONS, P, PLACES, speak } from './missions.js';
import { confetti, hop } from './ui.js';

const W = (p) => [p[0], -p[1]];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function emojiSprite(emoji, size = 3, ring = null) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  if (ring) { g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fillStyle = '#fffdf7'; g.fill(); g.lineWidth = 8; g.strokeStyle = ring; g.stroke(); }
  g.font = `${ring ? 70 : 100}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(emoji, 64, 72);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t })); s.scale.set(size, size, 1);
  return s;
}

// komentarze pasażerów
const CHAT = {
  pies: { fast: ['Hau hau! Szybko jedziemy!', 'Hau! Wiatr w uszach!'], slow: ['Hau... nudzi mi się.', 'Hau? Może trochę szybciej?'],
    zebra: ['Hau! Uważaj, zebra!', 'Hau hau! Przejście dla pieszych!'], left: ['Hau, tu skręć w lewo!'], right: ['Hau, tu skręć w prawo!'],
    turn: ['Hau! Ale zakręt!'], idle: ['Hau hau! 🐶', 'Hau! Lubię jeździć autem!', 'Hau! Jedziemy do nowego domu?'] },
  ola: { fast: ['Szybciej! Juhuu!', 'Ale pędzimy!'], slow: ['Wolniej się już nie da? 😄', 'Lody się topią!'],
    zebra: ['Uwaga, zebra! Piesi!', 'Stop, przejście dla pieszych!'], left: ['Tu skręć w lewo!'], right: ['Tu skręć w prawo!'],
    turn: ['Uuu, zakręt!'], idle: ['Lubię jeździć z tobą!', 'Jakie lody wybierzesz?', 'Śpiewamy? La la la!', 'Antek, bądź grzeczny!', 'Antek, bądź grzeczny i patrz na drogę!'] },
};
const KIND_FACE = { pies: '🐶', ola: '👧' };

// osoba przypisana do miejsca (do machania z balkonu)
const PLACE_PERSON = { dom: 'tata', jarek: 'jarek', kufloteka: 'mateusz', jk50a: 'gabriel', worcella3a: 'pawel', hipsz: 'hipsz', mm: 'mm', logopeda: 'logopeda' };

// dodatki do auta odblokowywane gwiazdkami (łącznie zebranymi)
const UNLOCKS = [
  { id: 'bagaznik', need: 10, label: 'Bagażnik dachowy', icon: '🧳' },
  { id: 'pies', need: 20, label: 'Piesek na tylnym siedzeniu', icon: '🐶' },
  { id: 'klakson', need: 30, label: 'Wesoły klakson', icon: '🎺' },
];

const css = `
#phone{position:fixed;z-index:21;right:20px;top:170px;display:none;align-items:center;gap:12px;padding:10px 14px;width:min(360px,90vw)}
#phone.ring{animation:ring .5s ease-in-out infinite}
@keyframes ring{0%,100%{transform:rotate(0)}20%{transform:rotate(-4deg)}40%{transform:rotate(4deg)}60%{transform:rotate(-3deg)}80%{transform:rotate(3deg)}}
#phone .pf{flex:0 0 72px;height:72px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:48px;border:4px solid var(--asfalt);background:var(--kreda)}
#phone .pt{flex:1;font-size:22px;font-weight:800;line-height:1.1}
#phone .pb{display:flex;gap:8px;margin-top:6px}
#phone .pb div{padding:2px 14px;font-size:20px;font-weight:800}
#phone .ok{background:var(--zielone);color:var(--kreda)} #phone .no{background:var(--czerwone);color:var(--kreda)}
#chat{position:fixed;z-index:6;left:50%;top:46%;translate:-50% 0;display:none;align-items:center;gap:8px;padding:4px 16px;font-size:24px;font-weight:800;border-radius:26px}
#chat.pop{animation:headPop .45s var(--pop)}
#dirtBox{position:fixed;z-index:5;left:212px;top:16px;display:none;align-items:center;gap:4px;padding:0 12px;height:52px;font-size:22px;font-weight:800;background:#d8c3a5}
body.playing #dirtBox.show{display:flex}
#albumBtn{top:288px}
#album,#mini{position:fixed;z-index:22;inset:0;background:#1f2a4466;display:none;align-items:center;justify-content:center}
#album .box,#mini .box{padding:18px 22px;max-width:94vw;max-height:90vh;overflow:auto;text-align:center}
#album h2,#mini h2{margin:0 0 8px;font-size:32px;font-weight:800}
#album .grid{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin:8px 0 14px}
.stk{width:120px;padding:8px;background:var(--taxi);font-size:15px;font-weight:800;line-height:1.1}
.stk b{display:block;font-size:52px;line-height:1.2}
.stk.empty{background:#e4e1d8;opacity:.6}
.unl{display:flex;align-items:center;gap:10px;justify-content:center;font-size:20px;font-weight:800;margin:6px 0}
.unl .tg{padding:0 14px;background:var(--kreda)} .unl .tg.on{background:var(--zielone);color:var(--kreda)} .unl.lock{opacity:.5}
#mini .area{position:relative;width:min(440px,80vw);height:260px;margin:6px auto 12px;border-radius:22px;background:var(--niebo);border:4px solid var(--asfalt);overflow:hidden}
#mini .spot{position:absolute;width:64px;height:64px;font-size:46px;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .2s var(--pop),opacity .3s}
#mini .spot.clean{transform:scale(0);opacity:0}
#mini .bar{width:min(360px,80vw);height:28px;margin:10px auto;border:4px solid var(--asfalt);border-radius:16px;overflow:hidden;background:#e4e1d8}
#mini .bar i{display:block;height:100%;width:0;background:var(--zielone)}
#mini .hold{display:inline-block;padding:8px 30px;font-size:28px;font-weight:800;background:var(--taxi);user-select:none}
`;

export class Extras {
  constructor({ scene, state, missions, MAP, showBanner, addStars, getCar }) {
    Object.assign(this, { scene, state, missions, MAP, showBanner, addStars, getCar });
    missions.extras = this;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    document.body.insertAdjacentHTML('beforeend', `
      <div id="phone" class="sticker"></div>
      <div id="chat" class="sticker"></div>
      <div id="dirtBox" class="sticker">🟤 <span>0</span>%</div>
      <div id="albumBtn" class="side sticker press" title="Album" tabindex="0">📒</div>
      <div id="album"><div class="box sticker"></div></div>
      <div id="mini"><div class="box sticker"></div></div>`);
    this.el = (id) => document.getElementById(id);
    this.el('albumBtn').onclick = () => this.openAlbum();
    this.phoneT = 60 + Math.random() * 60; // pierwszy telefon po ok. 1-2 min jazdy
    this.chatT = 8; this.effects = {}; this.waves = []; this.hornCool = 0;
    this.dirt = 0; this.parkStill = 0; this.parkedLots = new Set(); this.usedSpots = new Set();
    this.album = JSON.parse(localStorage.getItem('album') || '[]');
    this.total = +(localStorage.getItem('gwiazdkiRazem') || 0);
    this.carOpts = JSON.parse(localStorage.getItem('dodatki') || '{}');
    this.lastStars = 0; this.appliedCar = null;
    // jezdnie i ścieżki (utwardzone) - do brudu i do stawiania przedmiotów
    this.segs = new Map();
    const add = (P, half, road) => { for (let i = 1; i < P.length; i++) {
      const k = Math.floor((P[i][0] + P[i - 1][0]) / 2 / 25) + ',' + Math.floor((P[i][1] + P[i - 1][1]) / 2 / 25);
      if (!this.segs.has(k)) this.segs.set(k, []); this.segs.get(k).push([P[i - 1], P[i], half, road]); } };
    for (const r of MAP.roads) if (!r.bridge) add(r.p.map(W), r.w / 2 + 0.6, r.w >= 4.5); // bez estakady (przedmioty leżałyby pod pomostem)
    for (const p of MAP.paths) add(p.p.map(W), 1.4, false);
    this.parks = MAP.areas.filter((a) => a.k === 'parking').map((a, i) => {
      const P = a.p.map(W); let best = 0, ax = 0;
      for (let k = 0; k < P.length; k++) { const q = P[(k + 1) % P.length], l = Math.hypot(q[0] - P[k][0], q[1] - P[k][1]); if (l > best) { best = l; ax = Math.atan2(q[0] - P[k][0], q[1] - P[k][1]); } }
      const xs = P.map((q) => q[0]), zs = P.map((q) => q[1]);
      return { P, ax, i, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
    });
    this.washes = MAP.pois.filter((p) => p.c === 'myjnia' || p.c === 'ladowarka').map((p) => ({ c: p.c, x: p.x, z: -p.y, n: p.n }));
  }

  // ---------- pomocnicze ----------
  nearSeg(x, z, wantRoad) {
    let best = null;
    const cx = Math.floor(x / 25), cz = Math.floor(z / 25);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const [a, b, half, road] of this.segs.get((cx + i) + ',' + (cz + j)) || []) {
      if (wantRoad && !road) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
      const px = a[0] + t * dx, pz = a[1] + t * dz, d = Math.hypot(x - px, z - pz);
      if (!best || d - half < best.gap) best = { gap: d - half, x: px, z: pz };
    }
    return best;
  }
  roadNear(x, z) { const s = this.nearSeg(x, z, true); return s ? { x: s.x, z: s.z } : null; }
  inPoly(P, x, z) {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
    return c;
  }
  say(face, text) { // dymek na ekranie + lektor
    const c = this.el('chat');
    c.innerHTML = `<span style="font-size:34px"></span><span></span>`; c.children[0].textContent = face; c.children[1].textContent = text;
    c.style.display = 'flex'; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
    speak(text);
    clearTimeout(this.chatHide); if (!this.hold) this.chatHide = setTimeout(() => (c.style.display = 'none'), 3200);
  }

  // ---------- 1. telefon ----------
  ring(def) {
    const who = P[def.caller] || P.tata;
    const ph = this.el('phone');
    ph.innerHTML = `<div class="pf"></div><div class="pt"><div></div><div class="pb"><div class="ok sticker press" tabindex="0">Odbierz 📞</div><div class="no sticker press" tabindex="0">Odrzuć</div></div></div>`;
    ph.querySelector('.pf').textContent = who.face;
    ph.querySelector('.pt > div').textContent = `${who.name} dzwoni!`;
    ph.style.display = 'flex'; if (!calm()) ph.classList.add('ring');
    speak(`${who.name} dzwoni!`);
    this.ringing = def;
    const close = () => { ph.style.display = 'none'; ph.classList.remove('ring'); this.ringing = null; clearTimeout(this.ringStop); };
    ph.querySelector('.ok').onclick = () => { close(); this.missions.start(def); };
    ph.querySelector('.no').onclick = () => { close(); this.phoneT = 90 + Math.random() * 60; };
    if (!this.hold) this.ringStop = setTimeout(() => { if (this.ringing) { close(); this.phoneT = 60; } }, 20000);
  }
  pickCall() {
    const todo = MISSIONS.filter((m) => !this.missions.done.has(m.id));
    return pick(todo.length ? todo : MISSIONS);
  }

  // ---------- 2. skutki misji na mapie ----------
  effect(key, value) {
    const old = this.effects[key]; if (old) { for (const o of old.objs) this.scene.remove(o); }
    delete this.effects[key];
    if (!value) { if (key === 'ogrodek') this.effect('ogrodekChwasty', true); return; }
    const objs = [], place = (k) => this.missions.place(k);
    if (key === 'marcinPiwo') { // Marcin z piwem przed Kuflotekę
      const p = place('kufloteka'), r = this.roadNear(p.x, p.z) || p;
      const fx = (p.x + r.x) / 2, fz = (p.z + r.z) / 2;
      const m = emojiSprite('🧍‍♂️', 3.2); m.position.set(fx, 1.7, fz); const b = emojiSprite('🍺', 1.4); b.position.set(fx + 0.9, 2.1, fz);
      objs.push(m, b);
    } else if (key === 'knoppers') { // Knoppers biega przy nowym domu
      const d = emojiSprite('🐶', 2); d.position.set(value.x, 1.1, value.z); d.userData.run = { x: value.x, z: value.z };
      const h = emojiSprite('🏠', 2.4, '#2dbe6c'); h.position.set(value.x, 6, value.z);
      objs.push(d, h);
    } else if (key === 'ogrodek' || key === 'ogrodekChwasty') { // ogródek Malwiny: kwiatki albo chwasty
      if (key === 'ogrodek') { const w = this.effects.ogrodekChwasty; if (w) { for (const o of w.objs) this.scene.remove(o); delete this.effects.ogrodekChwasty; } }
      const p = place('mm'), e = key === 'ogrodek' ? ['🌷', '🌻', '🌼'] : ['🌿', '🍂', '🌾'];
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, s = emojiSprite(e[i % 3], 1.4); s.position.set(p.x + Math.cos(a) * 7, 0.8, p.z + Math.sin(a) * 7); objs.push(s); }
    }
    for (const o of objs) this.scene.add(o);
    this.effects[key] = { objs };
  }

  // ---------- 9. machanie z balkonu (klakson pod blokiem znajomego) ----------
  onHorn() {
    if (this.hornCool > 0) return;
    const s = this.state;
    if (this.carOpts.klakson && this.unlocked('klakson')) this.notes();
    const near = Object.entries(PLACE_PERSON).filter(([key]) => PLACES[key])
      .map(([key, who]) => { const p = this.missions.place(key); return { key, who, p, d: Math.hypot(p.x - s.x, p.z - s.z) }; })
      .filter((o) => o.d <= 35).sort((a, b) => a.d - b.d); // macha najbliższy znajomy
    for (const { key, who, p } of near) {
      const person = P[who];
      const f = emojiSprite(person.face, 3.4, person.color); f.position.set(p.x, 8, p.z);
      const h = emojiSprite('👋', 2.2); h.position.set(p.x + 2.2, 8.6, p.z);
      this.scene.add(f, h);
      this.waves.push({ f, h, t: 0, y: 8 });
      this.say(person.face, key === 'dom' ? 'Cześć synku! 👋' : 'Cześć Antek! 👋');
      this.hornCool = 4;
      return;
    }
  }
  notes() { // wesoły klakson: nutki nad autem
    if (calm()) return;
    const s = this.state;
    for (let i = 0; i < 3; i++) { const n = emojiSprite(pick(['🎵', '🎶', '🎺']), 1.6); n.position.set(s.x, 3, s.z); this.scene.add(n); this.waves.push({ f: n, t: -i * 0.15, y: 3, note: true }); }
  }

  // ---------- 12. brud i myjnia/ładowarka ----------
  updateDirt(dt) {
    const s = this.state, near = this.nearSeg(s.x, s.z, false);
    const inPark = this.parks.some((p) => s.x > p.x0 && s.x < p.x1 && s.z > p.z0 && s.z < p.z1 && this.inPoly(p.P, s.x, s.z));
    const offroad = (!near || near.gap > 0.3) && !inPark; // parkingi to też nawierzchnia utwardzona
    if (offroad && Math.abs(s.speed) > 2) this.dirt = Math.min(1, this.dirt + dt * 0.03 * Math.min(2, Math.abs(s.speed) / 6));
    const box = this.el('dirtBox');
    box.classList.toggle('show', this.dirt > 0.12);
    box.querySelector('span').textContent = Math.round(this.dirt * 100);
    const car = this.getCar();
    if (car) car.traverse((o) => {
      if (!o.isMesh || !o.material?.color) return;
      if (!o.userData.baseCol) o.userData.baseCol = o.material.color.clone();
      o.material.color.copy(o.userData.baseCol).lerp(MUD, this.dirt * 0.55);
    });
    // podjazd pod myjnię / ładowarkę
    if (this.missions.blocking || this.miniOpen) return;
    for (const w of this.washes) {
      if (Math.hypot(w.x - s.x, w.z - s.z) > 14 || Math.abs(s.speed) > 2.5) continue;
      const key = w.x.toFixed(0) + w.z.toFixed(0);
      if (w.c === 'myjnia' && this.dirt > 0.15) { this.washGame(); return; }
      if (w.c === 'ladowarka' && (this.fuel?.spec.unit === 'kWh' ? this.fuel.frac < 0.95 : !this.usedSpots.has(key))) { this.usedSpots.add(key); this.chargeGame(); return; }
    }
  }
  openMini(html) { this.miniOpen = true; this.missions.blocking = true; const m = this.el('mini'); m.querySelector('.box').innerHTML = html; m.style.display = 'flex'; return m.querySelector('.box'); }
  closeMini() { this.miniOpen = false; this.missions.blocking = false; this.el('mini').style.display = 'none'; }
  washGame() { // stukaj w plamy błota, żeby je zmyć
    const box = this.openMini('<h2>🧽 Myjnia!</h2><div style="font-size:22px;font-weight:700">Stukaj w błoto, żeby umyć auto!</div><div class="area"><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:150px">🚙</div></div>');
    speak('Myjnia! Stukaj w błoto, żeby umyć auto!');
    const area = box.querySelector('.area'); let left = 7;
    for (let i = 0; i < 7; i++) {
      const s = document.createElement('div'); s.className = 'spot'; s.textContent = '🟤';
      s.style.left = (12 + Math.random() * 70) + '%'; s.style.top = (12 + Math.random() * 62) + '%';
      s.onclick = () => {
        if (s.classList.contains('clean')) return;
        s.textContent = '🫧'; setTimeout(() => s.classList.add('clean'), 120);
        if (--left === 0) {
          this.dirt = 0; confetti(); speak('Błyszczy jak nowe!');
          setTimeout(() => { this.closeMini(); this.addStars(1); this.showBanner('✨ Auto czyste! +1 ⭐'); }, 900);
        }
      };
      area.appendChild(s);
    }
  }
  chargeGame() { // przytrzymaj wtyczkę, aż pasek się naładuje
    const box = this.openMini('<h2>🔌 Ładowarka!</h2><div style="font-size:22px;font-weight:700">Przytrzymaj przycisk, żeby naładować auto!</div><div class="bar"><i></i></div><div class="hold sticker press" tabindex="0">🔌 Ładuj</div>');
    speak('Ładowarka! Przytrzymaj przycisk, żeby naładować auto!');
    const bar = box.querySelector('.bar i'), hold = box.querySelector('.hold'); let v = 0, on = false, timer;
    const tick = () => {
      if (on) v = Math.min(1, v + 0.025); bar.style.width = (v * 100) + '%';
      if (v >= 1) { clearInterval(timer); confetti(); speak('Naładowane do pełna!'); setTimeout(() => { this.closeMini(); this.addStars(1); this.showBanner('🔋 Naładowane! +1 ⭐'); this.fuel?.charged(); }, 900); }
    };
    timer = setInterval(tick, 50);
    hold.onpointerdown = (e) => { e.preventDefault(); on = true; hold.classList.add('on'); };
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) hold.addEventListener(ev, () => { on = false; hold.classList.remove('on'); });
  }

  // ---------- 4a. idealne parkowanie (bonus, nigdy kara) ----------
  updateParking(dt) {
    const s = this.state;
    if (Math.abs(s.speed) > 0.3 || this.missions.blocking) { this.parkStill = 0; return; }
    this.parkStill += dt;
    if (this.parkStill < 1.5) return;
    this.parkStill = -99; // raz na postój
    for (const p of this.parks) {
      if (this.parkedLots.has(p.i) || !this.inPoly(p.P, s.x, s.z)) continue;
      const d = Math.abs(ang(s.heading - p.ax)), aligned = Math.min(d, Math.PI - d) < 0.26 || Math.abs(Math.min(d, Math.PI - d) - Math.PI / 2) < 0.26;
      if (!aligned) continue;
      this.parkedLots.add(p.i);
      this.addStars(1); this.showBanner('🅿️ Idealne parkowanie! +1 ⭐'); speak('Idealne parkowanie!');
      return;
    }
  }

  // ---------- 5. album naklejek + dodatki do auta ----------
  missionDone(def, readAll) {
    if (!this.album.some((a) => a.id === def.id)) {
      this.album.push({ id: def.id, e: def.icon, t: def.title });
      localStorage.setItem('album', JSON.stringify(this.album));
      setTimeout(() => { this.showBanner(`📒 Nowa naklejka: ${def.icon}`); hop(this.el('albumBtn')); }, 2200);
    }
    if (readAll) setTimeout(() => { this.addStars(1); this.showBanner('📖 Brawo, czytelniku! +1 ⭐'); speak('Brawo, przeczytałeś wszystkie słowa!'); }, 4200);
  }
  unlocked(id) { return this.total >= UNLOCKS.find((u) => u.id === id).need; }
  openAlbum() {
    const m = this.el('album'), box = m.querySelector('.box');
    const stickers = MISSIONS.map((d) => {
      const got = this.album.find((a) => a.id === d.id);
      return `<div class="stk sticker${got ? '' : ' empty'}"><b>${got ? d.icon : '❔'}</b>${got ? d.title : '???'}</div>`;
    }).join('');
    const unl = UNLOCKS.map((u) => {
      const ok = this.total >= u.need;
      return `<div class="unl${ok ? '' : ' lock'}"><span style="font-size:32px">${u.icon}</span>${u.label} ${ok ? `<div class="tg sticker press${this.carOpts[u.id] ? ' on' : ''}" data-u="${u.id}" tabindex="0">${this.carOpts[u.id] ? 'Włączone' : 'Włącz'}</div>` : `- ${u.need} ⭐ (masz ${this.total})`}</div>`;
    }).join('');
    box.innerHTML = `<h2>📒 Album naklejek</h2><div class="grid">${stickers}</div><h2 style="font-size:26px">🚗 Dodatki do auta</h2>${unl}<div class="misCard sticker press" id="albClose" style="justify-content:center;background:var(--kreda)" tabindex="0">Zamknij</div>`;
    box.querySelectorAll('.tg').forEach((t) => (t.onclick = () => {
      this.carOpts[t.dataset.u] = !this.carOpts[t.dataset.u]; localStorage.setItem('dodatki', JSON.stringify(this.carOpts));
      this.appliedCar = null; this.openAlbum();
    }));
    box.querySelector('#albClose').onclick = () => (m.style.display = 'none');
    m.style.display = 'flex';
  }
  applyCarExtras() {
    const car = this.getCar();
    if (!car || this.appliedCar === car) return;
    this.appliedCar = car;
    for (const o of [...car.children]) if (o.userData.extra) car.remove(o);
    if (this.carOpts.bagaznik && this.unlocked('bagaznik')) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.34, 1.8), new THREE.MeshLambertMaterial({ color: 0x23262b }));
      b.position.set(0, 1.92, -0.25); b.userData.extra = true; car.add(b);
    }
    if (this.carOpts.pies && this.unlocked('pies')) {
      const d = emojiSprite('🐶', 0.9); d.position.set(0.45, 1.45, -0.9); d.userData.extra = true; car.add(d);
    }
  }

  // ---------- pętla ----------
  update(dt, t, stars, playing) {
    if (stars > this.lastStars) { this.total += stars - this.lastStars; localStorage.setItem('gwiazdkiRazem', this.total); }
    this.lastStars = stars;
    this.hornCool -= dt;
    // machanie / nutki
    for (const w of this.waves) {
      w.t += dt;
      if (w.note) { w.f.position.y = w.y + Math.max(0, w.t) * 2.5; w.f.material.opacity = Math.max(0, 1 - w.t / 1.2); w.f.material.transparent = true; }
      else { w.f.position.y = w.y + Math.sin(w.t * 6) * 0.25; w.h.material.rotation = Math.sin(w.t * 12) * 0.5; }
    }
    this.waves = this.waves.filter((w) => {
      const end = w.note ? 1.2 : 3.5;
      if (w.t > end) { this.scene.remove(w.f); if (w.h) this.scene.remove(w.h); return false; }
      return true;
    });
    // Knoppers biega w kółko przy nowym domu
    const k = this.effects.knoppers;
    if (k) { const d = k.objs[0], r = d.userData.run; d.position.set(r.x + Math.cos(t * 1.6) * 6, 1.1 + Math.abs(Math.sin(t * 8)) * 0.4, r.z + Math.sin(t * 1.6) * 6); }
    if (!playing) return;
    this.applyCarExtras();
    this.updateDirt(dt);
    this.updateParking(dt);
    // telefon: co kilka minut jazdy, nie w trakcie misji
    if (!this.missions.active && !this.ringing && !this.missions.blocking) {
      this.phoneT -= dt;
      if (this.phoneT <= 0) { this.phoneT = 150 + Math.random() * 90; this.ring(this.pickCall()); }
    }
    // gadający pasażer
    const kind = this.missions.passKind;
    if (kind && CHAT[kind] && !this.missions.blocking) {
      this.chatT -= dt;
      if (this.chatT <= 0) { this.chatT = this.hold ? 1e9 : 10 + Math.random() * 10; this.chatter(kind); }
    }
  }
  chatter(kind) {
    const s = this.state, L = CHAT[kind], kmh = Math.abs(s.speed) * 3.6;
    let line;
    const zebra = this.MAP.crossings.some(([e, n]) => Math.hypot(e - s.x, -n - s.z) < 25);
    const tg = this.missions.target;
    if (zebra) line = pick(L.zebra);
    else if (tg && Math.hypot(tg.x - s.x, tg.z - s.z) > 40) {
      const d = ang(Math.atan2(tg.x - s.x, tg.z - s.z) - s.heading);
      if (Math.abs(d) > 0.7) line = pick(d > 0 ? L.left : L.right);
    }
    if (!line && Math.abs(s.steer) > 0.7 && kmh > 15) line = pick(L.turn);
    if (!line && kmh > 45) line = pick(L.fast);
    if (!line && kmh < 8) line = pick(L.slow);
    if (!line) line = pick(L.idle);
    this.say(KIND_FACE[kind] || '🙂', line);
  }
}
const MUD = new THREE.Color(0x7a5a38);
