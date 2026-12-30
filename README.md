# Autobadge

Suivi personnel des heures de travail, iPhone et Android. Tout reste sur le téléphone : ni compte, ni serveur.

- `src/coeur.ts` : Start, Pause, Stop, corrections, heures en plus, rappels d'oubli. Aucune dépendance, tout est testé. L'écran, le widget et l'automatique passent par ces mêmes fonctions.
- `src/donnees.ts` : lecture et écriture du fichier d'heures, position au Start et au Stop.
- `src/rappels.ts` : notifications, reprogrammées à chaque changement.
- `src/Badge.tsx`, `Semaine.tsx`, `Export.tsx`, `EcranReglages.tsx` : les écrans, repris de l'appli perso `badgeuse-v2`.
- `src/releve.ts` : relevés Excel et PDF.
- `src/EcranTest.tsx`, `src/moteur.ts` : test de la détection (Réglages > Tester la détection).
- `modules/detection-trajet` : code natif Swift et Kotlin.

Règles : l'heure d'origine d'une correction est toujours gardée ; une position absente est dite absente ; un fichier illisible n'est jamais écrasé.

## Vérifier et fabriquer

    npm install
    npm test
    npm run typecheck
    npx eas-cli@latest build --profile verif --platform all   # Android installable, iPhone : compilation seule
    npx eas-cli@latest build --profile test --platform ios    # iPhone, compte Apple Developer nécessaire

Ne jamais mettre dans ce dépôt un mot de passe, un jeton Expo ou un certificat Apple.

## Reste à faire

Lieu et plage horaire (automatique), widgets, accueil, sauvegarde, abonnement.
