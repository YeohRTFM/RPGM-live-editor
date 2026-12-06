# RPG Maker Live Editor v1.4.1

Addon non officiel pour RPG Maker MV et MZ. Overlay HTML déclenché par F6, pour modifier l'état de la partie en mémoire.

## Installation sur un jeu compilé

1. Faites une copie complète du jeu.
2. Placez `RPGLiveEditor.js` dans `js/plugins/` (ou `www/js/plugins/` si le jeu utilise un dossier `www`).
3. Ajoutez une entrée dans le tableau `$plugins` de `js/plugins.js` en conservant les autres entrées :
   ```js
   {
     "name": "RPGLiveEditor",
     "status": true,
     "description": "Live editor",
     "parameters": {}
   }
   ```
4. Vérifiez la syntaxe du tableau et les virgules entre les entrées.
5. Lancez une partie et pressez F6.

## Correctif v1.4.1

- **Texte flou / pixelisé** sur certains jeux (notamment les anciens moteurs MV/NW.js), surtout dans la barre du bas (« Rafraîchir », « Annuler les modifications »). L'overlay n'est plus centré par `transform: translateX(-50%)`, qui pouvait tomber sur un demi-pixel, mais par des marges automatiques. Un repli de largeur est prévu pour les moteurs trop anciens pour `min()`.
- Un `image-rendering` imposé globalement par le jeu (ex. `pixelated`) est neutralisé dans l'overlay.
- Les deux boutons de la barre du bas sont séparés par un petit espace.

## Nouveautés v1.4.0

### Retraits
- Les onglets **Équipements** et **Compétences / États** sont supprimés, ainsi que leur écriture (`changeEquip`, `learnSkill`, `forgetSkill`, `addState`, `removeState`). Ils étaient peu fiables et pouvaient perturber certains jeux.
- Le snapshot ne capture, ne compare et ne restaure plus les équipements, compétences et états. Il couvre l'or, l'inventaire, les variables et, pour chaque personnage, le niveau/EXP, HP/MP/TP et les bonus de paramètres.

### Recherche par quantité (Inventaire et Variables)
- Un nombre seul (`5`) trouve les entrées dont le nom ou l'ID contient `5`, **ou** dont la quantité/valeur vaut exactement 5.
- Opérateurs sur la quantité/valeur : `=5` (exacte), `>0`, `<10`, `>=1`, `<=3`. Ils se combinent avec des mots : `potion >0`.
- Pour les variables texte, le texte de la valeur est aussi cherché.

### Variables
- « Valeur non nulle uniquement » est maintenant **coché par défaut**.

## Nouveautés v1.3.0

### Onglet Variables
- Nouvel onglet **Variables** pour lire et modifier les variables du jeu (`$gameVariables`) : compteurs, points de compétence, progression de quêtes, etc.
- Les noms viennent de la base de données du jeu (`$dataSystem.variables`). La plage d'IDs est la même que celle acceptée par `Game_Variables.setValue`.
- Recherche par **nom** ou **ID** (avec ou sans `#`), insensible à la casse et aux accents, plusieurs mots possibles. Le champ garde focus et curseur pendant la frappe.
- Filtres : « Variables nommées uniquement » (activé par défaut, car beaucoup de jeux ont des centaines de variables sans nom) et « Valeur non nulle uniquement ».
- Les variables **texte** (posées par script) sont éditables comme du texte. Les valeurs d'un autre type (objet, booléen…) sont affichées en lecture seule.
- Affichage limité aux 200 premiers résultats pour rester fluide ; la recherche permet d'affiner.
- Les variables sont incluses dans le **snapshot** : capture, comparaison (onglet Snapshot) et restauration (« Annuler les modifications »).
- Les valeurs numériques sont tronquées à l'entier, comme le fait le moteur.
- Une variable vide (jamais utilisée, `null` après chargement d'une sauvegarde) est traitée comme `0`, comme le moteur : seules les variables réellement modifiées apparaissent dans la comparaison du snapshot.

## Nouveautés v1.2.0

### Recherche
- La recherche d'inventaire porte sur le **nom**, l'**ID** (avec ou sans `#`) et la **catégorie** (Objets, Armes, Armures), et plus seulement sur l'ID.
- Insensible à la casse et aux accents : « epee » trouve « Épée ».
- Plusieurs mots possibles, dans n'importe quel ordre : « potion soin ».
- Correction d'un bug : le champ de recherche perdait son écouteur après la première frappe. Seule la liste de résultats est désormais remplacée, le champ conserve focus et curseur.
- Le filtre des compétences utilise la même recherche tolérante, et son contenu est conservé quand l'écran se redessine.

### Ergonomie
- **Plus de remontée en haut** après une modification, dans tous les onglets. Le scroll principal, le scroll des listes internes (compétences, états) et l'état ouvert/fermé de « Bonus internes » sont conservés.
- **Mise à jour des valeurs sur place** : les champs numériques ne sont plus recréés à chaque changement. Les flèches ▲▼ fonctionnent donc correctement en clics successifs et le champ garde le focus.
- Les valeurs dépendantes sont synchronisées après chaque modification : HP/MP et leur maximum affiché, paramètres effectifs, bonus, total d'or.
- **Curseur de souris toujours visible** dans l'overlay, même quand le jeu ou un plugin le masque (`cursor:none`). Le jeu lui-même n'est pas modifié.
- Les listes déroulantes d'équipement redessinent toujours l'onglet, mais en conservant la position du scroll.

### Corrections
- `RPGLiveEditor.refresh()` appelait une méthode inexistante ; elle redessine maintenant l'overlay.

## Nouveautés v1.1

- Paramètres effectifs éditables, en plus des bonus `_paramPlus`.
- Modification de l'équipement porté par emplacement via `changeEquip`.
- Apprentissage / oubli des compétences.
- Ajout / retrait des états.
- Snapshot étendu : or, inventaire, niveau/EXP, HP/MP/TP, bonus de paramètres, compétences, états, tours d'états et équipements.
- Comparaison snapshot / état courant.
- Onglet de gestion des personnages, argent, inventaire, équipements, compétences/états et snapshot.
- Rafraîchissement de plusieurs fenêtres standard connues.
- Isolation clavier, souris, pointeur, tactile et molette au sein de l'overlay.
- Avertissement console si des plugins activés semblent intercepter les entrées.

## Limites

- Le snapshot est uniquement en mémoire et ne survit pas à la fermeture du jeu.
- Les interrupteurs, quêtes, monnaies personnalisées, paramètres ajoutés par plugins, compétences/états personnalisés et données arbitraires de plugins tiers ne sont pas inclus.
- L'édition d'un paramètre effectif utilise `addParam` pour compenser la valeur courante ; des caps, traits, états ou plugins tiers peuvent empêcher d'obtenir exactement la cible demandée.
- La restauration du snapshot remet le niveau/EXP, mais ne retire pas les compétences éventuellement apprises par un changement de niveau (elles ne sont plus gérées).
- Les fenêtres ajoutées par des plugins tiers ne sont pas toutes détectables/rafraîchissables automatiquement.
- La recherche d'inventaire ne porte pas sur les descriptions des objets.
- Ne contourne pas le chiffrement, les protections ou les contrôles d'intégrité.
- Tester sur une copie de travail. L'utilisation doit respecter les droits et conditions applicables au jeu.

## Paramètres

| Paramètre | Défaut | Description |
|---|---:|---|
| ToggleKey | F6 | Raccourci overlay |
| IncludeEquipped | false | Option transmise à gainItem |
| MaxGold | 99 999 999 | Limite de l'or |
| MaxItemCount | 999 | Limite de quantité |
| MaxLevel | 99 | Limite de niveau |
| MaxParameter | 999 999 | Limite des paramètres effectifs |

## API développeur

```js
RPGLiveEditor.open();
RPGLiveEditor.close();
RPGLiveEditor.refresh();   // redessine l'overlay
RPGLiveEditor.captureSnapshot();
RPGLiveEditor.restoreSnapshot();
RPGLiveEditor.getSnapshotDiff();
RPGLiveEditor.getEngine();
```

## Structure

```text
rpgm-live-editor-v1.4.1/
├── js/plugins/RPGLiveEditor.js
└── README.md
```
