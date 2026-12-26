/* Application : rendu des onglets à partir des données chargées (voir donnees.js). */
function lancerApplication(D){
const {RAW,AGE,POPAGE,SV,PATRI,JUSTICE,FINANCE,SCRUTINS,TONALITE,INSTIT,FICHES,DECLARATIONS,PUB,C27,POPC,POPN,ERAS,TVAGE,AN,VOTE,MTYPE,MOWN,PARAM,couleurDuel}=D;
const POS=["Gauche radicale","Gauche","Centre-gauche","Centre","Centre-droit","Droite","Droite conserv. / identitaire"];
const POSC=["#9F1239","#E11D48","#F472B6","#A78BFA","#60A5FA","#2563EB","#1E3A8A"];
const TYPES=["TV","Radio","Presse","Magazine","En ligne"];
const KC={capital:"#C2410C",partenariat:"#7C3AED",commande:"#7A8599"};
const KL={capital:"possède",partenariat:"partenariat",commande:"commande"};
const fmt=v=>v==null||isNaN(v)?"–":(+v).toLocaleString("fr-FR",{minimumFractionDigits:(+v)%1?1:0,maximumFractionDigits:1});
const frDate=s=>new Date(s+"T12:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"short",year:"numeric"});
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const el=(t,a={},h="")=>{const e=document.createElement(t);for(const k in a)e.setAttribute(k,a[k]);e.innerHTML=h;return e;};
const cssVar=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const DAY=864e5, toD=s=>new Date(s+"T12:00:00").getTime();
let ERA, Y="2027", CH={};
function killCharts(keys){(keys||Object.keys(CH)).forEach(k=>{if(CH[k]){if(CH[k]===tipChart)closeTip(true);CH[k].destroy();delete CH[k];}});}
/* ---- infobulles des graphiques ----
   À la souris : infobulle classique, agrandie. Sur écran tactile : fiche lisible en bas de l'écran, qui se ferme
   avec le bouton ×, en touchant ailleurs que sur un graphique, avec Échap ou en changeant d'onglet. */
const TACTILE=!!(window.matchMedia&&matchMedia("(hover: none), (pointer: coarse)").matches);
let tipChart=null,lectureActive=false; // lectureActive : ligne verticale du graphique des sondages affichée
const tipSheet=el("div",{class:"tipsheet",role:"status","aria-live":"polite"});tipSheet.hidden=true;document.body.appendChild(tipSheet);
function closeTip(sansMaj){
  const c=tipChart;tipChart=null;tipSheet.hidden=true;
  if(c&&!sansMaj){try{c.setActiveElements([]);c.tooltip.setActiveElements([],{x:0,y:0});c.update("none");}catch(e){}}
  if(lectureActive){const t=CH.trend;if(t){t.$cx=null;t.update("none");}readoutAt(null);}
}
function ficheTooltip({chart,tooltip}){
  if(chart.config.options.plugins?.tooltip?.enabled===false)return; // graphiques qui ont leur propre lecture (sondages)
  if(tooltip.opacity===0){if(tipChart===chart){tipChart=null;tipSheet.hidden=true;}return;}
  const lignes=(tooltip.body||[]).map((b,i)=>({c:tooltip.labelColors[i]||{},t:[...b.before,...b.lines,...b.after].filter(Boolean)})).filter(x=>x.t.length);
  const bloc=a=>(a||[]).filter(Boolean).map(x=>`<p>${esc(x)}</p>`).join("");
  const titre=(tooltip.title||[]).filter(Boolean).join(" · ")||chart.canvas.getAttribute("aria-label")||"";
  tipSheet.innerHTML=`<div class="th"><b>${esc(titre)}</b><button type="button" class="tx" aria-label="Fermer">×</button></div>
    ${bloc(tooltip.beforeBody)}<ul>${lignes.map(l=>{const col=typeof l.c.backgroundColor==="string"&&l.c.backgroundColor!=="rgba(0,0,0,0.1)"?l.c.backgroundColor:l.c.borderColor;
      return `<li><i style="background:${esc(col||"#94A3B8")}"></i><span>${l.t.map(esc).join("<br>")}</span></li>`;}).join("")}</ul>${bloc(tooltip.afterBody)}${bloc(tooltip.footer)}`;
  tipSheet.querySelector(".tx").onclick=()=>closeTip();
  tipChart=chart;tipSheet.hidden=false;
}
// Après un toucher, le navigateur simule « la souris sort du graphique » : on n'écoute que le tactile et le clic.
if(TACTILE)Chart.defaults.events=["touchstart","touchmove","click"];
Object.assign(Chart.defaults.plugins.tooltip,TACTILE?{enabled:false,external:ficheTooltip}:{titleFont:{size:13,weight:"bold"},bodyFont:{size:13},footerFont:{size:12},padding:10,boxPadding:4,caretPadding:6});
document.addEventListener("pointerdown",e=>{if((tipSheet.hidden&&!lectureActive)||tipSheet.contains(e.target)||e.target.closest("canvas"))return;closeTip();},{passive:true});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeTip();});
function allPolls(){return ERA.polls;}
function avgAt(P,k,t,win){const L={};P.forEach(p=>{const pt=toD(p.d);if(pt<=t&&t-pt<=win*DAY&&p.s[k]!=null)L[p.inst]=p.s[k];});const v=Object.values(L);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;}
function keysOf(){return Object.keys(ERA.C);}
/* ================= Onglet Sondages ================= */
let T0,MAXD,view,visible,trendCache;
const dayLabel=(v,o)=>new Date(T0+v*DAY).toLocaleDateString("fr-FR",o);
function computeTrend(P){
  const win=ERA.live?45:21, out={days:[],s:{}};keysOf().forEach(k=>out.s[k]=[]);
  for(let d=0;d<=MAXD;d+=7){const t=T0+d*DAY;out.days.push(d);keysOf().forEach(k=>{const v=avgAt(P,k,t,win);out.s[k].push(v==null?null:Math.round(v*10)/10);});}
  return out;
}
function nameOf(k){return ERA.C[k].s||ERA.C[k].n.split(" /")[0];}
function renderHero(P){
  const bars=document.getElementById("heroBars"),leg=document.getElementById("legend");bars.innerHTML="";leg.innerHTML="";
  const bar=(vals,label)=>{const items=Object.keys(vals).filter(k=>vals[k]!=null&&ERA.C[k]).sort((a,b)=>vals[b]-vals[a]);const tot=items.reduce((s,k)=>s+vals[k],0);
    const wrap=el("div",{});if(label)wrap.appendChild(el("div",{class:"hint",style:"margin:6px 0 2px"},label));
    const b=el("div",{class:"grid-bar",role:"img","aria-label":label||"Répartition"});
    items.forEach(k=>{const v=vals[k],s=el("span",{title:`${ERA.C[k].n} ${fmt(v)} %`});s.style.width=(v/tot*100)+"%";s.style.background=ERA.C[k].c;
      if(v>=9)s.innerHTML=`<b>${v>=25?nameOf(k)+" ":""}${fmt(Math.round(v*10)/10)}</b>`;b.appendChild(s);});
    wrap.appendChild(b);bars.appendChild(wrap);return items;};
  if(ERA.live){
    const endT=Math.max(toD(ERA.end),toD(P[P.length-1].d));const now={},ago={};
    keysOf().forEach(k=>{now[k]=avgAt(P,k,endT,30);ago[k]=avgAt(P,k,endT-92*DAY,30);});
    // dernier sondage de chaque institut sur 30 jours : une personnalité testée dans moins de la moitié d'entre eux
    // est listée à part (sa moyenne repose sur trop peu de mesures pour être comparée aux autres)
    const derniers={};P.forEach(p=>{const t=toD(p.d);if(t<=endT&&endT-t<=30*DAY)derniers[p.inst]=p;});
    const nbInst=Object.keys(derniers).length,teste=k=>Object.values(derniers).filter(p=>p.s[k]!=null).length;
    // absente des derniers sondages de chaque institut (plus testée) : on ne l'affiche plus
    const partiels={};keysOf().forEach(k=>{if(now[k]!=null&&teste(k)<nbInst/2){if(teste(k))partiels[k]=now[k];now[k]=null;}});
    document.getElementById("heroTitle").textContent="La moyenne aujourd’hui, au premier tour";
    document.getElementById("heroLede").textContent="Moyenne des sondages des 30 derniers jours (le plus récent de chaque institut compte une fois). Entre parenthèses : l’évolution sur trois mois.";
    bar(now).forEach(k=>{const v=now[k],a=ago[k];let d;if(a!=null){const x=Math.round((v-a)*10)/10;d=`<span class="dl ${x>0.4?"upc":x<-0.4?"dnc":"flat"}">(${x>0?"+":""}${fmt(x)})</span>`;}else d=`<span class="dl flat">(nouveau)</span>`;
      leg.appendChild(el("div",{class:"cand"},`<i style="background:${ERA.C[k].c}"></i><span class="nm">${k==="rn"?"Le Pen":ERA.C[k].n}</span><span class="sc">${fmt(Math.round(v*10)/10)} %</span>${d}`));});
    const ks=Object.keys(partiels).sort((a,b)=>partiels[b]-partiels[a]);
    if(ks.length){leg.appendChild(el("p",{class:"hint",style:"margin:10px 0 2px;width:100%"},"Testés dans moins de la moitié des sondages récents, hors de la barre car leur moyenne repose sur peu de mesures (entre parenthèses : nombre de sondages, sur le dernier de chaque institut) :"));
      ks.forEach(k=>leg.appendChild(el("div",{class:"cand partiel"},`<i style="background:${ERA.C[k].c}"></i><span class="nm">${ERA.C[k].n}</span><span class="sc">${fmt(Math.round(partiels[k]*10)/10)} %</span><span class="dl flat" title="testé dans ${teste(k)} des ${nbInst} derniers sondages">(${teste(k)} sur ${nbInst})</span>`)));}
    ERA._now={...now,...partiels};
  }else{
    const t=toD(ERA.results.d),fin={};keysOf().forEach(k=>{const v=avgAt(P,k,t,9);if(v!=null)fin[k]=v;});
    document.getElementById("heroTitle").textContent="Derniers sondages contre résultat réel";
    document.getElementById("heroLede").textContent="En haut, la moyenne des derniers sondages publiés avant le vote ; en bas, le vrai résultat du premier tour. Dans la liste, l’écart : positif si le candidat a fait mieux que prévu.";
    bar(fin,"Moyenne des derniers sondages");const items=bar(ERA.results.r1,"Résultat du "+frDate(ERA.results.d));
    items.forEach(k=>{const r=ERA.results.r1[k],f=fin[k];let d="";if(f!=null){const x=Math.round((r-f)*10)/10;d=`<span class="dl ${x>=1?"upc":x<=-1?"dnc":"flat"}">(${x>0?"+":""}${fmt(x)})</span>`;}
      leg.appendChild(el("div",{class:"cand"},`<i style="background:${ERA.C[k].c}"></i><span class="nm">${nameOf(k)}</span><span class="sc">${fmt(r)} %</span>${d}`));});
    ERA._now=fin;
  }
}
/* ---- courbes + lecture au doigt ---- */
function stepFor(r){return r<=40?7:r<=100?14:30.4;}
function fitY(){
  const c=CH.trend;let lo=100,hi=0;c.data.datasets.forEach(d=>{if(d.hidden)return;d.data.forEach(p=>{if(p.x>=view.min&&p.x<=view.max&&p.y!=null){lo=Math.min(lo,p.y);hi=Math.max(hi,p.y);}});});
  if(hi===0){lo=0;hi=40;}const full=(view.max-view.min)>=MAXD-5;
  c.options.scales.y.min=full?0:Math.max(0,Math.floor(lo-2));c.options.scales.y.max=full?Math.max(40,Math.ceil(hi+2)):Math.ceil(hi+2);
}
function syncUI(){
  const f=document.getElementById("rFrom"),t=document.getElementById("rTo");f.max=t.max=MAXD;f.value=Math.round(view.min);t.value=Math.round(view.max);
  document.getElementById("rangeLabel").textContent=`Période affichée : du ${dayLabel(view.min,{day:"numeric",month:"long",year:"numeric"})} au ${dayLabel(view.max,{day:"numeric",month:"long",year:"numeric"})}`;
  document.querySelectorAll("#zoombar .chip[data-d]").forEach(b=>b.setAttribute("aria-pressed",String(Math.round(view.max)===MAXD&&Math.abs(Math.round(MAXD-view.min)-(+b.dataset.d))<2)));
}
function setView(min,max,fromPlugin){
  view.min=Math.max(0,Math.min(min,MAXD-7));view.max=Math.min(MAXD,Math.max(max,view.min+7));
  const c=CH.trend;if(!fromPlugin){c.options.scales.x.min=view.min;c.options.scales.x.max=view.max;}
  c.options.scales.x.ticks.stepSize=stepFor(view.max-view.min);fitY();c.update("none");syncUI();
}
function readoutAt(day){
  const box=document.getElementById("readout");lectureActive=day!=null;if(day==null){box.innerHTML=`<div class="rd">Faites glisser le doigt sur le graphique</div><div class="rp">Les moyennes du jour pointé et les sondages publiés autour de cette date s’affichent ici.</div>`;return;}
  const i=Math.max(0,Math.min(trendCache.days.length-1,Math.round(day/7)));
  const items=keysOf().filter(k=>visible.has(k)&&trendCache.s[k][i]!=null).sort((a,b)=>trendCache.s[b][i]-trendCache.s[a][i]);
  const near=allPolls().filter(p=>Math.abs((toD(p.d)-T0)/DAY-day)<=3);
  box.innerHTML=`<div class="rd">Semaine du ${dayLabel(trendCache.days[i],{day:"numeric",month:"long",year:"numeric"})} : moyenne</div><div class="rl">${items.map(k=>`<span><i style="background:${ERA.C[k].c}"></i>${esc(nameOf(k))} ${fmt(trendCache.s[k][i])} %</span>`).join("")||"<span>Aucune donnée</span>"}</div>`+
    `<div class="rp">${near.length?"Sondages autour de cette date : "+near.slice(-4).map(p=>`${esc(p.inst)} (${frDate(p.d)})`).join(", "):"Aucun sondage publié dans les 3 jours."}</div>`;
}
const crosshair={id:"crosshair",
  afterEvent(c,args){const e=args.event;if(["mousemove","touchstart","touchmove","click"].includes(e.type)&&e.x>=c.chartArea.left&&e.x<=c.chartArea.right){c.$cx=e.x;readoutAt(c.scales.x.getValueForPixel(e.x));args.changed=true;}
    else if(e.type==="mouseout"){c.$cx=null;args.changed=true;}},
  afterDraw(c){if(c.$cx==null)return;const x=c.$cx,ctx=c.ctx;ctx.save();ctx.strokeStyle=cssVar("--muted");ctx.setLineDash([4,3]);ctx.beginPath();ctx.moveTo(x,c.chartArea.top);ctx.lineTo(x,c.chartArea.bottom);ctx.stroke();ctx.restore();}};
const voteLine={id:"voteLine",afterDraw(c){if(!ERA.results)return;const x=c.scales.x.getPixelForValue((toD(ERA.results.d)-T0)/DAY);if(x<c.chartArea.left||x>c.chartArea.right)return;
  const ctx=c.ctx;ctx.save();ctx.strokeStyle=cssVar("--ink");ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x,c.chartArea.top);ctx.lineTo(x,c.chartArea.bottom);ctx.stroke();ctx.fillStyle=cssVar("--ink");ctx.font="600 11px Public Sans, sans-serif";ctx.textAlign="right";ctx.fillText("Vote",x-4,c.chartArea.top+12);ctx.restore();}};
if(window.ChartZoom){try{Chart.register(window.ChartZoom);}catch(e){}}
function buildTrend(P){
  killCharts(["trend"]);trendCache=computeTrend(P);
  const ds=[];
  keysOf().forEach(k=>{
    const pts=P.filter(p=>p.s[k]!=null).map(p=>({x:(toD(p.d)-T0)/DAY,y:p.s[k]}));
    const line=trendCache.days.map((d,i)=>({x:d,y:trendCache.s[k][i]})).filter(p=>p.y!=null);
    ds.push({key:k,type:"scatter",data:pts,backgroundColor:ERA.C[k].c+"55",borderColor:"transparent",pointRadius:ERA.live?3.5:2.2,hidden:!visible.has(k)});
    ds.push({key:k,type:"line",data:line,borderColor:ERA.C[k].c,backgroundColor:ERA.C[k].c,borderWidth:2.5,pointRadius:0,tension:.3,spanGaps:true,hidden:!visible.has(k)});
    if(ERA.results&&ERA.results.r1[k]!=null)ds.push({key:k,type:"scatter",data:[{x:(toD(ERA.results.d)-T0)/DAY,y:ERA.results.r1[k]}],pointStyle:"star",pointRadius:9,borderWidth:2,borderColor:ERA.C[k].c,backgroundColor:ERA.C[k].c,hidden:!visible.has(k)});
  });
  const grid=cssVar("--line"),txt=cssVar("--muted");
  CH.trend=new Chart(document.getElementById("trend"),{type:"scatter",data:{datasets:ds},plugins:[crosshair,voteLine],
    options:{responsive:true,maintainAspectRatio:false,animation:false,events:TACTILE?["touchstart","touchmove","click"]:["mousemove","mouseout","click","touchstart","touchmove"],
      plugins:{legend:{display:false},tooltip:{enabled:false},
        zoom:{limits:{x:{min:0,max:MAXD,minRange:7}},pan:{enabled:false},
          zoom:{wheel:{enabled:true},pinch:{enabled:true},mode:"x",onZoomComplete:({chart:c})=>setView(c.scales.x.min,c.scales.x.max,true)}}},
      scales:{x:{type:"linear",min:view.min,max:view.max,grid:{color:grid},ticks:{color:txt,stepSize:stepFor(view.max-view.min),
          callback:v=>(view.max-view.min)<=100?dayLabel(v,{day:"numeric",month:"short"}):dayLabel(v,{month:"short",year:"2-digit"})}},
        y:{min:0,max:40,grid:{color:grid},ticks:{color:txt,callback:v=>v+" %"}}}}});
  setView(view.min,view.max);readoutAt(null);
}
function buildChips(){
  const box=document.getElementById("chips");box.innerHTML="";
  keysOf().forEach(k=>{const b=el("button",{class:"chip","aria-pressed":visible.has(k)},`<i style="background:${ERA.C[k].c}"></i>${esc(ERA.C[k].n)}`);
    b.onclick=()=>{visible.has(k)?visible.delete(k):visible.add(k);b.setAttribute("aria-pressed",visible.has(k));CH.trend.data.datasets.forEach(d=>{if(d.key===k)d.hidden=!visible.has(k);});fitY();CH.trend.update("none");};
    box.appendChild(b);});
  const bar=document.getElementById("zoombar");bar.innerHTML="";
  [["1 mois",31],["3 mois",92],["6 mois",183],["Tout",MAXD]].forEach(([l,d])=>{const b=el("button",{class:"chip","data-d":d,"aria-pressed":"false"},l);b.onclick=()=>setView(MAXD-d,MAXD);bar.appendChild(b);});
  const r=el("button",{class:"chip"},"Réinitialiser");r.onclick=()=>{if(CH.trend.resetZoom)CH.trend.resetZoom("none");setView(0,MAXD);};bar.appendChild(r);
  const f=document.getElementById("rFrom"),t=document.getElementById("rTo");
  f.oninput=()=>{let a=+f.value,b=+t.value;if(a>b-7){a=b-7;f.value=a;}setView(a,b);};
  t.oninput=()=>{let a=+f.value,b=+t.value;if(b<a+7){b=a+7;t.value=b;}setView(a,b);};
}
/* ---- tableaux ---- */
function renderConfront(P){
  const ref=ERA.live?ERA._now:ERA.results.r1;
  const cols=keysOf().filter(k=>ref[k]!=null).sort((a,b)=>ref[b]-ref[a]).slice(0,ERA.live?9:7);
  const endT=ERA.live?Math.max(toD(ERA.end),toD(P[P.length-1].d)):toD(ERA.results.d);
  const last={};P.forEach(p=>{const t=toD(p.d);if(t<=endT&&endT-t<=(ERA.live?40:12)*DAY&&(!last[p.inst]||last[p.inst].d<p.d))last[p.inst]=p;});
  const rows=Object.values(last).sort((a,b)=>b.d.localeCompare(a.d));
  document.getElementById("confTitle").textContent=ERA.live?"Confrontation des instituts":"Le dernier sondage de chaque institut, face au résultat";
  document.getElementById("confLede").textContent=ERA.live?"Le dernier sondage de chaque institut, comparé à la moyenne. Vert : plus que la moyenne ; rouge : moins (écart d’au moins 1,5 point).":"Vert : l’institut donnait plus que le résultat réel ; rouge : moins (écart d’au moins 1,5 point). La dernière colonne donne l’erreur moyenne sur les quatre premiers candidats : plus elle est faible, plus l’institut a vu juste.";
  let h=`<thead><tr><th>Institut</th><th>Terrain</th>${cols.map(k=>`<th>${esc(nameOf(k))}</th>`).join("")}${ERA.live?"":"<th>Erreur moy.</th>"}</tr></thead><tbody>`;
  rows.forEach(p=>{h+=`<tr><td>${p.url?`<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.inst)}</a>`:esc(p.inst)}</td><td>${frDate(p.d)}</td>`;
    cols.forEach(k=>{const v=p.s[k],m=ref[k];let c="";if(v!=null&&m!=null){if(v-m>=1.5)c="hi";else if(m-v>=1.5)c="lo";}h+=`<td class="${c}">${fmt(v)}</td>`;});
    if(!ERA.live){const top=cols.slice(0,4).filter(k=>p.s[k]!=null);const e=top.reduce((s,k)=>s+Math.abs(p.s[k]-ref[k]),0)/(top.length||1);h+=`<td><b>${fmt(Math.round(e*10)/10)}</b></td>`;}
    h+="</tr>";});
  h+=`<tr class="avg"><td>${ERA.live?"Moyenne":"Résultat réel"}</td><td></td>${cols.map(k=>`<td>${fmt(Math.round(ref[k]*10)/10)}</td>`).join("")}${ERA.live?"":"<td></td>"}</tr></tbody>`;
  document.getElementById("confront").innerHTML=h;
}
function renderHouse(P){
  const ref=ERA._now, cols=keysOf().filter(k=>ref[k]!=null).sort((a,b)=>ref[b]-ref[a]).slice(0,5);
  const from=ERA.live?toD("2026-07-08"):T0, H={};
  P.forEach(p=>{const t=toD(p.d);if(t<from)return;const o=H[p.inst]||(H[p.inst]={n:0,s:{}});o.n++;
    cols.forEach(k=>{if(p.s[k]==null)return;const a=avgAt(P,k,t,ERA.live?30:21);if(a==null)return;(o.s[k]=o.s[k]||[]).push(p.s[k]-a);});});
  document.getElementById("houseTitle").textContent="Qui tire dans quel sens ?";
  document.getElementById("houseLede").textContent=`Pour chaque institut, l’écart moyen entre ses sondages et la moyenne du moment${ERA.live?", depuis juillet 2026":", sur toute l’année de campagne"}. C’est « l’effet maison » : il vient surtout des choix de méthode. Un écart mesuré sur un ou deux sondages seulement n’est pas significatif.`;
  let h=`<thead><tr><th>Institut</th><th>Sondages</th>${cols.map(k=>`<th>${esc(nameOf(k))}</th>`).join("")}</tr></thead><tbody>`;
  Object.entries(H).sort((a,b)=>b[1].n-a[1].n).forEach(([n,o])=>{h+=`<tr><td>${esc(n)}</td><td>${o.n}</td>`;
    cols.forEach(k=>{const a=o.s[k];if(!a||!a.length){h+="<td>–</td>";return;}const v=Math.round(a.reduce((x,y)=>x+y,0)/a.length*10)/10;
      const al=Math.min(Math.abs(v)/4,1)*(o.n<3?.45:1),col=v>0?"var(--up)":"var(--down)";h+=`<td class="c" style="background:color-mix(in srgb,${col} ${Math.round(al*38)}%,transparent)">${v>0?"+":""}${fmt(v)}</td>`;});
    h+="</tr>";});
  document.getElementById("house").innerHTML=h+"</tbody>";
}
function renderDuels(){
  const box=document.getElementById("duelBox");box.innerHTML="";killCharts(["duel"]);
  if(ERA.live){
    document.getElementById("duelLede").textContent="Moyenne des mesures des deux derniers mois (ou les plus récentes si le duel est rarement testé).";
    const nm=k=>esc(k),col=k=>couleurDuel(k);
    const wrap=el("div",{class:"duels"});
    RAW.r2_27.forEach(d=>{let a=d.a,b=d.b,va=d.avgA,vb=d.avgB;if(vb>va){[a,b,va,vb]=[b,a,vb,va];}
      wrap.appendChild(el("div",{class:"duel"},`<div class="lab"><strong>${nm(a)} – ${nm(b)}</strong><small>${d.n} mesure${d.n>1?"s":""} · dernière : ${esc(d.last.inst)}, ${frDate(d.last.d)}</small></div><div class="bar"><span style="width:${va}%;background:${col(a)}">${fmt(va)} %</span><span style="width:${vb}%;background:${col(b)}">${fmt(vb)} %</span></div>`));});
    box.appendChild(wrap);return;
  }
  const r2=ERA.results.r2,D=ERA.duels,lastT=toD(D[D.length-1].d),fin=D.filter(x=>lastT-toD(x.d)<=7*DAY),fa=fin.reduce((s,x)=>s+x.m,0)/fin.length;
  document.getElementById("duelLede").textContent=`Tous les sondages ${r2.a} – ${r2.b} de l’année, puis le résultat du ${frDate(r2.d)}. Faites glisser le doigt sur le graphique pour lire chaque sondage.`;
  box.appendChild(el("div",{class:"duels"},`<div class="duel"><div class="lab"><strong>Derniers sondages</strong><small>moyenne de la dernière semaine</small></div><div class="bar"><span style="width:${fa}%;background:#D9A400">${r2.a} ${fmt(Math.round(fa*10)/10)} %</span><span style="width:${100-fa}%;background:#2B3F9E">${fmt(Math.round((100-fa)*10)/10)} %</span></div></div>
   <div class="duel"><div class="lab"><strong>Résultat réel</strong><small>${frDate(r2.d)}</small></div><div class="bar"><span style="width:${r2.va}%;background:#D9A400">${r2.a} ${fmt(r2.va)} %</span><span style="width:${r2.vb}%;background:#2B3F9E">${fmt(r2.vb)} %</span></div></div>`));
  const cv=el("div",{class:"small-chart",style:"margin-top:14px"},"<canvas aria-label='Sondages de second tour'></canvas>");box.appendChild(cv);
  CH.duel=new Chart(cv.querySelector("canvas"),{type:"scatter",data:{datasets:[
    {label:r2.a,data:D.map(x=>({x:toD(x.d),y:x.m,inst:x.inst})),backgroundColor:"#D9A40099",pointRadius:3},
    {label:"Résultat",data:[{x:toD(r2.d),y:r2.va}],pointStyle:"star",pointRadius:10,borderColor:"#D9A400",backgroundColor:"#D9A400"}]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"nearest",axis:"x",intersect:false},
      plugins:{legend:{display:false},tooltip:{callbacks:{title:it=>new Date(it[0].parsed.x).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"}),label:it=>`${it.raw.inst||"Résultat"} : ${r2.a} ${fmt(it.raw.y)} % – ${r2.b} ${fmt(Math.round((100-it.raw.y)*10)/10)} %`}}},
      scales:{x:{type:"linear",ticks:{color:cssVar("--muted"),maxTicksLimit:6,callback:v=>new Date(v).toLocaleDateString("fr-FR",{month:"short",year:"2-digit"})},grid:{color:cssVar("--line")}},
        y:{suggestedMin:50,suggestedMax:70,ticks:{color:cssVar("--muted"),callback:v=>v+" %"},grid:{color:cssVar("--line")},title:{display:true,text:`Part de ${r2.a}`,color:cssVar("--muted")}}}}});
}
function renderAll(P){
  const cols=Object.keys(ERA._now||{}).filter(k=>ERA._now[k]!=null).sort((a,b)=>ERA._now[b]-ERA._now[a]).slice(0,8);
  let h=`<thead><tr><th>Institut</th><th>Fin de terrain</th><th>Échant.</th>${cols.map(k=>`<th>${esc(nameOf(k))}</th>`).join("")}</tr></thead><tbody>`;
  [...P].reverse().forEach(p=>{h+=`<tr><td>${p.url?`<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.inst)}</a>`:esc(p.inst)}${p.added?" ✚":""}</td><td>${frDate(p.d)}</td><td>${p.n?(+p.n).toLocaleString("fr-FR"):"–"}</td>${cols.map(k=>{const nm=p.names&&p.names[k]&&ERA.C[k].s?` <small style="color:var(--muted)">${esc(String(p.names[k]).split(" ").pop())}</small>`:"";return `<td>${fmt(p.s[k])}${nm}</td>`;}).join("")}</tr>`;});
  document.getElementById("allpolls").innerHTML=h+"</tbody>";
}
function renderPolls(keepView){
  const P=allPolls();
  T0=toD(ERA.start);const endD=ERA.live?Math.max(toD(ERA.end),toD(P[P.length-1].d)+2*DAY):toD(ERA.results.d)+2*DAY;MAXD=Math.round((endD-T0)/DAY);
  if(!keepView)view={min:0,max:MAXD};else{view.max=Math.min(view.max,MAXD);}
  document.getElementById("pollNote").textContent=ERA.note;
  renderHero(P);buildChips();buildTrend(P);renderConfront(P);renderHouse(P);renderDuels();renderAll(P);
}
/* ================= Tranches d’âge ================= */
function ageStack(canvas,A,unit){
  const txt=cssVar("--muted"),grid=cssVar("--line");
  return new Chart(canvas,{type:"bar",data:{labels:A.groups,datasets:A.cols.map((c,j)=>({label:c[1],data:A.v.map(r=>r[j]),backgroundColor:c[2],borderRadius:2}))},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
      plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10,font:{size:11}}},tooltip:{itemSort:(a,b)=>b.parsed.x-a.parsed.x,filter:it=>it.parsed.x>0,callbacks:{label:it=>`${it.dataset.label} : ${fmt(it.parsed.x)} %`}}},
      scales:{x:{stacked:true,max:unit||100,grid:{color:grid},ticks:{color:txt,callback:v=>v+" %"}},y:{stacked:true,grid:{display:false},ticks:{color:cssVar("--ink"),font:{size:11}}}}}});
}
function renderAgeVote(){
  killCharts(["age1","age2","age3"]);const A=AGE[Y],box=document.getElementById("ageVote");
  const lead=A.groups.map((g,i)=>{let b=-1,bk=0;A.v[i].forEach((x,j)=>{if(x!=null&&x>b){b=x;bk=j;}});return `<b>${g}</b> : ${A.cols[bk][1]} (${fmt(b)} %)`;}).join(" · ");
  box.innerHTML=`<h2>Le vote par tranche d’âge</h2><p class="lede">${ERA.live?"Intentions de vote au premier tour selon l’âge.":"Ce que chaque tranche d’âge a réellement voté au premier tour."} Faites glisser le doigt sur une barre pour lire les scores, du plus fort au plus faible.</p>
    <p class="hint" style="margin-bottom:8px">En tête — ${lead}</p>
    <div class="bars-box" style="height:${A.groups.length*48+110}px"><canvas aria-label="Vote par tranche d’âge"></canvas></div>
    <p class="hint">Source : ${A.src}${ERA.live?" Attention : dans un sondage de 1 000 personnes, il n’y a qu’une centaine de 18-24 ans, soit une marge d’erreur de 8 à 10 points sur cette tranche. C’est pour cela que la page fait la moyenne de plusieurs sondages. Les candidats absents de certains sondages sont moyennés sur ceux où ils sont testés : les totaux ne font donc pas exactement 100 %.":""}</p>`+
    (A.abst?`<h2 style="margin-top:18px;font-size:1.1rem">Qui n’est pas allé voter ?</h2><p class="lede">Part d’abstention dans chaque tranche d’âge au premier tour. Les jeunes votent beaucoup moins : leur poids réel dans le résultat est donc plus faible que leur poids dans la population. Chez les 70 ans et plus, l’abstention remonte : la tranche réunit les 70-79 ans, qui votent beaucoup, et les plus âgés, souvent empêchés par la santé ou la dépendance (selon l’Insee, en 2022, 43 % seulement des 90 ans et plus ont voté à au moins un tour).</p><div class="small-chart" style="height:230px"><canvas aria-label="Abstention par âge"></canvas></div>`:"")+
    (A.votants?`<h2 style="margin-top:18px;font-size:1.1rem">Qui a vraiment fait l’élection ?</h2><p class="lede">Poids de chaque tranche d’âge parmi les inscrits, puis parmi les votants du premier tour. ${votantsPhrase(A)}</p><div class="small-chart" style="height:250px"><canvas aria-label="Part des votants par âge"></canvas></div><p class="hint">${controleVotants(A.votants)}Calcul : part des inscrits × participation de la tranche, ramenée à 100. Inscrits : ${A.votants.src} Abstention : ${A.src}</p>`:"");
  CH.age1=ageStack(box.querySelector("canvas"),A,ERA.live?110:100);
  if(A.abst){const txt=cssVar("--muted");CH.age2=new Chart(box.querySelectorAll("canvas")[1],{type:"bar",data:{labels:A.groups,datasets:[{label:"Abstention",data:A.abst,backgroundColor:A.abst.map(v=>v>=35?"#B23A3A":v>=25?"#D97706":"#64748B"),borderRadius:4}]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},plugins:{legend:{display:false},tooltip:{callbacks:{label:it=>`Abstention : ${it.parsed.y} %`}}},
      scales:{x:{ticks:{color:txt,font:{size:10}},grid:{display:false}},y:{beginAtZero:true,max:50,ticks:{color:txt,callback:v=>v+" %"},grid:{color:cssVar("--line")}}}}});}
  if(A.votants){const txt=cssVar("--muted"),V=A.votants;CH.age3=new Chart(box.querySelectorAll("canvas")[A.abst?2:1],{type:"bar",data:{labels:A.groups,datasets:[
      {label:"Part des inscrits",data:V.inscrits,backgroundColor:"#94A3B8",borderRadius:3},{label:"Part des votants",data:V.votants,backgroundColor:"#2563EB",borderRadius:3}]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10,font:{size:11}}},
      tooltip:{callbacks:{label:it=>{const i=it.dataIndex,n=it.datasetIndex===0?(V.nbInscrits?V.nbInscrits*V.inscrits[i]/100:null):(V.nbVotants?V.nbVotants*V.votants[i]/100:null);
          return `${it.dataset.label} : ${fmt(it.parsed.y)} %${n?` (${millions(n)})`:""}`;},afterBody:its=>{const i=its[0].dataIndex,d=V.votants[i]-V.inscrits[i];return `Écart : ${d>0?"+":""}${fmt(Math.round(d*10)/10)} point${Math.abs(d)>=2?"s":""}`;}}}},
      scales:{x:{ticks:{color:txt,font:{size:10}},grid:{display:false}},y:{beginAtZero:true,ticks:{color:txt,callback:v=>v+" %"},grid:{color:cssVar("--line")}}}}});}
}
const millions=n=>`${fmt(Math.round(n/1e5)/10)} million${n>=2e6?"s":""}`;
/** Contrôle : participation recalculée à partir des tranches d'âge, face au chiffre officiel. */
function controleVotants(V){
  if(!V.nbInscrits||!V.nbVotants)return "";
  const off=Math.round(V.nbVotants/V.nbInscrits*1000)/10;
  return `<b>Contrôle :</b> avec ces chiffres, la participation calculée est de ${fmt(V.calc)} %, pour ${fmt(off)} % officiellement (${millions(V.nbVotants)} de votants sur ${millions(V.nbInscrits)} d’inscrits, Conseil constitutionnel). Les nombres affichés au doigt appliquent les parts à ces totaux officiels. `;
}
function votantsPhrase(A){
  const V=A.votants,n=A.groups.length,jeunes=V.votants[0]+V.votants[1],jeunesI=V.inscrits[0]+V.inscrits[1],vieux=V.votants[n-2]+V.votants[n-1],vieuxI=V.inscrits[n-2]+V.inscrits[n-1];
  return `Les moins de 35 ans représentent ${fmt(Math.round(jeunesI*10)/10)} % des inscrits mais seulement ${fmt(Math.round(jeunes*10)/10)} % des votants ; les 60 ans et plus, ${fmt(Math.round(vieuxI*10)/10)} % des inscrits et ${fmt(Math.round(vieux*10)/10)} % des votants.`;
}
function renderAgePop(){
  const box=document.getElementById("popBlocks");
  const b=el("div",{class:"block"});box.insertBefore(b,box.children[1]||null);
  if(!ERA.live){b.innerHTML=`<h2>Popularité par tranche d’âge</h2><p class="lede" style="margin:0">Les séries mensuelles par âge des instituts ne sont pas publiées de façon comparable pour ${Y} : cette rubrique n’existe que pour 2027. En revanche, l’onglet Sondages montre le vote réel de chaque tranche d’âge cette année-là.</p>`;return;}
  const keys=Object.keys(POPAGE.v).sort((a,c)=>POPAGE.v[c][4]-POPAGE.v[a][4]);
  const show=new Set(["rn","bardella","philippe","melenchon","glucksmann","macron","lecornu"]);
  b.innerHTML=`<h2>Popularité par tranche d’âge</h2><p class="lede">Part de bonnes opinions selon l’âge, en octobre 2026. Une ligne qui monte vers la droite : personnalité plus appréciée des seniors ; qui descend : plus appréciée des jeunes. Touchez un nom dans la légende pour l’afficher ou le masquer, glissez le doigt pour lire les chiffres.</p>
   <p class="hint" style="margin-bottom:8px">Écart le plus fort : Jean-Luc Mélenchon passe de ${POPAGE.v.melenchon[0]} % chez les 18-24 ans à ${POPAGE.v.melenchon[4]} % chez les 65 ans et plus ; Sébastien Lecornu fait l’inverse (${POPAGE.v.lecornu[0]} % → ${POPAGE.v.lecornu[4]} %).</p>
   <div class="bars-box tall"><canvas aria-label="Popularité par âge"></canvas></div><p class="hint">Source : ${POPAGE.src} Sous-échantillons de 100 à 300 personnes : marge d’erreur de 5 à 10 points par tranche.</p>`;
  CH.popAge=lineChart(b.querySelector("canvas"),POPAGE.groups,keys.map(k=>({label:POPN[k],data:POPAGE.v[k],borderColor:POPC[k],backgroundColor:POPC[k],borderWidth:2.4,pointRadius:3,tension:.2,hidden:!show.has(k)})));
}
function renderAgeMedia(){
  killCharts(["medAge"]);const b=document.getElementById("ageMedia");
  if(!ERA.live){b.innerHTML=`<h2>L’âge des publics</h2><p class="lede" style="margin:0">Données d’audience par âge disponibles ici pour la période actuelle seulement : passez sur 2027 pour les voir.</p>`;return;}
  b.innerHTML=`<h2>L’âge des publics</h2><p class="lede">Âge moyen des téléspectateurs de chaque chaîne. Les chaînes d’information sont en orange. Plus l’âge est élevé, plus la chaîne parle surtout aux retraités, qui sont aussi ceux qui votent le plus.</p>
   <div class="bars-box" style="height:${TVAGE.length*30+60}px"><canvas aria-label="Âge moyen des téléspectateurs"></canvas></div>
   <ul class="linklist">
    <li><b>Chez les 25-49 ans</b>, BFMTV fait près du double de CNews en septembre 2026 (3 % de part d’audience contre 1,6 %), alors que les deux chaînes sont à égalité sur l’ensemble du public : CNews doit sa place à un public plus âgé.</li>
    <li><b>Les 18-24 ans s’informent ailleurs</b> : 41 % d’entre eux suivent l’actualité via des influenceurs ou comptes spécialisés sur les réseaux sociaux, contre 17 % des 55-64 ans et 4 % des 65 ans et plus (Ipsos).</li>
   </ul>
   <p class="hint">Sources : Médiamétrie, âges moyens fin 2025 tels que relayés publiquement (chaînes d’info : chiffres de fin 2025, à prendre comme ordre de grandeur) ; Médiamat mensuel de septembre 2026 ; Ipsos bva.</p>`;
  const txt=cssVar("--muted");
  CH.medAge=new Chart(b.querySelector("canvas"),{type:"bar",data:{labels:TVAGE.map(x=>x[0]),datasets:[{label:"Âge moyen",data:TVAGE.map(x=>x[1]),backgroundColor:TVAGE.map(x=>x[2]==="i"?"#D97706":"#64748B"),borderRadius:3}]},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},plugins:{legend:{display:false},tooltip:{callbacks:{label:it=>`Âge moyen : ${fmt(it.parsed.x)} ans`}}},
      scales:{x:{min:40,max:70,ticks:{color:txt,callback:v=>v+" ans"},grid:{color:cssVar("--line")}},y:{ticks:{color:cssVar("--ink")},grid:{display:false}}}}});
}
/* ================= Assemblée nationale ================= */
// [sigle, nom, sièges, couleur, famille, président, position]
const FAM=["Gauche radicale","Écologistes","Socialistes","Centre indépendant","Bloc central","Droite","Extrême droite","Non-inscrits"];
const FAMC=["#C8203E","#2E9E5B","#E8679A","#C9A227","#D9A400","#4A78D0","#2B3F9E","#A3A3A3"];
const ANKEYS=Object.keys(AN).sort(), ERA_AN={"2017":ANKEYS.find(k=>k>="2017")||ANKEYS[0],"2022":ANKEYS.find(k=>k>="2022")||ANKEYS[0],"2027":ANKEYS[ANKEYS.length-1]};
let ANCUR=ANKEYS[ANKEYS.length-1], COAL=new Set();
function seatPositions(N,rows){
  const R0=0.38,pts=[],radii=[];for(let i=0;i<rows;i++)radii.push(R0+(1-R0)*i/(rows-1));
  const tot=radii.reduce((a,b)=>a+b,0);let left=N;const per=radii.map((r,i)=>{const n=i===rows-1?left:Math.round(N*r/tot);left-=n;return n;});
  radii.forEach((r,i)=>{const n=per[i];for(let j=0;j<n;j++){const a=Math.PI-(Math.PI*(j+.5)/n);pts.push({a,x:r*Math.cos(a),y:r*Math.sin(a),r});}});
  return pts.sort((p,q)=>q.a-p.a||p.r-q.r);
}
const SEATS=seatPositions(577,13);
function renderHemi(){
  const A=AN[ANCUR],svg=document.getElementById("hemi"),W=360,H=196,cx=W/2,cy=H-8,S=170;
  const order=[];A.g.forEach((g,i)=>{for(let k=0;k<g[2];k++)order.push(i);});for(let k=0;k<A.vac;k++)order.push(-1);
  let out="";SEATS.forEach((p,i)=>{const gi=order[i];const g=A.g[gi];const fill=gi<0?"var(--line)":g[3];const dim=COAL.size&&gi>=0&&!COAL.has(g[0]);
    out+=`<circle cx="${(cx+p.x*S).toFixed(1)}" cy="${(cy-p.y*S).toFixed(1)}" r="4.1" fill="${fill}" data-g="${gi}" opacity="${dim?.18:1}"/>`;});
  const tot=A.g.reduce((s,g)=>s+g[2],0);
  out+=`<text x="${cx}" y="${cy-30}" text-anchor="middle" style="font:800 26px 'Schibsted Grotesk',sans-serif;fill:var(--ink)">${COAL.size?A.g.filter(g=>COAL.has(g[0])).reduce((s,g)=>s+g[2],0):tot}</text><text x="${cx}" y="${cy-12}" text-anchor="middle" style="font:500 10px 'Public Sans',sans-serif;fill:var(--muted)">${COAL.size?"députés dans votre coalition":"députés en exercice"}</text>`;
  svg.setAttribute("viewBox",`0 0 ${W} ${H}`);svg.innerHTML=out;
  svg.onclick=e=>{const gi=+e.target.getAttribute("data-g");if(isNaN(gi)||gi<0)return;showGroup(gi);};
  svg.onmousemove=e=>{const gi=+e.target.getAttribute("data-g");if(!isNaN(gi)&&gi>=0)showGroup(gi);};
  document.getElementById("hemiSub").textContent=A.sub;
  renderCoal();
}
function showGroup(gi){const A=AN[ANCUR],g=A.g[gi],tot=A.g.reduce((s,x)=>s+x[2],0);
  document.getElementById("hemiInfo").innerHTML=`<div class="rd"><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${g[3]};margin-right:6px"></i>${esc(g[1])} (${g[0]})</div><div class="rl"><span><b>${g[2]}</b> députés</span><span>${fmt(Math.round(g[2]/tot*1000)/10)} % des sièges</span><span>Président·e : ${esc(g[5])}</span><span>${esc(g[6])}</span></div><div class="rp">Famille : ${FAM[g[4]]}. Touchez le groupe dans la liste ci-dessous pour l’ajouter à une coalition.</div>`;}
function renderCoal(){
  const A=AN[ANCUR],box=document.getElementById("coalChips");box.innerHTML="";
  A.g.forEach(g=>{const b=el("button",{class:"chip","aria-pressed":String(COAL.has(g[0]))},`<i style="background:${g[3]}"></i>${g[0]} · ${g[2]}`);
    b.onclick=()=>{COAL.has(g[0])?COAL.delete(g[0]):COAL.add(g[0]);renderHemi();};box.appendChild(b);});
  const tot=A.g.reduce((s,x)=>s+x[2],0)+A.vac,maj=Math.floor(tot/2)+1,sum=A.g.filter(g=>COAL.has(g[0])).reduce((s,g)=>s+g[2],0);
  const pct=Math.min(100,sum/tot*100),mp=maj/tot*100;
  document.getElementById("coalBar").innerHTML=`<div style="position:relative;height:22px;background:var(--soft);border-radius:6px;overflow:hidden"><div style="height:100%;width:${pct}%;background:${sum>=maj?"var(--up)":"var(--accent)"}"></div><div style="position:absolute;top:0;bottom:0;left:${mp}%;width:2px;background:var(--ink)"></div></div>
   <p class="hint">${COAL.size?`<b>${sum}</b> députés : ${sum>=maj?`majorité absolue atteinte (${sum-maj+1} de marge).`:`il en manque <b>${maj-sum}</b> pour la majorité absolue (${maj}).`}`:`Sélectionnez des groupes pour composer une coalition. Majorité absolue : ${maj} sièges.`}</p>`;
}
function renderANcompare(){
  killCharts(["anFam","anGrp"]);const txt=cssVar("--muted"),grid=cssVar("--line");
  const fam=k=>{const v=FAM.map(()=>0);AN[k].g.forEach(g=>v[g[4]]+=g[2]);return v;};
  CH.anFam=new Chart(document.getElementById("anFam"),{type:"bar",data:{labels:FAM,datasets:ANKEYS.map((k,i)=>({label:AN[k].label,data:fam(k),backgroundColor:["#CBD5E1","#94A3B8","#64748B","#23408E"][i],borderRadius:3}))},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
      plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10}},tooltip:{callbacks:{label:it=>`${it.dataset.label} : ${it.parsed.x} sièges`}}},
      scales:{x:{grid:{color:grid},ticks:{color:txt}},y:{grid:{display:false},ticks:{color:cssVar("--ink"),font:{size:11}}}}}});
  const a=document.getElementById("anA").value,b=document.getElementById("anB").value,fa=fam(a),fb=fam(b);
  CH.anGrp=new Chart(document.getElementById("anDiff"),{type:"bar",data:{labels:FAM,datasets:[{label:`Évolution ${AN[a].label} → ${AN[b].label}`,data:FAM.map((_,i)=>fb[i]-fa[i]),backgroundColor:FAM.map((_,i)=>fb[i]-fa[i]>=0?"#1F7A4D":"#B23A3A"),borderRadius:3}]},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
      plugins:{legend:{display:false},tooltip:{callbacks:{label:it=>`${fa[it.dataIndex]} → ${fb[it.dataIndex]} sièges (${it.parsed.x>0?"+":""}${it.parsed.x})`}}},
      scales:{x:{grid:{color:grid},ticks:{color:txt,callback:v=>(v>0?"+":"")+v}},y:{grid:{display:false},ticks:{color:cssVar("--ink"),font:{size:11}}}}}});
}
function renderAN(){
  ANCUR=ERA_AN[Y];COAL=new Set();
  const sel=document.getElementById("anDates");sel.innerHTML="";
  ANKEYS.forEach(k=>{const b=el("button",{class:"chip","aria-pressed":String(k===ANCUR)},AN[k].label);b.onclick=()=>{ANCUR=k;COAL=new Set();[...sel.children].forEach(c=>c.setAttribute("aria-pressed",String(c===b)));renderHemi();document.getElementById("hemiInfo").innerHTML="";renderGroupTable();};sel.appendChild(b);});
  const A=document.getElementById("anA"),B=document.getElementById("anB");
  if(!A.options.length){ANKEYS.forEach(k=>{A.add(new Option(AN[k].label,k));B.add(new Option(AN[k].label,k));});A.value=ANKEYS[0];B.value=ANKEYS[ANKEYS.length-1];A.onchange=B.onchange=renderANcompare;}
  renderHemi();document.getElementById("hemiInfo").innerHTML=`<div class="rd">Touchez ou survolez un siège</div><div class="rp">Le groupe, son nombre de députés, sa part et son président s’affichent ici.</div>`;renderGroupTable();renderANcompare();renderVotes();
}
function renderGroupTable(){
  const A=AN[ANCUR],tot=A.g.reduce((s,x)=>s+x[2],0);
  document.getElementById("anTable").innerHTML=`<thead><tr><th>Groupe</th><th>Sièges</th><th>Part</th><th>Président·e</th></tr></thead><tbody>`+A.g.map(g=>`<tr><td><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${g[3]};margin-right:6px"></i>${esc(g[0])} <small style="color:var(--muted)">${esc(g[1])}</small></td><td>${g[2]}</td><td>${fmt(Math.round(g[2]/tot*1000)/10)} %</td><td>${esc(g[5])}</td></tr>`).join("")+(A.vac?`<tr><td>Sièges vacants</td><td>${A.vac}</td><td></td><td></td></tr>`:"")+"</tbody>";
}
/* ---- votes de l'Assemblée ---- */
const VCAT=[["tout","Tout"],["texte","Lois et budgets"],["censure","Motions de censure"],["motion","Motions de rejet"],["resolution","Résolutions"],["autre","Autres"]];
const VTYPE={texte:"Texte",censure:"Motion de censure",motion:"Motion",resolution:"Résolution",declaration:"Déclaration du Gouvernement",demande:"Demande de procédure",autre:"Vote"};
const VPOS={pour:"pour",contre:"contre",abstention:"abstention"};
let VF={cat:"tout",q:"",auteur:"",n:15};
function groupesAN(){const A=AN[ANKEYS[ANKEYS.length-1]];return A?A.g.map(g=>({s:g[0],nom:g[1],c:g[3]})):[];}
function votesFiltres(){
  const q=sansAcc(VF.q);
  return SCRUTINS.filter(v=>(VF.cat==="tout"||v.cat===VF.cat||(VF.cat==="autre"&&["autre","declaration","demande"].includes(v.cat)))
    &&(!VF.auteur||(VF.auteur==="Gouvernement"||VF.auteur==="Sénat"?v.auteur===VF.auteur:v.ag===VF.auteur))
    &&(!q||sansAcc(v.titre+" "+v.auteur).includes(q)));
}
// Pour une motion de censure, seules les voix « pour » sont comptées : un groupe la soutient si la majorité de ses
// députés l'a votée, sinon il ne la vote pas (l'open data indique « pour » par défaut pour tous les groupes).
const posGroupe=(v,g)=>v.cat==="censure"?(g.pour>=g.m/2?"pour":"contre"):g.pos;
const sansAcc=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
function renderVotes(){
  const box=document.getElementById("votesBox");
  if(!SCRUTINS.length){box.innerHTML=`<h2>Ce que vote l’Assemblée</h2><p class="lede" style="margin:0">Les votes ne sont pas encore chargés : ils arrivent avec la mise à jour quotidienne.</p>`;return;}
  const G=groupesAN(),col=Object.fromEntries(G.map(g=>[g.s,g.c])),ordre=Object.fromEntries(G.map((g,i)=>[g.s,i]));
  const auteurs=[...new Set(SCRUTINS.map(v=>v.auteur==="Gouvernement"||v.auteur==="Sénat"?v.auteur:v.ag).filter(Boolean))].sort((a,b)=>(ordre[a]??-1)-(ordre[b]??-1));
  const dern=SCRUTINS.reduce((m,v)=>v.d>m?v.d:m,"");
  box.innerHTML=`<h2>Ce que vote l’Assemblée</h2>
    <p class="lede">Les votes publics de la législature élue en juillet 2024 : vote final des lois et des budgets, motions de censure contre le Gouvernement, motions de rejet, résolutions (les milliers de votes sur des amendements ne sont pas repris). Pour chaque vote : qui a proposé le texte et ce qu’a voté chaque groupe, c’est-à-dire la position de la majorité de ses députés présents. Mis à jour chaque jour depuis l’open data de l’Assemblée nationale (dernier vote : ${frDate(dern)}).</p>
    <div class="chips" id="vCat"></div>
    <div class="vfil"><div><label for="vQ">Rechercher un texte</label><input type="search" id="vQ" placeholder="retraites, budget, logement…" value="${esc(VF.q)}"></div>
      <div><label for="vA">Proposé par</label><select id="vA"><option value="">Tout le monde</option>${auteurs.map(a=>`<option value="${esc(a)}">${esc(a==="Gouvernement"||a==="Sénat"?a:`un député ${a}`)}</option>`).join("")}</select></div></div>
    <h3 style="font-size:1rem;margin:12px 0 4px">Comment vote chaque groupe</h3><p class="hint" id="vBilanTxt" style="margin:0 0 6px"></p>
    <div class="scroll"><table id="vBilan"></table></div>
    <h3 style="font-size:1rem;margin:16px 0 4px">Les votes, du plus récent au plus ancien</h3>
    <div class="vkey"><span><b style="background:var(--up)"></b>pour</span><span><b style="background:var(--down)"></b>contre</span><span><b style="background:var(--muted)"></b>abstention</span><span>Les chiffres sont des nombres de députés. Motions de censure : voix pour la censure sur l’effectif du groupe, en vert si la majorité du groupe l’a votée.</span></div>
    <div id="vList"></div>`;
  const cat=document.getElementById("vCat");
  VCAT.forEach(([k,lab])=>{const b=el("button",{class:"chip","aria-pressed":String(VF.cat===k)},lab);b.onclick=()=>{VF.cat=k;VF.n=15;[...cat.children].forEach(c=>c.setAttribute("aria-pressed",String(c===b)));listeVotes();};cat.appendChild(b);});
  const q=document.getElementById("vQ");q.oninput=()=>{VF.q=q.value;VF.n=15;listeVotes();};
  const a=document.getElementById("vA");a.value=VF.auteur;a.onchange=()=>{VF.auteur=a.value;VF.n=15;listeVotes();};
  function listeVotes(){
    const L=votesFiltres();
    // bilan par groupe sur les votes filtrés
    const B={};L.forEach(v=>v.g.forEach(g=>{const b=B[g.s]=B[g.s]||{pour:0,contre:0,abstention:0,avec:0,n:0},pos=posGroupe(v,g);if(b[pos]!==undefined)b[pos]++;b.n++;
      const gagne=v.sort==="adopté"?"pour":"contre";if(pos===gagne)b.avec++;}));
    const gs=Object.keys(B).sort((x,y)=>(ordre[x]??99)-(ordre[y]??99));
    document.getElementById("vBilanTxt").textContent=L.length?`Sur les ${L.length} vote${L.length>1?"s":""} sélectionné${L.length>1?"s":""} : nombre de fois où la majorité du groupe a voté pour, contre ou s’est abstenue, et part des votes où le groupe était du côté du résultat final.`:"Aucun vote ne correspond.";
    document.getElementById("vBilan").innerHTML=L.length?`<thead><tr><th>Groupe</th><th>Pour</th><th>Contre</th><th>Abst.</th><th>Du côté du résultat</th></tr></thead><tbody>${gs.map(s=>{const b=B[s];
      return `<tr><td><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${col[s]||"#A3A3A3"};margin-right:6px"></i>${esc(s)}</td><td>${b.pour}</td><td>${b.contre}</td><td>${b.abstention}</td><td>${b.n?Math.round(b.avec/b.n*100):0} %</td></tr>`;}).join("")}</tbody>`:"";
    const box=document.getElementById("vList");
    box.innerHTML=L.slice(0,VF.n).map(v=>{
      const ok=v.sort==="adopté",tot=v.pour+v.contre+v.abst||1,gs=[...v.g].sort((x,y)=>(ordre[x.s]??99)-(ordre[y.s]??99));
      const auteur=v.auteur?(v.auteur==="Gouvernement"||v.auteur==="Sénat"?`<b>${esc(v.auteur)}</b>`:`<b>${esc(v.auteur)}</b>${v.ag?` <span style="color:${col[v.ag]||"inherit"}">(${esc(v.ag)})</span>`:""}`):"non précisé dans les données";
      return `<article class="vc"><div class="vh"><span class="badge" style="background:${ok?"var(--up)":"var(--down)"}">${ok?"Adopté":"Rejeté"}</span><span>${VTYPE[v.cat]||"Vote"}${v.type==="scrutin solennel"?" · vote solennel":""}</span><span>· ${frDate(v.d)}</span></div>
        <h3>${esc(v.titre)}</h3>
        <div class="by">${v.cat==="censure"||v.cat==="motion"||v.cat==="demande"?"Déposée par":v.cat==="declaration"?"Présentée par":"Proposé par"} : ${auteur}</div>
        <div class="tot" aria-hidden="true"><span style="width:${v.pour/tot*100}%;background:var(--up)"></span><span style="width:${v.contre/tot*100}%;background:var(--down)"></span><span style="width:${v.abst/tot*100}%;background:var(--muted)"></span></div>
        <div class="totl">${v.cat==="censure"?`${v.pour} voix pour la censure (289 nécessaires)`:`${v.pour} pour · ${v.contre} contre · ${v.abst} abstention${v.abst>1?"s":""}`}</div>
        <div class="vg">${gs.map(g=>v.cat==="censure"
          ?`<span class="${g.pour>=g.m/2?"pour":"abstention"}" title="${g.pour} voix pour la censure sur ${g.m} députés">${esc(g.s)} ${g.pour}/${g.m}</span>`
          :`<span class="${g.pos}" title="${g.pour} pour, ${g.contre} contre, ${g.abst} abstention(s), ${g.nv} non-votant(s), sur ${g.m} députés">${esc(g.s)} ${VPOS[g.pos]||"—"}</span>`).join("")}</div>
        <details><summary>Détail par groupe et texte voté</summary><p>${esc(v.objet)}</p>
          <div class="scroll"><table><thead><tr><th>Groupe</th><th>Pour</th><th>Contre</th><th>Abst.</th><th>N’ont pas voté</th><th>Membres</th></tr></thead><tbody>${gs.map(g=>`<tr><td>${esc(g.s)}</td><td>${g.pour}</td><td>${g.contre}</td><td>${g.abst}</td><td>${g.m-g.pour-g.contre-g.abst}</td><td>${g.m}</td></tr>`).join("")}</tbody></table></div>
          <p class="dt"><a href="${esc(v.lien)}" target="_blank" rel="noopener">Le scrutin n° ${v.n} sur le site de l’Assemblée</a>${v.dossier?` · <a href="${esc(v.dossier)}" target="_blank" rel="noopener">le dossier du texte</a>`:""}</p></details></article>`;}).join("")
      +(L.length>VF.n?`<button type="button" class="chip vplus" id="vPlus">Voir ${Math.min(15,L.length-VF.n)} votes de plus (${L.length-VF.n} restants)</button>`:"");
    const plus=document.getElementById("vPlus");if(plus)plus.onclick=()=>{VF.n+=15;listeVotes();};
  }
  listeVotes();
}
/* ================= Comparer ================= */
const FAMS=[
 {n:"Rassemblement national (FN/RN)",m:{"2017":"lepen","2022":"lepen","2027":"rn"},lab:{"2017":"Le Pen","2022":"Le Pen","2027":"Le Pen / Bardella"}},
 {n:"Jean-Luc Mélenchon (LFI)",m:{"2017":"melenchon","2022":"melenchon","2027":"melenchon"},lab:{"2017":"Mélenchon","2022":"Mélenchon","2027":"Mélenchon"}},
 {n:"Bloc central (Macron, puis Philippe)",m:{"2017":"macron","2022":"macron","2027":"philippe"},lab:{"2017":"Macron","2022":"Macron","2027":"Philippe"}},
 {n:"Les Républicains",m:{"2017":"lr","2022":"lr","2027":"retailleau"},lab:{"2017":"candidat LR","2022":"candidat LR","2027":"Retailleau"}},
 {n:"Parti socialiste et alliés",m:{"2017":"ps","2022":"ps","2027":"glucksmann"},lab:{"2017":"candidat PS","2022":"Hidalgo","2027":"Glucksmann"}},
 {n:"Écologistes",m:{"2017":"eelv","2022":"eelv","2027":"tondelier"},lab:{"2017":"Jadot/Duflot","2022":"Jadot","2027":"Tondelier"}},
 {n:"Éric Zemmour (Reconquête)",m:{"2022":"zemmour","2027":"zemmour"},lab:{"2022":"Zemmour","2027":"Zemmour"}}
];
const ERAC={"2017":"#94A3B8","2022":"#64748B","2027":"#23408E"};
function weeklyFor(y,k){
  const E=ERAS[y],P=E.polls;
  const vote=toD(VOTE[y]),start=toD(E.start),end=y==="2027"?Math.max(...P.map(p=>toD(p.d))):vote,win=y==="2027"?45:21,out=[];
  for(let t=start;t<=end;t+=7*DAY){const v=avgAt(P,k,t,win);if(v!=null)out.push({x:Math.round((t-vote)/DAY),y:Math.round(v*10)/10});}
  return out;
}
let CMP={fam:0,a:null,b:null,inst:null,ck:null};
function renderCompare(){
  killCharts(Object.keys(CH).filter(k=>k.startsWith("cmp")));const txt=cssVar("--muted"),grid=cssVar("--line");
  /* 1. trois campagnes */
  const fs=document.getElementById("cmpFam");if(!fs.options.length){FAMS.forEach((f,i)=>fs.add(new Option(f.n,i)));fs.onchange=()=>{CMP.fam=+fs.value;renderCompare();};}
  const F=FAMS[CMP.fam],sets=[];
  Object.keys(F.m).forEach(y=>{const d=weeklyFor(y,F.m[y]);sets.push({label:`${y} · ${F.lab[y]}`,data:d,borderColor:ERAC[y],backgroundColor:ERAC[y],borderWidth:y==="2027"?3.5:2.2,pointRadius:0,tension:.3,showLine:true});
    const R=ERAS[y].results;if(R&&R.r1[F.m[y]]!=null)sets.push({label:`Résultat ${y}`,data:[{x:0,y:R.r1[F.m[y]]}],pointStyle:"star",pointRadius:9,borderColor:ERAC[y],backgroundColor:ERAC[y],showLine:false});});
  const now27=Math.round((Math.max(...allPollsFor27().map(p=>toD(p.d)))-toD(VOTE["2027"]))/DAY);
  CH.cmp1=new Chart(document.getElementById("cmp1"),{type:"scatter",data:{datasets:sets},plugins:[{id:"today",afterDraw(c){const x=c.scales.x.getPixelForValue(now27);const ctx=c.ctx;ctx.save();ctx.strokeStyle=cssVar("--accent");ctx.setLineDash([4,3]);ctx.beginPath();ctx.moveTo(x,c.chartArea.top);ctx.lineTo(x,c.chartArea.bottom);ctx.stroke();ctx.fillStyle=cssVar("--accent");ctx.font="600 10px Public Sans,sans-serif";ctx.fillText("aujourd’hui",x+3,c.chartArea.top+10);ctx.restore();}}],
    options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"nearest",axis:"x",intersect:false},
      plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10,filter:i=>!i.text.startsWith("Résultat")}},tooltip:{callbacks:{title:it=>`${Math.abs(it[0].parsed.x)} jours avant le 1er tour`,label:it=>`${it.dataset.label} : ${fmt(it.parsed.y)} %`}}},
      scales:{x:{type:"linear",min:-370,max:5,grid:{color:grid},ticks:{color:txt,stepSize:60,callback:v=>v===0?"Vote":`J${v}`}},y:{beginAtZero:true,grid:{color:grid},ticks:{color:txt,callback:v=>v+" %"}}}}});
  const at=y=>{const d=weeklyFor(y,F.m[y]);let best=null;d.forEach(p=>{if(!best||Math.abs(p.x-now27)<Math.abs(best.x-now27))best=p;});return best&&Math.abs(best.x-now27)<15?best.y:null;};
  document.getElementById("cmp1txt").innerHTML=`À ${Math.abs(now27)} jours du vote : `+Object.keys(F.m).map(y=>{const v=at(y);return `<b>${y}</b> ${F.lab[y]} ${v==null?"pas encore testé":fmt(v)+" %"}`;}).join(" · ")+(F.m["2017"]?`. Résultats réels : `+["2017","2022"].filter(y=>F.m[y]&&ERAS[y].results.r1[F.m[y]]!=null).map(y=>`${y} ${fmt(ERAS[y].results.r1[F.m[y]])} %`).join(", "):"")+".";
  /* 2. duel de courbes (élection choisie en haut) */
  const keys=keysOf(),sa=document.getElementById("cmpA"),sb=document.getElementById("cmpB");
  if(!CMP.a||!ERA.C[CMP.a]||!ERA.C[CMP.b]||CMP.y!==Y){CMP.y=Y;const top=Object.keys(ERA._now).filter(k=>ERA._now[k]!=null).sort((a,b)=>ERA._now[b]-ERA._now[a]);CMP.a=top[1]||top[0];CMP.b=top[2]||top[1];}
  sa.innerHTML=sb.innerHTML="";keys.forEach(k=>{sa.add(new Option(ERA.C[k].n,k));sb.add(new Option(ERA.C[k].n,k));});sa.value=CMP.a;sb.value=CMP.b;
  sa.onchange=()=>{CMP.a=sa.value;renderCompare();};sb.onchange=()=>{CMP.b=sb.value;renderCompare();};
  const tr=computeTrend(allPolls()),la=[],lb=[],gap=[];tr.days.forEach((d,i)=>{const x=T0+d*DAY,va=tr.s[CMP.a][i],vb=tr.s[CMP.b][i];la.push({x,y:va});lb.push({x,y:vb});gap.push({x,y:va!=null&&vb!=null?Math.round((va-vb)*10)/10:null});});
  const ca=ERA.C[CMP.a].c,cb=ERA.C[CMP.b].c;
  CH.cmp2=new Chart(document.getElementById("cmp2"),{type:"line",data:{datasets:[
    {label:ERA.C[CMP.a].n,data:la,borderColor:ca,backgroundColor:ca,borderWidth:2.5,pointRadius:0,tension:.3,spanGaps:true,yAxisID:"y"},
    {label:ERA.C[CMP.b].n,data:lb,borderColor:cb,backgroundColor:cb,borderWidth:2.5,pointRadius:0,tension:.3,spanGaps:true,yAxisID:"y"},
    {label:"Écart",data:gap,borderColor:"transparent",backgroundColor:"rgba(100,116,139,.28)",fill:"origin",pointRadius:0,tension:.3,spanGaps:true,yAxisID:"y2"}]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},parsing:{xAxisKey:"x",yAxisKey:"y"},
      plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10}},tooltip:{callbacks:{title:it=>new Date(it[0].parsed.x).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"}),label:it=>it.parsed.y==null?null:`${it.dataset.label} : ${it.dataset.label==="Écart"&&it.parsed.y>0?"+":""}${fmt(it.parsed.y)}${it.dataset.label==="Écart"?" pt":" %"}`}}},
      scales:{x:{type:"linear",grid:{color:grid},ticks:{color:txt,maxTicksLimit:6,callback:v=>new Date(v).toLocaleDateString("fr-FR",{month:"short",year:"2-digit"})}},
        y:{beginAtZero:true,grid:{color:grid},ticks:{color:txt,callback:v=>v+" %"},title:{display:true,text:"Moyenne",color:txt}},
        y2:{position:"right",grid:{display:false},ticks:{color:txt,callback:v=>(v>0?"+":"")+v},title:{display:true,text:"Écart (zone grise)",color:txt}}}}});
  const P=allPolls().filter(p=>p.s[CMP.a]!=null&&p.s[CMP.b]!=null),ahead=P.filter(p=>p.s[CMP.a]>p.s[CMP.b]).length,g=gap.filter(x=>x.y!=null);
  const mx=g.reduce((m,x)=>Math.abs(x.y)>Math.abs(m.y)?x:m,g[0]||{y:0,x:0}),last=g[g.length-1];
  document.getElementById("cmp2txt").innerHTML=P.length?`<b>${esc(ERA.C[CMP.a].n)}</b> devance <b>${esc(ERA.C[CMP.b].n)}</b> dans <b>${ahead}</b> sondages sur ${P.length} où les deux sont testés. Écart le plus grand : ${mx.y>0?"+":""}${fmt(mx.y)} point${Math.abs(mx.y)>=2?"s":""} (${new Date(mx.x).toLocaleDateString("fr-FR",{month:"long",year:"numeric"})}). Dernier écart : ${last.y>0?"+":""}${fmt(last.y)}.`:"Ces deux candidats n’ont jamais été testés dans le même sondage.";
  /* 3. un institut face à la moyenne */
  const insts=[...new Set(allPolls().map(p=>p.inst))].sort(),si=document.getElementById("cmpI"),sk=document.getElementById("cmpK");
  if(!CMP.inst||!insts.includes(CMP.inst))CMP.inst=insts.includes("Ifop")?"Ifop":insts[0];if(!CMP.ck||!ERA.C[CMP.ck]||CMP.yk!==Y){CMP.yk=Y;CMP.ck=Object.keys(ERA._now).sort((a,b)=>(ERA._now[b]||0)-(ERA._now[a]||0))[0];}
  si.innerHTML="";insts.forEach(i=>si.add(new Option(i,i)));si.value=CMP.inst;sk.innerHTML="";keys.forEach(k=>sk.add(new Option(ERA.C[k].n,k)));sk.value=CMP.ck;
  si.onchange=()=>{CMP.inst=si.value;renderCompare();};sk.onchange=()=>{CMP.ck=sk.value;renderCompare();};
  const k=CMP.ck,ki=keysOf().indexOf(k),avgL=tr.days.map((d,i)=>({x:T0+d*DAY,y:tr.s[k][i]})).filter(p=>p.y!=null);
  const mine=allPolls().filter(p=>p.inst===CMP.inst&&p.s[k]!=null),others=allPolls().filter(p=>p.inst!==CMP.inst&&p.s[k]!=null);
  CH.cmp3=new Chart(document.getElementById("cmp3"),{type:"scatter",data:{datasets:[
    {label:"Moyenne tous instituts",data:avgL,showLine:true,borderColor:ERA.C[k].c,backgroundColor:ERA.C[k].c,borderWidth:2.5,pointRadius:0,tension:.3},
    {label:"Autres instituts",data:others.map(p=>({x:toD(p.d),y:p.s[k],i:p.inst})),backgroundColor:"rgba(148,163,184,.45)",pointRadius:2.5},
    {label:CMP.inst,data:mine.map(p=>({x:toD(p.d),y:p.s[k],i:p.inst})),backgroundColor:"#C2410C",borderColor:"#fff",borderWidth:1,pointRadius:5.5}]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"nearest",intersect:false},
      plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10}},tooltip:{callbacks:{title:it=>new Date(it[0].parsed.x).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"}),label:it=>`${it.raw.i||it.dataset.label} : ${fmt(it.parsed.y)} %`}}},
      scales:{x:{type:"linear",grid:{color:grid},ticks:{color:txt,maxTicksLimit:6,callback:v=>new Date(v).toLocaleDateString("fr-FR",{month:"short",year:"2-digit"})}},y:{grid:{color:grid},ticks:{color:txt,callback:v=>v+" %"}}}}});
  const diffs=mine.map(p=>{const a=avgAt(allPolls(),k,toD(p.d),ERA.live?30:21);return a==null?null:p.s[k]-a;}).filter(x=>x!=null),md=diffs.length?diffs.reduce((a,b)=>a+b,0)/diffs.length:null;
  document.getElementById("cmp3txt").innerHTML=mine.length?`${esc(CMP.inst)} a publié <b>${mine.length}</b> sondages avec ${esc(ERA.C[k].n)}. En moyenne, il le donne à <b>${md>0?"+":""}${fmt(Math.round(md*10)/10)} point${Math.abs(md)>=2?"s":""}</b> de la moyenne des autres instituts du moment.`:`${esc(CMP.inst)} n’a pas testé ce candidat.`;
  /* 4. popularité des présidents */
  const ps=["2017","2022","2027"].map(y=>{const w=RAW.pop[y].pres[1],s=popSets(w,"#000").avg;return {y,name:RAW.pop[y].pres[0],pts:w.months.map((m,i)=>({x:Math.round((toD(m+"-15")-toD(VOTE[y]))/30.4),y:s[i]})).filter(p=>p.y!=null)};});
  CH.cmp4=new Chart(document.getElementById("cmp4"),{type:"scatter",data:{datasets:ps.map(p=>({label:`${p.name} (${p.y==="2027"?"2025-26":p.y==="2022"?"2021-22":"2016-17"})`,data:p.pts,showLine:true,borderColor:ERAC[p.y],backgroundColor:ERAC[p.y],borderWidth:p.y==="2027"?3.5:2.2,pointRadius:3,tension:.25}))},
    options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"x",intersect:false},
      plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10}},tooltip:{callbacks:{title:it=>`${Math.abs(it[0].parsed.x)} mois avant le 1er tour`,label:it=>`${it.dataset.label} : ${fmt(it.parsed.y)} %`}}},
      scales:{x:{type:"linear",min:-13,max:0,grid:{color:grid},ticks:{color:txt,stepSize:1,callback:v=>v===0?"Vote":`M${v}`}},y:{beginAtZero:true,grid:{color:grid},ticks:{color:txt,callback:v=>v+" %"}}}}});
}
function allPollsFor27(){return RAW.p27;}
/* ================= Citations dans les médias ================= */
const TCOL={"TV":"#0EA5E9","Radio":"#F59E0B","Presse":"#64748B","Magazine":"#A855F7","En ligne":"#10B981","Autre":"#A3A3A3"};
const BLOCN={extreme_gauche:"Extrême gauche",gauche_radicale:"Gauche radicale",gauche:"Gauche",centre:"Centre",centre_droit:"Centre-droit",droite:"Droite",droite_souverainiste:"Droite souverainiste",extreme_droite:"Extrême droite"};
const BLOCC={extreme_gauche:"#9F1239",gauche_radicale:"#C8203E",gauche:"#E8679A",centre:"#D9A400",centre_droit:"#1E9CC4",droite:"#4A78D0",droite_souverainiste:"#5E7A8C",extreme_droite:"#2B3F9E"};
const NETN={x:"X",instagram:"Instagram",facebook:"Facebook",tiktok:"TikTok",linkedin:"LinkedIn",bluesky:"Bluesky",youtube:"YouTube",threads:"Threads"};
const NETC={x:"#111827",instagram:"#E1306C",facebook:"#1877F2",tiktok:"#14B8A6",linkedin:"#0A66C2",bluesky:"#60A5FA",youtube:"#DC2626",threads:"#6B7280"};
let CIT={per:"12m",met:0,sel:new Set(["Marine Le Pen","Jordan Bardella","Jean-Luc Mélenchon","Édouard Philippe","Bruno Retailleau","Raphaël Glucksmann"]),cand:"Jean-Luc Mélenchon",media:"BFMTV",bloc:"tous"};
const svCol=n=>BLOCC[(SV.c.find(c=>c.n===n)||{}).b]||"#888";
function renderCit(){
  killCharts(Object.keys(CH).filter(k=>k.startsWith("cit")||k.startsWith("pm")));
  const box=document.getElementById("citBox");
  if(!ERA.live){box.innerHTML=`<div class="block"><h2>Les candidats dans les médias</h2><p class="lede" style="margin:0">Les passages, les articles et les citations ne sont relevés que pour la campagne en cours : choisissez 2027 en haut de la page.</p></div>`;return;}
  const txt=cssVar("--muted"),grid=cssVar("--line"),ink=cssVar("--ink");
  box.innerHTML=`
  <div id="medBox"></div>
  <div class="block updater" id="tonBox"></div>
  <div class="block"><h2>Sur les réseaux sociaux des journalistes et des médias</h2><p class="lede" style="margin:0">Les cinq graphiques suivants comptent les publications de journalistes et de médias qui nomment chaque personnalité sur X, Instagram, Facebook, TikTok… Ce relevé s’arrête au <b>1er octobre 2026</b> : il n’est plus mis à jour, contrairement à ce qui précède.</p></div>
  <div class="block updater">
    <h2>1. Qui est le plus cité ?</h2>
    <p class="lede">Nombre de publications de journalistes et de médias politiques qui nomment chaque personnalité sur les réseaux sociaux. Choisissez la période, la mesure et le camp. Glissez le doigt sur une barre pour le détail.</p>
    <div class="chips" id="citPer"></div><div class="chips" id="citMet"></div><div class="chips" id="citBloc"></div>
    <p class="hint" id="citPerTxt"></p>
    <div class="bars-box" id="citRankBox"><canvas id="citRank" aria-label="Classement des citations"></canvas></div>
  </div>
  <div class="block">
    <h2>2. Semaine par semaine</h2>
    <p class="lede">Citations par les journalistes et médias, sur les 52 dernières semaines. Touchez des noms pour comparer jusqu’à 8 personnalités.</p>
    <div class="chips" id="citSel"></div>
    <div class="bars-box tall"><canvas id="citWeek" aria-label="Citations par semaine"></canvas></div>
  </div>
  <div class="block updater">
    <h2>3. Par type de média</h2>
    <p class="lede">Pour chaque personnalité, les six médias qui la citent le plus sur 12 mois, regroupés par type. Montre où elle est surtout reprise : à la télé, à la radio, dans la presse ou en ligne.</p>
    <div class="bars-box tall" id="citTypeBox"><canvas id="citType" aria-label="Citations par type de média"></canvas></div>
  </div>
  <div class="block updater">
    <h2>4. Une chaîne ou un journal</h2>
    <p class="lede">Choisissez un média : de qui parle-t-il le plus ? Seules les personnalités pour lesquelles ce média fait partie des six qui la citent le plus sont comptées.</p>
    <label for="citMedia">Média</label><select id="citMedia"></select>
    <p class="hint" id="citMediaTxt" style="margin:8px 0"></p>
    <div class="bars-box" id="citMediaBox"><canvas id="citMed" aria-label="Personnalités citées par ce média"></canvas></div>
  </div>
  <div class="block updater">
    <h2>5. Une personnalité en détail</h2>
    <label for="citCand">Personnalité</label><select id="citCand"></select>
    <div id="citCandTxt" class="hint" style="margin:8px 0"></div>
    <div class="small-chart"><canvas id="citCMed" aria-label="Médias qui la citent"></canvas></div>
    <h3 style="margin:14px 0 4px;font-size:1rem">Sur quels réseaux elle est citée</h3>
    <div class="small-chart" style="height:120px"><canvas id="citCNet" aria-label="Réseaux"></canvas></div>
  </div>
  <div class="block"><h2>Ce que mesurent ces chiffres</h2><p class="lede" style="margin:0">Une « citation » est une publication d’un compte de journaliste ou de média politique (sur X, Instagram, Facebook, TikTok, LinkedIn, Bluesky ou YouTube) qui nomme la personnalité, hors partages. C’est un indicateur de visibilité, pas de temps d’antenne : le temps de parole à la télévision et à la radio est relevé par l’Arcom, qui le publie chaque trimestre. Le relevé couvre 34 personnalités engagées ou pressenties ; les données s’arrêtent au 1er octobre 2026. Source : Saper Vedere, benchmark « Présidentielle 2027 ».</p></div>`;
  // --- 1. classement
  const perB=document.getElementById("citPer");Object.entries(SV.per).forEach(([k,v])=>{const b=el("button",{class:"chip","aria-pressed":String(k===CIT.per)},v.lib);b.onclick=()=>{CIT.per=k;renderCit();};perB.appendChild(b);});
  const metB=document.getElementById("citMet");["Publications","Auteurs différents","Engagement suscité"].forEach((l,i)=>{const b=el("button",{class:"chip","aria-pressed":String(i===CIT.met)},l);b.onclick=()=>{CIT.met=i;renderCit();};metB.appendChild(b);});
  const blB=document.getElementById("citBloc");[["tous","Tous les camps"],...Object.entries(BLOCN)].forEach(([k,l])=>{const b=el("button",{class:"chip","aria-pressed":String(k===CIT.bloc)},l);b.onclick=()=>{CIT.bloc=k;renderCit();};blB.appendChild(b);});
  document.getElementById("citPerTxt").textContent=`Période : ${SV.per[CIT.per].txt}${CIT.per==="tout"?" (citations mesurées depuis janvier 2024)":""}.`;
  const rows=SV.c.filter(c=>(CIT.bloc==="tous"||c.b===CIT.bloc)&&c.ci[CIT.per]).map(c=>({n:c.n,b:c.b,v:c.ci[CIT.per][CIT.met]||0,a:c.ci[CIT.per]})).sort((a,b)=>b.v-a.v).slice(0,20);
  document.getElementById("citRankBox").style.height=(rows.length*26+60)+"px";
  CH.citRank=new Chart(document.getElementById("citRank"),{type:"bar",data:{labels:rows.map(r=>r.n),datasets:[{label:["Publications","Auteurs","Engagement"][CIT.met],data:rows.map(r=>r.v),backgroundColor:rows.map(r=>BLOCC[r.b]),borderRadius:3}]},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
      plugins:{legend:{display:false},tooltip:{callbacks:{label:it=>{const r=rows[it.dataIndex];return [`${(+r.a[0]).toLocaleString("fr-FR")} publications`,`${(+r.a[1]).toLocaleString("fr-FR")} auteurs différents`,`${(+r.a[2]).toLocaleString("fr-FR")} j’aime, commentaires et partages`,BLOCN[r.b]];}}}},
      scales:{x:{grid:{color:grid},ticks:{color:txt,callback:v=>v>=1e6?(v/1e6).toLocaleString("fr-FR")+" M":v>=1e3?(v/1e3).toLocaleString("fr-FR")+" k":v}},y:{grid:{display:false},ticks:{color:ink,font:{size:11}}}}}});
  // --- 2. semaines
  const sb=document.getElementById("citSel");[...SV.c].sort((a,b)=>b.ci["12m"][0]-a.ci["12m"][0]).slice(0,20).forEach(c=>{const b=el("button",{class:"chip","aria-pressed":String(CIT.sel.has(c.n))},`<i style="background:${BLOCC[c.b]}"></i>${esc(c.n)}`);
    b.onclick=()=>{if(CIT.sel.has(c.n))CIT.sel.delete(c.n);else if(CIT.sel.size<8)CIT.sel.add(c.n);renderCit();};sb.appendChild(b);});
  const labs=SV.weeks.slice(-52).map(d=>new Date(d+"T12:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"short"}));
  const pal=["#2B3F9E","#6274C9","#C8203E","#1E9CC4","#4A78D0","#E8679A","#D9A400","#2E9E5B"];
  CH.citWeek=lineChart(document.getElementById("citWeek"),labs,[...CIT.sel].map((n,i)=>{const c=SV.c.find(x=>x.n===n);return {label:n,data:c.cw.slice(-52),borderColor:pal[i%8],backgroundColor:pal[i%8],borderWidth:2,pointRadius:0,tension:.25};}));
  CH.citWeek.options.scales.y.ticks.callback=v=>v;CH.citWeek.options.plugins.tooltip.callbacks.label=it=>`${it.dataset.label} : ${it.parsed.y} publications`;CH.citWeek.update("none");
  // --- 3. par type
  const top=[...SV.c].filter(c=>c.med.length>=3).sort((a,b)=>b.ci["12m"][0]-a.ci["12m"][0]).slice(0,16),TY=["TV","Radio","Presse","Magazine","En ligne","Autre"];
  document.getElementById("citTypeBox").style.height=(top.length*28+80)+"px";
  CH.citType=new Chart(document.getElementById("citType"),{type:"bar",data:{labels:top.map(c=>c.n),datasets:TY.map(t=>({label:t,data:top.map(c=>c.med.filter(m=>(MTYPE[m[0]]||"Autre")===t).reduce((s,m)=>s+m[2],0)),backgroundColor:TCOL[t],borderRadius:2}))},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
      plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10}},tooltip:{filter:it=>it.parsed.x>0,callbacks:{label:it=>{const c=top[it.dataIndex];return `${it.dataset.label} : ${it.parsed.x} (${c.med.filter(m=>(MTYPE[m[0]]||"Autre")===it.dataset.label).map(m=>m[0]).join(", ")})`;}}}},
      scales:{x:{stacked:true,grid:{color:grid},ticks:{color:txt}},y:{stacked:true,grid:{display:false},ticks:{color:ink,font:{size:11}}}}}});
  // --- 4. par média
  const counts={};SV.c.forEach(c=>c.med.forEach(m=>{counts[m[0]]=(counts[m[0]]||0)+1;}));
  const medias=Object.keys(counts).filter(m=>counts[m]>=2).sort((a,b)=>counts[b]-counts[a]),sm=document.getElementById("citMedia");
  if(!medias.includes(CIT.media))CIT.media=medias[0];medias.forEach(m=>sm.add(new Option(`${m} (${MTYPE[m]||"autre"})`,m)));sm.value=CIT.media;sm.onchange=()=>{CIT.media=sm.value;renderCit();};
  const mr=SV.c.map(c=>{const f=c.med.find(m=>m[0]===CIT.media);return f?{n:c.n,b:c.b,v:f[2]}:null;}).filter(Boolean).sort((a,b)=>b.v-a.v);
  document.getElementById("citMediaTxt").innerHTML=`<b>${esc(CIT.media)}</b> · ${MTYPE[CIT.media]||"autre"} · propriétaire : ${esc(MOWN[CIT.media]||"non renseigné")}. Il fait partie des six médias qui citent le plus <b>${mr.length}</b> personnalité${mr.length>1?"s":""}.`;
  document.getElementById("citMediaBox").style.height=(mr.length*26+60)+"px";
  CH.citMed=new Chart(document.getElementById("citMed"),{type:"bar",data:{labels:mr.map(r=>r.n),datasets:[{label:"Publications sur 12 mois",data:mr.map(r=>r.v),backgroundColor:mr.map(r=>BLOCC[r.b]),borderRadius:3}]},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},plugins:{legend:{display:false},tooltip:{callbacks:{label:it=>`${it.parsed.x} publications · ${BLOCN[mr[it.dataIndex].b]}`}}},
      scales:{x:{grid:{color:grid},ticks:{color:txt}},y:{grid:{display:false},ticks:{color:ink,font:{size:11}}}}}});
  renderTonalite();renderMedias();
  // --- 5. une personnalité
  const sc=document.getElementById("citCand");[...SV.c].sort((a,b)=>b.ci["12m"][0]-a.ci["12m"][0]).forEach(c=>sc.add(new Option(c.n,c.n)));sc.value=CIT.cand;sc.onchange=()=>{CIT.cand=sc.value;renderCit();};
  const c=SV.c.find(x=>x.n===CIT.cand),y=c.ci["12m"],m30=c.ci["30j"]||[0,0,0],rank=[...SV.c].sort((a,b)=>b.ci["12m"][0]-a.ci["12m"][0]).findIndex(x=>x.n===c.n)+1;
  document.getElementById("citCandTxt").innerHTML=`<b>${rank}<sup>e</sup></b> sur ${SV.c.length} sur 12 mois : <b>${y[0].toLocaleString("fr-FR")}</b> publications de ${y[1]} journalistes et médias différents (${m30[0].toLocaleString("fr-FR")} sur les 30 derniers jours).${c.jour.length?` Journalistes qui la citent le plus : ${c.jour.slice(0,3).map(j=>`${esc(j[0])} (${j[2]})`).join(", ")}.`:""}`;
  CH.citCMed=new Chart(document.getElementById("citCMed"),{type:"bar",data:{labels:c.med.map(m=>m[0]),datasets:[{label:"Publications sur 12 mois",data:c.med.map(m=>m[2]),backgroundColor:c.med.map(m=>TCOL[MTYPE[m[0]]||"Autre"]),borderRadius:3}]},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},plugins:{legend:{display:false},tooltip:{callbacks:{label:it=>{const m=c.med[it.dataIndex][0];return [`${it.parsed.x} publications`,`${MTYPE[m]||"Autre"} · ${MOWN[m]||"propriétaire non renseigné"}`];}}}},
      scales:{x:{grid:{color:grid},ticks:{color:txt}},y:{grid:{display:false},ticks:{color:ink}}}}});
  const nets=c.cir&&c.cir["12m"]?c.cir["12m"]:{},nk=Object.keys(nets);
  CH.citCNet=new Chart(document.getElementById("citCNet"),{type:"bar",data:{labels:["Réseaux"],datasets:nk.map(k=>({label:NETN[k]||k,data:[nets[k]],backgroundColor:NETC[k]||"#888"}))},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10}},tooltip:{callbacks:{label:it=>`${it.dataset.label} : ${it.parsed.x} publications`}}},
      scales:{x:{stacked:true,display:false},y:{stacked:true,display:false}}}});
}
/* ---- présence dans les médias : passages et articles (fichiers data/medias/, lus à l'ouverture de l'onglet) ---- */
const GRISM="#8490A3";
let MED={index:null,fiches:{},cle:null,type:"invité",ton:"tous",media:"",nP:8,nA:12,mes:"articles_30j",sel:null,erreur:false};
const medCol=cle=>{const f=FICHES.find(x=>x.p===cle),c=f&&f.cand.find(x=>x[0]==="2027");return (c&&C27[c[1]]&&C27[c[1]].c)||"#6274C9";};
async function lireMedias(f){const r=await fetch(`data/medias/${f}.json`,{cache:"no-cache"});if(!r.ok)throw new Error("HTTP "+r.status);return r.json();}
const plur=(n,m)=>`${n.toLocaleString("fr-FR")} ${m}${n>1?"s":""}`;
async function renderMedias(){
  let box=document.getElementById("medBox");if(!box||TAB!=="citations")return;
  if(!MED.index){
    box.innerHTML=`<div class="block"><h2>Un candidat dans les médias</h2><p class="lede" style="margin:0">Chargement des passages et des articles…</p></div>`;
    try{MED.index=await lireMedias("index");}catch(e){box=document.getElementById("medBox");if(box)box.innerHTML=`<div class="block"><h2>Un candidat dans les médias</h2><p class="lede" style="margin:0">Les passages et les articles n’ont pas pu être chargés. Rechargez la page pour réessayer.</p></div>`;return;}
    box=document.getElementById("medBox");if(!box||TAB!=="citations")return;
  }
  const I=MED.index,parArt=[...I.candidats].sort((a,b)=>b.articles_30j-a.articles_30j);
  if(!MED.cle)MED.cle=parArt[0].cle;if(!MED.sel)MED.sel=new Set(parArt.slice(0,5).map(c=>c.cle));
  box.innerHTML=`
  <div class="block updater">
    <h2>Un candidat dans les médias</h2>
    <p class="lede">Ses passages à la télévision, à la radio et en podcast, et les articles de presse dont le titre le nomme. Mis à jour chaque jour (relevé au ${frDate(I.fin)}).</p>
    <label for="pmSel">Candidat</label><select id="pmSel">${[...I.candidats].sort((a,b)=>a.nom.localeCompare(b.nom,"fr")).map(c=>`<option value="${esc(c.cle)}">${esc(c.nom)}</option>`).join("")}</select>
    <div id="pmFiche"></div>
  </div>
  <div class="block updater">
    <h2>Qui occupe le plus les médias ?</h2>
    <p class="lede">Choisissez la mesure. Glissez le doigt sur une barre pour voir les deux chiffres.</p>
    <div class="chips" id="pmMes"></div>
    <div class="bars-box" style="height:${I.candidats.length*24+50}px"><canvas id="pmRank" aria-label="Classement des candidats dans les médias"></canvas></div>
    <h3 class="pm-h">Articles par semaine</h3>
    <p class="hint" style="margin:0 0 8px">Touchez des noms pour comparer jusqu’à 8 candidats. Seules les semaines complètes sont tracées.</p>
    <div class="chips" id="pmChips"></div>
    <div class="bars-box"><canvas id="pmWeek" aria-label="Articles par semaine et par candidat"></canvas></div>
    <p class="hint">Comment c’est relevé : les articles viennent du projet GDELT, qui lit la presse en ligne en français tous les quarts d’heure (France, mais aussi Belgique, Suisse, Québec, Afrique), complété par les flux des journaux ; ils sont comptés depuis le ${frDate(I.debut)}, et une dépêche reprise sous le même titre ne compte qu’une fois. Les passages viennent des podcasts des émissions et des titres de presse du type « sur RTL, X affirme… » : une interview sans podcast ni article à ce titre peut donc manquer, le tri entre interviews et émissions à son sujet est automatique, et l’historique de ces dernières est incomplet. Ce n’est pas un temps de parole : celui-ci est relevé par l’Arcom, et l’INA mesure de son côté le temps de citation des candidats à l’antenne (<a href="https://data.ina.fr/cles-lecture/presidentielle-2027" target="_blank" rel="noopener">baromètre de l’INA</a>).</p>
  </div>`;
  const sel=document.getElementById("pmSel");sel.value=MED.cle;sel.onchange=()=>{Object.assign(MED,{cle:sel.value,nP:8,nA:12,media:"",ton:"tous"});ficheMedias();};
  ficheMedias();comparerMedias();
}
function comparerMedias(){
  const I=MED.index,txt=cssVar("--muted"),grid=cssVar("--line"),ink=cssVar("--ink"),MES=[["articles_30j","Articles sur 30 jours"],["invite_12m","Interviews sur 12 mois"]];
  killCharts(["pmRank","pmWeek"]);
  const mb=document.getElementById("pmMes");mb.innerHTML="";MES.forEach(([k,l])=>{const b=el("button",{class:"chip","aria-pressed":String(k===MED.mes)},l);b.onclick=()=>{MED.mes=k;comparerMedias();};mb.appendChild(b);});
  const L=[...I.candidats].sort((a,b)=>b[MED.mes]-a[MED.mes]||b.articles_30j-a.articles_30j);
  CH.pmRank=new Chart(document.getElementById("pmRank"),{type:"bar",data:{labels:L.map(c=>c.nom),datasets:[{label:MES.find(m=>m[0]===MED.mes)[1],data:L.map(c=>c[MED.mes]),backgroundColor:L.map(c=>medCol(c.cle)),borderRadius:4,maxBarThickness:18}]},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
      onClick:(e,els)=>{if(els.length){const s=document.getElementById("pmSel");s.value=L[els[0].index].cle;s.onchange();}},
      plugins:{legend:{display:false},tooltip:{callbacks:{label:it=>{const c=L[it.dataIndex];return [`${plur(c.articles_30j,"article")} sur 30 jours`,`${plur(c.invite_12m,"interview")} sur 12 mois, dont ${c.invite_30j} sur 30 jours`];}}}},
      scales:{x:{beginAtZero:true,grid:{color:grid},ticks:{color:txt,precision:0,callback:v=>v.toLocaleString("fr-FR")}},y:{grid:{display:false},ticks:{color:ink,autoSkip:false,font:{size:11}}}}}});
  const cb=document.getElementById("pmChips");cb.innerHTML="";[...I.candidats].sort((a,b)=>b.articles_30j-a.articles_30j).forEach(c=>{const b=el("button",{class:"chip","aria-pressed":String(MED.sel.has(c.cle))},`<i style="background:${medCol(c.cle)}"></i>${esc(c.nom)}`);
    b.onclick=()=>{if(MED.sel.has(c.cle))MED.sel.delete(c.cle);else if(MED.sel.size<8)MED.sel.add(c.cle);comparerMedias();};cb.appendChild(b);});
  const nb=I.semaines.filter(s=>Date.parse(I.fin)-Date.parse(s)>=6*864e5).length,labs=I.semaines.slice(0,nb).map(d=>new Date(d+"T12:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"short"}));
  CH.pmWeek=lineChart(document.getElementById("pmWeek"),labs,I.candidats.filter(c=>MED.sel.has(c.cle)).map(c=>({label:c.nom,data:c.articles_semaine.slice(0,nb),borderColor:medCol(c.cle),backgroundColor:medCol(c.cle),borderWidth:2,pointRadius:0,tension:.25})));
  const o=CH.pmWeek.options;o.scales.y.beginAtZero=true;o.scales.y.ticks.callback=v=>v;o.plugins.tooltip.callbacks.title=its=>`Semaine du ${its[0].label}`;o.plugins.tooltip.callbacks.label=it=>`${it.dataset.label} : ${plur(it.parsed.y,"article")}`;CH.pmWeek.update("none");
}
async function ficheMedias(){
  const cle=MED.cle,I=MED.index,c=I.candidats.find(x=>x.cle===cle);let z=document.getElementById("pmFiche");
  if(!MED.fiches[cle]){
    z.innerHTML=`<p class="hint">Chargement…</p>`;killCharts(["pmPass","pmArt"]);
    try{MED.fiches[cle]=await lireMedias(cle);}catch(e){z=document.getElementById("pmFiche");if(z)z.innerHTML=`<p class="hint">Les données de ${esc(c.nom)} n’ont pas pu être chargées.</p>`;return;}
    z=document.getElementById("pmFiche");if(!z||MED.cle!==cle)return;
  }
  const F=MED.fiches[cle],P=F.passages,A=F.articles,inv=P.filter(x=>x[5]==="invité"),suj=P.filter(x=>x[5]!=="invité");
  const txt=cssVar("--muted"),grid=cssVar("--line"),k=(n,l)=>`<div><b>${n.toLocaleString("fr-FR")}</b><small>${l}</small></div>`;
  killCharts(["pmPass","pmArt"]);
  z.innerHTML=`<div class="pm-k">${k(c.invite_30j,`interview${c.invite_30j>1?"s":""} sur 30 jours`)}${k(c.invite_12m,`interview${c.invite_12m>1?"s":""} sur 12 mois`)}${k(c.articles_30j,`article${c.articles_30j>1?"s":""} sur 30 jours`)}${k(c.articles,`article${c.articles>1?"s":""} depuis le ${new Date(I.debut+"T12:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"long"}).replace(/^1 /,"1er ")}`)}</div>
    <h3 class="pm-h">Ses interviews télé, radio et podcast, mois par mois</h3>
    <div class="small-chart" style="height:220px"><canvas id="pmPass" aria-label="Interviews par mois"></canvas></div>
    <p class="hint">Avant septembre 2026, seuls les podcasts des émissions sont lus ; depuis, les titres de presse les complètent (TF1, France 2, LCI…). Les mois plus anciens sont donc un peu sous-estimés.</p>
    <div class="chips" id="pmType" style="margin-top:12px"></div><ul class="pm-l" id="pmPl"></ul>
    <h3 class="pm-h">Les articles, semaine par semaine</h3>
    <div class="small-chart"><canvas id="pmArt" aria-label="Articles par semaine selon leur ton"></canvas></div>
    <div class="chips" id="pmTon" style="margin-top:12px"></div>
    <label for="pmMedia">Journal ou site</label><select id="pmMedia"></select><ul class="pm-l" id="pmAl"></ul>`;
  // passages par mois, sur les 24 derniers mois
  const mois=[];{const d=new Date(I.fin.slice(0,7)+"-15T12:00:00");for(let i=23;i>=0;i--){const m=new Date(d);m.setMonth(d.getMonth()-i);mois.push(`${m.getFullYear()}-${String(m.getMonth()+1).padStart(2,"0")}`);}}
  const parMois=l=>{const n={};l.forEach(x=>{const m=x[0].slice(0,7);n[m]=(n[m]||0)+1;});return mois.map(m=>n[m]||0);};
  const barres=(id,labels,datasets,unite)=>new Chart(document.getElementById(id),{type:"bar",data:{labels,datasets:datasets.map(d=>({borderColor:cssVar("--surface"),borderWidth:{top:1},borderRadius:3,maxBarThickness:22,...d}))},
    options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},plugins:{legend:{display:!!unite,position:"bottom",labels:{color:txt,boxWidth:10}},tooltip:{filter:it=>it.parsed.y>0,callbacks:{label:it=>`${it.dataset.label} : ${it.parsed.y}`,footer:its=>its.length&&unite?`Total : ${its.reduce((s,i)=>s+i.parsed.y,0)} ${unite}`:""}}},
      scales:{x:{stacked:true,grid:{display:false},ticks:{color:txt,maxTicksLimit:8}},y:{stacked:true,beginAtZero:true,grid:{color:grid},ticks:{color:txt,precision:0}}}}});
  CH.pmPass=barres("pmPass",mois.map(monthLab),[{label:"Interviews",data:parMois(inv),backgroundColor:cssVar("--accent")}]);
  // articles par semaine selon leur ton
  const sens=a=>a[4]==null?"inconnu":a[4]<=-2?"négatif":a[4]>=2?"positif":"neutre",iSem=d=>{let i=I.semaines.length-1;while(i>0&&I.semaines[i]>d)i--;return i;};
  const parSem=s=>{const n=I.semaines.map(()=>0);A.forEach(a=>{if(sens(a)===s)n[iSem(a[0])]++;});return n;};
  const TONS=[["positif","Ton positif",cssVar("--up")],["neutre","Ton neutre",GRISM],["négatif","Ton négatif",cssVar("--down")],["inconnu","Ton non mesuré",cssVar("--line")]].filter(([s])=>A.some(a=>sens(a)===s));
  CH.pmArt=barres("pmArt",I.semaines.map(d=>new Date(d+"T12:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"short"})),TONS.map(([s,l,co])=>({label:l,data:parSem(s),backgroundColor:co})),"articles");
  CH.pmArt.options.plugins.tooltip.callbacks.title=its=>its.length?`Semaine du ${its[0].label}${its[0].dataIndex===I.semaines.length-1&&Date.parse(I.fin)-Date.parse(I.semaines[I.semaines.length-1])<6*864e5?" (en cours)":""}`:"";
  // listes
  const plus=(ul,reste,fn)=>{if(reste<=0)return;const li=el("li",{class:"pm-plus"}),b=el("button",{class:"chip",type:"button"},`Voir plus (${reste.toLocaleString("fr-FR")})`);b.onclick=fn;li.appendChild(b);ul.appendChild(li);};
  const lien=(u,t)=>/^https?:/.test(u||"")?`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`:esc(t);
  function listeP(){
    if(!inv.length&&MED.type==="invité"&&suj.length)MED.type="sujet";
    const tb=document.getElementById("pmType");tb.innerHTML="";[["invité",`Interviews (${inv.length})`],["sujet",`Émissions à son sujet (${suj.length})`]].forEach(([t,l])=>{const b=el("button",{class:"chip",type:"button","aria-pressed":String(t===MED.type)},l);b.onclick=()=>{MED.type=t;MED.nP=8;listeP();};tb.appendChild(b);});
    const L=MED.type==="invité"?inv:suj,ul=document.getElementById("pmPl");
    ul.innerHTML=L.slice(0,MED.nP).map(x=>`<li>${lien(x[4],x[3])}<small>${frDate(x[0])}${x[2]?` · <b>${esc(x[2])}</b>`:""}${x[1]&&x[1]!==x[2]?` · ${esc(x[1])}`:""}</small></li>`).join("")||"<li>Aucun passage relevé.</li>";
    plus(ul,L.length-MED.nP,()=>{MED.nP+=20;listeP();});
  }
  const nbM={};A.forEach(a=>[a[2],...a[5]].forEach(m=>{nbM[m]=(nbM[m]||0)+1;}));
  const sm=document.getElementById("pmMedia");sm.add(new Option(`Tous (${Object.keys(nbM).length})`,""));Object.keys(nbM).sort((a,b)=>nbM[b]-nbM[a]||a.localeCompare(b)).forEach(m=>sm.add(new Option(`${m} (${nbM[m]})`,m)));sm.value=nbM[MED.media]?MED.media:"";sm.onchange=()=>{MED.media=sm.value;MED.nA=12;listeA();};
  function listeA(){
    const tb=document.getElementById("pmTon");tb.innerHTML="";[["tous","Tous"],["positif","Ton positif"],["neutre","Ton neutre"],["négatif","Ton négatif"]].forEach(([t,l])=>{const n=t==="tous"?A.length:A.filter(a=>sens(a)===t).length,b=el("button",{class:"chip",type:"button","aria-pressed":String(t===MED.ton)},`${l} (${n.toLocaleString("fr-FR")})`);b.onclick=()=>{MED.ton=t;MED.nA=12;listeA();};tb.appendChild(b);});
    const L=A.filter(a=>(MED.ton==="tous"||sens(a)===MED.ton)&&(!MED.media||a[2]===MED.media||a[5].includes(MED.media))),ul=document.getElementById("pmAl");
    ul.innerHTML=L.slice(0,MED.nA).map(a=>`<li class="${{positif:"pm-pos","négatif":"pm-neg"}[sens(a)]||""}">${lien(a[3],a[1])}<small>${frDate(a[0])} · <b>${esc(a[2])}</b>${a[4]==null?"":` · ton ${a[4]>0?"+":""}${fmt(a[4])}`}${a[5].length?` · aussi dans ${a[5].slice(0,3).map(esc).join(", ")}${a[5].length>3?` et ${a[5].length-3} autre${a[5].length>4?"s":""}`:""}`:""}</small></li>`).join("")||"<li>Aucun article pour ce choix.</li>";
    plus(ul,L.length-MED.nA,()=>{MED.nA+=30;listeA();});
  }
  listeP();listeA();
}
/* ---- tonalité de la presse (GDELT) ---- */
let TONCUR=null;
function renderTonalite(){
  const box=document.getElementById("tonBox");if(!box)return;
  const T=TONALITE.filter(t=>t.n>=5);
  if(!T.length){box.innerHTML=`<h2>Positif ou négatif ?</h2><p class="lede" style="margin:0">La tonalité des articles n’est pas encore chargée : elle arrive avec la mise à jour quotidienne.</p>`;return;}
  const solde=t=>(t.pos-t.neg)/t.n*100,L=[...T].sort((a,b)=>solde(b)-solde(a));
  if(!TONCUR||!T.some(t=>t.nom===TONCUR))TONCUR=[...T].sort((a,b)=>b.n-a.n)[0].nom;
  const p=x=>Math.round(x*1000)/10,deb=T[0].debut,fin=T[0].fin;
  box.innerHTML=`<h2>Positif ou négatif ? Le ton de la presse</h2>
    <p class="lede">Pour chaque personnalité, les articles de presse en français des 30 derniers jours dont le titre la nomme (du ${frDate(deb)} au ${frDate(fin)}), classés selon leur ton : plutôt favorable, neutre ou plutôt défavorable. Classement du plus favorable au plus défavorable (part d’articles positifs moins part d’articles négatifs). Glissez le doigt sur une barre pour les chiffres.</p>
    <div class="bars-box" style="height:${L.length*26+90}px"><canvas id="tonChart" aria-label="Tonalité des articles par personnalité"></canvas></div>
    <p class="hint">Comment c’est mesuré : le projet GDELT lit chaque jour la presse en ligne mondiale et note le ton de chaque article d’après ses mots positifs et négatifs (en général entre −10 et +10). Ici, un article est « négatif » à −2 ou moins, « positif » à +2 ou plus. C’est le ton de l’article entier, pas un avis sur la personne : un article qui la cite à propos d’un drame ou d’une polémique est négatif même s’il ne la critique pas. La presse étant en moyenne plutôt négative, comparez surtout les personnalités entre elles. Mis à jour chaque jour.</p>
    <label for="tonSel">Voir les articles sur</label><select id="tonSel">${[...T].sort((a,b)=>a.nom.localeCompare(b.nom,"fr")).map(t=>`<option>${esc(t.nom)}</option>`).join("")}</select>
    <p class="hint" id="tonTxt" style="margin:8px 0 0"></p><div class="tex" id="tonEx"></div>`;
  const sel=document.getElementById("tonSel");sel.value=TONCUR;sel.onchange=()=>{TONCUR=sel.value;exemples();};
  function exemples(){
    const t=T.find(x=>x.nom===TONCUR),neg=t.ex.filter(e=>e.sens==="négatif"),pos=t.ex.filter(e=>e.sens==="positif");
    document.getElementById("tonTxt").innerHTML=`<b>${esc(t.nom)}</b> : ${t.n.toLocaleString("fr-FR")} articles, dont ${fmt(p(t.pos/t.n))} % positifs, ${fmt(p(t.neu/t.n))} % neutres et ${fmt(p(t.neg/t.n))} % négatifs ; ton moyen ${t.ton>0?"+":""}${fmt(t.ton)}. Exemples parmi les articles les plus marqués :`;
    const li=e=>`<li>${e.lien?`<a href="${esc(e.lien)}" target="_blank" rel="noopener">${esc(e.titre)}</a>`:esc(e.titre)}<small>${esc(e.media)} · ton ${e.ton>0?"+":""}${fmt(e.ton)}</small></li>`;
    document.getElementById("tonEx").innerHTML=`<div class="tneg"><h3>Plutôt négatifs</h3><ul>${neg.map(li).join("")||'<li>Aucun article nettement négatif.</li>'}</ul></div><div class="tpos"><h3>Plutôt positifs</h3><ul>${pos.map(li).join("")||'<li>Aucun article nettement positif.</li>'}</ul></div>`;
  }
  exemples();
  const txt=cssVar("--muted"),grid=cssVar("--line"),ink=cssVar("--ink");
  CH.citTon=new Chart(document.getElementById("tonChart"),{type:"bar",data:{labels:L.map(t=>t.nom),datasets:[
      {label:"Positifs",data:L.map(t=>p(t.pos/t.n)),backgroundColor:cssVar("--up")},
      {label:"Neutres",data:L.map(t=>p(t.neu/t.n)),backgroundColor:"#A3ACB9"},
      {label:"Négatifs",data:L.map(t=>p(t.neg/t.n)),backgroundColor:cssVar("--down")}]},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
      onClick:(e,els)=>{if(els.length){TONCUR=L[els[0].index].nom;sel.value=TONCUR;exemples();}},
      plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10}},tooltip:{callbacks:{label:it=>`${it.dataset.label} : ${fmt(it.parsed.x)} %`,
        footer:its=>{const t=L[its[0].dataIndex];return `${t.n.toLocaleString("fr-FR")} articles · ton moyen ${t.ton>0?"+":""}${fmt(t.ton)}`;}}}},
      scales:{x:{stacked:true,max:100,grid:{color:grid},ticks:{color:txt,callback:v=>v+" %"}},y:{stacked:true,grid:{display:false},ticks:{color:ink,font:{size:11}}}}}});
}
/* ================= Popularité ================= */
function lineChart(canvas,labels,sets,yTitle){
  const txt=cssVar("--muted"),grid=cssVar("--line");
  return new Chart(canvas,{type:"line",data:{labels,datasets:sets},
    options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
      plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10,font:{size:11}}},
        tooltip:{itemSort:(a,b)=>b.parsed.y-a.parsed.y,callbacks:{label:it=>it.parsed.y==null?null:`${it.dataset.label} : ${fmt(it.parsed.y)} %`}}},
      scales:{x:{ticks:{color:txt,maxTicksLimit:7},grid:{color:grid}},y:{ticks:{color:txt,callback:v=>v+" %"},grid:{color:grid},title:{display:!!yTitle,text:yTitle||"",color:txt}}}}});
}
const monthLab=m=>new Date(m+"-15T12:00:00").toLocaleDateString("fr-FR",{month:"short",year:"2-digit"});
const PALS=["#94A3B8","#A3A3A3","#B6A58F","#8FA9B6","#A79BC0","#9DB59A","#C0A1A1","#A6B0BF","#BDB08F","#9AB0C0"];
function popSets(w,main){
  const names=Object.keys(w.series),avg=w.months.map((_,i)=>{const v=names.map(n=>w.series[n][i]).filter(x=>x!=null);return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length*10)/10:null;});
  const sets=names.map((n,j)=>({label:n,data:w.series[n],borderColor:PALS[j%PALS.length],backgroundColor:PALS[j%PALS.length],borderWidth:1.2,pointRadius:1.5,spanGaps:true,tension:.2}));
  sets.unshift({label:"Moyenne",data:avg,borderColor:main,backgroundColor:main,borderWidth:3.5,pointRadius:2.5,spanGaps:true,tension:.2});
  return {sets,avg};
}
function renderPop(){
  killCharts(Object.keys(CH).filter(k=>k.startsWith("pop")));
  const box=document.getElementById("popBlocks");box.innerHTML="";const P=RAW.pop[Y];
  const block=(title,lede)=>{const b=el("div",{class:"block"},`<h2>${title}</h2><p class="lede">${lede}</p>`);box.appendChild(b);return b;};
  const pres=P.pres[1],ps=popSets(pres,"#B8860B"),first=ps.avg.find(x=>x!=null),last=[...ps.avg].reverse().find(x=>x!=null);
  const b1=block(`${P.pres[0]}, président de la République`,`Moyenne de ${fmt(last)} % d’opinions positives en ${monthLab(pres.months[pres.months.length-1])}, contre ${fmt(first)} % un an plus tôt (${last-first>0?"+":""}${fmt(Math.round((last-first)*10)/10)} points).`);
  const c1=el("div",{class:"bars-box tall"},"<canvas></canvas>");b1.appendChild(c1);CH.pop1=lineChart(c1.querySelector("canvas"),pres.months.map(monthLab),ps.sets);
  // Premiers ministres
  const months=[...new Set(P.pm.flatMap(x=>x[1].months))].sort();
  const pmSets=P.pm.map(([n,w],i)=>{const s=popSets(w,"#000");return {label:n,data:months.map(m=>{const j=w.months.indexOf(m);return j<0?null:s.avg[j];}),borderColor:["#0F766E","#7C3AED"][i],backgroundColor:["#0F766E","#7C3AED"][i],borderWidth:3,pointRadius:2.5,spanGaps:false,tension:.2};});
  const b2=block(P.pm.length>1?"Les Premiers ministres":`${P.pm[0][0]}, Premier ministre`,"Moyenne de tous les instituts, mois par mois."+(P.pm.length>1?" Manuel Valls quitte Matignon en décembre 2016 pour se présenter à la primaire, Bernard Cazeneuve lui succède.":""));
  const c2=el("div",{class:"small-chart"},"<canvas></canvas>");b2.appendChild(c2);CH.pop2=lineChart(c2.querySelector("canvas"),months.map(monthLab),pmSets);
  if(P.cand){
    const ms=[...new Set(Object.values(P.cand).flatMap(o=>Object.keys(o)))].sort(),last=ms[ms.length-1],prev=ms[ms.length-2];
    const moisLong=m=>{const t=new Date(m+"-15T12:00:00").toLocaleDateString("fr-FR",{month:"long",year:"numeric"});return t.charAt(0).toUpperCase()+t.slice(1);};
    const keys=Object.keys(P.cand).filter(k=>P.cand[k][last]!=null).sort((a,b)=>P.cand[b][last]-P.cand[a][last]);
    const b3=block("Les personnalités candidates ou candidates possibles",esc(PARAM.popularite_source||"Part de « bonnes opinions » dans le baromètre mensuel Ifop-Fiducial pour Paris Match et Sud Radio.")+(PARAM.popularite_commentaire?" "+esc(PARAM.popularite_commentaire):""));
    const c3=el("div",{class:"bars-box"},"<canvas></canvas>");b3.appendChild(c3);
    CH.pop3=new Chart(c3.querySelector("canvas"),{type:"bar",data:{labels:keys.map(k=>POPN[k]||k),datasets:[
      {label:moisLong(last),data:keys.map(k=>P.cand[k][last]),backgroundColor:keys.map(k=>POPC[k]||"#888"),borderRadius:3},
      {label:prev?moisLong(prev):"",data:keys.map(k=>prev?P.cand[k][prev]??null:null),backgroundColor:cssVar("--line"),borderRadius:3}]},
      options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
        plugins:{legend:{position:"bottom",labels:{color:cssVar("--muted"),boxWidth:10}},tooltip:{callbacks:{label:it=>`${it.dataset.label} : ${it.parsed.x} %`,afterBody:it=>{const k=keys[it[0].dataIndex],a=P.cand[k][last],b=prev?P.cand[k][prev]:null;return b==null?"":`Évolution : ${a-b>0?"+":""}${a-b} points`;}}}},
        scales:{x:{min:0,max:60,ticks:{color:cssVar("--muted"),callback:v=>v+" %"},grid:{color:cssVar("--line")}},y:{ticks:{color:cssVar("--ink"),font:{size:11}},grid:{display:false}}}}});
    c3.style.height=(keys.length*34+70)+"px";
    const b4=block(`Leur évolution depuis ${moisLong(ms[0]).toLowerCase()}`,"Touchez un nom dans la légende pour l’afficher ou le masquer. Glissez le doigt sur le graphique pour lire chaque mois.");
    const c4=el("div",{class:"bars-box tall"},"<canvas></canvas>");b4.appendChild(c4);
    const show=new Set(["rn","bardella","philippe","melenchon","glucksmann","retailleau","macron"]);
    CH.pop4=lineChart(c4.querySelector("canvas"),ms.map(monthLab),keys.map(k=>({label:POPN[k]||k,data:ms.map(m=>P.cand[k][m]??null),borderColor:POPC[k]||"#888",backgroundColor:POPC[k]||"#888",borderWidth:2.2,pointRadius:2,spanGaps:true,tension:.25,hidden:!show.has(k)})));
  }
}
/* ================= Instituts ================= */
function renderInst(){
  document.getElementById("instNote").textContent=`Aucun institut ne revendique de couleur politique, et tous sont contrôlés par la Commission des sondages. Voici, pour ${Y}, qui les possédait, qui leur commandait des sondages, les liens documentés avec des milliardaires ou des responsables politiques, et l’écart mesuré dans leurs chiffres.`;
  const box=document.getElementById("instcards");box.innerHTML="";
  const P=allPolls(),ref=ERA._now,cols=keysOf().filter(k=>ref[k]!=null).sort((a,b)=>ref[b]-ref[a]).slice(0,4);
  const from=ERA.live?toD("2026-07-08"):T0;
  ERA.inst.forEach(i=>{
    const mine=P.filter(p=>p.inst===i.k&&toD(p.d)>=from);let he="<dd>Pas de sondage d’intentions de vote sur la période.</dd>";
    if(mine.length){he=`<div class="he">${cols.map(k=>{const a=mine.filter(p=>p.s[k]!=null).map(p=>p.s[k]-(avgAt(P,k,toD(p.d),ERA.live?30:21)??p.s[k]));if(!a.length)return"";const v=Math.round(a.reduce((x,y)=>x+y,0)/a.length*10)/10;return `<span>${esc(nameOf(k))} ${v>0?"+":""}${fmt(v)}</span>`;}).join("")}</div><dd style="font-size:.8rem;color:var(--muted)">sur ${mine.length} sondage${mine.length>1?"s":""}</dd>`;}
    box.appendChild(el("article",{class:"card"},`<h3>${i.n}</h3><div>${i.tags.map(t=>`<span class="tag ${i.bill?"bill":""}">${t}</span>`).join(" ")}</div>
      <dl><dt>Propriétaire en ${Y}</dt><dd>${i.own}</dd><dt>Dirigeants</dt><dd>${i.who}</dd><dt>Principaux commanditaires</dt><dd>${i.cli}</dd><dt>Liens et critiques documentés</dt><dd>${i.links}</dd><dt>Écart moyen à la moyenne (points)</dt><dd>${he}</dd></dl>`));
  });
  const pb=document.getElementById("pubcards");pb.innerHTML="";
  PUB.forEach(p=>pb.appendChild(el("article",{class:"card"},`<h3>${p.n}</h3><div><span class="tag">${p.t}</span></div><p style="margin:0;font-size:.93rem">${p.r}</p>`)));
}
/* ================= Médias ================= */
let MCUR="Tous";
function renderMedia(){
  killCharts(["orient","owner"]);const MEDIA=ERA.media;
  document.getElementById("medTitle").textContent=`Qui possédait quoi en ${Y==="2027"?"2026":Y}`;
  const all=MEDIA.flatMap(g=>g.m.map(x=>({o:g.o,n:x[0],t:x[1],p:x[2]}))),txt=cssVar("--muted"),grid=cssVar("--line");
  const TC={"TV":"#0EA5E9","Radio":"#F59E0B","Presse":"#64748B","Magazine":"#A855F7","En ligne":"#10B981"};
  CH.orient=new Chart(document.getElementById("orientChart"),{type:"bar",data:{labels:POS,datasets:TYPES.map(t=>({label:t,data:POS.map((_,i)=>all.filter(m=>m.p===i&&m.t===t).length),backgroundColor:TC[t],borderRadius:3}))},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
      plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:12}},tooltip:{filter:it=>it.parsed.x>0,callbacks:{label:it=>`${it.dataset.label} : ${all.filter(m=>m.p===it.dataIndex&&m.t===it.dataset.label).map(m=>m.n).join(", ")}`}}},
      scales:{x:{stacked:true,grid:{color:grid},ticks:{color:txt,precision:0}},y:{stacked:true,grid:{display:false},ticks:{color:txt}}}}});
  const owners=MEDIA.filter(g=>g.m.length);
  document.querySelector("#ownerChart").parentElement.style.height=(owners.length*30+90)+"px";
  CH.owner=new Chart(document.getElementById("ownerChart"),{type:"bar",data:{labels:owners.map(g=>g.o),datasets:POS.map((p,i)=>({label:p,data:owners.map(g=>g.m.filter(x=>x[2]===i).length),backgroundColor:POSC[i],borderRadius:2}))},
    options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
      plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:12,font:{size:11}}},tooltip:{filter:it=>it.parsed.x>0,callbacks:{label:it=>`${it.dataset.label} : ${owners[it.dataIndex].m.filter(x=>x[2]===it.datasetIndex).map(x=>x[0]).join(", ")}`}}},
      scales:{x:{stacked:true,grid:{color:grid},ticks:{color:txt,precision:0}},y:{stacked:true,grid:{display:false},ticks:{color:txt,font:{size:11},callback:function(v){const l=this.getLabelForValue(v);return l.length>22?l.slice(0,21)+"…":l;}}}}}});
  const fb=document.getElementById("mfilters"),box=document.getElementById("owners");fb.innerHTML="";
  function render(){box.innerHTML="";MEDIA.forEach(g=>{const list=g.m.filter(x=>MCUR==="Tous"||x[1]===MCUR);if(!list.length)return;
    const div=el("div",{class:"owner"},`<div class="owner-head"><h3>${g.o}</h3><span class="who">${g.w}</span></div>${g.d?`<p>${g.d}</p>`:""}`);const gr=el("div",{class:"outlets"});
    list.forEach(([n,t,p,c,ds])=>gr.appendChild(el("div",{class:"outlet"},`<div class="on2">${n}</div><div class="ty">${t} · ${POS[p]}${c==="discuté"?' <span class="conf">(discuté)</span>':""}</div><div class="pos">${[0,1,2,3,4,5,6].map(i=>`<i style="${i===p?"background:"+POSC[p]:""}"></i>`).join("")}</div><div class="ds">${ds}</div>`)));
    div.appendChild(gr);box.appendChild(div);});}
  ["Tous",...TYPES].forEach(t=>{const b=el("button",{class:"chip","aria-pressed":t===MCUR},t);b.onclick=()=>{MCUR=t;[...fb.children].forEach(c=>c.setAttribute("aria-pressed",c===b));render();};fb.appendChild(b);});
  render();
}
/* ================= Liens ================= */
function renderLinks(){
  const LEFT=ERA.left,RIGHT=ERA.right,EDGES=ERA.edges,svg=document.getElementById("linksvg"),W=380,gap=46,H=Math.max(LEFT.length,RIGHT.length)*gap+10,xl=150,xr=236;
  document.getElementById("linkTitle").textContent=`Qui commandait à qui, qui possédait qui (${Y})`;
  document.getElementById("linkTake").innerHTML=ERA.take;
  svg.setAttribute("viewBox",`0 0 ${W} ${H}`);
  const lg=(H-40)/Math.max(LEFT.length-1,1),rg=(H-40)/Math.max(RIGHT.length-1,1),L={},R={};LEFT.forEach((n,i)=>L[n[0]]=20+i*lg);RIGHT.forEach((n,i)=>R[n[0]]=20+i*rg);
  let out="";
  EDGES.forEach(e=>{const y1=L[e[0]],y2=R[e[1]],off=e[2]==="capital"?-2:e[2]==="partenariat"?2:0;
    out+=`<path data-a="${e[0]}" data-b="${e[1]}" d="M${xl+6},${y1+off} C${(xl+xr)/2},${y1+off} ${(xl+xr)/2},${y2+off} ${xr-6},${y2+off}" stroke="${KC[e[2]]}" stroke-width="${e[2]==="capital"?4:e[2]==="partenariat"?2.5:1.6}" ${e[2]==="partenariat"?'stroke-dasharray="4 3"':""}/>`;});
  LEFT.forEach(n=>{const y=L[n[0]];out+=`<g class="node" data-n="${n[0]}" tabindex="0"><circle cx="${xl+3}" cy="${y}" r="5" fill="var(--accent)"/><text x="${xl-6}" y="${y-2}" text-anchor="end" font-weight="700">${n[1]}</text><text x="${xl-6}" y="${y+11}" text-anchor="end" style="fill:var(--muted);font-size:9.5px">${n[2].length>30?n[2].slice(0,29)+"…":n[2]}</text></g>`;});
  RIGHT.forEach(n=>{const y=R[n[0]];out+=`<g class="node" data-n="${n[0]}" tabindex="0"><circle cx="${xr-3}" cy="${y}" r="6" fill="var(--ink)"/><text x="${xr+8}" y="${y+4}" font-weight="700" style="font-size:12px">${n[1]}</text></g>`;});
  svg.innerHTML=out;
  const name=id=>(LEFT.find(n=>n[0]===id)||RIGHT.find(n=>n[0]===id))[1];
  const list=f=>{document.getElementById("linklist").innerHTML=EDGES.filter(e=>!f||e[0]===f||e[1]===f).map(e=>`<li><b>${name(e[0])}</b> → <b>${name(e[1])}</b><span class="kind k-${e[2]}">${KL[e[2]]}</span><br>${e[3]}</li>`).join("");};
  let sel=null;const pick=id=>{sel=sel===id?null:id;svg.querySelectorAll("path").forEach(p=>p.classList.toggle("dim",!!sel&&p.dataset.a!==sel&&p.dataset.b!==sel));
    svg.querySelectorAll(".node").forEach(g=>{const on=!sel||g.dataset.n===sel||EDGES.some(e=>(e[0]===sel&&e[1]===g.dataset.n)||(e[1]===sel&&e[0]===g.dataset.n));g.style.opacity=on?1:.3;});list(sel);};
  svg.querySelectorAll(".node").forEach(g=>{g.onclick=()=>pick(g.dataset.n);g.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();pick(g.dataset.n);}};});
  list(null);
}
/* ================= Patrimoine ================= */
const eur=v=>v==null?"–":(v<0?"−":"")+(Math.abs(v)>=1e6?(Math.abs(v)/1e6).toLocaleString("fr-FR",{maximumFractionDigits:2})+"\u00a0M€":Math.round(Math.abs(v)).toLocaleString("fr-FR")+"\u00a0€");
function renderPatri(){
  killCharts(["patri"]);
  const box=document.getElementById("patriBox"),L=PATRI[Y]||[],chiffres=L.filter(x=>x.total!=null),sans=L.filter(x=>x.total==null);
  const coul=k=>(ERA.C[k]&&ERA.C[k].c)||"#64748B",r1=k=>ERA.results&&ERA.results.r1[k]!=null?`1<sup>er</sup> tour : ${fmt(ERA.results.r1[k])} %`:"";
  const sources=[...new Set(L.map(x=>x.lien?`<a href="${esc(x.lien)}" target="_blank" rel="noopener">${esc(x.src)}</a>`:esc(x.src)).filter(Boolean))].join("<br>");
  let h=`<h2>Le patrimoine des candidats en ${Y}</h2>`;
  if(chiffres.length){
    h+=`<p class="lede">Classement sur le total : patrimoine déclaré (immobilier, comptes, placements, véhicules…) plus la fortune estimée hors de la déclaration quand la presse en a publié une estimation. Les dettes sont indiquées à part et ne changent pas le classement.</p>
      <div class="bars-box" style="height:${chiffres.length*34+80}px"><canvas aria-label="Classement du patrimoine des candidats"></canvas></div>
      <p class="hint">Touchez « Détail » sous un candidat pour voir ce que contient sa déclaration.</p>`;
  }else if(sans.some(x=>x.rang!=null)){
    h+=`<p class="lede">Les déclarations de ${Y} ne sont plus en ligne et la presse n’en a pas publié les totaux : voici l’ordre publié, du patrimoine déclaré le plus élevé au plus faible, avec les montants connus.</p>`;
  }else{
    h+=`<p class="lede">Pas encore de déclaration publiée pour ${Y}. Les candidats la déposent avec leurs parrainages ; la HATVP la publie au moins 15 jours avant le premier tour. Le classement se remplit alors tout seul : le Google Sheet vérifie les publications de la HATVP toutes les 6 heures.</p>`;
  }
  if(L.length){
    let i=0;
    const ligne=(t,v,c="")=>`<div${c?` class="${c}"`:""}><dt>${t}</dt><dd>${v}</dd></div>`;
    h+=`<ol class="patri">${L.map(x=>{const n=x.total!=null||x.rang!=null?++i:"";
      const det=x.total==null?"":`<dl class="mt">${ligne("Patrimoine déclaré",eur(x.p))}${x.f?ligne("Fortune estimée",eur(x.f)):""}${ligne("Dettes",x.d==null?"non publiées":eur(x.d))}${x.net!=null?ligne("Net (après dettes)",eur(x.net),x.net<0?"neg":""):""}</dl>`;
      return `<li><span class="rg">${n}</span><i style="background:${coul(x.cle)}"></i><div class="c"><div class="hd"><b>${esc(x.nom)}</b>${x.total!=null?`<span class="tt">${eur(x.total)}</span>`:""}</div>${det}${r1(x.cle)?`<div class="dt">${r1(x.cle)}</div>`:""}${x.com?`<details><summary>Détail</summary><div class="dt">${esc(x.com)}</div></details>`:""}</div></li>`;}).join("")}</ol>`;
  }
  if(sources)h+=`<p class="hint">Sources : ${sources}</p>`;
  box.innerHTML=h;
  if(chiffres.length){
    const txt=cssVar("--muted"),grid=cssVar("--line");
    CH.patri=new Chart(box.querySelector("canvas"),{type:"bar",data:{labels:chiffres.map(x=>x.nom),datasets:[
        {label:"Patrimoine déclaré",data:chiffres.map(x=>x.p),backgroundColor:chiffres.map(x=>coul(x.cle)),borderRadius:3},
        ...(chiffres.some(x=>x.f)?[{label:"Fortune estimée hors déclaration",data:chiffres.map(x=>x.f||0),backgroundColor:chiffres.map(x=>coul(x.cle)+"66"),borderRadius:3}]:[])]},
      options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
        plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10,font:{size:11}}},tooltip:{filter:it=>it.parsed.x>0,callbacks:{label:it=>`${it.dataset.label} : ${eur(it.parsed.x)}`,footer:its=>`Total : ${eur(chiffres[its[0].dataIndex].total)}`}}},
        scales:{x:{stacked:true,grid:{color:grid},ticks:{color:txt,callback:v=>v>=1e6?v/1e6+" M€":v>0?v/1e3+" k€":"0"}},y:{stacked:true,grid:{display:false},ticks:{color:cssVar("--ink"),font:{size:11}}}}}});
  }
}
/* ================= Justice ================= */
const JST={definitive:["Condamnation définitive","#B23A3A"],non_definitive:["Condamnation non définitive","#D97706"],civile:["Condamnation civile ou sanction","#7C3AED"],
  en_cours:["Procédure en cours","#2563EB"],relaxe:["Relaxe","#1F7A4D"],non_lieu:["Non-lieu","#1F7A4D"],classee:["Classée sans suite","#64748B"]};
const FERMEES=new Set(["relaxe","non_lieu","classee"]);
const moisTxt=m=>m==null?"":m%12===0?`${m/12} an${m>12?"s":""}`:`${m} mois`;
// Noms complets des candidats 2027 (l'onglet candidats ne garde que le nom de famille)
const NOMS_2027={rn:"Marine Le Pen / Jordan Bardella",melenchon:"Jean-Luc Mélenchon",philippe:"Édouard Philippe",glucksmann:"Raphaël Glucksmann",retailleau:"Bruno Retailleau",
  attal:"Gabriel Attal",lisnard:"David Lisnard",zemmour:"Éric Zemmour",tondelier:"Marine Tondelier",roussel:"Fabien Roussel","dupont-aignan":"Nicolas Dupont-Aignan",arthaud:"Nathalie Arthaud"};
function justiceBilan(L){
  const n=st=>L.filter(a=>a.statut===st).length,actives=L.filter(a=>!FERMEES.has(a.statut));
  return {def:n("definitive"),nd:n("non_definitive"),civ:n("civile"),enc:n("en_cours"),
    amendes:actives.filter(a=>a.statut!=="en_cours").reduce((t,a)=>t+(a.amende||0),0),sommes:actives.reduce((t,a)=>t+(a.sommes||0),0)};
}
function justiceCandidats(){
  // candidats réellement présents (résultats) pour 2017 et 2022, candidats affichés pour 2027
  const ks=ERA.results?Object.keys(ERA.results.r1).sort((a,b)=>ERA.results.r1[b]-ERA.results.r1[a]):Object.keys(ERA.C);
  const nomP=k=>((PATRI[Y]||[]).find(x=>x.cle===k)||{}).nom||(Y==="2027"?NOMS_2027[k]:"");
  return ks.map(k=>{const L=(JUSTICE[Y]||{})[k]||[];
    return {k,nom:nomP(k)||(ERA.C[k]?ERA.C[k].n:k),L,perso:justiceBilan(L.filter(a=>a.type!=="parti")),parti:justiceBilan(L.filter(a=>a.type==="parti")),
      nomParti:(L.find(a=>a.type==="parti")||{}).nom};})
    .sort((a,b)=>b.perso.def-a.perso.def||b.perso.nd-a.perso.nd||b.perso.civ-a.perso.civ||b.perso.enc-a.perso.enc||
      (b.parti.def+b.parti.nd+b.parti.civ+b.parti.enc)-(a.parti.def+a.parti.nd+a.parti.civ+a.parti.enc));
}
function renderJustice(){
  killCharts(["justice"]);
  const box=document.getElementById("justiceBox"),C=justiceCandidats(),tot=b=>b.def+b.nd+b.civ+b.enc,avec=C.filter(c=>tot(c.perso)+tot(c.parti)>0);
  const carte=a=>{const[lab,col]=JST[a.statut]||[a.statut,"#64748B"];
    const peines=[a.ferme?`${moisTxt(a.ferme)} de prison ferme`:"",a.sursis?`${moisTxt(a.sursis)} avec sursis`:"",a.amende?`amende ${eur(a.amende)}`:"",a.inelig?`${moisTxt(a.inelig)} d’inéligibilité`:"",a.sommes?`à verser ${eur(a.sommes)}`:""].filter(Boolean);
    return `<li class="aff"><div class="ah"><span class="badge" style="background:${col}">${lab}</span>${a.type==="parti"?'<span class="tag">Parti</span>':""}<span class="dt">${a.date?new Date(a.date+"T12:00:00").toLocaleDateString("fr-FR",{month:"long",year:"numeric"}):""}</span></div>
      <b>${esc(a.affaire)}</b><div class="dt">${esc(a.nom)} · ${esc(a.infraction)}</div>
      ${peines.length?`<div class="pn">${peines.map(p=>`<span>${p}</span>`).join("")}</div>`:""}
      ${a.peine?`<div class="dt">${esc(a.peine)}</div>`:""}
      ${a.resume||a.sommesDetail||a.src?`<details><summary>Détail et source</summary>${a.resume?`<p>${esc(a.resume)}</p>`:""}${a.sommesDetail?`<p>${esc(a.sommesDetail)}</p>`:""}<p class="dt">Source : ${a.lien?`<a href="${esc(a.lien)}" target="_blank" rel="noopener">${esc(a.src||"lien")}</a>`:esc(a.src)}</p></details>`:""}</li>`;};
  const resume=(b,vide)=>{const chips=[b.def?`${b.def} condamnation${b.def>1?"s":""} définitive${b.def>1?"s":""}`:"",b.nd?`${b.nd} condamnation${b.nd>1?"s":""} non définitive${b.nd>1?"s":""}`:"",
      b.civ?`${b.civ} condamnation${b.civ>1?"s":""} civile${b.civ>1?"s":""} ou sanction${b.civ>1?"s":""}`:"",b.enc?`${b.enc} procédure${b.enc>1?"s":""} en cours`:""].filter(Boolean);
    const argent=[b.amendes?`amendes ${eur(b.amendes)}`:"",b.sommes?`dommages, remboursements et confiscations ${eur(b.sommes)}`:""].filter(Boolean);
    return (chips.length?chips.join(" · "):vide)+(argent.length?`<br>Sommes en jeu : ${argent.join(" ; ")}`:"");};
  let h=`<h2>Le volet judiciaire des candidats de ${Y}</h2>
    <p class="lede">Pour chaque candidat : ses condamnations (définitives ou non), les procédures en cours le visant, celles visant son parti, et ce qu’il a été condamné à payer. Classement par nombre de condamnations définitives du candidat lui-même. Situation au 27 octobre 2026.</p>`;
  if(avec.length)h+=`<div class="bars-box" style="height:${avec.length*34+100}px"><canvas aria-label="Nombre d’affaires par candidat"></canvas></div>`;
  h+=`<div class="jlist">${C.map(c=>{const ouvertes=c.L.filter(a=>!FERMEES.has(a.statut)),fermees=c.L.filter(a=>FERMEES.has(a.statut));
    return `<article class="jc"><div class="jh"><i style="background:${(ERA.C[c.k]&&ERA.C[c.k].c)||"#64748B"}"></i><h3>${esc(c.nom)}</h3></div>
      <dl class="jb"><div><dt>Personnellement</dt><dd>${resume(c.perso,"aucune condamnation ni procédure en cours connue")}</dd></div>
      ${tot(c.parti)?`<div><dt>Son parti${c.nomParti?` (${esc(c.nomParti)})`:""}</dt><dd>${resume(c.parti,"")}</dd></div>`:""}</dl>
      ${ouvertes.length?`<details class="closed"><summary>Voir ${ouvertes.length>1?`les ${ouvertes.length} affaires`:"l’affaire"}</summary><ul class="affs">${ouvertes.map(carte).join("")}</ul></details>`:""}
      ${fermees.length?`<details class="closed"><summary>Relaxes, non-lieux et classements (${fermees.length})</summary><ul class="affs">${fermees.map(carte).join("")}</ul></details>`:""}</article>`;}).join("")}</div>`;
  box.innerHTML=h;
  if(avec.length){const txt=cssVar("--muted"),grid=cssVar("--line");
    const ds=[["def","definitive"],["nd","non_definitive"],["civ","civile"],["enc","en_cours"]].map(([k,st])=>({label:JST[st][0],data:avec.map(c=>c.perso[k]),backgroundColor:JST[st][1],borderRadius:2}));
    ds.push({label:"Affaires visant le parti",data:avec.map(c=>tot(c.parti)),backgroundColor:"#94A3B8",borderRadius:2});
    CH.justice=new Chart(box.querySelector("canvas"),{type:"bar",data:{labels:avec.map(c=>c.nom),datasets:ds},
      options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
        plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10,font:{size:11}}},tooltip:{filter:it=>it.parsed.x>0}},
        scales:{x:{stacked:true,grid:{color:grid},ticks:{color:txt,precision:0}},y:{stacked:true,grid:{display:false},ticks:{color:cssVar("--ink"),font:{size:11},callback:function(v){const l=this.getLabelForValue(v);return l.length>24?l.slice(0,23)+"…":l;}}}}}});}
}
/* ================= Financement ================= */
const FIN_PARTS=[["apport","Apport du candidat (emprunts)","#475569"],["partis","Partis (versements et dépenses prises en charge)","#2563EB"],["dons","Dons de particuliers","#16A34A"],["autres","Autres recettes et concours en nature","#D97706"]];
const finParts=f=>({apport:f.apport||0,partis:(f.versements||0)+(f.contributions||0),dons:f.dons||0,autres:(f.autres||0)+(f.concours||0)});
function renderFinance(){
  killCharts(["finance"]);
  const box=document.getElementById("financeBox"),L=FINANCE[Y]||[],comptes=L.filter(f=>f.depenses!=null);
  const coul=k=>(ERA.C[k]&&ERA.C[k].c)||"#64748B",pct=(a,b)=>b?Math.round(a/b*100)+" %":"–";
  let h=`<h2>${comptes.length?`Comment les candidats de ${Y} ont financé leur campagne`:`Qui finance les prétendants de ${Y} ?`}</h2>`;
  if(comptes.length){
    const tot=k=>comptes.reduce((t,f)=>t+(f[k]||0),0),dep=tot("depenses"),etat=tot("etat"),dons=tot("dons");
    h+=`<p class="lede">D’où vient l’argent de chaque campagne, d’après les comptes arrêtés par la CNCCFP. L’« apport du candidat » est presque toujours emprunté, à une banque ou à un parti, puis remboursé en grande partie par l’État quand le candidat dépasse 5 % des voix. Au total, les candidats ont dépensé ${eur(dep)} ; l’État en a remboursé ${eur(etat)} (${pct(etat,dep)}) et les particuliers ont donné ${eur(dons)}.</p>
      <div class="bars-box" style="height:${comptes.length*34+110}px"><canvas aria-label="Origine de l’argent des campagnes"></canvas></div>`;
    h+=`<div class="jlist">${comptes.map(f=>{const p=finParts(f);
      return `<article class="jc"><div class="jh"><i style="background:${coul(f.cle)}"></i><h3>${esc(f.nom)}</h3></div><div class="dt">${esc(f.parti)}</div>
        <dl class="patri-mt mt">${[["Dépenses de campagne",eur(f.depenses)],["Remboursé par l’État",`${eur(f.etat)} (${pct(f.etat,f.depenses)})`],
          ...FIN_PARTS.map(([k,lab])=>[lab,`${eur(p[k])} (${pct(p[k],f.recettes)})`])].map(([t,v])=>`<div><dt>${t}</dt><dd>${v}</dd></div>`).join("")}</dl>
        ${f.preteur?`<div class="dt"><b>Qui a prêté :</b> ${esc(f.preteur)}</div>`:""}
        ${f.com?`<div class="dt">${esc(f.com)}</div>`:""}
        <div class="dt">Source : ${f.lien?`<a href="${esc(f.lien)}" target="_blank" rel="noopener">${esc(f.src)}</a>`:esc(f.src)}</div></article>`;}).join("")}</div>`;
  }else{
    h+=`<p class="lede">La période de financement de la campagne de 2027 est ouverte depuis le 1er avril 2026. Les candidats devront déposer leurs comptes au plus tard le 25 juin 2027 (onzième vendredi après le premier tour) ; ils seront publiés dans le mois qui suit, puis vérifiés par la CNCCFP. En attendant, voici ce que l’on sait des moyens des partis qui soutiennent les principaux prétendants.</p>`;
    h+=`<div class="jlist">${L.map(f=>`<article class="jc"><div class="jh"><i style="background:${coul(f.cle)}"></i><h3>${esc(f.nom)}</h3></div><div class="dt">${esc(f.parti)}</div>
      <p style="margin:.3rem 0">${esc(f.com)}</p><div class="dt">Source : ${f.lien?`<a href="${esc(f.lien)}" target="_blank" rel="noopener">${esc(f.src)}</a>`:esc(f.src)}</div></article>`).join("")||'<p class="dt">Aucune donnée pour l’instant.</p>'}</div>`;
  }
  box.innerHTML=h;
  if(comptes.length){const txt=cssVar("--muted"),grid=cssVar("--line");
    CH.finance=new Chart(box.querySelector("canvas"),{type:"bar",data:{labels:comptes.map(f=>f.nom),datasets:FIN_PARTS.map(([k,lab,col])=>({label:lab,data:comptes.map(f=>finParts(f)[k]),backgroundColor:col,borderRadius:2}))},
      options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:"index",intersect:false},
        plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10,font:{size:11}}},tooltip:{filter:it=>it.parsed.x>0,callbacks:{label:it=>`${it.dataset.label} : ${eur(it.parsed.x)}`,footer:its=>{const f=comptes[its[0].dataIndex];return `Dépenses : ${eur(f.depenses)} · remboursé par l’État : ${eur(f.etat)}`;}}}},
        scales:{x:{stacked:true,grid:{color:grid},ticks:{color:txt,callback:v=>v>=1e6?v/1e6+" M€":v>0?v/1e3+" k€":"0"}},y:{stacked:true,grid:{display:false},ticks:{color:cssVar("--ink"),font:{size:11}}}}}});}
}
/* ================= Candidats : une fiche par personne ================= */
let CANDCUR=null;
function fichesElection(){
  // ordre : candidats visibles de l'élection d'abord (ordre de la liste), puis les autres
  const cles=Object.keys(ERA.C),rang=k=>{const i=ERA.visible.indexOf(k);return i<0?100+cles.indexOf(k):i;};
  return FICHES.map(f=>({f,k:(f.cand.find(c=>c[0]===Y)||[])[1]})).filter(x=>x.k).sort((a,b)=>rang(a.k)-rang(b.k)||FICHES.indexOf(a.f)-FICHES.indexOf(b.f));
}
function ageEn(naiss,ref){if(!naiss)return null;const n=new Date(naiss+"T12:00:00"),r=ref?new Date(ref+"T12:00:00"):new Date();let a=r.getFullYear()-n.getFullYear();if(r<new Date(r.getFullYear(),n.getMonth(),n.getDate()))a--;return a;}
function renderCandidats(){
  const chips=document.getElementById("candChips"),box=document.getElementById("candBox"),L=fichesElection();
  if(!L.length){chips.innerHTML="";box.innerHTML='<p class="dt">Pas de fiche pour cette élection.</p>';return;}
  if(!CANDCUR||!L.some(x=>x.f.p===CANDCUR))CANDCUR=L[0].f.p;
  chips.innerHTML="";
  L.forEach(({f,k})=>{const b=el("button",{class:"chip","aria-pressed":String(f.p===CANDCUR)},`<i style="background:${(ERA.C[k]||{}).c||"#888"}"></i>${esc(f.nom)}`);
    b.onclick=()=>{CANDCUR=f.p;[...chips.children].forEach(c=>c.setAttribute("aria-pressed",String(c===b)));fiche();};chips.appendChild(b);});
  function fiche(){
    const {f,k}=L.find(x=>x.f.p===CANDCUR),C=ERA.C[k]||{},col=C.c||"#64748B";
    const dateVote=VOTE[Y],age=ageEn(f.naissance,ERA.live?null:dateVote);
    const res=ERA.results&&ERA.results.r1[k]!=null?ERA.results.r1[k]:null;
    // dernière moyenne des sondages pour l'élection en cours
    let sond=null;if(ERA.live){const P=allPolls(),last=P.length?toD(P[P.length-1].d):null;if(last){const v=avgAt(P,k,last,30);if(v!=null)sond=Math.round(v*10)/10;}}
    const autres=f.cand.filter(c=>c[0]!==Y).map(c=>c[0]);
    const jus=(JUSTICE[Y]&&JUSTICE[Y][k])||[],pat=(PATRI[Y]||[]).find(x=>x.cle===k),fin=(FINANCE[Y]||[]).find(x=>x.cle===k);
    const lien=(t,txt)=>`<button type="button" class="chip cand-go" data-t="${t}">${txt}</button>`;
    box.innerHTML=`<article class="fiche" style="--c:${col}">
      <div class="fi-h">${f.photo?`<figure><img src="${esc(f.photo)}" alt="Photo de ${esc(f.nom)}" loading="lazy" width="150" referrerpolicy="no-referrer"><figcaption>${f.photoPage?`<a href="${esc(f.photoPage)}" target="_blank" rel="noopener">Photo</a>`:"Photo"} : ${esc(f.photoAuteur||"auteur inconnu")}, ${esc(f.photoLic)}</figcaption></figure>`:""}
        <div><h2>${esc(f.nom)}</h2><p class="fi-p">${esc(f.parti)}</p>
          <dl class="jb">${f.naissance?`<div><dt>Naissance</dt><dd>${new Date(f.naissance+"T12:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"})}${f.lieu?` à ${esc(f.lieu)}`:""}${age!=null?` (${age} ans${ERA.live?"":` en ${Y}`})`:""}</dd></div>`:""}
            <div><dt>En ${Y}</dt><dd>${esc(C.n||"")}${C.p?` · ${esc(C.p)}`:""}${res!=null?` · <b>${fmt(res)} %</b> au premier tour`:sond!=null?` · <b>${fmt(sond)} %</b> dans la moyenne des sondages du dernier mois`:""}</dd></div>
            ${autres.length?`<div><dt>Autres présidentielles de cette page</dt><dd>${autres.join(", ")}</dd></div>`:""}</dl></div></div>
      <p>${esc(f.resume)}</p>
      <h3>Carrière</h3>
      <ol class="fi-car">${f.carriere.map(c=>`<li><span>${c.debut?esc(c.debut)+(c.fin&&c.fin!==c.debut?"–"+esc(c.fin):c.fin?"":" →"):""}</span>${esc(c.f)}</li>`).join("")}</ol>
      <h3>Résultats aux élections</h3>
      ${f.elections.length?`<div class="scroll"><table class="fi-el"><thead><tr><th>Année</th><th>Élection</th><th>Tour</th><th>Score</th><th>Résultat</th></tr></thead><tbody>${f.elections.map(e=>`<tr${e.a===Y?' class="on"':""}><td>${esc(e.a)}</td><td>${esc(e.e)}</td><td>${esc(e.tour)}</td><td><span class="fi-bar"><i style="width:${Math.min(100,e.score||0)}%"></i></span>${e.score!=null?e.score.toLocaleString("fr-FR",{maximumFractionDigits:2})+" %":"–"}</td><td>${esc(e.res)}</td></tr>`).join("")}</tbody></table></div>`
        :`<p class="dt">${ERA.live?"Première candidature à une élection nationale de premier plan.":"Pas d’autre élection nationale de premier plan."}</p>`}
      <p class="dt">Scores en % des suffrages exprimés ; pour les primaires, congrès et votes de militants, en % des votants de ces scrutins internes. Les élections locales ne sont pas toutes reprises.</p>
      <div class="chips" style="margin-top:10px">${lien("sondages","Sondages")}${jus.length?lien("justice",`Justice (${jus.length})`):""}${pat?lien("patrimoine","Patrimoine"):""}${fin?lien("financement","Financement"):""}${f.wiki?`<a class="chip" href="${esc(f.wiki)}" target="_blank" rel="noopener">Wikipédia</a>`:""}</div>
    </article>`;
    box.querySelectorAll(".cand-go").forEach(b=>b.onclick=()=>showTab(b.dataset.t,true));
  }
  fiche();
  renderDeclarations(L);
}
/* Liste de toutes les candidatures (élection en cours), d'après Wikipédia, mise à jour chaque jour. */
function renderDeclarations(L){
  const box=document.getElementById("declBox");
  if(!ERA.live||!DECLARATIONS.length){box.hidden=true;return;}
  box.hidden=false;
  const avecFiche=Object.fromEntries(L.map(({f})=>[sansAcc(f.nom),f.p]));
  const groupes=[["déclaré","Candidats déclarés"],["pressenti","Pressentis, pas encore déclarés"],["retiré","Candidatures retirées"]];
  const date=d=>!d?"–":d.length===10?frDate(d):d.length===7?new Date(d+"-15T12:00:00").toLocaleDateString("fr-FR",{month:"long",year:"numeric"}):d;
  const nb=s=>DECLARATIONS.filter(d=>d.statut===s).length;
  box.innerHTML=`<h2>Tous les candidats</h2>
    <p class="lede">${nb("déclaré")} candidats déclarés et ${nb("pressenti")} personnalités pressenties, d’après Wikipédia (liste mise à jour chaque jour). Pour se présenter, il faudra réunir 500 parrainages d’élus au plus tard le 5 mars 2027 ; le Conseil constitutionnel les vérifie et publiera la liste officielle quelques jours plus tard. Les noms soulignés ont une fiche ci-dessus et sont testés dans les sondages.</p>
    ${groupes.filter(([s])=>nb(s)).map(([s,titre])=>`<h3 style="font-size:1rem;margin:14px 0 4px">${titre}</h3>
      <div class="scroll"><table><thead><tr><th>Nom</th><th>Parti ou soutien</th><th>${s==="retiré"?"Retrait":"Annonce"}</th></tr></thead><tbody>${DECLARATIONS.filter(d=>d.statut===s)
        .sort((a,b)=>s==="pressenti"?a.nom.localeCompare(b.nom,"fr"):(b.date||"").localeCompare(a.date||""))
        .map(d=>{const p=avecFiche[sansAcc(d.nom)];return `<tr><td>${p?`<button type="button" class="org-l decl-f" data-p="${esc(p)}">${esc(d.nom)}</button>`:d.lien?`<a href="${esc(d.lien)}" target="_blank" rel="noopener">${esc(d.nom)}</a>`:esc(d.nom)}</td><td>${esc(d.parti)}</td><td style="white-space:nowrap">${date(d.date)}</td></tr>`;}).join("")}</tbody></table></div>`).join("")}
    <p class="hint">Source : Wikipédia, « Candidatures à l’élection présidentielle française de 2027 » (CC BY-SA 4.0).</p>`;
  box.querySelectorAll(".decl-f").forEach(b=>b.onclick=()=>{CANDCUR=b.dataset.p;renderCandidats();document.getElementById("candidats").scrollIntoView({behavior:"smooth"});});
}
/* ================= Informations : organigramme du pouvoir ================= */
let ORGCUR="president";
function renderOrg(){
  const box=document.getElementById("orgBox"),I=INSTIT.items,Lk=INSTIT.liens;
  if(!I.length){box.innerHTML='<p class="dt">Organigramme indisponible.</p>';return;}
  const by=k=>I.find(x=>x.cle===k),niv=n=>I.filter(x=>x.niveau===n);
  const btn=x=>`<button type="button" class="org-b" data-k="${esc(x.cle)}" style="--c:${esc(x.c)}" aria-pressed="${x.cle===ORGCUR}"><b>${esc(x.nom)}</b>${x.titulaire?`<small>${esc(x.titulaire.split(" (")[0].replace(/^Présidente? : /,""))}</small>`:""}</button>`;
  // libellé de la relation entre deux cases qui se suivent dans une colonne
  const fleche=(a,b)=>{const l=Lk.find(x=>x.de===a.cle&&x.vers===b.cle);return l?`<div class="org-f">↓ ${esc(l.rel)}</div>`:`<div class="org-gap"></div>`;};
  const colonne=(c,titre)=>{const L=niv("pouvoirs").filter(x=>x.col===c);return `<div class="org-col"><h3>${titre}</h3>${L.map((x,i)=>(i?fleche(L[i-1],x):"")+btn(x)).join("")}</div>`;};
  const grille=(n,titre)=>niv(n).length?`<h3 class="org-sec">${titre}</h3><div class="org-grid">${niv(n).map(btn).join("")}</div>`:"";
  const cit=niv("citoyens")[0];
  box.innerHTML=`<div class="org">
    ${cit?`<div class="org-top">${btn(cit)}</div><div class="org-f">↓ élisent le Président, les députés, les élus locaux et européens ; peuvent être consultés par référendum</div>`:""}
    <div class="org-cols">${colonne("executif","Pouvoir exécutif")}${colonne("legislatif","Pouvoir législatif")}${colonne("judiciaire","Autorité judiciaire")}</div>
    ${grille("controle","Contrôle et garants")}${grille("territoires","Collectivités territoriales")}${grille("europe","Europe")}
  </div><div class="org-d" id="orgD" aria-live="polite"></div>`;
  const detail=()=>{const x=by(ORGCUR);if(!x)return;
    const sort=Lk.filter(l=>l.de===x.cle),entre=Lk.filter(l=>l.vers===x.cle),nom=k=>(by(k)||{nom:k}).nom;
    const rel=(l,k)=>`<li><button type="button" class="org-l" data-k="${esc(k)}">${esc(nom(k))}</button> ${esc(l.rel)}${l.art?` <small>(${esc(l.art)})</small>`:""}</li>`;
    document.getElementById("orgD").innerHTML=`<h3 style="--c:${esc(x.c)}">${esc(x.nom)}</h3><p>${esc(x.role)}</p>
      <dl class="jb">${x.desig?`<div><dt>Désignation</dt><dd>${esc(x.desig)}</dd></div>`:""}${x.mandat?`<div><dt>Mandat</dt><dd>${esc(x.mandat)}</dd></div>`:""}${x.titulaire?`<div><dt>Aujourd’hui</dt><dd>${esc(x.titulaire)}</dd></div>`:""}</dl>
      ${sort.length?`<h4>Ce que ${esc(x.nom.split(" (")[0])} peut faire</h4><ul class="org-rel">${sort.map(l=>`<li>→ ${esc(l.rel)} : <button type="button" class="org-l" data-k="${esc(l.vers)}">${esc(nom(l.vers))}</button>${l.art?` <small>(${esc(l.art)})</small>`:""}</li>`).join("")}</ul>`:""}
      ${entre.length?`<h4>Ce qui s’exerce sur ${esc(x.nom.split(" (")[0])}</h4><ul class="org-rel">${entre.map(l=>rel(l,l.de)).join("")}</ul>`:""}
      ${x.onglet&&document.getElementById(x.onglet)?`<p><button type="button" class="chip org-go" data-t="${esc(x.onglet)}">Voir l’onglet ${esc(document.getElementById("t-"+x.onglet).textContent)}</button></p>`:""}`;
    box.querySelectorAll(".org-b").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.k===ORGCUR)));};
  box.onclick=e=>{const b=e.target.closest(".org-b,.org-l");if(b){ORGCUR=b.dataset.k;detail();if(b.classList.contains("org-l"))document.getElementById("orgD").scrollIntoView({block:"nearest"});return;}
    const g=e.target.closest(".org-go");if(g)showTab(g.dataset.t,true);};
  detail();
}
/* ================= Navigation ================= */
let TAB="sondages";
function updHash(){try{history.replaceState(null,"","#"+TAB+"-"+Y);}catch(e){}}
function setEra(y,fromLoad){
  Y=y;ERA=ERAS[y];visible=new Set(ERA.visible);killCharts();
  document.getElementById("title").textContent=ERA.title;document.getElementById("eraSub").textContent=ERA.sub;
  document.querySelectorAll(".timewarp button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.y===y)));
  renderPolls();renderAgeVote();renderPop();renderAgePop();renderInst();renderMedia();renderAgeMedia();renderLinks();renderAN();renderCompare();renderCit();renderPatri();renderJustice();renderFinance();renderOrg();renderCandidats();if(!fromLoad)updHash();
}
document.querySelectorAll(".timewarp button").forEach(b=>b.onclick=()=>{setEra(b.dataset.y);});
const TABS=[...document.querySelectorAll('[role="tab"]')];
function showTab(id,push){closeTip();TAB=id;TABS.forEach(b=>{const on=b.getAttribute("aria-controls")===id;b.setAttribute("aria-selected",on);document.getElementById(b.getAttribute("aria-controls")).classList.toggle("on",on);});
  if(id==="citations"&&ERA.live&&!CH.pmRank)renderMedias();
  Object.values(CH).forEach(c=>c.resize());if(push){updHash();window.scrollTo({top:0});}}
TABS.forEach(b=>b.onclick=()=>showTab(b.getAttribute("aria-controls"),true));
/* ================= Démarrage ================= */
(function start(){
  const h=(location.hash||"").slice(1).split("-");let y="2027",t="sondages";
  if(["sondages","popularite","assemblee","candidats","comparer","patrimoine","justice","financement","citations","instituts","medias","liens","informations"].includes(h[0]))t=h[0];if(ERAS[h[1]])y=h[1];
  setEra(y,true);showTab(t,false);
  if(window.matchMedia)window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>setEra(Y,true));
})();
}
