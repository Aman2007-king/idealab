(window.__parts=window.__parts||[]).push("app2");
/* ---------- map + list ---------- */
const TILES = [
  {u:"https://tile.openstreetmap.org/{z}/{x}/{y}.png", a:"&copy; OpenStreetMap contributors", o:{maxZoom:19}},
  {u:"https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", a:"&copy; OpenStreetMap contributors &copy; CARTO", o:{maxZoom:19, subdomains:"abcd"}},
  {u:"https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", a:"Tiles &copy; Esri", o:{maxZoom:19}}
];
if(location.protocol === "file:") TILES.push(TILES.shift());   // OpenStreetMap refuses requests that have no web address
let tileLayer = null, tileIdx = -1, tileErr = 0, tileOk = 0;
function useTiles(i){
  if(tileLayer) map.removeLayer(tileLayer);
  tileIdx = i; tileErr = 0; tileOk = 0;
  const T = TILES[i];
  tileLayer = L.tileLayer(T.u, Object.assign({attribution:T.a}, T.o)).addTo(map);
  tileLayer.on("tileload", () => { tileOk++; });
  tileLayer.on("tileerror", () => { tileErr++; if(tileOk===0 && tileErr>=3 && tileIdx < TILES.length-1) useTiles(tileIdx+1); });
}
function initMap(){
  if(typeof L==="undefined"){ $("map").textContent = "Map library did not load. Check internet and reload."; map = null; return; }
  map = L.map("map").setView([area.lat,area.lon],13);
  useTiles(0);
  heatLayer = L.layerGroup().addTo(map);
  layer = L.layerGroup().addTo(map);
  map.on("click", e => setSpot(e.latlng.lat, e.latlng.lng));
}
function setSpot(lat,lon){
  if(!map) return;
  spot = {lat,lon};
  if(marker) marker.setLatLng([lat,lon]); else marker = L.marker([lat,lon]).addTo(map);
  setSpotText(() => t("spotWord") + " " + lat.toFixed(4) + ", " + lon.toFixed(4));
}
function renderReports(){
  const items = filtered();
  if(layer) layer.clearLayers();
  if(heatLayer) heatLayer.clearLayers();
  if(map && layer){
    if($("heatOn").checked) items.forEach(r => L.circle([r.lat,r.lon],{radius:350,stroke:false,fillColor:"#D14B3F",fillOpacity:0.18}).addTo(heatLayer));
    items.forEach(r => {
      const m = L.circleMarker([r.lat,r.lon],{radius:8,color:"#fff",weight:2,fillColor:TYPES[r.type]||"#555",fillOpacity:.95}).addTo(layer);
      const box = document.createElement("div"); const b = document.createElement("b"); b.textContent = t("ty_"+r.type);
      const p = document.createElement("div"); p.textContent = r.desc; box.append(b,p);
      if(r.photo){ const im = document.createElement("img"); im.src = r.photo; im.alt = t("altPhoto"); im.className = "thumb"; box.appendChild(im); }
      m.bindPopup(box);
    });
  }
  const list = $("list"); list.innerHTML = "";
  const sorted = [...items].sort((a,b)=>b.t-a.t);
  if(!sorted.length){ const e = document.createElement("div"); e.className = "empty"; e.textContent = t("emptyReports"); list.appendChild(e); }
  sorted.forEach(r => {
    const d = document.createElement("div"); d.className = "rep";
    const tag = document.createElement("span"); tag.className = "tag"; tag.textContent = t("ty_"+r.type); tag.style.background = TYPES[r.type]||"#555";
    const tt = document.createElement("small"); tt.textContent = new Date(r.t).toLocaleString() + (r.demo ? " " + t("sample") : "");
    const p = document.createElement("div"); p.textContent = r.desc;
    const top = document.createElement("div"); top.append(tag,tt); d.append(top,p);
    if(r.photo){ const im = document.createElement("img"); im.src = r.photo; im.alt = t("altPhoto"); im.className = "thumb"; d.appendChild(im); }
    list.appendChild(d);
  });
  showScore(); renderCompare();
}

/* ---------- escalation to the right officer ---------- */
const AUTH = {
  "Bhayandar":"Mira-Bhayandar Municipal Corporation","Mira Road":"Mira-Bhayandar Municipal Corporation",
  "Vasai":"Vasai-Virar City Municipal Corporation","Thane":"Thane Municipal Corporation",
  "Mumbai (Andheri)":"Brihanmumbai Municipal Corporation (BMC)","Navi Mumbai":"Navi Mumbai Municipal Corporation"
};
const DEPT = {
  "Waste":"Solid Waste Management / Health Department", "Water":"Water Supply and Drainage Department",
  "Noise":"Regional Officer, Maharashtra Pollution Control Board", "Smoke or dust":"Regional Officer, Maharashtra Pollution Control Board",
  "Other":"Municipal Commissioner's Office"
};
const OFF_KEY = "ecowatch_officers_v1", CFG_KEY = "ecowatch_cfg_v1";
function readLS(k){ try{ return JSON.parse(localStorage.getItem(k)||"{}"); }catch(e){ return {}; } }
function writeLS(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); return true; }catch(e){ return false; } }
let officers = readLS(OFF_KEY), cfg = readLS(CFG_KEY);
const authName = () => AUTH[area.n] || "the local Municipal Corporation";
const offKey = ty => authName() + "|" + ty;

function letterFor(type, list, mode){
  const lines = list.slice(0,10).map((r,i)=>{
    let s = `${i+1}. ${r.desc} (${new Date(r.t).toLocaleDateString()})\n   Location: https://www.openstreetmap.org/?mlat=${r.lat.toFixed(5)}&mlon=${r.lon.toFixed(5)}`;
    if(mode==="links" && r.url) s += `\n   Photo: ${r.url}`;
    return s;
  });
  const photos = list.filter(r=>r.photo).length;
  const photoLine = !photos ? "" : (mode==="links" ? "Photos of the problem are linked under the complaints." : `${photos} photo(s) of the problem are attached to this email.`);
  const aq = aqi==null ? "not available" : aqi + " (" + I18N.en["b"+bandIdx(aqi)] + ")";
  return `To,
The Officer In Charge, ${DEPT[type]}
${authName()}

Subject: ${list.length} resident complaints about ${type.toLowerCase()} in ${area.n}

Respected Sir/Madam,

Residents of ${area.n} have reported ${list.length} complaints about ${type.toLowerCase()} through the EcoWatch Community dashboard.
${photoLine}
Air quality today (US AQI, Open-Meteo): ${aq}.
Date: ${new Date().toLocaleDateString()}.

Complaints and locations:
${lines.join("\n")}${list.length>10?"\n...and "+(list.length-10)+" more.":""}

We request you to inspect these locations, take corrective action, and inform the residents about the steps taken.

Thank you.
EcoWatch Community, ${area.n}`;
}
function packageHTML(type, list){
  const e = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const imgs = list.filter(r=>r.photo).map(r=>`<figure><img src="${r.photo}" style="max-width:100%;width:420px"><figcaption>${e(r.type)}: ${e(r.desc)}</figcaption></figure>`).join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Complaint package</title></head><body style="font-family:sans-serif;max-width:760px;margin:20px auto"><pre style="white-space:pre-wrap;font:inherit">${e(letterFor(type,list,"attach"))}</pre>${imgs}</body></html>`;
}
function toFile(d,name){
  const bin = atob(d.split(",")[1]); const u = new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) u[i] = bin.charCodeAt(i);
  return new File([u], name, {type:"image/jpeg"});
}
function download(name, text, type){
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text],{type})); a.download = name; a.click();
}
async function hostPhoto(r){
  if(!r.photo || r.url) return;
  const fd = new FormData(); fd.append("image", r.photo.split(",")[1]);
  const res = await fetch("https://api.imgbb.com/1/upload?key=" + encodeURIComponent(cfg.img), {method:"POST", body:fd});
  const j = await res.json();
  if(!j.success) throw new Error("photo upload failed");
  r.url = j.data.url;
}
async function autoSend(type, list, st){
  const to = (officers[offKey(type)]||"").trim();
  if(!to){ st("Enter the officer's email first."); return; }
  if(!(cfg.svc && cfg.tpl && cfg.key)){ st("Fill the EmailJS details under the automatic sending setup first."); return; }
  if(!confirm(`Send ${list.length} complaints to ${to} now?`)) return;
  try{
    if(cfg.img && list.some(r=>r.photo && !r.url)){ st("Uploading photos..."); for(const r of list) await hostPhoto(r); save(); }
    st("Sending email...");
    const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify({service_id:cfg.svc, template_id:cfg.tpl, user_id:cfg.key,
        template_params:{to_email:to, subject:`${list.length} resident complaints about ${type.toLowerCase()} in ${area.n}`, message:letterFor(type,list,"links"), area:area.n}})
    });
    if(!res.ok) throw new Error(await res.text());
    st("Email sent to " + to + " at " + new Date().toLocaleTimeString() + (cfg.img ? "" : ". Photos were not linked because no ImgBB key is set."));
  }catch(e){ st("Sending failed: " + e.message); }
}
async function sharePack(type, list, st){
  const files = list.filter(r=>r.photo).slice(0,10).map((r,i)=>toFile(r.photo,`photo_${i+1}.jpg`));
  const data = {title:`Complaints about ${type.toLowerCase()} in ${area.n}`, text:letterFor(type,list,"attach")};
  if(files.length) data.files = files;
  if(navigator.share && (!files.length || (navigator.canShare && navigator.canShare({files})))){
    try{ await navigator.share(data); }catch(e){ if(e.name!=="AbortError") st("Sharing failed: " + e.message); }
  }else{
    st("This browser cannot share photos directly. Use the complaint package download and attach it to your email.");
  }
}
function mkBtn(label, fn, alt){
  const b = document.createElement("button"); b.type = "button"; b.className = "btn" + (alt?" alt":""); b.textContent = label;
  b.addEventListener("click", fn); return b;
}
function groupCard(type, list, thr){
  const ready = list.length >= thr;
  const c = document.createElement("div"); c.className = "grp" + (ready?" ready":"");
  const h3 = document.createElement("h3"); h3.textContent = fmt(t("grpHead"), {type:t("ty_"+type), n:list.length, thr});
  const to = document.createElement("p"); to.className = "hint"; to.textContent = t("goes") + " " + DEPT[type] + ", " + authName();
  const m = document.createElement("div"); m.className = "meter"; const i = document.createElement("i");
  i.style.width = Math.min(100, list.length/thr*100) + "%"; m.appendChild(i);
  c.append(h3, to, m);
  if(!ready) return c;
  const ok = document.createElement("p"); ok.className = "ok"; ok.textContent = t("limit");
  const lab = document.createElement("label"); lab.textContent = t("officerEmail");
  const inp = document.createElement("input"); inp.type = "email"; inp.value = officers[offKey(type)] || "";
  inp.addEventListener("input", () => { officers[offKey(type)] = inp.value.trim(); writeLS(OFF_KEY, officers); });
  lab.appendChild(inp);
  const msg = document.createElement("p"); msg.className = "hint"; msg.setAttribute("aria-live","polite");
  const st = s => { msg.textContent = s; };
  const row = document.createElement("div"); row.className = "row";
  row.append(
    mkBtn(t("bSend"), () => autoSend(type, list, st)),
    mkBtn(t("bShare"), () => sharePack(type, list, st), true),
    mkBtn(t("bMail"), () => {
      const subj = encodeURIComponent(`${list.length} resident complaints about ${type.toLowerCase()} in ${area.n}`);
      const body = encodeURIComponent(letterFor(type,list,"attach").slice(0,1500));
      location.href = `mailto:${encodeURIComponent(officers[offKey(type)]||"")}?subject=${subj}&body=${body}`;
      if(list.some(r=>r.photo)) st("Your email app cannot attach photos by itself. Download the complaint package and attach it.");
    }, true),
    mkBtn(t("bPkg"), () => download(`complaints_${type.replace(/\W+/g,"_")}_${area.n.replace(/\W+/g,"_")}.html`, packageHTML(type,list), "text/html"), true)
  );
  const det = document.createElement("details"); const sm = document.createElement("summary"); sm.textContent = t("preview");
  const pre = document.createElement("pre"); pre.className = "letter"; pre.textContent = letterFor(type, list, "attach");
  det.append(sm, pre);
  c.append(ok, lab, row, msg, det);
  return c;
}
function showEscalation(){
  const thr = Math.max(1, +$("thr").value || 5);
  const real = realNearby(), box = $("escList");
  box.innerHTML = "";
  let any = false;
  Object.keys(TYPES).forEach(ty => {
    const list = real.filter(r => r.type === ty);
    if(list.length){ any = true; box.appendChild(groupCard(ty, list, thr)); }
  });
  if(!any){ const e = document.createElement("div"); e.className = "empty"; e.textContent = t("escNone"); box.appendChild(e); }
}
$("thr").addEventListener("input", showEscalation);
[["cfgSvc","svc"],["cfgTpl","tpl"],["cfgKey","key"],["cfgImg","img"]].forEach(([id,k])=>{
  $(id).value = cfg[k] || "";
  $(id).addEventListener("input", () => { cfg[k] = $(id).value.trim(); writeLS(CFG_KEY, cfg); });
});

/* ---------- language ---------- */
function buildSelects(){
  const ts = $("type"), cur = ts.value;
  ts.innerHTML = "";
  Object.keys(TYPES).forEach(k => { const o = document.createElement("option"); o.value = k; o.textContent = t("ty_"+k); ts.appendChild(o); });
  if(cur) ts.value = cur;
  const f = $("fType"), fc = f.value || "all"; f.innerHTML = "";
  [["all",t("fAll")], ...Object.keys(TYPES).map(k=>[k,t("ty_"+k)])].forEach(([v,x]) => { const o = document.createElement("option"); o.value = v; o.textContent = x; f.appendChild(o); });
  f.value = fc;
  const tm = $("fTime"), tc = tm.value || "all"; tm.innerHTML = "";
  [["all","fAllTime"],["7d","f7"],["24h","f24"]].forEach(([v,k]) => { const o = document.createElement("option"); o.value = v; o.textContent = t(k); tm.appendChild(o); });
  tm.value = tc;
}
function applyLang(){
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach(el => el.textContent = t(el.dataset.i18n));
  document.querySelectorAll("[data-i18n-ph]").forEach(el => el.placeholder = t(el.dataset.i18nPh));
  $("prev").alt = t("altPhoto");
  buildSelects();
  $("status").textContent = statusFn(); $("spot").textContent = spotFn();
  showAqi(); renderReports(); updateNoiseUI();
}
$("lang").value = lang;
$("lang").addEventListener("change", e => { lang = e.target.value; try{ localStorage.setItem(LANG_KEY, lang); }catch(err){} applyLang(); });
