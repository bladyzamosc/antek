// Paliwo / bateria (uwaga 21 z map_notes.json): prawdziwy bak i spalanie aut, wskaźnik na ekranie,
// tankowanie na Shellu (minigra: trzymaj pistolet), Enyaq ładowany na ładowarce.
// W grze spalanie jest razy GAME, żeby od czasu do czasu trzeba było tankować (pełny bak ~ 30-40 km jazdy).
export const FUEL_SPECS = {
  cupra: { tank: 55, use: 6.8, unit: 'l', what: 'benzyna', icon: '⛽' },   // Cupra Terramar 1.5 TSI
  audi: { tank: 75, use: 7.0, unit: 'l', what: 'diesel', icon: '⛽' },     // Audi Q5 2.0 TDI quattro
  skoda: { tank: 77, use: 17, unit: 'kWh', what: 'prąd', icon: '🔋' },     // Skoda Enyaq 85 (bateria netto)
  mini: { tank: 40, use: 6.0, unit: 'l', what: 'benzyna', icon: '⛽' },      // Mini Cooper R56 1.6 (2010)
};
const GAME = 25; // pełny bak w grze: Cupra ~32 km, Audi ~43 km, Enyaq ~18 km jazdy
const css = `
#fuelBox{position:fixed;z-index:6;left:20px;top:370px;display:none;flex-direction:column;align-items:flex-start;gap:3px;padding:6px 10px;font-weight:800;font-size:15px;cursor:pointer}
body.playing #fuelBox{display:flex}
#fuelBox .bar{width:120px;height:12px;border-radius:6px;background:#0002;overflow:hidden;border:2px solid var(--asfalt,#1f2a44)}
#fuelBox .bar i{display:block;height:100%;background:#2dbe6c;transition:width .3s}
#fuelBox.low .bar i{background:#e8413c}
#fuelBox.low{animation:fuelBlink 1s steps(2) infinite}
@keyframes fuelBlink{50%{opacity:.55}}`;

export class Fuel {
  constructor({ state, missions, extras, MAP, showBanner, addStars, speak }) {
    Object.assign(this, { state, missions, extras, MAP, showBanner, addStars, speak });
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    document.body.insertAdjacentHTML('beforeend', '<div id="fuelBox" class="sticker" title="Bak"><span></span><div class="bar"><i></i></div></div>');
    this.box = document.getElementById('fuelBox');
    this.box.onclick = () => { const s = this.spec; this.showBanner(`${s.icon} ${this.name}: ${s.unit === 'kWh' ? 'bateria' : 'bak'} ${s.tank} ${s.unit}, zużycie ${String(s.use).replace('.', ',')} ${s.unit}/100 km`); };
    this.stations = MAP.pois.filter((p) => p.c === 'stacja').map((p) => ({ x: p.x, z: -p.y, n: p.n || 'Stacja' }));
    this.chargers = MAP.pois.filter((p) => p.c === 'ladowarka').map((p) => ({ x: p.x, z: -p.y, n: p.n || 'Ładowarka' }));
    this.warned = false; this.busy = false;
    this.setCar({ brand: 'cupra', name: 'Cupra Terramar' });
  }
  setCar(def) {
    this.brand = def.brand; this.name = def.name; this.spec = FUEL_SPECS[def.brand] || FUEL_SPECS.cupra;
    const saved = localStorage.getItem('paliwo_' + def.brand);
    this.level = saved !== null ? Math.min(this.spec.tank, +saved) : this.spec.tank * 0.6;
    this.warned = false; this.render();
  }
  get frac() { return this.level / this.spec.tank; }
  render() {
    const s = this.spec;
    this.box.querySelector('span').textContent = `${s.icon} ${Math.round(this.level)}/${s.tank} ${s.unit}`;
    this.box.dataset.icon = s.icon; // telefon: sama ikonka + pasek (index.html)
    this.box.querySelector('.bar i').style.width = (this.frac * 100).toFixed(1) + '%';
    this.box.classList.toggle('low', this.frac < 0.2);
  }
  fill() { this.level = this.spec.tank; localStorage.setItem('paliwo_' + this.brand, this.level); this.warned = false; this.render(); }
  nearest(list) { let b = null; for (const p of list) { const d = Math.hypot(p.x - this.state.x, p.z - this.state.z); if (!b || d < b.d) b = { ...p, d }; } return b; }

  update(dt, playing) {
    if (!playing) return;
    const s = this.state, km = Math.abs(s.speed) * dt / 1000;
    if (km > 0) {
      this.level = Math.max(0, this.level - km * this.spec.use / 100 * GAME);
      this.saveT = (this.saveT || 0) + dt; if (this.saveT > 3) { this.saveT = 0; localStorage.setItem('paliwo_' + this.brand, this.level.toFixed(2)); }
      this.render();
    }
    if (this.level <= 0) s.speed = Math.max(-2.5, Math.min(2.5, s.speed)); // pusty bak: auto ledwo się toczy
    const electric = this.spec.unit === 'kWh';
    if (this.frac < 0.2 && !this.warned) {
      this.warned = true;
      const where = electric ? 'na ładowarkę 🔌' : 'na stację Shell ⛽';
      this.showBanner(`${this.spec.icon} Mało ${electric ? 'prądu' : 'paliwa'}! Jedź ${where}`); this.speak?.(`Mało ${electric ? 'prądu' : 'paliwa'}! Jedź ${electric ? 'na ładowarkę' : 'zatankować na Shell'}!`);
      if (!this.missions.active) this.missions.start(this.refuelMission(electric));
    }
    // podjazd pod dystrybutor (auto spalinowe) - ładowarki obsługuje extras.chargeGame
    if (!electric && !this.busy && !this.missions.blocking && Math.abs(s.speed) < 2.5 && this.frac < 0.95) {
      const st = this.nearest(this.stations);
      if (st && st.d < 14) this.fuelGame();
    }
  }
  refuelMission(electric) {
    const shell = this.stations.filter((p) => /shell/i.test(p.n));
    const list = electric ? this.chargers : shell.length ? shell : this.stations;
    const t = this.nearest(list) || { x: 0, z: 0, n: '' };
    return {
      id: 'tankowanie', title: electric ? 'Naładuj auto!' : 'Zatankuj na Shell!', icon: this.spec.icon, caller: 'tata',
      run: async (m) => {
        await m.go({ x: t.x, z: t.z, label: t.n }, { name: t.n || 'Stacja', face: this.spec.icon, color: '#e8413c' }, electric ? 'Jedź na ładowarkę 🔌' : `Jedź zatankować: ${t.n}`);
        if (this.frac < 0.95) await new Promise((res) => { this.afterFill = res; if (!this.extras.miniOpen) electric ? this.extras.chargeGame() : this.fuelGame(); });
      },
    };
  }
  fuelGame() { // trzymaj pistolet, aż bak będzie pełny; litry rosną na liczniku
    this.busy = true;
    const s = this.spec, start = this.level;
    const box = this.extras.openMini(`<h2>⛽ Tankowanie</h2><div style="font-size:20px;font-weight:700">Przytrzymaj pistolet, aż bak będzie pełny!<br>Bak: ${s.tank} ${s.unit} (${s.what})</div>
      <div style="font-size:44px;font-weight:900;margin:8px 0"><span class="lit">0</span> ${s.unit}</div><div class="bar"><i></i></div><div class="hold sticker press" tabindex="0">⛽ Tankuj</div>`);
    this.speak?.('Tankowanie! Przytrzymaj pistolet, aż bak będzie pełny!');
    const bar = box.querySelector('.bar i'), lit = box.querySelector('.lit'), hold = box.querySelector('.hold'); let on = false;
    const timer = setInterval(() => {
      if (on) this.level = Math.min(s.tank, this.level + s.tank / 60);
      bar.style.width = (this.frac * 100) + '%'; lit.textContent = Math.round(this.level - start); this.render();
      if (this.level >= s.tank) {
        clearInterval(timer); this.fill(); this.speak?.('Pełny bak!');
        setTimeout(() => { this.extras.closeMini(); this.busy = false; this.addStars(1); this.showBanner(`⛽ Pełny bak: ${s.tank} ${s.unit}! +1 ⭐`); this.afterFill?.(); this.afterFill = null; }, 800);
      }
    }, 50);
    hold.onpointerdown = (e) => { e.preventDefault(); on = true; hold.classList.add('on'); };
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) hold.addEventListener(ev, () => { on = false; hold.classList.remove('on'); });
  }
  charged() { if (this.spec.unit === 'kWh') { this.fill(); this.afterFill?.(); this.afterFill = null; } } // wołane po chargeGame
}
