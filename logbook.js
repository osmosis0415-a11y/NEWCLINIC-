/* logbook.js — open a patient's shared Sugar & BP Logbook (patient app in /patient/) inside the clinic app.

   The patient makes a QR / link: <app>/#plog=<id>.<key>.<database host>. The encrypted snapshot is read from
   https://<host>/share/<id>.json (public by unguessable id, expires) and decrypted here with the key that is
   only in the link. Nothing is stored in the clinic's cloud unless the doctor attaches the summary to the Rx.

   Rx pad → "📲 Patient's home logbook" → scan the QR (or paste the link) → graphs + diary →
   "Attach summary to this prescription" (rx.logbook; a one-line summary is added to the printed vitals line).
   Opening a #plog link directly also works (after unlocking the app).
*/
(function(){
'use strict';
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function ub(t){t=t.replace(/-/g,'+').replace(/_/g,'/');while(t.length%4)t+='=';var s=atob(t),b=new Uint8Array(s.length);for(var i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return b}
function dk(t){var d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function dshow(k){var a=k.split('-');return a[2]+'-'+a[1]}
var SL=[['f','Fasting'],['ab','PP breakfast'],['bl','Pre-lunch'],['al','PP lunch'],['bd','Pre-dinner'],['ad','PP dinner'],['bt','Bedtime'],['n','Night'],['r','Random']];

function parse(txt){var m=String(txt||'').match(/plog=([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([^&#\s]+)/);if(!m)return null;var host=decodeURIComponent(m[3]);
  if(!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebasedatabase\.app|firebaseio\.com)$/.test(host))return null;return{id:m[1],key:m[2],host:host}}
async function fetchSnap(p){var r=await fetch('https://'+p.host+'/share/'+p.id+'.json',{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);var o=await r.json();
  if(!o||!o.c)throw new Error('This link was stopped by the patient or does not exist.');if(o.exp&&o.exp<Date.now())throw new Error('This link has expired. Ask the patient to make a new QR.');
  var k=await crypto.subtle.importKey('raw',ub(p.key),'AES-GCM',false,['decrypt']),pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:ub(o.iv)},k,ub(o.c));return JSON.parse(new TextDecoder().decode(pt))}

function summary(s){var avg=function(a){return a.length?Math.round(a.reduce(function(x,y){return x+y},0)/a.length):null};
  var f=s.sugar.filter(function(x){return x[1]==='f'}).map(function(x){return x[2]}),pp=s.sugar.filter(function(x){return/^a/.test(x[1])}).map(function(x){return x[2]});
  var lows=s.sugar.filter(function(x){return x[2]<70||x[3]}).length,bp=s.bp.slice(-7),wt=s.wt.length?s.wt[s.wt.length-1][1]:null,days=Math.round((s.made-s.from)/864e5);
  return{days:days,n:s.sugar.length,fast:avg(f),pp:avg(pp),lows:lows,bpS:avg(bp.map(function(x){return x[1]})),bpD:avg(bp.map(function(x){return x[2]})),wt:wt,doses:s.dose.length}}
function line(sm){return'Home log ('+sm.days+' d, '+sm.n+' readings): fasting avg '+(sm.fast==null?'—':sm.fast)+', post-meal avg '+(sm.pp==null?'—':sm.pp)+', lows '+sm.lows+(sm.bpS?', BP avg '+sm.bpS+'/'+sm.bpD:'')+(sm.wt?', wt '+sm.wt+' kg':'')}
function chart(pts,W,H,c2){if(pts.length<1)return'<p style="color:#64748b">No readings.</p>';var ys=[];pts.forEach(function(p){ys.push(p[1]);if(p[2]!=null)ys.push(p[2])});var lo=Math.min.apply(0,ys.concat([60])),hi=Math.max.apply(0,ys);if(hi===lo)hi++;
  var t0=pts[0][0],t1=pts[pts.length-1][0]||t0+1;if(t1===t0)t1=t0+1;var x=function(t){return 28+(t-t0)*(W-34)/(t1-t0)},y=function(v){return H-14-(v-lo)*(H-22)/(hi-lo)};
  var g='';for(var i=0;i<=3;i++){var v=lo+(hi-lo)*i/3;g+='<line x1="28" x2="'+(W-4)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#e2e8f0"/><text x="2" y="'+(y(v)+3)+'" font-size="9" fill="#64748b">'+Math.round(v)+'</text>'}
  var dots=function(k,col){return pts.filter(function(p){return p[k]!=null}).map(function(p){return'<circle cx="'+x(p[0]).toFixed(1)+'" cy="'+y(p[k]).toFixed(1)+'" r="2.6" fill="'+(p.col||col)+'"/>'}).join('')};
  return'<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;background:#fff">'+g+(lo<70?'<line x1="28" x2="'+(W-4)+'" y1="'+y(70)+'" y2="'+y(70)+'" stroke="#dc2626" stroke-dasharray="4 3"/>':'')+dots(1,'#0369a1')+(c2?dots(2,c2):'')+'</svg>'}

async function view(p,rx){var s;try{s=await fetchSnap(p)}catch(e){return Swal.fire({icon:'error',title:'Could not open the logbook',text:String(e.message||e)})}
  var sm=summary(s),days=[];for(var i=0;i<14;i++)days.push(dk(s.made-i*864e5));
  var diary='<div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:11px;width:100%"><tr><th>Date</th>'+SL.slice(0,8).map(function(x){return'<th style="border:1px solid #e2e8f0">'+x[1]+'</th>'}).join('')+'<th>BP</th></tr>'+
   days.map(function(d){var row=SL.slice(0,8).map(function(sl){return'<td style="border:1px solid #e2e8f0;text-align:center">'+s.sugar.filter(function(x){return x[1]===sl[0]&&dk(x[0])===d}).map(function(x){return'<span style="'+(x[2]<70?'color:#b91c1c;font-weight:800':x[2]>=300?'color:#b45309;font-weight:800':'')+'">'+x[2]+'</span>'}).join(' ')+'</td>'}).join('');
     return'<tr><td style="border:1px solid #e2e8f0"><b>'+dshow(d)+'</b></td>'+row+'<td style="border:1px solid #e2e8f0">'+s.bp.filter(function(x){return dk(x[0])===d}).map(function(x){return x[1]+'/'+x[2]}).join(' ')+'</td></tr>'}).join('')+'</table></div>';
  var sug=s.sugar.map(function(x){var o=[x[0],x[2]];o.col=x[1]==='f'?'#0369a1':/^a/.test(x[1])?'#ea580c':'#64748b';return o}).sort(function(a,b){return a[0]-b[0]});
  var html='<div style="text-align:left;font-size:.82rem"><p><b>'+esc(s.name||'Patient')+'</b> · last '+sm.days+' days · made '+new Date(s.made).toLocaleString()+'</p>'+
   '<p style="background:#f0f9ff;padding:.5rem;border-radius:.6rem">'+esc(line(sm))+' · doses logged '+sm.doses+'</p>'+
   '<b>Sugar</b> <small><span style="color:#0369a1">●</span> fasting <span style="color:#ea580c">●</span> post-meal <span style="color:#64748b">●</span> other</small>'+chart(sug,520,170)+
   (s.bp.length?'<b>BP</b> <small><span style="color:#0369a1">●</span> systolic <span style="color:#7c3aed">●</span> diastolic</small>'+chart(s.bp.map(function(x){return[x[0],x[1],x[2]]}),520,130,'#7c3aed'):'')+
   (s.wt.length?'<b>Weight</b>'+chart(s.wt.map(function(x){return[x[0],x[1]]}),520,110):'')+
   '<b>Diary (14 days)</b>'+diary+(s.meds.length?'<p><b>Patient\'s medicine list:</b> '+s.meds.map(function(m){return esc(m[0]+(m[1]?' '+m[1]:'')+(m[2]?' ('+m[2]+')':''))}).join('; ')+'</p>':'')+
   '<p style="color:#64748b;font-size:11px">Patient-entered home readings, not verified by the clinic.</p></div>';
  var r=await Swal.fire({title:'📲 Home logbook',html:html,showCancelButton:true,cancelButtonText:'Close',showConfirmButton:!!rx,confirmButtonText:'Attach summary to this prescription'});
  try{L('Patient logbook viewed ('+sm.n+' readings)')}catch(e){}
  if(r.isConfirmed&&rx){rx.logbook={at:Date.now(),from:s.from,made:s.made,sum:sm};var t=line(sm);rx.vitTxt=(rx.vitTxt?rx.vitTxt+' · ':'')+t;var cc=document.getElementById('rxCC');try{if(window.toast)toast('Attached. It prints with the vitals line.')}catch(e){}}}

async function scan(rx){var r=await Swal.fire({title:'📲 Patient\'s home logbook',html:'<div id="lbCam" style="width:100%;min-height:240px;background:#0f172a;border-radius:.8rem"></div><input id="lbIn" class="swal2-input" placeholder="…or paste the link the patient sent">',
   showCancelButton:true,confirmButtonText:'Open',didOpen:function(){try{var q=new Html5Qrcode('lbCam');window._lbQ=q;q.start({facingMode:'environment'},{fps:10,qrbox:220},function(txt){var p=parse(txt);if(p){q.stop().catch(function(){});document.getElementById('lbIn').value=txt;document.querySelector('.sw-pop .sw-ok').click()}},function(){}).catch(function(){document.getElementById('lbCam').innerHTML='<p style="color:#fff;padding:1rem">Camera not available. Paste the link.</p>'})}catch(e){}},
   preConfirm:function(){var p=parse(document.getElementById('lbIn').value);if(!p)return Swal.showValidationMessage('Not a logbook QR/link');return p}});
  try{window._lbQ&&window._lbQ.stop().catch(function(){})}catch(e){}
  if(r.isConfirmed)view(r.value,rx)}

/* Rx pad button */
function onDraw(root,rx){var old=root.querySelector('#lbBtn');if(old)old.remove();var v=root.querySelector('#vitCard')||(root.querySelector('#rxCC')&&root.querySelector('#rxCC').closest('.cd'));if(!v)return;
  var b=document.createElement('button');b.id='lbBtn';b.type='button';b.style.cssText='margin:6px 0;min-height:38px';b.textContent=rx.logbook?'📲 Home logbook ✓ attached (open another)':'📲 Patient\'s home logbook (scan QR)';b.onclick=function(){scan(rx)};
  (root.querySelector('#vitCard')||v).appendChild(b)}
function hook(){if(!window.RxPad)return false;var cur=RxPad.onDraw;if(cur&&cur._lb)return true;
  var f=function(root,rx,api){if(cur)try{cur(root,rx,api)}catch(e){console.warn(e)}try{onDraw(root,rx,api)}catch(e){console.warn('logbook',e)}};
  f._lb=1;if(cur)for(var k in cur)if(k.charAt(0)==='_')f[k]=1;RxPad.onDraw=f;return true}
setTimeout(hook,120);setInterval(function(){if(window.RxPad&&RxPad.onDraw&&!RxPad.onDraw._lb)hook()},3000);

/* a #plog link opened directly */
var pending=parse(location.hash);if(pending){try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}addEventListener('scc-unlocked',function(){if(pending){var p=pending;pending=null;setTimeout(function(){view(p,null)},800)}})}
window.Logbook={parse:parse,fetchSnap:fetchSnap,summary:summary,line:line,view:view,scan:scan};
})();
