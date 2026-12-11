#!/usr/bin/env node
// Vérifie les FAITS des données (pas seulement leur cohérence) contre des sources publiques :
//   - joueurs : carrière en club (clubs et ordre) et nationalité, d'après Wikidata ;
//   - compos de finales : score et titulaires, d'après l'article Wikipedia (en) de la finale.
//
// Le script ne modifie jamais data/ : il écrit un rapport (Markdown + JSON) qu'un humain
// (ou Claude) relit avant de corriger. Les sources peuvent elles-mêmes se tromper ou être
// incomplètes : chaque point est un « signal », pas une vérité.
//
// Usage :
//   node scripts/verifier-faits.js                      # tout vérifier
//   node scripts/verifier-faits.js --echantillon 50     # 50 joueurs et ~1/4 des compos, répartis
//   node scripts/verifier-faits.js --joueur "Zidane"    # un joueur précis (nom partiel)
//   node scripts/verifier-faits.js --sortie rapport      # écrit rapport.md et rapport.json
//
// Nécessite Node 20+ et un accès à wikidata.org et en.wikipedia.org. Aucune dépendance.
"use strict";
const fs = require("fs");
const { charger } = require("./donnees");

// ---------------------------------------------------------------- options
const args = process.argv.slice(2);
const opt = (nom, defaut) => {
  const i = args.indexOf(nom);
  return i >= 0 && args[i + 1] ? args[i + 1] : defaut;
};
const ECHANTILLON = Number(opt("--echantillon", 0)) || 0;
// Au-delà de cette durée (minutes), on arrête et le reste est marqué « pas vérifié ».
const DUREE_MAX = Number(opt("--duree-max", 0)) || 0;
const FIN = DUREE_MAX ? Date.now() + DUREE_MAX * 60000 : Infinity;
const FILTRE_JOUEUR = opt("--joueur", "");
const SORTIE = opt("--sortie", "rapport-faits");
const SANS_COMPOS = args.includes("--sans-compos");
const SANS_JOUEURS = args.includes("--sans-joueurs");

// ---------------------------------------------------------------- réseau
// Wikimedia demande un User-Agent qui identifie l'outil ; CONTACT_UA permet d'y ajouter un contact.
const UA = `football-quiz-data-checker/1.1 (Node.js; batch lent)${process.env.CONTACT_UA ? ` ${process.env.CONTACT_UA}` : ""}`;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

// Les API Wikimedia limitent le débit : une requête à la fois, espacées d'au moins INTERVALLE ms.
const INTERVALLE = 300;
let fileAttente = Promise.resolve();
let derniere = 0;
function aTonTour() {
  const tour = fileAttente.then(async () => {
    const reste = derniere + INTERVALLE - Date.now();
    if (reste > 0) await attendre(reste);
    derniere = Date.now();
  });
  fileAttente = tour;
  return tour;
}

async function getJSON(url, essais = 5) {
  for (let i = 0; i < essais; i++) {
    await aTonTour();
    let r;
    try {
      r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", "Api-User-Agent": UA } });
    } catch (e) {
      if (i === essais - 1) throw e;
      await attendre(2000 * 2 ** i);
      continue;
    }
    if (r.ok) return await r.json();
    if (r.status !== 429 && r.status < 500) throw new Error(`HTTP ${r.status} pour ${url}`);
    if (i === essais - 1) throw new Error(`HTTP ${r.status} (source saturée, réessayer plus tard)`);
    const apres = Number(r.headers.get("retry-after"));
    await attendre(Math.min(20000, (apres > 0 ? apres * 1000 : 0) + 2000 * 2 ** i));
  }
}

// Exécute fn sur chaque élément, `n` à la fois.
async function parLots(liste, n, fn) {
  const res = new Array(liste.length);
  let k = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (k < liste.length) {
        const i = k++;
        res[i] = await fn(liste[i], i);
      }
    })
  );
  return res;
}

// ---------------------------------------------------------------- texte
const sansAccents = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const norm = (s) =>
  sansAccents(String(s))
    .toLowerCase()
    .replace(/ø/g, "o").replace(/æ/g, "ae").replace(/ß/g, "ss").replace(/ł/g, "l").replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Mots sans valeur pour reconnaître un club (« FC Barcelone » = « Barcelone »).
const MOTS_VIDES = new Set(
  ("fc cf ac as sc afc ssc ss sv vfl vfb tsv fk nk sk ca cd ud rc rcd sd club football futbol futebol " +
    "calcio de da do del la le les el the of and et e 1 04 sad spa ec se cr cs us ogc osc kv krc kaa " +
    "bk if ik fotboll associazione sportiva").split(" ")
);
// Alias trop vagues pour reconnaître un club tout seuls (« city » = Man City, mais aussi Stoke City…).
const ALIAS_VAGUES = new Set("city united real union athletic sporting standard forest bayer river inter hellas paris galaxy miami montreal hertha werder eintracht arminia lokomotiv sparta dukla steaua shakhtar palace villa derby celta deportivo depor kiev kyiv".split(" "));
const jetons = (s) => {
  const tous = norm(s).split(" ").filter(Boolean);
  const utiles = tous.filter((t) => !MOTS_VIDES.has(t));
  return new Set(utiles.length ? utiles : tous);
};

// Score de ressemblance entre un nom de club de nos données et un libellé Wikidata (0 à 1).
function ressemblance(a, b) {
  if (norm(a) === norm(b)) return 1;
  const A = jetons(a), B = jetons(b);
  if (!A.size || !B.size) return 0;
  // Deux mots sont égaux aussi à une ou deux lettres finales près (« Högaborg » / « Högaborgs BK »).
  const egal = (x, y) => x === y || (Math.min(x.length, y.length) >= 5 && Math.abs(x.length - y.length) <= 2 &&
    (x.startsWith(y) || y.startsWith(x)));
  let communs = 0;
  for (const t of A) if ([...B].some((u) => egal(t, u))) communs++;
  if (!communs) return 0;
  // Tous nos mots se retrouvent dans le libellé : très bon signe.
  if (communs === A.size) return 0.6 + 0.4 * (communs / B.size);
  // Le libellé est un nom long et distinctif contenu dans le nôtre (« Micaelense » / « União Micaelense »).
  if (communs === B.size && [...B].every((u) => u.length >= 8)) return 0.6 + 0.4 * (communs / A.size);
  return 0.5 * (communs / Math.max(A.size, B.size));
}

// ---------------------------------------------------------------- Wikidata
const WD = "https://www.wikidata.org/w/api.php";
const Q_FOOTBALLEUR = "Q937857";
const Q_SELECTIONS = new Set([
  "Q6979593", // sélection nationale de football
  "Q23847779", // sélection nationale de jeunes
  "Q23759293", // sélection olympique
  "Q1194951", // sélection nationale (générique)
]);
const estJeunes = (l) => RE_JEUNES.test(l.replace(/^willem ii\b/, "willem"));
const RE_JEUNES = /\b(u ?\d{2}|under ?\d{2}|sub ?\d{2}|youth|juniors? team|reserves?|academy|ii|iii|b|castilla|atletic|primavera|jong|next gen|espoirs|olympic|olympique de football|amateurs?|national|equipe d|selection)\b/;

const cacheEntites = new Map();
async function entites(ids) {
  const manquants = [...new Set(ids)].filter((id) => id && !cacheEntites.has(id));
  for (let i = 0; i < manquants.length; i += 50) {
    const lot = manquants.slice(i, i + 50);
    const url = `${WD}?action=wbgetentities&format=json&props=labels|aliases|claims|sitelinks&sitefilter=enwiki&languages=fr|en&ids=${lot.join("|")}`;
    const r = await getJSON(url);
    for (const id of lot) cacheEntites.set(id, (r.entities && r.entities[id]) || null);
  }
  return ids.map((id) => cacheEntites.get(id));
}

const valeurs = (e, p) =>
  ((e && e.claims && e.claims[p]) || [])
    .filter((c) => c.rank !== "deprecated" && c.mainsnak && c.mainsnak.datavalue);
const idsDe = (e, p) => valeurs(e, p).map((c) => c.mainsnak.datavalue.value.id).filter(Boolean);
const libelle = (e, langue = "fr") =>
  (e && e.labels && (e.labels[langue] || e.labels.en || e.labels.fr) || {}).value || (e ? e.id : "?");
const tousLibelles = (e) => {
  if (!e) return [];
  const l = Object.values(e.labels || {}).map((x) => x.value);
  for (const al of Object.values(e.aliases || {})) for (const a of al) l.push(a.value);
  return l;
};
// Date d'un qualificatif Wikidata, en année décimale (2005.0 = janvier 2005) ; null si absente.
const dateDe = (c, p) => {
  const q = c.qualifiers && c.qualifiers[p];
  const t = q && q[0] && q[0].datavalue && q[0].datavalue.value.time;
  const m = t && t.match(/^\+(\d{4})-(\d{2})/);
  if (!m || Number(m[1]) < 1850) return null;
  return Number(m[1]) + Math.max(0, Number(m[2]) - 1) / 12;
};

// Recherche groupée : une seule requête SPARQL trouve les footballeurs dont le nom (ou un alias)
// correspond exactement, pour beaucoup de joueurs d'un coup. Les autres passent par la recherche.
const SPARQL = "https://query.wikidata.org/sparql";
const parNom = new Map(); // nom → [QID…]
async function rechercheGroupee(noms) {
  for (let i = 0; i < noms.length; i += 40) {
    const lot = noms.slice(i, i + 40);
    const vals = lot.flatMap((n) => [`${JSON.stringify(n)}@fr`, `${JSON.stringify(n)}@en`]).join(" ");
    const q = `SELECT DISTINCT ?item ?nom WHERE { VALUES ?l { ${vals} } ?item rdfs:label|skos:altLabel ?l ; wdt:P106 wd:${Q_FOOTBALLEUR} . BIND(STR(?l) AS ?nom) }`;
    try {
      const r = await getJSON(`${SPARQL}?format=json&query=${encodeURIComponent(q)}`);
      for (const b of r.results.bindings) {
        const id = b.item.value.split("/").pop();
        const l = parNom.get(b.nom.value) || [];
        if (!l.includes(id)) l.push(id);
        parNom.set(b.nom.value, l);
      }
    } catch (e) {
      console.error(`recherche groupée impossible (${e.message}), on passe à la recherche une par une`);
    }
  }
}

async function candidatsJoueur(j) {
  const connus = parNom.get(j.nom) || [];
  if (connus.length) return connus;
  const ids = [];
  for (const langue of ["fr", "en"]) {
    const url = `${WD}?action=wbsearchentities&format=json&type=item&limit=7&language=${langue}&uselang=${langue}&search=${encodeURIComponent(j.nom)}`;
    const r = await getJSON(url);
    for (const s of r.search || []) if (!ids.includes(s.id)) ids.push(s.id);
    if (ids.length) break;
  }
  return ids;
}

const EQUIV_PAYS = {
  allemagne: ["allemagne de l ouest", "rfa", "republique federale d allemagne"],
  tchequie: ["republique tcheque", "tchecoslovaquie"],
  serbie: ["serbie et montenegro", "yougoslavie", "republique federale de yougoslavie"],
  "etats unis": ["etats unis d amerique"],
  "pays de galles": ["galles"],
  russie: ["union sovietique", "urss"],
  ukraine: ["union sovietique", "urss"],
};
function memePays(nous, eux) {
  const a = norm(nous), b = norm(eux);
  return a === b || (EQUIV_PAYS[a] || []).includes(b);
}

// ---------------------------------------------------------------- carrières (deux sources)
const WP = "https://en.wikipedia.org/w/api.php";

// Passages en club d'après Wikidata (P54), sans sélections ni équipes de jeunes.
async function carriereWikidata(e) {
  const passages = valeurs(e, "P54").map((c) => ({
    id: c.mainsnak.datavalue.value.id, debut: dateDe(c, "P580"), fin: dateDe(c, "P582"),
  }));
  const equipes = await entites(passages.map((p) => p.id));
  return passages
    .map((p, i) => ({ ...p, ent: equipes[i] }))
    .filter((p) => p.ent)
    .filter((p) => !idsDe(p.ent, "P31").some((q) => Q_SELECTIONS.has(q)))
    .filter((p) => !estJeunes(norm(libelle(p.ent, "en"))) && !estJeunes(norm(libelle(p.ent, "fr"))))
    .map((p) => ({ nom: libelle(p.ent), libelles: tousLibelles(p.ent), debut: p.debut, fin: p.fin }));
}

// Pages Wikipedia (en) des joueurs, chargées par lots de 50.
const cachePages = new Map();
async function pagesWikipedia(titres) {
  const manquants = [...new Set(titres)].filter((t) => t && !cachePages.has(t));
  for (let i = 0; i < manquants.length; i += 50) {
    const lot = manquants.slice(i, i + 50);
    const url = `${WP}?action=query&format=json&formatversion=2&prop=revisions&rvprop=content&rvslots=main&titles=${encodeURIComponent(lot.join("|"))}`;
    const r = await getJSON(url);
    for (const p of (r.query && r.query.pages) || []) {
      if (p.revisions) cachePages.set(p.title, p.revisions[0].slots.main.content);
    }
    for (const t of lot) if (!cachePages.has(t)) cachePages.set(t, null);
  }
}
const titreWikipedia = (e) => e && e.sitelinks && e.sitelinks.enwiki && e.sitelinks.enwiki.title;

// Liens [[Cible|Affiché]] d'une valeur d'infobox → libellés utilisables pour la comparaison.
function libellesWiki(v) {
  const l = [];
  for (const m of v.matchAll(/\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/g)) l.push(m[1].trim(), (m[2] || "").trim());
  if (!l.length) l.push(v.replace(/\{\{[^}]*\}\}|<[^>]*>|'''?|→/g, "").replace(/\(loan\)/i, "").trim());
  return l.filter(Boolean);
}

// Carrière senior d'après l'infobox Wikipedia : clubs1, years1, clubs2… et club actuel.
function carriereWikipedia(texte) {
  if (!texte) return null;
  const champ = (nom) => {
    const m = texte.match(new RegExp(`\\|\\s*${nom}\\s*=([^\\n]*)`));
    return m ? m[1].replace(/<!--.*?-->/g, "").trim() : "";
  };
  const passages = [];
  for (let k = 1; k < 40; k++) {
    const club = champ(`clubs${k}`);
    if (!club) { if (k > 3) break; else continue; }
    const ans = (champ(`years${k}`).match(/\d{4}/g) || []).map(Number);
    const enCours = /\d{4}\s*[–-]\s*($|\||<|\})/.test(champ(`years${k}`));
    passages.push({
      nom: libellesWiki(club).pop() || club,
      libelles: libellesWiki(club),
      pret: /loan/i.test(club),
      debut: ans[0] ?? null,
      fin: enCours ? null : (ans[1] ?? ans[0] ?? null) + 0.99,
    });
  }
  const jeunes = (p) => p.libelles.some((l) => estJeunes(norm(l)));
  passages.splice(0, passages.length, ...passages.filter((p) => !jeunes(p)));
  if (!passages.length) return null;
  const actuel = champ("currentclub") || champ("club");
  const retraite = !actuel || /retired|free agent|unattached|none/i.test(actuel);
  return { passages, actuel: retraite ? null : { nom: libellesWiki(actuel).pop(), libelles: libellesWiki(actuel) } };
}

// ---------------------------------------------------------------- vérif d'un joueur
function associer(passages, nosClubs, nomsDe) {
  for (const p of passages) {
    let meilleur = null, score = 0;
    for (const nom of nosClubs) {
      for (const n of nomsDe(nom)) {
        for (const l of p.libelles) {
          const s = ressemblance(n, l);
          if (s > score) { score = s; meilleur = nom; }
        }
      }
    }
    p.club = score >= 0.6 ? meilleur : null;
  }
  return passages;
}

async function verifierJoueur(j, clubsParNom) {
  const res = { nom: j.nom, points: [] };
  const signal = (niveau, message) => res.points.push({ niveau, message });
  const nosClubs = [...new Set(j.clubs)];
  const nomsDe = (nom) => [
    nom,
    ...((clubsParNom.get(nom) || {}).alias || []).filter((a) => a.length > 3 && !ALIAS_VAGUES.has(norm(a))),
  ];

  // Choix de la fiche : parmi les footballeurs candidats, celui dont la carrière recoupe le plus la nôtre.
  const cands = (await entites(await candidatsJoueur(j))).filter((e) => e && idsDe(e, "P106").includes(Q_FOOTBALLEUR));
  if (!cands.length) {
    signal("doute", "joueur introuvable sur Wikidata (nom mal orthographié ? homonyme ?)");
    return res;
  }
  let e = cands[0], wd = null, meilleur = -1;
  const essayes = new Set();
  const evaluer = async (liste) => { for (const c of liste) {
    if (essayes.has(c.id)) continue;
    essayes.add(c.id);
    const car = associer(await carriereWikidata(c), nosClubs, nomsDe);
    const pays = await entites([...idsDe(c, "P1532"), ...idsDe(c, "P27")]);
    const score = new Set(car.map((p) => p.club).filter(Boolean)).size +
      (pays.some((p) => memePays(j.nationalite, libelle(p))) ? 0.5 : 0);
    if (score > meilleur) { meilleur = score; e = c; wd = car; }
  } };
  await evaluer(cands);
  if (meilleur < nosClubs.length / 2 && parNom.has(j.nom)) {
    // Peu de clubs en commun : la fiche trouvée par le nom exact est peut-être un homonyme.
    parNom.delete(j.nom);
    await evaluer((await entites(await candidatsJoueur(j))).filter((x) => x && idsDe(x, "P106").includes(Q_FOOTBALLEUR)));
  }
  res.wikidata = e.id;

  // Nationalité sportive (P1532), sinon citoyenneté (P27).
  const paysSport = (await entites(idsDe(e, "P1532"))).map((p) => libelle(p));
  const paysCit = (await entites(idsDe(e, "P27"))).map((p) => libelle(p));
  if (paysSport.length && !paysSport.some((p) => memePays(j.nationalite, p))) {
    const aussi = paysCit.some((p) => memePays(j.nationalite, p));
    signal(aussi ? "info" : "erreur",
      `nationalité « ${j.nationalite} » : Wikidata indique la sélection ${paysSport.join(" / ")}` +
        (aussi ? ` (mais il a bien la nationalité ${j.nationalite})` : ""));
  } else if (!paysSport.length && paysCit.length && !paysCit.some((p) => memePays(j.nationalite, p))) {
    signal("doute", `nationalité « ${j.nationalite} » : Wikidata indique ${paysCit.join(" / ")}`);
  }

  // Deuxième source : l'infobox de l'article Wikipedia du joueur.
  const titre = titreWikipedia(e);
  if (titre) await pagesWikipedia([titre]);
  const wp = carriereWikipedia(titre && cachePages.get(titre));
  if (wp) {
    associer(wp.passages, nosClubs, nomsDe);
    if (wp.actuel) associer([wp.actuel], nosClubs, nomsDe);
    res.wikipedia = `https://en.wikipedia.org/wiki/${encodeURIComponent(titre.replace(/ /g, "_"))}`;
  }
  wd.sort((a, b) => (a.debut ?? 9999) - (b.debut ?? 9999));
  const sources = [wd.length ? "Wikidata" : null, wp ? "Wikipedia" : null].filter(Boolean);
  if (!sources.length) {
    signal("doute", "aucune carrière en club trouvée (ni Wikidata, ni Wikipedia) : clubs non vérifiés");
    return res;
  }
  const reference = wp ? wp.passages : wd; // Wikipedia est en général plus complète et mieux tenue
  res.carriere = reference
    .filter((p, i, l) => i === 0 || (p.club || p.nom) !== (l[i - 1].club || l[i - 1].nom))
    .map((p) => `${p.club || p.nom}${p.debut ? ` (${Math.floor(p.debut)})` : ""}`);

  // 1) Nos clubs absents des sources. Erreur probable si aucune source ne les connaît.
  for (const c of nosClubs) {
    const dansWD = wd.some((p) => p.club === c), dansWP = wp && wp.passages.some((p) => p.club === c);
    if (dansWD || dansWP) continue;
    signal(sources.length === 2 ? "erreur" : "doute",
      `club « ${c} » absent de sa carrière (${sources.join(" et ")})`);
  }

  // 2) Club actuel.
  const dernier = j.clubs[j.clubs.length - 1];
  const actuelWD = wd.length && !wd[wd.length - 1].fin && wd[wd.length - 1].debut ? wd[wd.length - 1] : null;
  const enCoursWP = wp && wp.passages[wp.passages.length - 1].fin == null ? wp.passages[wp.passages.length - 1] : null;
  const actuelWP = wp && (wp.actuel || enCoursWP);
  const nouveauWD = actuelWD && actuelWD.club !== dernier ? actuelWD : null;
  const nouveauWP = actuelWP && actuelWP.club !== dernier ? actuelWP : null;
  if (nouveauWD || nouveauWP) {
    const d = nouveauWP || nouveauWD;
    const accord = nouveauWD && nouveauWP;
    signal(accord || !wp || !wd.length ? "erreur" : "doute",
      `carrière pas à jour ? Club actuel : ${d.nom}` +
        (accord ? " (Wikidata et Wikipedia d'accord)" : ` (selon ${nouveauWP ? "Wikipedia" : "Wikidata"} seulement)`));
  }

  // 3) Ordre : A puis B est contradictoire seulement si tous les passages à B finissent avant
  //    le début de tous les passages à A (les prêts qui chevauchent le club d'origine sont admis).
  const ordreSelon = (passages) => {
    const pb = [];
    for (let k = 1; k < j.clubs.length; k++) {
      const A = j.clubs[k - 1], B = j.clubs[k];
      const pa = passages.filter((p) => p.club === A && p.debut != null);
      const pbb = passages.filter((p) => p.club === B && p.debut != null);
      if (!pa.length || !pbb.length) continue;
      const debutA = Math.min(...pa.map((p) => p.debut));
      const finB = Math.max(...pbb.map((p) => p.fin ?? 9999));
      if (finB < debutA) pb.push(`${B} avant ${A}`);
    }
    return pb;
  };
  const pbWP = wp ? ordreSelon(wp.passages) : null;
  const pbWD = ordreSelon(wd);
  const pbs = pbWP ? pbWP.filter((x) => !wd.length || pbWD.includes(x) || !pbWD.length) : pbWD;
  for (const x of pbs) signal(wp && wd.length && pbWD.includes(x) ? "erreur" : "doute", `ordre des clubs : ${x} d'après ${pbWP && pbWP.includes(x) ? "Wikipedia" : "Wikidata"}`);

  // 4) Clubs des sources absents de nos données (petits clubs, prêts) : simple info.
  const absents = reference.filter((p) => !p.club && p !== (wp ? null : actuelWD));
  if (absents.length) {
    signal("info", `clubs de sa carrière pas dans nos données : ${absents.map((p) => `${p.nom}${p.debut ? ` (${Math.floor(p.debut)})` : ""}`).join(", ")}`);
  }
  return res;
}

// ---------------------------------------------------------------- Wikipedia (finales)
function titresFinale(c) {
  const a = c.annee;
  if (c.competition === "ldc") return a >= 1993 ? [`${a} UEFA Champions League final`] : [`${a} European Cup final`];
  if (c.competition === "cdm") return [`${a} FIFA World Cup final`, `${a} FIFA World Cup knockout stage`];
  const nom = a === 2021 ? 2020 : a; // l'Euro joué en 2021 s'appelle officiellement « Euro 2020 »
  return [`UEFA Euro ${nom} final`, `${nom} European Championship final`];
}

async function wikitexte(titre) {
  const url = `${WP}?action=query&format=json&formatversion=2&redirects=1&prop=revisions&rvprop=content&rvslots=main&titles=${encodeURIComponent(titre)}`;
  const r = await getJSON(url);
  const p = r.query && r.query.pages && r.query.pages[0];
  if (!p || p.missing) return null;
  return { titre: p.title, texte: p.revisions[0].slots.main.content };
}

const paire = (s) => {
  const m = String(s).match(/(\d+)\s*[-–—]\s*(\d+)/);
  return m ? [Number(m[1]), Number(m[2])].sort().join("-") : null;
};
const champ = (texte, nom) => {
  const m = texte.match(new RegExp(`\\|\\s*${nom}\\s*=\\s*([^\\n|]*)`, "i"));
  return m ? m[1].replace(/\{\{[^}]*\}\}|<[^>]+>|\[\[|\]\]/g, "").trim() : "";
};

// Cherche un nom de joueur dans le texte de la feuille de match et dit s'il y est titulaire.
function statutDans(section, nom) {
  const n = norm(nom);
  const morceaux = n.split(" ");
  const essais = [n];
  if (morceaux.length > 1) essais.push(morceaux.slice(1).join(" "), morceaux[morceaux.length - 1]);
  for (const e of essais) {
    if (e.length < 3) continue;
    const re = new RegExp(`(^| )${e.replace(/ /g, " ")}( |$)`);
    const m = re.exec(section);
    if (!m) continue;
    // Le dernier repère avant le nom dit dans quelle partie de la feuille on est.
    const avant = section.slice(0, m.index);
    const remp = avant.lastIndexOf(" zzremplacants ");
    const fin = avant.lastIndexOf(" zzentraineur ");
    return { trouve: true, remplacant: remp > fin, approx: e !== n };
  }
  return { trouve: false };
}

async function verifierCompo(c) {
  const res = { nom: `${c.equipe} · ${c.competition.toUpperCase()} ${c.annee}`, points: [] };
  const signal = (niveau, message) => res.points.push({ niveau, message });
  let page = null;
  for (const t of titresFinale(c)) if ((page = await wikitexte(t))) break;
  if (!page) {
    signal("doute", "article Wikipedia de la finale introuvable");
    return res;
  }
  res.source = `https://en.wikipedia.org/wiki/${encodeURIComponent(page.titre.replace(/ /g, "_"))}`;
  const t = page.texte;

  // Score (on compare sans tenir compte du sens, nos scores sont du point de vue de l'équipe).
  const scoreWP = champ(t, "score");
  const nous = c.score.split(",")[0];
  if (scoreWP && paire(scoreWP) && paire(nous) !== paire(scoreWP)) {
    signal("erreur", `score « ${c.score} » : Wikipedia indique ${scoreWP}`);
  }
  const tab = c.score.match(/(\d+-\d+) aux t\.a\.b\./);
  const tabWP = champ(t, "penaltyscore") || champ(t, "penalties");
  if (tab && tabWP && paire(tab[1]) !== paire(tabWP)) {
    signal("erreur", `tirs au but « ${tab[1]} » : Wikipedia indique ${tabWP}`);
  }
  if (!tab && tabWP && paire(tabWP)) signal("erreur", `Wikipedia indique une séance de tirs au but (${tabWP}) absente de nos données`);

  // Titulaires : on cherche dans la partie « feuille de match » de l'article.
  const debut = t.search(/={2,4}\s*(Details|Match details|Match)\s*={2,4}/i);
  let section = debut >= 0 ? t.slice(debut) : t;
  const finSec = section.slice(10).search(/\n==\s*(See also|References|Notes|Aftermath|Statistics|Post-match)\s*==/i);
  if (finSec >= 0) section = section.slice(0, finSec + 10);
  // Le nom affiché d'un lien [[Cible|Affiché]], et {{sortname|Prénom|Nom}} → « Prénom Nom ».
  section = section
    .replace(/'''\s*(substitutes?|subs)\s*:?\s*'''/gi, " zzremplacants ")
    .replace(/'''\s*(manager|head coach|coach)\s*:?\s*'''/gi, " zzentraineur ")
    .replace(/\{\{sortname\|([^|}]*)\|([^|}]*)[^}]*\}\}/gi, " $1 $2 ")
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, " $1 ");
  section = " " + norm(section) + " ";
  for (const tit of c.titulaires) {
    const s = statutDans(section, tit.nom);
    if (!s.trouve) signal("doute", `${tit.nom} introuvable dans la feuille de match`);
    else if (s.remplacant) signal("erreur", `${tit.nom} apparaît parmi les remplaçants, pas les titulaires`);
  }
  return res;
}

// ---------------------------------------------------------------- rapport
function repartis(liste, n) {
  if (!n || n >= liste.length) return liste;
  const pas = liste.length / n;
  return Array.from({ length: n }, (_, i) => liste[Math.floor(i * pas)]);
}

const ICONES = { erreur: "🔴", doute: "🟠", info: "⚪" };

function markdown(resJ, resC, meta) {
  const l = [];
  const compte = (res, niv) => res.reduce((s, r) => s + r.points.filter((p) => p.niveau === niv).length, 0);
  const tous = [...resJ, ...resC];
  l.push(`# Vérification des faits · ${meta.date}`);
  l.push("");
  l.push(`${resJ.length} joueurs et ${resC.length} compos vérifiés${meta.echantillon ? " (échantillon)" : ""}. ` +
    `Sources : Wikidata et Wikipedia en anglais (carrières : les deux ; nationalités : Wikidata ; finales : Wikipedia).`);
  l.push("");
  l.push(`- 🔴 ${compte(tous, "erreur")} erreur(s) probable(s) : à corriger après un coup d'œil`);
  l.push(`- 🟠 ${compte(tous, "doute")} doute(s) : la source n'a pas permis de trancher`);
  l.push(`- ⚪ ${compte(tous, "info")} info(s) : différence sans doute voulue (prêts, petits passages)`);
  l.push(`- ✅ ${tous.filter((r) => !r.points.length).length} fiche(s) sans aucune remarque`);
  const bloc = (titre, res, lien) => {
    const avec = res.filter((r) => r.points.length);
    if (!avec.length) return;
    l.push("", `## ${titre}`, "");
    for (const r of avec) {
      const ordre = { erreur: 0, doute: 1, info: 2 };
      r.points.sort((a, b) => ordre[a.niveau] - ordre[b.niveau]);
      l.push(`**${r.nom}**${lien(r)}`);
      for (const p of r.points) l.push(`- ${ICONES[p.niveau]} ${p.message}`);
      if (r.carriere && r.points.some((p) => p.niveau !== "info")) {
        l.push(`- Carrière selon ${r.wikipedia ? "Wikipedia" : "Wikidata"} : ${r.carriere.join(" → ")}`);
      }
      l.push("");
    }
  };
  bloc("Joueurs", resJ, (r) =>
    (r.wikidata ? ` · [${r.wikidata}](https://www.wikidata.org/wiki/${r.wikidata})` : "") +
    (r.wikipedia ? ` · [Wikipedia](${r.wikipedia})` : ""));
  bloc("Finales", resC, (r) => (r.source ? ` · [article](${r.source})` : ""));
  return l.join("\n");
}

async function main() {
  const d = charger();
  const clubsParNom = new Map(d.clubs.map((c) => [c.nom, c]));
  let joueurs = d.joueurs;
  if (FILTRE_JOUEUR) joueurs = joueurs.filter((j) => norm(j.nom).includes(norm(FILTRE_JOUEUR)));
  else joueurs = repartis(joueurs, ECHANTILLON);
  const compos = FILTRE_JOUEUR ? [] : repartis(d.compos, ECHANTILLON ? Math.max(2, Math.ceil(ECHANTILLON / 3)) : 0);

  const erreurReseau = (nom, e) => ({ nom, points: [{ niveau: "doute", message: `vérification impossible (${e.message})` }] });
  let faits = 0;
  const progres = (total) => () => { if (++faits % 25 === 0) console.error(`… ${faits}/${total}`); };
  const p1 = progres(joueurs.length + compos.length);

  if (!SANS_JOUEURS && joueurs.length) {
    // Préchargement par lots : quelques dizaines de requêtes au lieu de plusieurs par joueur.
    await rechercheGroupee(joueurs.map((j) => j.nom));
    const ents = (await entites(joueurs.flatMap((j) => parNom.get(j.nom) || []))).filter(Boolean);
    await entites(ents.flatMap((e) => [...idsDe(e, "P54"), ...idsDe(e, "P1532"), ...idsDe(e, "P27")]));
    await pagesWikipedia(ents.map(titreWikipedia));
    console.error(`préchargé : ${parNom.size}/${joueurs.length} joueurs trouvés d'un coup, ${cacheEntites.size} fiches Wikidata, ${cachePages.size} pages Wikipedia`);
  }
  const resJ = SANS_JOUEURS ? [] : await parLots(joueurs, 4, async (j) => {
    if (Date.now() > FIN) return { nom: j.nom, points: [{ niveau: "doute", message: "pas vérifié (temps écoulé)" }] };
    try { return await verifierJoueur(j, clubsParNom); }
    catch (e) { return erreurReseau(j.nom, e); }
    finally { p1(); }
  });
  const resC = SANS_COMPOS ? [] : await parLots(compos, 2, async (c) => {
    if (Date.now() > FIN) return { nom: `${c.equipe} · ${c.competition.toUpperCase()} ${c.annee}`, points: [{ niveau: "doute", message: "pas vérifié (temps écoulé)" }] };
    try { return await verifierCompo(c); }
    catch (e) { return erreurReseau(`${c.equipe} · ${c.competition.toUpperCase()} ${c.annee}`, e); }
    finally { p1(); }
  });

  const meta = { date: new Date().toISOString().slice(0, 10), echantillon: Boolean(ECHANTILLON) };
  const md = markdown(resJ, resC, meta);
  fs.writeFileSync(`${SORTIE}.md`, md + "\n");
  fs.writeFileSync(`${SORTIE}.json`, JSON.stringify({ ...meta, joueurs: resJ, compos: resC }, null, 2) + "\n");
  console.log(md);
}

if (require.main === module) {
  main().catch((e) => {
    console.error("✗ " + e.stack);
    process.exit(1);
  });
} else {
  module.exports = { ressemblance, carriereWikipedia, associer, statutDans, norm };
}
