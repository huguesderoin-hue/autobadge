import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import Aujourdhui, { COULEURS } from './src/Aujourdhui';
import { absent, cleJour, courante, etat, finPrevue, instant } from './src/coeur';
import { useAppli } from './src/donnees';
import EcranReglages from './src/EcranReglages';
import EcranTest from './src/EcranTest';
import Historique from './src/Historique';
import { ecouter } from './src/rappels';
import { BLANC, Bouton, JAUNE, NOIR, T } from './src/theme';

const ONGLETS = ['Aujourd’hui', 'Historique', 'Réglages'] as const;

export default function App() {
  const [polices] = useFonts({
    'Archivo-Moyen': require('./assets/fonts/Archivo-Moyen.ttf'),
    'Archivo-Gras': require('./assets/fonts/Archivo-Gras.ttf'),
    'Archivo-Chiffres': require('./assets/fonts/Archivo-Chiffres.ttf'),
  });
  const a = useAppli();
  const [onglet, setOnglet] = useState(0);
  const [test, setTest] = useState(false);
  const ref = useRef(a);
  useEffect(() => { ref.current = a; });

  // Réponse à une notification, une fois les heures chargées.
  const charge = !!a.d;
  useEffect(() => {
    if (!charge) return;
    return ecouter(({ action, id }) => {
      const x = ref.current, d = x.d!, t = Date.now(), jour = id.slice(6);
      setOnglet(0);
      if (action === 'start-prevu' && jour === cleJour(t)) x.start('main', Math.min(t, instant(jour, d.reglages.debut)));
      if (action === 'off') x.changer((y) => absent(y, jour, 'off'));
      if (action === 'stop') x.stop();
      const j = courante(d, t);
      if (action === 'stop-prevu' && j && !j.fin) x.stop('main', Math.min(t, finPrevue(j, d.reglages)));
      if (action === 'reprendre') x.reprendre();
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

  const { fond, encre } = onglet === 0 ? COULEURS[etat(a.d, a.maintenant)] : { fond: NOIR, encre: BLANC };
  return (
    <SafeAreaProvider>
      <StatusBar style={encre === NOIR ? 'dark' : 'light'} />
      <SafeAreaView style={{ flex: 1, backgroundColor: fond }}>
        <View style={{ flex: 1, paddingTop: 16 }}>
          {onglet === 0 && <Aujourdhui a={a} />}
          {onglet === 1 && <Historique a={a} />}
          {onglet === 2 && <EcranReglages a={a} tester={() => setTest(true)} />}
        </View>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', paddingHorizontal: 12 }}>
          {ONGLETS.map((nom, i) => (
            <Pressable key={nom} accessibilityRole="tab" accessibilityState={{ selected: i === onglet }} onPress={() => setOnglet(i)}
              style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}>
              <T gras style={{ color: encre, fontSize: 15, lineHeight: 20 }}>{nom}</T>
              <View style={{ height: 4, width: 28, borderRadius: 2, marginTop: 4, backgroundColor: i === onglet ? encre : 'transparent' }} />
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
