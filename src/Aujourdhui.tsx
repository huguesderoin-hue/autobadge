import { useWindowDimensions, View } from 'react-native';

import { cleJour, compter, courante, etat, ferie, finPrevue, MIN, semaine, travaille } from './coeur';
import type { Appli } from './donnees';
import { BLANC, Bouton, duree, heure, JAUNE, NOIR, signe, T } from './theme';

// Jaune : ça tourne. Blanc : en pause. Noir : arrêté.
export const COULEURS = {
  arret: { fond: NOIR, encre: BLANC }, fini: { fond: NOIR, encre: BLANC },
  marche: { fond: JAUNE, encre: NOIR }, pause: { fond: BLANC, encre: NOIR },
};

export default function Aujourdhui({ a }: { a: Appli }) {
  const { width } = useWindowDimensions();
  const d = a.d!, t = a.maintenant, r = d.reglages;
  const e = etat(d, t), j = courante(d, t), { encre } = COULEURS[e];
  const c = j && compter(j, r, t), jour = j?.jour ?? cleJour(t);
  const p = j?.pauses.find((x) => !x.fin);
  const [y, m, n] = jour.split('-').map(Number);
  const date = new Date(y, m - 1, n).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  let titre = '', texte = '';
  if (e === 'arret') {
    const f = ferie(jour);
    titre = d.absences[jour] ? 'Jour de repos.' : 'Pas commencé.';
    texte = d.absences[jour] ? 'Aucun rappel aujourd’hui.' : f && !r.feriesTravailles ? `${f}. Aucun rappel aujourd’hui.`
      : travaille(d, jour) ? `Début prévu à ${duree(r.debut)}.` : 'Ce n’est pas un jour travaillé.';
  } else if (e === 'marche') {
    const reste = Math.round((finPrevue(j!, r) - t) / MIN);
    titre = `Depuis ${heure(j!.debut.heure)}.`;
    texte = reste > 0 ? `Fin prévue à ${duree(r.fin)}, dans ${reste < 60 ? `${reste} min` : duree(reste)}.` : `Fin prévue à ${duree(r.fin)}, tu dépasses.`;
  } else if (e === 'pause') {
    titre = `En pause depuis ${Math.floor((t - p!.debut) / MIN)}\u00A0min.`;
    texte = `Tes ${duree(c!.travail)} sont gardées.`;
  } else {
    titre = 'Journée terminée.';
    texte = `De ${heure(j!.debut.heure)} à ${heure(j!.fin!.heure)}${c!.deduite ? `, ${duree(c!.deduite)} de pause déduite` : c!.pauses ? `, ${duree(c!.pauses)} de pause` : ''}.`;
  }
  const b = j && (j.fin ?? j.debut);
  const lieu = !b ? '' : b.position ? `Position relevée, à ${b.position.precision} m près`
    : b.position === null ? 'Position introuvable' : 'Recherche de la position…';
  const sem = semaine(d, jour, t);
  const gros = Math.min(212, (width - 40) * 0.6);

  return (
    <View style={{ flex: 1, paddingHorizontal: 24, paddingBottom: 16 }}>
      <T gras style={{ color: encre, fontSize: 20 }}>{date.charAt(0).toUpperCase() + date.slice(1)}</T>
      <T chiffres style={{ color: encre, fontSize: gros, lineHeight: gros, marginTop: 20, marginLeft: -4, letterSpacing: -gros * 0.03 }}>{duree(c?.travail ?? 0)}</T>
      <T gras accessibilityRole="header" style={{ color: encre, fontSize: 32, lineHeight: 36, marginTop: 10, letterSpacing: -0.6 }}>{titre}</T>
      <T style={{ color: encre, marginTop: 8 }}>{texte}</T>
      {!!lieu && <T style={{ color: encre, fontSize: 15, marginTop: 4, opacity: 0.75 }}>{lieu}</T>}
      <View style={{ flex: 1 }} />
      <T gras style={{ color: encre, fontSize: 16, marginBottom: 14 }}>
        Cette semaine : {duree(sem.total)}{sem.ecart ? `, ${signe(sem.ecart)}` : ''}
      </T>
      {e === 'arret' && <Bouton texte="Start" action={() => a.start()} fond={JAUNE} encre={NOIR} haut={112} taille={40} />}
      {e === 'fini' && <Bouton texte="Reprendre" action={() => a.start()} fond={JAUNE} encre={NOIR} haut={112} taille={34} />}
      {e === 'marche' && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Bouton texte="Pause" action={a.pause} fond={BLANC} encre={NOIR} haut={112} taille={30} style={{ flex: 1 }} />
          <Bouton texte="Stop" action={() => a.stop()} fond={NOIR} encre={BLANC} haut={112} taille={30} style={{ flex: 1 }} />
        </View>
      )}
      {e === 'pause' && (
        <View style={{ gap: 10 }}>
          <Bouton texte="Reprendre" action={a.reprendre} fond={JAUNE} encre={NOIR} haut={96} taille={34} />
          <Bouton texte="Finir la journée" action={() => a.stop()} contour={NOIR} encre={NOIR} haut={56} />
        </View>
      )}
    </View>
  );
}
