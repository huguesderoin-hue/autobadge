# Autobadge

Suivi personnel des heures de travail, iPhone et Android. Tout reste sur le téléphone : ni compte, ni serveur.

- `src/coeur.ts` : Start, Pause, Stop, corrections, heures en plus, rappels d'oubli. Aucune dépendance, tout est testé. L'écran, le widget et l'automatique passent par ces mêmes fonctions.
- `src/stock.ts` : les heures en mémoire et sur le disque, partagées par les écrans et l'automatique.
- `src/donnees.ts` : ce que les écrans utilisent, position au Start et au Stop.
- `src/auto.ts` : zones de travail surveillées par le téléphone, même app fermée. Les règles sont dans `coeur.ts` (`zone`).
- `src/rappels.ts` : notifications, reprogrammées à chaque changement.
- `src/Badge.tsx`, `Semaine.tsx`, `Export.tsx`, `EcranReglages.tsx` : les écrans, repris de l'appli perso `badgeuse-v2`.
- `src/releve.ts` : relevés Excel et PDF.
- `src/EcranTest.tsx`, `src/moteur.ts` : test de la détection (Réglages > Tester la détection).
- `modules/detection-trajet` : code natif Swift et Kotlin. `Widget.kt` : widget Android ; ses appuis sont rejoués par `absorber` dans `coeur.ts`.

Règles : l'heure d'origine d'une correction est toujours gardée ; une position absente est dite absente ; un fichier illisible n'est jamais écrasé.

## Vérifier et fabriquer

    npm install
    npm test
    npm run typecheck
    npx eas-cli@latest build --profile verif --platform all   # Android installable, iPhone : compilation seule
    npx eas-cli@latest build --profile test --platform ios    # iPhone, compte Apple Developer nécessaire

Ne jamais mettre dans ce dépôt un mot de passe, un jeton Expo ou un certificat Apple.

## Reste à faire

Vérifier l'automatique sur de vrais téléphones, widget iPhone, accueil, sauvegarde, abonnement.
