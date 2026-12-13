// Jeu « Carrière · Qui ? » : retrouver le joueur à partir de ses clubs.
import { $, twoStep } from "../commun/dom.js";
import { norm, shuffle } from "../commun/texte.js";
import { PLAYERS, FAME_MULT, isMatch } from "../commun/joueurs.js";
import { SEEN_P, saveSeen } from "../commun/vus.js";
import { ajouterPartie, records, enregistrerRecord, histRows, showBest } from "../commun/historique.js";

const DIFF = {
  facile: { tries: 3, hints: 3, mult: 1, txt: "3 essais, indices illimités ou presque (3)." },
  moyen: { tries: 2, hints: 1, mult: 1.5, txt: "2 essais, 1 indice. Points ×1,5." },
  expert: { tries: 1, hints: 0, mult: 2, txt: "1 seul essai, aucun indice. Points ×2." },
};
const S = { diff: "facile", fame: "all", nat: "all", rounds: 20, nClubs: 3 };
function pool() {
  return PLAYERS.filter(
    (p) =>
      !SEEN_P.has(p.name) &&
      (S.fame === "all" || p.fame == +S.fame) &&
      (S.nat === "all" || (S.nat === "fr" ? p.nat === "France" : p.nat !== "France")),
  );
}

document.querySelectorAll(".seg[data-k]").forEach((seg) =>
  seg.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    S[seg.dataset.k] = seg.dataset.k === "rounds" ? +b.dataset.v : b.dataset.v;
    refresh();
  }),
);
$("nClubs").addEventListener("input", (e) => {
  S.nClubs = +e.target.value;
  refresh();
});
export function refresh() {
  $("nClubsOut").textContent = S.nClubs >= 7 ? "Tous" : S.nClubs;
  $("diffHint").textContent = DIFF[S.diff].txt;
  const n = pool().length;
  $("pool").textContent = n
    ? `${n} joueurs jamais joués avec ces filtres` + (n < S.rounds ? ` : la partie en fera ${n}.` : ".")
    : "Tu as déjà joué tous les joueurs de ces filtres. Change les filtres ou remets le compteur à zéro.";
  $("pSeen").textContent = SEEN_P.size
    ? `${SEEN_P.size} joueurs déjà joués sur ${PLAYERS.length}. Ils ne reviendront pas.`
    : `${PLAYERS.length} joueurs dans la base.`;
  $("pReset").hidden = !SEEN_P.size;
  $("start").disabled = n === 0;
}
refresh();

let G = null;
function startGame() {
  const list = shuffle(pool()).slice(0, S.rounds);
  G = { list, i: 0, score: 0, found: 0, hist: [], saved: false };
  $("setup").hidden = true;
  $("end").hidden = true;
  $("history").hidden = true;
  $("game").hidden = false;
  newRound();
}
function newRound() {
  const p = G.list[G.i],
    len = p.clubs.length,
    n = S.nClubs >= 7 ? len : Math.min(S.nClubs, len);
  const idx = shuffle([...Array(len).keys()]).slice(0, n);
  G.r = {
    p,
    shown: new Set(idx),
    tries: DIFF[S.diff].tries,
    hints: DIFF[S.diff].hints,
    used: 0,
    info: false,
    missed: 0,
    done: false,
  };
  $("clues").innerHTML = "";
  $("msg").textContent = "";
  $("msg").className = "msg";
  $("guess").value = "";
  $("playZone").hidden = false;
  $("result").hidden = true;
  renderCareer();
  updateBoard();
  updHintBtns();
  setTimeout(() => $("guess").focus(), 0);
}
function renderCareer(reveal) {
  const r = G.r;
  $("career").innerHTML = r.p.clubs
    .map((c, i) => {
      const on = r.shown.has(i);
      if (on) return `<li class="club"><span>${c}</span></li>`;
      if (reveal) return `<li class="club rev"><span>${c}</span></li>`;
      return `<li class="club hid"><span>?</span></li>`;
    })
    .join("");
}
function updHintBtns() {
  const r = G.r,
    hidden = r.p.clubs.length - r.shown.size;
  $("hClub").disabled = !r.hints || !hidden;
  $("hInfo").disabled = !r.hints || r.info;
  $("hClub").textContent = "Révéler un club" + (r.hints ? " (−15)" : "");
  $("hInfo").textContent = "Poste + nationalité" + (r.hints ? " (−15)" : "");
}
function updateBoard() {
  $("sScore").textContent = G.score;
  $("sRound").textContent = Math.min(G.i + 1, G.list.length) + "/" + G.list.length;
  $("sFound").textContent = G.found;
  $("bar").style.width = (G.i / G.list.length) * 100 + "%";
}
function points() {
  const r = G.r,
    hidden = r.p.clubs.length - r.shown.size;
  let pts = (100 + hidden * 20) * DIFF[S.diff].mult * FAME_MULT[r.p.fame];
  pts *= Math.pow(0.6, r.missed);
  pts -= r.used * 15;
  return Math.max(10, Math.round(pts));
}
$("hClub").onclick = () => {
  const r = G.r;
  const hid = r.p.clubs.map((_, i) => i).filter((i) => !r.shown.has(i));
  if (!hid.length || !r.hints) return;
  r.shown.add(hid[(Math.random() * hid.length) | 0]);
  r.hints--;
  r.used++;
  renderCareer();
  updHintBtns();
};
$("hInfo").onclick = () => {
  const r = G.r;
  if (r.info || !r.hints) return;
  r.info = true;
  r.hints--;
  r.used++;
  $("clues").innerHTML = `<span class="clue">${r.p.pos}</span><span class="clue">${r.p.nat}</span>`;
  updHintBtns();
};
$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  const r = G.r;
  if (r.done) return;
  const g = $("guess").value;
  if (!norm(g)) return;
  if (isMatch(g, r.p)) {
    const pts = points();
    G.score += pts;
    G.found++;
    end(true, pts);
  } else {
    r.tries--;
    r.missed++;
    if (r.tries <= 0) end(false, 0);
    else {
      $("msg").textContent = `Raté. Encore ${r.tries} essai${r.tries > 1 ? "s" : ""}.`;
      $("msg").className = "msg ko";
      $("guess").select();
    }
  }
});
$("skip").onclick = () => {
  if (!G.r.done) end(false, 0, true);
};
function end(ok, pts, skipped) {
  const r = G.r;
  r.done = true;
  SEEN_P.add(r.p.name);
  saveSeen();
  G.hist.push({ name: r.p.name, ok, pts, skipped });
  renderCareer(true);
  $("playZone").hidden = true;
  $("result").hidden = false;
  $("rMsg").innerHTML = ok ? `Trouvé <span class="pts">+${pts} pts</span>` : skipped ? "Passé" : "Perdu";
  $("rMsg").className = "msg " + (ok ? "ok" : "ko");
  $("rName").textContent = r.p.name;
  $("next").textContent = G.i + 1 >= G.list.length ? "Voir le bilan" : "Joueur suivant";
  updateBoard();
  setTimeout(() => $("next").focus(), 0);
}
$("next").onclick = () => {
  G.i++;
  if (G.i >= G.list.length) finish();
  else newRound();
};
$("quit").onclick = finish;
function finish() {
  $("game").hidden = true;
  $("end").hidden = false;
  $("history").hidden = false;
  $("bar").style.width = "100%";
  if (!G.saved && G.hist.length) {
    G.saved = true;
    ajouterPartie({
      game: "parcours",
      date: Date.now(),
      score: G.score,
      found: G.found,
      played: G.hist.length,
      s: { ...S },
      hist: G.hist,
    });
  }
  if (G.score > records.parcours) {
    enregistrerRecord("parcours", G.score);
    showBest();
  }
  $("eScore").textContent = G.score + " pts";
  $("eLine").textContent =
    `${G.found} trouvé${G.found > 1 ? "s" : ""} sur ${G.hist.length} joué${G.hist.length > 1 ? "s" : ""}. Record : ${records.parcours} pts.`;
  $("eTable").innerHTML = histRows(G.hist);
}
$("again").onclick = startGame;
$("settings").onclick = () => {
  $("end").hidden = true;
  $("setup").hidden = false;
  $("history").hidden = false;
};
$("start").onclick = startGame;
twoStep($("pReset"), "Remettre les joueurs joués à zéro", () => {
  SEEN_P.clear();
  saveSeen();
  refresh();
});
