# Woodworkshop3D

Modélisation de meubles en planches, dans le navigateur, avec un rendu « blueprint » sombre. On choisit les planches disponibles, on assemble le meuble en 3D, puis on obtient la liste de débit.

## Démarrer

Node 20.19 ou plus récent.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # build de production dans dist/
```

## Onglets

1. **Préparation** : les modèles de planches (matériau + épaisseur). Les standards sont décochés par défaut ; on coche ceux qu'on veut utiliser et on peut ajouter des modèles personnalisés.
2. **Éditeur** : le meuble en 3D.
   - `+` dans le panneau de droite ajoute une planche d'un modèle coché, collée à la planche sélectionnée.
   - Cliquer une planche la sélectionne. Glisser une **grande face** la déplace, glisser un **chant** l'étire ; la cote affichée est cliquable pour taper la valeur.
   - Les faces s'aimantent entre elles (face contre face et affleurement). `Alt` désactive l'aimant, `Shift` bloque sur un axe, `Ctrl` déplace verticalement.
   - **Mise à plat** pose toutes les planches au sol avec leurs dimensions.
3. **Jointures** : à venir.
4. **Estimations** : à venir.

Tout est sauvegardé automatiquement dans le navigateur. Import / export JSON en bas à droite.

## Raccourcis

| Touche | Action |
| --- | --- |
| `1` … `4` | Changer d'onglet |
| `Q` / `F` / `S` / `T` | Vue 3D / face / côté / dessus |
| `Home` | Recentrer |
| `P` | Mise à plat |
| `R` / `Shift+R` | Pivoter / basculer la planche |
| `Ctrl+D` | Dupliquer |
| `Suppr` | Supprimer |
| `Ctrl+Z` / `Ctrl+Y` | Annuler / rétablir |
| Glisser le vide / clic droit / molette | Orbite / panoramique / zoom |

## GitHub Pages

Le workflow `.github/workflows/deploy.yml` build et publie le site à chaque push sur `main`. Une seule chose à faire dans le dépôt : **Settings > Pages > Source : GitHub Actions**.

Points d'attention déjà gérés :

- `base: './'` dans `vite.config.ts` : les assets sont en chemins relatifs, donc le site marche sous `https://<user>.github.io/<repo>/` sans coder le nom du dépôt.
- Pas de routeur : les onglets sont un état interne, il n'y a donc pas de 404 au rechargement (Pages ne sait pas réécrire les routes d'une SPA).
- La clé localStorage est préfixée (`woodworkshop3d/…`) car tous les sites Pages d'un même compte partagent la même origine.
- Les imports doivent respecter la casse exacte des fichiers : le build tourne sous Linux, sensible à la casse, contrairement à Windows.

## Sous le capot

Vite, TypeScript, Three.js, [camera-controls](https://github.com/yomotsu/camera-controls), [zod](https://zod.dev) pour valider les imports et [mitt](https://github.com/developit/mitt) pour les événements. Pas de framework UI. Toutes les longueurs sont en millimètres.

```
src/
  model/     données, store (undo/redo), sauvegarde, modèles standards, mise à plat
  scene/     rendu Three.js, caméra, interactions (déplacement, extrusion), cotes
  editing/   commandes sur les planches (ajout, rotation, duplication…)
  ui/        onglets, panneaux, raccourcis
  utils/     DOM, téléchargement, aimantation
```
