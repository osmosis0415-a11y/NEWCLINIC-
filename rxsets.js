/* rxsets.js — "Prescription sets" form (Google-Forms style) for the doctor to prepare pre-prescriptions
   once per diagnosis. Each saved set appears on the Rx pad as a ★ chip (RxPad saved sets, S.rxSets, synced).

   - A ready list of common diagnoses for the clinic's specialty (dermatology list below; other specialties use
     their quick-pick list from specialty.js). Each shows ✓ when a set exists.
   - The form: diagnosis, complaints/findings (optional), medicine rows (form, generic name, strength, dose, when,
     duration, note), investigations, advice, review after. "Copy built-in starting template" when the Rx pad has one.
   - Medicines are written by the doctor. Nothing clinical is pre-filled by the app except copying the Rx pad's
     own built-in starting templates on request.
   Opens from: Admin portal → 📋 Prescription sets, and the Rx pad (📋 button next to the sets).
*/
(function(){
'use strict';
var DERM=[
 ['Infections',['TINEA CORPORIS / CRURIS','TINEA CAPITIS','TINEA PEDIS','ONYCHOMYCOSIS','PITYRIASIS VERSICOLOR','CANDIDAL INTERTRIGO','IMPETIGO','FOLLICULITIS','FURUNCULOSIS','CELLULITIS','SCABIES','PEDICULOSIS CAPITIS','HERPES ZOSTER','HERPES SIMPLEX','VARICELLA','WARTS','MOLLUSCUM CONTAGIOSUM']],
 ['Eczema & dermatitis',['ATOPIC DERMATITIS','CONTACT DERMATITIS','SEBORRHOEIC DERMATITIS','HAND ECZEMA','NUMMULAR ECZEMA','POMPHOLYX','XEROSIS','DIAPER DERMATITIS']],
 ['Papulosquamous',['PSORIASIS VULGARIS','SCALP PSORIASIS','LICHEN PLANUS','PITYRIASIS ROSEA']],
 ['Acne & rosacea',['ACNE VULGARIS','ROSACEA','PERIORAL DERMATITIS','TOPICAL STEROID DAMAGED FACE']],
 ['Pigmentary',['MELASMA','VITILIGO','POST-INFLAMMATORY HYPERPIGMENTATION','FRECKLES']],
 ['Urticaria & reactions',['ACUTE URTICARIA','CHRONIC URTICARIA','PAPULAR URTICARIA','DRUG RASH']],
 ['Hair & scalp',['ANDROGENETIC ALOPECIA','ALOPECIA AREATA','TELOGEN EFFLUVIUM','DANDRUFF']],
 ['Others',['MILIARIA','INTERTRIGO','CORNS / CALLOSITIES','SKIN TAGS','GENITAL WARTS','GENITAL HERPES']]];
function groups(){var sp=window.SPEC_CUR;if(!sp||sp.id==='derm')return DERM;return[[sp.n,sp.dx||[]]]}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function up(s){return String(s||'').toUpperCase().trim()}
function sets(){try{return S.rxSets||{}}catch(e){return{}}}
function store(o){try{S.rxSets=o;S.rxMetaAt=Date.now();commit();window.CloudSync&&CloudSync.metaPut&&CloudSync.metaPut()}catch(e){console.warn(e)}}
function nameFor(dx){return dx.split(' / ')[0].replace(/\b\w/g,function(c){return c}).toLowerCase().replace(/(^|\s)\S/g,function(c){return c.toUpperCase()})}
function findSet(dx){var S_=sets(),k;for(k in S_)if(up(S_[k].dx)===up(dx))return k;return null}
function builtinFor(dx){try{var T=RxPad.builtIn(),k;for(k in T)if(up(T[k].dx)===up(dx)||up(k)===up(dx)||up(dx).indexOf(up(T[k].dx))===0)return T[k]}catch(e){}return null}
function L_(){try{return RxPad.lists()}catch(e){return{forms:['TAB','CAP','CREAM','OINT','LOTION','GEL','SOAP','SHAMPOO','OTHER'],doses:['1-0-0','1-0-1','Apply twice daily','As directed'],times:['After food','—']}}}

var CSS='#rsOv{position:fixed;inset:0;z-index:2100;background:#f0ebf8;overflow:auto;font-family:inherit}#rsOv .w{max-width:760px;margin:0 auto;padding:14px 12px 90px}'+
 '#rsOv .card{background:#fff;border-radius:10px;padding:18px 20px;margin-bottom:12px;border:1px solid #dadce0}#rsOv .hd{border-top:10px solid #673ab7}#rsOv h1{font-size:26px;margin:0 0 6px;font-weight:500}'+
 '#rsOv .q{font-size:15px;font-weight:600;margin-bottom:8px}#rsOv .q i{color:#d93025;font-style:normal}#rsOv input,#rsOv select,#rsOv textarea{font:inherit;font-size:15px;border:0;border-bottom:1px solid #9aa0a6;padding:8px 2px;width:100%;background:transparent;border-radius:0}'+
 '#rsOv input:focus,#rsOv textarea:focus{outline:none;border-bottom:2px solid #673ab7}#rsOv .bar{position:sticky;top:0;z-index:2;background:#673ab7;color:#fff;display:flex;gap:8px;align-items:center;padding:10px 14px}#rsOv .bar b{flex:1}'+
 '#rsOv button{font:inherit;cursor:pointer}#rsOv .pb{background:#673ab7;color:#fff;border:0;border-radius:6px;padding:10px 18px;font-weight:700}#rsOv .sb{background:#fff;color:#673ab7;border:1px solid #dadce0;border-radius:6px;padding:9px 14px;font-weight:700}'+
 '#rsOv .dx{display:flex;justify-content:space-between;align-items:center;padding:10px 6px;border-bottom:1px solid #eee;cursor:pointer;font-size:14px}#rsOv .dx:hover{background:#f8f5fd}#rsOv .ok{color:#188038;font-weight:800}#rsOv .no{color:#9aa0a6}'+
 '#rsOv .med{border:1px solid #e0e0e0;border-radius:8px;padding:10px;margin:8px 0}#rsOv .mg{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px 12px}#rsOv .mg label{font-size:11px;color:#5f6368}#rsOv .x{float:right;border:0;background:none;color:#d93025;font-size:18px}';
function css(){if(!document.getElementById('rsCss')){var s=document.createElement('style');s.id='rsCss';s.textContent=CSS;document.head.appendChild(s)}}
function close(){var o=document.getElementById('rsOv');if(o)o.remove()}
function ov(html){css();close();var o=document.createElement('div');o.id='rsOv';o.innerHTML=html;document.body.appendChild(o);return o}

/* ---------- list of diagnoses ---------- */
function list(filter){var S_=sets(),G=groups(),done=0,total=0;G.forEach(function(g){g[1].forEach(function(d){total++;if(findSet(d))done++})});
  var custom=Object.keys(S_).filter(function(k){return!G.some(function(g){return g[1].some(function(d){return up(d)===up(S_[k].dx)})})});
  var o=ov('<div class="bar"><b>📋 Prescription sets</b><button class="sb" id="rsX">✕ Close</button></div><div class="w">'+
   '<div class="card hd"><h1>Prescription sets</h1><div style="color:#5f6368;font-size:14px">Fill once per diagnosis. Saved sets appear on the prescription pad as <b>★ one-tap chips</b>; the doctor still checks every medicine for each patient. <b>'+done+' of '+total+'</b> ready.</div>'+
   '<input id="rsF" placeholder="🔍 Search diagnosis" value="'+esc(filter||'')+'" style="margin-top:10px"></div>'+
   G.map(function(g){var items=g[1].filter(function(d){return!filter||up(d).indexOf(up(filter))>=0});if(!items.length)return'';
     return'<div class="card"><div class="q">'+esc(g[0])+'</div>'+items.map(function(d){var k=findSet(d);return'<div class="dx" data-dx="'+esc(d)+'"><span>'+esc(d)+'</span><span class="'+(k?'ok':'no')+'">'+(k?'✓ '+(S_[k].m||[]).length+' medicines':'＋ Fill')+'</span></div>'}).join('')+'</div>'}).join('')+
   (custom.length?'<div class="card"><div class="q">Your other sets</div>'+custom.map(function(k){return'<div class="dx" data-k="'+esc(k)+'"><span>'+esc(k)+'</span><span class="ok">✓ '+(S_[k].m||[]).length+' medicines</span></div>'}).join('')+'</div>':'')+
   '<div class="card" style="display:flex;gap:8px;flex-wrap:wrap"><button class="pb" id="rsNew">＋ New set for another diagnosis</button><button class="sb" id="rsImp">⬆ Import from sheet</button><button class="sb" id="rsExp2">⬇ Export CSV</button></div></div>');
  o.querySelector('#rsX').onclick=close;var f=o.querySelector('#rsF');f.oninput=function(){var v=f.value,p=f.selectionStart;list(v);var n=document.getElementById('rsF');n.focus();try{n.setSelectionRange(p,p)}catch(e){}};
  o.querySelectorAll('[data-dx]').forEach(function(e){e.onclick=function(){form(e.dataset.dx)}});
  o.querySelectorAll('[data-k]').forEach(function(e){e.onclick=function(){var s=sets()[e.dataset.k];form(s.dx,e.dataset.k)}});
  o.querySelector('#rsNew').onclick=function(){form('')};o.querySelector('#rsImp').onclick=importUI;o.querySelector('#rsExp2').onclick=exportCSV}

/* ---------- the form ---------- */
function form(dx,keyName){var S_=sets(),k=keyName||findSet(dx),cur=k?JSON.parse(JSON.stringify(S_[k])):{dx:up(dx),m:[],inv:'',adv:'',review:'',cc:''},bi=builtinFor(dx),Ls=L_();
  if(!cur.m.length)cur.m.push(['','','','','','','']);
  var opt=function(list,v){return'<option value=""></option>'+list.map(function(x){return'<option'+(x===v?' selected':'')+'>'+esc(x)+'</option>'}).join('')};
  function medHTML(m,i){return'<div class="med" data-i="'+i+'"><button class="x" data-del="'+i+'" title="Remove">✕</button><b>Medicine '+(i+1)+'</b><div class="mg">'+
    '<div><label>Form</label><select data-c="0">'+opt(Ls.forms,m[0])+'</select></div><div style="grid-column:span 2"><label>Generic name *</label><input data-c="1" value="'+esc(m[1])+'" style="text-transform:uppercase" list="rsDrugs"></div>'+
    '<div><label>Strength</label><input data-c="2" value="'+esc(m[2])+'"></div><div><label>Dose</label><select data-c="3">'+opt(Ls.doses,m[3])+'</select></div><div><label>When</label><select data-c="4">'+opt(Ls.times,m[4])+'</select></div>'+
    '<div><label>Duration</label><input data-c="5" value="'+esc(m[5])+'" placeholder="e.g. 14 days"></div><div style="grid-column:span 2"><label>Note</label><input data-c="6" value="'+esc(m[6]||'')+'"></div></div></div>'}
  var drugs={};try{Object.values(RxPad.builtIn()).forEach(function(t){(t.m||[]).forEach(function(x){drugs[x[1]]=1})});Object.values(S_).forEach(function(t){(t.m||[]).forEach(function(x){drugs[x[1]]=1})});(RxPad.records()||[]).slice(-300).forEach(function(r){(r.m||[]).forEach(function(x){if(x.g)drugs[x.g]=1})})}catch(e){}
  var o=ov('<div class="bar"><b>'+(dx?esc(dx):'New prescription set')+'</b><button class="sb" id="rsB">← Back</button></div><div class="w">'+
   '<div class="card hd"><h1>'+(dx?esc(nameFor(dx)):'New set')+'</h1><div style="color:#5f6368;font-size:14px">Pre-prescription for this diagnosis. <span style="color:#d93025">*</span> Required.</div>'+
   (bi&&!k?'<button class="sb" id="rsCopy" style="margin-top:10px">⧉ Copy the built-in starting template ('+(bi.m||[]).length+' medicines)</button>':'')+'</div>'+
   '<div class="card"><div class="q">Diagnosis <i>*</i></div><input id="rsDx" value="'+esc(cur.dx)+'" style="text-transform:uppercase"></div>'+
   '<div class="card"><div class="q">Chief complaints / findings (optional, fills the C/O box)</div><textarea id="rsCc" rows="2">'+esc(cur.cc||'')+'</textarea></div>'+
   '<div class="card"><div class="q">Medicines <i>*</i></div><div id="rsM">'+cur.m.map(medHTML).join('')+'</div><button class="sb" id="rsAdd">＋ Add medicine</button></div>'+
   '<div class="card"><div class="q">Investigations (optional)</div><input id="rsInv" value="'+esc(cur.inv||'')+'"></div>'+
   '<div class="card"><div class="q">Advice to patient (optional)</div><textarea id="rsAdv" rows="3">'+esc(cur.adv||'')+'</textarea></div>'+
   '<div class="card"><div class="q">Review after</div><select id="rsRv">'+[['',''],['7','1 week'],['14','2 weeks'],['21','3 weeks'],['30','1 month'],['45','6 weeks'],['60','2 months'],['90','3 months']].map(function(x){return'<option value="'+x[0]+'"'+(String(cur.review)===x[0]?' selected':'')+'>'+x[1]+'</option>'}).join('')+'</select></div>'+
   '<div class="card" style="display:flex;gap:8px;flex-wrap:wrap"><button class="pb" id="rsSave">Save set</button>'+(k?'<button class="sb" id="rsDel" style="color:#d93025">Delete set</button>':'')+'</div>'+
   '<datalist id="rsDrugs">'+Object.keys(drugs).sort().map(function(d){return'<option value="'+esc(d)+'">'}).join('')+'</datalist></div>');
  function read(){cur.dx=up(o.querySelector('#rsDx').value);cur.cc=o.querySelector('#rsCc').value.trim();cur.inv=o.querySelector('#rsInv').value.trim();cur.adv=o.querySelector('#rsAdv').value.trim();cur.review=o.querySelector('#rsRv').value;
    cur.m=[].map.call(o.querySelectorAll('.med'),function(b){var r=[0,1,2,3,4,5,6].map(function(c){var e=b.querySelector('[data-c="'+c+'"]');return e?e.value.trim():''});r[1]=up(r[1]);r[2]=up(r[2]);return r})}
  function redraw(){o.querySelector('#rsM').innerHTML=cur.m.map(medHTML).join('');bindDel()}
  function bindDel(){o.querySelectorAll('[data-del]').forEach(function(b){b.onclick=function(){read();cur.m.splice(+b.dataset.del,1);if(!cur.m.length)cur.m.push(['','','','','','','']);redraw()}})}
  bindDel();o.querySelector('#rsB').onclick=function(){list()};
  o.querySelector('#rsAdd').onclick=function(){read();cur.m.push(['','','','','','','']);redraw()};
  var cp=o.querySelector('#rsCopy');if(cp)cp.onclick=function(){read();cur.m=(bi.m||[]).map(function(x){return[x[0]||'',x[1]||'',x[2]||'',x[3]||'',x[4]||'',x[5]||'',x[6]||'']});if(!cur.inv&&bi.inv)cur.inv=bi.inv;if(!cur.adv&&bi.adv)cur.adv=bi.adv;if(!cur.review&&bi.review)cur.review=String(bi.review);form._keep=cur;
    o.querySelector('#rsInv').value=cur.inv||'';o.querySelector('#rsAdv').value=cur.adv||'';o.querySelector('#rsRv').value=cur.review||'';redraw();cp.remove()};
  o.querySelector('#rsSave').onclick=function(){read();cur.m=cur.m.filter(function(r){return r[1]});if(!cur.dx)return alert('Enter the diagnosis');if(!cur.m.length)return alert('Add at least one medicine (generic name)');
    var name=k||nameFor(cur.dx),all=Object.assign({},sets());if(k&&k!==name)delete all[k];all[name]=cur;store(all);try{L('Prescription set saved: '+name)}catch(e){}list()};
  var dl=o.querySelector('#rsDel');if(dl)dl.onclick=function(){if(!confirm('Delete this set?'))return;var all=Object.assign({},sets());delete all[k];store(all);try{L('Prescription set deleted: '+k)}catch(e){}list()}}

/* ---------- import from a spreadsheet (filled outside the app) ----------
   One row per medicine. Columns (any order, header row required):
   Diagnosis | Form | Generic name | Strength | Dose | When | Duration | Note | Investigations | Advice | Review (days) | Complaints
   Rows with the same Diagnosis make one set. Investigations/Advice/Review/Complaints can be on any row of that diagnosis.
   Paste cells copied from Google Sheets / Excel (tab-separated) or upload a .csv file. */
var COLS={dx:/^diag/i,f:/^form/i,g:/^generic|^medicine|^drug/i,s:/^strength/i,d:/^dose/i,t:/^when|^timing/i,u:/^duration|^days$/i,n:/^note/i,inv:/^invest/i,adv:/^advice/i,rv:/^review/i,cc:/^complaint|^c\/o|^findings/i};
function parseTable(txt){txt=String(txt||'').replace(/^\uFEFF/,'').replace(/\r/g,'');var tab=txt.indexOf('\t')>=0,rows=[],cur=[],f='',q=false,i,c,sep=tab?'\t':',';
  for(i=0;i<txt.length;i++){c=txt[i];if(q){if(c==='"'){if(txt[i+1]==='"'){f+='"';i++}else q=false}else f+=c}else if(c==='"'&&f==='')q=true;else if(c===sep){cur.push(f);f=''}else if(c==='\n'){cur.push(f);rows.push(cur);cur=[];f=''}else f+=c}
  if(f!==''||cur.length){cur.push(f);rows.push(cur)}return rows.filter(function(r){return r.some(function(x){return String(x).trim()})})}
function importRows(rows){if(rows.length<2)throw new Error('Need a header row and at least one medicine row');var h=rows[0].map(function(x){return String(x).trim()}),ix={};
  Object.keys(COLS).forEach(function(k){ix[k]=h.findIndex(function(x){return COLS[k].test(x)})});if(ix.dx<0||ix.g<0)throw new Error('Columns "Diagnosis" and "Generic name" are required');
  var out={},Ls=L_(),warn=[],last='';
  rows.slice(1).forEach(function(r,n){var v=function(k){return ix[k]>=0?String(r[ix[k]]||'').trim():''},dx=up(v('dx'))||last;if(!dx)return;last=dx;var o=out[dx]=out[dx]||{dx:dx,m:[],inv:'',adv:'',review:'',cc:''};
    if(v('inv'))o.inv=v('inv');if(v('adv'))o.adv=v('adv');if(v('cc'))o.cc=v('cc');var rv=parseInt(v('rv'),10);if(rv>0)o.review=String(rv);
    var g=up(v('g'));if(!g)return;var f=up(v('f')),d=v('d'),t=v('t');
    if(f&&Ls.forms.indexOf(f)<0){warn.push('Row '+(n+2)+': form "'+f+'" kept as written');}
    o.m.push([f,g,up(v('s')),d,t,v('u'),v('n')])});
  return{sets:out,warn:warn}}
function csvCell(x){x=String(x==null?'':x);return/[",\n]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x}
function exportCSV(){var S_=sets(),rows=[['Diagnosis','Form','Generic name','Strength','Dose','When','Duration','Note','Investigations','Advice','Review (days)','Complaints']];
  Object.keys(S_).forEach(function(k){var t=S_[k];(t.m.length?t.m:[['','','','','','','']]).forEach(function(m,i){rows.push([t.dx,m[0],m[1],m[2],m[3],m[4],m[5],m[6]||'',i?'':t.inv||'',i?'':t.adv||'',i?'':t.review||'',i?'':t.cc||''])})});
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(function(r){return r.map(csvCell).join(',')}).join('\n')],{type:'text/csv'}));a.download='prescription-sets.csv';document.body.appendChild(a);a.click();setTimeout(function(){a.remove()},1000)}
function importUI(){var o=ov('<div class="bar"><b>⬆ Import prescription sets</b><button class="sb" id="rsB">← Back</button></div><div class="w">'+
   '<div class="card hd"><h1>Import from a spreadsheet</h1><div style="color:#5f6368;font-size:14px">Fill the "Prescription sets" sheet outside the app (one row per medicine), then either <b>select all the cells and copy</b> and paste below, or upload a <b>.csv</b> file (Google Sheets: File → Download → CSV).</div></div>'+
   '<div class="card"><div class="q">Paste cells here</div><textarea id="rsTxt" rows="8" placeholder="Diagnosis\tForm\tGeneric name\t..."></textarea><div style="margin-top:10px">or <input type="file" id="rsFile" accept=".csv,text/csv,text/plain" style="width:auto;border:0"></div></div>'+
   '<div class="card"><button class="pb" id="rsGo">Check & import</button> <button class="sb" id="rsExp">⬇ Download current sets as CSV</button></div><div id="rsRes"></div></div>');
  o.querySelector('#rsB').onclick=function(){list()};o.querySelector('#rsExp').onclick=exportCSV;
  o.querySelector('#rsFile').onchange=function(e){var f=e.target.files[0];if(!f)return;var r=new FileReader();r.onload=function(){o.querySelector('#rsTxt').value=r.result};r.readAsText(f)};
  o.querySelector('#rsGo').onclick=function(){var res=o.querySelector('#rsRes'),R;try{R=importRows(parseTable(o.querySelector('#rsTxt').value))}catch(e){res.innerHTML='<div class="card" style="color:#d93025">'+esc(e.message)+'</div>';return}
    var keys=Object.keys(R.sets).filter(function(k){return R.sets[k].m.length}),S_=sets(),clash=keys.filter(function(dx){return findSet(dx)});
    if(!keys.length){res.innerHTML='<div class="card" style="color:#d93025">No medicines found. Check that the "Generic name" column is filled.</div>';return}
    res.innerHTML='<div class="card"><div class="q">Found '+keys.length+' sets</div>'+keys.map(function(dx){var t=R.sets[dx];return'<div class="dx" style="cursor:default"><span><b>'+esc(dx)+'</b><br><small>'+t.m.map(function(m){return esc((m[0]?m[0]+' ':'')+m[1]+(m[2]?' '+m[2]:''))}).join(', ')+'</small></span><span class="'+(findSet(dx)?'no':'ok')+'">'+(findSet(dx)?'replaces existing':'new')+'</span></div>'}).join('')+
      (R.warn.length?'<p style="color:#b45309;font-size:12px">'+R.warn.slice(0,10).map(esc).join('<br>')+'</p>':'')+'<button class="pb" id="rsOk" style="margin-top:10px">Import '+keys.length+' sets'+(clash.length?' ('+clash.length+' replace existing)':'')+'</button></div>';
    o.querySelector('#rsOk').onclick=function(){var all=Object.assign({},sets());keys.forEach(function(dx){var k=findSet(dx)||nameFor(dx);all[k]=R.sets[dx]});store(all);try{L('Prescription sets imported: '+keys.length)}catch(e){}list()}}}

/* ---------- entry points ---------- */
function addButton(){var g=document.querySelector('#set .grid');if(!g||document.getElementById('rsBtn'))return;
  var b=document.createElement('button');b.id='rsBtn';b.type='button';b.className='g';b.textContent='📋 Prescription sets (pre-prescriptions)';b.onclick=function(){list()};g.appendChild(b)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addButton);else addButton();
function onDraw(root){var old=root.querySelector('#rsPad');if(old)old.remove();var sv=root.querySelector('#rxpSet2');if(!sv)return;
  var b=document.createElement('button');b.id='rsPad';b.type='button';b.textContent='📋 Sets form';b.onclick=function(){list()};sv.parentNode.insertBefore(b,sv)}
function hook(){if(!window.RxPad)return false;var cur=RxPad.onDraw;if(cur&&cur._rs)return true;
  var f=function(root,rx,api){if(cur)try{cur(root,rx,api)}catch(e){console.warn(e)}try{onDraw(root,rx,api)}catch(e){console.warn('rxsets',e)}};
  f._rs=1;if(cur)for(var k in cur)if(k.charAt(0)==='_')f[k]=1;RxPad.onDraw=f;return true}
setTimeout(hook,130);setInterval(function(){if(window.RxPad&&RxPad.onDraw&&!RxPad.onDraw._rs)hook()},3000);
window.RxSets={open:function(){list()},form:form,DERM:DERM,parseTable:parseTable,importRows:importRows,importUI:importUI,exportCSV:exportCSV};
})();
