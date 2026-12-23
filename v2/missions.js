// Misje jako krótkie scenariusze: jedź tu, porozmawiaj, rzuć kostkami, wróć i odbierz gwiazdki.
// Każda misja to funkcja async korzystająca z pomocników: go(), talk(), dice(), order(), reward(), passenger()...
// Teksty, osoby i adresy edytuj w sekcjach OSOBY / MIEJSCA / MISJE poniżej.
import * as THREE from './lib/three.module.min.js';
import { confetti } from './ui.js';

const ORIGIN_LAT = 52.2230676, ORIGIN_LON = 20.9387141; // dom (Jana Kazimierza 50) - jak w tools/build_map.py
const toWorld = (lat, lon) => [(lon - ORIGIN_LON) * 111320 * Math.cos(ORIGIN_LAT * Math.PI / 180), -(lat - ORIGIN_LAT) * 111132];
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
// pytanie z jedną dobrą odpowiedzią: przy złej - podpowiedź i jeszcze raz (bez kary)
async function ask(m, person, say, options, good, again = 'Hmm, to nie to. Spróbuj jeszcze raz!') {
  let text = say;
  for (;;) { const i = await m.talk(person, text, options); if (i === good) return; text = again; }
}

// ---------- OSOBY (photo: np. 'faces/mateusz.jpg') ----------
export const P = {
  tata: { name: 'Tata', face: '👨', color: '#ff9800' },
  jarek: { name: 'Jarek', face: '🧔', color: '#4a90d9' },
  mateusz: { name: 'Mateusz', face: '🧔‍♂️', color: '#c27a43' },
  gabriel: { name: 'Gabriel', face: '👨🏻', color: '#2dbe6c' },
  pawel: { name: 'Paweł', face: '👨‍🦱', color: '#6c5ce7' },
  mm: { name: 'Malwina i Marcin', face: '👫', color: '#e8413c' },
  malwina: { name: 'Malwina', face: '👩', color: '#e8413c' },
  hipsz: { name: 'Hipszu', face: '🧔', color: '#1f2a44' },
  logopeda: { name: 'Pani logopeda', face: '👩‍⚕️', color: '#00a8a8' },
  ola: { name: 'Ola', face: '👧', color: '#ff7eb6' },
  justyna: { name: 'Justyna', face: '👩', color: '#d63384' },
  babcia: { name: 'Starsza pani', face: '👵', color: '#b5838d' },
  alicja: { name: 'Alicja', face: '👩‍🦰', color: '#e17055' },
  mechanik: { name: 'Pan mechanik', face: '🧑‍🔧', color: '#1f4ea3' },
  wulkanizator: { name: 'Pan od opon', face: '👨‍🔧', color: '#111111' },
  diagnosta: { name: 'Pani diagnosta', face: '👷‍♀️', color: '#c8102e' },
  keggs: { name: 'Barman z Keggs', face: '🧑‍🍳', color: '#2a1a10' },
  kazik: { name: 'Kazik', face: '👦', color: '#2dbe6c' },
  chlopaki: { name: 'Para chłopaków', face: '👬', color: '#0984e3' },
  rodzinka: { name: 'Szczęśliwa rodzinka z kotem', face: '👨‍👩‍👧', color: '#00b894' },
  dyrektor: { name: 'Pani dyrektor', face: '👩‍🏫', color: '#9b5de5' },
};

// ---------- MIEJSCA (współrzędne z OpenStreetMap) ----------
export const PLACES = {
  dom: null, // ustawiane z gry (blok Jana Kazimierza 50)
  jarek: { lat: 52.224422, lon: 20.942034, label: 'Jana Kazimierza 32A' },
  kufloteka: { lat: 52.2243316, lon: 20.9428973, label: 'Kufloteka, Jana Kazimierza 32' },
  jk50a: { lat: 52.223303, lon: 20.938188, label: 'Jana Kazimierza 50A' },
  worcella3a: { lat: 52.222641, lon: 20.940939, label: 'Worcella 3A' },
  hipsz: { lat: 52.225254, lon: 20.944568, label: 'Jana Kazimierza 28' },
  mm: { lat: 52.222327, lon: 20.931939, label: 'Malwina i Marcin, Jana Kazimierza 64A' },
  logopeda: { lat: 52.223544, lon: 20.9464705, label: 'Mali Mówcy - logopeda' }, // OSM node 9448395618
  // miejsca z uwag do mapy (map_notes.json) - współrzędne świata gry: x = wschód, z = -północ [m]
  warsztat: { x: 299.3, z: -561.4, label: 'Warsztat samochodowy' },
  opony: { x: 313.1, z: 207.3, label: 'MB-Auto Serwis - opony' },
  przeglad: { x: -592.3, z: 66.2, label: 'Stacja kontroli pojazdów' },
  keggs: { x: -623.9, z: 177.8, label: 'Keggs' },
  kazik: { x: 430.8, z: -134.1, label: 'Kazik' },
  bajeczka: { x: 20.4, z: 51.4, label: 'Przedszkole Bajeczka' },          // przedszkole Antka (uwaga z 18.12)
  bajeczkaOrdona: { x: 1000.4, z: -217.9, label: 'Bajeczka na Ordona' },
};

// ---------- MISJE ----------
export const MISSIONS = [
  {
    id: 'logopeda', title: 'Logopeda - Mali Mówcy', icon: '👅', caller: 'logopeda',
    async run(m) {
      await m.go('logopeda', P.logopeda, 'Jedź do logopedy - Mali Mówcy');
      await m.talk(P.logopeda, 'Cześć Antek! Super, że jesteś. Poćwiczymy razem buzię i język? To będzie zabawa!', ['Tak! 😄']);
      // ćwiczenia: zawsze pochwała, bez oceniania i bez porażki
      const cw = [
        ['👅', 'Język do noska i do brody! Zrób tak pięć razy: nosek, broda, nosek, broda...'],
        ['🐴', 'Konik stuka kopytkami! Kląskamy językiem: kla, kla, kla!'],
        ['🐍', 'Wąż syczy: sssssss! Uśmiechnij się i syczymy jak wąż.'],
        ['🚂', 'Pociąg jedzie: szszszsz! Usta jak dzióbek i jedziemy!'],
        ['🦁', 'Lew ryczy: rrrrr! Spróbuj, jak potrafisz - każda próba jest super!'],
        ['🪶', 'Dmuchamy piórko! Weź oddech nosem i dmuchnij delikatnie: fuuuu.'],
      ];
      const brawo = ['Brawo! Świetnie!', 'Super ci idzie!', 'Ekstra! Jestem z ciebie dumna!', 'Wspaniale! Tak trzymaj!', 'Pięknie!', 'Mistrz!'];
      for (let i = 0; i < cw.length; i++) {
        await m.talk({ ...P.logopeda, face: cw[i][0] }, cw[i][1], ['Zrobione! ✅']);
        await m.talk(P.logopeda, brawo[i], [i < cw.length - 1 ? 'Dalej! 👉' : 'Koniec? 🙂']);
      }
      await m.talk(P.logopeda, 'To wszystko na dziś! Ćwiczyłeś jak prawdziwy mistrz. Pochwal się tacie!', ['Pa pa! 👋']);
      await m.go('dom', P.tata, 'Wróć do domu i powiedz tacie');
      await m.talk(P.tata, 'Cześć! Jak było u logopedy?', ['Byłem u logopedy i ćwiczyłem węża! 🐍 Sssss!']);
      await m.talk(P.tata, 'Wow! Ale super wąż! Jestem z ciebie dumny!', ['⭐']);
      m.reward(4);
    },
  },
  {
    id: 'kuflo1', title: 'Kufloteka: czy Marcin może na piwo?', icon: '🍺', caller: 'mateusz',
    async run(m) {
      await m.go('kufloteka', P.mateusz, 'Jedź do Kufloteki - Mateusz ma misję!');
      await m.talk(P.mateusz, 'Cześć! Mam dla ciebie misję. Jedź do Justyny na Jana Kazimierza 50A i zapytaj, czy Marcin może przyjść na piwo.', ['Jadę! 🚗']);
      await m.go('jk50a', P.justyna, 'Jedź do Justyny - Jana Kazimierza 50A');
      await m.talk(P.justyna, 'Cześć! Co tam?', ['Czy Marcin może przyjść na piwo? 🍺']);
      await m.talk(P.justyna, 'Hmm... Niech zdecydują kostki! Zgadnij: parzyste czy nieparzyste?', ['Rzucam! 🎲']);
      const d = await m.dice('Jeśli zgadniesz, Marcin może iść na piwo!');
      m.effect('marcinPiwo', d.win);
      const wynik = d.win ? 'Justyna się zgodziła - Marcin może iść na piwo! 🍺' : 'Justyna mówi, że dziś Marcin zostaje w domu.';
      await m.talk(P.justyna, d.win ? 'Dobrze, niech idzie! 🍺' : 'Nie, dziś Marcin zostaje w domu!', ['Pa pa! 👋']);
      await m.go('kufloteka', P.mateusz, 'Wróć do Mateusza do Kufloteki');
      await m.talk(P.mateusz, 'I jak? Co powiedziała Justyna?', [wynik]);
      await m.talk(P.mateusz, d.win ? 'Hurra! Dzięki, byku! Trzymaj gwiazdki!' : 'Szkoda... Ale i tak dzięki, byku! Trzymaj gwiazdki!', ['Dzięki! ⭐']);
      m.reward(3);
    },
  },
  {
    id: 'kuflo2', title: 'Kufloteka: zepsuty rzutnik', icon: '📽️', caller: 'mateusz',
    async run(m) {
      await m.go('kufloteka', P.mateusz, 'Jedź do Kufloteki - Mateusz ma misję!');
      await m.talk(P.mateusz, 'Ojej, zepsuł się rzutnik! Jedź do Pawła na Worcella 3A i powiedz, żeby przyszedł naprawić.', ['Jadę! 🚗']);
      await m.go('worcella3a', P.pawel, 'Jedź do Pawła - Worcella 3A');
      await m.talk(P.pawel, 'Cześć! Co się stało?', ['Zepsuł się rzutnik! Mateusz mówi, żebyś przyszedł i naprawił.']);
      await m.talk(P.pawel, 'Nie przyjdę - jest sobota, jadę z Agatą na rynek po warzywa 🥕. Ale powiem ci, jak naprawić!', ['Słucham! 👂']);
      await m.talk(P.pawel, 'Raz: włącz rzutnik.', ['Dalej']);
      await m.talk(P.pawel, 'Dwa: opuść ekran.', ['Dalej']);
      await m.talk(P.pawel, 'Trzy: podłącz komputer. Zapamiętasz?', ['Zapamiętam! 🧠']);
      await m.go('kufloteka', P.mateusz, 'Wróć do Mateusza z instrukcją');
      await m.talk(P.mateusz, 'I co? Przyjdzie Paweł?', ['Nie przyjdzie, jedzie z Agatą na rynek. Ale wiem, jak naprawić!']);
      await m.order(P.mateusz, 'To powiedz mi po kolei, co mam zrobić!', ['🔌 Włączyć rzutnik', '⬇️ Opuścić ekran', '💻 Podłączyć komputer']);
      await m.talk(P.mateusz, 'Działa! Dzięki, byku! Jesteś super mechanikiem!', ['Dzięki! ⭐']);
      m.reward(4);
    },
  },
  {
    id: 'knoppers1', title: 'Knoppers szuka domu', icon: '🐶', caller: 'mm',
    async run(m) {
      await m.go('mm', P.mm, 'Jedź do Malwiny i Marcina');
      await m.talk(P.mm, 'Cześć! Miło cię widzieć!', ['Oddaliście już Knoppersa? 🐶']);
      await m.talk(P.mm, 'Jeszcze nie... Szukamy mu nowego domu. Pomożesz? Zapytaj w trzech miejscach, kto chce go adoptować.', ['Pomogę! 💪']);
      const spots = m.randomPlaces(3, 'mm');
      const who = [P.alicja, P.chlopaki, P.rodzinka];
      const yes = [];
      for (let i = 0; i < 3; i++) {
        await m.go(spots[i], who[i], `Jedź do: ${who[i].name}`);
        await m.talk(who[i], 'Dzień dobry! W czym mogę pomóc?', ['Czy chcecie adoptować Knoppersa? 🐶']);
        const chce = Math.random() < 0.55 || (i === 2 && yes.length === 0); // ktoś musi chcieć
        if (chce) yes.push(i);
        const odp = chce
          ? pick(['Tak! Bardzo chętnie!', 'Pewnie! Zawsze chcieliśmy pieska!', 'Oczywiście! Będzie mu u nas dobrze.'])
          : pick(['Niestety nie, mamy za małe mieszkanie.', 'Nie, ale trzymamy kciuki!', 'Chyba nie, bardzo dużo podróżujemy.']);
        await m.talk(who[i], odp, ['Dziękuję! 👋']);
      }
      await m.go('mm', P.mm, 'Wróć do Malwiny i Marcina');
      await m.talk(P.mm, 'I co? Kto chce adoptować Knoppersa?', yes.map((i) => `${who[i].face} ${who[i].name}`));
      const choice = pick(yes);
      await m.talk(P.mm, `Postanowione! Knoppers zamieszka u: ${who[choice].name}. Zawieź go tam!`, ['Wsiadaj, Knoppers! 🐶']);
      m.passenger('🐶', 'pies');
      await m.go(spots[choice], who[choice], `Zawieź Knoppersa: ${who[choice].name}`);
      m.passenger(null);
      m.effect('knoppers', spots[choice]);
      await m.talk(who[choice], 'Hurra! Witaj w domu, Knoppers! Dziękujemy!', ['Pa pa, Knoppers! 👋']);
      m.reward(5);
    },
  },
  {
    id: 'knoppers2', title: 'Czy Malwina uprzątnęła ogródek?', icon: '🌷', caller: 'malwina',
    async run(m) {
      await m.go('mm', P.malwina, 'Jedź do Malwiny');
      await m.talk(P.malwina, 'Cześć! Co tam?', ['Czy uprzątnęłaś już ogródek? 🌷']);
      const tak = Math.random() < 0.5;
      m.effect('ogrodek', tak);
      if (tak) await m.talk(P.malwina, 'Tak! Wszystko posprzątane.', ['To już stary nie będzie narzekał! 😄']);
      else await m.talk(P.malwina, 'Jeszcze nie...', ['To zrób to, bo stary ci będzie narzekał! 😜']);
      await m.talk(P.malwina, 'Ha ha! Pozdrów tatę!', ['Pa pa! 👋']);
      await m.go('dom', P.tata, 'Wróć do domu i powiedz tacie');
      await m.talk(P.tata, 'Cześć! I jak tam u Malwiny?', [tak ? 'Malwina uprzątnęła ogródek - sukces! 🎉' : 'Malwina jeszcze nie uprzątnęła ogródka...']);
      await m.talk(P.tata, tak ? 'Brawo Malwina! No to stary nie będzie narzekał!' : 'Ojej! To stary będzie narzekał!', ['⭐']);
      m.reward(3);
    },
  },
  {
    id: 'hipsz', title: 'Hipszu: basen, Suntago czy Jungle?', icon: '🏊', caller: 'hipsz',
    async run(m) {
      await m.go('hipsz', P.hipsz, 'Jedź do Hipsza - Jana Kazimierza 28');
      await m.talk(P.hipsz, 'Siema! Co słychać?', ['Czy Ola chce iść na basen, do Suntago czy do Jungle Academy?']);
      const gdzie = pick(['na basen 🏊', 'do Suntago 🌴', 'do Jungle Academy 🐒']);
      await m.talk(P.hipsz, `Ola mówi, że chce iść ${gdzie}!`, ['Super!']);
      await m.talk(P.ola, 'Cześć Antek! Antek, bądź grzeczny!', ['Będę! 😇 Pa pa! 👋']);
      await m.go('dom', P.tata, 'Wróć do domu i powiedz tacie');
      await m.talk(P.tata, 'No i co powiedział Hipszu?', [`Ola chce iść ${gdzie}`]);
      await m.talk(P.tata, 'Świetnie! To jedziemy wszyscy razem!', ['Hurra! ⭐']);
      m.reward(3);
    },
  },
  {
    id: 'lody', title: 'Lody dla Oli - zanim się roztopią!', icon: '🍦', caller: 'hipsz',
    async run(m) {
      await m.go('hipsz', P.hipsz, 'Jedź do Hipsza - Jana Kazimierza 28');
      await m.talk(P.hipsz, 'Ola marzy o lodach! Zabierzesz ją do lodziarni?', ['Jasne! Wsiadaj, Ola! 👧']);
      m.passenger('👧', 'ola');
      const shop = m.nearestPoi('lody', 'hipsz');
      await m.go(shop, P.ola, 'Jedź z Olą do lodziarni');
      await m.talk(P.ola, 'Poproszę truskawkowe! Mniam! Szybko do domu, zanim się roztopią! I Antek, bądź grzeczny!', ['Jedziemy! 🍦']);
      const meter = m.meter('🍦 Lody', 70); // ok. 70 s do roztopienia; nigdy porażka - najwyżej mniej gwiazdek
      await m.go('hipsz', P.hipsz, 'Wieź Olę z lodami do domu');
      const left = meter.stop();
      m.passenger(null);
      const stars = left > 0.66 ? 5 : left > 0.33 ? 4 : 3;
      await m.talk(P.ola, left > 0.33 ? 'Lody jeszcze zimne! Dziękuję! 🍦' : 'Trochę się roztopiły, ale i tak pyszne! Dziękuję!', ['Smacznego! 😋']);
      m.reward(stars);
    },
  },
  {
    id: 'rynek', title: 'Warzywa dla Agaty', icon: '🥕', caller: 'pawel',
    async run(m) {
      await m.go('worcella3a', P.pawel, 'Jedź do Pawła - Worcella 3A');
      await m.talk(P.pawel, 'Agata potrzebuje warzyw na obiad! Zbierzesz po drodze marchewkę, brokuła i pomidora?', ['Zbiorę! 🧺']);
      await m.collect(['🥕', '🥦', '🍅'], 'worcella3a', 'Zbierz warzywa dla Agaty');
      await m.go('worcella3a', P.pawel, 'Zawieź warzywa Agacie');
      await m.talk(P.pawel, 'Wszystko jest! Agata ugotuje pyszną zupę. Dzięki!', ['Smacznego! 🍲']);
      m.reward(4);
    },
  },
  {
    id: 'jarek', title: 'Plotki u Jarka', icon: '🧔', caller: 'jarek',
    async run(m) {
      await m.go('jarek', P.jarek, 'Jedź do Jarka - Jana Kazimierza 32A');
      const notes = [];
      let say = 'Co tam, ziomek?';
      const q = [
        ['👶 Czy Monia już urodziła?', 'Jeszcze nie! Monia rodzi w marcu.', 'Monia jeszcze nie urodziła - rodzi w marcu!'],
        ['🌿 Czy spaliłeś już jointa?', 'Hehe... tego ci nie powiem!', 'Jarek nie chciał powiedzieć, czy spalił jointa!'],
      ];
      const asked = new Set();
      for (;;) {
        const opts = q.map(([t], i) => ({ label: t, done: asked.has(i) })).concat([{ label: '👋 Pa pa! Jedziemy do domu', go: true }]);
        const i = await m.talk(P.jarek, say, opts);
        if (i === q.length) break;
        if (!asked.has(i)) { asked.add(i); notes.push(q[i][2]); m.note(notes.length); }
        say = q[i][1];
      }
      await m.go('dom', P.tata, 'Wróć do domu i powiedz tacie!');
      const told = new Set();
      let dsay = notes.length ? 'Cześć! I co, czego się dowiedziałeś?' : 'Cześć! Jak było?';
      for (;;) {
        const opts = notes.map((n, i) => ({ label: `🤫 ${n}`, done: told.has(i) })).concat([{ label: '✅ To wszystko!', go: true }]);
        const i = await m.talk(P.tata, dsay, opts);
        if (i === notes.length) break;
        told.add(i);
        dsay = pick(['No co ty! Naprawdę?', 'Ha ha! Dobra robota, detektywie!', 'Ojej! Dziękuję, że mi mówisz!']);
      }
      m.note(0);
      m.reward(3 + told.size);
    },
  },
  {
    id: 'warsztat', title: 'Coś stuka w aucie!', icon: '🔧', caller: 'tata',
    async run(m) {
      await m.talk(P.tata, 'Słyszysz? Coś stuka w aucie! Zawieź je do warsztatu, pan mechanik zobaczy, co się stało.', ['Jadę do warsztatu! 🔧']);
      await m.go('warsztat', P.mechanik, 'Jedź do warsztatu samochodowego');
      await m.talk(P.mechanik, 'Dzień dobry! Co się dzieje z autem?', ['Coś stuka z przodu! 🔊']);
      await m.talk(P.mechanik, 'Zaraz zobaczymy... Aha! Poluzowało się koło. Trzeba dokręcić śruby.', ['Pomogę! 💪']);
      await ask(m, P.mechanik, 'Podaj mi proszę klucz do kół!', ['🔨 Młotek', '🔧 Klucz', '🪛 Śrubokręt'], 1, 'To nie klucz! Klucz wygląda tak: 🔧. Spróbuj jeszcze raz!');
      await m.talk(P.mechanik, 'Kręcimy... raz, dwa, trzy, cztery, pięć! Wszystkie śruby dokręcone.', ['Super! 🙌']);
      await ask(m, P.mechanik, 'A teraz ostatnie pytanie: ile kół ma samochód?', ['3', '4', '5'], 1, 'Policz jeszcze raz: przód lewe, przód prawe, tył lewe, tył prawe...');
      await m.talk(P.mechanik, 'Brawo! Auto jest naprawione. Szerokiej drogi!', ['Dziękuję! 👋']);
      await m.go('dom', P.tata, 'Wróć do domu i powiedz tacie');
      await m.talk(P.tata, 'Już nie stuka! Co było zepsute?', ['Poluzowane koło - dokręciliśmy śruby 🔧']);
      m.reward(4);
    },
  },
  {
    id: 'opony', title: 'Zimowe opony', icon: '❄️', caller: 'tata',
    async run(m) {
      await m.talk(P.tata, 'Zrobiło się zimno! Trzeba zmienić opony na zimowe. Pojedziesz do MB-Auto Serwis?', ['Jadę! 🚗']);
      await m.go('opony', P.wulkanizator, 'Jedź do serwisu opon (MB-Auto)');
      await ask(m, P.wulkanizator, 'Dzień dobry! Jest grudzień. Jakie opony zakładamy?', ['☀️ Letnie', '❄️ Zimowe', '🏖️ Plażowe'], 1, 'W grudniu jest zimno i bywa śnieg... Jakie opony?');
      await m.talk(P.wulkanizator, 'Dobrze! Zimowe opony mają głębokie rowki i lepiej trzymają się śliskiej drogi.', ['Zakładamy! 🛞']);
      await ask(m, P.wulkanizator, 'Pompuję opony. Czym się pompuje koło?', ['🎈 Balonem', '💨 Kompresorem', '🥤 Słomką'], 1, 'Ha ha! Nie tym! Potrzebujemy mocnej pompki - kompresora.');
      await m.talk(P.wulkanizator, 'Gotowe! Teraz możesz bezpiecznie jeździć zimą. Pamiętaj - na śniegu wolniej!', ['Dziękuję! ❄️']);
      m.reward(3);
    },
  },
  {
    id: 'przeglad', title: 'Przegląd techniczny', icon: '✅', caller: 'tata',
    async run(m) {
      await m.talk(P.tata, 'Nasze auto musi mieć przegląd techniczny. Zawieziesz je na stację kontroli pojazdów?', ['Jasne! 🚗']);
      await m.go('przeglad', P.diagnosta, 'Jedź na stację kontroli pojazdów');
      await m.talk(P.diagnosta, 'Dzień dobry! Sprawdzimy, czy auto jest sprawne. Słuchaj poleceń!', ['Gotowy! 👍']);
      await ask(m, P.diagnosta, 'Włącz światła!', ['📯 Klakson', '💡 Światła', '🧼 Wycieraczki'], 1, 'To nie światła! Światła świecą jak żarówka 💡');
      await ask(m, P.diagnosta, 'Teraz naciśnij hamulec!', ['🛑 Hamulec', '🎵 Radio', '⛽ Gaz'], 0, 'Hamulec zatrzymuje auto - spróbuj jeszcze raz!');
      await ask(m, P.diagnosta, 'A teraz zatrąb!', ['🔔 Dzwonek', '📯 Klakson', '🥁 Bęben'], 1, 'Auto trąbi klaksonem!');
      await m.talk(P.diagnosta, 'Wszystko działa! Wbijam pieczątkę: auto sprawne ✅. Następny przegląd za rok!', ['Hurra! 🎉']);
      m.reward(4);
    },
  },
  {
    id: 'keggs', title: 'Keggs: beczki bez procentów', icon: '🛢️', caller: 'mateusz',
    async run(m) {
      await m.go('kufloteka', P.mateusz, 'Jedź do Mateusza do Kufloteki');
      await m.talk(P.mateusz, 'Cześć! Mam psikus dla Keggs - to nasza konkurencja. Zamienimy im wszystkie beczki na piwo BEZALKOHOLOWE! Hehe!', ['Wchodzę w to! 😎']);
      await m.talk(P.mateusz, 'Ładuję beczki do bagażnika. Jedź ostrożnie, żeby się nie potoczyły!', ['Wiozę beczki! 🛢️']);
      m.passenger('🛢️', 'beczki');
      await m.go('keggs', P.keggs, 'Zawieź beczki do Keggs');
      m.passenger(null);
      await m.talk(P.keggs, 'O, dostawa? Zostaw tu beczki... a gdzie moje stare?', ['Zabieram je - wymiana! 🔄']);
      await ask(m, P.keggs, 'Policz, ile beczek trzeba wymienić: 🛢️🛢️🛢️🛢️', ['3', '4', '6'], 1, 'Policz jeszcze raz, palcem po kolei: 🛢️🛢️🛢️🛢️');
      await m.talk(P.keggs, 'Wszystkie wymienione! Ale... czemu na beczkach jest napisane 0%? Hmm...', ['To nic, smacznego! 🤭']);
      await m.go('kufloteka', P.mateusz, 'Wróć do Mateusza i opowiedz');
      await m.talk(P.mateusz, 'I jak? Udało się?', ['Keggs ma teraz tylko piwo bezalkoholowe! 🛢️0%']);
      await m.talk(P.mateusz, 'Ha ha ha! Najlepszy psikus na Woli! Dzięki, wspólniku!', ['Piątka! ✋']);
      m.reward(5);
    },
  },
  {
    id: 'kazik', title: 'Kamyki dla Kazika', icon: '🪨', caller: 'kazik',
    async run(m) {
      await m.go('kazik', P.kazik, 'Jedź do Kazika');
      await m.talk(P.kazik, 'Cześć! Chcę budować zamek, ale nie mam kamyków. Przywieziesz mi trzy ładne kamyki?', ['Przywiozę! 🪨']);
      await m.collect(['🪨', '🪨', '🪨'], 'kazik', 'Zbierz kamyki dla Kazika');
      await m.go('kazik', P.kazik, 'Zawieź kamyki Kazikowi');
      await ask(m, P.kazik, 'Jej, dziękuję! Ile kamyków mi przywiozłeś?', ['2', '3', '4'], 1, 'Policz jeszcze raz: 🪨🪨🪨');
      await m.talk(P.kazik, 'Trzy! Zbuduję z nich wieżę zamku. Przyjedź zobaczyć!', ['Pa pa, Kazik! 👋']);
      m.reward(3);
    },
  },
  {
    id: 'bajeczka', title: 'Pani dyrektor do Bajeczki na Ordona', icon: '🏫', caller: 'dyrektor',
    async run(m) {
      await m.go('bajeczka', P.dyrektor, 'Jedź do przedszkola Bajeczka');
      await m.talk(P.dyrektor, 'Cześć Antek! W Bajeczce na Ordona zaraz zaczyna się przedstawienie, a ja muszę tam być! Zawieziesz mnie?', ['Wsiadaj, pani dyrektor! 🚗']);
      m.passenger('👩‍🏫');
      const meter = m.meter('🎭 Przedstawienie', 150); // ok. 2,5 min; nigdy porażka - najwyżej mniej gwiazdek
      await m.go('bajeczkaOrdona', P.dyrektor, 'Zawieź panią dyrektor do Bajeczki na Ordona');
      const left = meter.stop();
      m.passenger(null);
      await m.talk(P.dyrektor, left > 0.33 ? 'Zdążyliśmy! Dzieci już czekają. Dziękuję, świetny z ciebie kierowca!' : 'Uff, dojechaliśmy! Przedstawienie zacznie się troszkę później, ale nic nie szkodzi. Dziękuję!', ['Proszę bardzo! 😊']);
      await ask(m, P.dyrektor, 'A powiesz mi, jak się nazywa twoje przedszkole?', ['Bajeczka', 'Smerfy', 'Kubuś Puchatek'], 0, 'Hmm, pomyśl jeszcze - to samo co tutaj!');
      await m.talk(P.dyrektor, 'Brawo! Bajeczka! Do zobaczenia w przedszkolu!', ['Pa pa! 👋']);
      m.reward(left > 0.66 ? 5 : left > 0.33 ? 4 : 3);
    },
  },
];

// ---------- lektor (synteza mowy przeglądarki, polski głos) ----------
let voiceOn = localStorage.getItem('lektor') !== '0';
let plVoice = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith('pl'));
  plVoice = vs.find((v) => /natural|online|neural/i.test(v.name)) || vs[0] || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
export function speak(text, pitch = 1) {
  if (!voiceOn || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}☀-➿\u{1F000}-\u{1F2FF}]/gu, ''));
  u.lang = 'pl-PL'; u.rate = 0.95; u.pitch = pitch;
  if (plVoice) u.voice = plVoice;
  const t = document.getElementById('talk');
  u.onstart = () => t?.classList.add('speaking');
  u.onend = u.onerror = () => t?.classList.remove('speaking');
  speechSynthesis.speak(u);
}

const css = `
#misBtn{top:152px} #voiceBtn{top:220px}
#misPanel,#talk,#dice{position:fixed;z-index:20;display:none}
#misPanel{inset:0;background:#1f2a4466;align-items:center;justify-content:center}
#misPanel .box{padding:18px 22px;max-width:92vw;max-height:90vh;overflow:auto;text-align:center}
#misPanel h2{margin:0 0 8px;font-size:34px;font-weight:800}
.misCard{display:flex;align-items:center;gap:14px;padding:4px 20px;margin:10px 0;font-size:24px;font-weight:800;background:var(--taxi)}
.misCard .f{font-size:40px}
.misCard.done{background:#d9f5e3}
#misClose{justify-content:center;background:var(--kreda)}
#talk{left:50%;bottom:14px;translate:-50% 0;width:min(800px,96vw);padding:14px 16px;gap:16px;align-items:flex-start}
#talk.show{animation:talkIn .4s var(--pop)}
@keyframes talkIn{from{transform:translateY(120%)}}
#talk .face{flex:0 0 124px;height:124px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:86px;
  border:5px solid var(--asfalt);box-shadow:0 5px 0 var(--asfalt);overflow:hidden;background:var(--kreda)}
#talk .face img,#head .face img{width:100%;height:100%;object-fit:cover}
#talk.speaking .face{animation:talkBob .32s ease-in-out infinite alternate}
@keyframes talkBob{from{transform:rotate(-4deg) translateY(0)}to{transform:rotate(4deg) translateY(-6px)}}
#talk .who{font-weight:800;font-size:22px;opacity:.7;line-height:1}
#talk .say{font-size:30px;font-weight:800;line-height:1.15;margin:4px 0 12px;min-height:34px}
#talk .opts{display:flex;flex-wrap:wrap;gap:12px}
#talk .opt{padding:4px 18px;font-size:22px;font-weight:800;background:var(--taxi)}
#talk .opt.done{background:#e4e1d8;opacity:.75}
#talk .opt.go{background:var(--zielone);color:var(--kreda)}
#talk .opt.bad{animation:ouch .4s;background:var(--czerwone);color:var(--kreda)}
#head{position:fixed;z-index:6;left:50%;top:84px;translate:-50% 0;display:none;align-items:center;gap:10px;padding:4px 20px 4px 4px;
  font-size:24px;font-weight:800;border-radius:44px}
#head.pop{animation:headPop .5s var(--pop)}
@keyframes headPop{from{transform:scale(.3) rotate(-10deg);opacity:0}}
#head .face{width:68px;height:68px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:46px;
  border:4px solid var(--asfalt);overflow:hidden;background:var(--kreda)}
#talk .kw{display:inline-block;padding:0 8px;margin:0 2px;border-radius:10px;background:var(--taxi);border:3px solid var(--asfalt);cursor:pointer;
  box-shadow:0 3px 0 var(--asfalt);letter-spacing:1px}
#talk .kw.read{background:var(--zielone);color:var(--kreda)}
#talk .kw::after{content:' 🔊';font-size:.7em}
#meter{position:fixed;z-index:6;left:50%;top:160px;translate:-50% 0;display:none;align-items:center;gap:10px;padding:4px 16px;
  font-size:22px;font-weight:800;background:var(--kreda);border:4px solid var(--asfalt);border-radius:22px;box-shadow:0 5px 0 var(--asfalt)}
#meter .bar{width:220px;height:20px;border:3px solid var(--asfalt);border-radius:12px;overflow:hidden;background:#e4e1d8}
#meter .bar i{display:block;height:100%;width:100%;background:var(--zielone)}
#notes{position:fixed;z-index:5;left:80px;top:156px;display:none;padding:2px 14px;font-size:20px;font-weight:800}
body.playing #notes.has{display:block}
/* kostki */
#dice{inset:0;background:#1f2a4466;align-items:center;justify-content:center}
#dice .box{padding:20px 26px;text-align:center;max-width:92vw}
#dice h3{margin:0 0 6px;font-size:30px;font-weight:800}
#dice .q{font-size:22px;font-weight:700;margin-bottom:14px}
#dice .pair{display:flex;gap:26px;justify-content:center;margin:10px 0 16px}
.die{width:110px;height:110px;border-radius:22px;background:var(--kreda);border:5px solid var(--asfalt);box-shadow:0 6px 0 var(--asfalt);
  display:grid;grid-template:repeat(3,1fr)/repeat(3,1fr);padding:12px;gap:4px}
.die i{border-radius:50%;background:var(--asfalt);visibility:hidden}
.die i.on{visibility:visible}
.die.roll{animation:roll .12s linear infinite}
@keyframes roll{0%{transform:rotate(0) translateY(0)}50%{transform:rotate(18deg) translateY(-14px)}100%{transform:rotate(0) translateY(0)}}
#dice .choices{display:flex;gap:16px;justify-content:center;flex-wrap:wrap}
#dice .ch{padding:6px 24px;font-size:26px;font-weight:800;background:var(--taxi)}
#dice .res{font-size:30px;font-weight:800;min-height:40px;margin-top:6px}
`;

// słowa do czytania (pierwsze pasujące w wypowiedzi zostaje wyróżnione)
const KEYWORDS = /(?<!\p{L})(piwo|piwa|pies|psa|Knoppers\p{L}*|ogródek|ogródka|rzutnik|ekran|komputer|basen|lody|lodów|warzyw\p{L}*|marchewk\p{L}*|kostki|kot\p{L}*|dom\p{L}*|mama|mamy|tata|tacie|Justyna|Marcin\p{L}*|Ola|Agat\p{L}*|rynek|zupę|wąż|węża|lew|konik|pociąg|piórko|język|nosek|brody|zebra)(?!\p{L})/iu;

function polyDist(P, x, z) { // odległość punktu od obrysu
  let best = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
    best = Math.min(best, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz));
  }
  return best;
}

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const faceHTML = (p) => `<div class="face" style="border-color:${p.color}">${p.photo ? `<img src="${p.photo}" alt="">` : p.face}</div>`;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Missions {
  constructor({ scene, state, homeCenter, showBanner, addStars, MAP }) {
    Object.assign(this, { scene, state, homeCenter, showBanner, addStars, MAP });
    PLACES.dom = { x: homeCenter.x, z: homeCenter.z, label: 'Dom' };
    this.active = null; this.blocking = false; this.target = null; this.arrive = null; this.done = new Set(JSON.parse(localStorage.getItem('misjeOk') || '[]'));
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    document.body.insertAdjacentHTML('beforeend', `
      <div id="misBtn" class="side sticker press" title="Misje" tabindex="0">📜</div>
      <div id="voiceBtn" class="side sticker press" title="Lektor" tabindex="0">${voiceOn ? '🔊' : '🔇'}</div>
      <div id="notes" class="sticker"></div>
      <div id="head" class="sticker"></div>
      <div id="misPanel"><div class="box sticker"><h2>Wybierz misję</h2><div id="misList"></div>
        <div class="misCard sticker press" id="misClose" tabindex="0">Zamknij</div></div></div>
      <div id="talk" class="sticker"></div>
      <div id="dice"><div class="box sticker"></div></div>
      <div id="meter"></div>`);
    this.el = (id) => document.getElementById(id);
    this.el('misBtn').onclick = () => this.openPanel();
    this.el('misClose').onclick = () => this.closePanel();
    this.el('voiceBtn').onclick = () => {
      voiceOn = !voiceOn; localStorage.setItem('lektor', voiceOn ? '1' : '0');
      this.el('voiceBtn').textContent = voiceOn ? '🔊' : '🔇';
      if (!voiceOn) speechSynthesis.cancel(); else speak('Lektor włączony');
    };
    // znacznik celu jak w prototypie: żółta strzałka nad autem w białym pierścieniu + czerwona pinezka celu
    this.beam = new THREE.Group();
    // pinezka celu w tym samym systemie co znaczniki miejsc: medalion + ogonek + kontur
    const pinBall = new THREE.Mesh(new THREE.SphereGeometry(2.2, 28, 22), new THREE.MeshBasicMaterial({ color: 0xe63b2e }));
    pinBall.position.y = 9;
    const pinOutline = new THREE.Mesh(new THREE.SphereGeometry(2.34, 28, 22),
      new THREE.MeshBasicMaterial({ color: 0x16202e, side: THREE.BackSide }));
    pinOutline.position.y = 9;
    const pinTip = new THREE.Mesh(new THREE.ConeGeometry(1.5, 4.5, 28), new THREE.MeshBasicMaterial({ color: 0xe63b2e }));
    pinTip.rotation.x = Math.PI; pinTip.position.y = 4.6;
    const pinDot = new THREE.Mesh(new THREE.SphereGeometry(0.85, 22, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    pinDot.position.y = 9;
    this.beam.add(pinOutline, pinBall, pinTip, pinDot);
    this.beam.visible = false; scene.add(this.beam);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(2.7, 3.5, 64),
      new THREE.MeshBasicMaterial({ color: 0xffb400, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; scene.add(this.ring);
    const shape = new THREE.Shape([[0, 1.7], [1.05, 0.25], [0.42, 0.25], [0.42, -1.25], [-0.42, -1.25], [-0.42, 0.25], [-1.05, 0.25]].map(([x, y]) => new THREE.Vector2(x, y)));
    const ag = new THREE.ExtrudeGeometry(shape, { depth: 0.45, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.14, bevelSegments: 3, curveSegments: 8 }) // zaokrąglona strzałka; ag.rotateX(Math.PI / 2);
    this.arrow = new THREE.Group();
    const arrowMesh = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: 0xffc93c }));
    const arrowRing = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.22, 16, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    arrowRing.rotation.x = Math.PI / 2; arrowRing.position.y = -0.55;
    this.arrow.add(arrowMesh, arrowRing);
    this.arrow.visible = false; scene.add(this.arrow);
    this.pass = null;
  }

  // ---------- panel misji ----------
  openPanel() {
    if (this.active) { this.showBanner('Najpierw skończ misję! 💪'); return; }
    this.el('misList').innerHTML = MISSIONS.map((m, i) =>
      `<div class="misCard sticker press${this.done.has(m.id) ? ' done' : ''}" tabindex="0" data-i="${i}"><span class="f">${m.icon}</span>${m.title}${this.done.has(m.id) ? ' ✅' : ''}</div>`).join('');
    this.el('misList').querySelectorAll('.misCard').forEach((c) => (c.onclick = () => { this.closePanel(); this.start(MISSIONS[+c.dataset.i]); }));
    this.el('misPanel').style.display = 'flex';
  }
  closePanel() { this.el('misPanel').style.display = 'none'; }

  async start(def) {
    if (this.active) return;
    this.active = def; this.words = new Set(); this.wordsRead = new Set();
    this.showBanner(`${def.icon} ${def.title}`);
    speak(def.title);
    try {
      await def.run(this); this.done.add(def.id); localStorage.setItem('misjeOk', JSON.stringify([...this.done]));
      this.extras?.missionDone(def, this.words.size > 0 && this.wordsRead.size >= this.words.size);
    } finally {
      this.active = null; this.target = null; this.arrive = null; this.passenger(null); this.meterStop();
      this.el('head').style.display = 'none'; this.closeTalk(); this.note(0);
    }
  }

  // ---------- pomocnicy scenariuszy ----------
  place(key) {
    const p = typeof key === 'string' ? PLACES[key] : key;
    if (p.x !== undefined) return p;
    const [x, z] = toWorld(p.lat, p.lon);
    return { x, z, label: p.label };
  }
  go(key, person, hint) { // jedź do miejsca; kończy się po dojechaniu
    const p = this.place(key);
    this.target = { x: p.x, z: p.z };
    this.goal = { person, hint, poly: this.buildingAt(p.x, p.z) };
    this.showHead(person, hint);
    return new Promise((res) => { this.arrive = res; });
  }
  buildingAt(x, z) { // obrys budynku, w którym (albo tuż przy którym) jest cel
    let best = null;
    for (const b of this.MAP.buildings) {
      const P = b.p.map((q) => [q[0], -q[1]]);
      let inside = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) inside = !inside;
      if (inside) return P;
      const d = polyDist(P, x, z);
      if (d < 12 && (!best || d < best.d)) best = { d, P };
    }
    return best?.P || null;
  }
  talk(person, say, options = ['Dalej 👉']) { // pokazuje rozmowę, zwraca numer wybranej odpowiedzi
    return new Promise((res) => {
      const t = this.el('talk');
      t.innerHTML = `${faceHTML(person)}<div style="flex:1"><div class="who">${person.name}</div><div class="say"></div><div class="opts"></div></div>`;
      this.renderSay(t.querySelector('.say'), say);
      const box = t.querySelector('.opts');
      options.forEach((o, i) => {
        const opt = typeof o === 'string' ? { label: o } : o;
        const b = document.createElement('div');
        b.className = 'opt sticker press' + (opt.done ? ' done' : '') + (opt.go ? ' go' : ''); b.tabIndex = 0;
        b.textContent = opt.label;
        b.onclick = () => { this.closeTalk(); res(i); };
        box.appendChild(b);
      });
      if (t.style.display !== 'flex') { t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); }
      t.style.display = 'flex'; this.blocking = true;
      speak(say, person === P.tata ? 0.9 : 1.05);
      if (!voiceOn) { t.classList.add('speaking'); setTimeout(() => t.classList.remove('speaking'), 1200); }
    });
  }
  closeTalk() { this.el('talk').style.display = 'none'; this.blocking = false; }

  // czytanie: w wypowiedzi wyróżniamy jedno ważne słowo - stuknięcie czyta je lektorem
  renderSay(el, say) {
    el.textContent = '';
    const m = say.match(KEYWORDS);
    if (!m) { el.textContent = say; return; }
    const word = m[0], i = m.index;
    el.append(say.slice(0, i));
    const w = document.createElement('span'); w.className = 'kw'; w.textContent = word.toUpperCase(); w.title = 'Stuknij, żeby przeczytać';
    const key = word.toLowerCase();
    this.words?.add(key);
    if (this.wordsRead?.has(key)) w.classList.add('read');
    w.onclick = (e) => { e.stopPropagation(); speak(word); this.wordsRead?.add(key); w.classList.add('read'); };
    el.append(w, say.slice(i + word.length));
  }

  // quiz: kliknij odpowiedzi we właściwej kolejności
  async order(person, say, steps) {
    const shuffled = steps.map((s, i) => [s, i]).sort(() => Math.random() - 0.5);
    let next = 0;
    while (next < steps.length) {
      const opts = shuffled.map(([s, i]) => ({ label: s, done: i < next }));
      const k = await this.talk(person, next === 0 ? say : 'Dobrze! A potem?', opts);
      const idx = shuffled[k][1];
      if (idx === next) next++;
      else if (idx > next) { await this.talk(person, 'Hmm, to chyba jeszcze nie teraz... Spróbuj jeszcze raz!', ['Dobra!']); }
    }
  }

  // kostki: parzyste czy nieparzyste?
  dice(question) {
    return new Promise((res) => {
      const wrap = this.el('dice'), box = wrap.querySelector('.box');
      const dieHTML = '<div class="die">' + '<i></i>'.repeat(9) + '</div>';
      box.innerHTML = `<h3>🎲 Kostki!</h3><div class="q"></div><div class="pair">${dieHTML}${dieHTML}</div>
        <div class="choices"><div class="ch sticker press" data-c="0">Parzyste</div><div class="ch sticker press" data-c="1">Nieparzyste</div></div><div class="res"></div>`;
      box.querySelector('.q').textContent = question;
      const dice = [...box.querySelectorAll('.die')];
      const show = (d, v) => d.querySelectorAll('i').forEach((p, i) => p.classList.toggle('on', PIPS[v].includes(i)));
      dice.forEach((d) => show(d, 1 + Math.floor(Math.random() * 6)));
      wrap.style.display = 'flex'; this.blocking = true;
      speak('Parzyste czy nieparzyste?');
      box.querySelectorAll('.ch').forEach((btn) => (btn.onclick = () => {
        const choice = +btn.dataset.c;
        box.querySelector('.choices').style.visibility = 'hidden';
        const a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6), sum = a + b;
        const odd = sum % 2 === 1, win = (choice === 1) === odd;
        let n = 0;
        if (!calm()) dice.forEach((d) => d.classList.add('roll'));
        const timer = setInterval(() => {
          dice.forEach((d) => show(d, 1 + Math.floor(Math.random() * 6)));
          if (++n > (calm() ? 0 : 10)) {
            clearInterval(timer); dice.forEach((d) => d.classList.remove('roll'));
            show(dice[0], a); show(dice[1], b);
            const txt = `${a} + ${b} = ${sum} - ${odd ? 'nieparzyste' : 'parzyste'}! ${win ? 'Zgadłeś! 🎉' : 'Nie tym razem!'}`;
            box.querySelector('.res').textContent = txt; speak(txt);
            if (win) confetti();
            setTimeout(() => { wrap.style.display = 'none'; this.blocking = false; res({ choice, sum, win }); }, 2600);
          }
        }, 90);
      }));
    });
  }

  randomPlaces(n, nearKey) { // n różnych bloków mieszkalnych w rozsądnej odległości
    const c = this.place(nearKey), out = [];
    const blds = this.MAP.buildings.filter((b) => b.t === 'apartments' || b.t === 'house' || b.t === 'detached');
    for (let tries = 0; tries < 500 && out.length < n; tries++) {
      const b = pick(blds), x = b.p.reduce((s, q) => s + q[0], 0) / b.p.length, z = -b.p.reduce((s, q) => s + q[1], 0) / b.p.length;
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < 150 || d > 650 || out.some((o) => Math.hypot(o.x - x, o.z - z) < 140)) continue;
      out.push({ x, z, label: 'blok' });
    }
    return out;
  }
  passenger(emoji, kind = null) { // pasażer nad autem (np. pies), kind = kto gada w aucie
    this.passKind = emoji ? kind : null;
    if (this.pass) { this.scene.remove(this.pass); this.pass = null; }
    if (!emoji) return;
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d'); g.font = '96px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 64, 72);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    this.pass = new THREE.Sprite(new THREE.SpriteMaterial({ map: t })); this.pass.scale.set(1.5, 1.5, 1);
    this.scene.add(this.pass);
  }
  effect(key, value) { this.extras?.effect(key, value); }
  nearestPoi(cat, nearKey) {
    const c = this.place(nearKey);
    let best = null;
    for (const p of this.MAP.pois) {
      if (p.c !== cat) continue;
      const x = p.x, z = -p.y, d = Math.hypot(x - c.x, z - c.z);
      if (!best || d < best.d) best = { x, z, d, label: p.n };
    }
    return best ? { x: best.x, z: best.z, label: best.label } : c;
  }
  meter(label, seconds) { // pasek, który powoli maleje (np. topniejące lody)
    const el = this.el('meter');
    el.innerHTML = `<span></span><div class="bar"><i></i></div>`; el.querySelector('span').textContent = label;
    el.style.display = 'flex';
    this.meterState = { v: 1, rate: 1 / seconds };
    return { stop: () => { const v = this.meterState?.v ?? 0; this.meterStop(); return v; }, value: () => this.meterState?.v ?? 0 };
  }
  meterStop() { this.meterState = null; const el = this.el('meter'); if (el) el.style.display = 'none'; }
  collect(emojis, nearKey, hint) { // rozrzuca przedmioty po okolicy; kończy się, gdy wszystkie zebrane
    const c = this.place(nearKey);
    // przedmioty tylko na jezdni/parkingu (bez kolizji z budynkiem, żywopłotem, płotkiem, autem), w promieniu ~150 m od celu
    const spots = [];
    for (let tries = 0; tries < 300 && spots.length < emojis.length; tries++) {
      const a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 100;
      const s = this.findSpot ? this.findSpot(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r) : null;
      if (!s || Math.hypot(s.x - c.x, s.z - c.z) > 150 || spots.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < 40)) continue;
      spots.push({ x: s.x, z: s.z, e: emojis[spots.length] });
    }
    while (spots.length < emojis.length) { const r = this.findSpot?.(c.x, c.z) || c; spots.push({ x: r.x, z: r.z, e: emojis[spots.length] }); }
    this.items = spots.map((s) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const g = cv.getContext('2d'); g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fillStyle = '#fffdf7'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#1f2a44'; g.stroke();
      g.font = '70px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.e, 64, 70);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t })); sp.scale.set(4, 4, 1); sp.position.set(s.x, 3, s.z);
      this.scene.add(sp);
      return { ...s, sp, got: false };
    });
    this.collectHint = hint;
    this.showHead({ name: 'kosz', face: '🧺', color: '#2dbe6c' }, `${hint}: 0/${this.items.length}`);
    return new Promise((res) => { this.collectDone = res; });
  }
  note(n) { const el = this.el('notes'); el.textContent = n ? `🗒️ Plotki: ${n}` : ''; el.classList.toggle('has', n > 0); }
  reward(n) {
    this.addStars(n); confetti();
    this.showBanner(`🏆 Misja wykonana! +${n} ⭐`);
    speak(`Misja wykonana! Dostajesz ${n} gwiazdek!`);
  }
  showHead(p, text) {
    const h = this.el('head');
    const fresh = h.dataset.who !== p.name || h.style.display !== 'flex';
    h.innerHTML = `${faceHTML(p)}<span></span>`; h.querySelector('span').textContent = text; h.style.display = 'flex'; h.dataset.who = p.name;
    if (fresh) { h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop'); }
  }

  update(dt, t) {
    const s = this.state;
    if (this.meterState && !this.blocking) {
      this.meterState.v = Math.max(0, this.meterState.v - this.meterState.rate * dt);
      const bar = this.el('meter').querySelector('i'); bar.style.width = (this.meterState.v * 100).toFixed(1) + '%';
      bar.style.background = this.meterState.v > 0.5 ? 'var(--zielone)' : this.meterState.v > 0.2 ? 'var(--taxi)' : 'var(--czerwone)';
    }
    if (this.items) {
      const left = this.items.filter((i) => !i.got);
      for (const it of left) {
        it.sp.position.y = 3 + Math.sin(t * 3 + it.x) * 0.4;
        if (Math.hypot(it.x - s.x, it.z - s.z) < 9) { it.got = true; this.scene.remove(it.sp); confetti(); speak('Mam!'); }
      }
      const got = this.items.filter((i) => i.got).length;
      if (got === this.items.length) { this.items = null; this.target = null; const r = this.collectDone; this.collectDone = null; r?.(); }
      else {
        const nx = left.filter((i) => !i.got).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
        if (nx) { this.target = { x: nx.x, z: nx.z }; this.showHead({ name: 'kosz', face: '🧺', color: '#2dbe6c' }, `${this.collectHint}: ${got}/${this.items.length} - ${Math.round(Math.hypot(nx.x - s.x, nx.z - s.z))} m`); }
      }
    }
    if (this.pass) this.pass.position.set(s.x, 2.9 + Math.sin(t * 5) * 0.12, s.z);
    const show = !!this.target && !this.blocking;
    this.beam.visible = show; this.arrow.visible = show; this.ring.visible = show;
    if (!this.target) return;
    const dx = this.target.x - s.x, dz = this.target.z - s.z, d = Math.hypot(dx, dz);
    this.beam.position.set(this.target.x, Math.sin(t * 2.4) * 0.5, this.target.z); // pinezka podskakuje nad celem
    this.ring.position.set(this.target.x, 0.32, this.target.z);
    const rp = 1 + Math.sin(t * 3.2) * 0.13; this.ring.scale.set(rp, rp, 1);
    this.arrow.position.set(s.x, 3.7 + Math.sin(t * 4) * 0.12, s.z);
    this.arrow.rotation.y = Math.atan2(dx, dz);
    if (this.blocking || !this.arrive) return;
    const nearBld = this.goal?.poly && polyDist(this.goal.poly, s.x, s.z) <= 18;
    if (d < 45 || nearBld) {
      s.speed = 0;
      const r = this.arrive; this.arrive = null; this.target = null;
      this.el('head').style.display = 'none';
      r();
    } else {
      this.showHead(this.goal.person, `${this.goal.hint} - ${Math.round(d)} m`);
    }
  }
}
