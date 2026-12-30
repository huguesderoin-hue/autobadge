import { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';

import {
  absent, aCompleter, Borne, cleJour, completer, compter, corriger, ecart, ferie, jourPlus, lienCarte, MIN, semaine,
} from './coeur';
import type { Appli } from './donnees';
import { BLANC, Bouton, CLAIR, duree, GRIS, GRIS2, heure, JAUNE, NOIR, Rond, signe, T } from './theme';

export default function Historique({ a }: { a: Appli }) {
  const d = a.d!, t = a.maintenant, auj = cleJour(t);
  const [ref, setRef] = useState(auj);
  const [ouvert, setOuvert] = useState('');
  const s = semaine(d, ref, t);
  const date = (j: string, o: Intl.DateTimeFormatOptions) => {
    const [y, m, n] = j.split('-').map(Number);
    return new Date(y, m - 1, n).toLocaleDateString('fr-FR', o);
  };
  const court = { day: 'numeric', month: 'short' } as const;

  const borne = (jour: string, sens: 'debut' | 'fin', b: Borne) => {
    const bouger = (n: number) => () => a.changer((x, now) => corriger(x, jour, sens, b.heure + n * MIN, now));
    return (
      <View style={{ borderTopWidth: 1, borderTopColor: GRIS2, paddingTop: 10, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <T gras style={{ color: BLANC, fontSize: 16, flex: 1 }}>{sens === 'debut' ? 'Start' : 'Stop'}</T>
          <Rond texte="−" nom="5 minutes plus tôt" action={bouger(-5)} />
          <T chiffres style={{ color: BLANC, fontSize: 30, lineHeight: 34, minWidth: 74, textAlign: 'center' }}>{heure(b.heure)}</T>
          <Rond texte="+" nom="5 minutes plus tard" action={bouger(5)} />
        </View>
        {b.origine != null && <T style={{ color: JAUNE, fontSize: 15 }}>Modifiée, relevée à {heure(b.origine)}</T>}
        {b.source === 'rattrape' && <T style={{ color: JAUNE, fontSize: 15 }}>Notée après coup</T>}
        {b.position ? (
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL(lienCarte(b.position!))}>
            <T gras style={{ color: BLANC, fontSize: 15, textDecorationLine: 'underline' }}>Voir sur la carte, à {b.position.precision} m près</T>
          </Pressable>
        ) : <T style={{ color: CLAIR, fontSize: 15 }}>Pas de position relevée</T>}
      </View>
    );
  };

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Rond texte="‹" nom="Semaine précédente" action={() => setRef(jourPlus(ref, -7))} />
        <T gras style={{ color: BLANC, fontSize: 18 }}>{date(s.jours[0], court)} au {date(s.jours[6], court)}</T>
        <Rond texte="›" nom="Semaine suivante" inactif={s.jours[6] >= auj} action={() => setRef(jourPlus(ref, 7))} />
      </View>
      <T chiffres style={{ color: JAUNE, fontSize: 96, lineHeight: 96, letterSpacing: -2 }}>{duree(s.total)}</T>
      <T gras style={{ color: BLANC, marginBottom: 6 }}>{s.total ? signe(s.ecart).replace(/^p/, 'P') : 'Rien cette semaine'}</T>
      {s.jours.map((jour) => {
        const j = d.journees[jour], c = j && compter(j, d.reglages, t), f = ferie(jour), futur = jour > auj;
        const manque = aCompleter(d, jour, t), on = ouvert === jour;
        if (!j && futur && !f && !d.absences[jour]) return null;
        const etiq = j ? `${heure(j.debut.heure)} à ${j.fin ? heure(j.fin.heure) : 'maintenant'}`
          : d.absences[jour] === 'conge' ? 'Congé' : d.absences[jour] ? 'Jour off' : manque ? 'À compléter' : f ?? 'Repos';
        const e = j ? ecart(d, j, t) : 0;
        return (
          <View key={jour} style={{ backgroundColor: GRIS, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12, gap: 10 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setOuvert(on ? '' : jour)}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
              <View style={{ flexShrink: 1 }}>
                <T gras style={{ color: BLANC }}>{date(jour, { weekday: 'long', day: 'numeric' }).replace(/^./, (x) => x.toUpperCase())}</T>
                <T style={{ color: manque ? JAUNE : CLAIR, fontSize: 15, lineHeight: 20 }}>{etiq}</T>
              </View>
              {c && (
                <View style={{ alignItems: 'flex-end' }}>
                  <T chiffres style={{ color: BLANC, fontSize: 32, lineHeight: 34 }}>{duree(c.travail)}</T>
                  {!!e && <T style={{ color: e > 0 ? JAUNE : CLAIR, fontSize: 14, lineHeight: 18 }}>{signe(e)}</T>}
                </View>
              )}
            </Pressable>
            {on && j && borne(jour, 'debut', j.debut)}
            {on && j?.fin && borne(jour, 'fin', j.fin)}
            {on && c && (c.pauses > 0 || c.deduite > 0) && (
              <T style={{ color: CLAIR, fontSize: 15 }}>{c.deduite ? `${duree(c.deduite)} de pause déduite automatiquement` : `${duree(c.pauses)} de pause`}</T>
            )}
            {on && !j && (
              <View style={{ gap: 8 }}>
                {jour < auj && <Bouton texte="J’ai fait ma journée normale" action={() => a.changer((x, now) => completer(x, jour, now))} fond={JAUNE} encre={NOIR} haut={52} taille={17} />}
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
    </ScrollView>
  );
}
