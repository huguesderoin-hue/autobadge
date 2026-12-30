import { ComponentRef, ReactNode, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, Pressable, ScrollView, View } from 'react-native';

import { estPro } from './Abonnement';
import { autorisation, Autorisation, autoriser, lieuxSuivis, surveiller } from './auto';
import {
  absent, cleJour, CYCLES, Equipes, ferie, Horaire, horaire, instant, jourPlus, lundi, Modele, numJour, plage, Poste, poste, Reglages, travaille,
} from './coeur';
import Confidentialite from './Confidentialite';
import ChampHeure, { affiche } from './ChampHeure';
import { Appli } from './donnees';
import { calculee, Saisie, versHoraire, versSaisie } from './formulaire';
import Lieux from './Lieux';
import { demander, permises } from './rappels';
import { BLANC, Bouton, CHAMP, Choix, CLAIR, duree, GRIS, GRIS2, heure, Icone, JAUNE, JN, Lien, ligne, MC, MOIS, NOIR, Pas, Rond, T } from './theme';

function Section({ titre, note, pilote, children }: { titre: string; note?: string; pilote?: [boolean, (x: boolean) => void]; children: ReactNode }) {
  const seule = useState(false), [on, setOn] = pilote ?? seule;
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

/** Les cinq heures d'un jour, comme dans la badgeuse d'origine. */
function Heures({ s, modele, poser }: { s: Saisie; modele: Saisie; poser: (s: Saisie) => void }) {
  const calcul = calculee(s);
  const champ = (cle: keyof Saisie, nom: string, propose: number) => <ChampHeure nom={nom} valeur={s[cle]} propose={modele[cle] ?? propose} changer={(m) => poser({ ...s, [cle]: m })} />;
  const deux = { flexDirection: 'row', gap: 12 } as const;
  return (
    <View style={{ gap: 12, paddingBottom: 16 }}>
      <View style={deux}>{champ('debut', 'Arrivée', 510)}{champ('fin', 'Départ', 1020)}</View>
      <View style={deux}>{champ('pauseDe', 'Début pause', 750)}{champ('pauseA', 'Fin pause', 810)}</View>
      <View style={deux}>
        <ChampHeure nom="Durée due" valeur={s.due ?? calcul} propose={420} note={s.due === undefined ? 'Calculée toute seule' : 'Fixée par toi'} changer={(m) => poser({ ...s, due: m === calcul ? undefined : m })} />
        <View style={{ flex: 1 }} />
      </View>
    </View>
  );
}
const ERREURS = { horaires: 'Horaires à revoir', pause: 'Pause à revoir', due: 'Durée due à revoir' };
const JOURS = [1, 2, 3, 4, 5, 6, 7];

function Fixes({ r, mettre, enregistre }: { r: Reglages; mettre: (x: Partial<Reglages>) => void; enregistre?: () => void }) {
  const [f, setF] = useState<Record<number, Saisie>>(() => Object.fromEntries(JOURS.map((i) => [i, versSaisie(r.horaires[i])])));
  const [n, setN] = useState(0), [etat, setEtat] = useState('');
  // Un champ vide s'ouvre sur l'heure du premier jour travaillé.
  const modele = f[JOURS.find((i) => f[i].debut !== undefined) ?? 1];
  const poser = (i: number, s: Saisie) => { setF({ ...f, [i]: s }); setEtat(''); };
  const enregistrer = () => {
    const horaires: Reglages['horaires'] = {};
    for (const i of JOURS) {
      const { h, erreur } = versHoraire(f[i]);
      if (erreur) { setN(i); return setEtat(`${ERREURS[erreur]} : ${JN[i]}.`); }
      if (h) horaires[i] = h;
    }
    mettre({ horaires });
    setEtat('Horaires enregistrés.');
    enregistre?.();
  };
  return (
    <View>
      {JOURS.map((i) => {
        const s = f[i], on = n === i, vide = s.debut === undefined && s.fin === undefined, x = (m?: number) => (m === undefined ? '--:--' : affiche(m));
        return (
          <View key={i} style={{ borderBottomWidth: 1, borderBottomColor: GRIS2 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setN(on ? 0 : i)} style={{ ...ligne, minHeight: 56, paddingVertical: 8 }}>
              <T style={{ color: vide ? CLAIR : BLANC, fontSize: 16, lineHeight: 22, flex: 1 }}>
                <T gras style={{ color: BLANC, fontSize: 16 }}>{JN[i]}</T> {vide ? 'non travaillé' : `${x(s.debut)}–${x(s.fin)}${s.pauseDe !== undefined || s.pauseA !== undefined ? `\npause ${x(s.pauseDe)}–${x(s.pauseA)}` : ''}`}
              </T>
              <Icone nom={on ? 'haut' : 'bas'} taille={20} />
            </Pressable>
            {on && <Heures s={s} modele={modele} poser={(y) => poser(i, y)} />}
            {on && !vide && <View style={{ marginTop: -10, marginBottom: 6 }}><Lien texte="Jour non travaillé" taille={15} action={() => poser(i, {})} /></View>}
          </View>
        );
      })}
      {!!etat && <T gras accessibilityRole="alert" style={{ color: JAUNE, fontSize: 16, lineHeight: 22, marginTop: 14 }}>{etat}</T>}
      <Bouton texte="Enregistrer les horaires" action={enregistrer} fond={JAUNE} encre={NOIR} haut={54} taille={18} style={{ marginTop: 14 }} />
    </View>
  );
}

/** Heures d'un poste : enregistrées dès qu'elles tiennent debout. */
function HeuresPoste({ h, poser }: { h: Horaire; poser: (h: Horaire) => void }) {
  const [s, setS] = useState(() => versSaisie(h));
  const { h: ok, erreur } = versHoraire(s);
  return (
    <>
      <Heures s={s} modele={s} poser={(x) => { setS(x); const y = versHoraire(x).h; if (y) poser(y); }} />
      {!ok && <T gras accessibilityRole="alert" style={{ color: JAUNE, fontSize: 16, lineHeight: 22 }}>{ERREURS[erreur ?? 'horaires']}. L’ancien réglage est gardé en attendant.</T>}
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
        options={[['2x8', '2x8'], ['3x8', '3x8, matin d’abord'], ['3x8r', '3x8, nuit d’abord'], ['5x8', '5x8, 10 jours']]} />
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
      <HeuresPoste key={p} h={e.postes[p]} poser={(h) => poser({ postes: { ...e.postes, [p]: h } })} />
    </>
  );
}

function Horaires({ r, t, mettre, suite }: { r: Reglages; t: number; mettre: (x: Partial<Reglages>) => void; suite?: () => void }) {
  const e = r.equipes;
  return (
    <>
      <Choix<'fixe' | 'equipe'> valeur={e.actif ? 'equipe' : 'fixe'} options={[['fixe', 'Horaires fixes'], ['equipe', 'En équipe']]}
        action={(v) => mettre({ equipes: { ...e, actif: v === 'equipe' } })} />
      {e.actif ? <EnEquipe r={r} t={t} mettre={mettre} /> : <Fixes r={r} mettre={mettre} enregistre={suite} />}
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

function Automatique({ a, mettre, tester, sAbonner }: { a: Appli; sAbonner: () => void; mettre: (x: Partial<Reglages>) => void; tester: () => void }) {
  const d = a.d!, r = d.reglages, { auto } = r, lieux = lieuxSuivis(r.lieux);
  const [droit, setDroit] = useState<Autorisation>();
  const verifier = () => { autorisation().then((x) => { setDroit(x); surveiller(); }); };
  useEffect(() => {
    verifier();
    const s = AppState.addEventListener('change', (x) => { if (x === 'active') verifier(); });
    return () => s.remove();
  }, []);
  const poser = (x: Partial<Reglages['auto']>) => { mettre({ auto: { ...auto, ...x } }); surveiller(); };
  const regler = (cle: 'avant' | 'apres' | 'departAvant', n: number, max: number) => () => poser({ [cle]: Math.min(max, Math.max(15, auto[cle] + n)) });
  const auj = cleJour(a.maintenant), jour = Array.from({ length: 14 }, (_, i) => jourPlus(auj, i)).find((x) => travaille(d, x)), p = jour && plage(r, jour);
  const manque = !lieux.length ? 'Enregistre d’abord ton travail dans « Mes lieux ».'
    : droit && droit !== 'ok' ? 'Le téléphone doit pouvoir te situer même quand l’appli est fermée : choisis « Toujours ».' : '';
  return (
    <>
      <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>Tu arrives au travail, ta journée démarre. Tu en pars le soir, elle s’arrête. Ton téléphone reste en poche.</T>
      <Choix<'oui' | 'non'> valeur={auto.actif ? 'oui' : 'non'} options={[['oui', 'Activé'], ['non', 'Désactivé']]} action={(v) => (v === 'oui' && !estPro(a) ? sAbonner() : poser({ actif: v === 'oui' }))} />
      {auto.actif && !!manque && (
        <View style={{ backgroundColor: JAUNE, borderRadius: 18, padding: 14, gap: 10 }}>
          <T gras style={{ color: NOIR, fontSize: 16, lineHeight: 22 }}>{manque}</T>
          {lieux.length > 0 && <Bouton texte="Autoriser la position" fond={NOIR} encre={BLANC} haut={52} taille={17}
            action={async () => { if (!(await autoriser())) await Linking.openSettings(); verifier(); }} />}
        </View>
      )}
      {auto.actif && !manque && p && (
        <T gras style={{ color: BLANC, fontSize: 16, lineHeight: 22 }}>
          {jour === auj ? 'Aujourd’hui' : JN[numJour(jour!)]} : arrivée notée entre {heure(p.arrivee[0])} et {heure(p.arrivee[1])}, départ noté à partir de {heure(p.depart)}. {lieux.map((x) => x.nom).join(', ')}.
        </T>
      )}
      {auto.actif && (
        <View>
          <Pas nom="Avance possible" valeur={duree(auto.avant)} moins={regler('avant', -15, 180)} plus={regler('avant', 15, 180)} />
          <Pas nom="Retard possible" valeur={duree(auto.apres)} moins={regler('apres', -15, 240)} plus={regler('apres', 15, 240)} />
          <Pas nom="Départ en avance" valeur={duree(auto.departAvant)} dernier moins={regler('departAvant', -15, 240)} plus={regler('departAvant', 15, 240)} />
        </View>
      )}
      {auto.actif && <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>Sortir le midi n’arrête pas ta journée. Les boutons marchent toujours : le premier Start compte.</T>}
      {auto.actif && Platform.OS === 'android' && (
        <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>Sur Samsung et Xiaomi, mets aussi la batterie de l’appli sur « Non restreinte » ou « Aucune restriction », sinon le téléphone peut l’endormir.</T>
      )}
      <Lien texte="Tester la détection" taille={15} action={tester} />
    </>
  );
}

export default function EcranReglages({ a, tester, auto, sAbonner }: { a: Appli; sAbonner: () => void; tester: () => void; /** Arrivé depuis « Automatique » : ouvre ce qui manque. */ auto?: boolean }) {
  const r = a.d!.reglages;
  const [etape, setEtape] = useState(lieuxSuivis(r.lieux).length ? 3 : 1);
  const [confid, setConfid] = useState(false);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const [notif, setNotif] = useState(true);
  useEffect(() => { permises().then(setNotif); }, []);
  const mettre = (x: Partial<Reglages>) => a.changer((d) => ({ ...d, reglages: { ...d.reglages, ...x } }));
  // Arrivé pour l'automatique : trois étapes, l'une après l'autre.
  const pilote = (n: number): [boolean, (x: boolean) => void] | undefined => (auto ? [etape === n, (x) => setEtape(x ? n : 0)] : undefined);
  const aller = (n: number) => { setEtape(n); page.current?.scrollTo({ y: 0, animated: false }); };
  const suite = (n: number, inactif = false) => auto && <Bouton texte="Continuer" fond={JAUNE} encre={NOIR} haut={54} taille={18} inactif={inactif} action={() => aller(n)} />;
  const num = (n: number) => (auto ? `${n}. ` : '');
  const lieux = <Section titre={`${num(1)}Mes lieux`} pilote={pilote(1)} note="Tes journées porteront leur nom."><Lieux a={a} />{suite(2, !lieuxSuivis(r.lieux).length)}</Section>;
  const horaires = <Section titre={`${num(2)}Mes horaires`} pilote={pilote(2)}><Horaires r={r} t={a.maintenant} mettre={mettre} suite={auto ? () => aller(3) : undefined} />{r.equipes.actif && suite(3)}</Section>;
  const automatique = <Section titre={`${num(3)}Démarrage automatique`} pilote={pilote(3)}><Automatique a={a} mettre={mettre} tester={tester} sAbonner={sAbonner} /></Section>;
  if (confid) return <Confidentialite fermer={() => setConfid(false)} />;
  return (
    <ScrollView ref={page} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 20, paddingBottom: 28, gap: 16 }}>
      <T gras accessibilityRole="header" style={{ color: BLANC, fontSize: 32, lineHeight: 36, letterSpacing: -0.5 }}>Réglages</T>
      {!notif && (
        <View style={{ backgroundColor: JAUNE, borderRadius: 24, padding: 16, gap: 10 }}>
          <T gras style={{ color: NOIR }}>Les rappels d’oubli sont coupés.</T>
          <Bouton texte="Autoriser les notifications" fond={NOIR} encre={BLANC} haut={52} taille={17}
            action={async () => { const x = await demander(); setNotif(x.granted); if (!x.granted && !x.canAskAgain) Linking.openSettings(); }} />
        </View>
      )}
      {auto ? <>{lieux}{horaires}{automatique}</> : horaires}
      <Section titre="Mes congés"><Conges a={a} /></Section>
      <Section titre="Jours fériés" note="Déjà comptés comme non travaillés. Change-les si tu travailles ce jour-là."><Feries r={r} t={a.maintenant} mettre={mettre} /></Section>
      {!auto && <>{lieux}{automatique}</>}
      <Section titre="Version de test" note="Ces choix disparaîtront dans l’app vendue.">
        <Choix<'pro' | 'gratuit'> valeur={estPro(a) ? 'pro' : 'gratuit'} options={[['pro', 'Voir en Pro'], ['gratuit', 'Voir en gratuit']]}
          action={(v) => {
            // Un compte gratuit n'a pas l'automatique : il est coupé, les réglages restent.
            a.changer((d) => ({ ...d, testGratuit: v === 'gratuit' || undefined, reglages: v === 'gratuit' ? { ...d.reglages, auto: { ...d.reglages.auto, actif: false } } : d.reglages }));
            surveiller();
          }} />
      </Section>
      <View>
        <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21 }}>Tes heures sont dans ton téléphone, et dans ta sauvegarde {Platform.OS === 'ios' ? 'iCloud' : 'Google'} si tu l’as activée dans ses réglages. Nous ne les recevons pas.</T>
        <T style={{ color: CLAIR, fontSize: 15, lineHeight: 21, marginTop: 8 }}>Autobadge est un suivi personnel, sans valeur juridique.</T>
        <Lien texte="Voir la politique de confidentialité" taille={15} action={() => setConfid(true)} />
      </View>
    </ScrollView>
  );
}
