import { ReactNode, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, TextInput, View } from 'react-native';

import { absent, cleJour, dureeDue, ferie, Horaire, jourPlus, numJour, Reglages } from './coeur';
import { Appli, chercherPosition } from './donnees';
import { demander, permises } from './rappels';
import { BLANC, Bouton, CHAMP, CLAIR, dur, duree, GRIS, GRIS2, Icone, JAUNE, JN, Lien, ligne, MC, MOIS, NOIR, Pas, Rond, T } from './theme';

function Section({ titre, note, children }: { titre: string; note?: string; children: ReactNode }) {
  const [on, setOn] = useState(false);
  return (
    <View style={{ backgroundColor: GRIS, borderRadius: 24 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setOn(!on)} style={{ ...ligne, minHeight: 60, paddingHorizontal: 18 }}>
        <T gras style={{ color: BLANC, flexShrink: 1 }}>{titre}</T>
        <Icone nom={on ? 'haut' : 'bas'} />
      </Pressable>
      {on && <View style={{ paddingHorizontal: 18, paddingBottom: 18, gap: 10 }}>{note && <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>{note}</T>}{children}</View>}
    </View>
  );
}

const NEUF: Horaire = { debut: 510, fin: 1020, pauseA: 750, pause: 60 };

function Horaires({ r, mettre }: { r: Reglages; mettre: (x: Partial<Reglages>) => void }) {
  const [n, setN] = useState(1);
  const h = r.horaires[n];
  const poser = (x?: Horaire) => mettre({ horaires: { ...r.horaires, [n]: x } });
  const bouger = (cle: 'debut' | 'fin' | 'pauseA', pas: number) => () => poser({ ...h!, [cle]: (h![cle] + pas + 1440) % 1440 });
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={JN[i]} accessibilityState={{ selected: i === n }} onPress={() => setN(i)}
            style={{ flex: 1, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: i === n ? JAUNE : CHAMP, opacity: r.horaires[i] || i === n ? 1 : 0.55 }}>
            <T gras style={{ color: i === n ? NOIR : BLANC }}>{JN[i][0]}</T>
          </Pressable>
        ))}
      </View>
      <View style={ligne}>
        <T gras style={{ color: BLANC }}>{JN[n]}{h ? `, ${dur(Math.max(0, dureeDue(h)))}` : ', non travaillé'}</T>
        <Lien texte={h ? 'Je ne travaille pas' : 'Je travaille'} taille={15} action={() => poser(h ? undefined : NEUF)} />
      </View>
      {h && (
        <View>
          <Pas nom="Arrivée" valeur={duree(h.debut)} moins={bouger('debut', -15)} plus={bouger('debut', 15)} />
          <Pas nom="Départ" valeur={duree(h.fin)} moins={bouger('fin', -15)} plus={bouger('fin', 15)} />
          <Pas nom="Pause à" valeur={duree(h.pauseA)} moins={bouger('pauseA', -15)} plus={bouger('pauseA', 15)} />
          <Pas nom="Durée de pause" valeur={duree(h.pause)} dernier
            moins={() => poser({ ...h, pause: Math.max(0, h.pause - 5) })} plus={() => poser({ ...h, pause: Math.min(180, h.pause + 5) })} />
        </View>
      )}
      {h && <Bouton texte="Copier du lundi au vendredi" action={() => mettre({ horaires: { ...r.horaires, 1: h, 2: h, 3: h, 4: h, 5: h } })} contour={GRIS2} encre={BLANC} haut={50} taille={16} />}
    </>
  );
}

function Conges({ a }: { a: Appli }) {
  const d = a.d!, auj = cleJour(a.maintenant);
  const [mois, setMois] = useState(auj.slice(0, 7));
  const [de, setDe] = useState(''), [au, setAu] = useState('');
  const [y, m] = mois.split('-').map(Number), premier = `${mois}-01`, fin = au || de;
  const nb = new Date(y, m, 0).getDate();
  const cases: (string | null)[] = [...Array(numJour(premier) - 1).fill(null), ...Array.from({ length: nb }, (_, i) => jourPlus(premier, i))];
  while (cases.length % 7) cases.push(null);
  const decaler = (n: number) => () => { const x = new Date(y, m - 1 + n, 1); setMois(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`); };
  const toucher = (j: string) => { if (!de || au || j < de) { setDe(j); setAu(''); } else setAu(j); };
  const jours: string[] = [];
  for (let j = de; j && j <= fin && jours.length < 370; j = jourPlus(j, 1)) jours.push(j);
  const utiles = jours.filter((j) => d.reglages.horaires[numJour(j)] && !ferie(j));
  const tousPris = jours.length > 0 && jours.every((j) => d.absences[j]);
  return (
    <>
      <View style={ligne}>
        <Rond texte="‹" nom="Mois précédent" action={decaler(-1)} />
        <T gras style={{ color: BLANC }}>{MOIS[m - 1]} {y}</T>
        <Rond texte="›" nom="Mois suivant" action={decaler(1)} />
      </View>
      <View>
        <View style={{ flexDirection: 'row' }}>{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x, i) => <T key={i} style={{ color: CLAIR, fontSize: 13, flex: 1, textAlign: 'center' }}>{x}</T>)}</View>
        {Array.from({ length: cases.length / 7 }, (_, s) => (
          <View key={s} style={{ flexDirection: 'row' }}>
            {cases.slice(s * 7, s * 7 + 7).map((j, i) => {
              if (!j) return <View key={i} style={{ flex: 1 }} />;
              const bout = j === de || j === fin, dans = !!de && j >= de && j <= fin, pris = !!d.absences[j], f = ferie(j);
              return (
                <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: dans }}
                  accessibilityLabel={`${JN[numJour(j)]} ${Number(j.slice(8))}${pris ? ', repos' : ''}${f ? `, ${f}` : ''}`} onPress={() => toucher(j)}
                  style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: bout ? 14 : 0, backgroundColor: bout ? JAUNE : dans ? '#5A4A1C' : 'transparent' }}>
                  <T gras style={{ color: bout ? NOIR : pris ? JAUNE : d.reglages.horaires[numJour(j)] ? BLANC : '#9AA1B8', fontSize: 16, textDecorationLine: pris ? 'line-through' : 'none' }}>{Number(j.slice(8))}</T>
                  {f && <View style={{ position: 'absolute', bottom: 4, width: 5, height: 5, borderRadius: 3, backgroundColor: bout ? NOIR : BLANC }} />}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <T style={{ color: BLANC, fontSize: 15, lineHeight: 21 }}>
        {!de ? 'Touche le premier jour, puis le dernier.' : `${jours.length} jour${jours.length > 1 ? 's' : ''}, dont ${utiles.length} travaillé${utiles.length > 1 ? 's' : ''}.`}
      </T>
      {!!de && (
        <Bouton texte={tousPris ? 'Retirer ce repos' : 'Ajouter ce congé'} fond={JAUNE} encre={NOIR} haut={52} taille={17}
          action={() => { a.changer((x) => jours.reduce((y2, j) => absent(y2, j, tousPris ? undefined : 'conge'), x)); setDe(''); setAu(''); }} />
      )}
    </>
  );
}

function Feries({ r, t, mettre }: { r: Reglages; t: number; mettre: (x: Partial<Reglages>) => void }) {
  const auj = cleJour(t), l: string[] = [];
  for (let i = 0; l.length < 8 && i < 500; i++) { const j = jourPlus(auj, i); if (ferie(j) && r.horaires[numJour(j)]) l.push(j); }
  return l.map((j) => {
    const oui = r.feriesTravailles.includes(j), [y, m, n] = j.split('-').map(Number);
    return (
      <View key={j} style={ligne}>
        <View style={{ flexShrink: 1 }}>
          <T gras style={{ color: BLANC, fontSize: 16, lineHeight: 21 }}>{ferie(j)}</T>
          <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>{JN[numJour(j)]} {n} {MC[m - 1]} {y}</T>
        </View>
        <Lien texte={oui ? 'Travaillé' : 'Non travaillé'} taille={15} action={() => mettre({ feriesTravailles: oui ? r.feriesTravailles.filter((x) => x !== j) : [...r.feriesTravailles, j] })} />
      </View>
    );
  });
}

function Lieux({ a, mettre }: { a: Appli; mettre: (x: Partial<Reglages>) => void }) {
  const l = a.d!.reglages.lieux;
  const [nom, setNom] = useState(''), [etat, setEtat] = useState('');
  const ajouter = async () => {
    setEtat('Recherche de la position…');
    const p = await chercherPosition();
    if (!p) return setEtat('Position introuvable. Vérifie l’autorisation dans les réglages du téléphone.');
    if (p.precision > 100) return setEtat(`Position trop floue, à ${p.precision} mètres près. Réessaie dehors ou près d’une fenêtre.`);
    a.changer((d) => ({ ...d, reglages: { ...d.reglages, lieux: [...d.reglages.lieux.filter((x) => x.nom !== nom.trim()), { nom: nom.trim(), lat: p.lat, lon: p.lon }] } }));
    setEtat(`${nom.trim()} est enregistré, à ${p.precision} mètres près.`);
    setNom('');
  };
  return (
    <>
      {l.map((x) => (
        <View key={x.nom} style={ligne}>
          <T gras style={{ color: BLANC, flexShrink: 1 }}>{x.nom}</T>
          <Lien texte="Retirer" taille={15} action={() => mettre({ lieux: l.filter((y) => y !== x) })} />
        </View>
      ))}
      <TextInput value={nom} onChangeText={setNom} placeholder="Atelier" placeholderTextColor="#8B90A3" maxLength={40} accessibilityLabel="Nom du lieu"
        style={{ backgroundColor: CHAMP, color: BLANC, borderRadius: 16, minHeight: 52, paddingHorizontal: 14, fontSize: 17, fontFamily: 'Archivo-Moyen' }} />
      <Bouton texte="Enregistrer l’endroit où je suis" action={ajouter} contour={GRIS2} encre={BLANC} haut={52} taille={16} inactif={!nom.trim()} />
      {!!etat && <T style={{ color: JAUNE, fontSize: 15, lineHeight: 21 }}>{etat}</T>}
    </>
  );
}

export default function EcranReglages({ a, tester }: { a: Appli; tester: () => void }) {
  const r = a.d!.reglages;
  const [notif, setNotif] = useState(true);
  useEffect(() => { permises().then(setNotif); }, []);
  const mettre = (x: Partial<Reglages>) => a.changer((d) => ({ ...d, reglages: { ...d.reglages, ...x } }));
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 20, paddingBottom: 28, gap: 16 }}>
      <T gras accessibilityRole="header" style={{ color: BLANC, fontSize: 32, lineHeight: 36, letterSpacing: -0.5 }}>Réglages</T>
      {!notif && (
        <View style={{ backgroundColor: JAUNE, borderRadius: 24, padding: 16, gap: 10 }}>
          <T gras style={{ color: NOIR }}>Les rappels d’oubli sont coupés.</T>
          <Bouton texte="Autoriser les notifications" fond={NOIR} encre={BLANC} haut={52} taille={17}
            action={async () => { const x = await demander(); setNotif(x.granted); if (!x.granted && !x.canAskAgain) Linking.openSettings(); }} />
        </View>
      )}
      <Section titre="Mes horaires" note="La pause prévue est déduite, sauf si tu en notes une toi-même."><Horaires r={r} mettre={mettre} /></Section>
      <Section titre="Mes congés"><Conges a={a} /></Section>
      <Section titre="Jours fériés" note="Déjà comptés comme non travaillés. Change-les si tu travailles ce jour-là."><Feries r={r} t={a.maintenant} mettre={mettre} /></Section>
      <Section titre="Mes lieux" note="Enregistre ton travail quand tu y es : tes journées porteront son nom."><Lieux a={a} mettre={mettre} /></Section>
      <Section titre="Démarrage automatique" note="En cours de test. Cet écran vérifie si ton téléphone détecte bien tes arrivées et tes départs.">
        <Bouton texte="Tester la détection" action={tester} contour={GRIS2} encre={BLANC} haut={52} taille={17} />
      </Section>
      <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>Tes heures sont seulement dans ce téléphone. Autobadge est un suivi personnel, sans valeur juridique.</T>
    </ScrollView>
  );
}
