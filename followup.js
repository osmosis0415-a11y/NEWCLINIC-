/* followup.js — free follow-up reminders (no paid SMS/WhatsApp/voice services).

   Sources of due dates:
   - "Review after" on a prescription (rx.review days after rx.date) — already printed on the Rx.
   - Follow-up plan on the Rx pad (this module): repeat every N days/weeks/months × M times
     (laser/peel sessions, isotretinoin monthly tests, HbA1c every 3 months, ANC visits...). Saved as rx.fu={e:days,n:times}.

   Reception (any login) → "📅 Follow-ups" bar at the top of Reception:
   - Due today / tomorrow, Missed (last 30 days, not come back), Next 7 days
   - 📞 Call (phone's dialler) · 💬 SMS (opens the clinic phone's own SMS app with a ready message:
     free on an unlimited SMS plan) · ✓ Reached / ✕ No answer / 📅 New date / 🚫 Don't remind
   - A patient counts as "came" when they visit (same mobile, or same name if no mobile) from 3 days
     before the due date onwards.
   - Report: follow-up rate for the last 30 days.

   Privacy: messages never include the diagnosis or medicines (shared family phones).
   Status is stored as {key: {s,ts,d}} with no names (S.fu); names come from the encrypted records.
*/
(function(){
'use strict';
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function up(s){return String(s||'').toUpperCase()}
function dig(s){return String(s||'').replace(/\D/g,'').slice(-10)}
function td(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function add(k,n){var d=new Date(k+'T12:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function diff(a,b){return Math.round((new Date(a+'T12:00:00')-new Date(b+'T12:00:00'))/864e5)}
function show(k){if(!k)return'';var a=k.split('-');return a[2]+'-'+a[1]+'-'+a[0]}
function FU(){try{return(S.fu=S.fu||{})}catch(e){return{}}}
function recs(){try{return RXREC||[]}catch(e){return[]}}
function visits(){var a=[];try{a=a.concat(S.q||[],S.arch||[])}catch(e){}return a}
function save(){try{commit()}catch(e){}try{S.rxMetaAt=Date.now();window.CloudSync&&CloudSync.metaPut&&CloudSync.metaPut()}catch(e){}}
function log(t){try{L('Follow-up: '+t)}catch(e){}}

/* ---------- due items ---------- */
function items(every){var out=[],seen={},R=recs();
  // newest prescription per patient wins: an older plan is replaced when the patient gets a new Rx
  var latest={};R.forEach(function(r){if(!r||!r.p||r.anon)return;var id=dig(r.p.phone)||up(r.p.name).trim();if(!id)return;if(!latest[id]||(r.date||'')>(latest[id].date||''))latest[id]=r});
  var src=every?R.filter(function(r){return r&&r.p&&!r.anon&&(dig(r.p.phone)||up(r.p.name).trim())}).map(function(r){return{r:r,id:dig(r.p.phone)||up(r.p.name).trim()}}):Object.keys(latest).map(function(id){return{r:latest[id],id:id}});
  src.forEach(function(o){var r=o.r,id=o.id,dates=[];
    if(r.fu&&r.fu.sch&&SCHED[r.fu.sch]&&r.fu.a){SCHED[r.fu.sch].off.forEach(function(o){var d=add(r.fu.a,o);if(d>r.date)dates.push(d)})}
    else if(r.fu&&r.fu.e>0&&r.fu.n>0){for(var k=1;k<=Math.min(r.fu.n,24);k++)dates.push(add(r.date,r.fu.e*k))}
    else if(+r.review>0)dates.push(add(r.date,+r.review));
    dates.forEach(function(d,i){var key=r.id+'|'+d;if(seen[key])return;seen[key]=1;out.push({key:key,rx:r,id:id,due:d,seq:dates.length>1?(i+1)+'/'+dates.length:''})})});
  return out}
function came(it){var ph=dig(it.rx.p.phone),nm=up(it.rx.p.name).trim(),from=add(it.due,-3);
  return visits().some(function(v){return v.scanDate>=from&&v.scanDate>it.rx.date&&((ph&&dig(v.phone)===ph)||(!ph&&nm&&up(v.name).trim()===nm))})}
function status(it){var f=FU()[it.key];if(f&&f.s==='stop')return'stop';if(came(it))return'came';return f?f.s:''}
function eff(it){var f=FU()[it.key];return f&&f.d?f.d:it.due} // rescheduled date
function lists(){var t=td(),L={today:[],missed:[],week:[],all:[]};
  items().forEach(function(it){var s=status(it);if(s==='stop')return;var d=eff(it),n=diff(d,t);it.st=s;it.d=d;L.all.push(it);if(s==='came')return;
    if(n>=0&&n<=1)L.today.push(it);else if(n<0&&n>=-30)L.missed.push(it);else if(n>1&&n<=7)L.week.push(it)});
  var by=function(a,b){return a.d<b.d?-1:a.d>b.d?1:0};L.today.sort(by);L.missed.sort(by);L.week.sort(by);return L}
function rate(){var t=td(),due=0,ok=0;items(true).forEach(function(it){var n=diff(eff(it),t);if(n<-3&&n>=-33&&status(it)!=='stop'){due++;if(status(it)==='came')ok++}});return{due:due,ok:ok,pct:due?Math.round(ok/due*100):null}}

/* ---------- message (no diagnosis, no medicines) ---------- */
function msg(it){var c={};try{c=S.cfg||{}}catch(e){}var nm=String(it.rx.p.name||'').split(' ')[0]||'',cl=c.name||'the clinic',ph=c.phone||'';
  return 'Namaste '+nm+', your review visit at '+cl+' is due on '+show(it.d)+'. Please bring your prescription.'+(ph?' Ph: '+ph:'')+
   ' / '+nm+' గారు, '+cl+' లో మీ తదుపరి చెకప్ తేదీ '+show(it.d)+'. దయచేసి ప్రిస్క్రిప్షన్ తీసుకుని రండి.'}

/* ---------- Reception bar + panel ---------- */
function bar(){var sec=document.getElementById('rec');if(!sec)return;var b=document.getElementById('fuBar'),l;
  try{l=lists()}catch(e){return}var n1=l.today.length,n2=l.missed.length;
  if(!b){b=document.createElement('button');b.id='fuBar';b.type='button';b.style.cssText='display:block;width:100%;margin:.4rem 0;padding:.55rem .8rem;border:0;border-radius:.8rem;background:#eef2ff;color:#3730a3;font:inherit;font-size:.88rem;font-weight:800;text-align:left;cursor:pointer';b.onclick=function(){panel('today')};sec.insertBefore(b,sec.firstChild)}
  b.textContent='📅 Follow-ups: '+n1+' due today/tomorrow · '+n2+' missed · '+l.week.length+' this week'}
function row(it){var p=it.rx.p,ph=dig(p.phone),f=FU()[it.key]||{};
  return '<div style="border-top:1px solid #e2e8f0;padding:.45rem 0;text-align:left;font-size:.83rem"><div style="display:flex;justify-content:space-between;gap:.4rem"><b>'+esc(p.name||'(no name)')+'</b><span>'+show(it.d)+(it.seq?' · '+it.seq:'')+'</span></div>'+
   '<div style="color:#64748b">'+esc([p.age&&p.age+'y',p.sex,p.place].filter(Boolean).join(' · '))+(ph?' · ••••'+ph.slice(-4):' · no mobile')+(f.s?' · <b>'+({reached:'✓ reached',noans:'✕ no answer',moved:'📅 moved'}[f.s]||'')+'</b> '+(f.ts?new Date(f.ts).toLocaleDateString():''):'')+'</div>'+
   '<div style="display:flex;gap:.3rem;flex-wrap:wrap;margin-top:.3rem">'+
   (ph?'<a href="tel:+91'+ph+'" data-k="'+esc(it.key)+'" data-a="call" style="'+B('#16a34a')+'">📞 Call</a><a href="sms:+91'+ph+'?body='+encodeURIComponent(msg(it))+'" data-k="'+esc(it.key)+'" data-a="sms" style="'+B('#0284c7')+'">💬 SMS</a>':'')+
   '<button data-k="'+esc(it.key)+'" data-a="reached" style="'+B('#047857')+'">✓ Reached</button><button data-k="'+esc(it.key)+'" data-a="noans" style="'+B('#b45309')+'">✕ No answer</button><button data-k="'+esc(it.key)+'" data-a="moved" style="'+B('#4f46e5')+'">📅 New date</button><button data-k="'+esc(it.key)+'" data-a="stop" style="'+B('#64748b')+'">🚫 Stop</button></div></div>'}
function B(c){return'border:0;border-radius:.6rem;padding:.35rem .6rem;font:inherit;font-size:.78rem;font-weight:700;color:#fff;background:'+c+';text-decoration:none;cursor:pointer'}
async function panel(tab){var l=lists(),r=rate(),T={today:['Due today/tomorrow',l.today],missed:['Missed (30 days)',l.missed],week:['Next 7 days',l.week]},cur=T[tab]||T.today;
  var tabs=Object.keys(T).map(function(k){return'<button data-t="'+k+'" style="'+B(k===tab?'#3730a3':'#94a3b8')+'">'+T[k][0]+' ('+T[k][1].length+')</button>'}).join(' ');
  await Swal.fire({title:'📅 Follow-ups',html:'<div style="display:flex;gap:.3rem;flex-wrap:wrap;justify-content:center">'+tabs+'</div>'+
    '<div style="max-height:55vh;overflow:auto;margin-top:.5rem">'+(cur[1].length?cur[1].slice(0,150).map(row).join(''):'<p style="color:#64748b">Nobody here. 🎉</p>')+'</div>'+
    '<p style="font-size:.75rem;color:#64748b;text-align:left;margin-top:.5rem">Follow-up rate, last 30 days: <b>'+(r.pct==null?'—':r.pct+'% ('+r.ok+'/'+r.due+')')+'</b>. SMS opens this phone\'s own SMS app (free on an unlimited plan). Messages never mention the diagnosis.</p>',
    showConfirmButton:false,showCancelButton:true,cancelButtonText:'Close',didOpen:function(pop){
      pop.querySelectorAll('[data-t]').forEach(function(b){b.onclick=function(){Swal.close();setTimeout(function(){panel(b.dataset.t)},120)}});
      pop.querySelectorAll('[data-a]').forEach(function(b){b.addEventListener('click',function(ev){act(b.dataset.k,b.dataset.a,tab,ev)})})}});
  bar()}
async function act(key,a,tab,ev){var F=FU(),f=F[key]=F[key]||{};
  if(a==='call'||a==='sms'){f.last=a;f.ts=Date.now();log(a);save();return} // the link itself opens the dialler/SMS app
  ev.preventDefault();
  if(a==='moved'){Swal.close();var r=await Swal.fire({title:'New follow-up date',html:'<input id="fud" type="date" class="swal2-input" value="'+add(td(),7)+'">',showCancelButton:true,confirmButtonText:'Save',preConfirm:function(){var v=document.getElementById('fud').value;if(!v)return Swal.showValidationMessage('Pick a date');return v}});
    if(r.isConfirmed){f.s='moved';f.d=r.value;f.ts=Date.now();save();log('moved')}setTimeout(function(){panel(tab)},120);return}
  f.s=a;f.ts=Date.now();save();log(a);Swal.close();setTimeout(function(){panel(tab)},120)}

/* ---------- Rx pad: follow-up plan ---------- */
/* Fixed-date schedules (offered by specialty). Offsets in days from the anchor date.
   Clinical schedules change: verify against the current IAP / WHO / clinic protocol. */
var SCHED={
 iap:{n:'Child vaccination visits (IAP schedule)',a:'Date of birth',off:[42,70,98,183,213,274,365,456,487,548,730,1460,1825,3650]},
 anc:{n:'Antenatal visits (WHO 8 contacts)',a:'LMP (first day of last period)',off:[84,140,182,210,238,252,266,280]},
 postnatal:{n:'Postnatal visits (day 3, 7, 42)',a:'Delivery date',off:[3,7,42]},
 postop:{n:'Post-op checks (day 7, 14, 30)',a:'Surgery date',off:[7,14,30]},
 cataract:{n:'Post-cataract checks (day 1, 7, 30)',a:'Surgery date',off:[1,7,30]}};
window.FU_SCHED=SCHED;
var PLANS_ALL=[['','Review once (Review after)'],['7x4','Weekly × 4'],['14x6','Every 2 weeks × 6'],['28x6','Every 4 weeks × 6 (sessions)'],['30x6','Monthly × 6'],['30x12','Monthly × 12'],['90x4','Every 3 months × 4'],['180x4','Every 6 months × 4'],['7x8','Weekly × 8'],['30x12','Monthly × 12']];
function plans(){var sp=window.SPEC_PLANS,base=PLANS_ALL.filter(function(p,i,a){return a.findIndex(function(q){return q[0]===p[0]})===i});
  var L=sp?base.filter(function(p){return p[0]===''||sp.indexOf(p[0])>=0}):base;
  (window.SPEC_SCHED||[]).forEach(function(k){if(SCHED[k])L.push(['sch:'+k,SCHED[k].n])});return L}
function onDraw(root,rx){var old=root.querySelector('#fuCard');if(old)old.remove();var rv=root.querySelector('#rxRv');if(!rv)return;
  var box=document.createElement('div');box.id='fuCard';box.style.cssText='margin-top:6px;font-size:13px';
  var P=plans(),v=rx.fu?(rx.fu.sch?'sch:'+rx.fu.sch:rx.fu.e+'x'+rx.fu.n):'';if(v&&!P.some(function(p){return p[0]===v}))P.push([v,rx.fu.sch?(SCHED[rx.fu.sch]||{}).n||v:'Every '+rx.fu.e+' days × '+rx.fu.n]);
  box.innerHTML='<label style="font-weight:700">📅 Follow-up plan</label> <select id="fuPlan" style="min-height:36px;max-width:100%">'+P.map(function(p){return'<option value="'+p[0]+'"'+(p[0]===v?' selected':'')+'>'+p[1]+'</option>'}).join('')+'</select>'+
    '<span id="fuAnc" style="display:none"> <label id="fuAL"></label> <input id="fuA" type="date" style="min-height:36px"></span> <span class="muted" id="fuNext"></span>';
  rv.parentNode.parentNode.insertBefore(box,rv.parentNode.nextSibling);
  var sel=box.querySelector('#fuPlan'),nx=box.querySelector('#fuNext'),an=box.querySelector('#fuAnc'),ai=box.querySelector('#fuA');
  if(rx.fu&&rx.fu.a)ai.value=rx.fu.a;
  function upd(){var v=sel.value;an.style.display='none';
    if(v.indexOf('sch:')===0){var k=v.slice(4),S_=SCHED[k];an.style.display='';box.querySelector('#fuAL').textContent=S_.a+':';if(!ai.value)ai.value=rx.date||td();
      rx.fu={sch:k,a:ai.value};var nxt=S_.off.map(function(o){return add(ai.value,o)}).filter(function(d){return d>(rx.date||td())});
      nx.textContent=(k==='anc'?'EDD '+show(add(ai.value,280))+' · ':'')+(nxt.length?'Next: '+show(nxt[0])+' ('+nxt.length+' visits)':'No visits left');return}
    var p=v.split('x');if(v){rx.fu={e:+p[0],n:+p[1]};nx.textContent='Next: '+show(add(rx.date||td(),+p[0]))}else{delete rx.fu;nx.textContent=''}}
  sel.onchange=upd;ai.onchange=upd;upd()}
function hook(){if(!window.RxPad)return false;var cur=RxPad.onDraw;if(cur&&cur._fu)return true;
  var f=function(root,rx,api){if(cur)try{cur(root,rx,api)}catch(e){console.warn(e)}try{onDraw(root,rx,api)}catch(e){console.warn('followup',e)}};
  f._fu=1;if(cur)for(var k in cur)if(k.charAt(0)==='_')f[k]=1;RxPad.onDraw=f;return true}
setTimeout(hook,80);setInterval(function(){if(window.RxPad&&RxPad.onDraw&&!RxPad.onDraw._fu)hook()},3000);

/* ---------- share statuses between clinic devices (no names) ---------- */
function wrapMeta(){if(!window.A||!A.metaIn||A.metaIn._fu)return;var o=A.metaIn;
  A.metaIn=function(m){try{if(m&&m.fu&&typeof m.fu==='object'){var F=FU();for(var k in m.fu){var x=m.fu[k];if(x&&(!F[k]||(x.ts||0)>(F[k].ts||0)))F[k]=x}setTimeout(bar,0)}}catch(e){}return o.apply(this,arguments)};A.metaIn._fu=1}
function prune(){var F=FU(),cut=Date.now()-120*864e5;for(var k in F)if((F[k].ts||0)<cut)delete F[k]}

function boot(){wrapMeta();bar()}
addEventListener('scc-unlocked',function(){setTimeout(function(){wrapMeta();prune();bar()},1800)});
setInterval(function(){try{bar()}catch(e){}},60000);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
window.FollowUp={items:items,lists:lists,rate:rate,panel:panel,msg:msg,status:status,eff:eff,bar:bar,save:save};
})();
