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

## Commandes

- Batteurs : Maj gauche / Maj droite (ou Z / M, ← / →)
- Lanceur : maintenir Espace (ou Entrée, ↓) puis relâcher
- Secouer : X et N (ou ↑) — attention au TILT
- Pause : Échap ou P
- Tactile : moitié gauche / moitié droite de l’écran ; la moitié droite tient le lanceur quand une bille l’attend ; bouton ⇆ pour secouer
- Manette : gâchettes pour les batteurs, A pour le lanceur, Start pour la pause

## Technique

- TypeScript strict, Vite, aucun moteur externe : physique maison à pas fixe (1/480 s), capsules de batteurs avec transfert de vitesse angulaire, rampes surélevées, trous, cibles tombantes, spinners, portes à sens unique
- Code modulaire : `physics/` (monde, collisions, batteurs), `tables/` (châssis commun + 4 tables déclaratives), `rules/` (score, missions, multibille, tilt), `meta/` (records, succès, déblocages), `save/` (sauvegarde), `render/` (Canvas 2D, afficheur à points 128×32), `audio/` (sons et musique synthétisés), `input/`, `ui/`
- Rendu : couche fixe pré-calculée par table, éléments animés par-dessus, qualité automatique qui passe en mode économie si l’appareil peine
- Sauvegarde versionnée (enveloppe avec somme de contrôle, copie de secours restaurée automatiquement, migrations), reprise de partie au début de la bille en cours
- 109 tests automatisés (physique, étanchéité des tables à pleine vitesse, accessibilité des rampes depuis les batteurs, règles, sauvegarde, succès, afficheur) + parcours complet simulé des quatre tables
- Parcours navigateur Playwright : menus, réglages persistants, partie au clavier, pause, reprise, partie complète jusqu’aux initiales, quatre tables, tactile multi-doigts sur téléphone et mesure des images/s
- CI GitHub bloquante (types, lint, tests, build, parcours navigateur) puis déploiement GitHub Pages

```bash
npm install
npm run dev        # développement
npm run ci         # tout ce que vérifie la CI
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

## Appli iOS

Le même jeu existe en appli iPhone et iPad (Capacitor), construite et lancée sur un simulateur iPhone à chaque PR (`.github/workflows/ios.yml`, `e2e/ios.mjs`).

- **Usages d'iOS** : plein écran sans barre d'état, indicateur d'accueil discret (un premier glisser du bas ne quitte pas la partie par mégarde), interface hors de l'encoche et de la barre d'accueil (`env(safe-area-inset-*)`), pas de rebond de la page. Le **glisser depuis le bord gauche** fait ce que fait le bouton retour d'Android ; l'appli ne se ferme jamais d'elle-même (règle de l'App Store). En arrière-plan, la partie se met en pause.
- **Icône et démarrage** : `npm run mobile:icones-ios` (même source que l'icône Android).
- **Version** : `npm run mobile:ios` reprend la version de `package.json` (et le numéro de build, comme le versionCode d'Android).

```bash
npm run mobile:ios      # jeu construit -> ios/ (Mac avec Xcode pour la suite)
open ios/App/App.xcodeproj
```

**Ce qu'il reste à faire de ton côté (Kevin)** : sans compte Apple Developer (99 $ par an), l'appli n'est pas signée ; elle tourne sur le simulateur mais ne s'installe ni sur un vrai iPhone, ni sur TestFlight, ni sur l'App Store. Avec le compte, il faudra créer l'identifiant `dev.kevin.kevflip` dans App Store Connect et ajouter aux secrets du dépôt le certificat de distribution et une clé d'API App Store Connect ; la CI pourra alors publier sur TestFlight.

## Illustrations

Plateaux, écran titre et portraits des gardiens peints par génération d’images (Kling), convertis en WebP dans `src/assets/art/`. Les invites sont dans `art/prompts.md`.
