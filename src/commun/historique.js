// Historique des parties et records, communs aux trois jeux (sauvegardés dans le téléphone).
import { $, esc } from "./dom.js";
import { fmt } from "./texte.js";
import { etat } from "./etat.js";

export const GNAME = { parcours: "Carrière · Qui ?", ou: "Carrière · Où ?", compo: "La Compo" };
// Meilleur score de chaque jeu, et la clé où il est sauvegardé.
const CLES_RECORDS = { parcours: "parcours_best", compo: "compo_best", ou: "ou_best" };
export const records = { parcours: 0, compo: 0, ou: 0 };
for (const jeu in CLES_RECORDS) {
  try {
    records[jeu] = +localStorage.getItem(CLES_RECORDS[jeu]) || 0;
  } catch (e) {}
}
export function enregistrerRecord(jeu, score) {
  records[jeu] = score;
  try {
    localStorage.setItem(CLES_RECORDS[jeu], score);
  } catch (e) {}
}

// Les 100 dernières parties, tous jeux confondus (la clé garde son nom historique).
export let GAMES = [];
try {
  GAMES = JSON.parse(localStorage.getItem("parcours_games") || "[]");
} catch (e) {
  GAMES = [];
}
export function ajouterPartie(partie) {
  GAMES.unshift(partie);
  GAMES = GAMES.slice(0, 100);
  try {
    localStorage.setItem("parcours_games", JSON.stringify(GAMES));
  } catch (e) {}
  renderHistory();
}

const LBL = {
  diff: { facile: "Facile", moyen: "Moyen", expert: "Expert" },
  fame: { 1: "Stars", 2: "Connus", 3: "Peu connus", all: "Mélange" },
  nat: { fr: "Français", etr: "Étrangers", all: "Toutes nationalités" },
};
export function histRows(h) {
  return h
    .map(
      (x, i) =>
        `<tr><td class="n">${i + 1}</td><td>${x.pos ? '<span class="hint">' + esc(x.pos) + "</span><br>" : ""}${esc(x.name)}</td><td>${x.res || (x.ok ? "Trouvé" : x.skipped ? (x.pos ? "Révélé" : "Passé") : "Raté")}</td><td class="n">${x.pts}</td></tr>`,
    )
    .join("");
}
export function renderHistory() {
  const el = $("hList");
  const list = etat.ecran === "menu" ? GAMES : GAMES.filter((g) => (g.game || "parcours") === etat.ecran);
  $("hTitle").textContent =
    etat.ecran === "menu" ? "Historique des parties" : "Historique · " + GNAME[etat.ecran];
  if (!list.length) {
    el.innerHTML =
      '<div class="hint">Aucune partie enregistrée pour l\'instant. Chaque partie terminée apparaîtra ici avec son bilan.</div>';
    return;
  }
  const top = {};
  GAMES.forEach((g) => {
    const k = g.game || "parcours";
    top[k] = Math.max(top[k] || 0, g.score);
  });
  el.innerHTML = list
    .map((g) => {
      const k = g.game || "parcours",
        d = new Date(g.date);
      const ds =
        d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) +
        " · " +
        d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      const meta =
        k === "compo"
          ? `${esc(g.label)} · ${LBL.diff[g.s.diff]} · ${fmt(g.time)}`
          : k === "ou"
            ? `${g.clubs || 0} clubs trouvés · ${LBL.diff[g.s.diff]} · ${LBL.fame[g.s.fame]} · ${LBL.nat[g.s.nat]}`
            : `${LBL.diff[g.s.diff]} · ${LBL.fame[g.s.fame]} · ${LBL.nat[g.s.nat]} · ${g.s.nClubs >= 7 ? "Tous les clubs" : g.s.nClubs + " club" + (g.s.nClubs > 1 ? "s" : "")}`;
      const gn = etat.ecran === "menu" ? `<span class="gn">${GNAME[k]}</span>` : "";
      return `<details class="game"><summary>${gn}<span class="gs">${g.score} pts</span><span class="gd">${g.found}/${g.played} ${k === "ou" ? "carrières complètes" : "trouvés"}</span>${g.score === top[k] && top[k] > 0 ? '<span class="rec">Record</span>' : ""}<span class="gm">${ds} · ${meta}</span></summary><div class="tw"><table><thead><tr><th>#</th><th>Joueur</th><th>Résultat</th><th style="text-align:right">Pts</th></tr></thead><tbody>${histRows(g.hist)}</tbody></table></div></details>`;
    })
    .join("");
}
renderHistory();
export function showBest() {
  const b = records[etat.ecran];
  $("best").textContent = etat.ecran === "menu" ? "" : "Record : " + (b ? b + " pts" : "—");
  $("mRecO").textContent = records.ou ? "Record " + records.ou + " pts" : "";
  $("mRecP").textContent = records.parcours ? "Record " + records.parcours + " pts" : "";
  $("mRecC").textContent = records.compo ? "Record " + records.compo + " pts" : "";
}
