import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';

import { dureePrevue, Reglages } from './coeur';
import type { Appli } from './donnees';
import { demander, permises } from './rappels';
import { BLANC, Bouton, CLAIR, duree, GRIS, JAUNE, NOIR, Pas, T } from './theme';

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

export default function EcranReglages({ a, tester }: { a: Appli; tester: () => void }) {
  const r = a.d!.reglages;
  const [notif, setNotif] = useState(true);
  useEffect(() => { permises().then(setNotif); }, []);
  const mettre = (x: Partial<Reglages>) => a.changer((d) => ({ ...d, reglages: { ...d.reglages, ...x } }));
  const heure = (cle: 'debut' | 'fin', n: number) => () => mettre({ [cle]: (r[cle] + n + 1440) % 1440 });
  const bloc = { backgroundColor: GRIS, borderRadius: 24, paddingHorizontal: 16 };
  const titre = { color: BLANC, fontSize: 20, marginTop: 14 };

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 10 }}>
      <T gras accessibilityRole="header" style={{ color: BLANC, fontSize: 34, lineHeight: 38, letterSpacing: -0.5 }}>Réglages</T>
      {!notif && (
        <View style={{ backgroundColor: JAUNE, borderRadius: 22, padding: 16, gap: 10 }}>
          <T gras style={{ color: NOIR }}>Les rappels d’oubli sont coupés.</T>
          <Bouton texte="Autoriser les notifications" fond={NOIR} encre={BLANC} haut={52} taille={17}
            action={async () => { const x = await demander(); setNotif(x.granted); if (!x.granted && !x.canAskAgain) Linking.openSettings(); }} />
        </View>
      )}
      <T gras style={titre}>Une journée normale</T>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {JOURS.map((nom, i) => {
          const oui = r.jours.includes(i + 1);
          return (
            <Pressable key={nom} accessibilityRole="button" accessibilityLabel={nom} accessibilityState={{ selected: oui }}
              onPress={() => mettre({ jours: oui ? r.jours.filter((x) => x !== i + 1) : [...r.jours, i + 1].sort() })}
              style={{ flex: 1, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: oui ? JAUNE : GRIS }}>
              <T gras style={{ color: oui ? NOIR : CLAIR }}>{nom[0]}</T>
            </Pressable>
          );
        })}
      </View>
      <View style={bloc}>
        <Pas nom="Début" valeur={duree(r.debut)} moins={heure('debut', -15)} plus={heure('debut', 15)} />
        <Pas nom="Fin" valeur={duree(r.fin)} moins={heure('fin', -15)} plus={heure('fin', 15)} />
        <Pas nom="Pause non payée" valeur={duree(r.pausePrevue)} dernier
          moins={() => mettre({ pausePrevue: Math.max(0, r.pausePrevue - 5) })} plus={() => mettre({ pausePrevue: Math.min(180, r.pausePrevue + 5) })} />
      </View>
      <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>
        Soit {duree(Math.max(0, dureePrevue(r)))} par jour. La pause est déduite au Stop si tu n’en as noté aucune et que la journée dépasse 6 heures.
      </T>
      <T gras style={titre}>Démarrage automatique</T>
      <T style={{ color: CLAIR }}>En cours de test. L’écran ci-dessous sert à vérifier la détection sur ce téléphone.</T>
      <Bouton texte="Tester la détection" action={tester} contour="#8B90A3" encre={BLANC} haut={54} taille={17} />
      <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21, marginTop: 14 }}>
        Tes heures sont seulement dans ce téléphone. Autobadge est un suivi personnel, sans valeur juridique.
      </T>
    </ScrollView>
  );
}
