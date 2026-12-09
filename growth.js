/* growth.js — Paediatrics: growth chart + vaccination card (only when the clinic's specialty is peds).

   Rx pad card "👶 Growth & vaccines":
   - Date of birth (rx.dob, remembered from earlier visits)
   - 📈 Growth chart: the child's weight / length-height / head circumference by age, from the
     Vitals card values (rx.vit.wt / ht / hc) of every visit. WHO reference curves (−2, 0, +2 SD)
     are drawn ONLY if the official WHO tables are present in who-growth.json (see docs); the app
     never invents reference values.
   - 💉 Vaccination card: IAP schedule visits from the date of birth with planned dates; staff fill
     "given on" dates (rx.vax = {row: 'YYYY-MM-DD'}, merged across visits) and print it.
     The schedule must be checked against the current IAP (ACVIP) recommendations; the doctor can
     edit any row before printing.
*/
(function(){
'use strict';
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function add(k,n){var d=new Date(k+'T12:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function show(k){if(!k)return'';var a=k.split('-');return a[2]+'-'+a[1]+'-'+a[0]}
function months(dob,d){return(new Date(d+'T12:00:00')-new Date(dob+'T12:00:00'))/864e5/30.4375}
function ageTxt(m){if(m<0)return'';if(m<24)return Math.floor(m)+' mo';var y=Math.floor(m/12);return y+' y '+Math.floor(m-y*12)+' mo'}
function isPeds(){return window.SPEC_CUR&&window.SPEC_CUR.id==='peds'}
var WHO=null;function loadWHO(){if(WHO!==null)return Promise.resolve(WHO);return fetch('who-growth.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():false}).catch(function(){return false}).then(function(j){WHO=j||false;return WHO})}

/* IAP-based schedule (offset days from birth; label; vaccines). VERIFY against current IAP ACVIP schedule. */
var VAX=[[0,'Birth','BCG, OPV-0, Hep B-1'],[42,'6 weeks','DTP-1, IPV-1, Hib-1, Hep B-2, Rotavirus-1, PCV-1'],[70,'10 weeks','DTP-2, IPV-2, Hib-2, Hep B-3, Rotavirus-2, PCV-2'],
 [98,'14 weeks','DTP-3, IPV-3, Hib-3, Hep B-4, Rotavirus-3, PCV-3'],[183,'6 months','Influenza-1, Typhoid conjugate (6–9 mo)'],[213,'7 months','Influenza-2'],[274,'9 months','MMR-1'],
 [365,'12 months','Hep A-1'],[456,'15 months','MMR-2, Varicella-1, PCV booster'],[487,'16–18 months','DTP B-1, IPV B-1, Hib B-1'],[548,'18–19 months','Hep A-2, Varicella-2'],
 [730,'2 years','Influenza (yearly)'],[1460,'4–6 years','DTP B-2, IPV B-2, MMR-3'],[3285,'9–14 years','HPV (2 doses)'],[3650,'10–12 years','Tdap / Td']];
window.VAX_SCHEDULE=VAX;

function hist(rx){try{return RxPad.history(rx.p.name,rx.p.phone).filter(function(h){return h.id!==rx.id})}catch(e){return[]}}
function dobOf(rx){if(rx.dob)return rx.dob;var h=hist(rx);for(var i=0;i<h.length;i++)if(h[i].dob)return h[i].dob;return''}
function vaxOf(rx){var v={},h=hist(rx).slice().reverse();h.concat([rx]).forEach(function(r){if(r.vax)for(var k in r.vax)if(r.vax[k])v[k]=r.vax[k]});return v}

/* ---------- growth chart ---------- */
var MEAS={wt:['Weight-for-age','kg','wfa'],ht:['Length/height-for-age','cm','lhfa'],hc:['Head circumference-for-age','cm','hcfa']};
function points(rx,k,dob){var all=hist(rx).concat([rx]);return all.filter(function(r){return r.vit&&parseFloat(r.vit[k])>0}).map(function(r){return{m:months(dob,r.date),y:parseFloat(r.vit[k]),d:r.date}}).filter(function(p){return p.m>=0}).sort(function(a,b){return a.m-b.m})}
function chart(rx,k,dob,who){var P=points(rx,k,dob),W=560,H=320,L=44,R=12,T=14,B=34;
  var ref=null;try{var t=who&&who[MEAS[k][2]];ref=t&&t[(String(rx.p.sex)==='F'?'girls':'boys')]}catch(e){}
  var maxM=Math.max(24,Math.ceil(((P.length?P[P.length-1].m:0)+3)/6)*6);if(ref)maxM=Math.min(60,Math.max(maxM,24));else maxM=Math.min(Math.max(maxM,6),216);
  var ys=P.map(function(p){return p.y});if(ref)ref.filter(function(r){return r[0]<=maxM}).forEach(function(r){ys.push(r[1],r[5])});
  if(!ys.length)return'<p>No '+MEAS[k][0].toLowerCase()+' entered yet. Add it in the 🩺 Vitals card at each visit.</p>';
  var lo=Math.floor(Math.min.apply(0,ys)*0.95),hi=Math.ceil(Math.max.apply(0,ys)*1.05);if(hi===lo)hi=lo+1;
  var x=function(m){return L+m*(W-L-R)/maxM},y=function(v){return H-B-(v-lo)*(H-B-T)/(hi-lo)};
  var g='';for(var m=0;m<=maxM;m+=(maxM>60?12:6))g+='<line x1="'+x(m)+'" y1="'+T+'" x2="'+x(m)+'" y2="'+(H-B)+'" stroke="#e2e8f0"/><text x="'+x(m)+'" y="'+(H-B+14)+'" font-size="10" text-anchor="middle" fill="#64748b">'+(maxM>60?(m/12)+'y':m)+'</text>';
  for(var i=0;i<=4;i++){var v=lo+(hi-lo)*i/4;g+='<line x1="'+L+'" y1="'+y(v)+'" x2="'+(W-R)+'" y2="'+y(v)+'" stroke="#e2e8f0"/><text x="'+(L-4)+'" y="'+(y(v)+3)+'" font-size="10" text-anchor="end" fill="#64748b">'+v.toFixed(1)+'</text>'}
  var c='';if(ref){var rr=ref.filter(function(r){return r[0]<=maxM});[[2,'#94a3b8','−2 SD'],[3,'#16a34a','median'],[4,'#94a3b8','+2 SD']].forEach(function(q){c+='<polyline fill="none" stroke="'+q[1]+'" stroke-width="1.5" points="'+rr.map(function(r){return x(r[0]).toFixed(1)+','+y(r[q[0]]).toFixed(1)}).join(' ')+'"/>';var l=rr[rr.length-1];c+='<text x="'+(x(l[0])-2)+'" y="'+(y(l[q[0]])-3)+'" font-size="9" text-anchor="end" fill="'+q[1]+'">'+q[2]+'</text>'})}
  var pl=P.length?'<polyline fill="none" stroke="#0369a1" stroke-width="2.5" points="'+P.map(function(p){return x(p.m).toFixed(1)+','+y(p.y).toFixed(1)}).join(' ')+'"/>'+P.map(function(p){return'<circle cx="'+x(p.m).toFixed(1)+'" cy="'+y(p.y).toFixed(1)+'" r="4" fill="#0369a1"><title>'+show(p.d)+': '+p.y+' '+MEAS[k][1]+'</title></circle>'}).join(''):'';
  return'<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;background:#fff" role="img" aria-label="'+MEAS[k][0]+'">'+g+c+pl+'<text x="'+(W/2)+'" y="'+(H-4)+'" font-size="11" text-anchor="middle" fill="#334155">Age ('+(maxM>60?'years':'months')+')</text><text x="12" y="'+(H/2)+'" font-size="11" fill="#334155" transform="rotate(-90 12 '+(H/2)+')" text-anchor="middle">'+MEAS[k][1]+'</text></svg>'+
   (ref?'<p style="font-size:11px;color:#64748b">Reference: WHO Child Growth Standards ('+(String(rx.p.sex)==='F'?'girls':'boys')+').</p>':'<p style="font-size:11px;color:#b45309">WHO reference curves not installed (who-growth.json missing): showing the child\'s own measurements only.</p>')}
async function growth(rx){var dob=dobOf(rx);if(!dob)return Swal.fire({icon:'info',title:'Enter date of birth first'});var who=await loadWHO(),k='wt';
  function html(){return'<div style="display:flex;gap:.3rem;justify-content:center;flex-wrap:wrap">'+Object.keys(MEAS).map(function(m){return'<button data-m="'+m+'" style="border:0;border-radius:.6rem;padding:.4rem .7rem;font:inherit;font-weight:700;color:#fff;background:'+(m===k?'#0369a1':'#94a3b8')+'">'+MEAS[m][0].split('-')[0]+'</button>'}).join('')+'</div><div id="grC" style="margin-top:.5rem">'+chart(rx,k,dob,who)+'</div><p style="font-size:12px;text-align:left">'+esc(rx.p.name)+' · DOB '+show(dob)+' · '+ageTxt(months(dob,rx.date))+'</p>'}
  Swal.fire({title:'📈 Growth chart',html:html(),showCancelButton:true,cancelButtonText:'Close',confirmButtonText:'🖨 Print',didOpen:function(pop){bind(pop)}}).then(function(r){if(r.isConfirmed)printDoc('Growth chart · '+rx.p.name,'<h2>'+MEAS[k][0]+'</h2>'+chart(rx,k,dob,who)+'<p>'+esc(rx.p.name)+' · DOB '+show(dob)+'</p>')});
  function bind(pop){pop.querySelectorAll('[data-m]').forEach(function(b){b.onclick=function(){k=b.dataset.m;pop.querySelector('.sw-h').innerHTML=html();bind(pop)}})}}

/* ---------- vaccination card ---------- */
function vaxCard(rx){var dob=dobOf(rx);if(!dob)return Swal.fire({icon:'info',title:'Enter date of birth first'});var given=vaxOf(rx);
  var rows=VAX.map(function(v,i){var due=add(dob,v[0]);return'<tr><td><b>'+v[1]+'</b><br><small>'+esc(v[2])+'</small></td><td>'+show(due)+'</td><td><input type="date" data-x="'+i+'" value="'+(given[i]||'')+'" style="min-height:34px"></td></tr>'}).join('');
  Swal.fire({title:'💉 Vaccination card',html:'<div style="max-height:56vh;overflow:auto"><table style="width:100%;font-size:12px;text-align:left;border-collapse:collapse"><tr><th>Visit</th><th>Due</th><th>Given on</th></tr>'+rows+'</table></div><p style="font-size:11px;color:#b45309;text-align:left">Based on the IAP schedule. Check against the current IAP (ACVIP) recommendations and the vaccines actually used.</p>',
   showCancelButton:true,cancelButtonText:'Close',showDenyButton:true,denyButtonText:'💾 Save',confirmButtonText:'💾 Save & 🖨 Print',
   preConfirm:function(){return read()}}).then(function(r){if(r.isConfirmed){rx.vax=r.value;try{L('Vaccination card printed')}catch(e){}setTimeout(function(){printVax(rx,dob,r.value)},200)}});
  function read(){var o={};document.querySelectorAll('[data-x]').forEach(function(i){if(i.value)o[i.dataset.x]=i.value});return o}
  // Deny = save only (read the inputs before the dialog closes); Confirm = save + print
  setTimeout(function(){var no=document.querySelector('.sw-no');if(no){var oc=no.onclick;no.onclick=function(){rx.vax=read();try{L('Vaccination card updated')}catch(e){}oc&&oc()}}
},80)}
function printVax(rx,dob,g){var c={};try{c=S.cfg||{}}catch(e){}
  printDoc('Vaccination card · '+rx.p.name,'<h2 style="margin:0">Vaccination card</h2><p>'+esc(c.name||'')+'<br><b>'+esc(rx.p.name)+'</b> · '+esc(rx.p.sex||'')+' · DOB '+show(dob)+'</p><table style="width:100%;border-collapse:collapse;font-size:11pt"><tr><th style="text-align:left;border-bottom:1px solid #000">Age</th><th style="text-align:left;border-bottom:1px solid #000">Vaccines</th><th style="border-bottom:1px solid #000">Due</th><th style="border-bottom:1px solid #000">Given on</th></tr>'+
   VAX.map(function(v,i){return'<tr><td style="padding:3px 4px;border-bottom:1px solid #ccc">'+v[1]+'</td><td style="padding:3px 4px;border-bottom:1px solid #ccc">'+esc(v[2])+'</td><td style="text-align:center;border-bottom:1px solid #ccc">'+show(add(dob,v[0]))+'</td><td style="text-align:center;border-bottom:1px solid #ccc">'+(g[i]?show(g[i]):'')+'</td></tr>'}).join('')+'</table><p style="font-size:9pt">Bring this card at every visit. / ప్రతి సందర్శనకు ఈ కార్డు తీసుకురండి.</p>')}
function printDoc(title,body){var html='<!DOCTYPE html><html><head><title>'+esc(title)+'</title><style>@page{size:A4;margin:12mm}body{font-family:sans-serif;color:#000}</style></head><body>'+body+'</body></html>';
  if(window.PrintView)PrintView.open(html,{title:title});else{var w=window.open('','_blank');if(w){w.document.write(html);w.document.close();w.print()}}}

/* ---------- Rx pad card ---------- */
function onDraw(root,rx){var old=root.querySelector('#grCard');if(old)old.remove();if(!isPeds())return;var v=root.querySelector('#vitCard')||(root.querySelector('#rxCC')||{}).closest&&root.querySelector('#rxCC').closest('.cd');if(!v)return;
  var card=document.createElement('div');card.className='cd';card.id='grCard';card.style.cssText='border:1.5px solid #a7f3d0;background:#f0fdf4';v.parentNode.insertBefore(card,v.nextSibling);
  var dob=dobOf(rx);if(dob&&!rx.dob)rx.dob=dob;
  card.innerHTML='<label style="font-weight:800">👶 Growth & vaccines</label><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end"><div><label style="font-size:12px">Date of birth</label><input id="grDob" type="date" value="'+(dob||'')+'" style="min-height:38px"></div><span id="grAge" style="font-weight:700;color:#047857"></span>'+
   '<button id="grG" style="min-height:38px">📈 Growth chart</button><button id="grV" style="min-height:38px">💉 Vaccination card</button></div>';
  var di=card.querySelector('#grDob'),ag=card.querySelector('#grAge');function upd(){if(di.value){rx.dob=di.value;var m=months(di.value,rx.date);ag.textContent='Age '+ageTxt(m);var a=root.querySelector('#rxA');if(a&&!a.value)a.value=m<24?Math.floor(m)+'M':Math.floor(m/12)+''}else ag.textContent=''}
  di.onchange=upd;upd();card.querySelector('#grG').onclick=function(){growth(rx)};card.querySelector('#grV').onclick=function(){vaxCard(rx)}}
function hook(){if(!window.RxPad)return false;var cur=RxPad.onDraw;if(cur&&cur._gr)return true;
  var f=function(root,rx,api){if(cur)try{cur(root,rx,api)}catch(e){console.warn(e)}try{onDraw(root,rx,api)}catch(e){console.warn('growth',e)}};
  f._gr=1;if(cur)for(var k in cur)if(k.charAt(0)==='_')f[k]=1;RxPad.onDraw=f;return true}
setTimeout(hook,100);setInterval(function(){if(window.RxPad&&RxPad.onDraw&&!RxPad.onDraw._gr)hook()},3000);
window.Growth={VAX:VAX,points:points,chart:chart,months:months};
})();
