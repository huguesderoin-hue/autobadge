import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import type { Appli } from './donnees';
import { BLANC, Bouton, CHAMP, CLAIR, GRIS2, JAUNE, Lien, NOIR, T } from './theme';

/**
 * Pas encore relié à l'App Store ni à Google Play : tant que c'est le cas, tout est ouvert,
 * sauf si on coche « Voir comme un compte gratuit » dans Réglages.
 * À remplacer par l'état réel de l'abonnement, et les prix par ceux renvoyés par le store.
 */
export const estPro = (a: Appli) => !a.d?.testGratuit;

const PLUS = ['Arrivée et départ notés tout seuls', 'Parti sans badger ? La bonne heure est retrouvée', 'Relevés PDF et Excel avec les liens carte'];
const OFFRES = [
  { cle: 'an', nom: 'Un an', prix: '24,99 €', note: 'soit 2,08 € par mois', bouton: 'S’abonner à 24,99 € par an' },
  { cle: 'mois', nom: 'Un mois', prix: '2,99 €', note: 'sans engagement', bouton: 'S’abonner à 2,99 € par mois' },
] as const;

export default function Abonnement({ a, fermer, reussi }: { a: Appli; fermer: () => void; reussi: () => void }) {
  const [choix, setChoix] = useState<'an' | 'mois'>('an');
  const o = OFFRES.find((x) => x.cle === choix)!;
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 16, paddingBottom: 24, gap: 14 }}>
      <View style={{ alignItems: 'flex-end' }}><Lien texte="Fermer" action={fermer} /></View>
      <T gras style={{ color: JAUNE, fontSize: 18 }}>Autobadge Pro</T>
      <T gras accessibilityRole="header" style={{ color: BLANC, fontSize: 34, lineHeight: 38, letterSpacing: -0.5, marginTop: -8 }}>Laisse ton téléphone en poche.</T>
      <View>
        {PLUS.map((x) => (
          <View key={x} style={{ minHeight: 48, paddingVertical: 10, borderTopWidth: 1, borderTopColor: GRIS2, justifyContent: 'center' }}>
            <T style={{ color: BLANC }}>{x}</T>
          </View>
        ))}
      </View>
      {OFFRES.map((x) => {
        const oui = x.cle === choix, encre = oui ? NOIR : BLANC;
        return (
          <Pressable key={x.cle} accessibilityRole="radio" accessibilityState={{ checked: oui }} onPress={() => setChoix(x.cle)}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 84, borderRadius: 24, paddingHorizontal: 18, backgroundColor: oui ? JAUNE : CHAMP }}>
            <View>
              <T gras style={{ color: encre, fontSize: 19 }}>{x.nom}</T>
              <T style={{ color: encre, fontSize: 15, lineHeight: 20 }}>{x.note}</T>
            </View>
            <T chiffres style={{ color: encre, fontSize: 42, lineHeight: 46 }}>{x.prix}</T>
          </Pressable>
        );
      })}
      <View style={{ flex: 1 }} />
      <Bouton texte={o.bouton} fond={BLANC} encre={NOIR} taille={19}
        action={() => { a.changer((d) => ({ ...d, testGratuit: undefined })); reussi(); }} />
      <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21, textAlign: 'center' }}>14 jours offerts, puis {o.prix} par {o.cle}. Renouvelé automatiquement, annulable à tout moment.</T>
      <T gras style={{ color: JAUNE, fontSize: 15, lineHeight: 21, textAlign: 'center' }}>Version de test : aucun paiement ne part.</T>
      <View style={{ alignItems: 'center' }}><Lien texte="Rester en version gratuite" action={fermer} /></View>
    </ScrollView>
  );
}
