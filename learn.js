/* learn.js — the app learns from this clinic's own daily use, to make routine work faster.
   Everything is computed on the device from the clinic's own records. Nothing leaves the clinic,
   and nothing is used for research.

   1. Usual prescription for a diagnosis: when the doctor types a diagnosis seen before,
      the Rx pad shows "Your usual Rx for <DX>" built from this clinic's past prescriptions
      (medicines used in at least 40% of them). One tap adds them; the doctor edits/approves as usual.
   2. Usual strength / dose / timing / duration: when a medicine is typed and those boxes are empty,
      they are filled with this clinic's most common choice for that medicine (needs ≥2 past uses).
      Filled boxes are marked "usual" so the doctor sees they came from history.
   3. Waiting time: learns the real minutes per patient (call → complete, last 14 days) and shows
      an estimate for the current queue on the Reception screen.
   Admin portal → 🧠 Learning: switch each part on/off, see what has been learned, reset.

   These are the clinic's own habits replayed as shortcuts (like saved sets), not treatment advice.
   The doctor checks every medicine before printing, as the Rx pad already states.
*/
(function(){
'use strict';
function up(s){return String(s||'').toUpperCase()}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function P(){try{return JSON.parse(localStorage.getItem('scc_learn')||'{}')}catch(e){return{}}}
function setP(o){try{localStorage.setItem('scc_learn',JSON.stringify(o))}catch(e){}}
function on(k){return P()[k]!==false}
function recs(){try{return RXREC||[]}catch(e){return[]}}
function dxTerms(dx){return String(dx||'').split(/\s*[+,;]\s*/).map(function(x){return up(x).trim()}).filter(function(x){return x.length>2})}

/* ---------- model built from past prescriptions (rebuilt when records change) ---------- */
var M={sig:'',dx:{},med:{}};
function build(){var R=recs(),sig=R.length+'|'+((R[R.length-1]||{}).ts||0);if(sig===M.sig)return M;
  var dx={},med={},from=R.length>4000?R.length-4000:0; // most recent 4000 prescriptions
  for(var i=from;i<R.length;i++){var r=R[i];if(!r||!r.m||!r.m.length)continue;
    var gs={};r.m.forEach(function(m){var g=up(m.g).trim();if(!g)return;gs[g]=m;
      var k=[m.f||'',up(m.s),m.d||'',m.t||'',m.u||''].join('|'),e=med[g]=med[g]||{n:0,c:{}};e.n++;e.c[k]=(e.c[k]||0)+1});
    dxTerms(r.dx).forEach(function(d){var e=dx[d]=dx[d]||{n:0,g:{}};e.n++;for(var g in gs)e.g[g]=(e.g[g]||0)+1})}
  M={sig:sig,dx:dx,med:med};return M}
function usualFor(g){var e=build().med[up(g).trim()];if(!e||e.n<2)return null;var best='',bn=0;for(var k in e.c)if(e.c[k]>bn){bn=e.c[k];best=k}
  var p=best.split('|');return{f:p[0],s:p[1],d:p[2],t:p[3],u:p[4],n:bn,of:e.n}}
function usualRx(dx){var out=[],seen={},m=build();dxTerms(dx).forEach(function(d){var e=m.dx[d];if(!e||e.n<3)return;
  Object.keys(e.g).filter(function(g){return e.g[g]/e.n>=0.4}).sort(function(a,b){return e.g[b]-e.g[a]}).forEach(function(g){if(seen[g])return;seen[g]=1;out.push({g:g,pct:Math.round(e.g[g]/e.n*100),dx:d,n:e.n})})});return out}

/* ---------- Rx pad hook ---------- */
function css(){if(document.getElementById('lrnCss'))return;var s=document.createElement('style');s.id='lrnCss';
  s.textContent='.lrn{border:1.5px dashed #0ea5e9!important;background:#f0f9ff!important}.lrn h3{margin:0 0 6px;font-size:14.5px}.lrn .chip{margin:3px 4px 3px 0}.lrn small{color:#475569}.lrnU{font-size:11px;color:#0369a1;font-weight:700;margin-left:4px}';document.head.appendChild(s)}
function onDraw(root,rx,api){
  var old=root.querySelector('#lrnCard');if(old)old.remove();css();
  var M_=root.querySelector('#rxM'),cd=M_&&M_.closest('.cd');if(!cd)return;
  // 1. usual Rx for the diagnosis
  if(on('dx')){var card=document.createElement('div');card.className='cd lrn';card.id='lrnCard';cd.parentNode.insertBefore(card,cd);
    var paint=function(){var dxEl=root.querySelector('#rxDx'),dx=dxEl?dxEl.value:rx.dx,have={};(rx.m||[]).forEach(function(m){have[up(m.g).trim()]=1});
      var L=usualRx(dx).filter(function(x){return !have[x.g]});if(!L.length){card.style.display='none';return}card.style.display='';
      card.innerHTML='<h3>🧠 Your usual Rx for '+esc(L[0].dx)+' <small>(from your last '+L[0].n+' prescriptions)</small></h3>'+
        L.map(function(x,i){return'<button class="chip" data-l="'+i+'">＋ '+esc(x.g)+' <small>'+x.pct+'%</small></button>'}).join('')+
        (L.length>1?'<button class="chip" data-l="all" style="background:#0369a1;color:#fff">＋ Add all '+L.length+'</button>':'')+
        '<div><small>Built from this clinic\'s own past prescriptions. Check doses before printing.</small></div>';
      card.querySelectorAll('[data-l]').forEach(function(b){b.onclick=function(){try{api.read()}catch(e){}var pick=b.dataset.l==='all'?L:[L[+b.dataset.l]];
        pick.forEach(function(x){var u=usualFor(x.g)||{};rx.m.push({f:u.f||'',g:x.g,s:u.s||'',d:u.d||'',t:u.t||'—',u:u.u||'',n:'',_t:'usual for '+x.dx})});api.draw()}})};
    var dxEl=root.querySelector('#rxDx');if(dxEl){dxEl.addEventListener('input',function(){clearTimeout(dxEl._lt);dxEl._lt=setTimeout(paint,350)});dxEl.addEventListener('change',paint)}paint()}
  // 2. usual strength/dose/duration when a medicine is typed
  if(on('med'))M_.addEventListener('change',function(ev){var t=ev.target;if(!t||!t.dataset||t.dataset.k!=='g')return;var row=t.closest('.m');if(!row)return;
    var u=usualFor(t.value);if(!u)return;var set=0,f=function(k,v){var e=row.querySelector('[data-k="'+k+'"]');if(e&&!e.value&&v){e.value=v;set++;var tag=document.createElement('span');tag.className='lrnU';tag.textContent='usual';var lb=e.parentNode&&e.parentNode.querySelector('span');if(lb&&!lb.querySelector('.lrnU'))lb.appendChild(tag)}};
    f('s',u.s);f('d',u.d);f('u',u.u);var fe=row.querySelector('[data-k="f"]');if(fe&&u.f&&(!fe.value||fe.selectedIndex===0)&&fe.value!==u.f){fe.value=u.f}
    if(set){try{api.read()}catch(e){}}});
}
function hook(){if(!window.RxPad)return false;var cur=RxPad.onDraw;if(cur&&cur._lrn)return true;
  var f=function(root,rx,api){if(cur)try{cur(root,rx,api)}catch(e){console.warn(e)}try{onDraw(root,rx,api)}catch(e){console.warn('learn',e)}};
  f._lrn=1;if(cur)for(var k in cur)if(k.charAt(0)==='_')f[k]=1;RxPad.onDraw=f;return true}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(hook,50)});else setTimeout(hook,50);
setInterval(function(){if(window.RxPad&&RxPad.onDraw&&!RxPad.onDraw._lrn)hook()},3000);

/* ---------- 3. learned waiting time (Reception) ---------- */
function minsPerPatient(){var A=[];try{A=(S.arch||[]).concat(S.q||[])}catch(e){}var cut=Date.now()-14*864e5,d=[];
  A.forEach(function(p){var a=p.calledAtTimestamp,b=p.completedAtTimestamp;if(a&&b&&b>a&&a>cut){var m=(b-a)/60000;if(m>0.3&&m<60)d.push(m)}});
  if(d.length<20)return null;d.sort(function(x,y){return x-y});return{m:d[Math.floor(d.length/2)],n:d.length}}
function waitBox(){var sec=document.getElementById('rec');if(!sec)return;var b=document.getElementById('lrnWait');
  if(!on('wait')){if(b)b.remove();return}var r=minsPerPatient();
  if(!r){if(b)b.remove();return}
  var w=0;try{var td=today();w=(S.q||[]).filter(function(p){return p.status==='Waiting'&&p.scanDate===td}).length}catch(e){}
  if(!b){b=document.createElement('div');b.id='lrnWait';b.style.cssText='margin:.4rem 0;padding:.45rem .7rem;border-radius:.7rem;background:#ecfeff;color:#155e75;font-size:.85rem;font-weight:700';sec.insertBefore(b,sec.firstChild)}
  var tot=Math.round(w*r.m),h=Math.floor(tot/60),mm=tot%60;
  b.textContent='⏱ Learned: about '+r.m.toFixed(1)+' min per patient · '+w+' waiting → last in line ≈ '+(h?h+' h ':'')+mm+' min'}
setInterval(function(){try{waitBox()}catch(e){}},30000);addEventListener('scc-unlocked',function(){setTimeout(waitBox,1500)});

/* ---------- Admin: what has been learned ---------- */
async function panel(){var m=build(),p=P(),dxs=Object.keys(m.dx).filter(function(d){return m.dx[d].n>=3}).sort(function(a,b){return m.dx[b].n-m.dx[a].n}),meds=Object.keys(m.med).filter(function(g){return m.med[g].n>=2}),w=minsPerPatient();
  var r=await Swal.fire({title:'🧠 Learning from daily use',html:'<div style="text-align:left;font-size:.82rem">'+
    '<label style="display:flex;gap:.5rem;margin:.3rem 0"><input type="checkbox" id="l1"'+(p.dx!==false?' checked':'')+'> Usual Rx for a diagnosis (learned for <b>'+dxs.length+'</b> diagnoses)</label>'+
    '<label style="display:flex;gap:.5rem;margin:.3rem 0"><input type="checkbox" id="l2"'+(p.med!==false?' checked':'')+'> Usual strength / dose / duration (learned for <b>'+meds.length+'</b> medicines)</label>'+
    '<label style="display:flex;gap:.5rem;margin:.3rem 0"><input type="checkbox" id="l3"'+(p.wait!==false?' checked':'')+'> Waiting-time estimate ('+(w?'about <b>'+w.m.toFixed(1)+' min</b>/patient from '+w.n+' visits':'needs 20 completed visits')+')</label>'+
    (dxs.length?'<p style="margin-top:.5rem"><b>Top diagnoses learned:</b> '+dxs.slice(0,12).map(function(d){return esc(d)+' ('+m.dx[d].n+')'}).join(', ')+'</p>':'')+
    '<p class="m">Learned only from this clinic\'s own records on this device. Nothing is sent anywhere. It updates by itself as you use the app.</p></div>',
    showCancelButton:true,confirmButtonText:'Save',cancelButtonText:'Close',preConfirm:function(){return{dx:document.getElementById('l1').checked,med:document.getElementById('l2').checked,wait:document.getElementById('l3').checked}}});
  if(r.isConfirmed){setP(r.value);try{L('Learning settings changed')}catch(e){}waitBox()}}
function addButton(){var g=document.querySelector('#set .grid');if(!g||document.getElementById('lrnBtn'))return;
  var b=document.createElement('button');b.id='lrnBtn';b.type='button';b.className='g';b.textContent='🧠 Learning from daily use';b.onclick=panel;g.appendChild(b)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addButton);else addButton();

window.Learn={usualFor:usualFor,usualRx:usualRx,minsPerPatient:minsPerPatient,panel:panel,build:build};
})();
