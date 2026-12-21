(window.__parts=window.__parts||[]).push("app1");
const AREAS = [
  {n:"Bhayandar", lat:19.3010, lon:72.8514},
  {n:"Mira Road", lat:19.2813, lon:72.8688},
  {n:"Vasai", lat:19.3919, lon:72.8397},
  {n:"Thane", lat:19.2183, lon:72.9781},
  {n:"Mumbai (Andheri)", lat:19.1136, lon:72.8697},
  {n:"Navi Mumbai", lat:19.0330, lon:73.0297}
];
const TYPES = {"Waste":"#8A6A3B","Water":"#2F6F8F","Noise":"#8E3B8F","Smoke or dust":"#D14B3F","Other":"#5B6B61"};
const BANDS = [{max:50,col:"#3E9B5A"},{max:100,col:"#D9B22B"},{max:150,col:"#E08A2B"},{max:200,col:"#D14B3F"},{max:300,col:"#8E3B8F"},{max:1000,col:"#7A1F2B"}];
const $ = id => document.getElementById(id);
const LANG_KEY = "ecowatch_lang_v1";
const isLocalFile = ["file:","content:"].includes(location.protocol);
const isPhone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
let lang = "en"; try{ lang = localStorage.getItem(LANG_KEY) || "en"; }catch(e){}
if(!I18N[lang]) lang = "en";
const t = k => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || k;
const fmt = (s,o) => s.replace(/\{(\w+)\}/g,(m,k)=>o[k]);
const bandIdx = v => { const i = BANDS.findIndex(b=>v<=b.max); return i<0 ? 5 : i; };

let area = AREAS[0], spot = null, aqi = null, aqiFailed = false, chart = null, map = null, marker = null, layer = null, heatLayer = null;
let statusFn = () => "", spotFn = () => t("spotDefault");
function setStatus(fn){ statusFn = fn; $("status").textContent = fn(); }
function setSpotText(fn){ spotFn = fn; $("spot").textContent = fn(); }
const KEY = "ecowatch_reports_v1";

/* ---------- reports ---------- */
function demo(){
  const a = AREAS[0];
  return [
    {id:"d1",type:"Waste",desc:"Sample: overflowing bins near the station road",lat:a.lat+0.004,lon:a.lon+0.003,t:Date.now()-86400000*2,demo:true},
    {id:"d2",type:"Smoke or dust",desc:"Sample: dust from construction site, no water spraying",lat:a.lat-0.005,lon:a.lon-0.004,t:Date.now()-86400000,demo:true},
    {id:"d3",type:"Water",desc:"Sample: dirty water in the nala after rain",lat:a.lat+0.006,lon:a.lon-0.006,t:Date.now()-3600000*8,demo:true}
  ];
}
function load(){ try{ const r = localStorage.getItem(KEY); if(r) return JSON.parse(r); }catch(e){} return demo(); }
let reports = load();
function save(){ try{ localStorage.setItem(KEY, JSON.stringify(reports)); return true; }catch(e){ return false; } }
function dist(a,b,c,d){ const R=6371,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180;
  const h=Math.sin(x/2)**2+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)**2;
  return 2*R*Math.asin(Math.sqrt(h)); }
const realNear = (a) => reports.filter(r => !r.demo && dist(a.lat,a.lon,r.lat,r.lon) <= 8);
const realNearby = () => realNear(area);
function filtered(){
  const ty = $("fType").value || "all", tm = $("fTime").value || "all", now = Date.now();
  return reports.filter(r => (ty==="all" || r.type===ty) && (tm==="all" || now - r.t <= (tm==="24h" ? 86400000 : 604800000)));
}

/* ---------- live data ---------- */
async function getJSON(url){ const r = await fetch(url); if(!r.ok) throw new Error("HTTP " + r.status); return r.json(); }
async function loadData(){
  const a0 = area;
  setStatus(() => t("loading") + " " + a0.n + "...");
  const q = `latitude=${a0.lat}&longitude=${a0.lon}`;
  const errs = [];
  $("liveCard").classList.add("loading"); aqiFailed = false; let newAqi = null;
  try{
    const a = await getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=us_aqi,pm10,pm2_5,nitrogen_dioxide&hourly=us_aqi&past_days=2&forecast_days=1&timezone=auto`);
    const c = a.current;
    newAqi = Math.round(c.us_aqi);
    $("pm25").textContent = c.pm2_5.toFixed(1);
    $("pm10").textContent = c.pm10.toFixed(1);
    $("no2").textContent = c.nitrogen_dioxide.toFixed(1);
    const when = new Date(c.time).toLocaleString();
    setStatus(() => t("liveFor") + " " + a0.n + ", " + t("updated") + " " + when);
    try{ drawChart(a.hourly.time, a.hourly.us_aqi); }catch(e){ errs.push("chart: " + e.message); }
  }catch(e){ errs.push("air data: " + e.message); aqiFailed = true; ["pm25","pm10","no2"].forEach(i=>$(i).textContent="--"); }
  try{
    const w = await getJSON(`https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,relative_humidity_2m,wind_speed_10m&timezone=auto`);
    $("temp").textContent = w.current.temperature_2m.toFixed(1);
    $("hum").textContent = Math.round(w.current.relative_humidity_2m);
    $("wind").textContent = w.current.wind_speed_10m.toFixed(1);
  }catch(e){ errs.push("weather: " + e.message); ["temp","hum","wind"].forEach(i=>$(i).textContent="--"); }
  aqi = newAqi; $("liveCard").classList.remove("loading");
  if(errs.length) setStatus(() => t("loadFail") + " (" + errs.join("; ") + ")");
  showAqi(); showScore();
}
function showAqi(){
  if(aqi==null){
    $("aqi").textContent = "--"; $("aqi").style.color = ""; $("cat").textContent = aqiFailed ? t("noData") : "...";
    $("advice").textContent = aqiFailed ? t("noAir") : t("pickArea"); $("advice").style.borderLeftColor = ""; $("pin").style.left = "0"; return;
  }
  const i = bandIdx(aqi), b = BANDS[i];
  $("aqi").textContent = aqi; $("aqi").style.color = b.col;
  $("cat").textContent = t("b"+i); $("advice").textContent = t("tip"+i);
  $("advice").style.borderLeftColor = b.col;
  $("pin").style.left = `calc(${Math.min(aqi,500)/5}% - 2px)`;
}
let lastChart = null;
function drawChart(tm,v){
  lastChart = [tm,v];
  if(typeof Chart==="undefined") return;
  const labels = tm.map(x => new Date(x).toLocaleString([], {day:"numeric",month:"short",hour:"2-digit"}));
  if(chart){ chart.data.labels = labels; chart.data.datasets[0].data = v; chart.update("none"); return; }
  chart = new Chart($("chart"),{type:"line",data:{labels,datasets:[{label:"US AQI",data:v,borderColor:"#2F6F8F",backgroundColor:"rgba(47,111,143,.15)",fill:true,pointRadius:0,tension:.3}]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{ticks:{maxTicksLimit:6,color:"#7d8f84"},grid:{display:false}},y:{beginAtZero:true,ticks:{color:"#7d8f84"}}}}});
}

/* ---------- concern score ---------- */
function concern(aqiVal, n){
  const air = aqiVal==null ? 0 : Math.min(aqiVal,300)/300*50;
  const s = Math.round(air + Math.min(n*10,50));
  const lv = s<30 ? ["c_low","#3E9B5A"] : s<60 ? ["c_mod","#E08A2B"] : ["c_high","#D14B3F"];
  return {score:s, key:lv[0], col:lv[1]};
}
function showScore(){
  const list = realNearby();
  const c = concern(aqi, list.length);
  $("score").textContent = c.score; $("score").style.color = c.col; $("scoreLabel").textContent = t(c.key);
  const counts = {}; Object.keys(TYPES).forEach(k=>counts[k]=0);
  list.forEach(r => counts[r.type] = (counts[r.type]||0)+1);
  const max = Math.max(1,...Object.values(counts));
  $("bars").innerHTML = "";
  Object.entries(counts).forEach(([k,n])=>{
    const row = document.createElement("div"); row.className = "bar";
    const a = document.createElement("span"); a.textContent = t("ty_"+k);
    const bar = document.createElement("div"); const i = document.createElement("i");
    i.style.width = (n/max*100)+"%"; i.style.background = TYPES[k]; bar.appendChild(i);
    const cc = document.createElement("span"); cc.textContent = n;
    row.append(a,bar,cc); $("bars").appendChild(row);
  });
  try{ showEscalation(); }catch(e){ console.error(e); }
}

/* ---------- compare areas ---------- */
let cmp = null, cmpState = "idle";
async function loadCompare(){
  cmpState = "loading"; renderCompare();
  try{
    const lat = AREAS.map(a=>a.lat).join(","), lon = AREAS.map(a=>a.lon).join(",");
    const j = await getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi&timezone=auto`);
    const arr = Array.isArray(j) ? j : [j];
    cmp = AREAS.map((a,i) => ({a, aqi: arr[i] && arr[i].current && arr[i].current.us_aqi!=null ? Math.round(arr[i].current.us_aqi) : null}));
    cmpState = "ok";
  }catch(e){ cmpState = "fail"; }
  renderCompare();
}
function renderCompare(){
  const body = $("cmpBody"); body.innerHTML = "";
  $("cmpMsg").textContent = cmpState==="loading" ? t("cmpLoading") : cmpState==="fail" ? t("cmpFail") : "";
  if(cmpState!=="ok" || !cmp) return;
  cmp.map(c => { const n = realNear(c.a).length; return {...c, n, s: concern(c.aqi, n)}; })
     .sort((x,y) => y.s.score - x.s.score)
     .forEach(r => {
       const tr = document.createElement("tr");
       const td = (txt) => { const d = document.createElement("td"); d.textContent = txt; tr.appendChild(d); return d; };
       td(r.a.n);
       const ta = td(r.aqi==null ? "--" : r.aqi);
       if(r.aqi!=null){ const dot = document.createElement("span"); dot.className = "dot"; dot.style.background = BANDS[bandIdx(r.aqi)].col; ta.prepend(dot); }
       td(r.n);
       const ts = td(r.s.score + " (" + t(r.s.key) + ")"); ts.style.color = r.s.col; ts.style.fontWeight = "600";
       body.appendChild(tr);
     });
}

/* ---------- noise meter ---------- */
const nz = {ctx:null, stream:null, an:null, buf:null, timer:null, sum:0, n:0, max:null, now:null, avg:null, running:false, msg:""};
function noiseBand(db){ return db<50 ? ["nz_quiet","#3E9B5A"] : db<70 ? ["nz_normal","#D9B22B"] : db<85 ? ["nz_loud","#E08A2B"] : ["nz_vloud","#D14B3F"]; }
function updateNoiseUI(){
  $("nzToggle").textContent = t(nz.running ? "nzStop" : "nzStart");
  $("nzSave").disabled = nz.running || nz.avg==null;
  $("nzNow").textContent = nz.now==null ? "--" : Math.round(nz.now);
  $("nzAvg").textContent = nz.avg==null ? "--" : Math.round(nz.avg);
  $("nzMax").textContent = nz.max==null ? "--" : Math.round(nz.max);
  const ref = nz.now!=null ? nz.now : nz.avg;
  if(ref==null){ $("nzBand").textContent = "\u00a0"; $("nzBar").style.width = "0"; }
  else{ const b = noiseBand(ref); $("nzBand").textContent = t(b[0]); $("nzBand").style.color = b[1];
        $("nzBar").style.width = Math.max(0,Math.min(100,(ref-30)/70*100)) + "%"; $("nzBar").style.background = b[1]; }
  $("nzMsg").textContent = nz.msg ? t(nz.msg) : "";
}
async function startNoise(){
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ nz.msg = window.isSecureContext===false ? "nzInsecure" : "nzUnsupported"; updateNoiseUI(); return; }
  try{
    nz.stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false, noiseSuppression:false, autoGainControl:false}});
  }catch(e){ nz.msg = e && e.name==="NotFoundError" ? "nzNoMic" : (e && (e.name==="NotAllowedError" || e.name==="SecurityError") ? (isLocalFile ? "nzInsecure" : "nzDenied") : "nzError"); updateNoiseUI(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  nz.ctx = new AC();
  const src = nz.ctx.createMediaStreamSource(nz.stream);
  nz.an = nz.ctx.createAnalyser(); nz.an.fftSize = 2048; src.connect(nz.an);
  nz.buf = new Float32Array(nz.an.fftSize);
  nz.sum = 0; nz.n = 0; nz.max = null; nz.now = null; nz.avg = null; nz.running = true; nz.msg = "nzListening";
  nz.timer = setInterval(sampleNoise, 200);
  updateNoiseUI();
}
function sampleNoise(){
  nz.an.getFloatTimeDomainData(nz.buf);
  let s = 0; for(let i=0;i<nz.buf.length;i++) s += nz.buf[i]*nz.buf[i];
  const rms = Math.sqrt(s/nz.buf.length);
  const db = Math.max(25, Math.min(120, 20*Math.log10(rms || 1e-8) + 90));
  nz.now = db; nz.sum += db; nz.n++; nz.avg = nz.sum/nz.n; nz.max = nz.max==null ? db : Math.max(nz.max, db);
  updateNoiseUI();
}
function stopNoise(){
  clearInterval(nz.timer);
  if(nz.stream) nz.stream.getTracks().forEach(tr=>tr.stop());
  if(nz.ctx) nz.ctx.close().catch(()=>{});
  nz.running = false; nz.now = null;
  nz.msg = nz.avg==null ? "" : (nz.avg > 55 ? "nzAbove" : "nzOk");
  updateNoiseUI();
}
function saveNoise(){
  if(nz.avg==null) return;
  const s = spot || {lat:area.lat, lon:area.lon};
  reports.push({id:"r"+Date.now(), type:"Noise", noiseDb:Math.round(nz.avg), lat:s.lat, lon:s.lon, t:Date.now(),
    desc:`Noise measured with phone microphone: average about ${Math.round(nz.avg)} dB, highest about ${Math.round(nz.max)} dB (approximate, not calibrated).`});
  save(); renderReports(); nz.msg = "nzSaved"; updateNoiseUI();
}
$("nzToggle").addEventListener("click", () => nz.running ? stopNoise() : startNoise());
$("nzSave").addEventListener("click", saveNoise);
