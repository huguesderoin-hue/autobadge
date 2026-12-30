import { useState } from 'react';
import { Linking, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import Barre, { axe } from './Barre';
import {
  absent, aCompleter, Borne, cleJour, completer, compter, corriger, ferie, horaire, jourPlus, lienCarte, MIN, numJour, numSemaine, prevu, semaine, supp,
} from './coeur';
import type { Appli } from './donnees';
import { BLANC, Bouton, CadreSupp, CLAIR, dur, duree, GRIS, GRIS2, heure, Icone, JAUNE, JL, Lien, ligne, MC, NOIR, plus, Rond, T } from './theme';

export default function Semaine({ a, depart }: { a: Appli; depart?: string }) {
  const d = a.d!, t = a.maintenant, auj = cleJour(t), { width } = useWindowDimensions();
  const [ref, setRef] = useState(depart ?? auj);
  const [ouvert, setOuvert] = useState(depart ?? '');
  const [supprimer, setSupprimer] = useState(false);
  const s = semaine(d, ref, t), bornes = axe(d, s.jours, t);
  const [du, au] = [s.jours[0], s.jours[6]].map((x) => x.split('-').map(Number));
  const ouvrir = (x: string) => { setOuvert(ouvert === x ? '' : x); setSupprimer(false); };

  const borne = (jour: string, sens: 'debut' | 'fin', b: Borne) => {
    const bouger = (n: number) => () => a.changer((x, now) => corriger(x, jour, sens, b.heure + n * MIN, now));
    const nom = sens === 'debut' ? 'Arrivée' : 'Départ';
    return (
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <T gras style={{ color: BLANC, fontSize: 16, flex: 1 }}>{nom}</T>
          <Rond texte="−" nom={`${nom}, 5 minutes plus tôt`} action={bouger(-5)} />
          <T chiffres style={{ color: BLANC, fontSize: 30, lineHeight: 34, minWidth: 74, textAlign: 'center' }}>{heure(b.heure)}</T>
          <Rond texte="+" nom={`${nom}, 5 minutes plus tard`} action={bouger(5)} />
        </View>
        {b.origine != null && <T style={{ color: JAUNE, fontSize: 15, lineHeight: 21 }}>Modifiée, relevée à {heure(b.origine)}</T>}
        {b.source === 'rattrape' && <T style={{ color: JAUNE, fontSize: 15, lineHeight: 21 }}>Notée après coup</T>}
        <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>{b.position ? `Position relevée, à ${b.position.precision} mètres près` : 'Pas de position relevée'}</T>
      </View>
    );
  };
  const carte = (nom: string, b?: Borne) => b?.position && (
    <Pressable accessibilityRole="link" accessibilityLabel={`${nom} sur la carte`} onPress={() => Linking.openURL(lienCarte(b.position!))}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 44, opacity: pressed ? 0.6 : 1 })}>
      <Icone nom="lieu" taille={16} />
      {width >= 350 && <T gras style={{ color: JAUNE, fontSize: 14 }}>{nom}</T>}
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 20, paddingBottom: 28, gap: 14 }}>
      <View style={ligne}>
        <T gras accessibilityRole="header" style={{ color: BLANC, fontSize: 32, lineHeight: 36, letterSpacing: -0.5 }}>Semaine {numSemaine(ref)}</T>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Rond texte="‹" nom="Semaine précédente" action={() => setRef(jourPlus(ref, -7))} />
          <Rond texte="›" nom="Semaine suivante" inactif={s.jours[6] >= auj} action={() => setRef(jourPlus(ref, 7))} />
        </View>
      </View>
      <View style={ligne}>
        <T chiffres style={{ color: JAUNE, fontSize: Math.min(118, width * 0.27), lineHeight: Math.min(118, width * 0.27), letterSpacing: -3 }}>{duree(s.travail)}</T>
        <T gras style={{ color: BLANC, fontSize: 16, lineHeight: 22, textAlign: 'right' }}>sur {dur(s.du)}{'\n'}{du[2]}{du[1] !== au[1] ? ` ${MC[du[1] - 1]}` : ''}–{au[2]} {MC[au[1] - 1]}</T>
      </View>
      <CadreSupp total={s.supp} />
      <View style={{ backgroundColor: GRIS, borderRadius: 24, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 6 }}>
        <View style={ligne}>
          {[bornes[0], (bornes[0] + bornes[1]) / 2, bornes[1]].map((m) => <T key={m} style={{ color: CLAIR, fontSize: 15 }}>{Math.round(m / 60) % 24} h</T>)}
        </View>
        {s.jours.map((jour) => {
          const j = d.journees[jour], on = ouvert === jour, f = ferie(jour), manque = aCompleter(d, jour, t);
          if (!j && !on && !horaire(d.reglages, jour) && !d.absences[jour] && !(f && numJour(jour) < 6)) {
            // Un samedi passé reste ouvrable, pour y ajouter une journée oubliée.
            if (jour > auj) return null;
          }
          const c = j && compter(j, d.reglages, t), sup = j ? supp(d, j, t) : 0;
          const valeur = c ? duree(c.travail) : d.absences[jour] === 'conge' ? 'congé' : d.absences[jour] ? 'off' : f && !prevu(d, jour) ? 'férié' : '–';
          return (
            <View key={jour} style={{ borderTopWidth: 1, borderTopColor: GRIS2, marginTop: 6, paddingTop: 10, paddingBottom: 6 }}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => ouvrir(jour)} style={{ gap: 6, paddingBottom: 4 }}>
                <View style={ligne}>
                  <T gras style={{ color: BLANC, fontSize: 16 }}>{JL[numJour(jour)]} {Number(jour.slice(8))}</T>
                  {manque ? <T gras style={{ color: JAUNE, fontSize: 16, textDecorationLine: 'underline' }}>À compléter</T> : (
                    <T gras style={{ color: BLANC, fontSize: 16 }}>{!!sup && <T gras style={{ color: JAUNE, fontSize: 16 }}>{plus(sup)}{'   '}</T>}{valeur}</T>
                  )}
                </View>
                <View style={{ flexDirection: 'row' }}><Barre d={d} jour={jour} j={j} t={t} bornes={bornes} /></View>
              </Pressable>
              {j && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Pressable accessibilityRole="button" onPress={() => ouvrir(jour)} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
                    <T numberOfLines={1} style={{ color: BLANC, fontSize: 15, textDecorationLine: 'underline' }}>
                      {heure(j.debut.heure)}–{j.fin ? heure(j.fin.heure) : 'en cours'}{j.debut.origine != null || j.fin?.origine != null ? ' modifiée' : j.debut.lieu ? ` ${j.debut.lieu}` : ''}
                    </T>
                  </Pressable>
                  {carte('Arrivée', j.debut)}
                  {carte('Départ', j.fin)}
                </View>
              )}
              {on && j && (
                <View style={{ gap: 12, paddingBottom: 10 }}>
                  {borne(jour, 'debut', j.debut)}
                  {j.fin && borne(jour, 'fin', j.fin)}
                  {c!.pauses > 0 && <T style={{ color: CLAIR, fontSize: 15 }}>{dur(c!.pauses)} de pause notée</T>}
                  {(c!.deduite > 0 || j.sansPause) && (
                    <View>
                      <T style={{ color: CLAIR, fontSize: 15 }}>{j.sansPause ? 'Pause prévue non prise, rien n’est déduit' : `${dur(c!.deduite)} de pause prévue, déduite`}</T>
                      <Lien texte={j.sansPause ? 'J’ai pris ma pause' : 'Je n’ai pas pris de pause'} taille={15}
                        action={() => a.changer((x) => ({ ...x, journees: { ...x.journees, [jour]: { ...x.journees[jour], sansPause: !j.sansPause } } }))} />
                    </View>
                  )}
                  <Lien texte={supprimer ? 'Confirmer la suppression' : 'Supprimer cette journée'} taille={15}
                    action={() => {
                      if (!supprimer) return setSupprimer(true);
                      ouvrir(jour);
                      a.changer((x) => { const { [jour]: _, ...journees } = x.journees; return { ...x, journees }; });
                    }} />
                </View>
              )}
              {on && !j && (
                <View style={{ gap: 8, paddingVertical: 8 }}>
                  {jour < auj && <Bouton texte="Ajouter ma journée normale" action={() => a.changer((x, now) => completer(x, jour, now))} fond={JAUNE} encre={NOIR} haut={52} taille={17} />}
                  {d.absences[jour]
                    ? <Bouton texte="Annuler le repos" action={() => a.changer((x) => absent(x, jour, undefined))} contour={GRIS2} encre={BLANC} haut={52} taille={17} />
                    : (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Bouton texte="Congé" action={() => a.changer((x) => absent(x, jour, 'conge'))} contour={GRIS2} encre={BLANC} haut={52} taille={17} style={{ flex: 1 }} />
                        <Bouton texte="Jour off" action={() => a.changer((x) => absent(x, jour, 'off'))} contour={GRIS2} encre={BLANC} haut={52} taille={17} style={{ flex: 1 }} />
                      </View>
                    )}
                </View>
              )}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}
