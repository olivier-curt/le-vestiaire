// Génère supabase/donnees.sql à partir de data/*.json.
// Le fichier remplace tout le contenu des tables (en une transaction) :
// on peut le rejouer après chaque modification des données.
"use strict";
const fs = require("fs");
const path = require("path");
const { charger } = require("./donnees");

const s = (v) => (v === null || v === undefined ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const arr = (a) => (a && a.length ? `array[${a.map(s).join(",")}]::text[]` : "'{}'::text[]");

function generer() {
  const { joueurs, compos, clubs } = charger();
  const l = [];
  l.push("-- Généré par scripts/export-supabase.js depuis data/*.json. Ne pas modifier à la main.");
  l.push("begin;");
  l.push("truncate titulaires, compos, carrieres, joueurs, clubs restart identity cascade;");

  l.push("insert into clubs (nom, pays, couleur1, couleur2, alias) values");
  l.push(clubs.map((c) => `  (${s(c.nom)}, ${s(c.pays)}, ${s(c.couleur1)}, ${s(c.couleur2)}, ${arr(c.alias)})`).join(",\n") + ";");

  l.push("insert into joueurs (nom, nationalite, notoriete, poste, alias) values");
  l.push(joueurs.map((j) => `  (${s(j.nom)}, ${s(j.nationalite)}, ${j.notoriete}, ${s(j.poste)}, ${arr(j.alias)})`).join(",\n") + ";");

  const car = [];
  for (const j of joueurs) j.clubs.forEach((c, i) => car.push(`  (${s(j.nom)}, ${i + 1}, ${s(c)})`));
  l.push("insert into carrieres (joueur_id, ordre, club_id)");
  l.push("select j.id, v.ordre, c.id from (values");
  l.push(car.join(",\n"));
  l.push(") as v(joueur, ordre, club) join joueurs j on j.nom = v.joueur join clubs c on c.nom = v.club;");

  l.push("insert into compos (equipe, competition, annee, adversaire, score, lieu, niveau, systeme, maillot_couleur, maillot_texte) values");
  l.push(compos.map((c) => `  (${[c.equipe, c.competition].map(s).join(", ")}, ${c.annee}, ${[c.adversaire, c.score, c.lieu].map(s).join(", ")}, ${c.niveau}, ${[c.systeme, c.maillot.couleur, c.maillot.texte].map(s).join(", ")})`).join(",\n") + ";");

  const tit = [];
  for (const c of compos) c.titulaires.forEach((t, i) => tit.push(`  (${s(c.equipe)}, ${s(c.competition)}, ${c.annee}, ${i + 1}, ${s(t.nom)}, ${arr(t.alias)})`));
  l.push("insert into titulaires (compo_id, position, nom, alias)");
  l.push("select c.id, v.position, v.nom, v.alias from (values");
  l.push(tit.join(",\n"));
  l.push(") as v(equipe, competition, annee, position, nom, alias) join compos c using (equipe, competition, annee);");

  // Garde-fou : la transaction échoue si un enregistrement s'est perdu en route.
  const nbCar = joueurs.reduce((n, j) => n + j.clubs.length, 0);
  const nbTit = compos.reduce((n, c) => n + c.titulaires.length, 0);
  l.push(`do $$ begin
  if (select count(*) from clubs) <> ${clubs.length} then raise exception 'clubs : compte inattendu'; end if;
  if (select count(*) from joueurs) <> ${joueurs.length} then raise exception 'joueurs : compte inattendu'; end if;
  if (select count(*) from carrieres) <> ${nbCar} then raise exception 'carrieres : compte inattendu'; end if;
  if (select count(*) from compos) <> ${compos.length} then raise exception 'compos : compte inattendu'; end if;
  if (select count(*) from titulaires) <> ${nbTit} then raise exception 'titulaires : compte inattendu'; end if;
end $$;`);
  l.push("commit;");
  return { sql: l.join("\n") + "\n", nb: { clubs: clubs.length, joueurs: joueurs.length, carrieres: nbCar, compos: compos.length, titulaires: nbTit } };
}

if (require.main === module) {
  const { sql, nb } = generer();
  const sortie = path.join(__dirname, "..", "supabase", "donnees.sql");
  fs.writeFileSync(sortie, sql);
  console.log(`supabase/donnees.sql écrit (${Math.round(sql.length / 1024)} Ko) :`, nb);
}

module.exports = { generer };
