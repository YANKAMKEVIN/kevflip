# KEVFLIP

Un flipper original à quatre tables peintes, jouable dans le navigateur au clavier, à la manette et au doigt.

**Jouer :** https://yankamkevin.github.io/kevflip/

## Les tables

| Table | Gardien | Caractère | Ouverture |
|---|---|---|---|
| Le Lagon des Corsaires | Capitaine Maréa | Initiation : une rampe, l’épave, trois champignons | dès le départ |
| La Forge Céleste | Orfèvre Bram | Deux rampes croisées, un batteur haut, quatre champignons | 400 000 sur le Lagon |
| Le Jardin de Minuit | Lune | Deux spinners, la mare centrale, deux banques de cibles | 600 000 sur la Forge |
| Néon Kaiju | Volt | Rapide : deux rampes, batteur haut gauche, banque VOLT | 800 000 sur le Jardin |

Chaque table a cinq missions (lancées depuis son trou), un multibille à trois verrous avec jackpots et super jackpot, un mode final quand les cinq missions sont réussies, des combos rampe/orbite, un skill shot, un multiplicateur de bonus jusqu’à x6, une extra ball et un TILT.

## Première partie

- Accueil à un seul gros bouton, sous le pouce : « Jouer » mène droit à la table (ou « Reprendre » à la bille en cours). Tables, records, succès, aide et réglages sont des boutons discrets en bas d’écran.
- La première bille sert de leçon : une main fantôme montre le lanceur (poser, maintenir, relâcher), puis les batteurs. Elle disparaît au premier coup de batteur et ne revient plus (drapeau `guide` de la sauvegarde, version 3).
- Fin de partie : un titre qui change à chaque belle partie, une phrase qui nomme la performance, la prochaine récompense en dernier ; sans record, l’écran dit en une phrase ce qui a manqué et « Rejouer » relance en un toucher.
- Toutes les cibles tactiles font au moins 44 px, les textes tiennent 4,5:1, et aucun état n’est signalé par la couleur seule (coche, étoile, flèche, trait).

## Le jeu qui se sent (1.3)

- Chaque coup qui rapporte affiche son chiffre (« +1 000 » dès le premier bumper) : il jaillit, dépasse puis se pose, et grossit avec les points (14 px pour un bumper, 30 px pour un super jackpot). Les chiffres du même coin s'empilent au lieu de se recouvrir et restent dans la table.
- Onde de choc autour du bumper ou du lance-bille touché, et petite vibration (8 ms) sur chaque bumper si les vibrations sont actives.
- La bille rapide laisse une comète lumineuse qui s'allonge et s'éclaire avec la vitesse.
- Ralenti bref (0,16 à 0,32 s) sur jackpot, multibille et super jackpot ; aucun en mouvement réduit.
- Fonctions pures dans `src/render/juice.ts`, testées dans `tests/juice.test.ts`.

## La table qui s'allume (1.5)

- À chaque partie, la table démarre éteinte : une vague de lumière la remonte du bas vers le haut en 1,25 s, les lampes et les bumpers s'allument à son passage, un relais claque à chaque section (avec une petite vibration).
- Puis toutes les lampes clignotent deux fois ensemble, avec un éclair chaud et un accord. Tout est fini en 2,1 s ; on peut tirer le lanceur pendant ce temps.
- La main fantôme de la première partie attend que la table soit allumée. En mouvement réduit, la table est allumée d'emblée.
- Fonctions pures dans `src/render/allumage.ts`, testées dans `tests/allumage.test.ts`.

## Les batteurs qui claquent (1.6)

![Avant / après](docs/captures/batteurs-avant-apres.webp)

- Un batteur levé s'allume d'un liseré de lumière et son pivot s'éclaire ; en balayant, il laisse un éventail lumineux.
- Chaque frappe sur la bille fait jaillir un éclat en étoile et des étincelles au point de contact. La force suit la vitesse du coup : douce, franche, ou tir canon avec onde, petite secousse, tinte métallique et vibration.
- Une bille qui se pose sur un batteur immobile ne déclenche rien : seules les vraies frappes comptent.
- Fonctions pures dans `src/render/batteurs.ts`, testées dans `tests/batteurs.test.ts`.

## Commandes

- Batteurs : Maj gauche / Maj droite (ou Z / M, ← / →)
- Lanceur : maintenir Espace (ou Entrée, ↓) puis relâcher
- Secouer : X et N (ou ↑) — attention au TILT
- Pause : Échap ou P
- Tactile : moitié gauche / moitié droite de l’écran ; la moitié droite tient le lanceur quand une bille l’attend ; bouton ⇆ pour secouer
- Manette : gâchettes pour les batteurs, A pour le lanceur, Start pour la pause

## Technique

- TypeScript strict, Vite, aucun moteur externe : physique maison à pas fixe (1/480 s), capsules de batteurs avec transfert de vitesse angulaire, rampes surélevées, trous, cibles tombantes, spinners, portes à sens unique
- Code modulaire : `physics/` (monde, collisions, batteurs), `tables/` (châssis commun + 4 tables déclaratives), `rules/` (score, missions, multibille, tilt), `meta/` (records, succès, déblocages, guide du premier geste, verdict de fin de partie), `save/` (sauvegarde), `render/` (Canvas 2D, afficheur à points 128×32), `audio/` (sons et musique synthétisés), `input/`, `ui/`
- Rendu : couche fixe pré-calculée par table, éléments animés par-dessus, qualité automatique qui passe en mode économie si l’appareil peine
- Sauvegarde versionnée (enveloppe avec somme de contrôle, copie de secours restaurée automatiquement, migrations), reprise de partie au début de la bille en cours
- 153 tests automatisés (physique, étanchéité des tables à pleine vitesse, accessibilité des rampes depuis les batteurs, règles, sauvegarde, succès, afficheur, guide du premier geste, verdict, palette : contrastes et simulation de daltonisme) + parcours complet simulé des quatre tables
- Parcours navigateur Playwright : menus, réglages persistants, partie au clavier, pause, reprise, partie complète jusqu’aux initiales, quatre tables, tactile multi-doigts sur téléphone et mesure des images/s
- Parcours « grille » (`e2e/grille.mjs`) sur téléphone debout : taille et place du bouton d’accueil, un toucher avant la première bille, premier geste guidé en moins de 10 s, main visible puis disparue, cibles d’au moins 44 px, contraste de chaque texte mesuré sur les pixels, file d’arrivée de la fin de partie
- CI GitHub bloquante (types, lint, tests, build, parcours navigateur, grille) puis déploiement GitHub Pages

```bash
npm install
npm run dev        # développement
npm run ci         # tout ce que vérifie la CI
npm run e2e:grille # la grille seule (après npm run build)
```

## L'appli Android

**Installer sur le téléphone :** ouvrir https://github.com/yankamkevin/kevflip/releases/latest/download/kevflip.apk depuis le téléphone, puis ouvrir le fichier téléchargé et autoriser l'installation.

- Plein écran (barres système masquées, un glissement depuis le bord les fait revenir), écran toujours allumé pendant la partie, portrait comme paysage.
- Bouton retour du téléphone : pause en pleine bille, puis reprise ; retour au titre depuis les menus ; sortie depuis le titre. Passer à une autre appli met la partie en pause.
- Tout est embarqué (illustrations, polices, sons) : l'appli marche hors ligne.
- Icône et écran de démarrage tirés de l'affiche du titre (`npm run mobile:icones`).

| Fichier | Rôle |
|---|---|
| `capacitor.config.json`, `android/` | projet Android (Capacitor) ; `MainActivity.java` : plein écran et touche retour |
| `src/native/` | bouton retour et mise en arrière-plan dans l'appli |
| `mobile/` | icônes, contrôle du jeu construit (rien chargé depuis Internet), clé de signature |
| `e2e/android.mjs` | parcours complet sur un vrai Android (émulateur de la CI ou téléphone en USB) |
| `.github/workflows/android.yml` | construit l'APK, le joue sur émulateur, le publie à chaque fusion dans `main` |

Signature : avec les secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD` (créés par `bash mobile/creer-cle.sh`, la même clé pour tous les jeux), chaque nouvel APK s'installe par-dessus le précédent ; sans eux, l'APK est signé avec une clé de debug jetable.

```bash
npm run mobile:sync   # construit le jeu et le copie dans le projet Android
npm run mobile:apk    # APK de sortie (Android SDK requis)
npm run mobile:test   # parcours sur un téléphone branché en USB ou un émulateur
```

## Illustrations

Plateaux, écran titre et portraits des gardiens peints par génération d’images (Kling), convertis en WebP dans `src/assets/art/`. Les invites sont dans `art/prompts.md`.
