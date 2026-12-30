import { View } from 'react-native';

import { Donnees, horaire, instant, Journee, MIN, repasPrevu, travaille } from './coeur';
import { BLANC, duree, GRIS, GRIS2, JAUNE, NOIR, T } from './theme';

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

/** Des blocs : le travail en jaune avec sa durée, les pauses en blanc. Le gris montre le prévu. */
export default function Barre({ d, jour, j, t, bornes }:
  { d: Donnees; jour: string; j?: Journee; t: number; bornes: [number, number] }) {
  const zero = instant(jour, 0), [a, b] = bornes, HAUT = 24;
  const x = (h: number) => Math.min(100, Math.max(0, (((h - zero) / MIN - a) / (b - a)) * 100));
  const hr = travaille(d, jour) ? j?.horaire ?? horaire(d.reglages, jour) : undefined;
  const blocs: { de: number; au: number; pause: boolean }[] = [];
  if (j) {
    const fin = j.fin?.heure ?? t, pauses = j.pauses.map((p) => [p.debut, Math.min(p.fin ?? t, fin)]);
    const m = repasPrevu(j, d.reglages);
    if (m && m[0] < fin) pauses.push([m[0], Math.min(m[1], fin)]);
    let de = j.debut.heure;
    for (const [p, q] of pauses.sort((u, v) => u[0] - v[0])) {
      if (p > de) blocs.push({ de, au: p, pause: false });
      if (q > Math.max(p, de)) blocs.push({ de: Math.max(p, de), au: q, pause: true });
      de = Math.max(de, q);
    }
    if (fin > de || !blocs.length) blocs.push({ de, au: fin, pause: false });
  }
  const bande = (de: number, au: number) => ({ position: 'absolute', left: `${x(de)}%`, width: `${Math.max(1, x(au) - x(de))}%`, height: HAUT } as const);
  return (
    <View style={{ height: HAUT, flex: 1 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {hr && <View style={{ ...bande(instant(jour, hr.debut), instant(jour, hr.fin > hr.debut ? hr.fin : hr.fin + 1440)), borderRadius: 7, backgroundColor: GRIS2 }} />}
      {blocs.map((k, i) => {
        const min = Math.floor((k.au - k.de) / MIN), part = min / (b - a);
        return (
          <View key={i} style={{ ...bande(k.de, k.au), backgroundColor: GRIS, paddingLeft: i ? 1.5 : 0, paddingRight: i < blocs.length - 1 ? 1.5 : 0 }}>
            <View style={{ flex: 1, borderRadius: 7, backgroundColor: k.pause ? BLANC : JAUNE, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 3 }}>
              {/* Rien n'est écrit dans un bloc trop court pour le contenir. */}
              {k.pause
                ? part >= 0.045 && [0, 1].map((n) => <View key={n} style={{ width: 3, height: 11, borderRadius: 1.5, backgroundColor: NOIR }} />)
                : part >= 0.14 && <T gras style={{ color: NOIR, fontSize: 13, lineHeight: 16 }}>{duree(min)}</T>}
            </View>
          </View>
        );
      })}
    </View>
  );
}
