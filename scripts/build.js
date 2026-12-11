#!/usr/bin/env node
// Construit le site dans dist/ à partir de src/ et des données de data/.
// Les données sont injectées directement dans index.html : l'app reste un seul
// fichier qui marche hors ligne, exactement comme avant.
// Usage : node scripts/build.js
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { charger } = require("./donnees");

const RACINE = path.join(__dirname, "..");
const DIST = path.join(RACINE, "dist");

const COMPETITIONS = {
  ldc: "LDC",   // constantes définies dans src/index.html
  cdm: "CDM",
  euro: "EURO",
};

const js = (v) => JSON.stringify(v);

function blocJoueurs(joueurs) {
  const lignes = joueurs.map((j) =>
    js([j.nom, j.nationalite, j.notoriete, j.poste, j.clubs.join("|"), j.alias.join(",")])
  );
  return "const RAW=[\n" + lignes.join(",\n") + "\n];";
}

function blocCompos(compos) {
  const lignes = compos.map((c) => {
    const xi = c.titulaires
      .map((t) => (t.alias.length ? t.nom + "=" + t.alias.join(",") : t.nom))
      .join(";");
    return "[" + [
      js(c.equipe), COMPETITIONS[c.competition], c.annee, js(c.adversaire), js(c.score),
      js(c.lieu), c.niveau, js(c.systeme), js(c.maillot.couleur), js(c.maillot.texte), js(xi),
    ].join(",") + "]";
  });
  return "const CRAW=[\n" + lignes.join(",\n") + "\n];";
}

function blocClubs(clubs) {
  const lignes = clubs.map((c) => [c.nom, c.pays, c.couleur1 || "", c.couleur2 || ""].join(";"));
  return "const CLUB_TXT=`\n" + lignes.join("\n").replace(/[`\\$]/g, "\\$&") + "\n`;";
}

function blocAliasClubs(clubs) {
  const al = {};
  for (const c of clubs) if (c.alias.length) al[c.nom] = c.alias.join(",");
  return "const CLUB_AL=" + js(al) + ";";
}

function construire() {
  const d = charger();
  let html = fs.readFileSync(path.join(RACINE, "src", "index.html"), "utf8");
  const blocs = {
    JOUEURS: blocJoueurs(d.joueurs),
    COMPOS: blocCompos(d.compos),
    CLUBS: blocClubs(d.clubs),
    CLUBS_ALIAS: blocAliasClubs(d.clubs),
  };
  for (const [cle, bloc] of Object.entries(blocs)) {
    const marque = "/*@@" + cle + "@@*/";
    if (!html.includes(marque)) throw new Error("Marqueur introuvable dans src/index.html : " + marque);
    html = html.replace(marque, () => bloc);
  }

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  fs.writeFileSync(path.join(DIST, "index.html"), html);
  fs.copyFileSync(path.join(RACINE, "src", "manifest.webmanifest"), path.join(DIST, "manifest.webmanifest"));
  fs.cpSync(path.join(RACINE, "src", "icons"), path.join(DIST, "icons"), { recursive: true });

  // Version du cache hors ligne calculée automatiquement : chaque changement
  // du site ou des données force les téléphones à récupérer la nouvelle version.
  const empreinte = crypto.createHash("sha256").update(html).digest("hex").slice(0, 10);
  const sw = fs.readFileSync(path.join(RACINE, "src", "sw.js"), "utf8")
    .replace(/const VERSION = "[^"]*";/, `const VERSION = "vestiaire-${empreinte}";`);
  fs.writeFileSync(path.join(DIST, "sw.js"), sw);

  console.log(
    `Site construit dans dist/ : ${d.joueurs.length} joueurs, ${d.compos.length} compos, ` +
    `${d.clubs.length} clubs (cache vestiaire-${empreinte}).`
  );
}

construire();
