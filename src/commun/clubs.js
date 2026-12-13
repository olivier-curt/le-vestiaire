// Les clubs (data/clubs.json) : pays, couleurs et reconnaissance d'un nom de club tapé.
import donneesClubs from "../../data/clubs.json";
import { clubsEnTexte, aliasClubs } from "../donnees.js";
import { norm, lev } from "./texte.js";

// Clubs : lus dans data/clubs.json (voir src/donnees.js)
const CLUB_TXT = clubsEnTexte(donneesClubs);
const CCOL = {
  R: "#d4202a",
  W: "#ffffff",
  B: "#1f4fa8",
  SK: "#6cabdd",
  K: "#111111",
  Y: "#f5c518",
  G: "#1d7a3a",
  O: "#f07d1a",
  P: "#5a2d82",
  NV: "#0b1f4b",
  BG: "#7a1f3d",
  GR: "#8a8f94",
  GD: "#c9a227",
};
export const CLUBS = {};
CLUB_TXT.trim()
  .split("\n")
  .forEach((l) => {
    const [n, c, a, b] = l.split(";");
    const col = (x) => (x ? (x[0] === "#" ? x : CCOL[x]) : null);
    CLUBS[n] = { country: c, c1: col(a), c2: col(b) };
  });
const CLUB_AL = aliasClubs(donneesClubs);
const STOP = new Set([
  "fc",
  "ac",
  "as",
  "sc",
  "cf",
  "ss",
  "afc",
  "cd",
  "rc",
  "club",
  "de",
  "du",
  "des",
  "la",
  "le",
  "the",
  "sv",
  "vfb",
  "vfl",
  "tsg",
]);

// Nom de club simplifié : sans accents ni mots courants (FC, AC, de, la…).
export const cn = (s) =>
  norm(s)
    .split(" ")
    .filter((w) => w && !STOP.has(w))
    .join(" ");
const CKEYS = {};
function clubKeys(n) {
  if (!CKEYS[n]) {
    const k = new Set([cn(n), norm(n)]);
    (CLUB_AL[n] || "").split(",").forEach((a) => {
      if (a) k.add(cn(a));
    });
    CKEYS[n] = [...k].filter(Boolean);
  }
  return CKEYS[n];
}

// g : saisie déjà passée par cn(). Vrai si elle correspond exactement au club n (nom ou alias).
export function clubExact(g, n) {
  return clubKeys(n).includes(g);
}

// Même chose en tolérant 1 faute (noms de 5 lettres et plus) ou 2 (9 lettres et plus).
export function clubFuzzy(g, n) {
  return clubKeys(n).some((k) => {
    const tol = k.length >= 9 ? 2 : k.length >= 5 ? 1 : 0;
    return tol && lev(g, k) <= tol;
  });
}
