import { View } from 'react-native';

import { Donnees, horaire, instant, Journee, MIN, repasPrevu, travaille } from './coeur';
import { BLANC, GRIS2, Icone, JAUNE, NOIR } from './theme';

/** Axe de la semaine : 7 h à 19 h, élargi si une journée ou un horaire en sort. */
export function axe(d: Donnees, jours: string[], t: number): [number, number] {
  let a = 420, b = 1140;
  for (const jour of jours) {
    const zero = instant(jour, 0), m = (x: number) => (x - zero) / MIN;
    const j = d.journees[jour], hr = travaille(d, jour) ? j?.horaire ?? horaire(d.reglages, jour) : undefined;
    for (const x of [j && m(j.debut.heure), j && m(j.fin?.heure ?? t), hr?.debut, hr && (hr.fin > hr.debut ? hr.fin : hr.fin + 1440)]) {
      if (x == null) continue;
      a = Math.min(a, Math.floor(x / 60) * 60);
      b = Math.max(b, Math.ceil(x / 60) * 60);
    }
  }
  return [a, b];
}

/** Une seule bande : le prévu en fond, le travail en jaune, les pauses en blanc. */
export default function Barre({ d, jour, j, t, bornes }:
  { d: Donnees; jour: string; j?: Journee; t: number; bornes: [number, number] }) {
  const zero = instant(jour, 0), [a, b] = bornes, HAUT = 24;
  const x = (h: number) => Math.min(100, Math.max(0, (((h - zero) / MIN - a) / (b - a)) * 100));
  const hr = travaille(d, jour) ? j?.horaire ?? horaire(d.reglages, jour) : undefined;
  const pauses: [number, number][] = [];
  const fin = j ? j.fin?.heure ?? t : 0;
  if (j) {
    for (const p of j.pauses) pauses.push([p.debut, Math.min(p.fin ?? t, fin)]);
    const m = repasPrevu(j, d.reglages);
    if (m && m[0] < fin) pauses.push([m[0], Math.min(m[1], fin)]);
  }
  const bande = (de: number, au: number) => ({ position: 'absolute', left: `${x(de)}%`, width: `${Math.max(0.6, x(au) - x(de))}%`, height: HAUT } as const);
  return (
    <View style={{ height: HAUT, flex: 1 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {hr && <View style={{ ...bande(instant(jour, hr.debut), instant(jour, hr.fin > hr.debut ? hr.fin : hr.fin + 1440)), borderRadius: 8, backgroundColor: GRIS2 }} />}
      {j && (
        <View style={{ ...bande(j.debut.heure, fin), borderRadius: 8, overflow: 'hidden', backgroundColor: JAUNE }}>
          {pauses.map(([de, au], i) => {
            const total = Math.max(1, fin - j.debut.heure);
            return (
              <View key={i} style={{
                position: 'absolute', height: HAUT, left: `${((de - j.debut.heure) / total) * 100}%`, width: `${((au - de) / total) * 100}%`,
                backgroundColor: BLANC, alignItems: 'center', justifyContent: 'center',
              }}>
                {/* Le picto n'apparaît que s'il tient dans la bande blanche. */}
                {(au - de) / MIN / (b - a) >= 0.058 && <Icone nom="repas" taille={15} couleur={NOIR} />}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
