/* compliance.js — DPDP Act 2023 / DPDP Rules 2025 helpers for the clinic app.
   Not legal advice: these are the in-app tools a clinic needs to run its own compliance.
   The clinic is the Data Fiduciary; the software provider is its Data Processor (see dpa.html).

   What it adds:
   1. Consent at registration: a tick box in every registration form (Walk-in and Scan).
      Returning patients (same mobile, consent already on file) are pre-ticked.
      The record is stored on the patient's visit: p.cons = {v, ts, by, m, r}.
   2. Admin portal → 🔏 Privacy & patient rights:
      - Patient data request (find by mobile/name) → export, correct, erase identity
      - Consent settings, retention period, run clean-up
      - Breach register (no patient data in it)
      - Record of processing (what is stored where) for the clinic's files
   3. Retention: identities in records older than the set period (default 3 years) are anonymised
      automatically once a day (clinical facts kept for statistics, names/phones removed).
   4. Legal acceptance: the Admin accepts the Terms of Service and the Data Processing Agreement
      (versioned) once per clinic. Until then a banner shows; clinical work is never blocked.

   Uses globals from index.html: S, A, RXREC, ROLE, L, commit, loadHist, HIST, SIGS, QK, CR.
*/
(function(){
'use strict';
var NOTICE_VER='2026-12-v1',TERMS_VER='2026-12-v1',DPA_VER='2026-12-v1';
window.SCC_LEGAL={notice:NOTICE_VER,terms:TERMS_VER,dpa:DPA_VER};
var PENDING=null;

function e(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function el(id){return document.getElementById(id)}
function C(){S.cpl=S.cpl||{};var c=S.cpl;if(!c.mode)c.mode='tick';if(c.research==null)c.research=false;if(!c.years)c.years=3;if(!c.breaches)c.breaches=[];return c}
function role(){try{return ROLE}catch(x){return null}}
function log(t){try{L('Privacy: '+t)}catch(x){}}
function digits(s){return String(s||'').replace(/\D/g,'').slice(-10)}
function mask(ph){ph=digits(ph);return ph?('••••••'+ph.slice(-4)):'no mobile'}
function toastI(t,i){try{toast(t,i||'success')}catch(x){}}
function save(){try{commit()}catch(x){console.warn("cpl save",x)}}

/* ---------- all patient-identifying records ---------- */
function visits(){var a=[];try{a=a.concat(S.q||[])}catch(x){}try{a=a.concat(S.arch||[])}catch(x){}return a}
function rxs(){try{return RXREC||[]}catch(x){return[]}}
function hasConsent(ph){ph=digits(ph);if(!ph)return false;return visits().some(function(v){return digits(v.phone)===ph&&v.cons&&v.cons.m==='tick'})}

/* ---------- 1. consent box in registration forms ---------- */
function injectConsent(pop){
  var name=pop.querySelector('#sn1');if(!name||pop.querySelector('#ccons'))return;
  var c=C();if(c.mode==='off')return;
  var box=document.createElement('div');box.id='ccons';
  box.style.cssText='text-align:left;margin:.5rem 0 .2rem;padding:.55rem .65rem;border:1.5px solid #0284c7;border-radius:.7rem;background:#f0f9ff;font-size:.8rem;line-height:1.35';
  box.innerHTML='<label style="display:flex;gap:.5rem;align-items:flex-start;cursor:pointer"><input type="checkbox" id="ccok" style="width:1.3rem;height:1.3rem;flex:0 0 auto;margin-top:.1rem">'+
    '<span><b>Patient (or attendant) agreed</b> to the clinic privacy notice for treatment records.<br><span lang="te">రోగి గోప్యతా నోటీసుకు అంగీకరించారు.</span> <a href="privacy.html" target="_blank" rel="noopener" style="color:#0369a1">Read notice</a></span></label>'+
    (c.research?'<label style="display:flex;gap:.5rem;align-items:flex-start;margin-top:.45rem;cursor:pointer"><input type="checkbox" id="ccres" style="width:1.1rem;height:1.1rem;flex:0 0 auto"><span><i>Optional:</i> also agreed to anonymised use for research / service improvement.</span></label>':'')+
    '<div id="ccret" style="display:none;color:#047857;margin-top:.3rem">✓ Consent already on file for this mobile.</div>';
  name.insertAdjacentElement('afterend',box);
  var ph=pop.querySelector('#sph1');
  function chk(){if(ph&&hasConsent(ph.value)){el('ccok').checked=true;el('ccret').style.display='block'}else{el('ccret').style.display='none'}}
  if(ph){ph.addEventListener('input',chk);ph.addEventListener('change',chk)}chk();
}
/* Gate: wrap Swal.fire so registration dialogs (they contain #sn1) need the consent tick before their own
   preConfirm runs. Works for the OK button and the Enter key alike. */
function wrapSwal(){if(!window.Swal||Swal._cpl)return;var f=Swal.fire;
  Swal.fire=function(o){
    if(o&&typeof o==='object'&&typeof o.html==='string'&&o.html.indexOf('id="sn1"')>=0&&C().mode!=='off'){
      var pc=o.preConfirm;o=Object.assign({},o,{preConfirm:function(v){var t=el('ccok');
        if(t&&!t.checked){Swal.showValidationMessage('Tick the consent box first (or Cancel). / ముందు అంగీకారం టిక్ చేయండి.');return}
        PENDING={v:NOTICE_VER,ts:Date.now(),by:role(),m:t?'tick':'notice',r:!!(el('ccres')&&el('ccres').checked)};
        return pc?pc(v):v}})}
    return f.apply(this,[o].concat([].slice.call(arguments,1)))};
  Swal._cpl=1}
new MutationObserver(function(){var p=document.querySelector('.swal2-popup');if(p)injectConsent(p)}).observe(document.documentElement,{childList:true,subtree:true});

function wrapAdd(){
  if(!window.A||!A.add||A.add._cpl)return false;var orig=A.add;
  A.add=function(o){o=o||{};var c=C();
    if(!o.cons){if(PENDING&&Date.now()-PENDING.ts<120e3){o.cons=PENDING}else if(c.mode!=='off'){o.cons={v:NOTICE_VER,ts:Date.now(),by:role(),m:hasConsent(o.phone)?'tick':'notice'}}}
    PENDING=null;return orig.apply(this,arguments)};
  A.add._cpl=1;return true}

/* ---------- 2. patient data requests ---------- */
async function request(){
  var r=await Swal.fire({title:'🔏 Patient data request',html:'<p style="font-size:.82rem;text-align:left">A patient (or their nominee) may ask to <b>see</b>, <b>correct</b> or <b>erase</b> their data. Verify their identity first (ID or the registered mobile).</p><input id="cq" class="swal2-input" placeholder="Mobile number or full name">',
    showCancelButton:true,confirmButtonText:'Find',preConfirm:function(){var v=el('cq').value.trim();if(v.length<3)return Swal.showValidationMessage('Type at least 3 characters');return v}});
  if(!r.isConfirmed)return;
  try{if(typeof loadHist==='function')await loadHist()}catch(x){}
  var q=r.value,d=digits(q),up=q.toUpperCase();
  function mt(name,ph){return d.length>=6?digits(ph)===d.slice(-10):String(name||'').toUpperCase().trim()===up}
  var V=visits().filter(function(v){return mt(v.name,v.phone)}),R=rxs().filter(function(x){return x.p&&mt(x.p.name,x.p.phone)});
  if(!V.length&&!R.length){Swal.fire({icon:'info',title:'No records found',text:'Nothing matches "'+q+'". Try the mobile number.'});return}
  var names={};V.forEach(function(v){if(v.name)names[v.name]=1});R.forEach(function(x){if(x.p.name)names[x.p.name]=1});
  var a=await Swal.fire({title:'Records found',html:'<div style="text-align:left;font-size:.85rem">Names: <b>'+e(Object.keys(names).join(', ')||'(none)')+'</b><br>Visits: <b>'+V.length+'</b> · Prescriptions: <b>'+R.length+'</b><br>Consent on file: <b>'+(V.some(function(v){return v.cons&&v.cons.m==='tick'})?'Yes':'Notice only / none')+'</b></div>',
    showDenyButton:true,showCancelButton:true,confirmButtonText:'⬇ Export (give a copy)',denyButtonText:'✏ Correct',cancelButtonText:'More…'});
  if(a.isConfirmed)return exportData(q,V,R);
  if(a.isDenied)return correct(V,R);
  if(a.dismiss==='cancel'){var b=await Swal.fire({title:'Erase identity?',html:'<div style="text-align:left;font-size:.82rem">Names, mobile numbers and places are removed from <b>'+V.length+'</b> visits and <b>'+R.length+'</b> prescriptions. Diagnoses and medicines stay, without identity, for clinic statistics.<br><br><b>Medical records may legally need to be kept for some years</b> (e.g. NMC/IMC rules). If the treatment was recent, record the request and erase once the retention period ends.<br><br>Type <b>ERASE</b> to confirm.</div><input id="cer" class="swal2-input">',
     icon:'warning',showCancelButton:true,confirmButtonText:'Erase identity',preConfirm:function(){if(el('cer').value.trim()!=='ERASE')return Swal.showValidationMessage('Type ERASE');return 1}});
    if(b.isConfirmed){anon(V,R,'erase');log('identity erased on request ('+mask(d||'')+', '+V.length+' visits, '+R.length+' Rx)');toastI('Identity erased')}}
}
function exportData(q,V,R){
  var strip=function(o){var c=JSON.parse(JSON.stringify(o));delete c._t;return c};
  var out={exportedAt:new Date().toISOString(),clinic:(S.cfg&&S.cfg.name)||'',notice:NOTICE_VER,request:q,visits:V.map(strip),prescriptions:R.map(strip)};
  var blob=new Blob([JSON.stringify(out,null,2)],{type:'application/json'}),a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='patient-data-'+(digits(q)||'export')+'-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},2000);
  log('data exported on request ('+mask(digits(q))+')');
  Swal.fire({icon:'success',title:'Exported',html:'<p style="font-size:.85rem">The file is in Downloads. Give it to the patient on a pen drive or print the prescriptions from Records. <b>Do not send it over WhatsApp groups or unencrypted email.</b></p>'})}
async function correct(V,R){
  var s=V[V.length-1]||{},p=(R[R.length-1]||{}).p||{};
  var r=await Swal.fire({title:'Correct details',html:'<input id="cn" class="swal2-input" placeholder="Name" value="'+e(s.name||p.name||'')+'"><input id="cph" class="swal2-input" inputmode="tel" placeholder="Mobile" value="'+e(s.phone||p.phone||'')+'"><input id="cpl" class="swal2-input" placeholder="Place" value="'+e(s.place||p.place||'')+'">',
    showCancelButton:true,confirmButtonText:'Save in all '+(V.length+R.length)+' records',preConfirm:function(){return{name:el('cn').value.trim(),phone:el('cph').value.trim(),place:el('cpl').value.trim()}}});
  if(!r.isConfirmed)return;var v=r.value;
  V.forEach(function(x){x.name=v.name;x.phone=v.phone;x.place=v.place});R.forEach(function(x){x.p.name=v.name;x.p.phone=v.phone;x.p.place=v.place;x.ts=Date.now()});
  persist(V,R);log('details corrected on request ('+mask(v.phone)+')');toastI('Corrected')}

/* anonymise: keep clinical facts, drop identity */
function anon(V,R,why){var now=Date.now();
  V.forEach(function(x){x.name='';x.phone='';x.place='';x.anon=now;x.anonWhy=why});
  R.forEach(function(x){if(x.p){x.p.name='';x.p.phone='';x.p.place=''}x.anon=now;x.anonWhy=why;x.ts=now});persist(V,R)}
function persist(V,R){ // force the monthly history parts that changed to be rewritten (encrypted)
  try{var mk={A:function(x){return String(x.scanDate||'old').slice(0,7)},R:function(x){return String(x.date||'old').slice(0,7)}};
    V.forEach(function(x){delete SIGS.A[mk.A(x)]});R.forEach(function(x){delete SIGS.R[mk.R(x)]});QK.A='';QK.R=''}catch(x){}
  try{RxPad.setRecords&&RxPad.setRecords(RXREC)}catch(x){}
  try{if(window.CloudSync&&CloudSync.rxPut)R.forEach(function(x){CloudSync.rxPut(x)})}catch(x){}
  save()}

/* ---------- 3. retention ---------- */
function cutoff(){var y=C().years;var d=new Date();d.setFullYear(d.getFullYear()-y);return d.toISOString().slice(0,10)}
async function retention(manual){
  if(role()!=='adm'&&!manual)return 0;
  try{if(typeof loadHist==='function')await loadHist()}catch(x){}
  var cut=cutoff();
  var V=(S.arch||[]).filter(function(v){return !v.anon&&(v.name||v.phone)&&String(v.scanDate||'9999')<cut});
  var R=rxs().filter(function(x){return !x.anon&&x.p&&(x.p.name||x.p.phone)&&String(x.date||'9999')<cut});
  if(V.length||R.length){anon(V,R,'retention');log('retention clean-up: '+V.length+' visits, '+R.length+' Rx older than '+cut+' anonymised')}
  var c=C();c.lastRet=Date.now();save();return V.length+R.length}
function retentionDaily(){var c=C();if(Date.now()-(c.lastRet||0)>20*3600e3)retention(false).catch(function(){})}

/* ---------- breach register ---------- */
async function breaches(){var c=C();
  var list=c.breaches.slice().reverse().map(function(b){return'<div style="border-bottom:1px solid #e2e8f0;padding:.35rem 0"><b>'+e(b.found)+'</b> · '+e(b.what)+'<br><small>Records: '+e(b.n||'?')+' · Board told: '+e(b.board||'not yet')+' · Patients told: '+e(b.pts||'not yet')+'</small></div>'}).join('')||'<i>No incidents recorded.</i>';
  var r=await Swal.fire({title:'🚨 Breach register',html:'<div style="text-align:left;font-size:.8rem;max-height:40vh;overflow:auto">'+list+'</div><p style="font-size:.76rem;text-align:left;background:#fef2f2;padding:.5rem;border-radius:.5rem;margin-top:.6rem">If patient data is lost, stolen, sent to the wrong person or accessed without permission (e.g. a lost phone), the clinic must inform the <b>Data Protection Board</b> and the <b>affected patients</b> without delay; the DPDP Rules ask for a detailed report within 72 hours. Confirm the current timelines with your lawyer. No patient names here.</p>',
    showCancelButton:true,confirmButtonText:'＋ Record an incident',cancelButtonText:'Close'});
  if(!r.isConfirmed)return;
  var t=new Date().toISOString().slice(0,16).replace('T',' ');
  var f=await Swal.fire({title:'Record incident',html:'<input id="bf" class="swal2-input" value="'+t+'" placeholder="When found"><textarea id="bw" class="swal2-input" style="height:4.5rem" placeholder="What happened (no patient names)"></textarea><input id="bn" class="swal2-input" inputmode="numeric" placeholder="About how many patients affected"><textarea id="ba" class="swal2-input" style="height:4.5rem" placeholder="Action taken (e.g. phone blocked via Lost/stolen, passwords changed)"></textarea><input id="bb" class="swal2-input" placeholder="Date Board informed"><input id="bp" class="swal2-input" placeholder="Date patients informed">',
    showCancelButton:true,confirmButtonText:'Save',preConfirm:function(){if(!el('bw').value.trim())return Swal.showValidationMessage('Describe what happened');return{found:el('bf').value,what:el('bw').value.trim(),n:el('bn').value,act:el('ba').value,board:el('bb').value,pts:el('bp').value,by:role(),at:Date.now()}}});
  if(f.isConfirmed){c.breaches.push(f.value);c.at=Date.now();save();share();log('breach recorded');toastI('Incident recorded')}}

/* ---------- record of processing ---------- */
function processing(){
  var cf={};try{cf=window.CloudSync?CloudSync.conf():{}}catch(x){}
  var db=String(cf.databaseURL||''),reg=(db.match(/\.([a-z]+-[a-z]+\d)\.firebasedatabase/)||[])[1]||(db?'us-central1 (default)':'');
  var h='<div style="text-align:left;font-size:.8rem;line-height:1.45">'+
   '<b>Data Fiduciary:</b> '+e((S.cfg&&S.cfg.name)||'(clinic name not set)')+'<br>'+
   '<b>Purpose:</b> registration, queue, prescriptions, billing, follow-up, legal record keeping.<br>'+
   '<b>Data:</b> name, mobile, age, sex, place, visit dates, diagnoses, prescriptions, fees.<br>'+
   '<b>On this device:</b> encrypted (AES-GCM, key from PIN/password).<br>'+
   '<b>Cloud:</b> '+(db?'Firebase project <b>'+e(cf.projectId)+'</b>, region <b>'+e(reg)+'</b>. Prescriptions kept 45 days in the cloud, encrypted with the clinic key.':'not connected')+'<br>'+
   '<b>Backups:</b> encrypted files; hard-disk folder if set.<br>'+
   '<b>Retention:</b> identity removed after <b>'+C().years+' years</b> (last run: '+(C().lastRet?new Date(C().lastRet).toLocaleDateString():'never')+').<br>'+
   '<b>Consent mode:</b> '+e(C().mode)+' · notice version '+NOTICE_VER+'<br>'+
   '<b>Legal acceptance:</b> '+(S.legal?('Terms '+e(S.legal.terms)+', DPA '+e(S.legal.dpa)+' accepted by '+e(S.legal.name)+' on '+new Date(S.legal.ts).toLocaleDateString()):'<span style="color:#b91c1c">not yet</span>')+'<br>'+
   (reg&&!/asia-south/.test(reg)?'<p style="background:#fffbeb;padding:.4rem;border-radius:.4rem;margin-top:.4rem">Cloud data is stored outside India ('+e(reg)+'). The DPDP Act allows this except to countries the Government restricts, but say so in your privacy notice (already included).</p>':'')+
   '</div>';
  Swal.fire({title:'📋 Record of processing',html:h,confirmButtonText:'Print',showCancelButton:true,cancelButtonText:'Close'}).then(function(r){if(r.isConfirmed){var w=window.open('','_blank');if(w){w.document.write('<title>Record of processing</title><body style="font-family:sans-serif;max-width:700px;margin:2rem auto">'+h+'</body>');w.document.close();w.print()}}})}

/* ---------- settings ---------- */
async function settings(){var c=C();
  var r=await Swal.fire({title:'Consent & retention',html:'<div style="text-align:left;font-size:.82rem">'+
   '<label>Consent at registration</label><select id="cm" class="swal2-select" style="width:100%"><option value="tick"'+(c.mode==='tick'?' selected':'')+'>Tick box required (recommended)</option><option value="notice"'+(c.mode==='notice'?' selected':'')+'>Notice only (printed notice; consent not ticked)</option></select>'+
   '<label style="display:flex;gap:.5rem;margin:.6rem 0"><input type="checkbox" id="crs"'+(c.research?' checked':'')+'> Ask optional consent for anonymised research use</label>'+
   '<label>Privacy contact (printed on the notice)</label><input id="ccn" class="swal2-input" placeholder="Name" value="'+e(c.contactName||'')+'"><input id="ccp" class="swal2-input" inputmode="tel" placeholder="Phone" value="'+e(c.contactPhone||'')+'">'+
   '<label>Keep patient identity for (years)</label><input id="cy" class="swal2-input" type="number" min="3" max="30" value="'+c.years+'">'+
   '<p class="m" style="font-size:.74rem">Minimum 3 years (medical record keeping). After this, names and mobiles are removed automatically; clinical data stays without identity.</p></div>',
   showCancelButton:true,confirmButtonText:'Save',showDenyButton:true,denyButtonText:'Run clean-up now',
   preConfirm:function(){return{contactName:el('ccn').value.trim(),contactPhone:el('ccp').value.trim(),mode:el('cm').value,research:el('crs').checked,years:Math.max(3,Math.min(30,+el('cy').value||3))}}});
  if(r.isConfirmed){Object.assign(c,r.value);c.at=Date.now();save();share();log('settings: consent '+c.mode+', retention '+c.years+'y');toastI('Saved')}
  if(r.isDenied){var n=await retention(true);Swal.fire({icon:'success',title:'Clean-up done',text:n+' old records anonymised.'})}}

async function menu(){
  if(role()!=='adm'){toastI('Only Admin','warning');return}
  var r=await Swal.fire({title:'🔏 Privacy & patient rights',html:'<div style="display:grid;gap:.5rem">'+
    '<button class="cplm" style="border:0;border-radius:.9rem;padding:.75rem 1rem;font:inherit;font-weight:700;color:#fff;background:#0284c7;cursor:pointer;min-height:2.75rem;width:100%" id="m1">👤 Patient data request</button>'+
    '<button class="cplm" style="border:0;border-radius:.9rem;padding:.75rem 1rem;font:inherit;font-weight:700;color:#fff;background:#0284c7;cursor:pointer;min-height:2.75rem;width:100%" id="m2">⚙ Consent & retention</button>'+
    '<button class="cplm" style="border:0;border-radius:.9rem;padding:.75rem 1rem;font:inherit;font-weight:700;color:#fff;background:#0284c7;cursor:pointer;min-height:2.75rem;width:100%" id="m3">🚨 Breach register</button>'+
    '<button class="cplm" style="border:0;border-radius:.9rem;padding:.75rem 1rem;font:inherit;font-weight:700;color:#fff;background:#0284c7;cursor:pointer;min-height:2.75rem;width:100%" id="m4">📋 Record of processing</button>'+
    '<button class="cplm" style="border:0;border-radius:.9rem;padding:.75rem 1rem;font:inherit;font-weight:700;color:#fff;background:#0284c7;cursor:pointer;min-height:2.75rem;width:100%" id="m5">📜 Terms & DPA</button>'+
    '<a href="privacy.html" target="_blank" rel="noopener" style="font-size:.85rem">Open privacy notice (print for reception)</a></div>',
    showConfirmButton:false,showCancelButton:true,cancelButtonText:'Close',didOpen:function(){
      [['m1',request],['m2',settings],['m3',breaches],['m4',processing],['m5',function(){legal(true)}]].forEach(function(p){el(p[0]).onclick=function(){Swal.close();setTimeout(p[1],150)}})}})}

/* ---------- 4. legal acceptance ---------- */
async function legal(force){
  if(role()!=='adm')return;
  var ok=S.legal&&S.legal.terms===TERMS_VER&&S.legal.dpa===DPA_VER;
  if(ok&&!force)return;
  var r=await Swal.fire({title:'📜 Terms & Data Processing Agreement',allowOutsideClick:false,html:'<div style="text-align:left;font-size:.82rem">'+
    (ok?'<p style="color:#047857">Accepted by <b>'+e(S.legal.name)+'</b> on '+new Date(S.legal.ts).toLocaleString()+'.</p>':'<p>Before using this software with patient data, the clinic must accept:</p>')+
    '<ul style="padding-left:1.1rem"><li><a href="terms.html" target="_blank" rel="noopener">Terms of Service</a> (v'+TERMS_VER+')</li><li><a href="dpa.html" target="_blank" rel="noopener">Data Processing Agreement</a> (v'+DPA_VER+'): the clinic controls its patient data; the software provider only processes it for the clinic.</li></ul>'+
    (ok?'':'<input id="ln" class="swal2-input" placeholder="Full name of the person accepting"><input id="lr" class="swal2-input" placeholder="Role (e.g. Owner doctor)"><label style="display:flex;gap:.5rem;margin-top:.4rem"><input type="checkbox" id="lc"> I have read both and accept them on behalf of the clinic.</label>')+'</div>',
    showCancelButton:true,cancelButtonText:ok?'Close':'Later',showConfirmButton:!ok,confirmButtonText:'Accept',
    preConfirm:function(){if(!el('lc').checked)return Swal.showValidationMessage('Tick to accept');var n=el('ln').value.trim();if(n.length<3)return Swal.showValidationMessage('Enter the full name');return{name:n,role:el('lr').value.trim()}}});
  if(r.isConfirmed){S.legal={terms:TERMS_VER,dpa:DPA_VER,name:r.value.name,role:r.value.role,ts:Date.now(),dev:(function(){try{return localStorage.getItem('scc_device_name')||''}catch(x){return''}})()};save();share();log('Terms '+TERMS_VER+' and DPA '+DPA_VER+' accepted by '+r.value.name);toastI('Accepted');banner()}}
function banner(){var b=el('cplBan'),need=!(S.legal&&S.legal.terms===TERMS_VER&&S.legal.dpa===DPA_VER);
  if(!need){if(b)b.remove();return}
  if(b)return;b=document.createElement('div');b.id='cplBan';b.style.cssText='background:#fef3c7;color:#78350f;font-size:.8rem;padding:.45rem .8rem;text-align:center;cursor:pointer';
  b.textContent='📜 Admin: accept the Terms & Data Processing Agreement (Admin portal → 🔏 Privacy).';b.onclick=function(){if(role()==='adm')legal(true);else toastI('Ask the Admin to log in','info')};
  document.body.insertBefore(b,document.body.firstChild)}

/* ---------- Admin portal button + boot ---------- */
function addButton(){var g=document.querySelector('#set .grid');if(!g||el('cplBtn'))return;
  var b=document.createElement('button');b.id='cplBtn';b.type='button';b.className='g';b.textContent='🔏 Privacy & patient rights (DPDP)';b.onclick=menu;g.appendChild(b)}
function wrapMeta(){if(!window.A||!A.metaIn||A.metaIn._cpl)return;var o=A.metaIn;
  A.metaIn=function(m){try{if(m&&m.rxCls&&typeof m.rxCls==='object'){S.rxCls=S.rxCls||{};for(var g in m.rxCls){var x=m.rxCls[g];if(x&&(!S.rxCls[g]||(x.at||0)>(S.rxCls[g].at||0)))S.rxCls[g]=x}}if(m&&m.legal&&m.legal.ts&&(!S.legal||m.legal.ts>S.legal.ts))S.legal=m.legal;
    if(m&&m.cpl&&(m.cpl.at||0)>((S.cpl&&S.cpl.at)||0)){var c=C();['mode','research','years','at','contactName','contactPhone'].forEach(function(k){if(m.cpl[k]!=null)c[k]=m.cpl[k]});
      var have={};c.breaches.forEach(function(b){have[b.at]=1});(m.cpl.breaches||[]).forEach(function(b){if(b&&!have[b.at])c.breaches.push(b)})}
    banner()}catch(x){}return o.apply(this,arguments)};A.metaIn._cpl=1}
function share(){try{S.rxMetaAt=Date.now();window.CloudSync&&CloudSync.metaPut&&CloudSync.metaPut()}catch(x){}}
function boot(){wrapSwal();addButton();if(!wrapAdd())setTimeout(wrapAdd,500);wrapMeta()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
addEventListener('scc-unlocked',function(){wrapSwal();wrapAdd();wrapMeta();banner();setTimeout(function(){if(role()==='adm'){legal(false);retentionDaily()}},1500)});
setInterval(function(){try{banner();if(role()==='adm')retentionDaily()}catch(x){}},5*60e3);

window.Compliance={menu:menu,request:request,retention:retention,legal:legal,versions:window.SCC_LEGAL};
})();
