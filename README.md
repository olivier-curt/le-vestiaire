# Le Vestiaire

Quiz foot (app web installable, marche hors ligne) : carrières de joueurs, clubs et compos de finales.
En ligne : https://levestiaire-app.netlify.app

## Où sont les choses

| Dossier | Contenu |
|---|---|
| `data/joueurs.json` | Les joueurs : nom, nationalité, notoriété (1 star, 2 connu, 3 peu connu), poste, clubs dans l'ordre, alias acceptés |
| `data/compos.json` | Les finales : équipe, compétition (`ldc`, `cdm`, `euro`), année, adversaire, score, lieu, niveau 1-3, système, couleurs du maillot, 11 titulaires (de droite à gauche, dans l'ordre du système) |
| `data/clubs.json` | Les clubs : nom, pays, deux couleurs (`#rrggbb` ou `null`), alias acceptés |
| `index.html` | La page de l'app (écrans du menu et des trois jeux) |
| `src/main.js` | Point d'entrée : démarre l'app |
| `src/navigation.js` | Passage du menu aux jeux |
| `src/jeux/qui.js` | Jeu « Carrière · Qui ? » |
| `src/jeux/ou.js` | Jeu « Carrière · Où ? » |
| `src/jeux/compo.js` | Jeu « La Compo » ; `compo-systemes.js` = les systèmes de jeu dessinés sur le terrain |
| `src/commun/` | Ce que les jeux partagent : joueurs et reconnaissance des noms (`joueurs.js`), clubs (`clubs.js`), historique et records (`historique.js`), déjà joués (`vus.js`), outils de texte et de page |
| `src/donnees.js` | Met les données `data/*.json` au format attendu par les jeux |
| `src/styles/app.css` | Les styles |
| `src/sw.js` | Le service worker (hors ligne) |
| `public/` | Manifeste et icônes, copiés tels quels |
| `vite.config.mjs` | Construction avec Vite : version affichée, bandeau de test, cache hors ligne |
| `tests/unitaires/` | Tests de la logique : reconnaissance des noms et des clubs, conversion des données, systèmes de jeu |
| `tests/e2e/` | Tests dans un vrai navigateur : les trois jeux joués de bout en bout, sauvegardes, hors ligne |
| `scripts/verifier.js` | Vérifie la cohérence des données |

Chaque ligne d'un fichier `data/*.json` est un enregistrement : pour ajouter un joueur, on copie une ligne et on la modifie.

## Commandes (Node 22.12+)

```sh
npm install                # une fois : installe Vite, ESLint, Prettier, Vitest et Playwright
npm run dev                # serveur local, se recharge à chaque modification
                           # (l'adresse « Network » s'ouvre sur un téléphone du même Wi-Fi)
npm run verifier           # contrôle les données
npm run lint               # contrôle le code de l'app (ESLint) et sa mise en forme (Prettier)
npm run formater           # remet le code en forme
npm test                   # tests de la logique (une seconde)
npm run test:e2e           # joue les trois jeux dans Chromium (npx playwright install chromium la 1re fois)
npm run build              # contrôle les données puis construit dist/
npm run apercu             # sert dist/ pour tester le site construit (dont le hors ligne)
```

## Ce que vérifie `verifier.js`

- champs obligatoires présents et bien formés, pas de doublons ;
- chaque club d'une carrière existe dans `clubs.json`, pas deux fois le même club de suite ;
- chaque compo a 11 titulaires distincts, un système que l'app sait dessiner, un score lisible ;
- quand une finale est saisie pour les deux équipes : adversaires, score (inversé), lieu et joueurs cohérents.

Il ne vérifie pas que les faits sont vrais (une carrière peut être cohérente et fausse).
Les données ont été saisies de mémoire : une vérification des faits reste à faire.

## Déploiement

Le process complet (environnements, cycle d'un changement, retour arrière, checklist) est décrit dans [`docs/process.md`](docs/process.md).

Netlify construit le site depuis ce dépôt (voir `netlify.toml`) :
- chaque pull request reçoit un aperçu ;
- chaque fusion dans `main` part en production.

Le build s'arrête si `verifier.js` trouve une erreur : des données incohérentes ne partent jamais en ligne.
La version du cache hors ligne (`VERSION` dans `src/sw.js`) et la liste des fichiers à garder hors ligne sont calculées automatiquement à chaque build.

## Base Supabase

Les données sont aussi rangées dans une base Supabase (Postgres) :

| Table | Contenu |
|---|---|
| `competitions` | Ligue des champions, Coupe du monde, Euro… (type club ou sélection) |
| `equipes` | Clubs et sélections nationales : nom, type, pays, couleurs, alias |
| `joueurs` | Tous les joueurs (quiz Carrière et compos). Nationalité, poste et notoriété peuvent être vides |
| `carrieres` | Les clubs d'un joueur dans l'ordre. Le quiz Carrière ne prend que les joueurs qui en ont |
| `matchs` | Un match (finale, demi, poules…) : compétition, année, tour, lieu, les deux équipes, score en chiffres, prolongation, tirs au but |
| `compos` | La compo d'une équipe pour un match (0, 1 ou 2 par match) : système, maillot, difficulté |
| `joueurs_compo` | Les 11 joueurs d'une compo, reliés à `joueurs`, dans l'ordre du système |

Lecture publique avec la clé `anon`, écriture réservée à la clé `service_role`.

- `supabase/schema.sql` crée les tables (rejouable sans risque).
- `node scripts/export-supabase.js` génère `supabase/donnees.sql`, qui remplace tout le contenu des tables en une transaction et vérifie les comptes.
  Dans `compos.json`, un champ `tour` facultatif (`"demi-finale"`, `"poules"`…) indique le tour ; sans lui, c'est une finale.
- L'action « Synchroniser Supabase » rejoue les deux fichiers à chaque fusion dans `main` qui touche `data/`. Elle a besoin du secret `SUPABASE_DB_URL` (Supabase > Connect > Session pooler > URI, avec le mot de passe de la base).

Les fichiers `data/*.json` restent la source de vérité : on modifie le JSON, la base suit.
