import DateTimePicker, { DateTimePickerAndroid, DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, View } from 'react-native';

import { BLANC, Bouton, CHAMP, CLAIR, GRIS, JAUNE, Lien, NOIR, T } from './theme';

const deux = (n: number) => String(n).padStart(2, '0');
export const affiche = (m: number) => `${deux(Math.floor(m / 60))}:${deux(m % 60)}`;
const date = (m: number) => { const d = new Date(2027, 0, 4); d.setHours(Math.floor(m / 60), m % 60); return d; };
const minutes = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** Une heure à toucher, réglée avec l'horloge du téléphone. `propose` : heure affichée à l'ouverture si le champ est vide. */
export default function ChampHeure({ nom, valeur, propose, note, changer }:
  { nom: string; valeur?: number; propose: number; note?: string; changer: (m?: number) => void }) {
  const [choix, setChoix] = useState<Date>();
  const ouvrir = () => {
    const d = date(valeur ?? propose);
    if (Platform.OS !== 'android') return setChoix(d);
    DateTimePickerAndroid.open({
      value: d, mode: 'time', is24Hour: true, positiveButton: { label: 'OK' }, negativeButton: { label: 'Annuler' }, neutralButton: { label: 'Effacer' },
      onChange: (e: DateTimePickerEvent, x?: Date) => { if (e.type === 'set' && x) changer(minutes(x)); if (e.type === 'neutralButtonPressed') changer(undefined); },
    });
  };
  const fermer = () => setChoix(undefined);
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <T gras style={{ color: BLANC, fontSize: 15, lineHeight: 20 }}>{nom}</T>
      <Pressable accessibilityRole="button" accessibilityLabel={`${nom}, ${valeur === undefined ? 'vide' : affiche(valeur)}`} onPress={ouvrir}
        style={({ pressed }) => ({ minHeight: 50, borderRadius: 16, backgroundColor: CHAMP, paddingHorizontal: 14, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
        <T style={{ color: valeur === undefined ? CLAIR : BLANC }}>{valeur === undefined ? '--:--' : affiche(valeur)}</T>
      </Pressable>
      {note && <T style={{ color: CLAIR, fontSize: 13, lineHeight: 17 }}>{note}</T>}
      {choix && (
        <Modal transparent animationType="fade" onRequestClose={fermer}>
          <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' }}>
            <View style={{ backgroundColor: GRIS, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, paddingBottom: 40, gap: 12 }}>
              <T gras style={{ color: BLANC, textAlign: 'center' }}>{nom}</T>
              <DateTimePicker value={choix} mode="time" display="spinner" themeVariant="dark" locale="fr-FR" onChange={(_: DateTimePickerEvent, x?: Date) => { if (x) setChoix(x); }} />
              <Bouton texte="OK" fond={JAUNE} encre={NOIR} haut={54} action={() => { changer(minutes(choix)); fermer(); }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
                <Lien texte="Annuler" action={fermer} />
                <Lien texte="Effacer" action={() => { changer(undefined); fermer(); }} />
              </View>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}
