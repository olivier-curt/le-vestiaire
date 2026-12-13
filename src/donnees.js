// Met les données de data/*.json dans le format que le code des jeux attend.
// (Même conversion que l'ancien scripts/build.js ; elle disparaîtra quand le code
// des jeux lira directement les objets JSON.)

export function joueursEnLignes(joueurs) {
  return joueurs.map((j) => [
    j.nom,
    j.nationalite,
    j.notoriete,
    j.poste,
    j.clubs.join("|"),
    j.alias.join(","),
  ]);
}

// noms : libellés des compétitions, ex. { ldc: "Finale de la Ligue des champions" }
export function composEnLignes(compos, noms) {
  return compos.map((c) => {
    const xi = c.titulaires.map((t) => (t.alias.length ? t.nom + "=" + t.alias.join(",") : t.nom)).join(";");
    return [
      c.equipe,
      noms[c.competition],
      c.annee,
      c.adversaire,
      c.score,
      c.lieu,
      c.niveau,
      c.systeme,
      c.maillot.couleur,
      c.maillot.texte,
      xi,
    ];
  });
}

export function clubsEnTexte(clubs) {
  return (
    "\n" + clubs.map((c) => [c.nom, c.pays, c.couleur1 || "", c.couleur2 || ""].join(";")).join("\n") + "\n"
  );
}

export function aliasClubs(clubs) {
  const al = {};
  for (const c of clubs) if (c.alias.length) al[c.nom] = c.alias.join(",");
  return al;
}
