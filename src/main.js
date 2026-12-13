// Le Vestiaire : point d'entrée de l'app.
import { GAMES } from "./commun/historique.js";
import { SEEN_P, SEEN_C, saveSeen } from "./commun/vus.js";
import { COMPOS, shortComp, cKey } from "./jeux/compo.js";
import { go } from "./navigation.js";

// Une seule fois : marquer comme déjà joués les joueurs et compos des parties
// enregistrées avant l'apparition de ce compteur.
try {
  if (localStorage.getItem("seen_init") !== "1") {
    GAMES.forEach((g) => {
      if ((g.game || "parcours") === "parcours") (g.hist || []).forEach((h) => SEEN_P.add(h.name));
      else {
        const c = COMPOS.find((c) => `${c.team} ${c.year} · ${shortComp(c.comp)}` === g.label);
        if (c) SEEN_C.add(cKey(c));
      }
    });
    saveSeen();
    localStorage.setItem("seen_init", "1");
  }
} catch (e) {}
go("menu");
