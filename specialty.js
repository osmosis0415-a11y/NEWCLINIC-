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

/* Simple department codes (DEPT-XXXX-XXXX), no expiry. Only their SHA-256 hashes are here;
   the provider keeps the plain codes. Same client-side lock caveat as above. */
var SIMPLE={"1c6d5c0807ef6845f6bac49b4b4c84f6dd441a298e85abed9c582f92ca03f9d4": "derm", "970a789bcfdd893bffaa7ae18fe8872c517e9cc6cfa278d29f050de1b7b98006": "gen", "58b14c550ec0b18d255ee43d82f3be0ca5f5b20c947c8d66e5154d33670afc1a": "peds", "e15429b8a1768532fa48b24a5bc8085c91e8bddf47005d0c43d9959b015b5b5d": "obg", "ed008a66c335d0eb56e82f0fdcca0d9c994ea168dae546ede9c57fd3f9995025": "ortho", "c620ef3f70bc515c5a94b28da8394e60b1f5533240fc48fb80a92788906a7e89": "ent", "e5469e72a60d1667963035c00ed3a0a226db14245d89ac6d9a982f72ce282fff": "eye", "6b060af6eb68d9dd3b100a2a230405d331c8e307920f1ecf5295df4e7289be7c": "dental", "479d7003b5e2c51803fcc9bda586c3d177990cb2e59247a5a916418a0369e970": "cardio", "40eb0761b980fdabc4f5250841ceca2653b17f26b49cc57482aff82759459b50": "diab", "be21026a72fd05415342855ad95f454028b99dc0d96104472da3fe638423335b": "chest", "767603c5442ababf79db0ca1d7a1c4d8ec8c6f0590ecc3eaab45487fe8fb0a08": "psych", "0c79c848723f44ac7efe2e1e7ce491b44c676779620e5be0f3dedc794db6e383": "surg", "5947efcd30767910b7ba797654c7d6096b384abe300ffd8c078710ec7300ab94": "neuro", "09144d95506de9cb881547cce7e5336db759b93ec08d6bfd244eff325b9967c3": "gastro", "19c6f1ee525dee84134137407be4f12f5521b3a759c4f1163393479144008384": "uro", "8a714ac3e14226b5346dcd0c268030b3fa3c3f0c121c9dfa9f3751909916d536": "nephro", "5d8c5a2f0574f5d2f7021158a9e6aa1b1ea7eeffa75ba8bfab0a36c4312141c0": "physio"};
async function sha(t){var h=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));return Array.prototype.map.call(h,function(x){return('0'+x.toString(16)).slice(-2)}).join('')}
async function simple(code){var n=code.toUpperCase().replace(/[^A-Z0-9]/g,'');if(n.length!==12)return null;var sp=SIMPLE[await sha('ncl1:'+n)];if(!sp)return null;
  var nm='';try{nm=(S.cfg&&S.cfg.name)||''}catch(e){}
  return{c:nm||'This clinic',s:sp,t:'Department code',i:n.slice(0,4)+'-'+n.slice(4,8)+'-'+n.slice(8),d:'',code:n.slice(0,4)+'-'+n.slice(4,8)+'-'+n.slice(8)}}
var KEYS=null;
function keys(){return KEYS||(KEYS=Promise.all(PUBS.map(function(j){return crypto.subtle.importKey('jwk',j,{name:'ECDSA',namedCurve:'P-256'},false,['verify'])})))}
/* code = base64url(utf8 json) . base64url(signature, IEEE P1363) */
async function verify(code){try{code=String(code||'').replace(/\s+/g,'');var p=code.split('.');if(p.length===1)return await simple(code);if(p.length!==2)return null;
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
   '<p style="font-size:.88rem;color:#475569">Type or paste the activation code from your software provider. It sets the clinic\'s specialty and plan.</p>'+
   '<input id="spCode" type="text" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" style="width:100%;box-sizing:border-box;border:2px solid #0284c7;border-radius:.8rem;padding:.75rem;font:inherit;font-size:1.15rem;letter-spacing:.06em;text-align:center" placeholder="e.g. ORTH-XXXX-XXXX">'+
   '<div id="spErr" style="color:#b91c1c;font-size:.85rem;min-height:1.2rem;margin:.3rem 0"></div>'+
   '<button id="spGo" style="width:100%;border:0;border-radius:.9rem;padding:.8rem;background:#0284c7;color:#fff;font:inherit;font-weight:800;font-size:1rem;cursor:pointer">Activate</button>'+
   '<p style="font-size:.75rem;color:#64748b;margin-top:.7rem">Another phone of the same clinic? Type the same code here.</p></div>';
  document.body.appendChild(g);var inp=g.querySelector('#spCode');setTimeout(function(){try{inp.focus()}catch(e){}},50);
  inp.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();g.querySelector('#spGo').click()}});
  g.querySelector('#spGo').onclick=async function(){var c=g.querySelector('#spCode').value,o=await verify(c);
    if(!o){g.querySelector('#spErr').textContent='This code is not valid. Check that it was copied completely.';return}
    LIC=o;store(o.code);g.remove();apply();try{L('Licence activated: '+o.s+' ('+o.i+')')}catch(e){}
    window.SPEC_BUSY=1;try{await Swal.fire({icon:'success',title:'Activated',html:'<b>'+esc(o.c)+'</b><br>'+esc(SPEC[o.s].n)+'<br><small>Plan: '+esc(o.t||'')+(o.e?' · valid till '+esc(o.e):' · no expiry')+'</small>'})}catch(e){}window.SPEC_BUSY=0}}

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
