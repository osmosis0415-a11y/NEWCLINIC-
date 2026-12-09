/* anc.js — Obstetrics: antenatal card (only when the clinic's specialty is obg).

   Rx pad card "🤰 Antenatal":
   - LMP and/or ultrasound (dating scan) EDD. Gestational age and EDD shown: EDD by LMP = LMP + 280 days
     (Naegele); if a dating-scan EDD is entered, it is used (the doctor chooses which to record).
   - Per visit (saved on the prescription, rx.anc): fundal height, fetal heart rate, oedema, urine albumin/sugar,
     notes; BP / weight / Hb come from the 🩺 Vitals card.
   - Scans list (type, date, finding) and key results (blood group/Rh, HIV, HBsAg, VDRL, TSH, OGTT).
   - 📄 Antenatal card: all visits of this pregnancy in one table (from this patient's prescriptions since
     the LMP), printable.
   Calculations only; no risk scoring or advice.
*/
(function(){
'use strict';
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function add(k,n){var d=new Date(k+'T12:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function show(k){if(!k)return'';var a=k.split('-');return a[2]+'-'+a[1]+'-'+a[0]}
function days(a,b){return Math.round((new Date(a+'T12:00:00')-new Date(b+'T12:00:00'))/864e5)}
function isObg(){return window.SPEC_CUR&&window.SPEC_CUR.id==='obg'}
function hist(rx){try{return RxPad.history(rx.p.name,rx.p.phone).filter(function(h){return h.id!==rx.id})}catch(e){return[]}}
/* pregnancy info carried from the latest earlier visit that has it */
function carry(rx){if(rx.anc&&(rx.anc.lmp||rx.anc.usg))return rx.anc;var h=hist(rx);for(var i=0;i<h.length;i++){var a=h[i].anc;if(a&&(a.lmp||a.usg)&&days(rx.date,a.lmp||add(a.usg,-280))<300)return a}return null}
function edd(a){return a.usg||(a.lmp?add(a.lmp,280):'')}
function ga(a,date){var e=edd(a);if(!e)return null;var d=280-days(e,date);if(d<0||d>300)return null;return{w:Math.floor(d/7),d:d%7}}
function gaTxt(g){return g?g.w+'w '+g.d+'d':''}
var LABS=[['bg','Blood group & Rh'],['hiv','HIV'],['hbsag','HBsAg'],['vdrl','VDRL'],['tsh','TSH'],['ogtt','OGTT'],['urine','Urine culture']];
var SCANS=['Dating','NT / early anomaly','Anomaly (18–22 w)','Growth','Doppler','Other'];

function onDraw(root,rx){var old=root.querySelector('#ancCard');if(old)old.remove();if(!isObg())return;
  var v=root.querySelector('#vitCard')||(root.querySelector('#rxCC')&&root.querySelector('#rxCC').closest('.cd'));if(!v)return;
  var prev=carry(rx)||{};rx.anc=rx.anc||{lmp:prev.lmp||'',usg:prev.usg||'',g:prev.g||'',labs:Object.assign({},prev.labs||{}),scans:(prev.scans||[]).slice()};var a=rx.anc;
  var card=document.createElement('div');card.className='cd';card.id='ancCard';card.style.cssText='border:1.5px solid #fbcfe8;background:#fdf2f8';v.parentNode.insertBefore(card,v.nextSibling);
  var I=function(id,lab,val,type,ph){return'<div><label style="font-size:12px;font-weight:700">'+lab+'</label><input id="'+id+'" type="'+(type||'text')+'" value="'+esc(val||'')+'" placeholder="'+(ph||'')+'" style="width:100%;min-height:36px"></div>'};
  card.innerHTML='<label style="font-weight:800">🤰 Antenatal</label> <b id="ancGA" style="color:#be185d"></b>'+
   '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px">'+
   I('ancL','LMP',a.lmp,'date')+I('ancU','EDD by dating scan',a.usg,'date')+I('ancG','Gravida/para (e.g. G2P1L1)',a.g)+
   I('ancF','Fundal height (cm)',a.fh)+I('ancH','FHR (/min)',a.fhr)+I('ancO','Oedema',a.oed,'text','nil / +')+I('ancUr','Urine alb/sugar',a.ur,'text','nil / nil')+'</div>'+
   '<details style="margin-top:6px"><summary style="cursor:pointer;font-weight:700">Labs & scans</summary><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin-top:6px">'+
   LABS.map(function(l){return I('ancLb_'+l[0],l[1],(a.labs||{})[l[0]])}).join('')+'</div>'+
   '<div id="ancSc" style="margin-top:6px"></div><button id="ancAddSc" style="min-height:34px">＋ Add scan</button></details>'+
   '<div style="margin-top:6px"><button id="ancCardBtn" style="min-height:38px">📄 Antenatal card</button></div>';
  function sc(){card.querySelector('#ancSc').innerHTML=(a.scans||[]).map(function(s,i){return'<div style="display:flex;gap:6px;margin:3px 0;align-items:center"><select data-si="'+i+'" data-sk="t">'+SCANS.map(function(t){return'<option'+(t===s.t?' selected':'')+'>'+t+'</option>'}).join('')+'</select><input type="date" data-si="'+i+'" data-sk="d" value="'+esc(s.d||'')+'"><input data-si="'+i+'" data-sk="f" value="'+esc(s.f||'')+'" placeholder="Finding" style="flex:1"><button data-del="'+i+'">✕</button></div>'}).join('');
    card.querySelectorAll('[data-si]').forEach(function(e){e.onchange=function(){a.scans[+e.dataset.si][e.dataset.sk]=e.value}});
    card.querySelectorAll('[data-del]').forEach(function(b){b.onclick=function(){a.scans.splice(+b.dataset.del,1);sc()}})}
  function upd(){a.lmp=card.querySelector('#ancL').value;a.usg=card.querySelector('#ancU').value;a.g=card.querySelector('#ancG').value;a.fh=card.querySelector('#ancF').value;a.fhr=card.querySelector('#ancH').value;a.oed=card.querySelector('#ancO').value;a.ur=card.querySelector('#ancUr').value;
    a.labs=a.labs||{};LABS.forEach(function(l){var e=card.querySelector('#ancLb_'+l[0]);if(e)a.labs[l[0]]=e.value});
    var g=ga(a,rx.date||new Date().toISOString().slice(0,10)),e=edd(a);card.querySelector('#ancGA').textContent=g?('GA '+gaTxt(g)+' · EDD '+show(e)+(a.usg?' (scan)':' (LMP)')):''}
  card.querySelectorAll('input').forEach(function(i){if(!i.dataset.si)i.addEventListener('input',upd)});
  card.querySelector('#ancAddSc').onclick=function(){a.scans=a.scans||[];a.scans.push({t:'Dating',d:rx.date,f:''});sc()};
  card.querySelector('#ancCardBtn').onclick=function(){upd();print(rx)};sc();upd()}

function print(rx){var a=rx.anc||{},e=edd(a);if(!e)return Swal.fire({icon:'info',title:'Enter the LMP or the dating-scan EDD first'});
  var start=add(e,-300),visits=hist(rx).concat([rx]).filter(function(r){return r.date>=start&&r.date<=add(e,60)}).sort(function(x,y){return x.date<y.date?-1:1}),c={};try{c=S.cfg||{}}catch(x){}
  var td='style="padding:3px 4px;border-bottom:1px solid #bbb;text-align:center"';
  var rows=visits.map(function(r){var v=r.vit||{},n=r.anc||{};return'<tr><td '+td+'>'+show(r.date)+'</td><td '+td+'>'+gaTxt(ga(a,r.date))+'</td><td '+td+'>'+esc(v.wt||'')+'</td><td '+td+'>'+esc(v.bp||'')+'</td><td '+td+'>'+esc(v.hb||'')+'</td><td '+td+'>'+esc(n.fh||'')+'</td><td '+td+'>'+esc(n.fhr||'')+'</td><td '+td+'>'+esc(n.oed||'')+'</td><td '+td+'>'+esc(n.ur||'')+'</td></tr>'}).join('');
  var labs=LABS.filter(function(l){return a.labs&&a.labs[l[0]]}).map(function(l){return l[1]+': <b>'+esc(a.labs[l[0]])+'</b>'}).join(' · ');
  var scans=(a.scans||[]).map(function(s){return'<li>'+esc(s.t)+' · '+show(s.d)+' · '+esc(s.f||'')+'</li>'}).join('');
  var html='<!DOCTYPE html><html><head><title>Antenatal card</title><style>@page{size:A4;margin:12mm}body{font-family:sans-serif;font-size:11pt}th{border-bottom:1px solid #000;padding:3px}</style></head><body>'+
   '<h2 style="margin:0">Antenatal card</h2><p>'+esc(c.name||'')+'<br><b>'+esc(rx.p.name)+'</b> · Age '+esc(rx.p.age||'')+(a.g?' · '+esc(a.g):'')+'<br>LMP: <b>'+show(a.lmp)+'</b> · EDD: <b>'+show(e)+'</b> '+(a.usg?'(dating scan)':'(by LMP)')+'</p>'+
   (labs?'<p>'+labs+'</p>':'')+'<table style="width:100%;border-collapse:collapse"><tr><th>Date</th><th>GA</th><th>Wt</th><th>BP</th><th>Hb</th><th>Fundal ht</th><th>FHR</th><th>Oedema</th><th>Urine</th></tr>'+rows+'</table>'+
   (scans?'<h3>Scans</h3><ul>'+scans+'</ul>':'')+'<p style="font-size:9pt">Bring this card and all reports at every visit. / ప్రతి సందర్శనకు ఈ కార్డు, రిపోర్టులు తీసుకురండి.</p></body></html>';
  try{L('Antenatal card printed')}catch(x){}
  if(window.PrintView)PrintView.open(html,{title:'Antenatal card · '+rx.p.name});else{var w=window.open('','_blank');if(w){w.document.write(html);w.document.close();w.print()}}}

function hook(){if(!window.RxPad)return false;var cur=RxPad.onDraw;if(cur&&cur._anc)return true;
  var f=function(root,rx,api){if(cur)try{cur(root,rx,api)}catch(e){console.warn(e)}try{onDraw(root,rx,api)}catch(e){console.warn('anc',e)}};
  f._anc=1;if(cur)for(var k in cur)if(k.charAt(0)==='_')f[k]=1;RxPad.onDraw=f;return true}
setTimeout(hook,110);setInterval(function(){if(window.RxPad&&RxPad.onDraw&&!RxPad.onDraw._anc)hook()},3000);
window.ANC={edd:edd,ga:ga,print:print};
})();
