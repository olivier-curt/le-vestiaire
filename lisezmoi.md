# Le Vestiaire : version app mobile (PWA)

Ce dossier est une app web installable. Une fois en ligne à une adresse https,
on l'ouvre sur son téléphone et on l'ajoute à l'écran d'accueil : elle s'ouvre
alors en plein écran, avec son icône, et marche hors ligne.

## Contenu
- `index.html` : l'app (349 joueurs, 58 compos, 421 clubs)
- `manifest.webmanifest` : nom, couleurs, icônes de l'app
- `sw.js` : fait marcher l'app hors ligne
- `icons/` : icônes tirées du logo A v2
- `_logo-sources/` : les pistes de logo d'origine (pas nécessaires en ligne)

## Mettre en ligne (une fois, ~5 min)
Option la plus simple : Netlify Drop
1. Créer un compte gratuit sur netlify.com
2. Aller sur app.netlify.com/drop
3. Glisser ce dossier entier (dézippé) dans la page
4. Netlify donne une adresse du type https://xxx.netlify.app (renommable dans les réglages du site)

Alternative : GitHub Pages (dépôt public, Settings → Pages), utile plus tard pour les stores.

## Installer sur téléphone
- iPhone : ouvrir le lien dans Safari → bouton Partager → « Sur l'écran d'accueil »
- Android : ouvrir le lien dans Chrome → menu ⋮ → « Installer l'application »

## Publier une mise à jour
Remplacer `index.html`, puis changer `VERSION` en haut de `sw.js`
(vestiaire-v1 → vestiaire-v2), et re-glisser le dossier sur Netlify.

## Notes
- Scores, records et joueurs déjà joués restent sur chaque téléphone.
- Les données ont été saisies de mémoire par Claude : à vérifier avant une sortie sur les stores.
