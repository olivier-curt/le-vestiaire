// Navigation entre le menu et les trois jeux.
import { $ } from "./commun/dom.js";
import { etat } from "./commun/etat.js";
import { renderHistory, showBest } from "./commun/historique.js";
import { refresh } from "./jeux/qui.js";
import { oRefresh } from "./jeux/ou.js";
import { cRefresh, stopTimer } from "./jeux/compo.js";

export function go(v) {
  etat.ecran = v;
  $("menu").hidden = v !== "menu";
  $("pApp").hidden = v !== "parcours";
  $("cApp").hidden = v !== "compo";
  $("oApp").hidden = v !== "ou";
  $("back").hidden = v === "menu";
  $("h1").innerHTML =
    {
      parcours: "Carrière · <span>Qui ?</span>",
      ou: "Carrière · <span>Où ?</span>",
      compo: "La <span>Compo</span>",
    }[v] || "Le <span>Vestiaire</span>";
  stopTimer();
  if (v === "parcours") {
    $("setup").hidden = false;
    $("game").hidden = true;
    $("end").hidden = true;
    refresh();
  }
  if (v === "ou") {
    $("oSetup").hidden = false;
    $("oGame").hidden = true;
    $("oEnd").hidden = true;
    oRefresh();
  }
  if (v === "compo") {
    $("cSetup").hidden = false;
    $("cGame").hidden = true;
    $("cEnd").hidden = true;
    cRefresh();
  }
  $("history").hidden = false;
  renderHistory();
  showBest();
  window.scrollTo(0, 0);
}
document.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
$("back").onclick = () => go("menu");
