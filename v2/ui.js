// Animacje interfejsu (odpowiadają na działania dziecka). Wyłączone przy "ogranicz ruch".
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function center(el) { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }

// gwiazdka(i) lecą z punktu (np. z napisu) do licznika, a licznik podskakuje
export function flyStars(n, from, onEach) {
  const box = document.getElementById('starBox');
  const [tx, ty] = center(box.querySelector('.ico'));
  const [fx, fy] = from || [innerWidth / 2, innerHeight * 0.3];
  for (let i = 0; i < n; i++) {
    const done = () => { onEach?.(); box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump'); };
    if (calm()) { done(); continue; }
    const s = document.createElement('div'); s.className = 'fly'; s.textContent = '⭐';
    document.body.appendChild(s);
    const mx = (fx + tx) / 2 + (Math.random() - 0.5) * 160, my = Math.min(fy, ty) - 80 - Math.random() * 60;
    s.animate([
      { transform: `translate(${fx - 22}px, ${fy - 22}px) scale(.4) rotate(0deg)` },
      { transform: `translate(${mx - 22}px, ${my - 22}px) scale(1.5) rotate(160deg)`, offset: 0.45 },
      { transform: `translate(${tx - 22}px, ${ty - 22}px) scale(.8) rotate(360deg)` },
    ], { duration: 900, delay: i * 140, easing: 'cubic-bezier(.5,0,.4,1)', fill: 'backwards' }).onfinish = () => { s.remove(); done(); };
  }
}

// minus gwiazdka: licznik trzęsie się na czerwono, gwiazdka spada
export function loseStar() {
  const box = document.getElementById('starBox');
  box.classList.remove('ouch'); void box.offsetWidth; box.classList.add('ouch');
  setTimeout(() => box.classList.remove('ouch'), 600);
  if (calm()) return;
  const [x, y] = center(box.querySelector('.ico'));
  const s = document.createElement('div'); s.className = 'fly'; s.textContent = '⭐'; document.body.appendChild(s);
  s.animate([
    { transform: `translate(${x - 22}px, ${y - 22}px) rotate(0)`, opacity: 1 },
    { transform: `translate(${x + 40}px, ${y + 160}px) rotate(220deg) scale(.6)`, opacity: 0 },
  ], { duration: 800, easing: 'cubic-bezier(.4,0,1,1)' }).onfinish = () => s.remove();
}

// konfetti na koniec misji
export function confetti() {
  if (calm()) return;
  const cols = ['#FFC83D', '#2DBE6C', '#E8413C', '#9FDBFF', '#FFFDF7', '#1F2A44'];
  for (let i = 0; i < 80; i++) {
    const c = document.createElement('div'); c.className = 'confetti';
    c.style.background = cols[i % cols.length]; c.style.left = Math.random() * innerWidth + 'px';
    document.body.appendChild(c);
    const dx = (Math.random() - 0.5) * 240, rot = Math.random() * 900;
    c.animate([
      { transform: 'translate(0,0) rotate(0)' },
      { transform: `translate(${dx}px, ${innerHeight + 60}px) rotate(${rot}deg)` },
    ], { duration: 1800 + Math.random() * 1400, delay: Math.random() * 500, easing: 'cubic-bezier(.2,.6,.4,1)' }).onfinish = () => c.remove();
  }
}

// mały podskok elementu (np. podgląd auta po zmianie koloru)
export function hop(el) {
  if (calm() || !el) return;
  el.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-18px) scale(1.03)' }, { transform: 'translateY(0) scale(1)' }],
    { duration: 380, easing: 'cubic-bezier(.34,1.56,.64,1)' });
}

// wjazd kart z autami do menu
export function dealIn(els) {
  if (calm()) return;
  els.forEach((el, i) => el.animate([{ transform: 'translateY(60px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: 500, delay: 120 * i, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' }));
}
