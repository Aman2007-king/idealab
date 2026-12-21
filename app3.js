(window.__parts=window.__parts||[]).push("app3");
/* ---------- events ---------- */
function setArea(a){
  area = a; spot = null;
  if(marker && map){ map.removeLayer(marker); marker = null; }
  setSpotText(() => t("spotDefault"));
  if(map) map.setView([a.lat,a.lon],13,{animate:false});
  loadData(); renderReports();
}
AREAS.forEach((a,i)=>{ const o = document.createElement("option"); o.value = i; o.textContent = a.n; $("area").appendChild(o); });
$("area").addEventListener("change", e => setArea(AREAS[+e.target.value]));
let accCircle = null;
function bestPosition(ms){
  return new Promise((res,rej)=>{
    if(!navigator.geolocation){ rej({code:0}); return; }
    let best = null, id = null, done = false, tm = null;
    function finish(){ if(done) return; done = true; navigator.geolocation.clearWatch(id); clearTimeout(tm); best ? res(best) : rej({code:3}); }
    tm = setTimeout(finish, ms || 9000);
    id = navigator.geolocation.watchPosition(p => {
      if(!best || p.coords.accuracy < best.coords.accuracy) best = p;
      if(p.coords.accuracy <= 30) finish();
    }, e => { if(!best){ done = true; clearTimeout(tm); navigator.geolocation.clearWatch(id); rej(e); } },
    {enableHighAccuracy:true, timeout:15000, maximumAge:0});
  });
}
function showAccuracy(p){
  const m = Math.round(p.coords.accuracy);
  if(map && typeof L!=="undefined"){
    if(accCircle) map.removeLayer(accCircle);
    accCircle = L.circle([p.coords.latitude,p.coords.longitude],{radius:p.coords.accuracy,color:"#2F6F8F",weight:1,fillOpacity:0.1}).addTo(map);
  }
  setSpotText(() => t("spotWord") + " " + p.coords.latitude.toFixed(5) + ", " + p.coords.longitude.toFixed(5) + ". " + fmt(t(m > 500 ? "locWeak" : "locAcc"), {m}));
}
$("locate").addEventListener("click", async ()=>{
  setStatus(() => t("locFinding"));
  try{
    const p = await bestPosition(9000);
    const a = {n:"Your location", lat:p.coords.latitude, lon:p.coords.longitude};
    if(![...$("area").options].some(o=>o.value==="me")){ const o = document.createElement("option"); o.value = "me"; o.textContent = "Your location"; $("area").appendChild(o); }
    $("area").value = "me"; setArea(a);
    setSpot(a.lat, a.lon); showAccuracy(p);
    if(map) map.setView([a.lat,a.lon], p.coords.accuracy > 500 ? 13 : 16, {animate:false});
  }catch(e){ setStatus(() => t(e && e.code===1 ? (isLocalFile ? "locLocal" : "locDenied") : "locNA")); }
});
let photoData = null;
function compress(file){
  return new Promise((res,rej)=>{
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, 900/Math.max(img.width,img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width*s); c.height = Math.round(img.height*s);
      c.getContext("2d").drawImage(img,0,0,c.width,c.height); URL.revokeObjectURL(u);
      res(c.toDataURL("image/jpeg",0.65));
    };
    img.onerror = () => rej(new Error("bad image")); img.src = u;
  });
}
$("photo").addEventListener("change", async e => {
  const f = e.target.files[0];
  if(!f){ photoData = null; $("prev").hidden = true; return; }
  try{ photoData = await compress(f); $("prev").src = photoData; $("prev").hidden = false; }
  catch(err){ photoData = null; $("prev").hidden = true; }
});
$("gps").addEventListener("click", async () => {
  setSpotText(() => t("locFinding"));
  try{
    const p = await bestPosition(9000);
    setSpot(p.coords.latitude, p.coords.longitude); showAccuracy(p);
    if(map) map.setView([p.coords.latitude, p.coords.longitude], p.coords.accuracy > 500 ? 13 : 17, {animate:false});
  }catch(e){ setSpotText(() => t(e && e.code===1 ? (isLocalFile ? "locLocal" : "locDenied") : "locNA")); }
});
$("form").addEventListener("submit", e => {
  e.preventDefault();
  const s = spot || {lat:area.lat, lon:area.lon};
  const r = {id:"r"+Date.now(), type:$("type").value, desc:$("desc").value.trim(), lat:s.lat, lon:s.lon, t:Date.now()};
  if(photoData) r.photo = photoData;
  reports.push(r);
  let key = "saved";
  if(!save()){ delete r.photo; save(); key = "storageFull"; }
  photoData = null; $("photo").value = ""; $("prev").hidden = true; $("desc").value = "";
  renderReports(); setStatus(() => t(key));
});
$("csv").addEventListener("click", ()=>{
  const esc = v => '"' + String(v).replace(/"/g,'""') + '"';
  const rows = [["time","type","description","lat","lon","photo_link"], ...reports.map(r=>[new Date(r.t).toISOString(),r.type,r.desc,r.lat,r.lon,r.url||""])];
  download("ecowatch_reports.csv", rows.map(r=>r.map(esc).join(",")).join("\n"), "text/csv");
});
$("clear").addEventListener("click", ()=>{
  if(!confirm(t("confirmClear"))) return;
  reports = []; save(); renderReports();
});
["fType","fTime","heatOn"].forEach(id => $(id).addEventListener("change", renderReports));
$("cmpRefresh").addEventListener("click", loadCompare);

try{ if(window.self !== window.top) $("frameNote").style.display = "block"; }catch(e){ $("frameNote").style.display = "block"; }
if(isLocalFile && isPhone){ $("frameNote").dataset.i18n = "secureNote"; $("frameNote").style.display = "block"; }
applyLang();
loadData();
loadCompare();
document.getElementById("bootMsg").style.display="none";
function loadScript(urls, ok){
  return new Promise(function(resolve){
    var i = 0;
    (function next(){
      if(ok()){ resolve(true); return; }
      if(i >= urls.length){ resolve(false); return; }
      var sc = document.createElement("script"); sc.src = urls[i++];
      sc.onload = function(){ ok() ? resolve(true) : next(); };
      sc.onerror = next;
      document.head.appendChild(sc);
    })();
  });
}
Promise.all([
  loadScript(["https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js","https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"], function(){ return typeof Chart!=="undefined"; }),
  loadScript(["https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js","https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js"], function(){ return typeof L!=="undefined"; })
]).then(function(){
  try{ if(lastChart) drawChart(lastChart[0], lastChart[1]); }catch(e){ console.error(e); }
  try{ initMap(); renderReports(); }catch(e){ console.error(e); }
});
