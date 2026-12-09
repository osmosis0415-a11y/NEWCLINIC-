/* ns.js — storage namespace. Load FIRST on every page.
   NEWCLINIC is served from the same website (origin) as other apps (e.g. SKINCARECLINIC on
   osmosis0415-a11y.github.io). Browsers share localStorage/sessionStorage per origin, so without
   this the apps would read and overwrite each other's data. Every key this app uses is stored as
   "NC1." + key, transparently. The IndexedDB database has its own name (NewClinicDB). */
(function(){
  var PFX='NC1.',P=Storage.prototype;if(P.__ncNS)return;
  var g=P.getItem,s=P.setItem,r=P.removeItem;
  P.getItem=function(k){return g.call(this,PFX+k)};
  P.setItem=function(k,v){return s.call(this,PFX+k,v)};
  P.removeItem=function(k){return r.call(this,PFX+k)};
  P.__ncNS=PFX;
  /* own keys only, unprefixed (for wipe/clean-up code) */
  P.ncKeys=function(){var o=[];for(var i=0;i<this.length;i++){var k=this.key(i);if(k&&k.indexOf(PFX)===0)o.push(k.slice(PFX.length))}return o};
  P.ncClear=function(){var st=this;st.ncKeys().forEach(function(k){r.call(st,PFX+k)})};
})();
