// Lecture des fichiers de données (data/*.json).
"use strict";
const fs = require("fs");
const path = require("path");

const DATA = path.join(__dirname, "..", "data");

function lire(nom) {
  const fichier = path.join(DATA, nom);
  try {
    return JSON.parse(fs.readFileSync(fichier, "utf8"));
  } catch (e) {
    throw new Error(`Impossible de lire data/${nom} : ${e.message}`);
  }
}

function charger() {
  return {
    joueurs: lire("joueurs.json"),
    compos: lire("compos.json"),
    clubs: lire("clubs.json"),
  };
}

module.exports = { charger, DATA };
