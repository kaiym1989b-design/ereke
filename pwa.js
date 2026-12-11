/* EREKE M&D — PWA: телефонға орнату, жаңарту, интернетсіз жұмыс.
   index.html-дің негізгі скриптінен кейін жүктеледі (routes, render, toast, LS, go, I соның ішінде). */
(() => {
  let promptEvt = null;          // Android/Chrome-ның «орнату» терезесі
  let waitingSW = null;          // күтіп тұрған жаңа нұсқа
  const track = (ev, p) => { try { window.posthog && posthog.capture(ev, p) } catch (_) {} };

  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inAppBrowser = () => /Instagram|FBAN|FBAV|WhatsApp|Telegram|TikTok|Line\//i.test(navigator.userAgent);

  /* ---------- стильдер ---------- */
  const css = document.createElement('style');
  css.textContent = `
  .pwa-banner{margin:12px 16px 0;padding:14px;border-radius:18px;background:linear-gradient(135deg,#1f5f24,#2E7D32 60%,#3d9a42);color:#fff;display:flex;gap:12px;align-items:center;box-shadow:0 10px 24px -14px rgba(46,125,50,.8)}
  .pwa-banner img{width:46px;height:46px;border-radius:12px;background:#fff;flex:none}
  .pwa-banner .t{flex:1;min-width:0}.pwa-banner b{display:block;font-size:15px}.pwa-banner small{font-size:12.5px;opacity:.85;line-height:1.35;display:block}
  .pwa-banner .in{background:#fff;color:#1f5f24;font-weight:700;font-size:13.5px;padding:9px 14px;border-radius:12px;flex:none}
  .pwa-banner .x{color:#fff;opacity:.7;font-size:20px;width:28px;height:28px;flex:none;line-height:1}
  .pwa-sheet{position:fixed;inset:0;z-index:200;display:flex;align-items:flex-end;justify-content:center;background:rgba(10,20,10,.45);animation:pwaF .2s}
  .pwa-sheet>div{background:#fff;color:#111827;width:min(520px,100%);border-radius:22px 22px 0 0;padding:22px 20px calc(22px + env(safe-area-inset-bottom));animation:pwaU .3s cubic-bezier(.2,.8,.2,1)}
  .pwa-sheet h3{font-size:19px;margin:0 0 4px}.pwa-sheet p{color:#6B7280;font-size:14px;margin:0 0 14px;line-height:1.45}
  .pwa-sheet ol{margin:0 0 16px;padding:0;list-style:none;counter-reset:s}
  .pwa-sheet li{counter-increment:s;position:relative;padding:10px 0 10px 38px;min-height:46px;border-bottom:1px solid #eef0ec;font-size:14.5px;line-height:1.45}
  .pwa-sheet li::before{content:counter(s);position:absolute;left:0;top:10px;width:26px;height:26px;border-radius:50%;background:#E8F3E8;color:#2E7D32;font-weight:700;display:grid;place-items:center;font-size:13px}
  .pwa-sheet .ok{width:100%;height:50px;border-radius:14px;background:#2E7D32;color:#fff;font-weight:700;font-size:15px}
  .pwa-ico{display:inline-grid;place-items:center;width:22px;height:22px;border:1.5px solid currentColor;border-radius:5px;vertical-align:-5px;margin:0 2px;font-size:13px}
  .pwa-net{position:fixed;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translate(-50%,-160%);z-index:190;background:#111827;color:#fff;font-size:13px;font-weight:600;padding:9px 16px;border-radius:99px;transition:transform .35s cubic-bezier(.2,.8,.2,1);box-shadow:0 10px 30px -10px rgba(0,0,0,.5);white-space:nowrap}
  .pwa-net.on{transform:translate(-50%,0)}
  .pwa-upd{position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:190;display:flex;gap:10px;align-items:center;background:#111827;color:#fff;font-size:13.5px;padding:8px 8px 8px 16px;border-radius:99px;box-shadow:0 14px 34px -10px rgba(0,0,0,.55)}
  .pwa-upd button{background:#2E7D32;color:#fff;font-weight:700;padding:8px 14px;border-radius:99px;font-size:13px}
  @keyframes pwaF{from{opacity:0}}@keyframes pwaU{from{transform:translateY(100%)}}`;
  document.head.appendChild(css);

  /* ---------- service worker ---------- */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        const watch = (w) => w && w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) { waitingSW = w; showUpdate() }
        });
        if (reg.waiting && navigator.serviceWorker.controller) { waitingSW = reg.waiting; showUpdate() }
        reg.addEventListener('updatefound', () => watch(reg.installing));
        setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000); // жарты сағат сайын жаңа нұсқаны тексереді
      } catch (_) {}
    });
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded && waitingSW) { reloaded = true; location.reload() } });
  }
  function showUpdate() {
    if (document.querySelector('.pwa-upd')) return;
    const d = document.createElement('div');
    d.className = 'pwa-upd';
    d.innerHTML = '<span>EREKE жаңарды</span><button type="button">Жаңарту</button>';
    d.querySelector('button').onclick = () => { waitingSW && waitingSW.postMessage('skip-waiting'); d.remove() };
    document.body.appendChild(d);
  }

  /* ---------- орнату ---------- */
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); promptEvt = e; refresh() });
  addEventListener('appinstalled', () => { promptEvt = null; toast('EREKE телефоныңызға орнатылды'); track('pwa_installed'); refresh() });

  function sheet(html) {
    const s = document.createElement('div');
    s.className = 'pwa-sheet';
    s.innerHTML = `<div role="dialog" aria-modal="true">${html}<button type="button" class="ok">Түсінікті</button></div>`;
    s.addEventListener('click', (e) => { if (e.target === s || e.target.classList.contains('ok')) s.remove() });
    document.body.appendChild(s);
  }

  window.pwaInstall = async function () {
    track('pwa_install_click', { ios: isIOS(), prompt: !!promptEvt });
    if (promptEvt) {
      promptEvt.prompt();
      const r = await promptEvt.userChoice;
      promptEvt = null;
      if (r.outcome !== 'accepted') toast('Кейін Профиль бетінен орнатуға болады');
      refresh();
      return;
    }
    if (inAppBrowser()) {
      sheet(`<h3>Браузерде ашыңыз</h3><p>Сіз сілтемені ${/WhatsApp/i.test(navigator.userAgent) ? 'WhatsApp' : /Telegram/i.test(navigator.userAgent) ? 'Telegram' : 'қосымша'} ішінде ашып тұрсыз. Мұнда орнату мүмкін емес.</p>
      <ol><li>Экранның жоғарғы оң жағындағы <b>⋮</b> немесе <b>…</b> белгісін басыңыз</li><li><b>${isIOS() ? '«Открыть в Safari»' : '«Открыть в браузере» / «Открыть в Chrome»'}</b> таңдаңыз</li><li>Сол жерде қайтадан <b>«Орнату»</b> батырмасын басыңыз</li></ol>`);
      return;
    }
    if (isIOS()) {
      sheet(`<h3>iPhone-ға орнату</h3><p>Apple орнату батырмасын шығармайды, сондықтан 3 қадаммен қосасыз:</p>
      <ol><li>Safari-дің <b>төменгі</b> жағындағы <b>«Бөлісу»</b> белгісін басыңыз <span class="pwa-ico">↑</span> (кейде алдымен <b>…</b> батырмасын басу керек)</li>
      <li>Тізімді төмен сырғытып, <b>«На экран "Домой"»</b> (Add to Home Screen) таңдаңыз</li>
      <li>Оң жақ жоғарыдағы <b>«Добавить»</b> басыңыз. Басты экранда EREKE белгішесі пайда болады</li></ol>`);
      return;
    }
    sheet(`<h3>Телефонға орнату</h3><p>Браузер мәзірі арқылы қосыңыз:</p>
    <ol><li>Chrome-ның <b>жоғарғы оң жағындағы ⋮</b> белгісін басыңыз</li><li><b>«Установить приложение»</b> немесе <b>«Добавить на главный экран»</b> таңдаңыз</li><li><b>«Установить»</b> басыңыз</li></ol>`);
  };

  /* ---------- басты беттегі баннер және профильдегі жол ---------- */
  const DISMISS = 'pwa-dismiss';
  const bannerAllowed = () => !installed() && (Date.now() - (LS.get(DISMISS, 0) || 0)) > 5 * 864e5;
  window.pwaDismiss = () => { LS.set(DISMISS, Date.now()); const b = document.querySelector('.pwa-banner'); b && b.remove(); track('pwa_banner_dismiss') };
  const banner = () => `<div class="pwa-banner"><img src="img/icon-192.png" alt=""><div class="t"><b>EREKE қосымшасы</b><small>Телефонға орнатыңыз: бір басқанда ашылады, интернетсіз де жұмыс істейді</small></div><button type="button" class="in" onclick="pwaInstall()">Орнату</button><button type="button" class="x" aria-label="Жабу" onclick="pwaDismiss()">×</button></div>`;

  const _home = routes.home;
  routes.home = (...a) => {
    const h = _home(...a);
    if (!bannerAllowed()) return h;
    const i = h.indexOf('<div class="banner">');
    return i < 0 ? h : h.slice(0, i) + banner() + h.slice(i);
  };
  const _profile = routes.profile;
  routes.profile = (...a) => {
    const h = _profile(...a);
    const row = installed()
      ? `<div class="pr-row"><span class="ic">📲</span><span>EREKE қосымшасы</span><small style="color:#2E7D32;font-weight:600">Орнатылған</small></div>`
      : `<button class="pr-row" onclick="pwaInstall()"><span class="ic">📲</span><span>Телефонға орнату<small style="display:block;margin-top:2px">Қосымша ретінде, интернетсіз де ашылады</small></span>${I.chev}</button>`;
    return h.replace('<div class="card" style="margin-top:12px">', '<div class="card" style="margin-top:12px">' + row);
  };
  function refresh() {
    const r = (location.hash.replace(/^#\/?/, '') || 'welcome').split('/')[0];
    if (r === 'home' || r === 'profile') render(true);
  }

  /* ---------- интернет жоқ белгісі ---------- */
  const net = document.createElement('div');
  net.className = 'pwa-net';
  net.textContent = 'Интернет жоқ · сақталған нұсқа ашық';
  document.body.appendChild(net);
  const upd = () => net.classList.toggle('on', !navigator.onLine);
  addEventListener('online', () => { upd(); toast('Интернет қайта қосылды') });
  addEventListener('offline', upd);
  upd();

  if (installed()) track('pwa_open_standalone');
  refresh();
})();
