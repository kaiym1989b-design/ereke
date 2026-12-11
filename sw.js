/* EREKE M&D service worker.
   1) Қосымшаны телефонға орнатуға мүмкіндік береді (PWA).
   2) Интернет үзілсе де дүкен ашылады: беттер мен суреттер кэштен алынады.
   Ережелер:
   - HTML, JS, манифест — «желі бірінші»: интернет болса әрқашан жаңа нұсқа, жоқ болса кэш.
   - Суреттер мен қаріптер — «кэш бірінші»: бір рет жүктелсе, келесіде лезде ашылады.
   - Supabase (тапсырыстар, бағалар) және PostHog кэштелмейді: олар әрқашан тікелей желіден.
   - /erke-pay/ және /3d/ бөлімдерін ұстамаймыз: олардың өз жүйесі бар. */
const VERSION = 'ereke-v1';
const SHELL = VERSION + '-shell';
const MEDIA = 'ereke-media'; // суреттер нұсқа ауысқанда өшпейді

const CORE = [
  './', './index.html', './config.js', './data.js', './benefits.js', './pwa.js',
  './manifest.webmanifest', './img/logo.png', './img/welcome.webp',
  './img/icon-180.png', './img/icon-192.png', './img/icon-512.png',
  './img/c/bal.webp', './img/c/damdeuishter.webp', './img/c/kespeler.webp', './img/c/nan.webp',
  './img/c/pryanikter.webp', './img/c/qurt.webp', './img/c/sarymai.webp', './img/c/shailar.webp',
  './img/c/shekildeuik.webp', './img/c/susyndar.webp',
];
// Тауар суреттері (69 дана): орнатқаннан кейін фонда сақталады, интернетсіз де көрінеді
const PRODUCTS_IMG = [
  './img/p/ai-pryanik.webp',
  './img/p/aikulshe.webp',
  './img/p/airan.webp',
  './img/p/alma-kompoty.webp',
  './img/p/anar-shyryny.webp',
  './img/p/aq-shekildeuik.webp',
  './img/p/aralas-kompot.webp',
  './img/p/arpa-talqany.webp',
  './img/p/ashty-qurt.webp',
  './img/p/ashy-burysh.webp',
  './img/p/assam.webp',
  './img/p/bal-pryanik.webp',
  './img/p/bidai-talqany.webp',
  './img/p/boza.webp',
  './img/p/buien-mai.webp',
  './img/p/chak-chak.webp',
  './img/p/din-men.webp',
  './img/p/fanta.webp',
  './img/p/gul-baly.webp',
  './img/p/irimshik.webp',
  './img/p/kilegei.webp',
  './img/p/kok-shai.webp',
  './img/p/kristall.webp',
  './img/p/kunzhitti-bauyrsaq.webp',
  './img/p/lagman-kespesi.webp',
  './img/p/mai-bal.webp',
  './img/p/maily-qurt.webp',
  './img/p/maksi-shai.webp',
  './img/p/mampar.webp',
  './img/p/manty.webp',
  './img/p/orik-kompoty.webp',
  './img/p/qaimaq.webp',
  './img/p/qara-shai.webp',
  './img/p/qara-shekildeuik.webp',
  './img/p/qaraburysh.webp',
  './img/p/qaragai-baly.webp',
  './img/p/qarapaiym-bauyrsaq.webp',
  './img/p/qaryn-mai.webp',
  './img/p/qatpa-nan.webp',
  './img/p/qatyq.webp',
  './img/p/quyrylgan-shekildeuik.webp',
  './img/p/qymyz.webp',
  './img/p/qytai-shekildeuigi.webp',
  './img/p/qytai-sirke-suy.webp',
  './img/p/sanzy.webp',
  './img/p/saumal.webp',
  './img/p/shaiir-baly.webp',
  './img/p/shie-kompoty.webp',
  './img/p/shoshire.webp',
  './img/p/shubat.webp',
  './img/p/somyan.webp',
  './img/p/soya-sousy.webp',
  './img/p/suzbe.webp',
  './img/p/tanqurai-shyryny.webp',
  './img/p/tary-talqany.webp',
  './img/p/tatti-qurt.webp',
  './img/p/tonar-nan.webp',
  './img/p/tushpara.webp',
  './img/p/tuzdy-qurt.webp',
  './img/p/tuzdy-shekildeuik.webp',
  './img/p/ui-kespesi.webp',
  './img/p/zaisan-tarysy.webp',
  './img/p/zhaima.webp',
  './img/p/zhapyraq-shai.webp',
  './img/p/zharma-qurt.webp',
  './img/p/zhemis-shaiy.webp',
  './img/p/zhetisu-tarysy.webp',
  './img/p/zhugeri-talqany.webp',
  './img/p/zigi-zagi.webp',
];
const LIBS = /(^|\.)cdn\.jsdelivr\.net$|^fonts\.(googleapis|gstatic)\.com$/;

self.addEventListener('install', (e) => {
  // Бір файл жүктелмесе де, орнату тоқтамасын
  e.waitUntil(caches.open(SHELL).then((c) => Promise.allSettled(CORE.map((u) => c.add(u)))));
  // Суреттер орнатуды кідіртпейді: фонда бір-бірлеп жүктеледі
  caches.open(MEDIA).then(async (c) => { for (const u of PRODUCTS_IMG) { if (!(await c.match(u))) await c.add(u).catch(() => {}) } });
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ereke-') && k !== SHELL && k !== MEDIA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// pwa.js «Жаңарту» батырмасын басқанда жаңа нұсқаны бірден қосады
self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    if (req.mode === 'navigate') return (await cache.match('./index.html')) || (await cache.match('./'));
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(MEDIA);
  const hit = (await cache.match(req)) || (await caches.match(req));
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    cache.put(req, res.clone());
    trim(cache, 300);
  }
  return res;
}

async function trim(cache, max) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;

  if (own) {
    if (url.pathname.startsWith('/erke-pay/') || url.pathname.startsWith('/3d/')) return;
    const media = req.destination === 'image' || req.destination === 'font' || /\.(webp|png|jpe?g|svg|woff2?)$/i.test(url.pathname);
    e.respondWith(media ? cacheFirst(req) : networkFirst(req));
    return;
  }
  if (LIBS.test(url.hostname)) {
    // Supabase кітапханасы мен Google қаріптері: сақталған нұсқа, болмаса желі
    e.respondWith(url.hostname.startsWith('fonts.gstatic') || url.hostname.endsWith('jsdelivr.net') ? cacheFirst(req) : networkFirst(req));
  }
  // Қалғаны (Supabase API, PostHog) — SW араласпайды
});
