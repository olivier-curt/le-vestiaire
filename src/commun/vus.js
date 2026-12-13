// Joueurs (Qui ?) et compos déjà joués : ils ne reviennent pas tant qu'on ne remet pas à zéro.
export let SEEN_P = new Set(),
  SEEN_C = new Set();
try {
  SEEN_P = new Set(JSON.parse(localStorage.getItem("seen_parcours") || "[]"));
  SEEN_C = new Set(JSON.parse(localStorage.getItem("seen_compo") || "[]"));
} catch (e) {}
export function saveSeen() {
  try {
    localStorage.setItem("seen_parcours", JSON.stringify([...SEEN_P]));
    localStorage.setItem("seen_compo", JSON.stringify([...SEEN_C]));
  } catch (e) {}
}
