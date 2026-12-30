import { Platform, ScrollView, View } from 'react-native';

import { BLANC, Bouton, CLAIR, JAUNE, NOIR, T } from './theme';

const IOS = Platform.OS === 'ios', NUAGE = IOS ? 'iCloud' : 'Google';
const TEXTE: [string, string[]][] = [
  ['Un suivi personnel', [
    'Autobadge t’aide à suivre tes heures pour toi. Elle n’a aucune valeur juridique ou officielle, et ne remplace ni le décompte de ton employeur, ni ta fiche de paie.',
    'Les heures et les positions sont indicatives : une détection peut être manquée, une position imprécise. Vérifie-les avant de t’en servir.',
  ]],
  ['Où sont tes heures ?', [
    'Dans ton téléphone. Il n’y a pas de compte, et nous ne recevons ni tes heures, ni ta position. Ton employeur n’y a pas accès par l’appli.',
    `Si la sauvegarde ${NUAGE} de ton téléphone est activée, elle en garde aussi une copie dans ton propre compte ${NUAGE}. Nous n’y avons pas accès.`,
    'Avec « Sauvegarde automatique » dans Export, une copie part aussi dans le fichier de ton cloud que tu as choisi : tes heures, tes réglages et les positions de tes journées. Nous n’y avons pas accès non plus.',
    'Sans sauvegarde, un téléphone perdu ou cassé, ou l’appli supprimée, et tes heures sont perdues pour de bon.',
    'Pour passer d’un iPhone à un Android, ou l’inverse, reprends le fichier de ta sauvegarde automatique depuis Export.',
  ]],
  ['Ta position', [
    'Elle est relevée au début et à la fin de ta journée. Si l’automatique est activé, ton téléphone surveille aussi ton arrivée et ton départ de tes lieux de travail, même appli fermée. Tes trajets ne sont pas enregistrés.',
    'Tu peux refuser l’accès à ta position : Start, Pause et Stop marchent toujours.',
  ]],
  ['Ce qui sort du téléphone', [
    'Tes relevés, quand tu les envoies. Ils contiennent les positions du début et de la fin de tes journées.',
    `L’adresse que tu cherches et la position trouvée, envoyées au service de cartes ${IOS ? 'd’Apple' : 'de Google'}, et la position que tu ouvres sur la carte.`,
    'Pas de publicité, pas de revente, pas de mesure d’audience.',
  ]],
];

export default function Confidentialite({ fermer }: { fermer: () => void }) {
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 20, paddingBottom: 28, gap: 12 }}>
      <T gras accessibilityRole="header" style={{ color: BLANC, fontSize: 32, lineHeight: 36, letterSpacing: -0.5 }}>Confidentialité</T>
      {TEXTE.map(([titre, l]) => (
        <View key={titre} style={{ gap: 8, marginTop: 10 }}>
          <T gras accessibilityRole="header" style={{ color: JAUNE, fontSize: 20, lineHeight: 26 }}>{titre}</T>
          {l.map((x) => <T key={x} style={{ color: BLANC, fontSize: 16, lineHeight: 23 }}>{x}</T>)}
        </View>
      ))}
      <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21, marginVertical: 10 }}>L’éditeur, le contact et tes droits seront ajoutés ici avant la mise en vente.</T>
      <Bouton texte="Retour" fond={JAUNE} encre={NOIR} haut={56} action={fermer} />
    </ScrollView>
  );
}
