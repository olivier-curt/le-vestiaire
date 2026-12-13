# Process : du changement à la mise en prod

Un seul principe : **`main` = la production**. Rien n'y arrive sans passer par une pull request.

## Les environnements

| Environnement | Où | Quand il se met à jour | Base de données |
|---|---|---|---|
| **Local** | `npm run dev` sur ton ordi (ou ton téléphone sur le même Wi-Fi) | à la main | aucune (données injectées au build) |
| **Test (aperçu)** | une URL par pull request, donnée par Netlify dans la PR | à chaque push sur la branche | aucune pour l'instant |
| **Production** | https://levestiaire-app.netlify.app | à chaque fusion dans `main` | projet Supabase `le-vestiaire` |

Les aperçus affichent un bandeau orange **« Version de test »**. En bas de chaque écran, la ligne
`Version AAAA-MM-JJ · abc1234` donne la date du build et le commit : c'est ce qu'un testeur
doit citer quand il signale un bug.

## Le cycle d'un changement

1. **Une idée ou un bug = un ticket** (GitHub Issues). Un ticket = une chose.
2. **Une branche par ticket**, partie de `main` : `feat/…` (nouveauté), `fix/…` (bug),
   `data/…` (données), `process/…` (outillage).
3. **Une pull request** vers `main`. Netlify construit l'aperçu ; GitHub lance « Vérifier les données ».
4. **Tester sur l'aperçu**, sur téléphone. Envoyer le lien aux testeurs si besoin.
5. **Fusionner** quand la vérification est verte et que l'aperçu est bon : la prod se met à jour
   en une minute, et les téléphones récupèrent la nouvelle version à la prochaine ouverture.

## Si une mise en prod casse quelque chose

Netlify garde tous les déploiements : *Deploys* → choisir le dernier bon → **Publish deploy**.
Le site revient en arrière immédiatement. Ensuite, corriger via une nouvelle PR (ne jamais
modifier `main` directement).

## Données et base Supabase

- Les fichiers `data/*.json` sont la source de vérité. La base suit automatiquement à chaque fusion
  (action « Synchroniser Supabase », qui a besoin du secret `SUPABASE_DB_URL`).
- Pour l'instant l'app ne lit pas la base : un seul projet Supabase suffit.
- **Avant que l'app lise ou écrive dans la base** (comptes, scores), il faudra :
  - un second projet Supabase pour les aperçus, pour ne jamais tester sur les vraies données ;
  - des migrations numérotées dans `supabase/migrations/` pour toute évolution du schéma,
    appliquées d'abord en test puis en prod.

## Checklist avant de fusionner

- [ ] « Vérifier les données » est vert (données, contrôle du code, tests, build, trois jeux joués automatiquement, hors ligne)
- [ ] Aperçu testé sur un téléphone (iPhone et Android si possible)
- [ ] Les trois jeux se lancent et se terminent
- [ ] Le mode hors ligne marche encore (ouvrir, passer en mode avion, recharger)
