import { View } from 'react-native';

import { Donnees, horaire, instant, Journee, fenetrePause, MIN, travaille } from './coeur';
import { BLANC, GRIS, Icone, JAUNE, NOIR } from './theme';

/** Axe de la semaine : 7 h à 19 h, élargi si une journée ou un horaire en sort. */
export function axe(d: Donnees, jours: string[], t: number): [number, number] {
  let a = 420, b = 1140;
  for (const jour of jours) {
    const zero = instant(jour, 0), m = (x: number) => (x - zero) / MIN;
    const j = d.journees[jour], hr = travaille(d, jour) ? horaire(d.reglages, jour) : undefined;
    for (const x of [j && m(j.debut.heure), j && m(j.fin?.heure ?? t), hr?.debut, hr && (hr.fin > hr.debut ? hr.fin : hr.fin + 1440)]) {
      if (x == null) continue;
      a = Math.min(a, Math.floor(x / 60) * 60);
      b = Math.max(b, Math.ceil(x / 60) * 60);
    }
  }
  return [a, b];
}

export default function Barre({ d, jour, j, t, bornes, haut = 16, clair }:
  { d: Donnees; jour: string; j?: Journee; t: number; bornes: [number, number]; haut?: number; clair?: boolean }) {
  const zero = instant(jour, 0), [a, b] = bornes;
  const x = (h: number) => Math.min(100, Math.max(0, (((h - zero) / MIN - a) / (b - a)) * 100));
  const hr = travaille(d, jour) ? horaire(d.reglages, jour) : undefined;
  const seg = (k: string, de: number, au: number, couleur: string, fin?: boolean) => (
    <View key={k} style={{
      position: 'absolute', left: `${x(de)}%`, width: `${Math.max(1, x(au) - x(de))}%`, backgroundColor: couleur,
      top: fin ? haut / 2 - 1 : 0, height: fin ? 2 : haut,
    }} />
  );
  const morceaux: [number, number][] = [];
  let repas: [number, number] | undefined;
  if (j) {
    const fin = j.fin?.heure ?? t;
    const trous: [number, number][] = j.pauses.map((p) => [p.debut, p.fin ?? t]);
    const h = horaire(d.reglages, jour);
    if (!j.pauses.some((p) => !p.payee) && !j.sansPause && h?.pause) {
      const f = fenetrePause(jour, h);
      if (f[0] < fin && f[1] > j.debut.heure) { trous.push([Math.max(f[0], j.debut.heure), Math.min(f[1], fin)]); if (f[1] <= fin) repas = f; }
    } else repas = trous.filter((p) => p[1] - p[0] >= 25 * MIN).sort((p, q) => q[1] - q[0] - p[1] + p[0])[0];
    let de = j.debut.heure;
    for (const [p, q] of trous.sort((m, n) => m[0] - n[0])) { if (p > de) morceaux.push([de, p]); de = Math.max(de, q); }
    if (fin > de) morceaux.push([de, fin]);
  }
  const plein = clair ? NOIR : j && !j.fin ? JAUNE : BLANC, icone = Math.round(haut * 1.1);
  return (
    <View style={{ height: haut, flex: 1 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {hr && seg('p', instant(jour, hr.debut), instant(jour, hr.fin > hr.debut ? hr.fin : hr.fin + 1440), clair ? '#7D6520' : '#7A8199', true)}
      {morceaux.map(([p, q], i) => seg(`m${i}`, p, q, plein))}
      {repas && (
        <View style={{
          position: 'absolute', left: `${(x(repas[0]) + x(repas[1])) / 2}%`, marginLeft: -icone / 2, top: (haut - icone) / 2,
          width: icone, height: icone, borderRadius: icone / 2, backgroundColor: clair ? NOIR : GRIS, alignItems: 'center', justifyContent: 'center',
        }}>
          <Icone nom="repas" taille={icone * (clair ? 0.8 : 1)} />
        </View>
      )}
    </View>
  );
}
