import { File } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { surveiller } from './auto';
import { cleJour, restaurer } from './coeur';
import { activerCopie, arreterCopie, etatCopie, reessayer, suivreCopie } from './copie';
import type { Appli } from './donnees';
import { BLANC, Bouton, CLAIR, GRIS, heure, Icone, JAUNE, Lien, ligne, MC, NOIR, T } from './theme';

const CLOUDS = Platform.OS === 'ios' ? 'iCloud Drive, Google Drive' : 'Google Drive, OneDrive';

export default function Sauvegarde({ a }: { a: Appli }) {
  const [, redessiner] = useState(0), [occupe, setOccupe] = useState(false);
  useEffect(() => suivreCopie(() => redessiner((n) => n + 1)), []);
  const e = etatCopie();
  const faire = (f: () => Promise<unknown>, titre: string) => async () => {
    setOccupe(true);
    try { await f(); } catch (x) { Alert.alert(titre, String(x instanceof Error ? x.message : x)); }
    setOccupe(false);
  };
  const activer = faire(() => activerCopie(a.d!), 'La sauvegarde n’a pas pu être activée');
  const reprendre = faire(async () => {
    const r = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain', 'application/octet-stream'] });
    if (r.canceled) return;
    const texte = await r.result.text(), x = restaurer(a.d!, texte);
    if (!x) return Alert.alert('Ce fichier n’est pas une sauvegarde Autobadge', 'Rien n’a été changé. Cherche le fichier « Autobadge-sauvegarde ».');
    Alert.alert('Reprendre cette sauvegarde ?', `${x.journees} journée${x.journees > 1 ? 's' : ''} à ajouter. Celles déjà dans ce téléphone ne bougent pas. Tes horaires et tes lieux seront ceux de la sauvegarde.`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Reprendre', onPress: () => { a.changer((d) => restaurer(d, texte)!.d); surveiller(); } },
    ]);
  }, 'La sauvegarde n’a pas pu être lue');
  const quand = (t: number) => { const j = cleJour(t); return `${j === cleJour(a.maintenant) ? 'aujourd’hui' : `le ${Number(j.slice(8))} ${MC[Number(j.slice(5, 7)) - 1]}`} à ${heure(t)}`; };
  return (
    <View style={{ backgroundColor: GRIS, borderRadius: 24, padding: 18, gap: 10 }}>
      <View style={{ ...ligne, justifyContent: 'flex-start' }}>
        <Icone nom="nuage" />
        <T gras accessibilityRole="header" style={{ color: BLANC }}>Sauvegarde automatique</T>
      </View>
      {!e.active ? (
        <>
          <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>Choisis une fois où la ranger, par exemple {CLOUDS}. Ensuite, chaque badge y est copié tout seul.</T>
          <Bouton texte="Sauvegarder sur mon cloud" action={activer} fond={JAUNE} encre={NOIR} haut={54} taille={18} inactif={occupe} />
        </>
      ) : (
        <>
          <T gras style={{ color: e.erreur ? JAUNE : BLANC, fontSize: 16, lineHeight: 22 }}>
            {e.erreur ? 'La dernière copie n’a pas marché. Tes heures sont toujours dans ton téléphone.' : `Activée${e.heure ? `, dernière copie ${quand(e.heure)}` : ''}.`}
          </T>
          {e.erreur && <Bouton texte="Réessayer" action={faire(() => reessayer(a.d!), 'La copie n’a pas marché')} fond={JAUNE} encre={NOIR} haut={54} taille={18} inactif={occupe} />}
          <View style={ligne}>
            <Lien texte="Changer d’endroit" taille={15} action={activer} />
            <Lien texte="Arrêter" taille={15} action={faire(arreterCopie, 'La sauvegarde n’a pas pu être arrêtée')} />
          </View>
        </>
      )}
      <Lien texte="Reprendre une sauvegarde" taille={15} action={reprendre} />
    </View>
  );
}
