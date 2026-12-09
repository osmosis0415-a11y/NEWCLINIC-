/* rxalerts.js — reference checks for steroids and antimicrobials on the Rx pad.

   Design rules (keep it this way, see docs/DEV_NOTES.md → "Clinical checks and medical-device rules"):
   - FIXED, published rules only. No AI, no learning, no scoring of the patient.
   - Shows REFERENCE INFORMATION next to what the doctor already typed. It never adds, removes,
     changes or blocks a medicine, and never suggests a diagnosis or a different drug.
   - The doctor may tap "Noted" (optional). Notes are saved on the prescription (rx.chk) for audit
     and stewardship statistics (counts only).
   - Every rule shows its source. The clinic can switch the checks off (Rx settings card → toggle).

   Hooks RxPad.onDraw (chained, so the child dose helper keeps working).
*/
(function(){
'use strict';
var VER='rules-2026-12-v1';
function up(s){return String(s||'').toUpperCase()}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function on(){try{return localStorage.getItem('scc_rxchk')!=='0'}catch(e){return true}}
function setOn(v){try{localStorage.setItem('scc_rxchk',v?'1':'0')}catch(e){}}

var TOPICAL=/^(CREAM|OINT|GEL|LOTION|SOLN|POWDER|SERUM|SHAMPOO|SOAP)$/;
var SYSTEMIC=/^(TAB|CAP|SYP|SUSP|DROPS|INJ)$/;
/* Topical corticosteroid potency (common Indian products; class per standard references, e.g. BNF). */
var STER=[
 [/CLOBETASOL\s*PROP|CLOBETASOL(?!\s*BUT)|HALOBETASOL|ULOBETASOL/,'super-potent'],
 [/BETAMETHASONE\s*DIPROP|BETAMETHASONE\s*VAL|BETAMETHASONE|MOMETASONE|FLUTICASONE|DESOXIMETASONE|DESOXIMETHASONE|FLUOCINONIDE|BECLOMETHASONE|TRIAMCINOLONE|HALOMETASONE/,'potent'],
 [/CLOBETASONE|FLUOCINOLONE|ALCLOMETASONE|DESONIDE/,'moderate'],
 [/HYDROCORTISONE/,'mild']];
var SYS_STER=/PREDNISOLONE|PREDNISONE|METHYLPREDNISOLONE|DEXAMETHASONE|DEFLAZACORT|BETAMETHASONE|TRIAMCINOLONE|HYDROCORTISONE/;
var ANTIFUNGAL=/CLOTRIMAZOLE|MICONAZOLE|KETOCONAZOLE|LULICONAZOLE|SERTACONAZOLE|EBERCONAZOLE|OXICONAZOLE|ECONAZOLE|TERBINAFINE|AMOROLFINE|BUTENAFINE|CICLOPIROX|NATAMYCIN/;
var TOP_ABX=/NEOMYCIN|GENTAMICIN|GENTAMYCIN|FUSIDIC|MUPIROCIN|NADIFLOXACIN|OFLOXACIN|CLINDAMYCIN|ERYTHROMYCIN|SILVER\s*SULFADIAZINE|CHLORAMPHENICOL|POLYMYXIN|BACITRACIN|FRAMYCETIN/;
/* Systemic antibiotics by WHO AWaRe group (2023 list; only well-established members listed).
   Verify against the current WHO AWaRe classification before relying on it. */
var AWARE=[
 [/LINEZOLID|COLISTIN|POLYMYXIN\s*B|TIGECYCLINE|DAPTOMYCIN|CEFTAZIDIME[\s-]*AVIBACTAM|FOSFOMYCIN\s*(IV|INJ)/,'Reserve'],
 [/AZITHROMYCIN|CLARITHROMYCIN|ERYTHROMYCIN|ROXITHROMYCIN|CIPROFLOXACIN|OFLOXACIN|LEVOFLOXACIN|MOXIFLOXACIN|NORFLOXACIN|CEFIXIME|CEFPODOXIME|CEFUROXIME|CEFTRIAXONE|CEFOTAXIME|CEFDINIR|CEFOPERAZONE|MEROPENEM|IMIPENEM|ERTAPENEM|PIPERACILLIN|VANCOMYCIN|RIFAMPICIN|RIFAMPIN/,'Watch'],
 [/AMOXICILLIN|AMPICILLIN|CLOXACILLIN|FLUCLOXACILLIN|CEPHALEXIN|CEFALEXIN|CEFADROXIL|CEFAZOLIN|DOXYCYCLINE|TETRACYCLINE|METRONIDAZOLE|TINIDAZOLE|NITROFURANTOIN|SULFAMETHOXAZOLE|COTRIMOXAZOLE|CO-TRIMOXAZOLE|TRIMETHOPRIM|CLINDAMYCIN|GENTAMICIN|AMIKACIN|PHENOXYMETHYLPENICILLIN|BENZATHINE/,'Access']];
var SITE=/FACE|FACIAL|ముఖ|GROIN|FOLD|FLEXUR|AXILL|UNDERARM|GENITAL|SCROT|VULV|EYELID|NAPPY|DIAPER/;

function CUS(){try{return(S.rxCls=S.rxCls||{})}catch(e){return{}}}
function cus(g){var c=CUS();return c[up(g).trim()]||null}
function steroidClass(g){var c=cus(g);if(c)return c.type==='steroid'?c.cls:'';for(var i=0;i<STER.length;i++)if(STER[i][0].test(g))return STER[i][1];return''}
function aware(g){var c=cus(g);if(c)return c.type==='abx'?c.cls:'';for(var i=0;i<AWARE.length;i++)if(AWARE[i][0].test(g))return AWARE[i][1];return''}
function isAF(g){var c=cus(g);return c?c.type==='antifungal':ANTIFUNGAL.test(g)}
function days(u){u=up(u);var m=u.match(/(\d+(?:\.\d+)?)\s*(D|DAY|W|WK|WEEK|M|MON|MONTH)/);if(!m)return NaN;var n=+m[1],k=m[2][0];return k==='W'?n*7:k==='M'?n*30:n}

/* Returns the list of checks for one prescription. Each: {id, key, lvl, t, src} */
function evaluate(rx){var out=[],sysAbx=[];
  (rx.m||[]).forEach(function(m,i){var g=up(m.g),f=up(m.f),note=up(m.n)+' '+up(rx.adv),d=days(m.u);if(!g)return;
    var local=f==='DROPS'&&window.SPEC_CUR&&/^(eye|ent)$/.test(window.SPEC_CUR.id); // eye/ear drops are not systemic
    var top=TOPICAL.test(f)||(!f&&/CREAM|OINT|GEL|LOTION/.test(g)),sys=SYSTEMIC.test(f)&&!local;
    if(top){var c=steroidClass(g);
      if(c==='super-potent')out.push({id:'R1',key:'R1|'+g,i:i,lvl:SITE.test(note)?'hi':'mid',t:g+': super-potent topical steroid. Usually avoided on face, folds and genitals; usual course is short (often ≤2 weeks) with review.'+(SITE.test(note)?' Note mentions a thin-skin site.':''),src:'Standard topical steroid potency classification (e.g. BNF); IADVL guidance on topical steroid use'});
      else if(c==='potent'&&SITE.test(note))out.push({id:'R2',key:'R2|'+g,i:i,lvl:'mid',t:g+': potent steroid with a thin-skin site in the note (face/folds/genitals).',src:'Standard topical steroid potency classification'});
      if(c&&isAF(g))out.push({id:'R3',key:'R3|'+g,i:i,lvl:'hi',t:g+': steroid + antifungal combination. Indian expert consensus advises against these in dermatophytosis.',src:'IADVL Task Force Against Recalcitrant Tinea (ITART) consensus, 2020'});
      if(c&&TOP_ABX.test(g))out.push({id:'R4',key:'R4|'+g,i:i,lvl:'mid',t:g+': steroid + topical antibiotic combination. Unneeded antibiotic exposure adds to antimicrobial resistance.',src:'National Action Plan on AMR 2.0 (2025–29)'});
      if(c&&d>28)out.push({id:'R5',key:'R5|'+g,i:i,lvl:'mid',t:g+': topical steroid for '+d+' days. Long continuous courses need planned review/taper.',src:'Standard topical steroid guidance'})}
    if(sys){var a=aware(g);
      if(a){sysAbx.push(g);out.push({id:'R6',key:'R6|'+g,i:i,lvl:a==='Access'?'lo':a==='Watch'?'mid':'hi',t:g+': WHO AWaRe '+a+' group.'+(a!=='Access'?' Record the indication in the diagnosis; prefer Access-group options where suitable.':''),src:'WHO AWaRe antibiotic classification (2023)'})}
      if(SYS_STER.test(g)&&d>14)out.push({id:'R7',key:'R7|'+g,i:i,lvl:'mid',t:g+': oral/injectable steroid for '+d+' days. Plan taper; consider BP, glucose, infection screen.',src:'Standard systemic corticosteroid guidance'})}
  });
  if(sysAbx.length>1)out.push({id:'R8',key:'R8|'+sysAbx.sort().join('+'),i:-1,lvl:'mid',t:'Two or more systemic antibiotics ('+sysAbx.join(', ')+'). Confirm the reason for combination.',src:'Antimicrobial stewardship principles (NAP-AMR 2.0)'});
  return out}

function css(){if(document.getElementById('rxalCss'))return;var s=document.createElement('style');s.id='rxalCss';
  s.textContent='.rxal{border:1.5px solid #94a3b8!important;background:#f8fafc!important}.rxal h3{margin:0;font-size:15px;display:flex;justify-content:space-between;gap:8px;align-items:center}.rxal .it{display:flex;gap:8px;align-items:flex-start;padding:7px 0;border-top:1px solid #e2e8f0;font-size:13.5px;line-height:1.35}.rxal .it:first-of-type{border-top:0}'+
  '.rxal .b{flex:0 0 auto;font-size:11px;font-weight:800;border-radius:6px;padding:2px 6px;color:#fff}.rxal .hi{background:#b45309}.rxal .mid{background:#0369a1}.rxal .lo{background:#64748b}.rxal .src{color:#64748b;font-size:11.5px;margin-top:2px}.rxal button.nt{min-height:30px;padding:2px 10px;font-size:12px;margin-left:auto;flex:0 0 auto}.rxal .ok{color:#047857;font-size:12px;flex:0 0 auto;margin-left:auto}.rxal .ft{font-size:11.5px;color:#475569;margin-top:6px}';
  document.head.appendChild(s)}

function onDraw(root,rx,api){
  var old=root.querySelector('#rxalCard');if(old)old.remove();if(!on())return;css();
  var host=root.querySelector('#rxM');if(!host)return;var cd=host.closest('.cd');if(!cd)return;
  var card=document.createElement('div');card.className='cd rxal';card.id='rxalCard';cd.parentNode.insertBefore(card,cd.nextSibling);
  function paint(){try{api.read()}catch(e){}var L=evaluate(rx);rx.chk=(rx.chk||[]).filter(function(c){return L.some(function(x){return x.key===c.k})});
    if(!L.length){card.style.display='none';return}card.style.display='';
    var noted={};rx.chk.forEach(function(c){noted[c.k]=c});
    card.innerHTML='<h3><span>ℹ Reference checks <small style="font-weight:500;color:#64748b">(fixed rules, not a diagnosis)</small></span></h3>'+
      L.map(function(x,j){var n=noted[x.key];return'<div class="it"><span class="b '+x.lvl+'">'+x.id+'</span><div style="flex:1">'+esc(x.t)+'<div class="src">Source: '+esc(x.src)+'</div></div>'+(n?'<span class="ok">'+(n.nu?'✓ Feedback saved':'✓ Noted')+'</span>':'<button class="nt" data-j="'+j+'">Noted</button><button class="nt nu" data-j="'+j+'" title="Tell the clinic this check was not useful here">Not useful</button>')+'</div>'}).join('')+
      '<div class="ft">Reference information only. The prescribing doctor decides. Rules '+VER+'.</div>';
    card.querySelectorAll('button.nt').forEach(function(b){b.onclick=function(){var x=L[+b.dataset.j],nu=b.classList.contains('nu');rx.chk.push({k:x.key,id:x.id,t:Date.now(),v:VER,nu:nu?1:0});try{L_('Rx check '+(nu?'marked not useful: ':'noted: ')+x.id)}catch(e){}paint()}})}
  function L_(t){if(typeof L==='function')L(t)}
  host.addEventListener('change',function(){setTimeout(paint,0)});host.addEventListener('input',function(ev){var k=ev.target&&ev.target.dataset&&ev.target.dataset.k;if(k==='u'||k==='n'||k==='g')clearTimeout(host._rt),host._rt=setTimeout(paint,400)});
  var adv=root.querySelector('#rxAd');if(adv)adv.addEventListener('change',paint);
  paint()}

function hook(){if(!window.RxPad)return false;if(RxPad.onDraw&&RxPad.onDraw._rxal)return true;var prev=RxPad.onDraw;
  var f=function(root,rx,api){if(prev)try{prev(root,rx,api)}catch(e){console.warn('prev onDraw',e)}try{onDraw(root,rx,api)}catch(e){console.warn('rxalerts',e)}};f._rxal=1;if(prev)for(var k in prev)if(k.charAt(0)==='_')f[k]=1;RxPad.onDraw=f;return true}
/* peddose.js may set RxPad.onDraw on DOMContentLoaded; chain after it. */
function boot(){hook();setTimeout(hook,0)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,0)});else boot();
setInterval(function(){if(window.RxPad&&RxPad.onDraw&&!RxPad.onDraw._rxal)hook()},3000);

/* Admin toggle in the Admin portal grid */
function addToggle(){var g=document.querySelector('#set .grid');if(!g||document.getElementById('rxalBtn'))return;
  var b=document.createElement('button');b.id='rxalBtn';b.type='button';b.className='g';
  var lab=function(){b.textContent='ℹ Rx reference checks (steroid/antibiotic): '+(on()?'ON':'OFF')};lab();
  b.onclick=function(){review().then(lab)};g.appendChild(b)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addToggle);else addToggle();

/* Counts for stewardship (no patient identity): RxAlerts.stats(from,to) */
function known(g){return !!(cus(g)||steroidClass(g)||aware(g)||ANTIFUNGAL.test(g)||TOP_ABX.test(g)||SYS_STER.test(g))}
function stats(from,to){var R=[];try{R=RXREC}catch(e){}var o={rx:0,flagged:0,byRule:{},noted:0,notUseful:0,ruleFb:{},unknown:{}};
  R.forEach(function(r){if(from&&r.date<from||to&&r.date>to)return;o.rx++;var L=evaluate(r);if(L.length)o.flagged++;L.forEach(function(x){o.byRule[x.id]=(o.byRule[x.id]||0)+1});
    (r.chk||[]).forEach(function(c){var f=o.ruleFb[c.id]=o.ruleFb[c.id]||{noted:0,nu:0};if(c.nu){f.nu++;o.notUseful++}else{f.noted++;o.noted++}});
    (r.m||[]).forEach(function(m){var g=up(m.g).trim();if(g&&!known(g))o.unknown[g]=(o.unknown[g]||0)+1})});return o}
/* Admin review: what the clinic's use has taught (feedback per rule, medicines the rules don't know yet) */
async function review(){var st=stats(),R=['R1','R2','R3','R4','R5','R6','R7','R8'],U=Object.keys(st.unknown).sort(function(a,b){return st.unknown[b]-st.unknown[a]}).slice(0,40);
  var h='<div style="text-align:left;font-size:.8rem"><b>Last '+st.rx+' prescriptions</b>: '+st.flagged+' had a check.<table style="width:100%;margin:.4rem 0;border-collapse:collapse">'+
   '<tr><th style="text-align:left">Rule</th><th>Shown</th><th>Noted</th><th>Not useful</th></tr>'+R.map(function(r){var f=st.ruleFb[r]||{noted:0,nu:0};return'<tr><td>'+r+'</td><td style="text-align:center">'+(st.byRule[r]||0)+'</td><td style="text-align:center">'+f.noted+'</td><td style="text-align:center;'+(f.nu>f.noted&&f.nu>=5?'color:#b91c1c;font-weight:800':'')+'">'+f.nu+'</td></tr>'}).join('')+'</table>'+
   '<p class="m">Rules marked "not useful" often are sent to the software provider for review. Rule changes come as a new, tested rules version: they never change by themselves.</p>'+
   '<b>Medicines the checks don\'t know yet</b> (most used first). Classify them so the checks cover your clinic\'s brands and generics:'+
   (U.length?'<div style="max-height:32vh;overflow:auto;margin-top:.3rem">'+U.map(function(g,i){return'<div style="display:flex;gap:.4rem;align-items:center;border-top:1px solid #e2e8f0;padding:.25rem 0"><span style="flex:1">'+esc(g)+' <small>×'+st.unknown[g]+'</small></span><select data-u="'+i+'" class="swal2-select" style="width:auto;margin:0;padding:.3rem"><option value="">—</option><option value="steroid|super-potent">Topical steroid: super-potent</option><option value="steroid|potent">Topical steroid: potent</option><option value="steroid|moderate">Topical steroid: moderate</option><option value="steroid|mild">Topical steroid: mild</option><option value="abx|Access">Antibiotic: Access</option><option value="abx|Watch">Antibiotic: Watch</option><option value="abx|Reserve">Antibiotic: Reserve</option><option value="antifungal|">Antifungal</option><option value="ignore|">Not relevant</option></select></div>'}).join('')+'</div>':'<p><i>None. All medicines used are covered.</i></p>')+'</div>';
  var r=await Swal.fire({title:'ℹ Rx checks: what the clinic has taught',html:h,showCancelButton:true,confirmButtonText:'Save classifications',cancelButtonText:'Close',showDenyButton:true,denyButtonText:(on()?'Turn checks OFF':'Turn checks ON'),
    preConfirm:function(){var out={};document.querySelectorAll('[data-u]').forEach(function(s){if(s.value)out[U[+s.dataset.u]]=s.value});return out}});
  if(r.isDenied){setOn(!on());try{L('Rx reference checks '+(on()?'on':'off'))}catch(e){}return}
  if(r.isConfirmed){var c=CUS(),n=0;for(var g in r.value){var p=r.value[g].split('|');c[g]={type:p[0],cls:p[1],by:(function(){try{return ROLE}catch(e){return''}})(),at:Date.now()};n++}
    if(n){try{S.rxMetaAt=Date.now();commit();window.CloudSync&&CloudSync.metaPut&&CloudSync.metaPut()}catch(e){}try{L('Rx checks: '+n+' medicines classified')}catch(e){}}}}
window.RxAlerts={evaluate:evaluate,stats:stats,review:review,version:VER,aware:aware,steroidClass:steroidClass};
})();
