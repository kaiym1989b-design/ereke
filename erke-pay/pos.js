/* ERKE PAY Касса (POS): дүкенде сату, чек, қайтару. index.html-ден кейін жүктеледі. */
(function(){const st=document.createElement('style');st.textContent=`
.pos{display:grid;gap:12px}
@media (min-width:900px){.pos{grid-template-columns:minmax(0,1fr) 360px;align-items:start}.pos-cart{position:sticky;top:16px}}
.pos-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:10px}
.pos-p{background:var(--card);border-radius:16px;padding:8px;display:flex;flex-direction:column;gap:6px;text-align:left;position:relative;border:1.5px solid transparent;min-width:0}
.pos-p.in{border-color:var(--b5)}.pos-p.dim{opacity:.55}.pos-p.out{opacity:.35;cursor:not-allowed}
.pos-p img,.pos-p .thumb{width:100%;height:84px;border-radius:12px;object-fit:cover}
.pos-p b{font-size:13px;font-weight:600;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:32px}
.pos-p .pr{font-weight:800;color:var(--b7);font-size:14px}.pos-p .sk{font-size:11px;color:var(--mut)}
.pos-p .qb{position:absolute;top:6px;right:6px;background:var(--b5);color:#fff;border-radius:12px;min-width:24px;height:24px;display:grid;place-items:center;font-weight:800;font-size:13px;padding:0 6px}
.pos-cart{background:var(--card);border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:10px}
.pos-line{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)}.pos-line:last-of-type{border-bottom:0}
.pos-line .nm{flex:1;min-width:0;font-size:13.5px;font-weight:600}.pos-line .nm small{display:block;color:var(--mut);font-weight:500;font-size:12px}
.qty{display:flex;align-items:center;gap:2px;background:var(--bg);border-radius:10px}.qty button{width:30px;height:30px;font-weight:800;font-size:17px}.qty span{min-width:24px;text-align:center;font-weight:700;font-size:14px}
.pos-tot{display:flex;justify-content:space-between;font-size:20px;font-weight:800}
.pos-quick{display:flex;gap:6px;flex-wrap:wrap}.pos-quick button{flex:1;min-width:64px;height:34px;border-radius:10px;background:var(--bg);font-weight:600;font-size:12.5px}
.pos-bar{position:fixed;left:0;right:0;bottom:calc(env(safe-area-inset-bottom) + 64px);z-index:21;padding:0 12px}
.pos-bar .btn{width:100%;height:56px;border-radius:16px;box-shadow:0 8px 24px rgba(0,0,0,.25);justify-content:space-between}
@media (min-width:900px){.pos-bar{display:none}}
@media (max-width:899px){.pos .pos-cart.side-cart{display:none}.pos{padding-bottom:70px}}
.modal .sheet.big{max-height:92vh;overflow:auto}
#rcpt{display:none}
@media print{body>*:not(#rcpt){display:none!important}#rcpt{display:block!important;width:72mm;font:12px/1.35 monospace;color:#000;background:#fff}
 #rcpt .c{text-align:center}#rcpt .r{display:flex;justify-content:space-between;gap:6px}#rcpt hr{border:0;border-top:1px dashed #000;margin:6px 0}#rcpt .b{font-weight:700;font-size:14px}}
@page{margin:4mm}`;document.head.appendChild(st)})();

const PAYM=['Қолма-қол','Kaspi QR','Карта'];
A.pos=Object.assign({cart:{},q:'',cat:'',pay:'Қолма-қол',paid:'',disc:'',cname:'',cphone:'',more:false},LS.get('pos',{}),{busy:false});
const posSave=()=>LS.set('pos',{cart:A.pos.cart,pay:A.pos.pay});
const posItems=()=>Object.entries(A.pos.cart).map(([id,q])=>({p:A.products.find(x=>x.id===id),q})).filter(x=>x.p&&x.q>0);
const posSub=()=>posItems().reduce((s,x)=>s+x.p.price*x.q,0);
const posDisc=()=>Math.min(parseInt(A.pos.disc,10)||0,posSub());
const posTotal=()=>posSub()-posDisc();
const posCount=()=>posItems().reduce((s,x)=>s+x.q,0);

function posAdd(id,d=1){const p=A.products.find(x=>x.id===id);if(!p)return;const cur=A.pos.cart[id]||0,n=cur+d;
  if(d>0&&p.stock!=null&&n>p.stock){toast(p.stock?`Қоймада тек ${p.stock} дана бар`:'Қоймада қалмады');return}
  if(n<=0)delete A.pos.cart[id];else A.pos.cart[id]=n;posSave();posRefresh()}
function posClear(){A.pos.cart={};A.pos.paid='';A.pos.disc='';A.pos.cname='';A.pos.cphone='';posSave();posRefresh()}
function posRefresh(){if($('.modal .pos-cart')){$('.modal .sheet').innerHTML=posCartHtml(true)}render(true)}

function posTodayStats(){const t=A.orders.filter(o=>o.channel==='POS'&&isToday(o.created_at)&&o.payment_status!=='REFUNDED');const by={};t.forEach(o=>by[o.payment_method]=(by[o.payment_method]||0)+o.total);return {n:t.length,sum:t.reduce((s,o)=>s+o.total,0),by}}

function posCartHtml(inModal){const its=posItems(),sub=posSub(),disc=posDisc(),tot=posTotal(),cash=A.pos.pay==='Қолма-қол',paid=parseInt(A.pos.paid,10)||0;
  const quick=[...new Set([tot,Math.ceil(tot/1000)*1000,Math.ceil(tot/5000)*5000,Math.ceil(tot/10000)*10000,20000])].filter(v=>v>=tot&&v>0).slice(0,4);
  return `<div class="pos-cart ${inModal?'':'side-cart'}"><div class="row"><h3 class="sp" style="margin:0">Чек · ${posCount()} дана</h3>${its.length?`<button class="link sm" onclick="posClear()">Тазалау</button>`:''}${inModal?`<button class="ib" onclick="closeModal()">${ic(I.x,18,2)}</button>`:''}</div>
  ${its.length?`<div>${its.map(({p,q})=>`<div class="pos-line"><div class="nm">${esc(p.name)}<small>${fmt(p.price)}${p.size?' · '+esc(p.size):''}</small></div><div class="qty"><button onclick="posAdd('${p.id}',-1)" aria-label="Азайту">−</button><span>${q}</span><button onclick="posAdd('${p.id}',1)" aria-label="Көбейту">+</button></div><b style="min-width:72px;text-align:right;font-size:13.5px">${fmt(p.price*q)}</b></div>`).join('')}</div>`:`<div class="empty" style="padding:24px 8px"><b>Чек бос</b>Тауарды басып, чекке қосыңыз.</div>`}
  ${its.length?`<div class="hr"></div>
  <div class="kv"><span>Сома</span><span>${fmt(sub)}</span></div>
  <div class="row" style="gap:8px"><span class="sm mut sp">Жеңілдік, ₸</span><input class="inp" style="height:38px;width:110px;text-align:right" inputmode="numeric" value="${esc(A.pos.disc)}" placeholder="0" oninput="this.value=this.value.replace(/\\D/g,'');A.pos.disc=this.value" onchange="posRefresh()"></div>
  <div class="pos-tot"><span>Барлығы</span><span style="color:var(--b7)">${fmt(tot)}</span></div>
  <div class="seg">${PAYM.map(m=>`<button class="${A.pos.pay===m?'on':''}" onclick="A.pos.pay='${m}';posSave();posRefresh()">${m}</button>`).join('')}</div>
  ${cash?`<div class="row" style="gap:8px"><span class="sm mut sp">Клиент берді, ₸</span><input id="pospaid" class="inp" style="height:42px;width:130px;text-align:right;font-weight:700" inputmode="numeric" value="${esc(A.pos.paid)}" placeholder="${tot}" oninput="this.value=this.value.replace(/\\D/g,'');A.pos.paid=this.value;posChange()"></div>
  <div class="pos-quick">${quick.map(v=>`<button onclick="A.pos.paid='${v}';posRefresh()">${v===tot?'Дәл':fmt(v)}</button>`).join('')}</div>
  <div class="kv" id="poschg" style="font-weight:700;font-size:15px">${posChangeTxt()}</div>`:''}
  <button class="link sm" style="align-self:flex-start" onclick="A.pos.more=!A.pos.more;posRefresh()">${A.pos.more?'− Клиентті жасыру':'+ Клиент (міндетті емес, CRM-ге түседі)'}</button>
  ${A.pos.more?`<div class="row" style="gap:8px"><input class="inp sp" style="height:42px" placeholder="Аты" value="${esc(A.pos.cname)}" oninput="A.pos.cname=this.value"><input class="inp sp" style="height:42px" type="tel" placeholder="+7 ..." value="${esc(A.pos.cphone)}" oninput="A.pos.cphone=this.value"></div>`:''}
  <button class="btn w" id="posgo" style="height:56px;font-size:16px" onclick="posCheckout()" ${A.pos.busy?'disabled':''}>${ic(I.check,20,2.4)} Сатуды аяқтау · ${fmt(tot)}</button>`:''}</div>`}
function posChangeTxt(){const tot=posTotal(),paid=parseInt(A.pos.paid,10);if(!paid)return '<span>Қайтарым</span><span>—</span>';
  return paid<tot?`<span style="color:var(--can)">Жетпейді</span><span style="color:var(--can)">${fmt(tot-paid)}</span>`:`<span>Қайтарым</span><span style="color:var(--rdy)">${fmt(paid-tot)}</span>`}
function posChange(){const e=$('#poschg');if(e)e.innerHTML=posChangeTxt()}

routes.pos=()=>{if(!can.pos())return page('pos','Касса',`<div class="card empty"><b>Құқық жоқ</b>Кассаны иесі, менеджер немесе дүкен менеджері қолдана алады.</div>`);
  const cats=[...new Set(A.products.map(p=>p.category).filter(Boolean))];const q=A.pos.q.trim().toLowerCase();
  const list=A.products.filter(p=>(!A.pos.cat||p.category===A.pos.cat)&&(!q||(p.name+' '+(p.category||'')+' '+(p.slug||'')).toLowerCase().includes(q)));
  const t=posTodayStats();
  const grid=`<label class="search">${ic(I.search,18)}<input id="posq" placeholder="Тауар іздеу (Enter — бірінші тауарды қосу)" value="${esc(A.pos.q)}" oninput="A.pos.q=this.value;clearTimeout(window._pq);window._pq=setTimeout(()=>{render(true);const i=$('#posq');i.focus();i.setSelectionRange(i.value.length,i.value.length)},200)" onkeydown="if(event.key==='Enter'){event.preventDefault();posEnter()}"></label>
  <div class="chips"><button class="chip ${!A.pos.cat?'on':''}" onclick="A.pos.cat='';render(true)">Барлығы</button>${cats.map(c=>`<button class="chip ${A.pos.cat===c?'on':''}" data-c="${esc(c)}" onclick="A.pos.cat=this.dataset.c;render(true)">${esc(c)}</button>`).join('')}</div>
  <div class="pos-grid">${list.map(p=>{const inq=A.pos.cart[p.id]||0,out=p.stock===0;return `<button class="pos-p ${inq?'in':''} ${out?'out':!p.is_available?'dim':''}" onclick="${out?"toast('Қоймада қалмады')":`posAdd('${p.id}')`}">${inq?`<span class="qb">${inq}</span>`:''}${p.image_url?`<img src="${esc(p.image_url)}" alt="" loading="lazy">`:`<span class="thumb">${esc(initials(p.name))}</span>`}<b>${esc(p.name)}</b><span class="pr">${fmt(p.price)}</span><span class="sk">${esc(p.size||'')}${p.stock!=null?(p.size?' · ':'')+'қоймада '+p.stock:''}</span></button>`}).join('')||'<div class="card empty" style="grid-column:1/-1"><b>Тауар табылмады</b></div>'}</div>`;
  const head=`<div class="row" style="gap:8px;flex-wrap:wrap"><span class="badge B-READY">${ic(I.cash,14)} Бүгін кассада: ${t.n} чек · ${fmt(t.sum)}</span>${Object.entries(t.by).map(([k,v])=>`<span class="badge" style="background:var(--bg);color:var(--mut)">${esc(k)}: ${fmt(v)}</span>`).join('')}<span class="sp"></span><button class="link sm" onclick="A.filter='ALL';A.period='today';A.q='';go('#/poschecks')">Бүгінгі чектер →</button></div>`;
  const bar=posCount()?`<div class="pos-bar"><button class="btn" onclick="modal('');$('.modal .sheet').classList.add('big');$('.modal .sheet').innerHTML=posCartHtml(true)"><span>${ic(I.card,20)} ${posCount()} дана</span><span>Төлеу · ${fmt(posTotal())}</span></button></div>`:'';
  return page('pos','Касса',`${head}<div class="pos"><div style="display:flex;flex-direction:column;gap:12px;min-width:0">${grid}</div>${posCartHtml(false)}</div>${bar}`)};
function posEnter(){const q=A.pos.q.trim().toLowerCase();if(!q)return;const p=A.products.find(p=>(p.name+' '+(p.slug||'')).toLowerCase().includes(q)&&p.stock!==0);if(!p){toast('Табылмады');return}posAdd(p.id);A.pos.q='';render(true);const i=$('#posq');if(i)i.focus()}

async function posCheckout(){if(A.pos.busy)return;const its=posItems();if(!its.length)return;const tot=posTotal();const cash=A.pos.pay==='Қолма-қол';
  let paid=cash?(parseInt(A.pos.paid,10)||tot):null;if(cash&&paid<tot){toast('Берілген ақша жеткіліксіз');return}
  A.pos.busy=true;const b=$('#posgo');if(b){b.disabled=true;b.textContent='Сақталуда...'}
  const {data,error}=await SB.rpc('pos_sale',{p_store_id:A.store.id,p_items:its.map(x=>({product_id:x.p.id,qty:x.q})),p_payment_method:A.pos.pay,p_paid_amount:paid,p_customer_name:A.pos.cname||null,p_customer_phone:A.pos.cphone||null,p_discount:posDisc()});
  A.pos.busy=false;
  if(error){toast('Қате: '+error.message);if(b){b.disabled=false}posRefresh();return}
  const full=await fetchOrder(data.id);upsertOrder(full||data);await loadProducts();
  if(A.pos.cphone&&typeof loadCRM==='function')loadCRM();
  posClear();closeModal();render(true);posReceipt(full||data,true)}

function posCashierName(o){if(!o.cashier_id)return '—';if(o.cashier_id===A.user?.id)return A.profile?.full_name||A.user.email;
  A.posNames=A.posNames||{};if(A.posNames[o.cashier_id]!==undefined)return A.posNames[o.cashier_id]||'—';
  A.posNames[o.cashier_id]='';SB.from('profiles').select('id,full_name,email').eq('id',o.cashier_id).maybeSingle().then(({data})=>{A.posNames[o.cashier_id]=data?(data.full_name||data.email):'—';soft()});return '...'}

function posReceiptHtml(o){const s=A.store,d=o.delivery_details||{},row=(a,b)=>`<div class="r"><span>${a}</span><span>${b}</span></div>`;
  return `<div class="c b">${esc(s.name)}</div>${s.business_name?`<div class="c">${esc(s.business_name)}</div>`:''}${s.bin?`<div class="c">БСН/ЖСН: ${esc(s.bin)}</div>`:''}${s.address||s.city?`<div class="c">${esc([s.city,s.address].filter(Boolean).join(', '))}</div>`:''}${s.phone?`<div class="c">${esc(s.phone)}</div>`:''}<hr>
  ${row('Чек №',esc(o.order_number))}${row('Уақыты',dmy(o.created_at)+'.'+dt(o.created_at).getFullYear()+' '+hm(o.created_at))}${row('Кассир',esc(posCashierName(o)))}<hr>
  ${(o.order_items||[]).map(i=>`<div>${esc(i.product_name)}</div>${row(i.quantity+' × '+fmt(i.price),fmt(i.subtotal))}`).join('')}<hr>
  ${d.discount?row('Сома',fmt(o.subtotal))+row('Жеңілдік','−'+fmt(d.discount)):''}<div class="r b"><span>БАРЛЫҒЫ</span><span>${fmt(o.total)}</span></div>
  ${row('Төлем',esc(o.payment_method||''))}${o.paid_amount!=null&&o.payment_method==='Қолма-қол'?row('Берілді',fmt(o.paid_amount))+row('Қайтарым',fmt(o.change_amount||0)):''}
  ${o.payment_status==='REFUNDED'?'<hr><div class="c b">ҚАЙТАРЫЛДЫ</div>':''}<hr><div class="c">${o.fiscal_status==='DONE'?'Фискалды чек':'Фискалды емес чек'}</div><div class="c">Рақмет! Қайта келіңіз.</div>`}
function posPrint(id){const o=A.orders.find(x=>x.id===id);if(!o)return;let r=$('#rcpt');if(!r){r=document.createElement('div');r.id='rcpt';document.body.appendChild(r)}r.innerHTML=posReceiptHtml(o);setTimeout(()=>window.print(),50)}
function posReceipt(o,fresh){modal(`<div class="row"><span class="ib" style="background:var(--rdy1);color:var(--rdy)">${ic(I.check,22,2.4)}</span><div class="sp"><b style="font-size:18px">${fresh?'Сату аяқталды':'Чек'} · №${esc(o.order_number)}</b><div class="sm mut">${esc(o.payment_method||'')} · ${fmt(o.total)}</div></div></div>
  ${fresh&&o.change_amount?`<div class="card row" style="background:var(--gold1)"><span class="sp" style="font-weight:600">Қайтарым</span><b style="font-size:24px">${fmt(o.change_amount)}</b></div>`:''}
  <div class="card" style="background:var(--bg);font:13px/1.45 ui-monospace,monospace;max-height:45vh;overflow:auto" id="rprev">${posReceiptHtml(o).replace(/class="r b"/g,'style="display:flex;justify-content:space-between;gap:8px;font-weight:800;font-size:15px"').replace(/class="r"/g,'style="display:flex;justify-content:space-between;gap:8px"').replace(/class="c( b)?"/g,'style="text-align:center"').replace(/<hr>/g,'<div style="border-top:1px dashed var(--line);margin:6px 0"></div>')}</div>
  <div class="acts"><button class="btn ghost" onclick="closeModal()">Жабу</button><button class="btn" onclick="posPrint('${o.id}')">${ic(I.box,18)} Басып шығару</button></div>`)}

function posOrderBar(o){return `<div class="bar"><button class="btn ghost" onclick="posReceipt(A.orders.find(x=>x.id==='${o.id}'))">Чекті көру</button>${can.refund()&&o.payment_status!=='REFUNDED'?`<button class="btn danger" style="flex:0 0 auto" onclick="posRefund('${o.id}')">Қайтару</button>`:''}</div>`}
function posRefund(id){const o=A.orders.find(x=>x.id===id);modal(`<h3 style="font-size:18px">№${esc(o.order_number)} чекті қайтару</h3><p class="sm mut">${fmt(o.total)} клиентке қайтарылады, тауарлар қоймаға оралады. Сатылым есептен шығады.</p>
  <div class="fld"><label>Себебі</label><input id="rfr" class="inp" placeholder="Мысалы: тауар сапасыз"></div>
  <div class="acts"><button class="btn ghost" onclick="closeModal()">Артқа</button><button class="btn danger" onclick="posDoRefund('${id}')">Қайтару</button></div>`)}
async function posDoRefund(id){const r=$('#rfr').value.trim();closeModal();const {data,error}=await SB.rpc('pos_refund',{p_order_id:id,p_reason:r||null});if(error){toast('Қате: '+error.message);return}
  const old=A.orders.find(x=>x.id===id);upsertOrder({...old,...data,order_items:old?old.order_items:[]});await loadProducts();toast('Чек қайтарылды');render(true)}

routes.poschecks=()=>{const list=A.orders.filter(o=>o.channel==='POS'&&isToday(o.created_at));const t=posTodayStats();const ref=list.filter(o=>o.payment_status==='REFUNDED');
  const body=`<div class="row" style="gap:10px;align-items:stretch">${[['Чек',t.n],['Сатылым',fmt(t.sum)],['Қайтарылған',ref.length]].map(([l,v])=>`<div class="card sp" style="padding:14px"><div class="xs mut">${l}</div><b style="font-size:19px;display:block;margin-top:6px">${v}</b></div>`).join('')}</div>
  <div class="card"><h3>Төлем түрлері</h3>${PAYM.map(m=>`<div class="kv" style="margin-bottom:6px"><span>${m}</span><b>${fmt(t.by[m]||0)}</b></div>`).join('')}<div class="xs mut" style="margin-top:6px">Кассадағы қолма-қол ақша: ${fmt(t.by['Қолма-қол']||0)}</div></div>
  ${list.length?`<div class="list ${innerWidth>=900?'grid2':''}">${list.map(o=>orderCard(o,true)).join('')}</div>`:'<div class="card empty"><b>Бүгін кассада сатылым жоқ</b></div>'}`;
  return page('pos','Бүгінгі чектер',body,{back:'#/pos'})};

if(A.loaded)render(true);
