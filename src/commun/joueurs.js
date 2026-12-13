// Les joueurs (data/joueurs.json) et la reconnaissance d'un nom tapé, avec ou sans fautes.
import donneesJoueurs from "../../data/joueurs.json";
import { joueursEnLignes } from "../donnees.js";
import { norm, lev } from "./texte.js";

const RAW = joueursEnLignes(donneesJoueurs);
export const PLAYERS = RAW.map(([name, nat, fame, pos, clubs, al]) => ({
  name,
  nat,
  fame,
  pos,
  clubs: clubs.split("|"),
  alias: al ? al.split(",") : [],
}));

// Bonus selon la notoriété : 1 star, 2 connu, 3 peu connu.
export const FAME_MULT = { 1: 1, 2: 1.25, 3: 1.5 };
function keys(p) {
  const full = norm(p.name),
    parts = full.split(" "),
    k = new Set([full, ...p.alias.map(norm)]);
  if (parts.length > 1) k.add(parts.slice(1).join(" "));
  if (parts.length > 2) k.add(parts[parts.length - 1]);
  return [...k].filter(Boolean);
}
export function isMatch(g, p) {
  g = norm(g);
  if (!g) return false;
  return keys(p).some((k) => {
    if (g === k) return true;
    const tol = k.length >= 9 ? 2 : k.length >= 5 ? 1 : 0;
    return tol && lev(g, k) <= tol;
  });
}
