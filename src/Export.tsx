import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { estPro } from './Abonnement';
import { bilan, cleJour, entre } from './coeur';
import type { Appli } from './donnees';
import { excel, grouper, html, parMois, parSemaine } from './releve';
import Sauvegarde from './Sauvegarde';
import { BLANC, Bouton, CadreSupp, CHAMP, CLAIR, duree, GRIS, JAUNE, ligne, MC, MOIS, NOIR, plus, Rond, solde, T } from './theme';

export default function Export({ a, sAbonner }: { a: Appli; sAbonner: () => void }) {
  const d = a.d!, t = a.maintenant, { width } = useWindowDimensions();
  const [an0, mo0] = cleJour(t).split('-').map(Number);
  const [annuel, setAnnuel] = useState(false);
  const [an, setAn] = useState(an0), [mo, setMo] = useState(mo0);
  const [occupe, setOccupe] = useState(false);
  const cle = annuel ? `${an}` : `${an}-${String(mo).padStart(2, '0')}`;
  const js = entre(d, annuel ? `${an}-01-01` : `${cle}-01`, annuel ? `${an}-12-31` : `${cle}-31`);
  const b = bilan(d, js.filter((j) => j.fin), t), enCours = js.length - b.finis;
  const l = grouper(d, js.filter((j) => j.fin), annuel ? parMois : parSemaine, t), max = Math.max(1, ...l.map((x) => x.supp));
  const titre = annuel ? `Année ${an}` : `${MOIS[mo - 1]} ${an}`;
  const decaler = (n: number) => () => {
    if (annuel) return setAn(an + n);
    const x = new Date(an, mo - 1 + n, 1);
    setAn(x.getFullYear());
    setMo(x.getMonth() + 1);
  };
  const dernier = annuel ? an >= an0 : an > an0 || (an === an0 && mo >= mo0);

  const fabriquer = (type: 'pdf' | 'xlsx') => async () => {
    if (!estPro(a)) return sAbonner();
    setOccupe(true);
    try {
      const f = new File(Paths.cache, `Heures ${titre}.${type}`);
      if (f.exists) f.delete();
      if (type === 'xlsx') f.write(excel(d, js, t));
      else await new File((await Print.printToFileAsync({ html: html(d, js, titre, t) })).uri).move(f);
      await Sharing.shareAsync(f.uri, type === 'pdf'
        ? { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' }
        : { mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', UTI: 'org.openxmlformats.spreadsheetml.sheet' });
    } catch (e) {
      Alert.alert('Le fichier n’a pas pu être créé', String(e instanceof Error ? e.message : e));
    }
    setOccupe(false);
  };

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 20, paddingBottom: 28, gap: 16 }}>
      <T gras accessibilityRole="header" style={{ color: BLANC, fontSize: 32, lineHeight: 36, letterSpacing: -0.5 }}>Exporter mes heures</T>
      <View style={{ flexDirection: 'row', backgroundColor: CHAMP, borderRadius: 28, padding: 4 }}>
        {[false, true].map((x) => (
          <Pressable key={String(x)} accessibilityRole="button" accessibilityState={{ selected: annuel === x }} onPress={() => setAnnuel(x)}
            style={{ flex: 1, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: annuel === x ? BLANC : 'transparent' }}>
            <T gras style={{ color: annuel === x ? NOIR : BLANC, fontSize: 16 }}>{x ? 'Année' : 'Mois'}</T>
          </Pressable>
        ))}
      </View>
      <View style={ligne}>
        <Rond texte="‹" nom="Période précédente" action={decaler(-1)} />
        <T gras style={{ color: BLANC }}>{titre}</T>
        <Rond texte="›" nom="Période suivante" inactif={dernier} action={decaler(1)} />
      </View>
      <View>
        <T style={{ color: BLANC, fontSize: 16 }}>Temps travaillé</T>
        <T chiffres style={{ color: JAUNE, fontSize: Math.min(118, width * 0.28), lineHeight: Math.min(118, width * 0.28), letterSpacing: -3 }}>{duree(b.travail)}</T>
      </View>
      <CadreSupp total={b.supp} />
      <T style={{ color: BLANC, fontSize: 16 }}>
        {b.finis} jour{b.finis > 1 ? 's' : ''}, solde {solde(b.ecart)} par rapport au prévu.{enCours ? ' La journée en cours n’est pas comptée.' : ''}
      </T>
      {l.length > 0 ? (
        <View style={{ backgroundColor: GRIS, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 14, gap: 4 }}>
          <T gras style={{ color: BLANC, marginBottom: 4 }}>Heures supp. par {annuel ? 'mois' : 'semaine'}</T>
          {l.map((x) => (
            <View key={x.nom} style={{ flexDirection: 'row', alignItems: 'center', height: 24, gap: 10 }}>
              <T style={{ color: BLANC, fontSize: 15, width: 50 }}>{annuel ? MC[MOIS.indexOf(x.nom.split(' ')[0])] : x.nom.split(' ')[0]}</T>
              <View style={{ flex: 1 }}><View style={{ width: `${(x.supp / max) * 100}%`, minWidth: 2, height: 13, borderRadius: 4, backgroundColor: JAUNE }} /></View>
              <T gras style={{ color: BLANC, fontSize: 15, width: 64, textAlign: 'right' }}>{plus(x.supp)}</T>
            </View>
          ))}
        </View>
      ) : <T style={{ color: CLAIR }}>Aucune journée finie sur cette période.</T>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Bouton texte="PDF" action={fabriquer('pdf')} fond={JAUNE} encre={NOIR} inactif={!js.length || occupe} style={{ flex: 1 }} />
        <Bouton texte="Excel" action={fabriquer('xlsx')} fond={BLANC} encre={NOIR} inactif={!js.length || occupe} style={{ flex: 1 }} />
      </View>
      <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>Chaque journée avec ses lieux et ses liens carte. Les heures corrigées sont signalées.</T>
      <Sauvegarde a={a} />
    </ScrollView>
  );
}
