/* Sugar & BP Logbook — patient app (diabetes / endocrine patients).
   Local-first: everything works on the phone without internet. With Google sign-in (when the provider has
   filled config.js), the logbook is backed up to the cloud under the patient's own account and can be shared
   with the doctor through an encrypted, expiring link / QR that the clinic opens in NEWCLINIC.
   The app records what the patient measured and took. It never calculates or suggests doses. */
(function(){
'use strict';
var $=function(s){return document.querySelector(s)},M=$('#m');
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
function dk(t){var d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function hm(t){var d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
function dshow(k){var a=k.split('-');return a[2]+'-'+a[1]}
function toast(t){var e=document.createElement('div');e.className='toast';e.textContent=t;document.body.appendChild(e);setTimeout(function(){e.remove()},1800)}

/* ---------- language ---------- */
var LANG=localStorage.getItem('PL1.lang')||'en';
function t(en,te){return LANG==='te'&&te?te:en}
$('#langB').onclick=function(){LANG=LANG==='te'?'en':'te';localStorage.setItem('PL1.lang',LANG);$('#langB').textContent=LANG==='te'?'EN':'తె';draw()};$('#langB').textContent=LANG==='te'?'EN':'తె';

/* ---------- data ---------- */
var SLOTS=[['f','Fasting','పరగడుపున'],['ab','2 h after breakfast','టిఫిన్ తర్వాత 2 గం'],['bl','Before lunch','భోజనానికి ముందు'],['al','2 h after lunch','భోజనం తర్వాత 2 గం'],['bd','Before dinner','రాత్రి భోజనానికి ముందు'],['ad','2 h after dinner','రాత్రి భోజనం తర్వాత 2 గం'],['bt','Bedtime','పడుకునే ముందు'],['n','Night (2–3 am)','రాత్రి 2–3'],['r','Random','ఎప్పుడైనా']];
function slotName(k){var s=SLOTS.find(function(x){return x[0]===k});return s?t(s[1],s[2]):k}
var USER=null,DB=null;
function key(){return'PL1.db.'+(USER?USER.uid:'local')}
function load(){try{DB=JSON.parse(localStorage.getItem(key())||'null')}catch(e){DB=null}DB=DB||{v:1,profile:{name:''},meds:[],log:[],consent:0};DB.log=DB.log||[];DB.meds=DB.meds||[];return DB}
function save(){try{localStorage.setItem(key(),JSON.stringify(DB))}catch(e){toast('Phone storage full')}}
function live(){return DB.log.filter(function(e){return!e.del})}
function put(e){e.u=Date.now();var i=DB.log.findIndex(function(x){return x.id===e.id});if(i>=0)DB.log[i]=e;else DB.log.push(e);save();cloudPut('log/'+e.id,e)}
function guessSlot(d){var h=d.getHours();return h<9?'f':h<11?'ab':h<13?'bl':h<16?'al':h<20?'bd':h<22?'ad':h<24?'bt':'r'}

/* ---------- cloud (optional) ---------- */
var FB=null;
function libs(){if(!window.PL_FIREBASE)return Promise.reject(new Error('Cloud not set up yet'));if(window.firebase&&firebase.database)return Promise.resolve();
  var b='https://www.gstatic.com/firebasejs/8.10.1/',ld=function(s){return new Promise(function(ok,no){var x=document.createElement('script');x.src=b+s;x.onload=ok;x.onerror=function(){no(new Error('Could not load '+s))};document.head.appendChild(x)})};
  return ld('firebase-app.js').then(function(){return Promise.all([ld('firebase-auth.js'),ld('firebase-database.js')])})}
function app(){if(!FB){FB=firebase.apps.length?firebase.app():firebase.initializeApp(window.PL_FIREBASE)}return FB}
function ref(p){return firebase.database(app()).ref('u/'+USER.uid+(p?'/'+p:''))}
function cloudPut(p,v){if(!USER)return;try{ref(p).set(v).catch(function(){})}catch(e){}}
function merge(remote){if(!remote)return;var L=remote.log||{};Object.keys(L).forEach(function(id){var r=L[id],i=DB.log.findIndex(function(x){return x.id===id});if(i<0)DB.log.push(r);else if((r.u||0)>(DB.log[i].u||0))DB.log[i]=r});
  if(remote.meds&&(remote.medsU||0)>(DB.medsU||0)){DB.meds=remote.meds;DB.medsU=remote.medsU}if(remote.profile&&(remote.profile.u||0)>((DB.profile||{}).u||0))DB.profile=remote.profile;if(remote.consent)DB.consent=remote.consent;save()}
function pushAll(){if(!USER)return;var o={};DB.log.forEach(function(e){o[e.id]=e});ref().update({log:o,meds:DB.meds,medsU:DB.medsU||0,profile:DB.profile,consent:DB.consent||0}).catch(function(){})}
async function signIn(){try{await libs();app();var p=new firebase.auth.GoogleAuthProvider();try{await firebase.auth().signInWithPopup(p)}catch(e){if(/popup/i.test(e.code||'')){await firebase.auth().signInWithRedirect(p);return}throw e}}catch(e){alert(t('Sign-in failed: ','సైన్-ఇన్ విఫలం: ')+(e.message||e))}}
function watchAuth(){if(!window.PL_FIREBASE)return;libs().then(function(){app();firebase.auth().onAuthStateChanged(function(u){var was=USER&&USER.uid;USER=u?{uid:u.uid,name:u.displayName,email:u.email}:null;
  if(USER&&!was){var loc=null;try{loc=JSON.parse(localStorage.getItem('PL1.db.local')||'null')}catch(e){}load();
    if(loc&&loc.log&&loc.log.length){loc.log.forEach(function(e){if(!DB.log.some(function(x){return x.id===e.id}))DB.log.push(e)});if(!DB.meds.length&&loc.meds)DB.meds=loc.meds;if(!DB.consent)DB.consent=loc.consent;if(!DB.profile.name&&loc.profile)DB.profile=loc.profile;save();localStorage.removeItem('PL1.db.local')}
    ref().once('value').then(function(s){merge(s.val());if(!DB.profile.name&&USER.name)DB.profile.name=USER.name;pushAll();draw()})}
  if(!USER)load();draw()})}).catch(function(){})}

/* ---------- sheets ---------- */
function sheet(html,bind){var o=document.createElement('div');o.className='ov';o.innerHTML='<div class="sheet">'+html+'</div>';o.onclick=function(e){if(e.target===o)o.remove()};document.body.appendChild(o);bind&&bind(o.querySelector('.sheet'),function(){o.remove()});var f=o.querySelector('input');f&&setTimeout(function(){f.focus()},80)}
function chips(name,list,cur){return'<div class="chips" data-ch="'+name+'">'+list.map(function(x){return'<button type="button" data-v="'+x[0]+'" class="'+(x[0]===cur?'on':'')+'">'+esc(x[1])+'</button>'}).join('')+'</div>'}
function chipVal(s,name){var b=s.querySelector('[data-ch="'+name+'"] .on');return b?b.dataset.v:''}
function bindChips(s){s.querySelectorAll('[data-ch]').forEach(function(g){g.querySelectorAll('button').forEach(function(b){b.onclick=function(){g.querySelectorAll('button').forEach(function(x){x.classList.remove('on')});b.classList.add('on')}})})}
function whenInput(t0){var d=new Date(t0||Date.now());d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return'<label>'+t('Date & time','తేదీ, సమయం')+'</label><input id="wt" type="datetime-local" value="'+d.toISOString().slice(0,16)+'">'}
function whenVal(s){var v=s.querySelector('#wt').value;return v?new Date(v).getTime():Date.now()}

function addSugar(e){e=e||{};var now=new Date(e.t||Date.now());
  sheet('<h3>🩸 '+t('Blood sugar','షుగర్')+'</h3><label>'+t('Reading (mg/dL)','రీడింగ్ (mg/dL)')+'</label><input id="sv" type="number" inputmode="numeric" min="20" max="700" value="'+(e.v||'')+'">'+
   '<label>'+t('When','ఎప్పుడు')+'</label>'+chips('slot',SLOTS.map(function(x){return[x[0],t(x[1],x[2])]}),e.s||guessSlot(now))+whenInput(e.t)+
   '<label><input type="checkbox" id="hy" style="width:auto"'+(e.hy?' checked':'')+'> '+t('I had low-sugar symptoms (shaking, sweating, confusion)','షుగర్ తగ్గిన లక్షణాలు ఉన్నాయి')+'</label>'+
   '<label>'+t('Note (optional)','నోట్')+'</label><input id="sn" value="'+esc(e.n||'')+'" placeholder="'+t('e.g. skipped lunch, fever','ఉదా: భోజనం మానేశాను')+'">'+
   '<div class="btns">'+(e.id?'<button class="big sec" id="del">🗑</button>':'')+'<button class="big" id="ok">'+t('Save','సేవ్')+'</button></div>',function(s,close){bindChips(s);
    s.querySelector('#ok').onclick=function(){var v=+s.querySelector('#sv').value;if(!(v>=20&&v<=700))return alert(t('Enter a reading between 20 and 700','20–700 మధ్య రీడింగ్ నమోదు చేయండి'));
      var x={id:e.id||uid(),k:'sugar',v:v,s:chipVal(s,'slot')||'r',t:whenVal(s),hy:s.querySelector('#hy').checked,n:s.querySelector('#sn').value.trim()};put(x);close();draw();safety(x)};
    var d=s.querySelector('#del');if(d)d.onclick=function(){e.del=1;put(e);close();draw()}})}
function safety(x){if(x.v<70||x.hy)sheet('<h3>⚠ '+t('Low sugar','షుగర్ తక్కువగా ఉంది')+'</h3><div class="warn">'+t('Follow the low-sugar plan your doctor gave you. If you feel unwell, confused, or it does not come up, call your doctor or 108 now.','మీ డాక్టర్ ఇచ్చిన లో-షుగర్ సూచనలు పాటించండి. అస్వస్థతగా ఉంటే లేదా షుగర్ పెరగకపోతే వెంటనే డాక్టర్‌కు లేదా 108కు కాల్ చేయండి.')+'</div><div class="btns"><a class="big" style="text-align:center;text-decoration:none" href="tel:108">📞 108</a><button class="big sec" id="x">OK</button></div>',function(s,c){s.querySelector('#x').onclick=c});
  else if(x.v>=300)sheet('<h3>'+t('Very high sugar','షుగర్ చాలా ఎక్కువ')+'</h3><div class="warn">'+t('Follow your doctor\'s advice for high readings. If it stays high, or you feel very unwell, vomit, or are drowsy, contact your doctor today.','ఎక్కువ రీడింగ్‌లకు డాక్టర్ సలహా పాటించండి. ఎక్కువగానే ఉంటే, వాంతులు/మగత ఉంటే ఈరోజే డాక్టర్‌ను సంప్రదించండి.')+'</div><button class="big sec" id="x" style="margin-top:10px">OK</button>',function(s,c){s.querySelector('#x').onclick=c})}

function addDose(e){e=e||{};var meds=DB.meds;
  sheet('<h3>💉 '+t('Medicine taken','మందు వేసుకున్నాను')+'</h3>'+(meds.length?'':'<div class="note">'+t('Add your medicines in the 💊 tab first (as your doctor prescribed).','ముందుగా 💊 ట్యాబ్‌లో మీ మందులు జోడించండి.')+'</div>')+
   '<label>'+t('Medicine','మందు')+'</label>'+chips('med',meds.map(function(m){return[m.id,m.name]}),e.m||(meds[0]&&meds[0].id))+
   '<label>'+t('Units / tablets taken','యూనిట్లు / మాత్రలు')+'</label><input id="du" inputmode="decimal" value="'+esc(e.v||'')+'" placeholder="'+t('as prescribed','డాక్టర్ చెప్పినట్లు')+'">'+whenInput(e.t)+
   '<p class="muted">'+t('Record what you actually took. This app does not suggest doses.','మీరు వేసుకున్నది నమోదు చేయండి. ఈ యాప్ డోసులు సూచించదు.')+'</p>'+
   '<div class="btns">'+(e.id?'<button class="big sec" id="del">🗑</button>':'')+'<button class="big" id="ok">'+t('Save','సేవ్')+'</button></div>',function(s,close){bindChips(s);
    s.querySelector('#ok').onclick=function(){var m=chipVal(s,'med');if(!m)return alert(t('Pick a medicine','మందు ఎంచుకోండి'));put({id:e.id||uid(),k:'dose',m:m,v:s.querySelector('#du').value.trim(),t:whenVal(s)});close();draw()};
    var d=s.querySelector('#del');if(d)d.onclick=function(){e.del=1;put(e);close();draw()}})}
function addSimple(k,e){e=e||{};var L={bp:['❤️ '+t('Blood pressure','బీపీ'),'Systolic / diastolic (e.g. 130/80)'],wt:['⚖ '+t('Weight','బరువు'),'kg'],steps:['👣 '+t('Steps today','ఈరోజు అడుగులు'),'steps']}[k];
  sheet('<h3>'+L[0]+'</h3><label>'+L[1]+'</label><input id="v1" inputmode="'+(k==='bp'?'text':'decimal')+'" value="'+esc(k==='bp'&&e.v?e.v+'/'+e.v2:(e.v||''))+'">'+(k==='bp'?'<label>'+t('Pulse (optional)','పల్స్')+'</label><input id="v3" inputmode="numeric" value="'+esc(e.p||'')+'">':'')+whenInput(e.t)+
   '<div class="btns">'+(e.id?'<button class="big sec" id="del">🗑</button>':'')+'<button class="big" id="ok">'+t('Save','సేవ్')+'</button></div>',function(s,close){
    s.querySelector('#ok').onclick=function(){var raw=s.querySelector('#v1').value.trim(),x={id:e.id||uid(),k:k,t:whenVal(s)};
      if(k==='bp'){var m=raw.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);if(!m)return alert('e.g. 130/80');x.v=+m[1];x.v2=+m[2];var p=+s.querySelector('#v3').value;if(p)x.p=p}
      else{var n=parseFloat(raw);if(!(n>0))return alert(t('Enter a number','సంఖ్య నమోదు చేయండి'));x.v=n}put(x);close();draw()};
    var d=s.querySelector('#del');if(d)d.onclick=function(){e.del=1;put(e);close();draw()}})}
function edit(id){var e=DB.log.find(function(x){return x.id===id});if(!e)return;({sugar:addSugar,dose:addDose}[e.k]||function(x){addSimple(e.k,x)})(e)}

/* ---------- screens ---------- */
var TAB='home';
document.querySelectorAll('nav button').forEach(function(b){b.onclick=function(){TAB=b.dataset.t;document.querySelectorAll('nav button').forEach(function(x){x.classList.toggle('on',x===b)});draw();scrollTo(0,0)}});
function label(e){var m;if(e.k==='sugar')return'<b>'+e.v+'</b> mg/dL · '+slotName(e.s)+(e.hy?' · ⚠':'');if(e.k==='dose'){m=DB.meds.find(function(x){return x.id===e.m});return'💊 '+esc(m?m.name:'?')+(e.v?' · '+esc(e.v):'')}
  if(e.k==='bp')return'❤️ <b>'+e.v+'/'+e.v2+'</b>'+(e.p?' · '+e.p+'/min':'');if(e.k==='wt')return'⚖ <b>'+e.v+'</b> kg';return'👣 <b>'+e.v+'</b> '+t('steps','అడుగులు')}
function tag(e){if(e.k!=='sugar')return'';return e.v<70?'<span class="tag lo">'+t('LOW','తక్కువ')+'</span>':e.v>=300?'<span class="tag hi">'+t('VERY HIGH','చాలా ఎక్కువ')+'</span>':''}
function home(){var today=dk(Date.now()),L=live().filter(function(e){return dk(e.t)===today}).sort(function(a,b){return b.t-a.t});
  var due=DB.meds.filter(function(m){return(m.times||[]).length}).map(function(m){var taken=L.filter(function(e){return e.k==='dose'&&e.m===m.id}).length;return'<div class="row"><span>💊 '+esc(m.name)+' <small>'+esc(m.dose||'')+'</small></span><span class="tag '+(taken>=(m.times||[]).length?'ok':'')+'">'+taken+'/'+m.times.length+'</span></div>'}).join('');
  return'<div class="c"><h2>'+t('Add today','ఈరోజు నమోదు')+'</h2><div class="qa"><button data-a="sugar"><span>🩸</span>'+t('Sugar','షుగర్')+'</button><button data-a="dose"><span>💉</span>'+t('Medicine','మందు')+'</button><button data-a="bp"><span>❤️</span>BP</button><button data-a="wt"><span>⚖</span>'+t('Weight','బరువు')+'</button><button data-a="steps"><span>👣</span>'+t('Steps','అడుగులు')+'</button><button data-a="share"><span>🩺</span>'+t('Doctor','డాక్టర్')+'</button></div></div>'+
   (due?'<div class="c"><h2>'+t('Medicines today','ఈరోజు మందులు')+'</h2>'+due+'</div>':'')+
   '<div class="c"><h2>'+t('Today','ఈరోజు')+' <small class="muted">'+dshow(today)+'</small></h2>'+(L.length?L.map(function(e){return'<div class="row" data-e="'+e.id+'"><span>'+label(e)+' '+tag(e)+'</span><small>'+hm(e.t)+'</small></div>'}).join(''):'<p class="muted">'+t('Nothing yet today.','ఈరోజు ఇంకా ఏమీ లేదు.')+'</p>')+'</div>'+acctCard()}
function acctCard(){if(USER)return'<div class="c note">☁ '+t('Backed up to your Google account','మీ Google ఖాతాలో భద్రపరచబడింది')+': <b>'+esc(USER.email||'')+'</b></div>';
  return window.PL_FIREBASE?'<div class="c"><p class="muted">'+t('Sign in with Google to back up your logbook and share it with your doctor.','బ్యాకప్ మరియు డాక్టర్‌తో పంచుకోవడానికి Google తో సైన్ ఇన్ చేయండి.')+'</p><button class="big" id="sgn">G  '+t('Sign in with Google','Google తో సైన్ ఇన్')+'</button></div>':'<div class="c note">'+t('Saved on this phone only.','ఈ ఫోన్‌లో మాత్రమే సేవ్ అవుతుంది.')+'</div>'}
function days(n){var o=[];for(var i=n-1;i>=0;i--)o.push(dk(Date.now()-i*864e5));return o}
function diary(){var D=days(14).reverse(),L=live();
  var cell=function(d,s){var v=L.filter(function(e){return e.k==='sugar'&&e.s===s&&dk(e.t)===d}).map(function(e){return'<span data-e="'+e.id+'" class="'+(e.v<70?'tag lo':e.v>=300?'tag hi':'')+'">'+e.v+'</span>'}).join(' ');return'<td>'+v+'</td>'};
  var other=function(d){return L.filter(function(e){return dk(e.t)===d&&e.k!=='sugar'}).map(function(e){return'<span data-e="'+e.id+'">'+label(e)+'</span>'}).join('<br>')};
  return'<div class="c"><h2>📒 '+t('Sugar diary (14 days)','షుగర్ డైరీ (14 రోజులు)')+'</h2><div class="scr"><table><tr><th>'+t('Date','తేదీ')+'</th>'+SLOTS.map(function(s){return'<th>'+esc(t(s[1],s[2]))+'</th>'}).join('')+'</tr>'+
   D.map(function(d){return'<tr><td><b>'+dshow(d)+'</b></td>'+SLOTS.map(function(s){return cell(d,s[0])}).join('')+'</tr>'}).join('')+'</table></div><p class="muted">'+t('Tap a value to edit.','మార్చడానికి విలువను నొక్కండి.')+'</p></div>'+
   '<div class="c"><h2>'+t('Medicines, BP, weight, steps','మందులు, బీపీ, బరువు, అడుగులు')+'</h2>'+D.map(function(d){var o=other(d);return o?'<div class="row"><b>'+dshow(d)+'</b><span style="text-align:right">'+o+'</span></div>':''}).join('')+'</div>'}
function line(series,W,H,opt){opt=opt||{};var pts=[];series.forEach(function(s){s.p.forEach(function(p){pts.push(p.y)})});if(!pts.length)return'<p class="muted">'+t('No readings yet.','ఇంకా రీడింగ్‌లు లేవు.')+'</p>';
  var lo=Math.min.apply(0,pts.concat(opt.lo!=null?[opt.lo]:[])),hi=Math.max.apply(0,pts.concat(opt.hi!=null?[opt.hi]:[]));if(hi===lo){hi++;lo--}var t0=opt.from,t1=Date.now(),P=26;
  var x=function(tt){return P+(tt-t0)*(W-P-6)/(t1-t0)},y=function(v){return H-18-(v-lo)*(H-26)/(hi-lo)};
  var g='';for(var i=0;i<=3;i++){var v=lo+(hi-lo)*i/3;g+='<line x1="'+P+'" x2="'+(W-4)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#e2e8f0"/><text x="2" y="'+(y(v)+3)+'" font-size="9" fill="#64748b">'+Math.round(v)+'</text>'}
  if(opt.band)g+='<line x1="'+P+'" x2="'+(W-4)+'" y1="'+y(opt.band)+'" y2="'+y(opt.band)+'" stroke="#dc2626" stroke-dasharray="4 3"/><text x="'+(W-6)+'" y="'+(y(opt.band)-3)+'" font-size="9" text-anchor="end" fill="#dc2626">70</text>';
  var s=series.map(function(se){var p=se.p.filter(function(q){return q.t>=t0}).sort(function(a,b){return a.t-b.t});if(!p.length)return'';return(se.line!==false?'<polyline fill="none" stroke="'+se.c+'" stroke-width="2" points="'+p.map(function(q){return x(q.t).toFixed(1)+','+y(q.y).toFixed(1)}).join(' ')+'"/>':'')+p.map(function(q){return'<circle cx="'+x(q.t).toFixed(1)+'" cy="'+y(q.y).toFixed(1)+'" r="3" fill="'+se.c+'"/>'}).join('')}).join('');
  return'<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto">'+g+s+'<text x="'+P+'" y="'+(H-4)+'" font-size="9" fill="#64748b">'+dshow(dk(t0))+'</text><text x="'+(W-4)+'" y="'+(H-4)+'" font-size="9" text-anchor="end" fill="#64748b">'+t('today','ఈరోజు')+'</text></svg>'+
   '<div class="muted">'+series.map(function(se){return'<span style="color:'+se.c+'">●</span> '+se.n}).join(' &nbsp; ')+'</div>'}
var RANGE=30;
function charts(){var from=Date.now()-RANGE*864e5,L=live().filter(function(e){return e.t>=from}),S=function(k,f){return L.filter(function(e){return e.k===k&&(!f||f(e))}).map(function(e){return{t:e.t,y:e.v,y2:e.v2}})};
  var sug=L.filter(function(e){return e.k==='sugar'}),avg=function(a){return a.length?Math.round(a.reduce(function(s,e){return s+e.v},0)/a.length):'—'};
  var f=sug.filter(function(e){return e.s==='f'}),pp=sug.filter(function(e){return/^a/.test(e.s)});
  return'<div class="c"><div class="chips">'+[7,14,30,90].map(function(n){return'<button data-r="'+n+'" class="'+(n===RANGE?'on':'')+'">'+n+' '+t('days','రోజులు')+'</button>'}).join('')+'</div></div>'+
   '<div class="c"><h2>🩸 '+t('Sugar','షుగర్')+'</h2>'+line([{n:t('Fasting','పరగడుపున'),c:'#0369a1',p:S('sugar',function(e){return e.s==='f'})},{n:t('After meals','భోజనం తర్వాత'),c:'#ea580c',p:S('sugar',function(e){return/^a/.test(e.s)})},{n:t('Other','ఇతర'),c:'#64748b',line:false,p:S('sugar',function(e){return e.s!=='f'&&!/^a/.test(e.s)})}],340,170,{from:from,band:70,lo:60})+
   '<p style="font-size:13px">'+t('Average','సగటు')+': '+t('fasting','పరగడుపున')+' <b>'+avg(f)+'</b> · '+t('after meals','భోజనం తర్వాత')+' <b>'+avg(pp)+'</b> · '+t('low readings (<70)','తక్కువ (<70)')+' <b>'+sug.filter(function(e){return e.v<70||e.hy}).length+'</b></p></div>'+
   '<div class="c"><h2>❤️ BP</h2>'+line([{n:'Systolic',c:'#be123c',p:S('bp')},{n:'Diastolic',c:'#7c3aed',p:L.filter(function(e){return e.k==='bp'}).map(function(e){return{t:e.t,y:e.v2}})}],340,150,{from:from})+'</div>'+
   '<div class="c"><h2>⚖ '+t('Weight','బరువు')+'</h2>'+line([{n:'kg',c:'#0f766e',p:S('wt')}],340,130,{from:from})+'</div>'+
   '<div class="c"><h2>👣 '+t('Steps','అడుగులు')+'</h2>'+line([{n:t('steps','అడుగులు'),c:'#16a34a',p:S('steps')}],340,130,{from:from})+'</div>'}
function meds(){return'<div class="c"><h2>💊 '+t('My medicines','నా మందులు')+'</h2><p class="muted">'+t('Enter them exactly as your doctor prescribed. Change only when your doctor changes them.','డాక్టర్ రాసినట్లే నమోదు చేయండి.')+'</p>'+
   (DB.meds.map(function(m){return'<div class="row" data-m="'+m.id+'"><span><b>'+esc(m.name)+'</b> <small>'+esc(m.dose||'')+'</small><br><small>'+(m.times||[]).join(', ')+'</small></span><span>✏</span></div>'}).join('')||'<p class="muted">—</p>')+
   '<button class="big" id="addM" style="margin-top:10px">＋ '+t('Add medicine','మందు జోడించు')+'</button></div>'+
   '<div class="c"><h2>'+t('My details','నా వివరాలు')+'</h2><label>'+t('Name','పేరు')+'</label><input id="pn" value="'+esc(DB.profile.name||'')+'"><button class="big sec" id="pnS" style="margin-top:8px">'+t('Save','సేవ్')+'</button></div>'+
   '<div class="c"><h2>'+t('My data','నా డేటా')+'</h2><button class="big sec" id="csv">⬇ '+t('Download my logbook (CSV)','నా లాగ్‌బుక్ డౌన్‌లోడ్')+'</button><a href="privacy.html" style="display:block;margin:10px 0;color:#0f766e">'+t('Privacy notice','గోప్యతా నోటీసు')+'</a><button class="big" id="wipe" style="background:#b91c1c">🗑 '+t('Delete all my data','నా డేటా మొత్తం తొలగించు')+'</button></div>'}
function editMed(m){m=m||{};var T=[['morning',t('Morning','ఉదయం')],['afternoon',t('Afternoon','మధ్యాహ్నం')],['evening',t('Evening','సాయంత్రం')],['night',t('Night','రాత్రి')]];
  sheet('<h3>💊 '+t('Medicine','మందు')+'</h3><label>'+t('Name (as on prescription)','పేరు')+'</label><input id="mn" value="'+esc(m.name||'')+'" placeholder="e.g. Metformin 500 / Insulin Glargine"><label>'+t('Dose as prescribed','డాక్టర్ చెప్పిన డోసు')+'</label><input id="md" value="'+esc(m.dose||'')+'" placeholder="e.g. 1 tablet / 10 units">'+
   '<label>'+t('When','ఎప్పుడు')+'</label><div class="chips" id="mt">'+T.map(function(x){return'<button type="button" data-v="'+x[0]+'" class="'+((m.times||[]).indexOf(x[0])>=0?'on':'')+'">'+x[1]+'</button>'}).join('')+'</div>'+
   '<div class="btns">'+(m.id?'<button class="big sec" id="del">🗑</button>':'')+'<button class="big" id="ok">'+t('Save','సేవ్')+'</button></div>',function(s,close){s.querySelectorAll('#mt button').forEach(function(b){b.onclick=function(){b.classList.toggle('on')}});
    s.querySelector('#ok').onclick=function(){var n=s.querySelector('#mn').value.trim();if(!n)return;var o={id:m.id||uid(),name:n,dose:s.querySelector('#md').value.trim(),times:[].map.call(s.querySelectorAll('#mt .on'),function(b){return b.dataset.v})};
      var i=DB.meds.findIndex(function(x){return x.id===o.id});if(i>=0)DB.meds[i]=o;else DB.meds.push(o);DB.medsU=Date.now();save();cloudPut('meds',DB.meds);cloudPut('medsU',DB.medsU);close();draw()};
    var d=s.querySelector('#del');if(d)d.onclick=function(){DB.meds=DB.meds.filter(function(x){return x.id!==m.id});DB.medsU=Date.now();save();cloudPut('meds',DB.meds);cloudPut('medsU',DB.medsU);close();draw()}})}

/* ---------- share with doctor ---------- */
function b64u(buf){var s='',b=new Uint8Array(buf);for(var i=0;i<b.length;i++)s+=String.fromCharCode(b[i]);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function snapshot(nDays){var from=Date.now()-nDays*864e5,L=live().filter(function(e){return e.t>=from});
  return{v:1,name:DB.profile.name||'',made:Date.now(),from:from,
    sugar:L.filter(function(e){return e.k==='sugar'}).map(function(e){return[e.t,e.s,e.v,e.hy?1:0]}),
    dose:L.filter(function(e){return e.k==='dose'}).map(function(e){var m=DB.meds.find(function(x){return x.id===e.m});return[e.t,m?m.name:'?',e.v||'']}),
    bp:L.filter(function(e){return e.k==='bp'}).map(function(e){return[e.t,e.v,e.v2,e.p||0]}),wt:L.filter(function(e){return e.k==='wt'}).map(function(e){return[e.t,e.v]}),
    steps:L.filter(function(e){return e.k==='steps'}).map(function(e){return[e.t,e.v]}),meds:DB.meds.map(function(m){return[m.name,m.dose||'',(m.times||[]).join(',')]})}}
async function makeShare(nDays,hours){var k=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12)),ck=await crypto.subtle.importKey('raw',k,'AES-GCM',false,['encrypt']);
  var ct=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},ck,new TextEncoder().encode(JSON.stringify(snapshot(nDays)))),id=b64u(crypto.getRandomValues(new Uint8Array(12)));
  var exp=Date.now()+hours*3600e3;await firebase.database(app()).ref('share/'+id).set({o:USER.uid,exp:exp,iv:b64u(iv),c:b64u(ct)});
  DB.shares=(DB.shares||[]).concat([{id:id,exp:exp,at:Date.now()}]).slice(-20);save();
  var base=location.href.replace(/patient\/.*$/,''),host=String(window.PL_FIREBASE.databaseURL).replace(/^https:\/\//,'').replace(/\/$/,'');
  return base+'#plog='+id+'.'+b64u(k)+'.'+encodeURIComponent(host)}
function share(){var can=!!(USER&&window.PL_FIREBASE),sh=(DB.shares||[]).filter(function(s){return s.exp>Date.now()});
  return'<div class="c"><h2>🩺 '+t('Share with my doctor','డాక్టర్‌తో పంచుకోండి')+'</h2>'+
   (can?'<p class="muted">'+t('Makes a private, encrypted link and QR. Your doctor scans it in the clinic app. It stops working after the time you choose.','ఎన్‌క్రిప్ట్ చేసిన లింక్/QR తయారవుతుంది. మీరు ఎంచుకున్న సమయం తర్వాత పనిచేయదు.')+'</p>'+
     '<label>'+t('Period','కాలం')+'</label>'+chips('rng',[['14','14 '+t('days','రోజులు')],['30','30 '+t('days','రోజులు')],['90','90 '+t('days','రోజులు')]],'30')+
     '<label>'+t('Link works for','లింక్ పనిచేసే సమయం')+'</label>'+chips('exp',[['24','1 '+t('day','రోజు')],['168','7 '+t('days','రోజులు')]],'168')+
     '<button class="big" id="mk" style="margin-top:12px">'+t('Make QR for doctor','డాక్టర్ కోసం QR తయారు చేయి')+'</button><div id="qr" style="text-align:center;margin-top:12px"></div>'
    :'<div class="note">'+(window.PL_FIREBASE?t('Sign in with Google (Today tab) to share a link. Or show / print the summary below.','లింక్ కోసం Google తో సైన్ ఇన్ చేయండి. లేదా క్రింది సారాంశాన్ని చూపించండి / ప్రింట్ చేయండి.'):t('Show or print the summary below at your visit.','మీ సందర్శనలో క్రింది సారాంశాన్ని చూపించండి లేదా ప్రింట్ చేయండి.'))+'</div>')+
   (sh.length?'<h2 style="margin-top:14px">'+t('Active links','యాక్టివ్ లింకులు')+'</h2>'+sh.map(function(s){return'<div class="row"><small>'+t('made','తయారు')+' '+new Date(s.at).toLocaleString()+' · '+t('until','వరకు')+' '+new Date(s.exp).toLocaleString()+'</small><button class="tag lo" data-stop="'+s.id+'">'+t('Stop','ఆపు')+'</button></div>'}).join(''):'')+
   '</div><div class="c"><h2>'+t('Summary for the visit','సందర్శన సారాంశం')+' <button class="tag" id="pr">🖨 '+t('Print','ప్రింట్')+'</button></h2>'+diaryTable(30)+'</div>'}
function diaryTable(n){var D=days(n).reverse(),L=live();return'<div class="scr"><table><tr><th>'+t('Date','తేదీ')+'</th>'+SLOTS.slice(0,8).map(function(s){return'<th>'+esc(t(s[1],s[2]))+'</th>'}).join('')+'<th>BP</th><th>kg</th></tr>'+
  D.filter(function(d){return L.some(function(e){return dk(e.t)===d})}).map(function(d){return'<tr><td>'+dshow(d)+'</td>'+SLOTS.slice(0,8).map(function(s){return'<td>'+L.filter(function(e){return e.k==='sugar'&&e.s===s[0]&&dk(e.t)===d}).map(function(e){return e.v}).join(', ')+'</td>'}).join('')+
   '<td>'+L.filter(function(e){return e.k==='bp'&&dk(e.t)===d}).map(function(e){return e.v+'/'+e.v2}).join(', ')+'</td><td>'+L.filter(function(e){return e.k==='wt'&&dk(e.t)===d}).map(function(e){return e.v}).join(', ')+'</td></tr>'}).join('')+'</table></div>'}

/* ---------- consent + account ---------- */
function consent(){return'<div class="c"><h2>'+t('Before you start','ప్రారంభించే ముందు')+'</h2><p style="font-size:14px">'+t('This logbook stores your sugar, medicine, BP, weight and step entries on this phone, and in your Google account if you sign in. It is shared with a doctor only when you make a QR/link. You can download or delete everything at any time.','ఈ లాగ్‌బుక్ మీ షుగర్, మందులు, బీపీ, బరువు, అడుగుల వివరాలను ఈ ఫోన్‌లో (సైన్ ఇన్ చేస్తే మీ Google ఖాతాలో) ఉంచుతుంది. మీరు QR/లింక్ తయారు చేసినప్పుడు మాత్రమే డాక్టర్‌కు చేరుతుంది. ఎప్పుడైనా డౌన్‌లోడ్ లేదా తొలగించవచ్చు.')+
  ' <a href="privacy.html">'+t('Privacy notice','గోప్యతా నోటీసు')+'</a></p><p class="muted">'+t('It is a diary, not medical advice. Follow your doctor\'s instructions.','ఇది డైరీ మాత్రమే, వైద్య సలహా కాదు.')+'</p><button class="big" id="agree">'+t('I agree','నేను అంగీకరిస్తున్నాను')+'</button></div>'}

function draw(){load();if(!DB.consent){M.innerHTML=consent();$('#agree').onclick=function(){DB.consent=Date.now();save();cloudPut('consent',DB.consent);draw()};return}
  M.innerHTML={home:home,diary:diary,charts:charts,share:share,meds:meds}[TAB]();
  M.querySelectorAll('[data-a]').forEach(function(b){b.onclick=function(){var a=b.dataset.a;if(a==='sugar')addSugar();else if(a==='dose')addDose();else if(a==='share'){document.querySelector('nav [data-t="share"]').click()}else addSimple(a)}});
  M.querySelectorAll('[data-e]').forEach(function(r){r.onclick=function(){edit(r.dataset.e)}});
  M.querySelectorAll('[data-r]').forEach(function(b){b.onclick=function(){RANGE=+b.dataset.r;draw()}});
  M.querySelectorAll('[data-m]').forEach(function(r){r.onclick=function(){editMed(DB.meds.find(function(x){return x.id===r.dataset.m}))}});
  var x;if(x=$('#sgn'))x.onclick=signIn;if(x=$('#addM'))x.onclick=function(){editMed()};
  if(x=$('#pnS'))x.onclick=function(){DB.profile={name:$('#pn').value.trim(),u:Date.now()};save();cloudPut('profile',DB.profile);toast('✓')};
  if(x=$('#csv'))x.onclick=function(){var rows=[['date','time','type','value','value2','slot','medicine','note']].concat(live().sort(function(a,b){return a.t-b.t}).map(function(e){var m=DB.meds.find(function(y){return y.id===e.m});return[dk(e.t),hm(e.t),e.k,e.v,e.v2||'',e.s?slotName(e.s):'',m?m.name:'',e.n||'']}));
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.map(function(r){return r.map(function(c){return'"'+String(c).replace(/"/g,'""')+'"'}).join(',')}).join('\n')],{type:'text/csv'}));a.download='my-logbook.csv';a.click()};
  if(x=$('#wipe'))x.onclick=async function(){if(!confirm(t('Delete ALL your logbook data from this phone'+(USER?' and your cloud account':'')+'? This cannot be undone.','మీ డేటా మొత్తం తొలగించాలా? ఇది తిరిగి రాదు.')))return;
    try{if(USER){for(var s of(DB.shares||[]))await firebase.database(app()).ref('share/'+s.id).remove().catch(function(){});await ref().remove()}}catch(e){}localStorage.removeItem(key());if(USER)await firebase.auth().signOut();toast('Deleted');draw()};
  if(x=$('#pr'))x.onclick=function(){print()};
  if(x=$('#mk'))x.onclick=async function(){x.disabled=true;try{var url=await makeShare(+chipVal(M,'rng')||30,+chipVal(M,'exp')||168),q=$('#qr');q.innerHTML='';new QRCode(q,{text:url,width:220,height:220,correctLevel:QRCode.CorrectLevel.L});
      q.insertAdjacentHTML('beforeend','<p class="muted">'+t('Show this QR to your doctor.','ఈ QR ను డాక్టర్‌కు చూపించండి.')+'</p><button class="big sec" id="cp">'+t('Copy link','లింక్ కాపీ')+'</button>');$('#cp').onclick=function(){navigator.clipboard&&navigator.clipboard.writeText(url);toast('✓')}}
    catch(e){alert(t('Could not make the link: ','లింక్ తయారు కాలేదు: ')+(e.message||e))}x.disabled=false};
  bindChips(M);
  M.querySelectorAll('[data-stop]').forEach(function(b){b.onclick=function(){var id=b.dataset.stop;firebase.database(app()).ref('share/'+id).remove().catch(function(){});DB.shares=(DB.shares||[]).filter(function(s){return s.id!==id});save();draw()}})}
$('#accB').onclick=function(){if(USER){if(confirm(t('Signed in as ','సైన్ ఇన్: ')+USER.email+'\n'+t('Sign out?','సైన్ అవుట్ చేయాలా?')))firebase.auth().signOut()}else if(window.PL_FIREBASE)signIn();else alert(t('Cloud backup is not set up yet. Your data is saved on this phone.','క్లౌడ్ ఇంకా సెటప్ కాలేదు. మీ డేటా ఈ ఫోన్‌లో ఉంది.'))};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(function(){});
load();draw();watchAuth();
window.PLog={snapshot:snapshot,live:live,SLOTS:SLOTS};
})();
