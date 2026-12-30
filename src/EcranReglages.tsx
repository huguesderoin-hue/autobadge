import { ReactNode, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, TextInput, View } from 'react-native';

import {
  absent, cleJour, CYCLES, dureeDue, Equipes, ferie, Horaire, horaire, instant, jourPlus, lundi, Modele, numJour, Poste, poste, Reglages,
} from './coeur';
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

function Choix<V extends string>({ options, valeur, action }: { options: [V, string][]; valeur?: V; action: (v: V) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(([v, nom]) => (
        <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: v === valeur }} onPress={() => action(v)}
          style={{ flexGrow: 1, minHeight: 48, borderRadius: 16, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: v === valeur ? JAUNE : CHAMP }}>
          <T gras style={{ color: v === valeur ? NOIR : BLANC, fontSize: 16, lineHeight: 21 }}>{nom}</T>
        </Pressable>
      ))}
    </View>
  );
}

/** Arrivée, départ et pause, par pas de 15 minutes. */
function Heures({ h, poser, midi }: { h: Horaire; poser: (h: Horaire) => void; midi?: boolean }) {
  const bouger = (cle: 'debut' | 'fin' | 'pauseA', pas: number) => () => poser({ ...h, [cle]: (h[cle] + pas + 1440) % 1440 });
  const pause = (n: number) => () => poser({ ...h, pause: Math.min(180, Math.max(0, h.pause + n)) });
  return (
    <View>
      <Pas nom="Arrivée" valeur={duree(h.debut)} moins={bouger('debut', -15)} plus={bouger('debut', 15)} />
      <Pas nom="Départ" valeur={duree(h.fin)} moins={bouger('fin', -15)} plus={bouger('fin', 15)} />
      {h.pause > 0 && <Pas nom={midi ? 'Pause du midi' : 'Pause à'} valeur={duree(h.pauseA)} moins={bouger('pauseA', -15)} plus={bouger('pauseA', 15)} />}
      <Pas nom={h.pause > 0 ? 'Durée' : midi ? 'Pause du midi' : 'Pause non payée'} valeur={h.pause ? duree(h.pause) : '0'} dernier moins={pause(-5)} plus={pause(5)} />
    </View>
  );
}

function Fixes({ r, mettre }: { r: Reglages; mettre: (x: Partial<Reglages>) => void }) {
  const [n, setN] = useState(1);
  const h = r.horaires[n];
  const poser = (x?: Horaire) => mettre({ horaires: { ...r.horaires, [n]: x } });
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
      {h && <Heures h={h} poser={poser} midi />}
      {h && <Bouton texte="Copier du lundi au vendredi" action={() => mettre({ horaires: { ...r.horaires, 1: h, 2: h, 3: h, 4: h, 5: h } })} contour={GRIS2} encre={BLANC} haut={50} taille={16} />}
    </>
  );
}

const TEINTE = { M: ['#FFE39A', NOIR], A: [JAUNE, NOIR], N: ['#5868A8', BLANC], R: [CHAMP, CLAIR] } as const;

function EnEquipe({ r, t, mettre }: { r: Reglages; t: number; mettre: (x: Partial<Reglages>) => void }) {
  const e = r.equipes, auj = cleJour(t), l = lundi(auj), cycle = CYCLES[e.modele], semaine = e.modele !== '5x8';
  const [p, setP] = useState<'M' | 'A' | 'N'>('M');
  const poser = (x: Partial<Equipes>) => mettre({ equipes: { ...e, ...x } });
  const noms = { M: 'Matin', A: 'Après-midi', N: 'Nuit', R: 'Repos' };
  // Caler le cycle : la semaine en cours pour les 2x8 et 3x8, le jour même pour les 5x8.
  const rang = (((Math.round((instant(semaine ? l : auj, 720) - instant(e.ancre, 720)) / 864e5)) % cycle.length) + cycle.length) % cycle.length;
  const places: [string, string][] = semaine
    ? cycle.flatMap((x, i) => (i % 7 ? [] : [[String(i), noms[x]] as [string, string]]))
    : cycle.map((x, i) => [String(i), `${noms[x]} ${cycle.slice(0, i + 1).filter((y) => y === x).length}`]);
  const changer = (jour: string) => {
    const suite: Poste[] = ['M', 'A', 'N', 'R'], neuf = suite[(suite.indexOf(poste(r, jour)!) + 1) % 4];
    const { [jour]: _, ...reste } = e.exceptions;
    const base = poste({ ...r, equipes: { ...e, exceptions: reste } }, jour);
    poser({ exceptions: neuf === base ? reste : { ...reste, [jour]: neuf } });
  };
  const titre = { color: BLANC, fontSize: 16, marginTop: 6 };
  return (
    <>
      <T gras style={titre}>Ton roulement</T>
      <Choix<Modele> valeur={e.modele} action={(modele) => poser({ modele, ancre: CYCLES[modele].length === 10 ? auj : l, exceptions: {} })}
        options={[['2x8', '2x8'], ['3x8', '3x8 matin, après-midi, nuit'], ['3x8r', '3x8 nuit, après-midi, matin'], ['5x8', '5x8 : 2 matins, 2 après-midi, 2 nuits, 4 repos']]} />
      <T gras style={titre}>{semaine ? 'Cette semaine, tu es' : 'Aujourd’hui, tu es'}</T>
      <Choix options={places} valeur={String(rang)} action={(i) => poser({ ancre: jourPlus(semaine ? l : auj, -Number(i)), exceptions: {} })} />
      <T gras style={titre}>Tes 4 prochaines semaines</T>
      <View style={{ gap: 4 }}>
        {[0, 1, 2, 3].map((s) => (
          <View key={s} style={{ flexDirection: 'row', gap: 4 }}>
            {[0, 1, 2, 3, 4, 5, 6].map((i) => {
              const jour = jourPlus(l, s * 7 + i), x = poste(r, jour)!, passe = jour < auj;
              return (
                <Pressable key={i} accessibilityRole="button" disabled={passe} accessibilityLabel={`${JN[i + 1]} ${Number(jour.slice(8))}, ${noms[x]}`} onPress={() => changer(jour)}
                  style={{ flex: 1, height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: TEINTE[x][0], opacity: passe ? 0.4 : 1, borderWidth: e.exceptions[jour] ? 2 : 0, borderColor: BLANC }}>
                  <T style={{ color: TEINTE[x][1], fontSize: 13, lineHeight: 16 }}>{Number(jour.slice(8))}</T>
                  <T gras style={{ color: TEINTE[x][1], fontSize: 16, lineHeight: 19 }}>{x === 'R' ? '–' : x}</T>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>Un échange ou un remplacement ? Touche le jour pour le changer.</T>
      <T gras style={titre}>Heures de chaque poste</T>
      <Choix valeur={p} action={setP} options={(cycle.includes('N') ? ['M', 'A', 'N'] as const : ['M', 'A'] as const).map((x) => [x, noms[x]])} />
      <Heures h={e.postes[p]} poser={(h) => poser({ postes: { ...e.postes, [p]: h } })} />
    </>
  );
}

function Horaires({ r, t, mettre }: { r: Reglages; t: number; mettre: (x: Partial<Reglages>) => void }) {
  const e = r.equipes;
  return (
    <>
      <Choix<'fixe' | 'equipe'> valeur={e.actif ? 'equipe' : 'fixe'} options={[['fixe', 'Horaires fixes'], ['equipe', 'En équipe']]}
        action={(v) => mettre({ equipes: { ...e, actif: v === 'equipe' } })} />
      {e.actif ? <EnEquipe r={r} t={t} mettre={mettre} /> : <Fixes r={r} mettre={mettre} />}
      <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>Un changement vaut pour les prochaines journées. Celles déjà faites ne bougent pas.</T>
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
  const utiles = jours.filter((j) => horaire(d.reglages, j) && !ferie(j));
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
                  <T gras style={{ color: bout ? NOIR : pris ? JAUNE : horaire(d.reglages, j) ? BLANC : '#9AA1B8', fontSize: 16, textDecorationLine: pris ? 'line-through' : 'none' }}>{Number(j.slice(8))}</T>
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
  for (let i = 0; l.length < 8 && i < 500; i++) { const j = jourPlus(auj, i); if (ferie(j) && horaire(r, j)) l.push(j); }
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
      <Section titre="Mes horaires"><Horaires r={r} t={a.maintenant} mettre={mettre} /></Section>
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
