// Jeu « La Compo » : retrouver les 11 titulaires d'une finale.
import donneesCompos from "../../data/compos.json";
import { composEnLignes } from "../donnees.js";
import { $, esc, twoStep } from "../commun/dom.js";
import { norm, fmt } from "../commun/texte.js";
import { isMatch } from "../commun/joueurs.js";
import { SEEN_C, saveSeen } from "../commun/vus.js";
import { ajouterPartie, records, enregistrerRecord, histRows, showBest } from "../commun/historique.js";
import { FORMS } from "./compo-systemes.js";

const LDC = "Finale de la Ligue des champions",
  CDM = "Finale de la Coupe du monde",
  EURO = "Finale de l'Euro";
// Compos : lues dans data/compos.json (voir src/donnees.js)
const CRAW = composEnLignes(donneesCompos, { ldc: LDC, cdm: CDM, euro: EURO });

export const COMPOS = CRAW.map((a, i) => ({
  id: i,
  team: a[0],
  comp: a[1],
  year: a[2],
  opp: a[3],
  score: a[4],
  place: a[5],
  lvl: a[6],
  form: a[7],
  kit: [a[8], a[9]],
  xi: a[10].split(";").map((x) => {
    const [n, al] = x.split("=");
    return { name: n, alias: al ? al.split(",") : [] };
  }),
}));
const CDIFF = {
  facile: { tries: 3, hints: 2, mult: 1, txt: "3 essais et 2 indices par joueur." },
  moyen: { tries: 2, hints: 1, mult: 1.5, txt: "2 essais et 1 indice par joueur. Points ×1,5." },
  expert: { tries: 1, hints: 0, mult: 2, txt: "1 essai par joueur, aucun indice. Points ×2." },
};
const CS = { diff: "facile", lvl: "all" };
const CTIME = 480;
export const shortComp = (c) => c.replace(/^Finale de (la |l')/, "");
let C = null,
  cTick = null,
  lastId = null;

export const cKey = (c) => c.team + "|" + c.year + "|" + c.comp;
function cPool() {
  return COMPOS.filter((c) => !SEEN_C.has(cKey(c)) && (CS.lvl === "all" || c.lvl == +CS.lvl));
}
export function cRefresh() {
  $("cDiffHint").textContent = CDIFF[CS.diff].txt;
  const list = cPool(),
    sel = $("cMatch"),
    prev = sel.value;
  sel.innerHTML =
    `<option value="rand">Au hasard (${list.length} compo${list.length > 1 ? "s" : ""} jamais jouée${list.length > 1 ? "s" : ""})</option>` +
    list
      .map(
        (c) =>
          `<option value="${c.id}">${esc(c.team)} ${c.year} · ${esc(shortComp(c.comp))} · vs ${esc(c.opp)}</option>`,
      )
      .join("");
  sel.value = list.some((c) => String(c.id) === prev) ? prev : "rand";
  $("cStart").disabled = !list.length;
  $("cSeen").textContent =
    (SEEN_C.size
      ? `${SEEN_C.size} compos déjà jouées sur ${COMPOS.length}. Elles ne reviendront pas.`
      : `${COMPOS.length} compos dans la base.`) +
    (list.length
      ? ""
      : " Plus aucune compo disponible dans ce type : change de type ou remets le compteur à zéro.");
  $("cReset").hidden = !SEEN_C.size;
}
document.querySelectorAll(".seg[data-c]").forEach((seg) =>
  seg.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    CS[seg.dataset.c] = b.dataset.v;
    cRefresh();
  }),
);

export function stopTimer() {
  if (cTick) {
    clearInterval(cTick);
    cTick = null;
  }
}
function elapsed() {
  return (Date.now() - C.t0) / 1000;
}
function speed() {
  return Math.max(0.3, 1 - (elapsed() / CTIME) * 0.7);
}
function cClock() {
  if (!C || C.done) return;
  $("cTime").textContent = fmt(elapsed());
  const f = speed();
  $("cSpeed").textContent = "Bonus vitesse ×" + f.toFixed(2).replace(".", ",");
  $("cBar").style.width = f * 100 + "%";
}
function shortName(n) {
  const w = n.split(" ");
  if (w.length < 2) return n;
  const i = w.findIndex((x, k) => k > 0 && /^(van|de|di|da|mac|del)$/i.test(x));
  return i > 0 ? w.slice(i).join(" ") : w.slice(1).join(" ");
}

function cStart() {
  const list = cPool();
  if (!list.length) return;
  const v = $("cMatch").value;
  let m;
  if (v !== "rand") m = COMPOS[+v];
  else {
    let o = list.filter((c) => c.id !== lastId);
    if (!o.length) o = list;
    m = o[(Math.random() * o.length) | 0];
  }
  lastId = m.id;
  const F = FORMS[m.form],
    D = CDIFF[CS.diff];
  C = {
    m,
    slots: m.xi.map((p, i) => ({
      p,
      x: F[i][0],
      y: F[i][1],
      ab: F[i][2],
      pos: F[i][3],
      tries: D.tries,
      hints: D.hints,
      used: 0,
      missed: 0,
      clues: [],
      h1: false,
      h2: false,
      st: "todo",
      pts: 0,
      skipped: false,
    })),
    sel: 0,
    t0: Date.now(),
    score: 0,
    done: false,
    saved: false,
    bonus: 0,
    time: 0,
  };
  $("cSetup").hidden = true;
  $("cEnd").hidden = true;
  $("history").hidden = true;
  $("cGame").hidden = false;
  $("cPanel").hidden = false;
  $("cComp").textContent = m.comp + " " + m.year;
  $("cTeam").textContent = m.team;
  $("cMeta").textContent = `Contre ${m.opp} · ${m.score} · ${m.place} · ${m.form}`;
  $("pitch").style.setProperty("--kit", m.kit[0]);
  $("pitch").style.setProperty("--kit-ink", m.kit[1]);
  $("cMsg").textContent = "";
  $("cGuess").value = "";
  stopTimer();
  cTick = setInterval(cClock, 1000);
  cClock();
  cSelect(0);
  window.scrollTo(0, 0);
}

function cRender() {
  $("pitchSlots").innerHTML = C.slots
    .map(
      (s, i) =>
        `<button type="button" class="slot ${s.st}${i === C.sel && !C.done ? " sel" : ""}" style="left:${s.x}%;top:${s.y}%" data-i="${i}" aria-label="${esc(s.pos)}${s.st !== "todo" ? " : " + esc(s.p.name) : ""}"><span class="shirt">${s.ab}</span><span class="nm">${s.st === "todo" ? "?" : esc(shortName(s.p.name))}</span></button>`,
    )
    .join("");
  $("cScore").textContent = C.score;
  $("cFound").textContent = C.slots.filter((s) => s.st === "ok").length + "/11";
}
function cPanel() {
  const s = C.slots[C.sel];
  $("cPos").textContent = s.pos;
  $("cState").textContent =
    s.st === "ok"
      ? `Trouvé : ${s.p.name} (+${s.pts} pts)`
      : s.st === "ko"
        ? `Raté : c'était ${s.p.name}`
        : `${s.tries} essai${s.tries > 1 ? "s" : ""} restant${s.tries > 1 ? "s" : ""} · ${s.hints} indice${s.hints > 1 ? "s" : ""} disponible${s.hints > 1 ? "s" : ""}`;
  $("cClues").innerHTML = s.clues.map((c) => `<span class="clue mono">${esc(c)}</span>`).join("");
  const todo = s.st === "todo";
  $("cForm").hidden = !todo;
  $("cH1").disabled = !todo || !s.hints || s.h1;
  $("cH2").disabled = !todo || !s.hints || s.h2;
  const lab = CDIFF[CS.diff].hints ? " (−25)" : "";
  $("cH1").textContent = "Initiales" + lab;
  $("cH2").textContent = "Lettres" + lab;
}
function cSelect(i) {
  C.sel = i;
  cRender();
  cPanel();
  if (C.slots[i].st === "todo" && !C.done)
    setTimeout(() => {
      try {
        $("cGuess").focus({ preventScroll: true });
      } catch (e) {}
    }, 0);
}
$("pitchSlots").addEventListener("click", (e) => {
  const b = e.target.closest(".slot");
  if (!b || !C || C.done) return;
  $("cMsg").textContent = "";
  cSelect(+b.dataset.i);
});

function cPts(s) {
  return Math.max(
    10,
    Math.round(100 * CDIFF[CS.diff].mult * speed() * Math.pow(0.6, s.missed) - 25 * s.used),
  );
}
function cFound(i) {
  const s = C.slots[i];
  s.pts = cPts(s);
  s.st = "ok";
  C.score += s.pts;
  return s.pts;
}
function nextTodo(from) {
  for (let k = 1; k <= 11; k++) {
    const j = (from + k) % 11;
    if (C.slots[j].st === "todo") return j;
  }
  return from;
}
function cMsg(t, ok) {
  $("cMsg").textContent = t;
  $("cMsg").className = "msg " + (ok ? "ok" : "ko");
}
$("cForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!C || C.done) return;
  const g = $("cGuess").value;
  if (!norm(g)) return;
  const i = C.sel,
    s = C.slots[i];
  if (s.st !== "todo") return;
  if (isMatch(g, s.p)) {
    const p = cFound(i);
    cMsg(`${s.p.name} · +${p} pts`, true);
  } else {
    const j = C.slots.findIndex((o, k) => k !== i && o.st === "todo" && isMatch(g, o.p));
    if (j >= 0) {
      const p = cFound(j);
      cMsg(
        `${C.slots[j].p.name} est bien dans la compo, en ${C.slots[j].pos.toLowerCase()}. +${p} pts`,
        true,
      );
    } else if (C.slots.some((o) => o.st === "ok" && isMatch(g, o.p)))
      cMsg("Déjà trouvé. Cherche un autre joueur.", false);
    else {
      s.tries--;
      s.missed++;
      if (s.tries <= 0) {
        s.st = "ko";
        cMsg(`Raté. C'était ${s.p.name}.`, false);
      } else cMsg(`Raté. Encore ${s.tries} essai${s.tries > 1 ? "s" : ""} pour ce poste.`, false);
    }
  }
  $("cGuess").value = "";
  if (!C.slots.some((o) => o.st === "todo")) {
    cFinish();
    return;
  }
  cSelect(C.slots[C.sel].st === "todo" ? C.sel : nextTodo(C.sel));
});
$("cH1").onclick = () => {
  const s = C.slots[C.sel];
  if (s.st !== "todo" || !s.hints || s.h1) return;
  s.h1 = true;
  s.hints--;
  s.used++;
  s.clues.push(
    "Initiales : " +
      s.p.name
        .split(/\s+/)
        .map((w) => w[0].toUpperCase() + ".")
        .join(" "),
  );
  cPanel();
};
$("cH2").onclick = () => {
  const s = C.slots[C.sel];
  if (s.st !== "todo" || !s.hints || s.h2) return;
  s.h2 = true;
  s.hints--;
  s.used++;
  s.clues.push(
    s.p.name
      .split(/\s+/)
      .map((w) => w[0].toUpperCase() + "_".repeat(w.length - 1))
      .join("  "),
  );
  cPanel();
};
$("cGive").onclick = () => {
  if (!C || C.done) return;
  C.slots.forEach((s) => {
    if (s.st === "todo") {
      s.st = "ko";
      s.skipped = true;
    }
  });
  cFinish();
};

function cFinish() {
  C.done = true;
  SEEN_C.add(cKey(C.m));
  saveSeen();
  C.time = Math.round(elapsed());
  stopTimer();
  $("cTime").textContent = fmt(C.time);
  const found = C.slots.filter((s) => s.st === "ok").length,
    all = found === 11;
  if (all) {
    C.bonus = Math.round(150 * CDIFF[CS.diff].mult);
    C.score += C.bonus;
  }
  cRender();
  $("cPanel").hidden = true;
  $("cEnd").hidden = false;
  $("history").hidden = false;
  const hist = C.slots.map((s) => ({
    name: s.p.name,
    pos: s.pos,
    ok: s.st === "ok",
    pts: s.pts,
    skipped: s.skipped,
  }));
  if (!C.saved) {
    C.saved = true;
    ajouterPartie({
      game: "compo",
      date: Date.now(),
      score: C.score,
      found,
      played: 11,
      time: C.time,
      label: `${C.m.team} ${C.m.year} · ${shortComp(C.m.comp)}`,
      s: { diff: CS.diff },
      hist,
    });
  }
  if (C.score > records.compo) enregistrerRecord("compo", C.score);
  showBest();
  $("cEScore").textContent = C.score + " pts";
  $("cELine").textContent =
    `${found}/11 trouvés en ${fmt(C.time)}.` +
    (all ? ` Compo complète : +${C.bonus} pts de bonus.` : "") +
    ` Record : ${records.compo} pts.`;
  $("cETable").innerHTML = histRows(hist);
  cRefresh();
}
$("cStart").onclick = cStart;
$("cAgain").onclick = cStart;
$("cSettings").onclick = () => {
  $("cEnd").hidden = true;
  $("cGame").hidden = true;
  $("cSetup").hidden = false;
  $("history").hidden = false;
  window.scrollTo(0, 0);
};
twoStep($("cReset"), "Remettre les compos jouées à zéro", () => {
  SEEN_C.clear();
  saveSeen();
  cRefresh();
});
