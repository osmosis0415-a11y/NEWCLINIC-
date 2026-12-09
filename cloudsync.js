// Cloud sync for the clinic app (optional, free Firebase Spark plan).
// Syncs only the live queue between devices: queue, token counter, current patient,
// auto-call and fees. PINs, passwords, lock state and the archive stay on each phone.
// Security: you must sign in with an approved clinic login. Database rules allow each
// login to read/write only scc/<its own uid>, and only if listed under /allowed.
(function(){
'use strict';
var DEF_CONF={apiKey:"",authDomain:"",databaseURL:"",projectId:"",storageBucket:"",messagingSenderId:"",appId:""};
// Each clinic can use its own free Firebase project. The connection is stored per phone ('scc_cloud_conf');
// without it cloud sync stays off (each clinic must connect its own project).
function confOk(c){return c&&c.apiKey&&/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebasedatabase\.app|firebaseio\.com)$/.test(String(c.databaseURL||'').replace(/\/$/,''))}
var CONF=(function(){try{var c=JSON.parse(localStorage.getItem('scc_cloud_conf')||'null');if(confOk(c))return c}catch(e){}return DEF_CONF})();
function b64u(t){return btoa(unescape(encodeURIComponent(t))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function ub64u(t){t=t.replace(/-/g,'+').replace(/_/g,'/');while(t.length%4)t+='=';return decodeURIComponent(escape(atob(t)))}
function codeOf(c){return b64u(JSON.stringify({a:c.apiKey,d:c.authDomain,u:String(c.databaseURL).replace(/\/$/,''),p:c.projectId,i:c.appId,m:c.messagingSenderId||'',s:c.storageBucket||''}))}
function parseConf(txt){txt=String(txt||'').trim();if(!txt)throw new Error('Empty');var m=txt.match(/[?&]cloud=([A-Za-z0-9_-]+)/);if(m)txt=m[1];
  var c=null;if(/^[A-Za-z0-9_-]{40,}$/.test(txt)){var o=JSON.parse(ub64u(txt));c={apiKey:o.a,authDomain:o.d,databaseURL:o.u,projectId:o.p,appId:o.i,messagingSenderId:o.m,storageBucket:o.s}}
  else{var g=function(k){var r=txt.match(new RegExp(k+'["\']?\\s*:\\s*["\']([^"\']+)["\']'));return r?r[1]:''};c={apiKey:g('apiKey'),authDomain:g('authDomain'),databaseURL:g('databaseURL'),projectId:g('projectId'),appId:g('appId'),messagingSenderId:g('messagingSenderId'),storageBucket:g('storageBucket')}}
  c.databaseURL=String(c.databaseURL||'').replace(/\/$/,'');if(!confOk(c))throw new Error('This is not a valid clinic cloud code or Firebase config (it needs apiKey and databaseURL).');return c}
function isDefault(){return !confOk(CONF)}
function setConf(c){try{if(c)localStorage.setItem('scc_cloud_conf',JSON.stringify(c));else localStorage.removeItem('scc_cloud_conf');localStorage.setItem(PREF,JSON.stringify({on:false,email:''}))}catch(e){}
  try{if(window.firebase&&firebase.apps&&firebase.apps.length){location.reload();return true}}catch(e){}CONF=c||DEF_CONF;return false}
var V='8.10.1',BASE='https://www.gstatic.com/firebasejs/'+V+'/',PREF='SkinCareClinic_cloud';
var DEV=(function(){try{var d=localStorage.getItem(PREF+'_dev');if(!d){d=Math.random().toString(36).slice(2,10);localStorage.setItem(PREF+'_dev',d)}return d}catch(e){return Math.random().toString(36).slice(2,10)}})();
var C={ref:null,on:false,applying:false,rev:0,status:'off',email:''};
function pref(){try{return JSON.parse(localStorage.getItem(PREF)||'{}')}catch(e){return{}}}
function setPref(p){try{localStorage.setItem(PREF,JSON.stringify(p))}catch(e){}}
function chip(){
  var el=document.getElementById('cloudChip');
  if(!el){var h=document.querySelector('header .hd');if(!h)return;el=document.createElement('button');el.id='cloudChip';el.type='button';
    el.style.cssText='border:0;border-radius:99px;padding:.3rem .6rem;font-weight:800;font-size:.75rem;margin-right:.4rem;cursor:pointer;white-space:nowrap';
    el.onclick=menu;h.insertBefore(el,h.lastElementChild)}
  var m={off:['☁ Off','#e2e8f0','#475569'],wait:['☁ …','#fef3c7','#92400e'],on:['☁ Synced','#dcfce7','#166534'],err:['☁ Error','#fee2e2','#991b1b'],paused:['☁ Paused','#fef3c7','#92400e'],login:['☁ Sign in','#fef3c7','#92400e'],offline:['☁ Offline','#e2e8f0','#475569']}[C.status]||['☁','#e2e8f0','#475569'];
  el.textContent=m[0];el.style.background=m[1];el.style.color=m[2];
}
function set(s){C.status=s;chip()}
function load(src){return new Promise(function(ok,no){var s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=no;document.head.appendChild(s)})}
function libs(){if(window.firebase&&firebase.database&&firebase.auth)return Promise.resolve();return load(BASE+'firebase-app.js').then(function(){return Promise.all([load(BASE+'firebase-auth.js'),load(BASE+'firebase-database.js')])})}
function app(){return firebase.apps.length?firebase.app():firebase.initializeApp(CONF)}
// The queue is stored as one child per patient (scc/<clinic>/q/<id>) so each tap sends and receives only the
// patient that changed, not the whole day's list.
function canon(v){if(Array.isArray(v))return '['+v.map(canon).join(',')+']';if(v&&typeof v==='object')return '{'+Object.keys(v).sort().filter(function(k){return v[k]!==undefined}).map(function(k){return JSON.stringify(k)+':'+canon(v[k])}).join(',')+'}';return JSON.stringify(v===undefined?null:v)}
function qKey(p){return String(p.id).replace(/[.#$\[\]\/]/g,'_')}
// ---- Three-way merge (no lost patients). 'base' is the last state this phone knows is in the cloud. A change
// made on this phone is anything that differs from base; a change from another phone is anything in the
// cloud that differs from base. Both are kept, field by field, so two phones working at the same moment never
// erase each other's patients. base is saved (encrypted, with the queue) so this also works after the app was
// closed offline and reopened.
var base={q:{},s:null},legacyQ=false,pend=0,ghosts=[],dirt={},pushNo=0;
var SCAL=['wipeAt','ctr','act','auto','fees','day'];
function scal(){return{wipeAt:S.wipeAt||0,ctr:S.ctr||1,act:S.act||null,auto:!!S.auto,fees:S.fees,day:(typeof today==='function'?today():'')}}
function rscal(v){return{wipeAt:v.wipeAt||0,ctr:v.ctr||1,act:v.act||null,auto:!!v.auto,fees:v.fees||S.fees,day:v.day||''}}
function payload(){return{rev:++C.rev,updatedAt:firebase.database.ServerValue.TIMESTAMP,by:DEV,day:(typeof today==='function'?today():'')}}
function clone(o){return JSON.parse(JSON.stringify(o))}
function locMap(){var m={};(S.q||[]).forEach(function(p,i){var o=clone(p);o.o=i;m[qKey(p)]=o});return m}
function remMap(q){var m={};ghosts=[];if(Array.isArray(q))q.forEach(function(p,i){if(p&&p.id!=null){var o=window.cleanP?cleanP(p):clone(p);if(!o)return;if(o.o==null)o.o=i;m[qKey(p)]=o}});
  else Object.keys(q||{}).forEach(function(k){if(!q[k])return;if(q[k].id==null){ghosts.push(k);return}var c=window.cleanP?cleanP(q[k]):clone(q[k]);if(c)m[k]=c}); // a half record (an edit that reached the cloud after the patient was removed) is cleaned up
  return m}
function loadBase(){var b=S.qb;base=b&&b.cid===C.uid?{q:b.q||{},s:b.s||null}:{q:{},s:null};dirt=b&&b.cid===C.uid&&b.d||{}}
// base (last cloud state seen) is always stored; 'dirt' lists this phone's changes the cloud has not confirmed yet, so after
// closing the app offline they are resent instead of being taken as deleted, and old values are never mistaken for new ones
function keepBase(){S.qb={cid:C.uid,q:base.q,s:base.s,d:dirt}}
function same(a,b){return canon(a)===canon(b)}
function merge1(b,l,r,d){ // one patient: base, local, remote (undefined = absent), d = unconfirmed change on this phone
  if(d){if(!l)return null;if(!r)return l}
  if(b&&!l)return null;            // deleted on this phone (cancel / close day / undo): deletion wins
  if(b&&!r)return null;            // deleted on another phone: deletion wins
  if(!l)return r||null;            // new from another phone
  if(!r)return l;                  // new on this phone, not sent yet
  var bb=b||{},out=Object.assign({},r),ks={};Object.keys(l).concat(Object.keys(bb)).forEach(function(k){ks[k]=1});
  Object.keys(ks).forEach(function(k){if(!same(l[k],bb[k])){if(l[k]===undefined)delete out[k];else out[k]=l[k]}});
  return out}
function mergeS(b,l,r){var out={},bb=b||{};SCAL.forEach(function(k){out[k]=dirt['s/'+k]?l[k]:!b?r[k]:(!same(l[k],bb[k])?l[k]:r[k])});
  // counter: a reset (close day) on one side wins; if both phones moved it, the higher number wins so none repeats
  if(!b||(!same(l.ctr,bb.ctr)&&!same(r.ctr,bb.ctr)))out.ctr=Math.max(+l.ctr||1,+r.ctr||1);
  out.wipeAt=Math.max(l.wipeAt||0,r.wipeAt||0);return out}
function dupWarn(){var seen={},d=[];(S.q||[]).forEach(function(p){if(p.status==='Cancelled')return;var k=p.tokenNo+'|'+p.scanDate;if(seen[k])d.push(p.tokenNo);seen[k]=1});
  d=d.filter(function(t){return !dupWarn.shown[t]});if(!d.length)return;d.forEach(function(t){dupWarn.shown[t]=1});
  try{Swal.fire({icon:'warning',title:'Same token on two phones',text:d.join(', ')+' was registered on two phones at the same moment. Both patients are kept in the queue (marked DUPLICATE). Please give one of them a new card.'})}catch(e){}}
dupWarn.shown={};
function bytesIn(q){var n=0,m=remMap(q);Object.keys(m).forEach(function(k){if(!same(m[k],base.q[k]))n+=canon(m[k]).length});return n}
function pub(){
  // Public, name-free summary for the patient status page (token numbers only)
  var q=S.q||[],a=q.find(function(p){return p.id===S.act}),tk=function(p){if(!/^OPD-/.test(String(p.tokenNo)))return String(p.tokenNo);var n=parseInt(String(p.tokenNo).replace(/\D/g,''),10);return isNaN(n)?p.tokenNo:n};
  var c=q.filter(function(p){return p.status==='Completed'&&p.calledAtTimestamp&&p.completedAtTimestamp}).slice(-10)
         .map(function(p){return (p.completedAtTimestamp-p.calledAtTimestamp)/60000}).filter(function(m){return m>0.3&&m<60});
  return{clinic:S.cfg&&S.cfg.name||'Clinic',day:(typeof today==='function'?today():''),serving:a?tk(a):null,
    waiting:q.filter(function(p){return p.status==='Waiting'}).map(tk),done:q.filter(function(p){return p.status==='Completed'}).map(tk),
    noshow:q.filter(function(p){return p.status==='No-Show'}).map(tk),last:(function(){var o={};q.forEach(function(p){var m=String(p.tokenNo).match(/^([A-Z])-(\d+)$/);if(!m||!(p.status==='Serving'||p.status==='Completed'))return;var t=p.calledAtTimestamp||0;if(!o[m[1]]||t>o[m[1]].t)o[m[1]]={n:+m[2],t:t}});var r={};for(var k in o)r[k]=o[k].n;return r})(),ses:(function(){try{return sessions().map(function(x){return{k:x.k,n:x.n}})}catch(e){return[]}})(),avgMin:c.length>=3?Math.round(c.reduce(function(x,y){return x+y},0)/c.length*10)/10:7,updatedAt:Date.now()}}
// ---- usage meter: counts what THIS phone sends/receives each month (free plan: 10 GB/month download for the whole project)
var CAP=1.5e9; // this phone pauses sync at 1.5 GB downloaded in a month (15% of the whole free allowance)
function U(){var m=new Date().toISOString().slice(0,7),u;try{u=JSON.parse(localStorage.getItem(PREF+'_use')||'{}')}catch(e){u={}}if(u.m!==m)u={m:m,up:0,down:0,w:0,paused:false};return u}
function saveU(u){try{localStorage.setItem(PREF+'_use',JSON.stringify(u))}catch(e){}}
function count(k,bytes){var u=U();u[k]+=bytes;if(k==='up')u.w++;if(!u.paused&&u.down>=CAP){u.paused=true;saveU(u);stop();set('paused');Swal.fire({icon:'warning',title:'Cloud sync paused',text:'This phone has used a lot of cloud data this month. Sync is paused so the clinic stays inside the free plan. The app keeps working offline on this phone. It resumes automatically next month, or Admin can resume it from the ☁ menu.'});return}saveU(u)}
function fmt(b){return b<1024?b+' B':b<1048576?(b/1024).toFixed(1)+' KB':b<1073741824?(b/1048576).toFixed(1)+' MB':(b/1073741824).toFixed(2)+' GB'}
// ---- only send when something actually changed, and at most once every 0.8 s
var lastPub='',tmr=null;
function push(){if(!C.ref||C.applying)return;clearTimeout(tmr);tmr=setTimeout(doPush,800)}
// ---- shared clinic logins: PIN/password hashes + wrapped data key live at scc/<clinic>/keys (signed-in clinic logins only)
var lastKeySig=null,keyState='unknown'; // unknown | empty | ok | foreign (cloud has another phone's logins: never overwrite automatically)
function keySig(){return JSON.stringify([S.sec||null,S.vault&&S.vault.w||null,S.vault&&S.vault.kid||null])}
function pushKeys(){if(!C.ref||!S.vault||!S.sec||!CR.key)return;keyState='ok';setTimeout(rxStart,0);if(!S.vault.kid){S.vault.kid=Math.random().toString(36).slice(2,12)}if(!S.keysAt)S.keysAt=Date.now();
  var k={kid:S.vault.kid,at:S.keysAt,sec:S.sec,w:S.vault.w,by:DEV},pl=payload();pl.keys=k;lastKeySig=keySig();origSave();
  // sent together with the queue fields so the database rules (which require day/rev/updatedAt) accept it
  var j=JSON.stringify(pl);count('up',j.length);C.ref.update(JSON.parse(j)).catch(function(e){console.warn('keys',e);keyState='empty';lastKeySig=null})}
function keysIn(k){
  if(!k){keyState='empty';if(S.vault&&CR.key)pushKeys();return}
  if(S.vault&&S.vault.kid&&k.kid===S.vault.kid){keyState='ok';setTimeout(rxStart,0);
    if((k.at||0)>(S.keysAt||0)){S.sec=k.sec;S.vault.w=k.w;S.keysAt=k.at;lastKeySig=keySig();origSave();typeof render==='function'&&render();if(k.by!==DEV)toast('Clinic logins updated')}
    else if((k.at||0)<(S.keysAt||0))pushKeys();else lastKeySig=keySig();
    return}
  keyState='foreign';
  // only ask once this phone has its own logins and someone is logged in (a brand-new phone uses 'Join my clinic' instead)
  if(S.sec&&typeof ROLE!=='undefined'&&ROLE&&window.A&&A.adoptKeys)A.adoptKeys(k);
}
// ---- prescriptions: each one stored end-to-end encrypted at rxs/<clinic>/r/<id> (only clinic phones hold the key);
// the last 45 days are kept in the cloud, everything stays on the phones and the hard-disk backups.
var RXWIN=45*864e5,rxOn=false,rxQ=null;
function rxRef(){return C.uid?firebase.database(app()).ref('rxs/'+C.uid):null}
function rxPut(rec){var r=rxRef();if(!r||keyState!=='ok'||!CR.key||!rec||!rec.id)return;
  CR.enc(JSON.stringify(rec)).then(function(e){var o={ts:rec.ts||Date.now(),i:e.i,c:e.c};count('up',JSON.stringify(o).length);return r.child('r/'+rec.id).set(o)}).catch(function(e){console.warn('rx put',e)})}
// 'Start fresh': the database keeps prescriptions until they are 45 days old (deleting newer ones is refused), so
// each one up to the wipe is overwritten with an empty marker. Other phones then never download it again.
async function rxPurge(at){var r=rxRef();if(!r)return 0;var s=await r.child('r').orderByChild('ts').endAt(at).once('value'),upd={},n=0;
  s.forEach(function(c){var v=c.val()||{};if(!v.del){upd[c.key]={ts:v.ts||0,del:true};n++}});if(n)await r.child('r').update(upd);return n}
function metaPut(){var r=rxRef();if(!r||keyState!=='ok')return;var m={lic:S.lic||'',fu:(function(){var o={},f=S.fu||{},k;for(k in f)if(Date.now()-(f[k].ts||0)<60*864e5)o[k]=f[k];return o})(),rxCls:S.rxCls||{},legal:S.legal||null,cpl:S.cpl?{mode:S.cpl.mode,research:S.cpl.research,years:S.cpl.years,contactName:S.cpl.contactName||'',contactPhone:S.cpl.contactPhone||'',at:S.cpl.at||0,breaches:(S.cpl.breaches||[]).slice(-50)}:null,at:S.rxMetaAt||Date.now(),sets:S.rxSets||{},cfg:S.rxCfg||null,formulary:S.formulary||[],formOnly:!!S.formOnly,fpOnly:!!S.fpOnly,batches:(S.batches||[]).filter(function(b){return Date.now()-b.at<3*864e5}).slice(-60),usedCards:(function(){var o={},u=S.usedCards||{},k;for(k in u)if(Date.now()-(u[k].at||0)<3*864e5)o[k]=u[k];return o})(),clinic:(function(){var c=S.cfg||{},o={};['name','doc','addr','phone','teHeader','timings','waitText','lateText'].forEach(function(k){if(c[k]!==undefined)o[k]=c[k]});return o})()};var j=JSON.stringify(m);count('up',j.length);r.child('meta').set(JSON.parse(j)).catch(function(e){console.warn('meta',e)})}
// ---- clinic devices (for 'lost phone') and the encrypted audit log, both under rxs/<clinic>
function devName(){try{return localStorage.getItem('scc_device_name')||''}catch(e){return''}}
function devBeat(){var r=rxRef();if(!r||keyState!=='ok')return;var u=navigator.userAgent,os=/Android/.test(u)?'Android':/iPhone|iPad/.test(u)?'iPhone/iPad':/Windows/.test(u)?'Windows PC':/Mac/.test(u)?'Mac':'Device';
  var au=null;try{au=firebase.auth().currentUser}catch(e){}
  r.child('dev/'+DEV).update({name:devName()||(os+' '+DEV.slice(0,4)),os:os,seen:Date.now(),uid:au&&au.uid||null,mode:(function(){try{return localStorage.getItem('scc_device_role')||'any'}catch(e){return'any'}})()}).catch(function(){})}
var LOGQ=[];
function logKey(t){return String(t).padStart(13,'0')+'_'+DEV.slice(0,4)+Math.random().toString(36).slice(2,5)}
function logPut(e){LOGQ.push(e);logFlush()}
function logFlush(){var r=rxRef();if(!r||keyState!=='ok'||!CR.key||!LOGQ.length)return;var q=LOGQ.splice(0);
  q.forEach(function(e){CR.enc(JSON.stringify(e)).then(function(x){count('up',120);return r.child('log/'+logKey(e.t)).set({i:x.i,c:x.c,ts:e.t||Date.now()})}).catch(function(){LOGQ.push(e)})})}
async function logFetch(days){var r=rxRef();if(!r||!CR.key)throw new Error('Cloud sync is off on this phone.');var s=await r.child('log').orderByKey().startAt(String(Date.now()-days*864e5).padStart(13,'0')).once('value');
  var v=s.val()||{},out=[];count('down',JSON.stringify(v).length);for(var k of Object.keys(v)){try{out.push(JSON.parse(await CR.dec(v[k])))}catch(e){}}return out.sort(function(a,b){return b.t-a.t})}
async function devices(){var r=rxRef();if(!r)throw new Error('Cloud sync is off on this phone.');var v=(await r.child('dev').once('value')).val()||{};return Object.keys(v).map(function(k){return Object.assign({id:k,me:k===DEV},v[k])}).sort(function(a,b){return(b.seen||0)-(a.seen||0)})}
// Lost phone: the database itself refuses its cloud login (rxs/<clinic>/blocked/<login>), if that login is not used by any
// other phone; the app on it erases its data when it sees the block. Returns 'blocked' or 'shared' (phones share one login).
async function revoke(id,on){var r=rxRef(),d=(await r.child('dev/'+id).once('value')).val()||{};
  if(!on){if(d.blockedUid)await r.child('blocked/'+d.blockedUid).remove();await r.child('dev/'+id).update({revoked:null,revokedAt:null,blockedUid:null});return'undone'}
  var me=null;try{me=firebase.auth().currentUser.uid}catch(e){}
  var all=(await r.child('dev').once('value')).val()||{},uid=d.uid,shared=!uid||uid===me||Object.keys(all).some(function(k){return k!==id&&all[k]&&all[k].uid===uid&&!all[k].revoked});
  await r.child('dev/'+id).update({revoked:true,revokedAt:Date.now(),blockedUid:shared?null:uid});
  if(!shared){await r.child('blocked/'+uid).set(true);return'blocked'}return'shared'}
function devRemove(id){return rxRef().child('dev/'+id).remove()}
function rxStart(){if(rxOn||keyState!=='ok'||!CR.key)return;var r=rxRef();if(!r)return;rxOn=true;var t0=Math.max(Date.now()-RXWIN,(S.wipeAt||0)+1); // nothing from before 'Start fresh'
  devBeat();logFlush();
  r.child('dev/'+DEV+'/revoked').on('value',function(x){if(x.val()===true&&window.A&&A.selfWipe)A.selfWipe()});
  r.child('meta').on('value',function(s){var m=s.val();count('down',JSON.stringify(m||'').length);if(!m){if(S.rxSets||S.rxCfg||S.formulary)metaPut();return}if(window.A&&A.metaIn)A.metaIn(m)});
  var q=rxQ=r.child('r').orderByChild('ts').startAt(t0);
  q.once('value').then(function(s){var have={},v=s.val()||{};Object.keys(v).forEach(function(k){have[k]=v[k].ts||0});count('down',JSON.stringify(v).length);
    (typeof RXREC!=='undefined'?RXREC:[]).forEach(function(x){if((x.ts||0)>=t0&&(!have[x.id]||have[x.id]<x.ts))rxPut(x)});
    var on=function(c){var o=c.val();if(o&&!o.del&&(o.ts||0)>(S.wipeAt||0)&&window.A&&A.rxIn)A.rxIn(c.key,o)};q.on('child_added',on);q.on('child_changed',on);
    if(typeof ROLE!=='undefined'&&ROLE==='adm'){if(S.wipeAt)rxPurge(S.wipeAt).catch(function(){});r.child('r').orderByChild('ts').endAt(Date.now()-60*864e5).once('value').then(function(o){o.forEach(function(c){c.ref.remove()})}).catch(function(){});
      r.child('log').orderByKey().endAt(String(Date.now()-400*864e5).padStart(13,'0')).once('value').then(function(o){o.forEach(function(c){c.ref.remove()})}).catch(function(){})}})
   .catch(function(e){rxOn=false;console.warn('rx sync',e)})}
function doPush(){if(!C.ref||C.applying)return;
  if((keyState==='ok'||keyState==='empty')&&S.vault&&CR.key&&keySig()!==lastKeySig){S.keysAt=Date.now();pushKeys()}
  var lm=locMap(),ls=scal(),upd={},n=0;
  if(legacyQ){upd.q=lm;n=1}else{
    // a new patient is sent whole; for an existing one only the fields that changed, so two phones editing
    // different details of the same patient never overwrite each other
    Object.keys(lm).forEach(function(k){var l=lm[k],b=base.q[k];if(!b){upd['q/'+k]=l;n++;return}if(same(l,b))return;
      var fs={};Object.keys(l).concat(Object.keys(b)).forEach(function(f){fs[f]=1});
      Object.keys(fs).forEach(function(f){if(!same(l[f],b[f])){upd['q/'+k+'/'+f]=l[f]===undefined?null:l[f];n++}})});
    Object.keys(base.q).forEach(function(k){if(!lm[k]){upd['q/'+k]=null;n++}});
    ghosts.forEach(function(k){if(!lm[k]){upd['q/'+k]=null;n++}});ghosts=[]}
  // only scalars this phone changed are sent, so a stale value never overwrites another phone's newer one
  SCAL.forEach(function(k){if(k!=='day'&&(!base.s||!same(ls[k],base.s[k]))){upd[k]=ls[k];n++}});
  if(n){var p=payload();Object.assign(p,upd);var prev=base,no=Date.now()*1000+(++pushNo%1000),mine=[];base={q:lm,s:ls};legacyQ=false;pend++;
    Object.keys(upd).forEach(function(k){var x=k==='q'?Object.keys(lm).map(function(q){return'q/'+q}):[k.indexOf('q/')===0?'q/'+k.split('/')[1]:'s/'+k];x.forEach(function(d){dirt[d]=no;mine.push(d)})});
    keepBase();origSave();
    var j=JSON.stringify(p);count('up',j.length);
    C.ref.update(p).then(function(){pend--;mine.forEach(function(d){if(dirt[d]===no)delete dirt[d]});keepBase();origSave()})
     .catch(function(e){pend--;base=prev;set('err');console.warn('cloud push',e)})}
  if(C.pub){var b=pub(),k=JSON.stringify([b.clinic,b.day,b.serving,b.waiting,b.done,b.noshow,b.avgMin]);if(k!==lastPub){lastPub=k;var t=JSON.stringify(b);count('up',t.length);C.pub.set(JSON.parse(t)).catch(function(e){console.warn('pub',e)})}}}
function statusUrl(tok,cd){return new URL('status.html?c='+C.uid+(isDefault()?'':'&d='+encodeURIComponent(CONF.databaseURL.replace(/^https:\/\//,'')))+(tok?'&t='+encodeURIComponent(tok):'')+(cd?'&cd='+cd:''),location.href).href}
function poster(){
  var u=statusUrl(),w=window.open('','_blank');if(!w){Swal.fire({icon:'info',title:'Patient status link',html:'<code style="word-break:break-all">'+u+'</code>'});return}
  var e=function(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
  var cf=S.cfg||{},ses=[];try{ses=sessions()}catch(x){}
  var tint={M:'#ffffff',A:'#fef08a',N:'#f9a8d4'},ex=ses.slice(0,4).map(function(x){return '<div class="chip" style="background:'+(tint[x.k]||'#e0f2fe')+'"><b>'+e(x.k)+'-'+e(x.f)+'</b><span>'+e(x.n)+'</span></div>'}).join('');
  var rows=ses.map(function(x){return '<tr><td><span class="dot" style="background:'+(tint[x.k]||'#e0f2fe')+'"></span>'+e(x.n)+'</td><td>'+e(x.k)+'-'+e(x.f)+' to '+e(x.k)+'-'+e(x.t)+'</td><td>'+e(x.tm)+'</td></tr>'}).join('');
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Patient status QR poster</title><style>'
   +'@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0}body{font-family:"Segoe UI",system-ui,-apple-system,Roboto,"Noto Sans Telugu",sans-serif;background:#e2e8f0;color:#0f172a}'
   +'.pg{width:210mm;min-height:297mm;margin:0 auto;background:#fff;display:flex;flex-direction:column}'
   +'.hd{background:linear-gradient(135deg,#0c4a6e,#0369a1);color:#fff;text-align:center;padding:11mm 10mm 9mm}.hd .dr{font-size:11mm;font-weight:900;letter-spacing:.3mm}.hd .dg{font-size:4.6mm;opacity:.9;margin-top:1mm}.hd .cl{font-size:7mm;font-weight:800;margin-top:2mm;letter-spacing:.5mm}'
   +'.ttl{text-align:center;margin:9mm 10mm 2mm}.ttl h1{margin:0;font-size:12mm;line-height:1.05;color:#0c4a6e}.ttl .te{font-size:7.5mm;font-weight:700;color:#0369a1;margin-top:2mm}'
   +'.mid{display:flex;align-items:center;justify-content:center;gap:9mm;margin:7mm 12mm 4mm}'
   +'.qrw{padding:5mm;border:1.2mm solid #0369a1;border-radius:6mm;background:#fff;position:relative}.qrw:after{content:"SCAN ME · స్కాన్ చేయండి";position:absolute;left:50%;bottom:-4.5mm;transform:translateX(-50%);background:#0369a1;color:#fff;font-weight:900;font-size:4mm;padding:1mm 4mm;border-radius:3mm;white-space:nowrap}'
   +'#q img,#q canvas{width:92mm!important;height:92mm!important;display:block;image-rendering:pixelated}'
   +'.steps{display:flex;flex-direction:column;gap:5mm;max-width:72mm}.st{display:flex;gap:3mm;align-items:flex-start}.n{flex:0 0 11mm;height:11mm;border-radius:50%;background:#0369a1;color:#fff;font-weight:900;font-size:6mm;display:flex;align-items:center;justify-content:center}'
   +'.st b{display:block;font-size:5.2mm;line-height:1.2}.st i{display:block;font-style:normal;font-size:4.4mm;color:#334155;margin-top:.6mm}'
   +'.chips{display:flex;gap:2mm;flex-wrap:wrap;margin-top:1.5mm}.chip{border:.5mm solid #94a3b8;border-radius:2mm;padding:1mm 2.2mm;text-align:center;line-height:1.1}.chip b{display:block;font-size:5mm}.chip span{font-size:3mm;color:#475569}'
   +'.see{margin:9mm 12mm 0;display:grid;grid-template-columns:repeat(3,1fr);gap:3mm}.see div{background:#f0f9ff;border-radius:3mm;padding:3mm;text-align:center;font-size:4mm;font-weight:700;color:#0c4a6e}.see div span{display:block;font-size:7mm}.see div i{display:block;font-style:normal;font-weight:600;font-size:3.4mm;color:#0369a1;margin-top:.5mm}'
   +'table{margin:7mm auto 0;border-collapse:collapse;font-size:4.2mm;min-width:150mm}td{padding:1.6mm 3mm;border-bottom:.3mm solid #e2e8f0}td:first-child{font-weight:800}.dot{display:inline-block;width:3.6mm;height:3.6mm;border-radius:50%;border:.4mm solid #94a3b8;margin-right:2mm;vertical-align:-.5mm}'
   +'.ft{margin-top:auto;background:#f1f5f9;text-align:center;padding:5mm 10mm 6mm;font-size:4mm;color:#334155}.ft b{color:#0c4a6e}.ft .u{font-size:2.6mm;color:#64748b;word-break:break-all;margin-top:1.5mm}'
   +'.bar{position:sticky;top:0;display:flex;gap:8px;justify-content:center;padding:10px;background:#0f172a}.bar button{font-size:16px;padding:10px 18px;border-radius:10px;border:0;background:#22c55e;color:#fff;font-weight:700}@media print{.bar{display:none}body{background:#fff}}'
   +'</style></head><body><div class="bar"><button onclick="print()">🖨 Print poster (A4)</button></div><div class="pg">'
   +'<div class="hd"><div class="dr">'+e(String(cf.doc||'').split(/\s+[—–-]\s+/)[0])+'</div><div class="dg">'+e(String(cf.doc||'').split(/\s+[—–-]\s+/).slice(1).join(' — '))+'</div><div class="cl">'+e(String(cf.name||'').toUpperCase())+'</div></div>'
   +'<div class="ttl"><h1>Know your turn on your phone</h1><div class="te">మీ వంతు ఎప్పుడో మీ ఫోన్‌లోనే చూడండి</div></div>'
   +'<div class="mid"><div class="qrw"><div id="q"></div></div><div class="steps">'
   +'<div class="st"><div class="n">1</div><div><b>Open phone camera &amp; scan</b><i>ఫోన్ కెమెరాతో QR స్కాన్ చేయండి</i></div></div>'
   +'<div class="st"><div class="n">2</div><div><b>Type your token number</b><i>మీ టోకెన్ నంబర్ టైప్ చేయండి</i>'+(ex?'<div class="chips">'+ex+'</div>':'')+'</div></div>'
   +'<div class="st"><div class="n">3</div><div><b>Watch live &amp; come when near</b><i>లైవ్‌గా చూసి, మీ వంతు దగ్గరైనప్పుడు రండి</i></div></div>'
   +'</div></div>'
   +'<div class="see"><div><span>📢</span>Now serving<i>ఇప్పుడు ఎవరు</i></div><div><span>👥</span>Numbers before you<i>మీ ముందు ఎంతమంది</i></div><div><span>🔔</span>Alert when your turn is near<i>వంతు దగ్గరైతే హెచ్చరిక</i></div></div>'
   +(rows?'<table>'+rows+'</table>':'')
   +'<div class="ft"><b>Free · No app needed · Works on any smartphone</b><br>ఉచితం · యాప్ అవసరం లేదు · ఏ స్మార్ట్‌ఫోన్‌లోనైనా పనిచేస్తుంది<div class="u">'+e(u)+'</div></div>'
   +'</div><script src="'+new URL('vendor/qrcode.min.js',location.href).href+'"><\/script><script>new QRCode(document.getElementById("q"),{text:'+JSON.stringify(u)+',width:512,height:512,correctLevel:QRCode.CorrectLevel.M});<\/script></body></html>');
  w.document.close();
}
function apply(v){
  if((v.wipeAt||0)>(S.wipeAt||0)&&window.A&&A.wipeLocal){A.wipeLocal(v.wipeAt);base={q:{},s:null};keepBase();origSave();try{Swal.fire({icon:'info',title:'Clinic data was cleared',text:'Admin started fresh on another phone. Old patient records on this phone were removed.',timer:3500,showConfirmButton:false})}catch(e){}setTimeout(function(){location.reload()},3600)}
  var rm=remMap(v.q),lm=locMap(),b=base.q,ks={},out=[];
  [rm,lm,b].forEach(function(m){Object.keys(m).forEach(function(k){ks[k]=1})});
  var myWipe=(S.wipeAt||0)>(v.wipeAt||0); // this phone started fresh while offline: drop the older cloud queue
  // first sync after this update (no saved base yet): the cloud is the reference; a patient only on this phone is kept
  // if it was added after the cloud last changed (e.g. registered offline), so old, already-closed patients don't come back
  var noBase=!base.s&&!!v.updatedAt;
  Object.keys(ks).forEach(function(k){if(myWipe&&!lm[k]&&rm[k])return;if(noBase&&lm[k]&&!rm[k]&&!dirt['q/'+k]&&(lm[k].timestamp||0)<=v.updatedAt)return;
    var m=merge1(b[k],lm[k],rm[k],dirt['q/'+k]);if(m)out.push(m)});
  out.sort(function(x,y){return((x.o||0)-(y.o||0))||((x.timestamp||0)-(y.timestamp||0))});
  try{var td=typeof today==='function'?today():'',keep={};out.forEach(function(p){keep[qKey(p)]=1});
    var gone=Object.keys(lm).filter(function(k){return !keep[k]&&b[k]&&((out.length===0&&(+v.ctr||1)===1)||(lm[k].scanDate&&lm[k].scanDate<td))}).map(function(k){var c=Object.assign({},lm[k]);delete c.o;return c});
    if(gone.length&&window.A&&A.archiveGone)A.archiveGone(gone)}catch(e){}
  var rs=rscal(v),sc=mergeS(base.s,scal(),rs);
  // an unconfirmed change that the cloud already shows is confirmed (also clears marks left from before the app was reopened)
  var om={};out.forEach(function(p){om[qKey(p)]=p});
  if(!pend)Object.keys(dirt).forEach(function(d){var k=d.slice(2); // only when nothing is in flight: the local view of the cloud includes unsent writes
   if(d[0]==='q'?same(om[k],rm[k]):same(sc[k],rs[k]))delete dirt[d]});
  // the cloud's queue becomes the new base; anything kept only from this phone is pushed right after
  base={q:rm,s:rs};legacyQ=Array.isArray(v.q);
  C.applying=true;
  try{S.q=out.map(function(p){var c=Object.assign({},p);delete c.o;return c});S.ctr=sc.ctr;S.act=sc.act;S.auto=!!sc.auto;if(sc.fees)S.fees=sc.fees;
    if(S.act&&!S.q.some(function(p){return p.id===S.act}))S.act=null;
    C.rev=Math.max(C.rev,v.rev||0);keepBase();origSave();typeof render==='function'&&render()}finally{C.applying=false}
  dupWarn();push();
}
// ---- Doctor -> reception bell at scc/<clinic>/bell = {at,by,ack}. No patient data. A bell rings only once per phone,
// only if it is less than 3 minutes old, and never for bells sent before this phone connected.
var bellSeen=null,ackSeen=0;
function bellIn(b){var at=b&&+b.at||0;
  if(bellSeen===null){bellSeen=at;ackSeen=b&&b.ack&&+b.ack.at||0;return}
  if(b&&b.ack&&b.by===DEV&&(+b.ack.at||0)>ackSeen){ackSeen=+b.ack.at;window.A&&A.bellAcked&&A.bellAcked(b)}
  if(b&&b.ack&&b.by!==DEV&&window.A&&A.bellStop)A.bellStop(b); // answered on another phone: stop ringing here too
  if(at>bellSeen){bellSeen=at;if(b.ack)return;if(b.by!==DEV&&Math.abs(Date.now()+(C.skew||0)-at)<180000&&window.A&&A.ring)A.ring(b)}}
function bellSend(msg){if(!C.ref||C.status!=='on')return Promise.reject(new Error('offline'));
  var b={at:Date.now()+(C.skew||0),by:DEV,msg:String(msg||'').slice(0,80),ack:null};count('up',120);return C.ref.child('bell').set(b)}
function bellAck(b){if(!C.ref||!b)return Promise.resolve();count('up',80);
  return C.ref.child('bell').transaction(function(c){if(!c||c.at!==b.at||c.ack)return;c.ack={at:Date.now()+(C.skew||0),by:DEV,name:devName()};return c},null,false).catch(function(){})}
function watchBlock(cid){try{var u=firebase.auth().currentUser;if(!u)return;firebase.database(app()).ref('rxs/'+cid+'/blocked/'+u.uid).on('value',function(x){if(x.val()===true){stop();if(window.A&&A.selfWipe)A.selfWipe()}},function(){})}catch(e){}}
function listen(uid){watchBlock(uid);
  C.uid=uid;loadBase();C.ref=firebase.database(app()).ref('scc/'+uid);C.pub=firebase.database(app()).ref('pub/'+uid);
  var first=true;bellSeen=null;
  C.ref.on('value',function(snap){
    var v=snap.val();set('on');try{count('down',(v?bytesIn(v.q):0)+200)}catch(e){}if(!C.ref)return;
    try{keysIn(v&&v.keys)}catch(e){console.warn('keys in',e)}
    try{bellIn(v&&v.bell)}catch(e){console.warn('bell',e)}
    if(first){first=false;
      if(!v){base={q:{},s:null};push();return}
      // first connect (also after working offline): merge both sides, nothing is overwritten
      apply(v);return}
    if(!v)return;
    apply(v); // merging is safe for this phone's own echo too, and never skips another phone's change
  },function(e){set('err');console.warn(e);if(String(e&&e.code||e).indexOf('PERMISSION_DENIED')>=0)Swal.fire({icon:'error',title:'Cloud access not approved',text:'This login is not on the clinic approved list. Ask the admin to approve it in Firebase.'})});
  firebase.database(app()).ref('.info/connected').on('value',function(s){if(C.ref)set(s.val()?'on':'offline')});
  firebase.database(app()).ref('.info/serverTimeOffset').on('value',function(s){C.skew=+s.val()||0});
}
function start(){
  if(!confOk(CONF)){set('off');return Promise.resolve()}
  var p=pref();if(!p.on||!p.email){set('off');return Promise.resolve()}
  if(U().paused){set('paused');return Promise.resolve()}
  if(!navigator.onLine){set('offline')}
  set('wait');
  return libs().then(function(){app();return new Promise(function(ok){var off=firebase.auth().onAuthStateChanged(function(u){off();ok(u)})})})
   .then(function(u){if(!u||String(u.email).toLowerCase()!==p.email.toLowerCase()){set('login');return}C.email=u.email;
     // per-device logins: /allowed/<login uid> = clinic id (legacy true = own uid)
     return firebase.database(app()).ref('allowed/'+u.uid).once('value').then(function(s){var a=s.val();
       if(typeof a==='string'&&a)listen(a);else if(a===true)listen(u.uid);
       else{set('err');Swal.fire({icon:'error',title:'Cloud access not approved',text:'This login is not approved for a clinic yet. Ask the admin to approve it in Firebase.'})}})})
   .catch(function(e){set(navigator.onLine?'err':'offline');console.warn('cloud start',e)});
}
function stop(){try{C.ref&&C.ref.off()}catch(e){}try{var r=rxRef();r&&r.child('dev/'+DEV+'/revoked').off();r&&r.child('meta').off();r&&r.child('r').off();rxQ&&rxQ.off()}catch(e){}rxQ=null;rxOn=false;C.ref=null;C.pub=null}
function usageHtml(){var u=U(),pc=Math.min(100,u.down/CAP*100);
  return '<div style="text-align:left;background:#f1f5f9;border-radius:.8rem;padding:.6rem .8rem;margin-top:.8rem;font-size:.8rem"><b>📊 Cloud data used by this phone ('+u.m+')</b><br>Received: <b>'+fmt(u.down)+'</b> &nbsp; Sent: <b>'+fmt(u.up)+'</b> ('+u.w+' updates)'
   +'<div style="height:8px;background:#e2e8f0;border-radius:4px;margin:.4rem 0"><div style="height:8px;width:'+Math.max(1,pc).toFixed(1)+'%;background:'+(pc>80?'#dc2626':pc>50?'#d97706':'#16a34a')+';border-radius:4px"></div></div>'
   +pc.toFixed(1)+'% of this phone\'s safety limit ('+fmt(CAP)+'). Sync pauses by itself at the limit.<br>Plan: <b>Spark (free)</b>. Google cannot charge this project.</div>'}
async function menu(){
  if(!confOk(CONF)){Swal.fire({icon:'info',title:'Connect your clinic cloud first',html:'This copy has no cloud connected. Admin → 🛡 Admin portal → ☁ Clinic cloud: paste <b>your clinic\'s own</b> Firebase config (see docs/NEW_CLINIC_SETUP.md).'});return}
  var p=pref();
  if(U().paused){var q=await Swal.fire({icon:'warning',title:'Cloud sync paused',html:'This phone reached its monthly cloud safety limit, so sync is paused to stay free.'+usageHtml(),showCancelButton:true,confirmButtonText:'Resume anyway (Admin)',cancelButtonText:'Keep paused'});
    if(q.isConfirmed){if(typeof ROLE!=='undefined'&&ROLE!=='adm'){toast('Only Admin can resume','warning');return}var u=U();u.paused=false;u.down=0;saveU(u);await start();toast('Cloud sync resumed')}return}
  if(p.on&&C.status==='on'){
    var r=await Swal.fire({title:'Cloud sync is on',html:'Signed in as <b>'+(C.email||p.email)+'</b>.<br><small>The live queue is shared with your other signed-in devices.</small><br><br><small>Patients can check their turn here (token numbers only, no names):</small><br><code style="font-size:.7rem;word-break:break-all">'+statusUrl()+'</code>'+usageHtml(),showDenyButton:true,showCancelButton:true,confirmButtonText:'📱 Patient status QR poster',denyButtonText:'Sign out',cancelButtonText:'Close'});
    if(r.isConfirmed){poster();return}
    if(r.isDenied){stop();try{await firebase.auth().signOut()}catch(e){}setPref({on:false,email:p.email});set('off');toast('Cloud sync turned off')}
    return}
  var f=await Swal.fire({title:'Cloud sync',html:'<p style="font-size:.85rem;text-align:left">Share the live queue between reception, doctor and other phones. Needs internet. Use the clinic cloud login (not your PIN).</p><input id="ce" class="swal2-input" type="email" placeholder="Clinic login email" value="'+(p.email||'')+'"><input id="cp" class="swal2-input" type="password" placeholder="Cloud password" autocomplete="current-password">',
    showCancelButton:true,confirmButtonText:'Sign in & sync',preConfirm:function(){var e=document.getElementById('ce').value.trim(),w=document.getElementById('cp').value;if(!e||!w){Swal.showValidationMessage('Enter email and password');return false}return{e:e,w:w}}});
  if(!f.isConfirmed)return;
  set('wait');
  try{await libs();app();await firebase.auth().setPersistence(firebase.auth.Auth.Persistence.LOCAL);await firebase.auth().signInWithEmailAndPassword(f.value.e,f.value.w);
    setPref({on:true,email:f.value.e});stop();await start();toast('Cloud sync on')}
  catch(e){set('err');Swal.fire({icon:'error',title:'Sign-in failed',text:(e&&e.code)||String(e)})}
}
// hook the app's save(): every local change is pushed to the cloud
var origSave=window.save;
window.save=function(){origSave.apply(this,arguments);push()};
addEventListener('online',function(){if(pref().on&&!C.ref&&window.SCC_READY!==false)start()});
addEventListener('offline',function(){if(C.ref)set('offline')});
async function join(email,pw){await libs();app();await firebase.auth().setPersistence(firebase.auth.Auth.Persistence.LOCAL);var u=(await firebase.auth().signInWithEmailAndPassword(email,pw)).user;
  var a=(await firebase.database(app()).ref('allowed/'+u.uid).once('value')).val(),cid=typeof a==='string'&&a?a:a===true?u.uid:null;
  if(!cid)throw new Error('This cloud login is not approved for a clinic yet.');
  var k=(await firebase.database(app()).ref('scc/'+cid+'/keys').once('value')).val();setPref({on:true,email:email});
  // connect properly once the clinic PIN has opened the data on this phone
  stop();keyState='unknown';lastKeySig=null;addEventListener('scc-unlocked',function(){start()},{once:true});return k}
// ---- Add a device by QR (one-time, 5 minutes). The admin phone stores the cloud login at pair/<id>, AES-GCM
// encrypted with a random key. That key exists only inside the QR (after '#', which browsers never send to a
// server), so the database copy is unreadable on its own. The new device deletes the entry once it has joined.
var PAIR_MS=5*60000;
function bu(a){var s='';a=new Uint8Array(a);for(var i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function ubu(t){t=String(t).replace(/-/g,'+').replace(/_/g,'/');while(t.length%4)t+='=';return Uint8Array.from(atob(t),function(c){return c.charCodeAt(0)})}
async function pairMake(pw){await libs();app();var u=firebase.auth().currentUser;if(!u||!u.email)throw new Error('Turn on cloud sync on this phone first (tap the ☁ badge and sign in).');
  try{await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email,pw))}catch(e){var x=new Error('Wrong cloud password');x.badPw=true;throw x}
  var id=bu(crypto.getRandomValues(new Uint8Array(16))),kr=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12)),exp=Date.now()+PAIR_MS;
  var k=await crypto.subtle.importKey('raw',kr,'AES-GCM',false,['encrypt']);
  var c=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},k,new TextEncoder().encode(JSON.stringify({e:u.email,w:pw,x:exp})));
  var ref=firebase.database(app()).ref('pair/'+id);await ref.set({c:bu(c),i:bu(iv),exp:exp});
  setTimeout(function(){ref.remove().catch(function(){})},PAIR_MS+5000);
  return{id:id,exp:exp,url:location.origin+location.pathname+'#pair='+id+'.'+bu(kr)+(isDefault()?'':'.'+codeOf(CONF))}}
// tells the admin phone when the QR has been used (the entry disappears)
function pairWatch(id,cb){var ref=firebase.database(app()).ref('pair/'+id),seen=false,f=ref.on('value',function(s){if(s.exists())seen=true;else if(seen){ref.off('value',f);cb()}});return function(){ref.off('value',f)}}
function pairCancel(id){try{firebase.database(app()).ref('pair/'+id).remove().catch(function(){})}catch(e){}}
function pairParse(t){var m=String(t||'').match(/pair=([A-Za-z0-9_-]{16,})\.([A-Za-z0-9_-]{40,})(?:\.([A-Za-z0-9_-]{40,}))?/);return m?{id:m[1],k:m[2],code:m[3]||''}:null}
var PEND=(function(){var p=pairParse(location.hash);if(p){try{sessionStorage.setItem('scc_pair',location.hash)}catch(e){}history.replaceState(null,'',location.pathname+location.search)}
  else{try{p=pairParse(sessionStorage.getItem('scc_pair'))}catch(e){}}return p})();
async function pairUse(t){var p=typeof t==='string'?pairParse(t):t;if(!p)throw new Error('This is not a clinic pairing QR. On the Admin phone open Admin → 📲 Add a new device.');
  try{sessionStorage.removeItem('scc_pair')}catch(e){}PEND=null;
  if(p.code){var c=parseConf(p.code);if(c.databaseURL!==CONF.databaseURL){try{sessionStorage.setItem('scc_pair','#pair='+p.id+'.'+p.k+'.'+p.code)}catch(e){}if(setConf(c))return new Promise(function(){})}}
  var r=await fetch(String(CONF.databaseURL).replace(/\/$/,'')+'/pair/'+p.id+'.json',{cache:'no-store'});
  var d=r.ok?await r.json():null;if(!d||!d.c)throw new Error('This QR has expired or was already used. Ask Admin to show a new one.');
  var j;try{var k=await crypto.subtle.importKey('raw',ubu(p.k),'AES-GCM',false,['decrypt']);j=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:ubu(d.i)},k,ubu(d.c))))}
  catch(e){throw new Error('This QR could not be read. Ask Admin to show a new one.')}
  if(!j.x||j.x<Date.now()-60000)throw new Error('This QR has expired. Ask Admin to show a new one.');
  var keys=await join(j.e,j.w);try{await firebase.database(app()).ref('pair/'+p.id).remove()}catch(e){}return keys}
setInterval(devBeat,10*60000);
// Walk-in numbers are handed out by the cloud (one number per tap, even if two phones tap together).
// Offline or slow: falls back to this phone's own counter after 2.5 s.
function reserve(n){if(!C.ref||C.status!=='on')return Promise.resolve(n);var got=null;
  var t=C.ref.child('ctr').transaction(function(c){c=Math.max(+c||1,n);got=c;return c+1},null,false).then(function(r){return r.committed?got:n}).catch(function(){return n});
  return Promise.race([t,new Promise(function(ok){setTimeout(function(){ok(n)},2500)})])}
window.CloudSync={poster:poster,reserve:reserve,bell:bellSend,bellAck:bellAck,skew:function(){return C.ref?C.skew||0:0},conf:function(){return CONF},isDefault:isDefault,code:function(){return codeOf(CONF)},parseConf:parseConf,setConf:setConf,logPut:logPut,logFetch:logFetch,devices:devices,revoke:revoke,devRemove:devRemove,devBeat:devBeat,me:function(){return DEV},rxPut:rxPut,metaPut:metaPut,join:join,rxPurge:rxPurge,pairMake:pairMake,pairWatch:pairWatch,pairCancel:pairCancel,pairUse:pairUse,pairParse:pairParse,pairPending:function(){return PEND},pushKeys:pushKeys,keysAdopted:function(){keyState='ok';lastKeySig=keySig();setTimeout(rxStart,0)},menu:menu,start:start,trackUrl:function(tok,cd){return C.uid?statusUrl(tok,cd):''},status:function(){return C.status},usage:U};
(function(){var m=location.search.match(/[?&]cloud=([A-Za-z0-9_-]+)/);if(!m)return;var c;try{c=parseConf(m[1])}catch(e){return}
  history.replaceState(null,'',location.pathname);if(c.databaseURL===CONF.databaseURL)return;
  var fresh=!(window.S&&S.sec)||typeof S==='undefined';try{fresh=!S.sec}catch(e){}
  if(fresh||confirm('Connect this phone to the cloud of clinic project "'+c.projectId+'"?\nThis phone will use that clinic\'s logins and queue.')){if(!setConf(c))location.reload()}})();
function go(){if(window.SCC_READY===false){set('off');addEventListener('scc-unlocked',function(){start()},{once:true})}else start()}
chip();if(window.SCC_BOOTED)go();else addEventListener('scc-boot',go,{once:true});
})();
