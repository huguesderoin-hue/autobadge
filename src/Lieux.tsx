import { useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';

import { surveiller } from './auto';
import { lienCarte, Lieu } from './coeur';
import { Appli, chercherAdresse, chercherPosition } from './donnees';
import { BLANC, Bouton, CHAMP, Choix, CLAIR, GRIS2, Icone, JAUNE, Lien, ligne, NOIR, T } from './theme';

const MAX = 10, MAISON = /maison|domicile|chez moi/i;
const champ = { backgroundColor: CHAMP, color: BLANC, borderRadius: 16, minHeight: 52, paddingHorizontal: 14, fontSize: 17, fontFamily: 'Archivo-Moyen' } as const;
type Endroit = { lat: number; lon: number; texte: string };

function Fiche({ depart, lieu, pris, garder, retirer, fermer }:
  { depart: string; lieu?: Lieu; pris: string[]; garder: (l: Lieu) => void; retirer: () => void; fermer: () => void }) {
  const [nom, setNom] = useState(depart), [adresse, setAdresse] = useState('');
  const [travail, setTravail] = useState(lieu ? !lieu.horsTravail : !MAISON.test(depart));
  const [ou, setOu] = useState<Endroit | undefined>(lieu && { lat: lieu.lat, lon: lieu.lon, texte: 'Position enregistrée.' });
  const [etat, setEtat] = useState(''), [occupe, setOccupe] = useState(false);
  const chercher = async (f: () => Promise<Endroit | string>) => {
    setOccupe(true); setEtat('Recherche…');
    const x = await f();
    setOccupe(false);
    if (typeof x === 'string') return setEtat(x);
    setOu(x); setEtat('');
  };
  const parAdresse = () => chercher(async () => (await chercherAdresse(adresse.trim())) ?? 'Adresse introuvable. Ajoute la ville et le code postal, ou enregistre le lieu quand tu y es.');
  const surPlace = () => chercher(async () => {
    const p = await chercherPosition();
    if (!p) return 'Position introuvable. Vérifie l’autorisation dans les réglages du téléphone.';
    if (p.precision > 100) return `Position trop floue, à ${p.precision} mètres près. Réessaie dehors ou près d’une fenêtre.`;
    return { lat: p.lat, lon: p.lon, texte: `Tu es ici, à ${p.precision} mètres près.` };
  });
  const n = nom.trim();
  const valider = () => {
    if (pris.includes(n)) return setEtat(`« ${n} » existe déjà. Choisis un autre nom.`);
    garder({ nom: n, lat: ou!.lat, lon: ou!.lon, ...(!travail && { horsTravail: true }) });
  };
  return (
    <View style={{ gap: 10, paddingTop: 4 }}>
      <TextInput value={nom} onChangeText={setNom} placeholder="Nom du lieu" placeholderTextColor="#8B90A3" maxLength={40} accessibilityLabel="Nom du lieu" style={champ} />
      <Choix<'oui' | 'non'> valeur={travail ? 'oui' : 'non'} options={[['oui', 'J’y travaille'], ['non', 'Je n’y travaille pas']]} action={(v) => setTravail(v === 'oui')} />
      <TextInput value={adresse} onChangeText={setAdresse} placeholder="Adresse et ville" placeholderTextColor="#8B90A3" maxLength={150} accessibilityLabel="Adresse et ville"
        autoComplete="street-address" returnKeyType="search" onSubmitEditing={() => { if (adresse.trim() && !occupe) parAdresse(); }} style={champ} />
      <Bouton texte="Chercher l’adresse" action={parAdresse} contour={GRIS2} encre={BLANC} haut={50} taille={16} inactif={!adresse.trim() || occupe} />
      <Bouton texte="Je suis sur place" action={surPlace} contour={GRIS2} encre={BLANC} haut={50} taille={16} inactif={occupe} />
      {!!etat && <T style={{ color: JAUNE, fontSize: 15, lineHeight: 21 }}>{etat}</T>}
      {ou && (
        <View>
          <T gras style={{ color: BLANC, fontSize: 16, lineHeight: 22 }}>{ou.texte}</T>
          <Lien texte="Vérifier sur la carte" taille={15} action={() => { Linking.openURL(lienCarte({ ...ou, precision: 0, heure: 0 })); }} />
        </View>
      )}
      <Bouton texte="Enregistrer" action={valider} fond={JAUNE} encre={NOIR} haut={54} taille={18} inactif={!n || !ou || occupe} />
      <View style={{ ...ligne, justifyContent: 'space-around' }}>
        <Lien texte="Annuler" taille={15} action={fermer} />
        {lieu && <Lien texte="Retirer ce lieu" taille={15} action={retirer} />}
      </View>
    </View>
  );
}

export default function Lieux({ a }: { a: Appli }) {
  const l = a.d!.reglages.lieux;
  const [ouvert, setOuvert] = useState<string>();
  const changer = (lieux: Lieu[], de?: string, vers?: string) => {
    a.changer((d) => ({
      ...d, reglages: { ...d.reglages, lieux },
      // Un lieu renommé reste celui où l'on se trouve.
      ...(d.presence && vers && d.presence.lieu === de && { presence: { ...d.presence, lieu: vers } }),
    }));
    surveiller();
    setOuvert(undefined);
  };
  // Maison et Bureau sont proposés d'avance, tant que rien n'en tient lieu.
  const cases: { nom: string; lieu?: Lieu }[] = [
    ...l.map((x) => ({ nom: x.nom, lieu: x })),
    ...(l.some((x) => MAISON.test(x.nom)) ? [] : [{ nom: 'Maison' }]),
    ...(l.some((x) => !x.horsTravail && !MAISON.test(x.nom)) ? [] : [{ nom: 'Bureau' }]),
  ].sort((x, y) => Number(MAISON.test(y.nom)) - Number(MAISON.test(x.nom)));
  const fiche = (nom: string, lieu?: Lieu) => (
    <Fiche depart={nom} lieu={lieu} pris={l.filter((x) => x !== lieu).map((x) => x.nom)} fermer={() => setOuvert(undefined)}
      garder={(x) => changer(lieu ? l.map((y) => (y === lieu ? x : y)) : [...l, x], lieu?.nom, x.nom)} retirer={() => changer(l.filter((y) => y !== lieu))} />
  );
  const cadre = { borderRadius: 20, borderWidth: 2, borderColor: GRIS2, padding: 14 };
  return (
    <>
      {cases.map(({ nom, lieu }) => (
        <View key={nom} style={cadre}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: ouvert === nom }} onPress={() => setOuvert(ouvert === nom ? undefined : nom)} style={{ ...ligne, minHeight: 46 }}>
            <Icone nom="lieu" couleur={lieu ? JAUNE : CLAIR} />
            <View style={{ flex: 1 }}>
              <T gras style={{ color: BLANC, lineHeight: 21 }}>{nom}</T>
              <T style={{ color: CLAIR, fontSize: 15, lineHeight: 20 }}>{!lieu ? 'À enregistrer' : lieu.horsTravail ? 'Tu n’y travailles pas' : 'Lieu de travail'}</T>
            </View>
            <T gras style={{ color: BLANC, fontSize: 15, textDecorationLine: 'underline' }}>{ouvert === nom ? 'Fermer' : lieu ? 'Modifier' : 'Ajouter'}</T>
          </Pressable>
          {ouvert === nom && fiche(nom, lieu)}
        </View>
      ))}
      {l.length < MAX && ouvert !== '+' && <Bouton texte="Ajouter un lieu" action={() => setOuvert('+')} contour={GRIS2} encre={BLANC} haut={52} taille={16} />}
      {ouvert === '+' && <View style={cadre}>{fiche('')}</View>}
      <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>{l.length < MAX ? `Jusqu’à ${MAX} lieux.` : `Tu as atteint les ${MAX} lieux.`}</T>
    </>
  );
}
