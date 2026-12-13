#!/usr/bin/env node
// Vérifie que les données de data/ sont cohérentes.
// Sort en erreur (code 1) s'il y a au moins une erreur ; les avertissements
// sont affichés mais ne bloquent pas.
// Usage : node scripts/verifier.js
"use strict";
const fs = require("fs");
const path = require("path");
const { charger } = require("./donnees");

const POSTES = ["Gardien", "Défenseur", "Milieu", "Attaquant"];
const COMPETITIONS = ["ldc", "cdm", "euro"];
const HEX = /^#[0-9a-fA-F]{6}$/;
const SCORE = /^\d+-\d+( a\.p\.)?(, .+)?$/;
const ANNEE_MAX = new Date().getFullYear();

// Les systèmes de jeu connus sont ceux que l'app sait dessiner (FORMS dans src/jeux/compo-systemes.js).
function systemesConnus() {
  const src = fs.readFileSync(path.join(__dirname, "..", "src", "jeux", "compo-systemes.js"), "utf8");
  return new Set([...src.matchAll(/^\s*"(\d(?:-\d)+)":\s*\[/gm)].map((m) => m[1]));
}

const erreurs = [];
const avertissements = [];
const err = (ou, msg) => erreurs.push(`${ou} : ${msg}`);
const avert = (ou, msg) => avertissements.push(`${ou} : ${msg}`);
const texte = (v) => typeof v === "string" && v.trim() !== "" && v === v.trim();
const doublons = (liste) => [...new Set(liste.filter((x, i) => liste.indexOf(x) !== i))];

function verifierAlias(ou, alias) {
  if (!Array.isArray(alias)) return err(ou, "« alias » doit être une liste");
  for (const a of alias) {
    if (!texte(a)) err(ou, `alias vide ou mal formé (${JSON.stringify(a)})`);
    else if (a !== a.toLowerCase()) avert(ou, `alias « ${a} » contient des majuscules`);
  }
  for (const d of doublons(alias)) avert(ou, `alias « ${d} » en double`);
}

function verifierClubs(clubs) {
  const noms = clubs.map((c) => c.nom);
  for (const d of doublons(noms)) err("clubs", `« ${d} » apparaît plusieurs fois`);
  const aliasVus = new Map();
  clubs.forEach((c, i) => {
    const ou = `clubs[${i}] ${c.nom || "?"}`;
    if (!texte(c.nom)) err(ou, "nom manquant");
    if (!texte(c.pays)) err(ou, "pays manquant");
    for (const k of ["couleur1", "couleur2"]) {
      if (c[k] !== null && !HEX.test(c[k])) err(ou, `${k} doit être une couleur #rrggbb ou null (${JSON.stringify(c[k])})`);
    }
    verifierAlias(ou, c.alias);
    for (const a of c.alias || []) {
      if (aliasVus.has(a) && aliasVus.get(a) !== c.nom) avert(ou, `l'alias « ${a} » sert aussi pour ${aliasVus.get(a)}`);
      aliasVus.set(a, c.nom);
    }
  });
  return new Set(noms);
}

function verifierJoueurs(joueurs, clubsConnus) {
  for (const d of doublons(joueurs.map((j) => j.nom))) err("joueurs", `« ${d} » apparaît plusieurs fois`);
  joueurs.forEach((j, i) => {
    const ou = `joueurs[${i}] ${j.nom || "?"}`;
    if (!texte(j.nom)) err(ou, "nom manquant");
    if (!texte(j.nationalite)) err(ou, "nationalité manquante");
    if (![1, 2, 3].includes(j.notoriete)) err(ou, `notoriété doit être 1, 2 ou 3 (${JSON.stringify(j.notoriete)})`);
    if (!POSTES.includes(j.poste)) err(ou, `poste inconnu « ${j.poste} » (attendu : ${POSTES.join(", ")})`);
    if (!Array.isArray(j.clubs) || j.clubs.length < 2) err(ou, "il faut au moins 2 clubs dans la carrière");
    else {
      j.clubs.forEach((c, k) => {
        if (!clubsConnus.has(c)) err(ou, `club « ${c} » absent de data/clubs.json`);
        if (k > 0 && j.clubs[k - 1] === c) err(ou, `club « ${c} » répété deux fois de suite`);
      });
    }
    verifierAlias(ou, j.alias);
  });
}

function miroir(score) {
  return score.replace(/(\d+)-(\d+)/g, "$2-$1");
}

function verifierCompos(compos, systemes) {
  const cle = (c) => `${c.equipe} · ${c.competition} ${c.annee}`;
  for (const d of doublons(compos.map(cle))) err("compos", `« ${d} » apparaît plusieurs fois`);
  compos.forEach((c, i) => {
    const ou = `compos[${i}] ${cle(c)}`;
    if (!texte(c.equipe)) err(ou, "équipe manquante");
    if (!texte(c.adversaire)) err(ou, "adversaire manquant");
    if (c.equipe === c.adversaire) err(ou, "l'équipe joue contre elle-même");
    if (!COMPETITIONS.includes(c.competition)) err(ou, `compétition inconnue « ${c.competition} » (attendu : ${COMPETITIONS.join(", ")})`);
    if (!Number.isInteger(c.annee) || c.annee < 1930 || c.annee > ANNEE_MAX) err(ou, `année invalide (${c.annee})`);
    if (![1, 2, 3].includes(c.niveau)) err(ou, `niveau doit être 1, 2 ou 3 (${c.niveau})`);
    if (!systemes.has(c.systeme)) err(ou, `système « ${c.systeme} » inconnu de l'app`);
    if (!texte(c.score) || !SCORE.test(c.score)) err(ou, `score mal formé « ${c.score} »`);
    if (!texte(c.lieu)) err(ou, "lieu manquant");
    if (!c.maillot || !HEX.test(c.maillot.couleur) || !HEX.test(c.maillot.texte)) err(ou, "couleurs du maillot invalides");
    if (!Array.isArray(c.titulaires) || c.titulaires.length !== 11) {
      err(ou, `il faut 11 titulaires (${c.titulaires ? c.titulaires.length : 0})`);
    } else {
      c.titulaires.forEach((t, k) => {
        if (!texte(t.nom)) err(ou, `titulaire n°${k + 1} sans nom`);
        verifierAlias(`${ou} titulaire ${t.nom}`, t.alias);
      });
      for (const d of doublons(c.titulaires.map((t) => t.nom))) err(ou, `${d} est deux fois dans le XI`);
    }
  });

  // Une même finale saisie pour les deux équipes doit raconter la même histoire.
  const parMatch = new Map();
  for (const c of compos) {
    const k = `${c.competition} ${c.annee}`;
    if (!parMatch.has(k)) parMatch.set(k, []);
    parMatch.get(k).push(c);
  }
  for (const [k, liste] of parMatch) {
    if (liste.length > 2) err(`finale ${k}`, `${liste.length} équipes saisies pour une même finale`);
    if (liste.length !== 2) continue;
    const [a, b] = liste;
    const ou = `finale ${k} (${a.equipe} / ${b.equipe})`;
    if (a.adversaire !== b.equipe || b.adversaire !== a.equipe) err(ou, "les adversaires ne se correspondent pas");
    if (miroir(a.score) !== b.score) err(ou, `scores incohérents : « ${a.score} » contre « ${b.score} »`);
    if (a.lieu !== b.lieu) err(ou, `lieux différents : « ${a.lieu} » et « ${b.lieu} »`);
    const communs = a.titulaires.filter((t) => b.titulaires.some((u) => u.nom === t.nom));
    for (const t of communs) err(ou, `${t.nom} est titulaire dans les deux équipes`);
  }
}

function main() {
  let d;
  try {
    d = charger();
  } catch (e) {
    console.error("✗ " + e.message);
    process.exit(1);
  }
  for (const k of ["joueurs", "compos", "clubs"]) {
    if (!Array.isArray(d[k])) {
      console.error(`✗ data/${k}.json doit contenir une liste`);
      process.exit(1);
    }
  }
  const clubsConnus = verifierClubs(d.clubs);
  verifierJoueurs(d.joueurs, clubsConnus);
  verifierCompos(d.compos, systemesConnus());

  const utilises = new Set(d.joueurs.flatMap((j) => j.clubs));
  const inutilises = d.clubs.filter((c) => !utilises.has(c.nom)).length;

  console.log(`Données : ${d.joueurs.length} joueurs, ${d.compos.length} compos, ${d.clubs.length} clubs` +
    (inutilises ? ` (dont ${inutilises} clubs pas encore utilisés dans une carrière)` : "") + ".");
  for (const a of avertissements) console.log("⚠ " + a);
  for (const e of erreurs) console.log("✗ " + e);
  if (erreurs.length) {
    console.log(`\n${erreurs.length} erreur(s), ${avertissements.length} avertissement(s).`);
    process.exit(1);
  }
  console.log(`✓ Aucune erreur (${avertissements.length} avertissement(s)).`);
}

main();
