import { useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import {
  aCompleter, bilan, Borne, cleJour, compter, courante, departProbable, enPause, entre, etat, ferie, finEstimee, horaire, jourPlus, MIN, numJour, prevu, semaine, supp,
} from './coeur';
import { estPro } from './Abonnement';
import { autorisation, Autorisation, lieuxSuivis, surveiller } from './auto';
import type { Appli } from './donnees';
import { BLANC, Bouton, CLAIR, dur, duree, GRIS, h, Icone, JAUNE, JL, JN, Lien, ligne, MC, MOIS, NOIR, plus, ROUGE, T } from './theme';

// Jaune : ça tourne. Blanc : en pause. Noir : arrêté.
export const COULEURS = {
  arret: { fond: NOIR, encre: BLANC }, fini: { fond: NOIR, encre: BLANC },
  marche: { fond: JAUNE, encre: NOIR }, pause: { fond: BLANC, encre: NOIR },
};

/** Automatique ou manuel, sans passer par les réglages. */
function Mode({ a, encre, fond, regler, sAbonner }: { a: Appli; encre: string; fond: string; regler: () => void; sAbonner: () => void }) {
  const r = a.d!.reglages, pro = estPro(a), actif = pro && r.auto.actif;
  const [droit, setDroit] = useState<Autorisation>('ok');
  useEffect(() => {
    const voir = () => { autorisation().then(setDroit); };
    voir();
    const s = AppState.addEventListener('change', (x) => { if (x === 'active') voir(); });
    return () => s.remove();
  }, [actif]);
  const manque = !lieuxSuivis(r.lieux).length ? 'Il manque ton lieu de travail' : droit !== 'ok' ? 'Il manque l’accès à ta position' : '';
  const choisir = (x: boolean) => () => {
    if (x && !pro) return sAbonner();
    if (x === actif) { if (x && manque) regler(); return; }
    a.changer((d) => ({ ...d, reglages: { ...d.reglages, auto: { ...d.reglages.auto, actif: x } } }));
    surveiller();
    if (x && manque) regler();
  };
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', borderRadius: 26, padding: 4, backgroundColor: fond }}>
        {([[true, 'Automatique'], [false, 'Manuel']] as const).map(([x, nom]) => (
          <Pressable key={nom} accessibilityRole="button" accessibilityState={{ selected: x === actif }} onPress={choisir(x)}
            style={{ flex: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: x === actif ? encre : 'transparent' }}>
            <T gras style={{ color: x === actif ? (encre === NOIR ? BLANC : NOIR) : encre, fontSize: 16, lineHeight: 21 }}>{nom}</T>
          </Pressable>
        ))}
      </View>
      {actif && !!manque && <View style={{ alignItems: 'center' }}><Lien texte={`${manque} : régler`} taille={15} encre={encre} action={regler} /></View>}
    </View>
  );
}

export default function Badge({ a, allerSemaine, reglerAuto, sAbonner }: { a: Appli; sAbonner: () => void; allerSemaine: (jour: string) => void; reglerAuto: () => void }) {
  const { width } = useWindowDimensions();
  const d = a.d!, t = a.maintenant, e = etat(d, t), j = courante(d, t), auj = cleJour(t), jour = j?.jour ?? auj;
  const { encre } = COULEURS[e], sombre = encre === BLANC, carte = sombre ? GRIS : e === 'pause' ? '#ECECE8' : '#F2B70F';
  const doux = sombre ? CLAIR : NOIR, accent = sombre ? JAUNE : NOIR;
  const c = j && compter(j, d.reglages, t), du = prevu(d, jour), reste = du - (c?.travail ?? 0), hr = horaire(d.reglages, jour);
  const p = j && enPause(j, d.reglages, t), [, mois, num] = jour.split('-').map(Number);
  const sem = semaine(d, jour, t), leMois = bilan(d, entre(d, `${jour.slice(0, 7)}-01`, `${jour.slice(0, 7)}-31`), t);
  const repos = d.absences[jour] ? (d.absences[jour] === 'conge' ? 'En congé' : 'Jour off') : ferie(jour) && !du ? 'Jour férié' : '';
  const parti = departProbable(d, t);
  const titre = { marche: 'En cours', pause: 'En pause', fini: 'Arrêté', arret: repos || 'Pas commencé' }[e];
  // Un oubli de plus de deux semaines ne revient plus sur cet écran : il reste dans Semaine.
  const premiere = Object.keys(d.journees).sort()[0];
  const oublis = premiere ? Array.from({ length: 14 }, (_, i) => jourPlus(auj, -1 - i)).filter((x) => x > premiere && aCompleter(d, x, t)) : [];

  const faits: [string, string][] = [];
  if (e === 'pause') faits.push(['En pause depuis', dur(Math.floor((t - p!.debut) / MIN))]);
  if (p?.reprise) faits.push(['Reprise', h(p.reprise)], ...(reste > 0 ? [['Fin prévue', h(finEstimee(d, j!, t))] as [string, string]] : []));
  else if (du && !j) faits.push(['Prévu', dur(du)], ['Début', dur(hr!.debut)], ['Fin', dur(hr!.fin)]);
  else if (du) {
    faits.push(['Prévu', dur(du)]);
    if (reste > 0) faits.push(['Reste', dur(reste)]);
    if (reste > 0 && e === 'marche') faits.push(['Fin prévue', h(finEstimee(d, j!, t))]);
  }
  const cote = (nom: string, b?: Borne) => (
    <View style={{ flex: 1 }}>
      <T style={{ color: doux, fontSize: 14, lineHeight: 19 }}>{nom}</T>
      <T gras style={{ color: encre, fontSize: 21, lineHeight: 26 }}>{b ? h(b.heure) : '–'}</T>
      <T numberOfLines={1} style={{ color: doux, fontSize: 14, lineHeight: 19 }}>
        {!b ? 'en cours' : b.lieu ?? (b.position ? 'Position relevée' : b.position === null ? 'Sans position' : 'Position…')}
      </T>
    </View>
  );
  const gros = Math.min(176, width * 0.41);

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 20, paddingBottom: 28, gap: 16 }}>
      <View style={{ ...ligne, alignItems: 'baseline' }}>
        <T gras accessibilityRole="header" style={{ color: encre, fontSize: 32, lineHeight: 36, letterSpacing: -0.5 }}>{titre}</T>
        <T gras style={{ color: encre, fontSize: 16 }}>{JL[numJour(jour)]} {num} {MC[mois - 1]}</T>
      </View>
      <View>
        <T style={{ color: encre, fontSize: 16, marginBottom: 6 }}>{jour === auj ? 'Temps travaillé aujourd’hui' : `Temps travaillé, journée de ${JN[numJour(jour)].toLowerCase()}`}</T>
        <T chiffres style={{ color: encre, fontSize: gros, lineHeight: gros * 0.95, letterSpacing: -gros * 0.03, marginLeft: -4 }}>{duree(c?.travail ?? 0)}</T>
      </View>
      {faits.length > 0 ? (
        <View style={ligne}>
          {faits.map(([n, v]) => (
            <View key={n}>
              <T style={{ color: encre, fontSize: 14, lineHeight: 19 }}>{n}</T>
              <T gras style={{ color: encre, fontSize: 19, lineHeight: 24 }}>{v}</T>
            </View>
          ))}
        </View>
      ) : !j && <T style={{ color: encre }}>{ferie(jour) && !d.absences[jour] ? `${ferie(jour)}. ` : ''}Pas de travail prévu aujourd’hui.</T>}

      {(e === 'arret' || e === 'fini') && <Bouton texte="Start" action={() => a.start()} fond={JAUNE} encre={NOIR} haut={108} taille={38} />}
      {(e === 'marche' || e === 'pause') && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {e === 'marche'
            ? <Bouton texte="Pause" action={a.pause} fond={BLANC} encre={NOIR} haut={108} taille={28} style={{ flex: 1 }} />
            : <Bouton texte="Reprendre" action={a.reprendre} fond={JAUNE} encre={NOIR} haut={108} taille={24} style={{ flex: 1.25 }} />}
          <Bouton texte="Stop" action={() => a.stop()} fond={NOIR} encre={BLANC} haut={108} taille={28} style={{ flex: 1 }} />
        </View>
      )}

      {p?.reprise && (
        <View style={{ alignItems: 'center', marginVertical: -8 }}>
          <Lien texte={`Rester en pause après ${h(p.reprise)}`} action={a.prolonger} encre={encre} />
        </View>
      )}

      <Mode a={a} encre={encre} fond={carte} regler={reglerAuto} sAbonner={sAbonner} />

      {parti && (
        <View style={{ backgroundColor: carte, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 14, gap: 10 }}>
          <T gras style={{ color: encre }}>Parti à {h(parti)} ?</T>
          <Bouton texte="Arrêter à cette heure" action={a.partir} fond={NOIR} encre={BLANC} haut={52} taille={17} />
        </View>
      )}

      <View style={{ borderWidth: 2, borderColor: accent, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 12, gap: 4 }}>
        <T gras style={{ color: encre, fontSize: 16 }}>Heures supplémentaires</T>
        <View style={ligne}>
          {([['Aujourd’hui', j ? supp(d, j, t) : 0], ['Semaine', sem.supp], [MOIS[mois - 1], leMois.supp]] as const).map(([n, v]) => (
            <View key={n}>
              <T style={{ color: encre, fontSize: 14, lineHeight: 19 }}>{n}</T>
              <T gras style={{ color: accent, fontSize: 21, lineHeight: 26 }}>{plus(v)}</T>
            </View>
          ))}
        </View>
      </View>

      {j && (
        <Pressable accessibilityRole="button" accessibilityHint="Ouvre la journée pour la corriger" onPress={() => allerSemaine(jour)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: carte, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 12 }}>
          {cote('Arrivée', j.debut)}
          <Icone nom="fleche" taille={22} couleur={accent} />
          {cote('Départ', j.fin)}
        </Pressable>
      )}
      {e === 'fini' && t - j!.fin!.heure < 15 * MIN && <View style={{ alignItems: 'center' }}><Lien texte="Stop par erreur ? Reprendre" action={() => a.start()} encre={encre} /></View>}

      {oublis.length > 0 && (
        <Pressable accessibilityRole="button" onPress={() => allerSemaine(oublis[0])}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: carte, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: sombre ? ROUGE : '#B3210A' }} />
          <View style={{ flex: 1 }}>
            <T gras style={{ color: encre, fontSize: 16, lineHeight: 21 }}>À compléter</T>
            <T style={{ color: encre, fontSize: 16, lineHeight: 21 }}>
              {oublis.length > 1 ? `${oublis.length} journées, dont ` : ''}{JN[numJour(oublis[0])].toLowerCase()} {Number(oublis[0].slice(8))}
            </T>
          </View>
          <Icone nom="suite" couleur={encre} />
        </Pressable>
      )}
    </ScrollView>
  );
}
