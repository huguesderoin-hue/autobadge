# Autobadge, app de test

But : vérifier sur de vrais téléphones que l'arrivée et le départ sont détectés, app fermée, téléphone en poche.
Ce n'est pas l'app vendue : pas d'abonnement, pas d'export d'heures, pas de compte.

- `modules/detection-trajet` : code natif. iPhone (Swift) : visites, zones, gros déplacements, historique des mouvements. Android (Kotlin) : changements d'activité et zones.
- `src/moteur.ts` : la règle « tu arrives et tu restes ». Testée : `npm test`.
- `App.tsx` : l'écran. Boutons « J'arrive » / « Je pars » = l'heure vraie, à comparer avec la détection.

Tout reste sur le téléphone. Le fichier exporté ne contient aucune position GPS.

## Fabriquer l'app (sans Mac)

    npm install
    npx eas-cli@latest login
    npx eas-cli@latest device:create                          # inscrire l'iPhone
    npx eas-cli@latest build --profile test --platform ios
    npx eas-cli@latest build --profile test --platform android

Vérifier que le code iPhone compile, sans compte Apple (app non installable sur un iPhone) :

    npx eas-cli@latest build --profile verif --platform ios

iPhone : compte Apple Developer payant nécessaire. Android : rien d'autre que le compte Expo.
Ne jamais mettre dans ce dépôt un mot de passe, un jeton Expo ou un certificat Apple.

## État

Compilée par Expo pour iPhone (simulateur) et Android le 30/12/2026. Premier trajet réel sur Android : réveils en arrière-plan OK, fin de trajet encore à vérifier.
