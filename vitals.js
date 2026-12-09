/* vitals.js — vitals & lab values on the Rx pad, with trends across this patient's visits.

   - Fields depend on the clinic's specialty (specialty.js → window.SPEC_CUR.id).
   - Values are saved on the prescription: rx.vit = {bp:'130/80', fbs:'110', ...}
     and a one-line summary rx.vitTxt that prints under C/O on the prescription.
   - Trend: a small chart per measure from the patient's earlier prescriptions (same mobile, or name).
   - Shows numbers and dates only. No risk scores, no advice (keeps it out of medical-device territory).
   API: Vitals.fields(), Vitals.series(rxList, key)
*/
(function(){
'use strict';
/* key: [label, unit, inputmode] */
var F={bp:['BP','mmHg','text'],pulse:['Pulse','/min','numeric'],temp:['Temp','°F','decimal'],spo2:['SpO₂','%','numeric'],rr:['Resp. rate','/min','numeric'],
 wt:['Weight','kg','decimal'],ht:['Height','cm','decimal'],hc:['Head circ.','cm','decimal'],
 rbs:['RBS','mg/dL','numeric'],fbs:['FBS','mg/dL','numeric'],ppbs:['PPBS','mg/dL','numeric'],hba1c:['HbA1c','%','decimal'],
 hb:['Hb','g/dL','decimal'],cr:['Creatinine','mg/dL','decimal'],k:['Potassium','mmol/L','decimal'],ldl:['LDL','mg/dL','numeric'],tsh:['TSH','mIU/L','decimal'],pefr:['PEFR','L/min','numeric']};
var BY={gen:['bp','pulse','temp','spo2','wt','rbs'],diab:['wt','bp','fbs','ppbs','hba1c','cr','tsh'],cardio:['bp','pulse','wt','spo2','ldl','cr'],nephro:['bp','wt','cr','k','hb'],
 obg:['bp','wt','hb','pulse'],peds:['wt','ht','hc','temp','spo2'],chest:['spo2','rr','pulse','pefr','temp'],neuro:['bp','pulse','wt'],gastro:['wt','bp','hb'],
 psych:['wt','bp','pulse'],surg:['bp','pulse','temp','wt'],ortho:['wt','bp'],uro:['bp','cr'],ent:['temp'],eye:['bp','rbs'],dental:['bp','rbs'],derm:['wt'],physio:['wt','bp']};
function spec(){return(window.SPEC_CUR&&window.SPEC_CUR.id)||'gen'}
function fields(){var o=null;try{o=JSON.parse(localStorage.getItem('scc_vitf')||'null')}catch(e){}return o&&o.length?o:(BY[spec()]||BY.gen)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function show(k){if(!k)return'';var a=k.split('-');return a[2]+'-'+a[1]}
function num(v){var n=parseFloat(String(v||'').replace(',','.'));return isFinite(n)?n:null}
function summary(v){return fields().concat(Object.keys(v||{})).filter(function(k,i,a){return a.indexOf(k)===i&&v[k]&&F[k]}).map(function(k){return F[k][0]+' '+v[k]+(k==='bp'?'':' '+F[k][1])}).join(' · ')}

/* points for one measure: [{d,date,y,y2}] oldest → newest (y2 = diastolic for BP) */
function series(list,k){return list.filter(function(r){return r.vit&&r.vit[k]}).map(function(r){var v=r.vit[k];
  if(k==='bp'){var m=String(v).match(/(\d{2,3})\s*\/\s*(\d{2,3})/);return m?{date:r.date,y:+m[1],y2:+m[2]}:null}var n=num(v);return n==null?null:{date:r.date,y:n}}).filter(Boolean).sort(function(a,b){return a.date<b.date?-1:1}).slice(-10)}
function spark(pts,k){if(pts.length<2)return'';var W=150,H=44,P=4,ys=[];pts.forEach(function(p){ys.push(p.y);if(p.y2!=null)ys.push(p.y2)});
  var lo=Math.min.apply(0,ys),hi=Math.max.apply(0,ys);if(hi===lo){hi+=1;lo-=1}
  var x=function(i){return P+i*(W-2*P)/(pts.length-1)},y=function(v){return H-P-(v-lo)*(H-2*P)/(hi-lo)};
  var line=function(key,col){return'<polyline fill="none" stroke="'+col+'" stroke-width="2" points="'+pts.map(function(p,i){return x(i).toFixed(1)+','+y(p[key]).toFixed(1)}).join(' ')+'"/>'+pts.map(function(p,i){return'<circle cx="'+x(i).toFixed(1)+'" cy="'+y(p[key]).toFixed(1)+'" r="2.5" fill="'+col+'"/>'}).join('')};
  return'<svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(F[k][0])+' trend">'+line('y','#0369a1')+(k==='bp'?line('y2','#7c3aed'):'')+'</svg>'}

function css(){if(document.getElementById('vitCss'))return;var s=document.createElement('style');s.id='vitCss';
  s.textContent='.vit .vg{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:8px}.vit .vg label{font-size:12px;font-weight:700;color:#334155}.vit .vg small{color:#64748b;font-weight:500}.vit .vg input{width:100%;min-height:38px}'+
  '.vit .tr{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px}.vit .tc{border:1px solid #e2e8f0;border-radius:10px;padding:6px 8px;font-size:12px;background:#fff}.vit .tc b{display:block}.vit .tc span{color:#64748b}';document.head.appendChild(s)}

function onDraw(root,rx){var old=root.querySelector('#vitCard');if(old)old.remove();var host=root.querySelector('#rxCC');if(!host)return;var cd=host.closest('.cd');if(!cd)return;css();
  rx.vit=rx.vit||{};var card=document.createElement('div');card.className='cd vit';card.id='vitCard';cd.parentNode.insertBefore(card,cd);
  var hist=[];try{hist=RxPad.history(rx.p.name,rx.p.phone).filter(function(h){return h.id!==rx.id})}catch(e){}
  var fs=fields();
  card.innerHTML='<label style="font-weight:800">🩺 Vitals & labs <small style="font-weight:500;color:#64748b">(print on the prescription)</small></label><div class="vg">'+
    fs.map(function(k){var f=F[k],last=null;for(var i=0;i<hist.length;i++){if(hist[i].vit&&hist[i].vit[k]){last=hist[i];break}}
      return'<div><label>'+f[0]+' <small>'+f[1]+'</small></label><input data-v="'+k+'" inputmode="'+f[2]+'" value="'+esc(rx.vit[k]||'')+'" placeholder="'+(k==='bp'?'120/80':'')+'">'+(last?'<small>last '+esc(last.vit[k])+' ('+show(last.date)+')</small>':'')+'</div>'}).join('')+'</div><div class="tr" id="vitTr"></div>';
  function trends(){var all=hist.slice().concat([{date:rx.date,vit:rx.vit}]),h='';
    fs.forEach(function(k){var s=series(all,k);if(s.length<2)return;var a=s[s.length-1];h+='<div class="tc"><b>'+F[k][0]+'</b>'+spark(s,k)+'<span>'+s.length+' visits · now '+(k==='bp'?a.y+'/'+a.y2:a.y)+' '+(k==='bp'?'':F[k][1])+'</span></div>'});
    card.querySelector('#vitTr').innerHTML=h}
  card.querySelectorAll('[data-v]').forEach(function(i){i.addEventListener('input',function(){var v=i.value.trim();if(v)rx.vit[i.dataset.v]=v;else delete rx.vit[i.dataset.v];
    if(i.dataset.v==='wt'&&v){rx.p.wt=v;var w=root.querySelector('#rxW');if(w)w.value=v}
    rx.vitTxt=summary(rx.vit);clearTimeout(card._t);card._t=setTimeout(trends,300)})});
  rx.vitTxt=summary(rx.vit);trends()}

function hook(){if(!window.RxPad)return false;var cur=RxPad.onDraw;if(cur&&cur._vit)return true;
  var f=function(root,rx,api){if(cur)try{cur(root,rx,api)}catch(e){console.warn(e)}try{onDraw(root,rx,api)}catch(e){console.warn('vitals',e)}};
  f._vit=1;if(cur)for(var k in cur)if(k.charAt(0)==='_')f[k]=1;RxPad.onDraw=f;return true}
setTimeout(hook,90);setInterval(function(){if(window.RxPad&&RxPad.onDraw&&!RxPad.onDraw._vit)hook()},3000);
window.Vitals={F:F,BY:BY,fields:fields,series:series,summary:summary,spark:spark};
})();
