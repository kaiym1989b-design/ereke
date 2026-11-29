/* ERKE PAY-ді қосымша ретінде орнату (телефон / компьютер). Соңғы болып жүктеледі. */
let PWA_EVT=null;
const pwaInstalled=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const pwaIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();PWA_EVT=e;if(typeof soft==='function')soft()});
window.addEventListener('appinstalled',()=>{PWA_EVT=null;toast('ERKE PAY орнатылды');if(typeof soft==='function')soft()});
if('serviceWorker' in navigator&&location.protocol==='https:')window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
async function pwaInstall(){if(PWA_EVT){PWA_EVT.prompt();const r=await PWA_EVT.userChoice;PWA_EVT=null;if(r.outcome!=='accepted')toast('Кейін орнатуға болады');render(true);return}
  const ios=pwaIOS();
  modal(`<h3 style="font-size:18px">ERKE PAY-ді орнату</h3>${ios?`<ol class="sm" style="line-height:1.7;padding-left:20px;margin:0">
    <li>Safari-де <b>«Бөлісу»</b> батырмасын басыңыз (жоғары бағытталған жебесі бар шаршы)</li><li><b>«На экран "Домой"» / «Басты экранға қосу»</b> таңдаңыз</li><li><b>«Добавить»</b> басыңыз</li></ol>`
   :`<ol class="sm" style="line-height:1.7;padding-left:20px;margin:0"><li><b>Android, Chrome:</b> жоғарғы оң жақтағы ⋮ мәзірі → <b>«Установить приложение»</b> / «Добавить на главный экран»</li>
    <li><b>Компьютер, Chrome / Edge:</b> мекенжай жолының оң жағындағы орнату белгішесі (⊕) немесе ⋮ → «Установить ERKE PAY»</li></ol>`}
   <p class="xs mut" style="margin:10px 0 0">Орнатқаннан кейін ERKE PAY басты экранда немесе компьютер мәзірінде жеке қосымша болып ашылады.</p>
   <div class="acts"><button class="btn" onclick="closeModal()">Түсінікті</button></div>`)}
const _routeProfile=routes.profile;
routes.profile=()=>{const h=_routeProfile();const inst=pwaInstalled();
  const row=`<div class="mrow"><span class="ic" style="color:var(--b7)">${ic(I.home,20)}</span><b class="sp" style="font-weight:500">Қосымша ретінде орнату<div class="xs mut" style="font-weight:400">Телефон экранына немесе компьютерге</div></b>${inst?'<span class="xs" style="color:var(--rdy);font-weight:600">Орнатылған</span>':`<button class="btn soft s" onclick="pwaInstall()">Орнату</button>`}</div>`;
  return h.replace('<div class="card"><div class="mrow">','<div class="card">'+row+'<div class="mrow">')};
if(A.loaded)render(true);
