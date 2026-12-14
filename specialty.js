/* specialty.js — one app, locked to one specialty per clinic by a signed activation code.

   The provider (software seller) makes an activation code with tools/licence-generator.html
   (kept OFFLINE on the provider's own computer with the private key — never put that file in
   this repo). The code holds: clinic name, specialty, plan, expiry, licence id, signed with
   ECDSA P-256. The app checks the signature with the public key below, so a clinic cannot
   change its specialty or extend its expiry by editing the code.
   Note: this is a client-side lock. It stops normal users; a programmer who copies and edits
   the source can remove it. Real enforcement needs hosting control (e.g. a private repo).

   What a specialty changes:
   - Follow-up plans and fixed-date schedules offered on the Rx pad (followup.js)
   - Diagnosis quick-pick list on the Rx pad
   - Built-in dermatology Rx templates only for Dermatology (others start empty and learn from use)
   - Specialty name in the header and on the record of processing
   Everything else (queue, tokens, Rx printing, pharmacy, privacy tools) is the same for all.

   Expiry: banner from the expiry date; after 15 days' grace, new registrations stop
   (records, prescriptions, printing and exports keep working: patient care is never blocked).
*/
(function(){
'use strict';
/* Accepted signing keys. Key 2 (Dec 2026) is current; key 1 is kept so clinics activated
   before the key change keep working. Never remove an old key while clinics still use its codes. */
var PUBS=[
 {"kty":"EC","x":"DCNxQ9oR-Vyxl5ySVPcUH6Wz6zXfRXs-vl3mAxyEfMs","y":"ya04IhnYCvaVH-R2THSHvXnSpi_qtqqFTJccD5emHOM","crv":"P-256"},
 {"kty":"EC","x":"A25Sr5RBXMzCCWcprd_7ns6bwimOp7N18QZ2sTi4GIg","y":"crP5w98O--M5J2a-olbR5JxkKmrsLOlbP7iv0y_OO3Q","crv":"P-256"}
];
var GRACE=15;

/* plans: 'days x times'; sched: fixed-date schedules defined in followup.js */
var SPEC={
 derm:{n:'Dermatology',l:'Skin specialist',tpl:1,plans:['14x6','28x6','30x6','90x4'],sched:[],dx:['ACNE VULGARIS','TINEA CORPORIS','TINEA CRURIS','SCABIES','ECZEMA','PSORIASIS','VITILIGO','MELASMA','URTICARIA','ALOPECIA AREATA','WARTS','SEBORRHOEIC DERMATITIS','PITYRIASIS VERSICOLOR','LICHEN PLANUS']},
 gen:{n:'General Medicine / Family Physician',l:'General physician',plans:['7x4','30x6','90x4'],sched:[],dx:['FEVER','HYPERTENSION','TYPE 2 DIABETES MELLITUS','ACUTE GASTROENTERITIS','URTI','DYSPEPSIA','ANAEMIA','LOW BACK PAIN','HYPOTHYROIDISM','UTI']},
 peds:{n:'Paediatrics',l:'Child specialist',plans:['7x4','30x6','90x4'],sched:['iap'],dx:['URTI','ACUTE GASTROENTERITIS','FEVER','BRONCHIOLITIS','ACUTE OTITIS MEDIA','WORM INFESTATION','ANAEMIA','FAILURE TO THRIVE','ASTHMA','IMMUNISATION VISIT']},
 obg:{n:'Obstetrics & Gynaecology',l:'Gynaecologist',plans:['14x6','30x6','90x4'],sched:['anc','postnatal'],dx:['ANTENATAL CHECK-UP','PCOS','DYSMENORRHOEA','MENORRHAGIA','VAGINITIS','UTI IN PREGNANCY','HYPEREMESIS','POSTNATAL CHECK-UP','INFERTILITY','MENOPAUSE']},
 ortho:{n:'Orthopaedics',l:'Orthopaedic surgeon',plans:['7x4','14x6','30x6'],sched:['postop'],dx:['OSTEOARTHRITIS KNEE','LOW BACK PAIN','CERVICAL SPONDYLOSIS','FRACTURE','FROZEN SHOULDER','PLANTAR FASCIITIS','SPRAIN','TENNIS ELBOW','OSTEOPOROSIS']},
 ent:{n:'ENT',l:'ENT specialist',plans:['7x4','14x6','30x6'],sched:['postop'],dx:['ACUTE OTITIS MEDIA','CSOM','ALLERGIC RHINITIS','SINUSITIS','TONSILLITIS','WAX','VERTIGO','DNS','PHARYNGITIS']},
 eye:{n:'Ophthalmology',l:'Eye specialist',plans:['7x4','30x6','90x4','180x4'],sched:['cataract'],dx:['CATARACT','REFRACTIVE ERROR','CONJUNCTIVITIS','GLAUCOMA','DIABETIC RETINOPATHY','DRY EYE','STYE','PTERYGIUM']},
 dental:{n:'Dentistry',l:'Dental surgeon',plans:['7x4','14x6','30x12','180x4'],sched:['postop'],dx:['DENTAL CARIES','GINGIVITIS','PULPITIS','PERIODONTITIS','IMPACTED TOOTH','ROOT CANAL TREATMENT','SCALING','ORTHODONTIC REVIEW']},
 cardio:{n:'Cardiology',l:'Heart specialist',plans:['14x6','30x12','90x4'],sched:[],dx:['HYPERTENSION','CORONARY ARTERY DISEASE','HEART FAILURE','ATRIAL FIBRILLATION','DYSLIPIDAEMIA','POST-PCI FOLLOW-UP','VALVULAR HEART DISEASE']},
 diab:{n:'Diabetes & Endocrinology',l:'Diabetologist',plans:['30x12','90x4','180x4'],sched:[],dx:['TYPE 2 DIABETES MELLITUS','TYPE 1 DIABETES MELLITUS','HYPOTHYROIDISM','HYPERTHYROIDISM','OBESITY','PCOS','DIABETIC FOOT','DYSLIPIDAEMIA']},
 chest:{n:'Pulmonology / Chest',l:'Chest physician',plans:['14x6','30x6','30x12'],sched:[],dx:['ASTHMA','COPD','PULMONARY TUBERCULOSIS','PNEUMONIA','BRONCHIECTASIS','ALLERGIC RHINITIS','INTERSTITIAL LUNG DISEASE']},
 psych:{n:'Psychiatry',l:'Psychiatrist',plans:['14x6','30x6','30x12'],sched:[],dx:['DEPRESSION','ANXIETY DISORDER','INSOMNIA','BIPOLAR DISORDER','SCHIZOPHRENIA','ALCOHOL USE DISORDER','OCD','ADHD']},
 surg:{n:'General Surgery',l:'Surgeon',plans:['7x4','14x6','30x6'],sched:['postop'],dx:['HERNIA','PILES','FISSURE IN ANO','CHOLELITHIASIS','APPENDICITIS','ABSCESS','LIPOMA','VARICOSE VEINS','POST-OP REVIEW']},
 neuro:{n:'Neurology',l:'Neurologist',plans:['30x6','30x12','90x4'],sched:[],dx:['MIGRAINE','EPILEPSY','STROKE FOLLOW-UP','PARKINSONISM','PERIPHERAL NEUROPATHY','VERTIGO','HEADACHE']},
 gastro:{n:'Gastroenterology',l:'Gastroenterologist',plans:['14x6','30x6','90x4'],sched:[],dx:['GERD','IBS','FATTY LIVER','CHRONIC LIVER DISEASE','PEPTIC ULCER','IBD','HEPATITIS B']},
 uro:{n:'Urology',l:'Urologist',plans:['14x6','30x6','90x4'],sched:['postop'],dx:['RENAL STONES','BPH','UTI','STRICTURE URETHRA','ERECTILE DYSFUNCTION','HAEMATURIA']},
 nephro:{n:'Nephrology',l:'Kidney specialist',plans:['14x6','30x12','90x4'],sched:[],dx:['CHRONIC KIDNEY DISEASE','DIABETIC NEPHROPATHY','NEPHROTIC SYNDROME','HYPERTENSION','DIALYSIS REVIEW']},
 physio:{n:'Physiotherapy',l:'Physiotherapist',plans:['7x4','7x8','14x6'],sched:['postop'],dx:['LOW BACK PAIN','CERVICAL SPONDYLOSIS','FROZEN SHOULDER','KNEE OSTEOARTHRITIS','POST-STROKE REHAB','SPORTS INJURY']}
};
window.SPECIALTIES=SPEC;

function b64u(s){return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function ub(t){t=t.replace(/-/g,'+').replace(/_/g,'/');while(t.length%4)t+='=';return atob(t)}
function bytes(s){var b=new Uint8Array(s.length);for(var i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return b}
function td(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function add(k,n){var d=new Date(k+'T12:00:00');d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}

var KEYS=null;
function keys(){return KEYS||(KEYS=Promise.all(PUBS.map(function(j){return crypto.subtle.importKey('jwk',j,{name:'ECDSA',namedCurve:'P-256'},false,['verify'])})))}
/* code = base64url(utf8 json) . base64url(signature, IEEE P1363) */
async function verify(code){try{code=String(code||'').replace(/\s+/g,'');var p=code.split('.');if(p.length!==2)return null;
  var raw=ub(p[0]),sig=bytes(ub(p[1])),dat=bytes(raw),ks=await keys(),ok=false;
  for(var i=0;i<ks.length&&!ok;i++)ok=await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},ks[i],sig,dat);if(!ok)return null;
  var o=JSON.parse(decodeURIComponent(escape(raw)));if(!o||!SPEC[o.s])return null;o.code=code;return o}catch(e){return null}}
window.LicenceVerify=verify;

var LIC=null;
function stored(){try{return localStorage.getItem('scc_lic')||''}catch(e){return''}}
function store(c){try{localStorage.setItem('scc_lic',c)}catch(e){}try{S.lic=c;commit();S.rxMetaAt=Date.now();window.CloudSync&&CloudSync.metaPut&&CloudSync.metaPut()}catch(e){}}
function state(){if(!LIC)return'none';if(!LIC.e)return'ok';var t=td();if(t<=LIC.e)return'ok';return t<=add(LIC.e,GRACE)?'grace':'expired'}

/* ---------- apply specialty ---------- */
function apply(){if(!LIC)return;var sp=SPEC[LIC.s];window.SPEC_CUR=Object.assign({id:LIC.s},sp);
  try{S.cfg.spec=LIC.s}catch(e){}
  try{if(window.RxPad&&RxPad.cfg&&RxPad.setCfg){var c=RxPad.cfg();var want=!sp.tpl;if(!!c.hideBuiltIn!==want){var n=Object.assign({},c,{hideBuiltIn:want});RxPad.setCfg(n);try{S.rxCfg=n}catch(e){}}}}catch(e){}
  window.SPEC_PLANS=sp.plans;window.SPEC_SCHED=sp.sched;
  var dl=document.getElementById('spDx');if(!dl){dl=document.createElement('datalist');dl.id='spDx';document.body.appendChild(dl)}
  dl.innerHTML=sp.dx.map(function(d){return'<option value="'+esc(d)+'">'}).join('');
  if(!/·/.test(document.title))document.title=(document.title||'Clinic')+' · '+sp.n;
  banner()}
function hookRx(){if(!window.RxPad)return;var cur=RxPad.onDraw;if(cur&&cur._sp)return;
  var f=function(root,rx,api){if(cur)try{cur(root,rx,api)}catch(e){console.warn(e)}try{var dx=root.querySelector('#rxDx');if(dx&&window.SPEC_CUR)dx.setAttribute('list','spDx')}catch(e){}};
  f._sp=1;if(cur)for(var k in cur)if(k.charAt(0)==='_')f[k]=1;RxPad.onDraw=f}
setInterval(function(){if(window.RxPad&&RxPad.onDraw&&!RxPad.onDraw._sp)hookRx()},3000);

/* ---------- block new registrations only after expiry + grace ---------- */
function wrapAdd(){if(!window.A||!A.add||A.add._sp)return;var o=A.add;
  A.add=function(){if(state()==='expired'||state()==='none'){try{Swal.fire({icon:'warning',title:'Licence not active',text:'New registrations are paused. Records, prescriptions and printing still work. Contact your software provider to renew.'})}catch(e){}throw new Error('licence')}return o.apply(this,arguments)};A.add._sp=1}

function banner(){var b=document.getElementById('spBan'),s=state(),msg='';
  if(s==='grace')msg='⚠ Licence expired on '+LIC.e+'. New registrations stop on '+add(LIC.e,GRACE)+'. Contact your software provider.';
  else if(s==='expired')msg='⛔ Licence expired. New registrations are paused; records and printing still work. Contact your software provider.';
  else if(s==='ok'&&LIC.e){var left=Math.round((new Date(LIC.e)-new Date(td()))/864e5);if(left<=15)msg='Licence renews on '+LIC.e+' ('+left+' days).'}
  if(!msg){if(b)b.remove();return}
  if(!b){b=document.createElement('div');b.id='spBan';b.style.cssText='background:#fee2e2;color:#7f1d1d;font-size:.8rem;padding:.45rem .8rem;text-align:center';document.body.insertBefore(b,document.body.firstChild)}b.textContent=msg}

/* ---------- activation screen ---------- */
function gate(){if(document.getElementById('spGate'))return;var g=document.createElement('div');g.id='spGate';
  g.style.cssText='position:fixed;inset:0;z-index:2000;background:#0f172a;color:#fff;display:flex;align-items:center;justify-content:center;padding:1rem;font-family:inherit';
  g.innerHTML='<div style="background:#fff;color:#0f172a;border-radius:1.2rem;max-width:30rem;width:100%;padding:1.4rem;text-align:center">'+
   '<div style="font-size:2rem">🔐</div><h2 style="margin:.3rem 0">Activate this clinic</h2>'+
   '<p style="font-size:.88rem;color:#475569">Paste the activation code from your software provider. It sets the clinic\'s specialty and plan.</p>'+
   '<textarea id="spCode" rows="4" style="width:100%;border:1px solid #cbd5e1;border-radius:.8rem;padding:.6rem;font:inherit;font-size:.8rem" placeholder="Activation code"></textarea>'+
   '<div id="spErr" style="color:#b91c1c;font-size:.85rem;min-height:1.2rem;margin:.3rem 0"></div>'+
   '<button id="spGo" style="width:100%;border:0;border-radius:.9rem;padding:.8rem;background:#0284c7;color:#fff;font:inherit;font-weight:800;font-size:1rem;cursor:pointer">Activate</button>'+
   '<p style="font-size:.75rem;color:#64748b;margin-top:.7rem">Already activated on another phone of this clinic? Connect the cloud (Admin → ☁) and the activation comes across automatically.</p></div>';
  document.body.appendChild(g);
  g.querySelector('#spGo').onclick=async function(){var c=g.querySelector('#spCode').value,o=await verify(c);
    if(!o){g.querySelector('#spErr').textContent='This code is not valid. Check that it was copied completely.';return}
    LIC=o;store(o.code);g.remove();apply();try{L('Licence activated: '+o.s+' ('+o.i+')')}catch(e){}
    try{Swal.fire({icon:'success',title:'Activated',html:'<b>'+esc(o.c)+'</b><br>'+esc(SPEC[o.s].n)+'<br><small>Plan: '+esc(o.t||'')+(o.e?' · valid till '+esc(o.e):' · no expiry')+'</small>'})}catch(e){}}}

/* ---------- Admin: licence details ---------- */
function about(){if(!LIC)return gate();var sp=SPEC[LIC.s];
  Swal.fire({title:'🔐 Licence',html:'<div style="text-align:left;font-size:.85rem">Clinic: <b>'+esc(LIC.c)+'</b><br>Specialty: <b>'+esc(sp.n)+'</b> (locked)<br>Plan: <b>'+esc(LIC.t||'—')+'</b><br>Valid till: <b>'+esc(LIC.e||'no expiry')+'</b> · status <b>'+state()+'</b><br>Licence ID: '+esc(LIC.i)+'<br>Issued: '+esc(LIC.d||'')+'</div>',
   showCancelButton:true,cancelButtonText:'Close',confirmButtonText:'Enter a new code (renewal)'}).then(function(r){if(r.isConfirmed){LIC=null;gate()}})}
function addButton(){var g=document.querySelector('#set .grid');if(!g||document.getElementById('spBtn'))return;
  var b=document.createElement('button');b.id='spBtn';b.type='button';b.className='g';b.textContent='🔐 Licence & specialty';b.onclick=about;g.appendChild(b)}

/* ---------- licence arrives from another clinic device ---------- */
function wrapMeta(){if(!window.A||!A.metaIn||A.metaIn._sp)return;var o=A.metaIn;
  A.metaIn=function(m){if(m&&m.lic&&m.lic!==(LIC&&LIC.code))verify(m.lic).then(function(x){if(x&&(!LIC||(x.d||'')>=(LIC.d||''))){LIC=x;try{localStorage.setItem('scc_lic',x.code)}catch(e){}var g=document.getElementById('spGate');if(g)g.remove();apply()}});return o.apply(this,arguments)};A.metaIn._sp=1}

async function boot(){addButton();hookRx();wrapAdd();wrapMeta();
  var c=stored();if(!c){try{c=S.lic||''}catch(e){}}
  LIC=c?await verify(c):null;
  if(LIC)apply();else gate()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
addEventListener('scc-unlocked',function(){wrapAdd();wrapMeta();if(LIC)apply()});
setInterval(function(){try{banner()}catch(e){}},10*60e3);
window.Licence={about:about,state:state,get:function(){return LIC},specs:SPEC};
})();
