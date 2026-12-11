# Le Vestiaire

Quiz foot (app web installable, marche hors ligne) : carrières de joueurs, clubs et compos de finales.
En ligne : https://levestiaire-app.netlify.app

## Où sont les choses

| Dossier | Contenu |
|---|---|
| `data/joueurs.json` | Les joueurs : nom, nationalité, notoriété (1 star, 2 connu, 3 peu connu), poste, clubs dans l'ordre, alias acceptés |
| `data/compos.json` | Les finales : équipe, compétition (`ldc`, `cdm`, `euro`), année, adversaire, score, lieu, niveau 1-3, système, couleurs du maillot, 11 titulaires (de droite à gauche, dans l'ordre du système) |
| `data/clubs.json` | Les clubs : nom, pays, deux couleurs (`#rrggbb` ou `null`), alias acceptés |
| `src/` | L'app : `index.html` (avec des marqueurs `/*@@…@@*/` où les données sont injectées), `sw.js`, manifeste, icônes |
| `scripts/verifier.js` | Vérifie la cohérence des données |
| `scripts/build.js` | Construit le site final dans `dist/` |

Chaque ligne d'un fichier `data/*.json` est un enregistrement : pour ajouter un joueur, on copie une ligne et on la modifie.

## Commandes (Node 20+, aucune dépendance)

```sh
node scripts/verifier.js   # contrôle les données
node scripts/build.js      # construit dist/
npm run dev                # construit puis sert le site en local
```

## Ce que vérifie `verifier.js`

- champs obligatoires présents et bien formés, pas de doublons ;
- chaque club d'une carrière existe dans `clubs.json`, pas deux fois le même club de suite ;
- chaque compo a 11 titulaires distincts, un système que l'app sait dessiner, un score lisible ;
- quand une finale est saisie pour les deux équipes : adversaires, score (inversé), lieu et joueurs cohérents.

Il ne vérifie pas que les faits sont vrais (une carrière peut être cohérente et fausse).
Les données ont été saisies de mémoire : une vérification des faits reste à faire.

## Déploiement

Netlify construit le site depuis ce dépôt (voir `netlify.toml`) :
- chaque pull request reçoit un aperçu ;
- chaque fusion dans `main` part en production.

Le build s'arrête si `verifier.js` trouve une erreur : des données incohérentes ne partent jamais en ligne.
La version du cache hors ligne (`VERSION` dans `sw.js`) est calculée automatiquement à chaque build.
