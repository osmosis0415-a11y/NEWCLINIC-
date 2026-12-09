/* smsauto.js — automatic follow-up SMS through the clinic's own Android phone + SIM (free on an unlimited plan).

   Uses the open-source "SMS Gateway for Android" app (SMSGate, sms-gate.app):
   - Cloud mode (works from any clinic device): POST https://api.sms-gate.app/3rdparty/v1/messages, Basic auth
     with the username/password shown on the gateway app's Home screen. The relay passes the request to the phone.
   - This-phone mode (NEWCLINIC open on the same Android phone as the gateway app, Local server on):
     http://127.0.0.1:8080/message.
   Body: {"textMessage":{"text":...},"phoneNumbers":["+91..."]}

   Only ONE clinic device is the "sender" (set in Admin → 📲 Automatic SMS). While the app is open on it, once a day
   after the chosen time it sends:
     - "day before" reminders for follow-ups due tomorrow (or today, if chosen),
     - one "missed" reminder 2 days after a missed follow-up (optional),
   skipping patients who already came, were marked Stop, have no mobile, or were already reminded (S.fu[key].auto).
   A daily cap (default 30) and a pause between messages protect the SIM: telecom rules limit bulk SMS from
   personal SIMs, so keep volumes small. Messages never include the diagnosis or medicines (FollowUp.msg).
   Credentials stay only on the sender device (localStorage, this app's namespace).
*/
(function(){
'use strict';
function C(){try{return JSON.parse(localStorage.getItem('scc_smsgw')||'{}')}catch(e){return{}}}
function setC(o){try{localStorage.setItem('scc_smsgw',JSON.stringify(o))}catch(e){}}
function el(id){return document.getElementById(id)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function td(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function add(k,n){var d=new Date(k+'T12:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function dig(s){return String(s||'').replace(/\D/g,'').slice(-10)}
function log(t){try{L('Auto SMS: '+t)}catch(e){}}
function sleep(ms){return new Promise(function(r){setTimeout(r,ms)})}

async function send(phone,text){var c=C(),ph='+91'+dig(phone);if(dig(phone).length!==10)throw new Error('bad number');
  var body=JSON.stringify({textMessage:{text:text},phoneNumbers:[ph]}),auth='Basic '+btoa(unescape(encodeURIComponent((c.user||'')+':'+(c.pass||''))));
  var url=c.mode==='local'?'http://127.0.0.1:8080/message':'https://api.sms-gate.app/3rdparty/v1/messages';
  var r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','Authorization':auth},body:body});
  if(!r.ok)throw new Error('HTTP '+r.status+(r.status===401?' (wrong username/password)':''));return true}

/* who gets a message today */
function queue(){var F=window.FollowUp;if(!F)return[];var c=C(),t=td(),out=[],fu=S.fu=S.fu||{};
  var target=add(t,c.before==null?1:+c.before);
  F.items().forEach(function(it){var st=F.status(it);if(st==='stop'||st==='came')return;var d=F.eff(it);it.d=d;var f=fu[it.key]||{};
    if(!dig(it.rx.p.phone))return;
    if(d===target&&!f.auto)out.push({it:it,kind:'due'});
    else if(c.missed&&d===add(t,-2)&&!f.autoMiss)out.push({it:it,kind:'missed'})});
  return out}
function missedText(it){var c={};try{c=S.cfg||{}}catch(e){}var nm=String(it.rx.p.name||'').split(' ')[0]||'';
  return'Namaste '+nm+', we missed you for your review at '+(c.name||'the clinic')+'. Please visit soon with your prescription.'+(c.phone?' Ph: '+c.phone:'')+' / '+nm+' గారు, మీ చెకప్ తేదీ దాటింది. దయచేసి త్వరలో రండి.'}

var RUNNING=false;
async function run(manual){var c=C();if(!c.on||RUNNING)return;if(!manual){var now=new Date(),hm=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');if(hm<(c.time||'09:30')||c.last===td())return}
  if(!navigator.onLine&&c.mode!=='local')return;
  RUNNING=true;var Q=queue(),cap=Math.max(1,Math.min(100,+c.cap||30)),sent=0,fail=0,errs=[];
  try{for(var i=0;i<Q.length&&sent<cap;i++){var q=Q[i],f=S.fu[q.it.key]=S.fu[q.it.key]||{};
      try{await send(q.it.rx.p.phone,q.kind==='due'?FollowUp.msg(q.it):missedText(q.it));if(q.kind==='due')f.auto=Date.now();else f.autoMiss=Date.now();f.ts=Date.now();sent++}
      catch(e){fail++;errs.push(String(e.message||e));if(/401|Failed to fetch|NetworkError|CORS/i.test(String(e.message||e)))break}
      await sleep(+c.gap>0?+c.gap*1000:20000)}}
  finally{RUNNING=false;c=C();c.last=td();c.lastRes={at:Date.now(),sent:sent,fail:fail,left:Math.max(0,Q.length-sent-fail),err:errs[0]||''};setC(c);
    if(sent||fail){log(sent+' sent, '+fail+' failed'+(errs[0]?' ('+errs[0]+')':''));try{FollowUp.save();FollowUp.bar()}catch(e){}}}
  return{sent:sent,fail:fail,queued:Q.length,err:errs[0]||''}}

async function setup(){if(typeof ROLE!=='undefined'&&ROLE!=='adm'){try{toast('Only Admin','warning')}catch(e){}return}var c=C(),q=queue(),lr=c.lastRes;
  var r=await Swal.fire({title:'📲 Automatic SMS reminders',html:'<div style="text-align:left;font-size:.82rem">'+
   '<p>Free: uses <b>SMS Gateway for Android</b> (sms-gate.app) on a clinic Android phone with an unlimited-SMS plan. Install it, turn on <b>Cloud server</b>, and copy the username and password from its Home screen.</p>'+
   '<label style="display:flex;gap:.5rem;margin:.4rem 0"><input type="checkbox" id="ga"'+(c.on?' checked':'')+'> <b>This device sends the reminders</b> (turn on for ONE device only)</label>'+
   '<label>Mode</label><select id="gm" class="swal2-select" style="width:100%"><option value="cloud"'+(c.mode!=='local'?' selected':'')+'>Cloud (any device)</option><option value="local"'+(c.mode==='local'?' selected':'')+'>This phone (gateway app on this same phone)</option></select>'+
   '<input id="gu" class="swal2-input" placeholder="Gateway username" value="'+esc(c.user||'')+'"><input id="gp" class="swal2-input" type="password" placeholder="Gateway password" value="'+esc(c.pass||'')+'">'+
   '<div style="display:grid;grid-template-columns:1fr 1fr;gap:.4rem"><div><label>Send at</label><input id="gt" class="swal2-input" type="time" value="'+esc(c.time||'09:30')+'"></div><div><label>Max per day</label><input id="gc" class="swal2-input" type="number" min="1" max="100" value="'+(c.cap||30)+'"></div>'+
   '<div><label>Remind</label><select id="gb" class="swal2-select"><option value="1"'+(c.before!=0?' selected':'')+'>1 day before</option><option value="0"'+(c.before==0?' selected':'')+'>On the day</option></select></div><div><label>Seconds between SMS</label><input id="gg" class="swal2-input" type="number" min="5" max="120" value="'+(c.gap||20)+'"></div></div>'+
   '<label style="display:flex;gap:.5rem;margin:.4rem 0"><input type="checkbox" id="gmi"'+(c.missed?' checked':'')+'> Also one reminder 2 days after a missed follow-up</label>'+
   '<p style="background:#fffbeb;padding:.45rem;border-radius:.5rem">Keep it small: telecom rules limit bulk SMS from personal SIMs, and an operator may block a SIM that sends too many. Reminders send only while the app is open on this device.</p>'+
   '<p>Waiting to send today: <b>'+q.length+'</b>'+(lr?' · last run '+new Date(lr.at).toLocaleString()+': '+lr.sent+' sent, '+lr.fail+' failed'+(lr.err?' ('+esc(lr.err)+')':''):'')+'</p>'+
   '<input id="gx" class="swal2-input" inputmode="tel" placeholder="Your mobile, for a test SMS"></div>',
   showCancelButton:true,cancelButtonText:'Close',showDenyButton:true,denyButtonText:'Send test SMS',confirmButtonText:'Save',
   preConfirm:function(){return read()}});
  function read(){return Object.assign(C(),{on:el('ga').checked,mode:el('gm').value,user:el('gu').value.trim(),pass:el('gp').value,time:el('gt').value||'09:30',cap:+el('gc').value||30,before:+el('gb').value,gap:+el('gg').value||20,missed:el('gmi').checked,test:el('gx').value})}
  if(r.isConfirmed){setC(r.value);log('settings saved ('+(r.value.on?'on':'off')+')');try{toast('Saved')}catch(e){}}
}
/* the test button: read the form before the dialog closes */
new MutationObserver(function(){var no=document.querySelector('.sw-pop .sw-no');if(!no||no._g||!el('gu'))return;no._g=1;var oc=no.onclick;
  no.onclick=async function(){var t=el('gx').value,cfg={on:el('ga').checked,mode:el('gm').value,user:el('gu').value.trim(),pass:el('gp').value};var keep=C();setC(Object.assign({},keep,cfg));oc&&oc();
    try{await send(t,'Test from your clinic app: automatic SMS reminders are working.');Swal.fire({icon:'success',title:'Test SMS sent',text:'Check the phone '+t+'. Then tap Save in the settings.'})}
    catch(e){Swal.fire({icon:'error',title:'Test failed',text:String(e.message||e)+'. Check the username/password, that the gateway app is online, and (Cloud mode) that Cloud server is on.'})}
    finally{setC(Object.assign(keep,{user:cfg.user,pass:cfg.pass,mode:cfg.mode}))}}}).observe(document.documentElement,{childList:true,subtree:true});

function addButton(){var g=document.querySelector('#set .grid');if(!g||el('smsBtn'))return;
  var b=document.createElement('button');b.id='smsBtn';b.type='button';b.className='g';b.textContent='📲 Automatic SMS reminders (free, Android)';b.onclick=setup;g.appendChild(b)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addButton);else addButton();
setInterval(function(){run(false).catch(function(){})},5*60e3);addEventListener('scc-unlocked',function(){setTimeout(function(){run(false).catch(function(){})},20000)});
window.SmsAuto={setup:setup,run:run,queue:queue,send:send};
})();
