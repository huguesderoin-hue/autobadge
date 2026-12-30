import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import Abonnement from './src/Abonnement';
import { surveiller } from './src/auto';
import Badge, { COULEURS } from './src/Badge';
import { absent, cleJour, courante, etat, finPrevue, horaire, instant } from './src/coeur';
import { useAppli } from './src/donnees';
import EcranReglages from './src/EcranReglages';
import EcranTest from './src/EcranTest';
import Export from './src/Export';
import { ecouter } from './src/rappels';
import Semaine from './src/Semaine';
import { BLANC, Bouton, Icone, JAUNE, NOIR, T } from './src/theme';

const ONGLETS = [['badge', 'Badge'], ['semaine', 'Semaine'], ['export', 'Export'], ['reglages', 'Réglages']] as const;

export default function App() {
  const [polices] = useFonts({
    'Archivo-Moyen': require('./assets/fonts/Archivo-Moyen.ttf'),
    'Archivo-Gras': require('./assets/fonts/Archivo-Gras.ttf'),
    'Archivo-Chiffres': require('./assets/fonts/Archivo-Chiffres.ttf'),
  });
  const a = useAppli();
  const [onglet, setOnglet] = useState(0);
  const [jour, setJour] = useState<string>();
  const [auto, setAuto] = useState(false);
  const [test, setTest] = useState(false);
  /** Ce que la personne voulait faire en arrivant sur l'abonnement. */
  const [offre, setOffre] = useState<'auto' | 'export'>();
  const ref = useRef(a);
  useEffect(() => { ref.current = a; });

  // Réponse à une notification, une fois les heures chargées.
  const charge = !!a.d;
  useEffect(() => {
    if (!charge) return;
    return ecouter(({ action, id }) => {
      const x = ref.current, d = x.d!, t = Date.now(), cible = id.slice(6), hr = horaire(d.reglages, id.slice(6));
      setOnglet(0);
      if (action === 'start-prevu' && hr && cible === cleJour(t)) x.start('main', Math.min(t, instant(cible, hr.debut)));
      if (action === 'start' && cible === cleJour(t)) x.start();
      if (action === 'off') x.changer((y) => absent(y, cible, 'off'));
      if (action === 'stop') x.stop();
      const j = courante(d, t);
      if (action === 'stop-prevu' && j && !j.fin) x.stop('main', Math.min(t, finPrevue(j, d.reglages)));
      if (action === 'reprendre') x.reprendre();
      if (action === 'partir') x.partir();
    });
  }, [charge]);

  if (a.illisible !== undefined) {
    return (
      <View style={{ flex: 1, backgroundColor: NOIR, padding: 24, paddingTop: 90, gap: 16 }}>
        <T gras style={{ color: BLANC, fontSize: 32, lineHeight: 36 }}>Tes heures ne se lisent pas.</T>
        <T style={{ color: BLANC }}>Rien n’a été effacé. Envoie-nous le fichier avant de toucher à l’appli, on essaiera de le réparer.</T>
        <Bouton texte="Envoyer le fichier" fond={JAUNE} encre={NOIR} action={() => { Share.share({ message: a.illisible! }); }} />
      </View>
    );
  }
  if (!polices || !a.d) return <View style={{ flex: 1, backgroundColor: NOIR }} />;
  if (test) return <EcranTest fermer={() => setTest(false)} />;

  if (offre) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <SafeAreaView style={{ flex: 1, backgroundColor: NOIR }}>
          <Abonnement a={a} fermer={() => setOffre(undefined)} reussi={() => {
            setOffre(undefined);
            if (offre !== 'auto') return;
            // Il voulait l'automatique : on l'active et on l'amène à ce qu'il reste à régler.
            a.changer((d) => ({ ...d, reglages: { ...d.reglages, auto: { ...d.reglages.auto, actif: true } } }));
            surveiller();
            setAuto(true);
            setOnglet(3);
          }} />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }
  const { fond, encre } = onglet === 0 ? COULEURS[etat(a.d, a.maintenant)] : { fond: NOIR, encre: BLANC };
  return (
    <SafeAreaProvider>
      <StatusBar style={encre === NOIR ? 'dark' : 'light'} />
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: fond }}>
        <View style={{ flex: 1 }}>
          {onglet === 0 && <Badge a={a} allerSemaine={(x) => { setJour(x); setOnglet(1); }} reglerAuto={() => { setAuto(true); setOnglet(3); }} sAbonner={() => setOffre('auto')} />}
          {onglet === 1 && <Semaine a={a} depart={jour} />}
          {onglet === 2 && <Export a={a} sAbonner={() => setOffre('export')} />}
          {onglet === 3 && <EcranReglages a={a} sAbonner={() => setOffre('auto')} auto={auto} tester={() => setTest(true)} />}
        </View>
      </SafeAreaView>
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: '#0B0D14', borderTopWidth: 2, borderTopColor: JAUNE }}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', paddingTop: 8, paddingBottom: 6, paddingHorizontal: 8 }}>
          {ONGLETS.map(([icone, nom], i) => (
            <Pressable key={nom} accessibilityRole="tab" accessibilityState={{ selected: i === onglet }} onPress={() => { setJour(undefined); setAuto(false); setOnglet(i); }}
              style={{ flex: 1, minHeight: 52, alignItems: 'center', gap: 3 }}>
              <View style={{ paddingHorizontal: 14, paddingVertical: 3, borderRadius: 16, backgroundColor: i === onglet ? JAUNE : 'transparent' }}>
                <Icone nom={icone} couleur={i === onglet ? NOIR : JAUNE} />
              </View>
              <T gras={i === onglet} style={{ color: i === onglet ? JAUNE : BLANC, fontSize: 13, lineHeight: 17 }}>{nom}</T>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
