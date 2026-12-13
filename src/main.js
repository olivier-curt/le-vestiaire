// Le Vestiaire : code de l'app (les trois jeux).
// Étape 1 de la restructuration : le code est repris tel quel depuis l'ancien index.html.
import donneesJoueurs from "../data/joueurs.json";
import donneesCompos from "../data/compos.json";
import donneesClubs from "../data/clubs.json";
import { joueursEnLignes, composEnLignes, clubsEnTexte, aliasClubs } from "./donnees.js";
// Données joueurs : lues dans data/joueurs.json (voir src/donnees.js)
const RAW=joueursEnLignes(donneesJoueurs);
const PLAYERS=RAW.map(([name,nat,fame,pos,clubs,al])=>({name,nat,fame,pos,clubs:clubs.split("|"),alias:al?al.split(","):[]}));

const DIFF={facile:{tries:3,hints:3,mult:1,txt:"3 essais, indices illimités ou presque (3)."},
            moyen:{tries:2,hints:1,mult:1.5,txt:"2 essais, 1 indice. Points ×1,5."},
            expert:{tries:1,hints:0,mult:2,txt:"1 seul essai, aucun indice. Points ×2."}};
const FAME_MULT={1:1,2:1.25,3:1.5};
const S={diff:"facile",fame:"all",nat:"all",rounds:20,nClubs:3};
const $=id=>document.getElementById(id);
const norm=s=>s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
function lev(a,b){const m=a.length,n=b.length;if(!m)return n;if(!n)return m;let p=[...Array(n+1).keys()];for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}return p[n]}
function keys(p){const full=norm(p.name),parts=full.split(" "),k=new Set([full,...p.alias.map(norm)]);if(parts.length>1)k.add(parts.slice(1).join(" "));if(parts.length>2)k.add(parts[parts.length-1]);return [...k].filter(Boolean)}
function isMatch(g,p){g=norm(g);if(!g)return false;return keys(p).some(k=>{if(g===k)return true;const tol=k.length>=9?2:k.length>=5?1:0;return tol&&lev(g,k)<=tol})}
function pool(){return PLAYERS.filter(p=>!SEEN_P.has(p.name)&&(S.fame==="all"||p.fame==+S.fame)&&(S.nat==="all"||(S.nat==="fr"?p.nat==="France":p.nat!=="France")))}
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}

let CUR="menu";
const GNAME={parcours:"Carrière · Qui ?",ou:"Carrière · Où ?",compo:"La Compo"};
let SEEN_P=new Set(),SEEN_C=new Set();try{SEEN_P=new Set(JSON.parse(localStorage.getItem("seen_parcours")||"[]"));SEEN_C=new Set(JSON.parse(localStorage.getItem("seen_compo")||"[]"))}catch(e){}
function saveSeen(){try{localStorage.setItem("seen_parcours",JSON.stringify([...SEEN_P]));localStorage.setItem("seen_compo",JSON.stringify([...SEEN_C]))}catch(e){}}
let best=0;try{best=+localStorage.getItem("parcours_best")||0}catch(e){}
let bestC=0;try{bestC=+localStorage.getItem("compo_best")||0}catch(e){}
let bestO=0;try{bestO=+localStorage.getItem("ou_best")||0}catch(e){}
let GAMES=[];try{GAMES=JSON.parse(localStorage.getItem("parcours_games")||"[]")}catch(e){GAMES=[]}
const LBL={diff:{facile:"Facile",moyen:"Moyen",expert:"Expert"},fame:{1:"Stars",2:"Connus",3:"Peu connus",all:"Mélange"},nat:{fr:"Français",etr:"Étrangers",all:"Toutes nationalités"}};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function histRows(h){return h.map((x,i)=>`<tr><td class="n">${i+1}</td><td>${x.pos?'<span class="hint">'+esc(x.pos)+'</span><br>':""}${esc(x.name)}</td><td>${x.res||(x.ok?"Trouvé":x.skipped?(x.pos?"Révélé":"Passé"):"Raté")}</td><td class="n">${x.pts}</td></tr>`).join("")}
function fmt(t){t=Math.max(0,Math.round(t||0));return Math.floor(t/60)+":"+String(t%60).padStart(2,"0")}
function renderHistory(){const el=$("hList");const list=CUR==="menu"?GAMES:GAMES.filter(g=>(g.game||"parcours")===CUR);
  $("hTitle").textContent=CUR==="menu"?"Historique des parties":"Historique · "+GNAME[CUR];
  if(!list.length){el.innerHTML='<div class="hint">Aucune partie enregistrée pour l\'instant. Chaque partie terminée apparaîtra ici avec son bilan.</div>';return}
  const top={};GAMES.forEach(g=>{const k=g.game||"parcours";top[k]=Math.max(top[k]||0,g.score)});
  el.innerHTML=list.map(g=>{const k=g.game||"parcours",d=new Date(g.date);const ds=d.toLocaleDateString("fr-FR",{day:"numeric",month:"short"})+" · "+d.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});
    const meta=k==="compo"?`${esc(g.label)} · ${LBL.diff[g.s.diff]} · ${fmt(g.time)}`:k==="ou"?`${g.clubs||0} clubs trouvés · ${LBL.diff[g.s.diff]} · ${LBL.fame[g.s.fame]} · ${LBL.nat[g.s.nat]}`:`${LBL.diff[g.s.diff]} · ${LBL.fame[g.s.fame]} · ${LBL.nat[g.s.nat]} · ${g.s.nClubs>=7?"Tous les clubs":g.s.nClubs+" club"+(g.s.nClubs>1?"s":"")}`;
    const gn=CUR==="menu"?`<span class="gn">${GNAME[k]}</span>`:"";
    return `<details class="game"><summary>${gn}<span class="gs">${g.score} pts</span><span class="gd">${g.found}/${g.played} ${k==="ou"?"carrières complètes":"trouvés"}</span>${g.score===top[k]&&top[k]>0?'<span class="rec">Record</span>':""}<span class="gm">${ds} · ${meta}</span></summary><div class="tw"><table><thead><tr><th>#</th><th>Joueur</th><th>Résultat</th><th style="text-align:right">Pts</th></tr></thead><tbody>${histRows(g.hist)}</tbody></table></div></details>`}).join("")}
renderHistory();
function showBest(){const b={parcours:best,compo:bestC,ou:bestO}[CUR];$("best").textContent=CUR==="menu"?"":"Record : "+(b?b+" pts":"—");$("mRecO").textContent=bestO?"Record "+bestO+" pts":"";$("mRecP").textContent=best?"Record "+best+" pts":"";$("mRecC").textContent=bestC?"Record "+bestC+" pts":""}
showBest();

document.querySelectorAll(".seg[data-k]").forEach(seg=>seg.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;seg.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));S[seg.dataset.k]=seg.dataset.k==="rounds"?+b.dataset.v:b.dataset.v;refresh()}));
$("nClubs").addEventListener("input",e=>{S.nClubs=+e.target.value;refresh()});
function refresh(){$("nClubsOut").textContent=S.nClubs>=7?"Tous":S.nClubs;$("diffHint").textContent=DIFF[S.diff].txt;const n=pool().length;
  $("pool").textContent=n?`${n} joueurs jamais joués avec ces filtres`+(n<S.rounds?` : la partie en fera ${n}.`:"."):"Tu as déjà joué tous les joueurs de ces filtres. Change les filtres ou remets le compteur à zéro.";
  $("pSeen").textContent=SEEN_P.size?`${SEEN_P.size} joueurs déjà joués sur ${PLAYERS.length}. Ils ne reviendront pas.`:`${PLAYERS.length} joueurs dans la base.`;
  $("pReset").hidden=!SEEN_P.size;$("start").disabled=n===0}
refresh();

let G=null;
function startGame(){const list=shuffle(pool()).slice(0,S.rounds);G={list,i:0,score:0,found:0,hist:[],saved:false};$("setup").hidden=true;$("end").hidden=true;$("history").hidden=true;$("game").hidden=false;newRound()}
function newRound(){const p=G.list[G.i],len=p.clubs.length,n=S.nClubs>=7?len:Math.min(S.nClubs,len);
  const idx=shuffle([...Array(len).keys()]).slice(0,n);
  G.r={p,shown:new Set(idx),tries:DIFF[S.diff].tries,hints:DIFF[S.diff].hints,used:0,info:false,missed:0,done:false};
  $("clues").innerHTML="";$("msg").textContent="";$("msg").className="msg";$("guess").value="";$("playZone").hidden=false;$("result").hidden=true;
  renderCareer();updateBoard();updHintBtns();setTimeout(()=>$("guess").focus(),0)}
function renderCareer(reveal){const r=G.r;$("career").innerHTML=r.p.clubs.map((c,i)=>{const on=r.shown.has(i);if(on)return `<li class="club"><span>${c}</span></li>`;if(reveal)return `<li class="club rev"><span>${c}</span></li>`;return `<li class="club hid"><span>?</span></li>`}).join("")}
function updHintBtns(){const r=G.r,hidden=r.p.clubs.length-r.shown.size;$("hClub").disabled=!r.hints||!hidden;$("hInfo").disabled=!r.hints||r.info;
  $("hClub").textContent="Révéler un club"+(r.hints?" (−15)":"");$("hInfo").textContent="Poste + nationalité"+(r.hints?" (−15)":"")}
function updateBoard(){$("sScore").textContent=G.score;$("sRound").textContent=Math.min(G.i+1,G.list.length)+"/"+G.list.length;$("sFound").textContent=G.found;$("bar").style.width=(G.i/G.list.length*100)+"%"}
function points(){const r=G.r,hidden=r.p.clubs.length-r.shown.size;let pts=(100+hidden*20)*DIFF[S.diff].mult*FAME_MULT[r.p.fame];pts*=Math.pow(.6,r.missed);pts-=r.used*15;return Math.max(10,Math.round(pts))}
$("hClub").onclick=()=>{const r=G.r;const hid=r.p.clubs.map((_,i)=>i).filter(i=>!r.shown.has(i));if(!hid.length||!r.hints)return;r.shown.add(hid[Math.random()*hid.length|0]);r.hints--;r.used++;renderCareer();updHintBtns()};
$("hInfo").onclick=()=>{const r=G.r;if(r.info||!r.hints)return;r.info=true;r.hints--;r.used++;$("clues").innerHTML=`<span class="clue">${r.p.pos}</span><span class="clue">${r.p.nat}</span>`;updHintBtns()};
$("form").addEventListener("submit",e=>{e.preventDefault();const r=G.r;if(r.done)return;const g=$("guess").value;if(!norm(g))return;
  if(isMatch(g,r.p)){const pts=points();G.score+=pts;G.found++;end(true,pts)}
  else{r.tries--;r.missed++;if(r.tries<=0)end(false,0);else{$("msg").textContent=`Raté. Encore ${r.tries} essai${r.tries>1?"s":""}.`;$("msg").className="msg ko";$("guess").select()}}});
$("skip").onclick=()=>{if(!G.r.done)end(false,0,true)};
function end(ok,pts,skipped){const r=G.r;r.done=true;SEEN_P.add(r.p.name);saveSeen();G.hist.push({name:r.p.name,ok,pts,skipped});renderCareer(true);$("playZone").hidden=true;$("result").hidden=false;
  $("rMsg").innerHTML=ok?`Trouvé <span class="pts">+${pts} pts</span>`:(skipped?"Passé":"Perdu");$("rMsg").className="msg "+(ok?"ok":"ko");$("rName").textContent=r.p.name;
  $("next").textContent=G.i+1>=G.list.length?"Voir le bilan":"Joueur suivant";updateBoard();setTimeout(()=>$("next").focus(),0)}
$("next").onclick=()=>{G.i++;if(G.i>=G.list.length)finish();else newRound()};
$("quit").onclick=finish;
function finish(){$("game").hidden=true;$("end").hidden=false;$("history").hidden=false;$("bar").style.width="100%";
  if(!G.saved&&G.hist.length){G.saved=true;GAMES.unshift({game:"parcours",date:Date.now(),score:G.score,found:G.found,played:G.hist.length,s:{...S},hist:G.hist});GAMES=GAMES.slice(0,100);try{localStorage.setItem("parcours_games",JSON.stringify(GAMES))}catch(e){}renderHistory()}
  if(G.score>best){best=G.score;try{localStorage.setItem("parcours_best",best)}catch(e){}showBest()}
  $("eScore").textContent=G.score+" pts";
  $("eLine").textContent=`${G.found} trouvé${G.found>1?"s":""} sur ${G.hist.length} joué${G.hist.length>1?"s":""}. Record : ${best} pts.`;
  $("eTable").innerHTML=histRows(G.hist)}
$("again").onclick=startGame;
$("settings").onclick=()=>{$("end").hidden=true;$("setup").hidden=false;$("history").hidden=false};
$("start").onclick=startGame;
// ===== Navigation =====
function go(v){CUR=v;$("menu").hidden=v!=="menu";$("pApp").hidden=v!=="parcours";$("cApp").hidden=v!=="compo";$("oApp").hidden=v!=="ou";$("back").hidden=v==="menu";
  $("h1").innerHTML={parcours:"Carrière · <span>Qui ?</span>",ou:"Carrière · <span>Où ?</span>",compo:"La <span>Compo</span>"}[v]||"Le <span>Vestiaire</span>";
  stopTimer();
  if(v==="parcours"){$("setup").hidden=false;$("game").hidden=true;$("end").hidden=true;refresh()}
  if(v==="ou"){$("oSetup").hidden=false;$("oGame").hidden=true;$("oEnd").hidden=true;oRefresh()}
  if(v==="compo"){$("cSetup").hidden=false;$("cGame").hidden=true;$("cEnd").hidden=true;cRefresh()}
  $("history").hidden=false;renderHistory();showBest();window.scrollTo(0,0)}
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.go)));
$("back").onclick=()=>go("menu");

// ===== La Compo =====
const DEF=[[50,90,"GB","Gardien"],[84,72,"DD","Latéral droit"],[62,76,"DC","Défenseur central"],[38,76,"DC","Défenseur central"],[16,72,"DG","Latéral gauche"]];
const FORMS={
"4-4-2":[...DEF,[84,47,"MD","Milieu droit"],[61,51,"MC","Milieu central"],[39,51,"MC","Milieu central"],[16,47,"MG","Milieu gauche"],[62,20,"BU","Attaquant"],[38,20,"BU","Attaquant"]],
"4-4-1-1":[...DEF,[84,50,"MD","Milieu droit"],[61,54,"MC","Milieu central"],[39,54,"MC","Milieu central"],[16,50,"MG","Milieu gauche"],[50,34,"MO","Second attaquant"],[50,16,"BU","Avant-centre"]],
"4-3-3":[...DEF,[71,51,"MC","Milieu relayeur"],[50,57,"MC","Milieu axial"],[29,51,"MC","Milieu relayeur"],[81,24,"AD","Ailier droit"],[50,17,"BU","Avant-centre"],[19,24,"AG","Ailier gauche"]],
"4-2-3-1":[...DEF,[62,57,"MDF","Milieu défensif"],[38,57,"MDF","Milieu défensif"],[82,35,"MOD","Milieu offensif droit"],[50,37,"MOC","Meneur de jeu"],[18,35,"MOG","Milieu offensif gauche"],[50,16,"BU","Avant-centre"]],
"4-3-2-1":[...DEF,[74,55,"MC","Milieu droit"],[50,58,"MDF","Milieu défensif"],[26,55,"MC","Milieu gauche"],[65,34,"MO","Milieu offensif"],[35,34,"MO","Milieu offensif"],[50,16,"BU","Avant-centre"]],
"4-3-1-2":[...DEF,[50,59,"MDF","Milieu défensif"],[73,49,"MC","Milieu droit"],[27,49,"MC","Milieu gauche"],[50,35,"MOC","Meneur de jeu"],[64,17,"BU","Attaquant"],[36,17,"BU","Attaquant"]]};
const LDC="Finale de la Ligue des champions",CDM="Finale de la Coupe du monde",EURO="Finale de l'Euro";
// Compos : lues dans data/compos.json (voir src/donnees.js)
const CRAW=composEnLignes(donneesCompos,{ldc:LDC,cdm:CDM,euro:EURO});
Object.assign(FORMS,{
"3-4-2-1":[[50,90,"GB","Gardien"],[72,76,"DC","Défenseur central"],[50,78,"DC","Défenseur central"],[28,76,"DC","Défenseur central"],[86,51,"PD","Piston droit"],[61,57,"MC","Milieu central"],[39,57,"MC","Milieu central"],[14,51,"PG","Piston gauche"],[67,34,"MO","Milieu offensif"],[33,34,"MO","Milieu offensif"],[50,16,"BU","Avant-centre"]],
"3-5-2":[[50,90,"GB","Gardien"],[72,76,"DC","Défenseur central"],[50,78,"DC","Défenseur central"],[28,76,"DC","Défenseur central"],[87,44,"PD","Piston droit"],[69,54,"MC","Milieu relayeur"],[50,59,"MDF","Milieu axial"],[31,54,"MC","Milieu relayeur"],[13,44,"PG","Piston gauche"],[62,19,"BU","Attaquant"],[38,19,"BU","Attaquant"]],
"4-1-4-1":[...DEF,[50,60,"MDF","Milieu défensif"],[84,44,"MD","Milieu droit"],[61,46,"MC","Milieu central"],[39,46,"MC","Milieu central"],[16,44,"MG","Milieu gauche"],[50,17,"BU","Avant-centre"]]});

const COMPOS=CRAW.map((a,i)=>({id:i,team:a[0],comp:a[1],year:a[2],opp:a[3],score:a[4],place:a[5],lvl:a[6],form:a[7],kit:[a[8],a[9]],
  xi:a[10].split(";").map(x=>{const [n,al]=x.split("=");return {name:n,alias:al?al.split(","):[]}})}));
const CDIFF={facile:{tries:3,hints:2,mult:1,txt:"3 essais et 2 indices par joueur."},
             moyen:{tries:2,hints:1,mult:1.5,txt:"2 essais et 1 indice par joueur. Points ×1,5."},
             expert:{tries:1,hints:0,mult:2,txt:"1 essai par joueur, aucun indice. Points ×2."}};
const CS={diff:"facile",lvl:"all"};
const CTIME=480;
const shortComp=c=>c.replace(/^Finale de (la |l')/,"");
let C=null,cTick=null,lastId=null;

const cKey=c=>c.team+"|"+c.year+"|"+c.comp;
function cPool(){return COMPOS.filter(c=>!SEEN_C.has(cKey(c))&&(CS.lvl==="all"||c.lvl==+CS.lvl))}
function cRefresh(){$("cDiffHint").textContent=CDIFF[CS.diff].txt;const list=cPool(),sel=$("cMatch"),prev=sel.value;
  sel.innerHTML=`<option value="rand">Au hasard (${list.length} compo${list.length>1?"s":""} jamais jouée${list.length>1?"s":""})</option>`+list.map(c=>`<option value="${c.id}">${esc(c.team)} ${c.year} · ${esc(shortComp(c.comp))} · vs ${esc(c.opp)}</option>`).join("");
  sel.value=list.some(c=>String(c.id)===prev)?prev:"rand";$("cStart").disabled=!list.length;
  $("cSeen").textContent=(SEEN_C.size?`${SEEN_C.size} compos déjà jouées sur ${COMPOS.length}. Elles ne reviendront pas.`:`${COMPOS.length} compos dans la base.`)+(list.length?"":" Plus aucune compo disponible dans ce type : change de type ou remets le compteur à zéro.");
  $("cReset").hidden=!SEEN_C.size}
document.querySelectorAll(".seg[data-c]").forEach(seg=>seg.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;seg.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));CS[seg.dataset.c]=b.dataset.v;cRefresh()}));

function stopTimer(){if(cTick){clearInterval(cTick);cTick=null}}
function elapsed(){return (Date.now()-C.t0)/1000}
function speed(){return Math.max(.3,1-elapsed()/CTIME*.7)}
function cClock(){if(!C||C.done)return;$("cTime").textContent=fmt(elapsed());const f=speed();$("cSpeed").textContent="Bonus vitesse ×"+f.toFixed(2).replace(".",",");$("cBar").style.width=(f*100)+"%"}
function shortName(n){const w=n.split(" ");if(w.length<2)return n;const i=w.findIndex((x,k)=>k>0&&/^(van|de|di|da|mac|del)$/i.test(x));return i>0?w.slice(i).join(" "):w.slice(1).join(" ")}

function cStart(){const list=cPool();if(!list.length)return;const v=$("cMatch").value;let m;
  if(v!=="rand")m=COMPOS[+v];else{let o=list.filter(c=>c.id!==lastId);if(!o.length)o=list;m=o[Math.random()*o.length|0]}
  lastId=m.id;const F=FORMS[m.form],D=CDIFF[CS.diff];
  C={m,slots:m.xi.map((p,i)=>({p,x:F[i][0],y:F[i][1],ab:F[i][2],pos:F[i][3],tries:D.tries,hints:D.hints,used:0,missed:0,clues:[],h1:false,h2:false,st:"todo",pts:0,skipped:false})),
     sel:0,t0:Date.now(),score:0,done:false,saved:false,bonus:0,time:0};
  $("cSetup").hidden=true;$("cEnd").hidden=true;$("history").hidden=true;$("cGame").hidden=false;$("cPanel").hidden=false;
  $("cComp").textContent=m.comp+" "+m.year;$("cTeam").textContent=m.team;$("cMeta").textContent=`Contre ${m.opp} · ${m.score} · ${m.place} · ${m.form}`;
  $("pitch").style.setProperty("--kit",m.kit[0]);$("pitch").style.setProperty("--kit-ink",m.kit[1]);
  $("cMsg").textContent="";$("cGuess").value="";
  stopTimer();cTick=setInterval(cClock,1000);cClock();cSelect(0);window.scrollTo(0,0)}

function cRender(){$("pitchSlots").innerHTML=C.slots.map((s,i)=>`<button type="button" class="slot ${s.st}${i===C.sel&&!C.done?" sel":""}" style="left:${s.x}%;top:${s.y}%" data-i="${i}" aria-label="${esc(s.pos)}${s.st!=="todo"?" : "+esc(s.p.name):""}"><span class="shirt">${s.ab}</span><span class="nm">${s.st==="todo"?"?":esc(shortName(s.p.name))}</span></button>`).join("");
  $("cScore").textContent=C.score;$("cFound").textContent=C.slots.filter(s=>s.st==="ok").length+"/11"}
function cPanel(){const s=C.slots[C.sel];$("cPos").textContent=s.pos;
  $("cState").textContent=s.st==="ok"?`Trouvé : ${s.p.name} (+${s.pts} pts)`:s.st==="ko"?`Raté : c'était ${s.p.name}`:`${s.tries} essai${s.tries>1?"s":""} restant${s.tries>1?"s":""} · ${s.hints} indice${s.hints>1?"s":""} disponible${s.hints>1?"s":""}`;
  $("cClues").innerHTML=s.clues.map(c=>`<span class="clue mono">${esc(c)}</span>`).join("");
  const todo=s.st==="todo";$("cForm").hidden=!todo;
  $("cH1").disabled=!todo||!s.hints||s.h1;$("cH2").disabled=!todo||!s.hints||s.h2;
  const lab=CDIFF[CS.diff].hints?" (−25)":"";$("cH1").textContent="Initiales"+lab;$("cH2").textContent="Lettres"+lab}
function cSelect(i){C.sel=i;cRender();cPanel();if(C.slots[i].st==="todo"&&!C.done)setTimeout(()=>{try{$("cGuess").focus({preventScroll:true})}catch(e){}},0)}
$("pitchSlots").addEventListener("click",e=>{const b=e.target.closest(".slot");if(!b||!C||C.done)return;$("cMsg").textContent="";cSelect(+b.dataset.i)});

function cPts(s){return Math.max(10,Math.round(100*CDIFF[CS.diff].mult*speed()*Math.pow(.6,s.missed)-25*s.used))}
function cFound(i){const s=C.slots[i];s.pts=cPts(s);s.st="ok";C.score+=s.pts;return s.pts}
function nextTodo(from){for(let k=1;k<=11;k++){const j=(from+k)%11;if(C.slots[j].st==="todo")return j}return from}
function cMsg(t,ok){$("cMsg").textContent=t;$("cMsg").className="msg "+(ok?"ok":"ko")}
$("cForm").addEventListener("submit",e=>{e.preventDefault();if(!C||C.done)return;const g=$("cGuess").value;if(!norm(g))return;
  const i=C.sel,s=C.slots[i];if(s.st!=="todo")return;
  if(isMatch(g,s.p)){const p=cFound(i);cMsg(`${s.p.name} · +${p} pts`,true)}
  else{const j=C.slots.findIndex((o,k)=>k!==i&&o.st==="todo"&&isMatch(g,o.p));
    if(j>=0){const p=cFound(j);cMsg(`${C.slots[j].p.name} est bien dans la compo, en ${C.slots[j].pos.toLowerCase()}. +${p} pts`,true)}
    else if(C.slots.some(o=>o.st==="ok"&&isMatch(g,o.p)))cMsg("Déjà trouvé. Cherche un autre joueur.",false);
    else{s.tries--;s.missed++;if(s.tries<=0){s.st="ko";cMsg(`Raté. C'était ${s.p.name}.`,false)}else cMsg(`Raté. Encore ${s.tries} essai${s.tries>1?"s":""} pour ce poste.`,false)}}
  $("cGuess").value="";
  if(!C.slots.some(o=>o.st==="todo")){cFinish();return}
  cSelect(C.slots[C.sel].st==="todo"?C.sel:nextTodo(C.sel))});
$("cH1").onclick=()=>{const s=C.slots[C.sel];if(s.st!=="todo"||!s.hints||s.h1)return;s.h1=true;s.hints--;s.used++;
  s.clues.push("Initiales : "+s.p.name.split(/\s+/).map(w=>w[0].toUpperCase()+".").join(" "));cPanel()};
$("cH2").onclick=()=>{const s=C.slots[C.sel];if(s.st!=="todo"||!s.hints||s.h2)return;s.h2=true;s.hints--;s.used++;
  s.clues.push(s.p.name.split(/\s+/).map(w=>w[0].toUpperCase()+"_".repeat(w.length-1)).join("  "));cPanel()};
$("cGive").onclick=()=>{if(!C||C.done)return;C.slots.forEach(s=>{if(s.st==="todo"){s.st="ko";s.skipped=true}});cFinish()};

function cFinish(){C.done=true;SEEN_C.add(cKey(C.m));saveSeen();C.time=Math.round(elapsed());stopTimer();$("cTime").textContent=fmt(C.time);
  const found=C.slots.filter(s=>s.st==="ok").length,all=found===11;
  if(all){C.bonus=Math.round(150*CDIFF[CS.diff].mult);C.score+=C.bonus}
  cRender();$("cPanel").hidden=true;$("cEnd").hidden=false;$("history").hidden=false;
  const hist=C.slots.map(s=>({name:s.p.name,pos:s.pos,ok:s.st==="ok",pts:s.pts,skipped:s.skipped}));
  if(!C.saved){C.saved=true;GAMES.unshift({game:"compo",date:Date.now(),score:C.score,found,played:11,time:C.time,label:`${C.m.team} ${C.m.year} · ${shortComp(C.m.comp)}`,s:{diff:CS.diff},hist});
    GAMES=GAMES.slice(0,100);try{localStorage.setItem("parcours_games",JSON.stringify(GAMES))}catch(e){}renderHistory()}
  if(C.score>bestC){bestC=C.score;try{localStorage.setItem("compo_best",bestC)}catch(e){}}
  showBest();
  $("cEScore").textContent=C.score+" pts";
  $("cELine").textContent=`${found}/11 trouvés en ${fmt(C.time)}.`+(all?` Compo complète : +${C.bonus} pts de bonus.`:"")+` Record : ${bestC} pts.`;
  $("cETable").innerHTML=histRows(hist);cRefresh()}
$("cStart").onclick=cStart;
$("cAgain").onclick=cStart;
$("cSettings").onclick=()=>{$("cEnd").hidden=true;$("cGame").hidden=true;$("cSetup").hidden=false;$("history").hidden=false;window.scrollTo(0,0)};

// Clubs : lus dans data/clubs.json (voir src/donnees.js)
const CLUB_TXT=clubsEnTexte(donneesClubs);
// ===== Carrière · Où ? =====
const CCOL={R:"#d4202a",W:"#ffffff",B:"#1f4fa8",SK:"#6cabdd",K:"#111111",Y:"#f5c518",G:"#1d7a3a",O:"#f07d1a",P:"#5a2d82",NV:"#0b1f4b",BG:"#7a1f3d",GR:"#8a8f94",GD:"#c9a227"};
const CLUBS={};CLUB_TXT.trim().split("\n").forEach(l=>{const [n,c,a,b]=l.split(";");const col=x=>x?(x[0]==="#"?x:CCOL[x]):null;CLUBS[n]={country:c,c1:col(a),c2:col(b)}});
const CLUB_AL=aliasClubs(donneesClubs);
const STOP=new Set(["fc","ac","as","sc","cf","ss","afc","cd","rc","club","de","du","des","la","le","the","sv","vfb","vfl","tsg"]);
const cn=s=>norm(s).split(" ").filter(w=>w&&!STOP.has(w)).join(" ");
const CKEYS={};
function clubKeys(n){if(!CKEYS[n]){const k=new Set([cn(n),norm(n)]);(CLUB_AL[n]||"").split(",").forEach(a=>{if(a)k.add(cn(a))});CKEYS[n]=[...k].filter(Boolean)}return CKEYS[n]}
function clubExact(g,n){return clubKeys(n).includes(g)}
function clubFuzzy(g,n){return clubKeys(n).some(k=>{const tol=k.length>=9?2:k.length>=5?1:0;return tol&&lev(g,k)<=tol})}

const ODIFF={facile:{err:6,mult:1,colors:true,txt:"6 erreurs autorisées par joueur, tous les indices."},
             moyen:{err:4,mult:1.5,colors:true,txt:"4 erreurs par joueur. Points ×1,5."},
             expert:{err:2,mult:2,colors:false,txt:"2 erreurs par joueur, pas d'indice couleurs. Points ×2."}};
const HCOST={pays:10,init:15,lettre:10,couleurs:30};
const OS={diff:"facile",fame:"all",nat:"all",rounds:10};
let SEEN_O=new Set();try{SEEN_O=new Set(JSON.parse(localStorage.getItem("seen_ou")||"[]"))}catch(e){}
function saveSeenO(){try{localStorage.setItem("seen_ou",JSON.stringify([...SEEN_O]))}catch(e){}}
function oPool(){return PLAYERS.filter(p=>p.clubs.length>=3&&!SEEN_O.has(p.name)&&(OS.fame==="all"||p.fame==+OS.fame)&&(OS.nat==="all"||(OS.nat==="fr"?p.nat==="France":p.nat!=="France")))}
function oRefresh(){$("oDiffHint").textContent=ODIFF[OS.diff].txt;const n=oPool().length;
  $("oPool").textContent=n?`${n} joueurs jamais joués avec ces filtres`+(n<OS.rounds?` : la partie en fera ${n}.`:"."):"Tu as déjà joué tous les joueurs de ces filtres. Change les filtres ou remets le compteur à zéro.";
  $("oReset").hidden=!SEEN_O.size;$("oStart").disabled=n===0}
document.querySelectorAll(".seg[data-o]").forEach(seg=>seg.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;seg.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));OS[seg.dataset.o]=seg.dataset.o==="rounds"?+b.dataset.v:b.dataset.v;oRefresh()}));

let O=null;
const isL=ch=>/[\p{L}\p{N}]/u.test(ch);
function oStart(){const list=shuffle(oPool()).slice(0,OS.rounds);if(!list.length)return;O={list,i:0,score:0,clubsFound:0,hist:[],saved:false};
  $("oSetup").hidden=true;$("oEnd").hidden=true;$("history").hidden=true;$("oGame").hidden=false;oNew()}
function oNew(){const p=O.list[O.i];
  O.r={p,err:ODIFF[OS.diff].err,done:false,sel:0,pts:0,
    slots:p.clubs.map(c=>({club:c,info:CLUBS[c]||{country:null},st:"todo",rev:new Set(),pays:false,coul:false,used:0,pts:0}))};
  $("oName").textContent=p.name;$("oMeta").textContent=`${p.pos} · ${p.nat} · ${p.clubs.length} étapes de carrière`;
  $("oMsg").textContent="";$("oMsg").className="msg";$("oGuess").value="";$("oPlay").hidden=false;$("oResult").hidden=true;
  oRender();setTimeout(()=>{try{$("oGuess").focus({preventScroll:true})}catch(e){}},0)}
function pattern(s){const name=s.club;return [...name].map((ch,i)=>!isL(ch)?ch:(s.st!=="todo"||s.rev.has(i)?ch:"_")).join("")}
function shirt(c1,c2){return `<svg width="34" height="28" viewBox="0 0 120 100" aria-hidden="true"><path d="M38 8 L60 26 L82 8 L100 14 L116 34 L102 44 L94 36 L94 92 L26 92 L26 36 L18 44 L4 34 L20 14 Z" fill="${c1}" stroke="#14201a" stroke-width="5" stroke-linejoin="round"/><path d="M20 14 L4 34 L18 44 L26 36 Z M100 14 L116 34 L102 44 L94 36 Z" fill="${c2}" stroke="#14201a" stroke-width="5" stroke-linejoin="round"/></svg>`}
function oRender(){const r=O.r;
  $("oSlots").innerHTML=r.slots.map((s,i)=>{const chips=[];
    if(s.pays&&s.info.country)chips.push(`<span class="clue">${esc(s.info.country)}</span>`);
    if(s.coul&&s.info.c1)chips.push(`<span class="clue swatch">${shirt(s.info.c1,s.info.c2||s.info.c1)}</span>`);
    const showPat=s.st==="todo"&&s.rev.size>0;
    const body=s.st==="todo"?(showPat?`<span class="pat">${esc(pattern(s))}</span>`:`<span class="q">?</span>`):`<span class="cname">${esc(s.club)}</span>`;
    const tag=s.st==="ok"?`<span class="pts">+${s.pts}</span>`:s.st==="ko"?`<span class="miss">Manqué</span>`:"";
    return `<button type="button" class="oslot ${s.st}${i===r.sel&&!r.done?" sel":""}" data-i="${i}"><span class="onum">${i+1}</span>${body}${chips.length?`<span class="ochips">${chips.join("")}</span>`:""}${tag}</button>`}).join("");
  const found=r.slots.filter(s=>s.st==="ok").length;
  $("oScore").textContent=O.score;$("oRound").textContent=`${Math.min(O.i+1,O.list.length)}/${O.list.length}`;$("oFound").textContent=`${found}/${r.slots.length}`;
  $("oBar").style.width=(O.i/O.list.length*100)+"%";
  $("oLives").textContent=`Erreurs restantes : ${"●".repeat(r.err)}${"○".repeat(ODIFF[OS.diff].err-r.err)}`;
  const s=r.slots[r.sel],todo=s&&s.st==="todo"&&!r.done,info=s?s.info:{};
  $("oSel").textContent=todo?`Indices pour le club n°${r.sel+1}`:"Touche un club encore à trouver pour demander un indice";
  $("oHPays").disabled=!todo||s.pays||!info.country;
  $("oHInit").disabled=!todo||s.init;
  $("oHLettre").disabled=!todo||![...s.club].some((ch,i)=>isL(ch)&&!s.rev.has(i));
  $("oHCoul").disabled=!todo||s.coul||!info.c1||!ODIFF[OS.diff].colors;
  $("oHCoul").textContent=info.c1||!todo?"Couleurs du maillot (−30)":"Couleurs indisponibles"}
$("oSlots").addEventListener("click",e=>{const b=e.target.closest(".oslot");if(!b||!O||O.r.done)return;O.r.sel=+b.dataset.i;oRender()});
function oSlotPts(s){return Math.max(5,Math.round(40*ODIFF[OS.diff].mult*FAME_MULT[O.r.p.fame]-s.used))}
function oMsg(t,ok){$("oMsg").textContent=t;$("oMsg").className="msg "+(ok?"ok":"ko")}
$("oForm").addEventListener("submit",e=>{e.preventDefault();const r=O&&O.r;if(!r||r.done)return;const raw=$("oGuess").value;const g=cn(raw);if(!g)return;
  const todo=r.slots.filter(s=>s.st==="todo");
  let hit=todo.find(s=>clubExact(g,s.club))||todo.find(s=>clubFuzzy(g,s.club));
  if(hit){const same=r.slots.filter(s=>s.st==="todo"&&s.club===hit.club);let gain=0;
    same.forEach(s=>{s.pts=oSlotPts(s);s.st="ok";gain+=s.pts});O.score+=gain;O.clubsFound+=same.length;r.pts+=gain;
    oMsg(`${hit.club}${same.length>1?` (×${same.length})`:""} · +${gain} pts`,true);
    const cur=r.slots[r.sel];if(cur.st!=="todo"){const n=r.slots.findIndex(s=>s.st==="todo");if(n>=0)r.sel=n}}
  else if(r.slots.some(s=>s.st==="ok"&&(clubExact(g,s.club)||clubFuzzy(g,s.club))))oMsg("Déjà trouvé.",false);
  else{r.err--;oMsg(r.err>0?`Pas dans sa carrière. Encore ${r.err} erreur${r.err>1?"s":""} possible${r.err>1?"s":""}.`:"Plus d'erreur possible.",false)}
  $("oGuess").value="";
  if(!r.slots.some(s=>s.st==="todo"))oEnd(true);else if(r.err<=0)oEnd(false);else oRender()});
function useHint(kind,fn){const r=O.r,s=r.slots[r.sel];if(!s||s.st!=="todo"||r.done)return;fn(s);s.used+=HCOST[kind];oRender()}
$("oHPays").onclick=()=>useHint("pays",s=>{s.pays=true});
$("oHInit").onclick=()=>useHint("init",s=>{s.init=true;[...s.club].forEach((ch,i,a)=>{if(isL(ch)&&(i===0||!isL(a[i-1])))s.rev.add(i)})});
$("oHLettre").onclick=()=>useHint("lettre",s=>{const hid=[...s.club].map((ch,i)=>isL(ch)&&!s.rev.has(i)?i:-1).filter(i=>i>=0);if(hid.length)s.rev.add(hid[Math.random()*hid.length|0])});
$("oHCoul").onclick=()=>useHint("couleurs",s=>{s.coul=true});
$("oSkip").onclick=()=>{if(O&&!O.r.done)oEnd(false)};
function oEnd(all){const r=O.r;r.done=true;let bonus=0;
  if(all){bonus=Math.round(50*ODIFF[OS.diff].mult);O.score+=bonus;r.pts+=bonus}
  r.slots.forEach(s=>{if(s.st==="todo")s.st="ko"});
  SEEN_O.add(r.p.name);saveSeenO();
  const found=r.slots.filter(s=>s.st==="ok").length,n=r.slots.length;
  O.hist.push({name:r.p.name,pos:`${found}/${n} clubs`,ok:found===n,res:found===n?"Complète":found?"Partielle":"Ratée",pts:r.pts});
  oRender();$("oPlay").hidden=true;$("oResult").hidden=false;
  $("oRMsg").innerHTML=`${found}/${n} clubs trouvés <span class="pts">+${r.pts} pts</span>`+(all?` · bonus carrière complète +${bonus}`:"");
  $("oRMsg").className="msg "+(found===n?"ok":found?"":"ko");
  $("oNext").textContent=O.i+1>=O.list.length?"Voir le bilan":"Joueur suivant";setTimeout(()=>$("oNext").focus(),0)}
$("oNext").onclick=()=>{O.i++;if(O.i>=O.list.length)oFinish();else oNew()};
$("oQuit").onclick=()=>oFinish();
function oFinish(){$("oGame").hidden=true;$("oEnd").hidden=false;$("history").hidden=false;
  if(!O.saved&&O.hist.length){O.saved=true;const found=O.hist.filter(h=>h.ok).length;
    GAMES.unshift({game:"ou",date:Date.now(),score:O.score,found,played:O.hist.length,clubs:O.clubsFound,s:{...OS},hist:O.hist});GAMES=GAMES.slice(0,100);
    try{localStorage.setItem("parcours_games",JSON.stringify(GAMES))}catch(e){}renderHistory()}
  if(O.score>bestO){bestO=O.score;try{localStorage.setItem("ou_best",bestO)}catch(e){}}
  showBest();
  $("oEScore").textContent=O.score+" pts";
  $("oELine").textContent=`${O.clubsFound} clubs trouvés, ${O.hist.filter(h=>h.ok).length} carrière${O.hist.filter(h=>h.ok).length>1?"s":""} complète${O.hist.filter(h=>h.ok).length>1?"s":""} sur ${O.hist.length}. Record : ${bestO} pts.`;
  $("oETable").innerHTML=histRows(O.hist);oRefresh()}
$("oStart").onclick=oStart;$("oAgain").onclick=oStart;
$("oSettings").onclick=()=>{$("oEnd").hidden=true;$("oSetup").hidden=false;$("history").hidden=false};

function twoStep(btn,label,fn){btn.onclick=()=>{if(btn.dataset.arm){delete btn.dataset.arm;btn.textContent=label;fn()}else{btn.dataset.arm="1";btn.textContent="Confirmer : tout remettre à zéro";setTimeout(()=>{if(btn.dataset.arm){delete btn.dataset.arm;btn.textContent=label}},4000)}}}
twoStep($("pReset"),"Remettre les joueurs joués à zéro",()=>{SEEN_P.clear();saveSeen();refresh()});
twoStep($("oReset"),"Remettre les joueurs joués à zéro",()=>{SEEN_O.clear();saveSeenO();oRefresh()});
twoStep($("cReset"),"Remettre les compos jouées à zéro",()=>{SEEN_C.clear();saveSeen();cRefresh()});
try{if(localStorage.getItem("seen_init")!=="1"){GAMES.forEach(g=>{if((g.game||"parcours")==="parcours")(g.hist||[]).forEach(h=>SEEN_P.add(h.name));else{const c=COMPOS.find(c=>`${c.team} ${c.year} · ${shortComp(c.comp)}`===g.label);if(c)SEEN_C.add(cKey(c))}});saveSeen();localStorage.setItem("seen_init","1")}}catch(e){}
go("menu");

