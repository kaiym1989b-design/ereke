/* ERKE PAY ішкі есебі: түсім, өзіндік құн, пайда, ҚҚС, шығындар журналы, күнді жабу, Excel-ге жүктеу.
   index.html, crm.js, pos.js-тен кейін жүктеледі. Дерекқор: supabase/migrations/006_reports.sql */
(function(){const st=document.createElement('style');st.textContent=`
.rp-kpi{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
@media (min-width:700px){.rp-kpi{grid-template-columns:repeat(4,minmax(0,1fr))}}
.rp-kpi .card{padding:14px;min-width:0}.rp-kpi b{font-size:18px;display:block;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-kpi .hi{background:var(--b7);color:#fff}.rp-kpi .hi .xs{color:rgba(255,255,255,.75)}
.rp-pl .kv{padding:7px 0;border-top:1px solid var(--line)}.rp-pl .kv:first-of-type{border-top:0}
.rp-pl .tot{font-weight:800;font-size:16px}.rp-neg{color:var(--can)}.rp-pos{color:var(--rdy)}
.rp-tbl{width:100%;border-collapse:collapse;font-size:13px}.rp-tbl th{text-align:right;font-weight:600;color:var(--mut);font-size:11.5px;padding:6px 4px;border-bottom:1px solid var(--line);white-space:nowrap}
.rp-tbl td{text-align:right;padding:8px 4px;border-bottom:1px solid var(--line);white-space:nowrap}.rp-tbl th:first-child,.rp-tbl td:first-child{text-align:left;white-space:normal}
.rp-scroll{overflow-x:auto;margin:0 -4px;padding:0 4px}
.rp-dates{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.rp-dates .inp{height:40px;width:auto;flex:1;min-width:130px}
.rp-warn{background:var(--gold1);border-radius:14px;padding:12px 14px;font-size:13px;line-height:1.45}
.rp-acts{display:flex;gap:8px;flex-wrap:wrap}.rp-acts .btn{flex:1;min-width:140px}`;document.head.appendChild(st)})();

const EXP_CATS=['Тауар сатып алу','Жалға алу','Жарық, су, жылу','Жалақы','Көлік, жеткізу','Байланыс, интернет','Жарнама','Салық, алымдар','Жөндеу, құрал-жабдық','Басқа'];
const EXP_PURCHASE='Тауар сатып алу';
can.costs=()=>['OWNER','IT_HEAD','MANAGER','ACCOUNTANT'].includes(A.role);
can.costEdit=()=>['OWNER','IT_HEAD','MANAGER'].includes(A.role);
can.expenses=()=>['OWNER','IT_HEAD','MANAGER','ACCOUNTANT'].includes(A.role);

const R={key:'',busy:false,err:'',orders:[],itemCosts:new Map(),expenses:[],costs:new Map(),costsLoaded:false,noDb:false};
A.rp=LS.get('rp','7');A.rpFrom=A.rpFrom||'';A.rpTo=A.rpTo||'';A.expMonth=A.expMonth||'';

/* ---------- күн көмекшілері (құрылғының жергілікті уақыты) ---------- */
const ymd=d=>{const x=new Date(d);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
const day0=d=>{const x=new Date(d);x.setHours(0,0,0,0);return x};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const fdate=d=>new Date(d).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric'});
function rpRange(){const today=day0(new Date());
  if(A.rp==='custom'&&A.rpFrom&&A.rpTo){let f=day0(A.rpFrom+'T00:00'),t=day0(A.rpTo+'T00:00');if(f>t)[f,t]=[t,f];return {from:f,to:addDays(t,1)}}
  if(A.rp==='month')return {from:new Date(today.getFullYear(),today.getMonth(),1),to:addDays(today,1)};
  if(A.rp==='pmonth')return {from:new Date(today.getFullYear(),today.getMonth()-1,1),to:new Date(today.getFullYear(),today.getMonth(),1)};
  if(A.rp==='year')return {from:new Date(today.getFullYear(),0,1),to:addDays(today,1)};
  const n=A.rp==='1'?1:A.rp==='30'?30:7;return {from:addDays(today,-(n-1)),to:addDays(today,1)}}
const rpLabel=({from,to})=>{const l=addDays(to,-1);return ymd(from)===ymd(l)?fdate(from):fdate(from)+' – '+fdate(l)};

/* ---------- деректерді жүктеу (Supabase бір сұрауда 1000 жолдан артық бермейді — беттеп аламыз) ---------- */
async function fetchAll(build){let out=[],i=0;for(;;){const {data,error}=await build().range(i,i+999);if(error)throw error;out=out.concat(data||[]);if(!data||data.length<1000||out.length>=20000)break;i+=1000}return out}
async function loadCosts(force){if(R.costsLoaded&&!force)return;if(!can.costs()){R.costsLoaded=true;return}
  const {data,error}=await SB.from('product_costs').select('product_id,cost_price').eq('store_id',A.store.id);
  if(error){R.noDb=true;R.costsLoaded=true;return}R.costs=new Map((data||[]).map(x=>[x.product_id,x.cost_price]));R.costsLoaded=true}
async function loadReport(force){const rg=rpRange();const key=A.store.id+'|'+rg.from.toISOString()+'|'+rg.to.toISOString();
  if(R.busy||(!force&&R.key===key))return;R.busy=true;R.err='';
  try{const f=rg.from.toISOString(),t=rg.to.toISOString();
    const [orders]=await Promise.all([fetchAll(()=>SB.from('orders').select('*,order_items(*)').eq('store_id',A.store.id).gte('created_at',f).lt('created_at',t).order('created_at',{ascending:false})),loadCosts(force)]);
    R.orders=orders;R.itemCosts=new Map();R.expenses=[];
    if(!R.noDb&&can.costs()){try{const ic=await fetchAll(()=>SB.from('order_item_costs').select('order_item_id,unit_cost').eq('store_id',A.store.id).gte('created_at',f).lt('created_at',t));R.itemCosts=new Map(ic.map(x=>[x.order_item_id,x.unit_cost]))}catch(e){R.noDb=true}}
    if(!R.noDb&&can.expenses()){try{R.expenses=await fetchAll(()=>SB.from('expenses').select('*').eq('store_id',A.store.id).gte('spent_on',ymd(rg.from)).lt('spent_on',ymd(rg.to)).order('spent_on',{ascending:false}))}catch(e){R.noDb=true}}
    R.key=key}
  catch(e){R.err=e.message||String(e)}
  R.busy=false;soft()}

/* ---------- есептеу ---------- */
const vatRate=()=>Number(A.store?.vat_rate)||0;
const vatOf=sum=>{const r=vatRate();return r?Math.round(sum*r/(100+r)):0};
const isRefund=o=>o.payment_status==='REFUNDED'||o.status==='CANCELLED';
const isDone=o=>!isRefund(o)&&(o.channel==='POS'||o.status==='COMPLETED');
function itemCost(i){if(R.itemCosts.has(i.id))return {c:R.itemCosts.get(i.id),how:'snap'};if(i.product_id&&R.costs.has(i.product_id))return {c:R.costs.get(i.product_id),how:'now'};return {c:null,how:'none'}}
function calcReport(orders,expenses){
  const done=orders.filter(isDone),refunds=orders.filter(isRefund),open=orders.filter(o=>!isDone(o)&&!isRefund(o));
  const revenue=done.reduce((s,o)=>s+o.total,0),delivery=done.reduce((s,o)=>s+(o.delivery_fee||0),0),discount=done.reduce((s,o)=>s+((o.delivery_details||{}).discount||0),0);
  let cogs=0,miss=0,approx=0;const prod={};
  done.forEach(o=>(o.order_items||[]).forEach(i=>{const k=i.product_name;const p=prod[k]=prod[k]||{n:k,q:0,s:0,c:0,miss:0};p.q+=i.quantity;p.s+=i.subtotal;
    const {c,how}=itemCost(i);if(c==null){miss+=i.quantity;p.miss+=i.quantity}else{cogs+=c*i.quantity;p.c+=c*i.quantity;if(how==='now')approx+=i.quantity}}));
  const vat=vatOf(revenue),gross=revenue-vat-cogs;
  const purchase=expenses.filter(e=>e.category===EXP_PURCHASE).reduce((s,e)=>s+e.amount,0);
  const opex=expenses.filter(e=>e.category!==EXP_PURCHASE).reduce((s,e)=>s+e.amount,0);
  const by=(arr,fn)=>arr.reduce((m,o)=>{const k=fn(o);m[k]=m[k]||{n:0,s:0};m[k].n++;m[k].s+=o.total;return m},{});
  const expBy=expenses.reduce((m,e)=>{m[e.category]=(m[e.category]||0)+e.amount;return m},{});
  return {done,refunds,open,revenue,delivery,discount,cogs,miss,approx,vat,gross,purchase,opex,net:gross-opex,
    prod:Object.values(prod).sort((a,b)=>b.s-a.s),
    pay:by(done,o=>o.payment_method||'—'),chan:by(done,o=>o.channel==='POS'?'Касса (дүкен)':'Онлайн (ERKE MD)'),
    cashier:by(done.filter(o=>o.channel==='POS'),o=>o.cashier_id||''),expBy,
    refundSum:refunds.reduce((s,o)=>s+o.total,0),openSum:open.reduce((s,o)=>s+o.total,0)}}

/* ---------- Есеп беті ---------- */
routes.report=()=>{if(!can.reports())return page('report','Есеп',`<div class="card empty"><b>Құқық жоқ</b></div>`,{back:'#/store'});
  const rg=rpRange();const key=A.store.id+'|'+rg.from.toISOString()+'|'+rg.to.toISOString();if(R.key!==key&&!R.busy)setTimeout(()=>loadReport(),0);
  const periods=[['1','Бүгін'],['7','7 күн'],['30','30 күн'],['month','Осы ай'],['pmonth','Өткен ай'],['year','Осы жыл'],['custom','Өз күнім']];
  const head=`<div class="chips">${periods.map(([k,l])=>`<button class="chip ${A.rp===k?'on':''}" onclick="rpSet('${k}')">${l}</button>`).join('')}</div>
  ${A.rp==='custom'?`<div class="rp-dates"><input type="date" class="inp" value="${A.rpFrom}" onchange="A.rpFrom=this.value;render(true)"><span class="mut">—</span><input type="date" class="inp" value="${A.rpTo}" onchange="A.rpTo=this.value;render(true)"></div>`:''}`;
  if(R.err)return page('report','Есеп',`${head}<div class="card empty"><b>Жүктеу қатесі</b>${esc(R.err)}<button class="btn s" style="margin-top:10px" onclick="loadReport(true)">Қайталау</button></div>`,{back:'#/store'});
  if(R.key!==key)return page('report','Есеп',`${head}<div class="card empty"><b>Жүктелуде...</b>${esc(rpLabel(rg))}</div>`,{back:'#/store'});
  const x=calcReport(R.orders,R.expenses),costOn=can.costs()&&!R.noDb,vr=vatRate();
  const kpi=[['Түсім',fmt(x.revenue),1],['Чек / заказ',x.done.length],['Орташа чек',fmt(x.done.length?Math.round(x.revenue/x.done.length):0)],...(costOn?[['Таза пайда',fmt(x.net),0,x.net<0]]:[['Қайтарылған',x.refunds.length]])];
  const line=(l,v,cls='')=>`<div class="kv ${cls}"><span>${l}</span><b>${v}</b></div>`;
  const pl=costOn?`<div class="card rp-pl"><h3>Пайда мен шығын · ${esc(rpLabel(rg))}</h3>
    ${line('Түсім (сатылған тауар'+(x.delivery?' + жеткізу':'')+')',fmt(x.revenue))}
    ${vr?line(`оның ішінде ҚҚС ${vr}%`,'−'+fmt(x.vat)):''}
    ${line('Тауардың өзіндік құны','−'+fmt(x.cogs))}
    ${line('Жалпы пайда',fmt(x.gross),'tot')}
    ${line('Шығындар (тауар сатып алудан басқа)','−'+fmt(x.opex))}
    ${line('Таза пайда',`<span style="color:var(${x.net<0?'--can':'--rdy'})">${fmt(x.net)}</span>`,'tot')}
    ${x.revenue?`<div class="xs mut" style="margin-top:6px">Маржа: ${Math.round(x.gross/x.revenue*100)}% · Жеңілдік берілді: ${fmt(x.discount)}</div>`:''}
    ${x.purchase?`<div class="xs mut" style="margin-top:4px">Тауар сатып алуға жұмсалды: ${fmt(x.purchase)}. Ол пайдадан бөлек шегерілмейді: сатылған тауардың құны «өзіндік құн» жолында есептеледі.</div>`:''}</div>
    ${x.miss?`<div class="rp-warn"><b>${x.miss} дана тауардың өзіндік құны енгізілмеген</b>, сондықтан пайда шын мәнінен жоғары көрсетілуі мүмкін. Тауарлар → тауарды ашып, «Өзіндік құны» өрісін толтырыңыз.</div>`:''}
    ${x.approx?`<div class="xs mut">${x.approx} дана тауар бағасы енгізілгенге дейін сатылған, олар ағымдағы өзіндік құнмен есептелді.</div>`:''}`
   :(can.costs()&&R.noDb?`<div class="rp-warn"><b>Пайда есебі әлі қосылмаған.</b> Дерекқорға <code>006_reports.sql</code> жаңартуын енгізу керек. Оған дейін тек түсім көрсетіледі.</div>`:'');
  const nb=[];const days=Math.round((rg.to-rg.from)/864e5);
  if(days<=31){for(let d=new Date(rg.from);d<rg.to;d=addDays(d,1)){const k=ymd(d);nb.push({l:days===1?'Бүгін':d.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'}),s:x.done.filter(o=>ymd(o.created_at)===k).reduce((s,o)=>s+o.total,0)})}}
  else{for(let d=new Date(rg.from.getFullYear(),rg.from.getMonth(),1);d<rg.to;d=new Date(d.getFullYear(),d.getMonth()+1,1)){nb.push({l:d.toLocaleDateString('ru-RU',{month:'short'}),s:x.done.filter(o=>{const c=dt(o.created_at);return c.getMonth()===d.getMonth()&&c.getFullYear()===d.getFullYear()}).reduce((s,o)=>s+o.total,0)})}}
  const show=nb.slice(-14),mx=Math.max(1,...show.map(b=>b.s));
  const share=(obj,tot)=>Object.entries(obj).sort((a,b)=>b[1].s-a[1].s).map(([k,v])=>`<div style="margin-bottom:10px"><div class="kv"><span style="color:var(--ink);font-weight:500">${esc(k)} <span class="xs mut">· ${v.n}</span></span><b>${fmt(v.s)}</b></div><div class="track" style="margin-top:6px"><i style="width:${tot?Math.round(v.s/tot*100):0}%"></i></div></div>`).join('')||'<p class="sm mut">Дерек жоқ.</p>';
  const prodRows=x.prod.slice(0,A.rpAll?999:10);
  const body=`${head}
  <div class="rp-kpi">${kpi.map(([l,v,hi,neg])=>`<div class="card ${hi?'hi':''}"><div class="xs ${hi?'':'mut'}">${l}</div><b class="${neg?'rp-neg':''}">${v}</b></div>`).join('')}</div>
  ${pl}
  <div class="card"><h3>Сатылым динамикасы</h3>${x.revenue?`<div class="bars">${show.map(b=>`<div class="${b.s===mx?'max':''}" title="${fmt(b.s)}"><i style="height:${Math.max(3,Math.round(b.s/mx*120))}px"></i>${b.l}</div>`).join('')}</div>`:'<p class="sm mut">Бұл кезеңде сатылым жоқ.</p>'}</div>
  <div class="row" style="gap:12px;align-items:stretch;flex-wrap:wrap"><div class="card sp" style="min-width:260px"><h3>Сату арнасы</h3>${share(x.chan,x.revenue)}</div><div class="card sp" style="min-width:260px"><h3>Төлем түрлері</h3>${share(x.pay,x.revenue)}</div></div>
  <div class="card"><h3>Тауарлар бойынша</h3>${x.prod.length?`<div class="rp-scroll"><table class="rp-tbl"><thead><tr><th>Тауар</th><th>Саны</th><th>Түсім</th>${costOn?'<th>Өзіндік құн</th><th>Пайда</th>':''}</tr></thead><tbody>
    ${prodRows.map(p=>`<tr><td>${esc(p.n)}</td><td>${p.q}</td><td>${fmt(p.s)}</td>${costOn?`<td>${p.miss?'<span class="mut">енгізілмеген</span>':fmt(p.c)}</td><td>${p.miss?'—':fmt(p.s-vatOf(p.s)-p.c)}</td>`:''}</tr>`).join('')}</tbody></table></div>
    ${x.prod.length>10?`<button class="link sm" style="margin-top:8px" onclick="A.rpAll=!A.rpAll;render(true)">${A.rpAll?'Қысқарту':'Барлығын көрсету ('+x.prod.length+')'}</button>`:''}`:'<p class="sm mut">Дерек жоқ.</p>'}</div>
  ${Object.keys(x.cashier).length?`<div class="card"><h3>Кассирлер бойынша</h3>${Object.entries(x.cashier).sort((a,b)=>b[1].s-a[1].s).map(([id,v])=>`<div class="kv" style="padding:6px 0"><span style="color:var(--ink)">${esc(posCashierName({cashier_id:id||null}))} <span class="xs mut">· ${v.n} чек</span></span><b>${fmt(v.s)}</b></div>`).join('')}</div>`:''}
  <div class="row" style="gap:12px;align-items:stretch;flex-wrap:wrap">
   <div class="card sp" style="min-width:220px"><h3>Қайтару / бас тарту</h3>${line('Саны',x.refunds.length)}${line('Сомасы',fmt(x.refundSum))}</div>
   ${x.open.length?`<div class="card sp" style="min-width:220px"><h3>Орындалуда (онлайн)</h3>${line('Саны',x.open.length)}${line('Сомасы',fmt(x.openSum))}<div class="xs mut">Заказ «Аяқталды» болғанда түсімге қосылады.</div></div>`:''}
   ${costOn&&can.expenses()?`<div class="card sp" style="min-width:220px"><h3>Шығындар</h3>${Object.entries(x.expBy).sort((a,b)=>b[1]-a[1]).map(([k,v])=>line(esc(k),fmt(v))).join('')||'<p class="sm mut">Бұл кезеңде шығын жазылмаған.</p>'}<button class="link sm" style="margin-top:6px" onclick="go('#/expenses')">Шығындар журналы →</button></div>`:''}
  </div>
  ${stockCard()}
  <div class="card"><h3>Жүктеу және басып шығару</h3><div class="rp-acts">
   <button class="btn soft" onclick="rpCsvOrders()">${ic(I.box,18)} Чектер (Excel)</button>
   <button class="btn soft" onclick="rpCsvProducts()">${ic(I.tag,18)} Тауарлар (Excel)</button>
   ${costOn&&can.expenses()?`<button class="btn soft" onclick="rpCsvExpenses()">${ic(I.cash,18)} Шығындар (Excel)</button>`:''}
   <button class="btn" onclick="dayClose()">${ic(I.check,18)} Күнді жабу</button></div>
   <div class="xs mut" style="margin-top:8px">Файлдар CSV форматында, Excel-де және Google Sheets-те ашылады. Бұл ішкі есеп, салықтық есептілік емес.</div></div>`;
  return page('report','Есеп',body,{back:'#/store',right:`<button class="link sm" onclick="R.key='';loadReport(true)">Жаңарту</button>`})};
function rpSet(k){A.rp=k;LS.set('rp',k);if(k==='custom'&&!A.rpFrom){const t=new Date();A.rpTo=ymd(t);A.rpFrom=ymd(addDays(t,-6))}render(true)}

function stockCard(){const ps=A.products.filter(p=>p.stock!=null);if(!ps.length)return '';
  const costOn=can.costs()&&!R.noDb;const atPrice=ps.reduce((s,p)=>s+p.stock*p.price,0);const atCost=ps.reduce((s,p)=>s+(R.costs.has(p.id)?p.stock*R.costs.get(p.id):0),0);
  const low=ps.filter(p=>p.stock<=5).sort((a,b)=>a.stock-b.stock);
  return `<div class="card"><h3>Қойма қалдығы (қазір)</h3>
   <div class="kv" style="padding:6px 0"><span>Есептегі тауар</span><b>${ps.length} түр · ${ps.reduce((s,p)=>s+p.stock,0)} дана</b></div>
   <div class="kv" style="padding:6px 0"><span>Сату бағасымен</span><b>${fmt(atPrice)}</b></div>
   ${costOn?`<div class="kv" style="padding:6px 0"><span>Өзіндік құнмен</span><b>${fmt(atCost)}</b></div>`:''}
   ${low.length?`<div class="xs mut" style="margin:8px 0 4px">Азайып қалғандар (5 данадан аз):</div>${low.map(p=>`<div class="kv" style="padding:4px 0"><span style="color:var(--ink)">${esc(p.name)}</span><b class="${p.stock?'':'rp-neg'}">${p.stock} дана</b></div>`).join('')}`:''}</div>`}

/* ---------- Excel (CSV) ---------- */
function csvDownload(name,rows){const c=v=>{const s=v==null?'':String(v);return /[";\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  const txt='﻿'+rows.map(r=>r.map(c).join(';')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/csv;charset=utf-8'}));
  a.download=name+'.csv';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
const fileTag=()=>{const r=rpRange();return ymd(r.from)+'_'+ymd(addDays(r.to,-1))};
const stTxt=o=>isRefund(o)?'Қайтарылды / бас тартылды':isDone(o)?'Сатылды':'Орындалуда';
function rpCsvOrders(){const costOn=can.costs()&&!R.noDb;
  const rows=[['Күні','Уақыты','Нөмірі','Арна','Күйі','Төлем','Сома (жеңілдікке дейін)','Жеңілдік','Жеткізу','Барлығы',...(vatRate()?['оның ішінде ҚҚС']:[]),...(costOn?['Өзіндік құн']:[]),'Кассир','Клиент','Телефон','Тауарлар']];
  R.orders.slice().reverse().forEach(o=>{const cost=(o.order_items||[]).reduce((s,i)=>{const {c}=itemCost(i);return s==null||c==null?null:s+c*i.quantity},0);
    rows.push([fdate(o.created_at),hm(o.created_at),o.order_number,o.channel==='POS'?'Касса':'Онлайн',stTxt(o),o.payment_method||'',o.subtotal,(o.delivery_details||{}).discount||0,o.delivery_fee||0,o.total,...(vatRate()?[vatOf(o.total)]:[]),...(costOn?[cost]:[]),o.channel==='POS'?posCashierName(o):'',o.customer_name||'',o.customer_phone||'',itemsText(o)])});
  csvDownload('erke-checks_'+fileTag(),rows)}
function rpCsvProducts(){const costOn=can.costs()&&!R.noDb;const x=calcReport(R.orders,R.expenses);
  const rows=[['Тауар','Саны','Түсім',...(vatRate()?['оның ішінде ҚҚС']:[]),...(costOn?['Өзіндік құн','Пайда','Құны енгізілмеген (дана)']:[])]];
  x.prod.forEach(p=>rows.push([p.n,p.q,p.s,...(vatRate()?[vatOf(p.s)]:[]),...(costOn?[p.c,p.miss?'':p.s-vatOf(p.s)-p.c,p.miss||'']:[])]));
  csvDownload('erke-products_'+fileTag(),rows)}
function rpCsvExpenses(){const rows=[['Күні','Санаты','Сомасы','Ескертпе']];R.expenses.slice().reverse().forEach(e=>rows.push([fdate(e.spent_on+'T00:00'),e.category,e.amount,e.note||'']));csvDownload('erke-expenses_'+fileTag(),rows)}

/* ---------- Күнді жабу (ішкі Z-есеп, басып шығарылады) ---------- */
async function dayClose(day){const d=day0(day?day+'T00:00':new Date());const f=d.toISOString(),t=addDays(d,1).toISOString();
  let os;try{os=await fetchAll(()=>SB.from('orders').select('*,order_items(*)').eq('store_id',A.store.id).gte('created_at',f).lt('created_at',t).order('created_at'))}catch(e){toast('Қате: '+e.message);return}
  const pos=os.filter(o=>o.channel==='POS'),sold=pos.filter(isDone),ref=pos.filter(isRefund),onl=os.filter(o=>o.channel!=='POS'&&isDone(o));
  const sum=a=>a.reduce((s,o)=>s+o.total,0);const by={};sold.forEach(o=>{const k=o.payment_method||'—';by[k]=(by[k]||0)+o.total});
  const cb={};sold.forEach(o=>{const k=posCashierName(o);cb[k]=cb[k]||{n:0,s:0};cb[k].n++;cb[k].s+=o.total});
  const s=A.store,row=(a,b)=>`<div class="r"><span>${a}</span><span>${b}</span></div>`,vr=vatRate();
  const nums=pos.map(o=>o.order_number).filter(Boolean);
  const html=`<div class="c b">${esc(s.name)}</div>${s.business_name?`<div class="c">${esc(s.business_name)}</div>`:''}<hr>
   <div class="c b">КҮНДІ ЖАБУ</div><div class="c">${fdate(d)} · басылды ${hm(new Date())}</div><div class="c">Ішкі есеп (фискалды емес)</div><hr>
   ${row('Касса чектері',sold.length)}${nums.length?row('Нөмірлер',esc(nums[0])+' – '+esc(nums[nums.length-1])):''}
   ${Object.entries(by).map(([k,v])=>row(esc(k),fmt(v))).join('')}
   <div class="r b"><span>КАССА БАРЛЫҒЫ</span><span>${fmt(sum(sold))}</span></div>${vr?row(`оның ішінде ҚҚС ${vr}%`,fmt(vatOf(sum(sold)))):''}<hr>
   ${row('Қайтарылған чек',ref.length)}${row('Қайтарылған сома',fmt(sum(ref)))}<hr>
   ${row('Онлайн (аяқталған)',onl.length+' · '+fmt(sum(onl)))}<hr>
   <div class="r b"><span>Кассадағы қолма-қол</span><span>${fmt(by['Қолма-қол']||0)}</span></div><hr>
   ${Object.entries(cb).map(([k,v])=>row(esc(k),v.n+' · '+fmt(v.s))).join('')||row('Кассир','—')}<hr>
   <div>Кассир қолы: ____________</div>`;
  const prev=html.replace(/class="r b"/g,'style="display:flex;justify-content:space-between;gap:8px;font-weight:800;font-size:15px"').replace(/class="r"/g,'style="display:flex;justify-content:space-between;gap:8px"').replace(/class="c( b)?"/g,'style="text-align:center"').replace(/<hr>/g,'<div style="border-top:1px dashed var(--line);margin:6px 0"></div>');
  modal(`<div class="row"><h3 class="sp" style="margin:0;font-size:18px">Күнді жабу</h3><input type="date" class="inp" style="height:38px;width:auto" value="${ymd(d)}" max="${ymd(new Date())}" onchange="dayClose(this.value)"></div>
   <div class="card" style="background:var(--bg);font:13px/1.45 ui-monospace,monospace;max-height:55vh;overflow:auto">${prev}</div>
   <div class="acts"><button class="btn ghost" onclick="closeModal()">Жабу</button><button class="btn" onclick="dayPrint()">${ic(I.box,18)} Басып шығару</button></div>`);
  window._dayHtml=html}
function dayPrint(){let r=$('#rcpt');if(!r){r=document.createElement('div');r.id='rcpt';document.body.appendChild(r)}r.innerHTML=window._dayHtml||'';setTimeout(()=>window.print(),50)}

/* ---------- Шығындар журналы ---------- */
const EX={key:'',list:[],busy:false,err:''};
const expMonth=()=>A.expMonth||ymd(new Date()).slice(0,7);
async function loadExpenses(force){const m=expMonth();const key=A.store.id+'|'+m;if(EX.busy||(!force&&EX.key===key))return;EX.busy=true;EX.err='';
  const [y,mo]=m.split('-').map(Number);const f=m+'-01',t=ymd(new Date(y,mo,1));
  try{EX.list=await fetchAll(()=>SB.from('expenses').select('*').eq('store_id',A.store.id).gte('spent_on',f).lt('spent_on',t).order('spent_on',{ascending:false}).order('created_at',{ascending:false}));EX.key=key}
  catch(e){EX.err=e.message||String(e);EX.key=key}EX.busy=false;soft()}
routes.expenses=()=>{if(!can.expenses())return page('report','Шығындар',`<div class="card empty"><b>Құқық жоқ</b>Шығындарды иесі, менеджер немесе бухгалтер жүргізеді.</div>`,{back:'#/report'});
  const m=expMonth(),key=A.store.id+'|'+m;if(EX.key!==key&&!EX.busy)setTimeout(()=>loadExpenses(),0);
  const [y,mo]=m.split('-').map(Number);const mName=['Қаңтар','Ақпан','Наурыз','Сәуір','Мамыр','Маусым','Шілде','Тамыз','Қыркүйек','Қазан','Қараша','Желтоқсан'][mo-1]+' '+y;
  const shift=n=>{const d=new Date(y,mo-1+n,1);return ymd(d).slice(0,7)};
  const form=`<div class="card" style="display:flex;flex-direction:column;gap:10px"><h3 style="margin:0">Жаңа шығын</h3>
   <div class="row" style="gap:10px;flex-wrap:wrap"><div class="fld sp" style="min-width:140px"><label>Күні</label><input id="exd" type="date" class="inp" value="${ymd(new Date())}" max="${ymd(new Date())}"></div>
   <div class="fld sp" style="min-width:140px"><label>Сомасы, ₸</label><input id="exa" class="inp" inputmode="numeric" placeholder="0" oninput="this.value=this.value.replace(/\\D/g,'')"></div></div>
   <div class="fld"><label>Санаты</label><select id="exc" class="inp">${EXP_CATS.map(c=>`<option>${esc(c)}</option>`).join('')}</select></div>
   <div class="fld"><label>Ескертпе</label><input id="exn" class="inp" maxlength="300" placeholder="Мысалы: қараша айының жалы"></div>
   <button class="btn" id="exsave" onclick="saveExpense()">${ic(I.plus,18,2.2)} Қосу</button></div>`;
  let list;if(EX.err)list=`<div class="card empty"><b>${/expenses|relation|schema/i.test(EX.err)?'Шығындар кестесі әлі жоқ':'Қате'}</b>${/expenses|relation|schema/i.test(EX.err)?'Дерекқорға 006_reports.sql жаңартуын енгізу керек.':esc(EX.err)}</div>`;
  else if(EX.key!==key)list='<div class="card empty"><b>Жүктелуде...</b></div>';
  else{const tot=EX.list.reduce((s,e)=>s+e.amount,0);const by={};EX.list.forEach(e=>by[e.category]=(by[e.category]||0)+e.amount);
    list=`<div class="card"><div class="kv" style="font-size:17px"><span style="color:var(--ink);font-weight:700">Барлығы</span><b>${fmt(tot)}</b></div>
     ${Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div style="margin-top:10px"><div class="kv"><span style="color:var(--ink)">${esc(k)}</span><b>${fmt(v)}</b></div><div class="track" style="margin-top:6px"><i style="width:${Math.round(v/tot*100)}%"></i></div></div>`).join('')}</div>
     ${EX.list.length?`<div class="card">${EX.list.map(e=>`<div class="mrow"><div class="sp" style="min-width:0"><b style="font-weight:600">${esc(e.category)}</b><div class="xs mut">${fdate(e.spent_on+'T00:00')}${e.note?' · '+esc(e.note):''}</div></div><b>${fmt(e.amount)}</b><button class="ib" title="Өшіру" onclick="delExpense('${e.id}')">${ic(I.trash,16)}</button></div>`).join('')}</div>`:'<div class="card empty"><b>Бұл айда шығын жазылмаған</b></div>'}`}
  const body=`${form}<div class="row" style="gap:8px"><button class="ib" onclick="A.expMonth='${shift(-1)}';render(true)">${ic(I.back,18,2)}</button><b class="sp" style="text-align:center;font-size:16px">${esc(mName)}</b><button class="ib" style="transform:rotate(180deg)" ${m>=ymd(new Date()).slice(0,7)?'disabled':''} onclick="A.expMonth='${shift(1)}';render(true)">${ic(I.back,18,2)}</button></div>
   ${list}<div class="xs mut">«${EXP_PURCHASE}» санаты таза пайдадан бөлек шегерілмейді, себебі сатылған тауардың құны «өзіндік құн» арқылы есептеледі. Ол ақша ағынын көру үшін жазылады.</div>`;
  return page('report','Шығындар',body,{back:'#/report'})};
async function saveExpense(){const amount=parseInt($('#exa').value,10),spent_on=$('#exd').value,category=$('#exc').value,note=$('#exn').value.trim()||null;
  if(!(amount>0)){toast('Сомасын жазыңыз');return}if(!spent_on){toast('Күнін таңдаңыз');return}
  const b=$('#exsave');b.disabled=true;const {error}=await SB.from('expenses').insert({store_id:A.store.id,spent_on,category,amount,note});b.disabled=false;
  if(error){toast('Қате: '+error.message);return}toast('Шығын қосылды');A.expMonth=spent_on.slice(0,7);R.key='';loadExpenses(true)}
function delExpense(id){const e=EX.list.find(x=>x.id===id);if(!e)return;modal(`<h3 style="font-size:18px">Шығынды өшіру керек пе?</h3><p class="sm mut">${esc(e.category)} · ${fmt(e.amount)} · ${fdate(e.spent_on+'T00:00')}</p><div class="acts"><button class="btn ghost" onclick="closeModal()">Жоқ</button><button class="btn danger" onclick="closeModal();reallyDelExpense('${id}')">Өшіру</button></div>`)}
async function reallyDelExpense(id){const {error}=await SB.from('expenses').delete().eq('id',id);if(error){toast('Қате: '+error.message);return}toast('Өшірілді');R.key='';loadExpenses(true)}

/* ---------- Тауар бетіне «Өзіндік құны» өрісі ---------- */
const _routeProduct=routes.product;
routes.product=id=>{let h=_routeProduct(id);if(!can.costEdit()||!can.costs())return h;if(!R.costsLoaded){loadCosts().then(()=>soft());}
  const cur=id!=='new'&&R.costs.has(id)?R.costs.get(id):'';const p=id==='new'?null:A.products.find(x=>x.id===id);
  const fld=`<div class="fld"><label>Өзіндік құны (сатып алу бағасы), ₸ — клиентке көрінбейді</label><input id="fcost" class="inp" inputmode="numeric" value="${cur}" placeholder="${R.noDb?'Дерекқор жаңартуы керек':'Мысалы: 1200'}" ${R.noDb?'disabled':''} oninput="this.value=this.value.replace(/\\D/g,'');costHint()"><div class="xs mut" id="fcosth" style="margin-top:4px">${costHintTxt(p?p.price:null,cur)}</div></div>`;
  return h.replace('<div class="fld"><label>Қоймадағы саны',fld+'<div class="fld"><label>Қоймадағы саны')};
function costHintTxt(price,cost){price=parseInt(price,10);cost=parseInt(cost,10);if(!(price>0)||!(cost>=0))return '';const net=price-vatOf(price),pr=net-cost;
  return `Бір данадан пайда: <b class="${pr<0?'rp-neg':''}">${fmt(pr)}</b> (${Math.round(pr/price*100)}%)${vatRate()?` · ҚҚС ${vatRate()}%: ${fmt(vatOf(price))}`:''}`}
function costHint(){const e=$('#fcosth');if(e)e.innerHTML=costHintTxt($('#fp')?.value,$('#fcost')?.value)}
document.addEventListener('input',e=>{if(e.target&&e.target.id==='fp')costHint()});
const _saveProduct=saveProduct;
saveProduct=async function(id){const inp=$('#fcost');const raw=inp&&!inp.disabled?inp.value.trim():null;const before=new Set(A.products.map(p=>p.id));
  await _saveProduct(id);if(raw===null)return;
  const pid=id!=='new'?id:(A.products.find(p=>!before.has(p.id))||{}).id;if(!pid||location.hash.startsWith('#/product/'))return; // сақталмады
  const had=R.costs.has(pid);if(raw===''&&!had)return;if(raw!==''&&had&&R.costs.get(pid)===parseInt(raw,10))return;
  const res=raw===''?await SB.from('product_costs').delete().eq('product_id',pid):await SB.from('product_costs').upsert({product_id:pid,store_id:A.store.id,cost_price:parseInt(raw,10)});
  if(res.error){toast('Өзіндік құн сақталмады: '+res.error.message);return}if(raw==='')R.costs.delete(pid);else R.costs.set(pid,parseInt(raw,10));R.key=''};

/* ---------- Баптаулар: ҚҚС ---------- */
const _routeSettings=routes.settings;
routes.settings=()=>{const h=_routeSettings();if(!can.settings())return h;const v=vatRate();
  const card=`<div class="card" style="display:flex;flex-direction:column;gap:10px"><h3 style="margin:0">ҚҚС (НДС)</h3>
   <div class="seg" id="svat">${[[0,'Төлеуші емеспін'],[16,'16%'],['x','Басқа']].map(([k,l])=>`<button class="${(k==='x'?(v&&v!==16):v===k)?'on':''}" data-v="${k}" onclick="vatPick(this)">${l}</button>`).join('')}</div>
   <input id="svatx" class="inp" inputmode="decimal" style="${v&&v!==16?'':'display:none'}" value="${v&&v!==16?v:''}" placeholder="Мөлшерлеме, %">
   <div class="xs mut">2026 жылдан ҚР Салық кодексі бойынша негізгі мөлшерлеме — 16%. ҚҚС-қа жылдық айналым 10 000 АЕК-тен (2026 ж. 43 250 000 ₸) асқанда тіркелу міндетті. Тіркелмеген болсаңыз, «Төлеуші емеспін» таңдаңыз. Мұнда тек ішкі есеп үшін бағаның ішіндегі ҚҚС бөлініп көрсетіледі.</div></div>`;
  return h.replace('</div><div class="bar">',card+'</div><div class="bar">').replace(/(<div class="wrap">[\s\S]*)(<\/div><\/main>)/,(m,a,b)=>a.includes('id="svat"')?m:a+card+b)};
function vatPick(b){document.querySelectorAll('#svat button').forEach(x=>x.classList.toggle('on',x===b));$('#svatx').style.display=b.dataset.v==='x'?'':'none'}
const _saveStore=saveStore;
saveStore=async function(){const on=document.querySelector('#svat button.on');if(on){let v=on.dataset.v==='x'?parseFloat(($('#svatx').value||'').replace(',','.')):Number(on.dataset.v);
    if(!(v>=0&&v<100)){toast('ҚҚС мөлшерлемесін дұрыс жазыңыз');return}
    if(v!==vatRate()){const {data,error}=await SB.from('stores').update({vat_rate:v}).eq('id',A.store.id).select().single();
      if(error){toast(/vat_rate/.test(error.message)?'ҚҚС үшін дерекқор жаңартуы керек (006_reports.sql)':'Қате: '+error.message);return}A.store=data;R.key=''}}
  return _saveStore()};

/* ---------- Чекте ҚҚС жолы (тек мөлшерлеме енгізілсе) ---------- */
const _posReceiptHtml=posReceiptHtml;
posReceiptHtml=function(o){const h=_posReceiptHtml(o);const r=vatRate();if(!r)return h;
  return h.replace(/(<div class="r b"><span>БАРЛЫҒЫ<\/span><span>[^<]*<\/span><\/div>)/,`$1<div class="r"><span>оның ішінде ҚҚС ${r}%</span><span>${fmt(vatOf(o.total))}</span></div>`)};

/* ---------- «Бүгінгі чектер» бетіне «Күнді жабу» батырмасы ---------- */
const _routePosChecks=routes.poschecks;
routes.poschecks=()=>_routePosChecks().replace('<div class="card"><h3>Төлем түрлері</h3>',`<button class="btn w" onclick="dayClose()">${ic(I.check,18)} Күнді жабу (есепті басып шығару)</button><div class="card"><h3>Төлем түрлері</h3>`);

if(A.loaded)render(true);
