// Génère supabase/donnees.sql à partir de data/*.json.
// Le fichier remplace tout le contenu des tables en une transaction,
// et annule tout si un compte ne tombe pas juste : on peut le rejouer sans risque.
"use strict";
const fs = require("fs");
const path = require("path");
const { charger } = require("./donnees");

const COMPETITIONS = [
  { code: "ldc", nom: "Ligue des champions", type: "club" },
  { code: "cdm", nom: "Coupe du monde", type: "selection" },
  { code: "euro", nom: "Euro", type: "selection" },
];
// Noms utilisés dans compos.json qui désignent un club de clubs.json sous un autre nom.
const RENOMMAGES = { "FC Porto": "Porto" };

const s = (v) => (v === null || v === undefined ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const arr = (a) => (a && a.length ? `array[${a.map(s).join(",")}]::text[]` : "'{}'::text[]");

// "3-3, 3-2 aux t.a.b." / "1-0 a.p." / "2-1 a.p., but en or" / "4-0"
function lireScore(txt) {
  const m = /^(\d+)-(\d+)( a\.p\.)?(?:, (\d+)-(\d+) aux t\.a\.b\.)?(?:, (.+))?$/.exec(txt);
  if (!m) throw new Error(`Score illisible : « ${txt} »`);
  const tab = m[4] !== undefined;
  return {
    buts: [+m[1], +m[2]],
    prolongation: Boolean(m[3]) || tab,
    tab: tab ? [+m[4], +m[5]] : null,
    remarque: m[6] || null,
  };
}

function construire() {
  const { joueurs: jJson, compos: cJson, clubs } = charger();

  // Équipes : les clubs, puis les sélections rencontrées dans les compos.
  const equipes = clubs.map((c) => ({ ...c, type: "club" }));
  const parNom = new Map();
  equipes.forEach((e, i) => {
    parNom.set(e.nom, i + 1);
    e.alias.forEach((a) => parNom.has(a) || parNom.set(a, i + 1));
  });
  const comp = new Map(COMPETITIONS.map((c, i) => [c.code, { ...c, id: i + 1 }]));
  function equipe(nom, competition, maillot) {
    nom = RENOMMAGES[nom] || nom;
    if (parNom.has(nom)) return parNom.get(nom);
    const c = comp.get(competition);
    if (!c) throw new Error(`Compétition inconnue : ${competition}`);
    if (c.type !== "selection") throw new Error(`Club absent de clubs.json : ${nom}`);
    equipes.push({ nom, type: "selection", pays: nom, couleur1: null, couleur2: null, alias: [] });
    parNom.set(nom, equipes.length);
    return equipes.length;
  }
  // Les sélections prennent la couleur de leur maillot quand on l'a.
  for (const x of cJson) equipe(x.equipe, x.competition);
  for (const x of cJson) equipe(x.adversaire, x.competition);
  for (const x of cJson) {
    const e = equipes[equipe(x.equipe, x.competition) - 1];
    if (e.type === "selection" && !e.couleur1) [e.couleur1, e.couleur2] = [x.maillot.couleur, x.maillot.texte];
  }

  // Joueurs : ceux du quiz, puis les titulaires qui n'y sont pas encore.
  const joueurs = jJson.map((j) => ({ ...j, alias: [...j.alias] }));
  const idJoueur = new Map(joueurs.map((j, i) => [j.nom, i + 1]));
  for (const x of cJson)
    for (const t of x.titulaires) {
      if (!idJoueur.has(t.nom)) {
        joueurs.push({ nom: t.nom, nationalite: null, notoriete: null, poste: null, alias: [] });
        idJoueur.set(t.nom, joueurs.length);
      }
      const j = joueurs[idJoueur.get(t.nom) - 1];
      for (const a of t.alias) if (!j.alias.includes(a)) j.alias.push(a);
    }

  const carrieres = [];
  jJson.forEach((j, i) =>
    j.clubs.forEach((c, k) => {
      if (!parNom.has(c)) throw new Error(`Club absent de clubs.json : ${c}`);
      carrieres.push([i + 1, k + 1, parNom.get(c)]);
    })
  );

  // Matchs : un par (compétition, année, tour, paire d'équipes). Compos : une par équipe.
  const matchs = [];
  const idMatch = new Map();
  const compos = [];
  const joueursCompo = [];
  for (const x of cJson) {
    const tour = x.tour || "finale";
    const eq = equipe(x.equipe, x.competition);
    const adv = equipe(x.adversaire, x.competition);
    const sc = lireScore(x.score);
    const cle = [x.competition, x.annee, tour, Math.min(eq, adv), Math.max(eq, adv)].join("|");
    if (!idMatch.has(cle)) {
      matchs.push({
        competition_id: comp.get(x.competition).id, annee: x.annee, tour, lieu: x.lieu,
        equipe1_id: eq, equipe2_id: adv, buts1: sc.buts[0], buts2: sc.buts[1],
        prolongation: sc.prolongation, tab1: sc.tab && sc.tab[0], tab2: sc.tab && sc.tab[1], remarque: sc.remarque,
      });
      idMatch.set(cle, matchs.length);
    } else {
      // Deuxième compo du même match : le score doit être le même, vu de l'autre côté.
      const m = matchs[idMatch.get(cle) - 1];
      const [b1, b2, t1, t2] = m.equipe1_id === eq ? [0, 1, 0, 1] : [1, 0, 1, 0];
      if (m.buts1 !== sc.buts[b1] || m.buts2 !== sc.buts[b2] || m.lieu !== x.lieu ||
          (m.tab1 ?? null) !== (sc.tab ? sc.tab[t1] : null) || (m.tab2 ?? null) !== (sc.tab ? sc.tab[t2] : null))
        throw new Error(`Les deux compos ne disent pas la même chose : ${x.equipe} - ${x.adversaire} ${x.annee}`);
    }
    compos.push({ match_id: idMatch.get(cle), equipe_id: eq, niveau: x.niveau, systeme: x.systeme,
      maillot_couleur: x.maillot.couleur, maillot_texte: x.maillot.texte });
    x.titulaires.forEach((t, k) => joueursCompo.push([compos.length, k + 1, idJoueur.get(t.nom)]));
  }
  return { competitions: COMPETITIONS, equipes, joueurs, carrieres, matchs, compos, joueursCompo };
}

function generer() {
  const d = construire();
  const l = [];
  const ins = (table, cols, lignes) => {
    l.push(`insert into ${table} (id, ${cols.join(", ")}) overriding system value values`);
    l.push(lignes.map((v, i) => `  (${i + 1}, ${v.join(", ")})`).join(",\n") + ";");
    l.push(`select setval(pg_get_serial_sequence('${table}', 'id'), ${lignes.length || 1}, ${lignes.length > 0});`);
  };
  l.push("-- Généré par scripts/export-supabase.js depuis data/*.json. Ne pas modifier à la main.");
  l.push("begin;");
  l.push("truncate joueurs_compo, compos, matchs, carrieres, joueurs, equipes, competitions restart identity cascade;");
  ins("competitions", ["code", "nom", "type"], d.competitions.map((c) => [s(c.code), s(c.nom), s(c.type)]));
  ins("equipes", ["nom", "type", "pays", "couleur1", "couleur2", "alias"],
    d.equipes.map((e) => [s(e.nom), s(e.type), s(e.pays), s(e.couleur1), s(e.couleur2), arr(e.alias)]));
  ins("joueurs", ["nom", "nationalite", "notoriete", "poste", "alias"],
    d.joueurs.map((j) => [s(j.nom), s(j.nationalite), j.notoriete ?? "null", s(j.poste), arr(j.alias)]));
  l.push("insert into carrieres (joueur_id, ordre, equipe_id) values");
  l.push(d.carrieres.map((c) => `  (${c.join(", ")})`).join(",\n") + ";");
  ins("matchs", ["competition_id", "annee", "tour", "lieu", "equipe1_id", "equipe2_id", "buts1", "buts2", "prolongation", "tab1", "tab2", "remarque"],
    d.matchs.map((m) => [m.competition_id, m.annee, s(m.tour), s(m.lieu), m.equipe1_id, m.equipe2_id, m.buts1, m.buts2,
      m.prolongation, m.tab1 ?? "null", m.tab2 ?? "null", s(m.remarque)]));
  ins("compos", ["match_id", "equipe_id", "niveau", "systeme", "maillot_couleur", "maillot_texte"],
    d.compos.map((c) => [c.match_id, c.equipe_id, c.niveau, s(c.systeme), s(c.maillot_couleur), s(c.maillot_texte)]));
  l.push("insert into joueurs_compo (compo_id, position, joueur_id) values");
  l.push(d.joueursCompo.map((c) => `  (${c.join(", ")})`).join(",\n") + ";");

  const nb = { competitions: d.competitions.length, equipes: d.equipes.length, joueurs: d.joueurs.length,
    carrieres: d.carrieres.length, matchs: d.matchs.length, compos: d.compos.length, joueurs_compo: d.joueursCompo.length };
  // Garde-fou : la transaction échoue si un enregistrement s'est perdu en route.
  l.push("do $$ begin");
  for (const [t, n] of Object.entries(nb))
    l.push(`  if (select count(*) from ${t}) <> ${n} then raise exception '${t} : compte inattendu'; end if;`);
  l.push("end $$;");
  l.push("commit;");
  return { sql: l.join("\n") + "\n", nb };
}

if (require.main === module) {
  const { sql, nb } = generer();
  fs.writeFileSync(path.join(__dirname, "..", "supabase", "donnees.sql"), sql);
  console.log(`supabase/donnees.sql écrit (${Math.round(sql.length / 1024)} Ko) :`, nb);
}

module.exports = { generer, construire, lireScore };
