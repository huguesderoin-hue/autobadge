import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert, AppState, Linking, PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';

import Detection, { Etat, Evenement, Mouvement } from '../modules/detection-trajet';
import {
  analyser, lireJournal, Mesure, MIN, mouvementsDuJournal, REGLAGES, Reglages, versCsv,
} from './moteur';

const JAUNE = '#FFC92E';
const NOIR = '#14161F';
const JOUR = 24 * 60 * MIN;

const heure = (t: number) => {
  const d = new Date(t);
  return `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
};
const duree = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;

const NOMS: Record<string, string> = {
  visite_arrivee: 'Visite : arrivée', visite_depart: 'Visite : départ',
  zone_entree: 'Zone : entrée', zone_sortie: 'Zone : sortie', deplacement: 'Déplacement',
  temoin_arrivee: 'Toi : j’arrive', temoin_depart: 'Toi : je pars',
  lancement: 'App lancée', reglage: 'Réglage', erreur: 'Erreur',
};
const MODES: Record<string, string> = {
  vehicule: 'Véhicule', velo: 'Vélo', marche: 'Marche', immobile: 'Immobile', inconnu: 'Inconnu',
};
const SOURCES = { zone: 'Zone', trajet: 'Fin de trajet', visite: 'Visite' };

/** L'écran de test de la détection, gardé pour comparer les téléphones. */
export default function EcranTest({ fermer }: { fermer: () => void }) {
  const [etat, setEtat] = useState<Etat>();
  const [evts, setEvts] = useState<Evenement[]>([]);
  const [mouvements, setMouvements] = useState<Mouvement[]>([]);
  const [reglages, setReglages] = useState<Reglages>(REGLAGES);
  const [decalage, setDecalage] = useState(0);
  const [occupe, setOccupe] = useState('');

  const charger = useCallback(async () => {
    const [e, texte, m] = await Promise.all([
      Detection.etat(), Detection.lireJournal(), Detection.mouvements(Date.now() - 7 * JOUR),
    ]);
    const liste = lireJournal(texte);
    setEtat(e);
    setEvts(liste);
    setMouvements(m.length ? m : mouvementsDuJournal(liste));
  }, []);

  useEffect(() => {
    Detection.lireReglages().then((t) => {
      if (t) setReglages({ ...REGLAGES, ...JSON.parse(t) });
    });
    charger();
    const a = Detection.addListener('onEvenement', () => { charger(); });
    const b = AppState.addEventListener('change', (s) => { if (s === 'active') charger(); });
    return () => { a.remove(); b.remove(); };
  }, [charger]);

  const faire = (nom: string, action: () => Promise<unknown>) => async () => {
    setOccupe(nom);
    try {
      await action();
    } catch (e) {
      Alert.alert('Ça n’a pas marché', String(e instanceof Error ? e.message : e));
    }
    setOccupe('');
    await charger();
  };

  const demanderPosition = faire('position', async () => {
    if (etat?.position === 'refusee') return Linking.openSettings();
    if (Platform.OS !== 'android') {
      // « Toujours » a déjà été demandé une fois : Apple ne repose plus la question.
      if (etat?.position === 'pendant' && reglagesPosition.demande) return Linking.openSettings();
      if (etat?.position === 'pendant') reglagesPosition.demande = true;
      return Detection.demanderPosition();
    }
    const P = PermissionsAndroid.PERMISSIONS;
    if (etat?.position === 'a_demander') {
      const r = await PermissionsAndroid.requestMultiple([P.ACCESS_FINE_LOCATION, P.ACCESS_COARSE_LOCATION]);
      if (r[P.ACCESS_FINE_LOCATION] === 'never_ask_again') await Linking.openSettings();
      return;
    }
    const r = await PermissionsAndroid.request(P.ACCESS_BACKGROUND_LOCATION);
    if (r === 'never_ask_again') await Linking.openSettings();
  });

  const demanderMouvement = faire('mouvement', async () => {
    if (etat?.mouvement === 'refusee') return Linking.openSettings();
    if (Platform.OS !== 'android') return Detection.demanderMouvement();
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION);
    if (r === 'never_ask_again') await Linking.openSettings();
  });

  const demanderNotifications = faire('notifications', async () => {
    if (etat?.notifications === 'refusee') return Linking.openSettings();
    if (Platform.OS !== 'android') return Detection.demanderNotifications();
    if (Number(Platform.Version) < 33) return Linking.openSettings();
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (r === 'never_ask_again') await Linking.openSettings();
  });

  const enregistrer = (nom: 'travail' | 'maison') => {
    const suite = faire(nom, async () => {
      if (!(await Detection.enregistrerLieu(nom))) {
        throw new Error('Position introuvable. Autorise d’abord la position, puis réessaie dehors ou près d’une fenêtre.');
      }
    });
    if (!etat?.[nom]) return suite();
    Alert.alert('Remplacer ce lieu ?', 'La position actuelle prendra sa place.', [
      { text: 'Annuler', style: 'cancel' }, { text: 'Remplacer', onPress: suite },
    ]);
  };

  const regler = (cle: keyof Reglages, pas: number, min: number, max: number) => {
    const n = { ...reglages, [cle]: Math.min(max, Math.max(min, reglages[cle] + pas)) };
    setReglages(n);
    Detection.ecrireReglages(JSON.stringify(n));
  };

  const exporter = faire('export', () => {
    const d = new Date();
    const date = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
    // Sur Android, les mouvements sont déjà des lignes du journal.
    const m = Platform.OS === 'android' ? [] : mouvements;
    return Detection.partager(`autobadge-test-${date}.csv`, versCsv(evts, m));
  });

  const effacer = () =>
    Alert.alert('Effacer le journal ?', 'Tout l’historique du test sera perdu. Pense à l’exporter avant.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Effacer', style: 'destructive', onPress: faire('effacer', () => Detection.effacerJournal()) },
    ]);

  if (!etat) return <View style={s.fond} />;

  const maintenant = Date.now();
  const date = new Date();
  date.setDate(date.getDate() - decalage);
  const jour = date.getTime();
  const minuit = new Date(jour).setHours(0, 0, 0, 0);
  const minuitSuivant = new Date(minuit).setHours(24, 0, 0, 0);
  const j = analyser(jour, evts, mouvements, reglages, maintenant);
  const lignes = evts.filter((e) => e.heure >= minuit && e.heure < minuitSuivant).reverse();
  const pret = etat.position === 'toujours' && (etat.mouvement === 'ok' || etat.mouvement === 'absent')
    && etat.notifications === 'ok';
  const marche = etat.active;
  const titreJour = decalage === 0 ? 'Aujourd’hui' : decalage === 1 ? 'Hier'
    : date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <View style={s.fond}>
      <StatusBar style={marche ? 'dark' : 'light'} />
      <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={s.page}>
        <View style={[s.tete, { backgroundColor: marche ? JAUNE : NOIR }]}>
          <Pressable accessibilityRole="button" onPress={fermer} hitSlop={12}>
            <Text style={[s.retour, { color: marche ? NOIR : '#fff' }]}>Retour</Text>
          </Pressable>
          <Text style={[s.marque, { color: marche ? NOIR : '#fff' }]}>Autobadge, version de test</Text>
          <Text style={[s.titre, { color: marche ? NOIR : '#fff' }]}>
            {marche ? 'Détection en marche' : 'Détection arrêtée'}
          </Text>
          <Text style={[s.sous, { color: marche ? NOIR : '#fff' }]}>
            {marche ? 'Range ton téléphone et vis ta journée.'
              : pret ? 'Tout est prêt, tu peux la lancer.' : 'Donne d’abord les trois autorisations.'}
          </Text>
          <Bouton
            fonce={marche}
            texte={marche ? 'Arrêter la détection' : 'Lancer la détection'}
            inactif={!marche && !pret}
            action={faire('active', () => (marche ? Detection.desactiver() : Detection.activer()))}
          />
        </View>

        <Bloc titre="Autorisations">
          <Ligne nom="Position" ok={etat.position === 'toujours'} valeur={
            { toujours: 'Toujours', pendant: 'Choisir « Toujours »', refusee: 'Ouvrir les réglages', a_demander: 'Autoriser' }[etat.position]
          } action={demanderPosition} />
          {etat.position !== 'a_demander' && !etat.positionPrecise && (
            <Text style={s.alerte}>La position exacte est coupée. Active-la dans les réglages, sinon les zones ne marcheront pas.</Text>
          )}
          <Ligne nom="Mouvements" ok={etat.mouvement === 'ok'} valeur={
            { ok: 'Autorisés', refusee: 'Ouvrir les réglages', a_demander: 'Autoriser', absent: 'Pas sur ce téléphone' }[etat.mouvement]
          } action={etat.mouvement === 'absent' ? undefined : demanderMouvement} />
          <Ligne nom="Notifications" ok={etat.notifications === 'ok'} valeur={
            { ok: 'Autorisées', refusee: 'Ouvrir les réglages', a_demander: 'Autoriser' }[etat.notifications]
          } action={demanderNotifications} dernier />
        </Bloc>

        <Bloc titre="Lieux, facultatif" note="Appuie quand tu y es. L’adresse reste sur ton téléphone et n’est jamais dans le fichier exporté.">
          <Ligne nom="Travail" ok={etat.travail} valeur={occupe === 'travail' ? 'Recherche…' : etat.travail ? 'Enregistré' : 'Je suis au travail'}
            action={() => enregistrer('travail')} toujours />
          <Ligne nom="Maison" ok={etat.maison} valeur={occupe === 'maison' ? 'Recherche…' : etat.maison ? 'Enregistrée' : 'Je suis à la maison'}
            action={() => enregistrer('maison')} toujours dernier />
        </Bloc>

        <Bloc titre="L’heure vraie" note="Appuie au bon moment : c’est ce qui permet de mesurer l’écart avec la détection.">
          <View style={s.deux}>
            <Bouton texte="J’arrive" jaune action={faire('t', () => Detection.temoin('arrivee'))} />
            <Bouton texte="Je pars" fonce action={faire('t', () => Detection.temoin('depart'))} />
          </View>
        </Bloc>

        <View style={s.jours}>
          <Fleche texte="‹" nom="Jour précédent" action={() => setDecalage(Math.min(30, decalage + 1))} />
          <Text style={s.jour}>{titreJour}</Text>
          <Fleche texte="›" nom="Jour suivant" inactif={decalage === 0} action={() => setDecalage(decalage - 1)} />
        </View>

        <Resultat titre="Arrivée" vraie={j.temoinArrivee} retenue={j.arrivee} mesures={j.arrivees} />
        <Resultat titre="Départ" vraie={j.temoinDepart} retenue={j.depart} mesures={j.departs} soir />

        <Bloc titre={`Journal, ${lignes.length} ${lignes.length > 1 ? 'événements' : 'événement'}`}>
          {lignes.length === 0 && <Text style={s.note}>Rien pour ce jour.</Text>}
          {lignes.slice(0, 80).map((e, i) => {
            const retard = Math.round((e.recu - e.heure) / MIN);
            const details = [
              e.lieu && e.lieu !== 'inconnu' ? { travail: 'travail', maison: 'maison', autre: 'autre lieu' }[e.lieu] : '',
              retard > 0 ? `prévenu ${retard} min après` : '',
              e.etat === 'relancee' ? 'app fermée, réveillée' : '',
              e.batterie != null && e.batterie >= 0 ? `batterie ${e.batterie} %` : '',
              e.detail,
            ].filter(Boolean).join(', ');
            return (
              <View key={i} style={[s.evt, i === lignes.length - 1 && s.sansTrait]}>
                <Text style={s.evtHeure}>{heure(e.heure)}</Text>
                <View style={s.plein}>
                  <Text style={s.evtNom}>{e.type === 'mouvement' ? MODES[e.mode ?? 'inconnu'] : NOMS[e.type]}</Text>
                  {!!details && <Text style={s.evtDetail}>{details}</Text>}
                </View>
              </View>
            );
          })}
        </Bloc>

        <Bloc titre="Réglages du test">
          <Pas nom="Début prévu" valeur={duree(reglages.debutPrevu)} pas={(n) => regler('debutPrevu', n * 15, 0, 1425)} />
          <Pas nom="Fin prévue" valeur={duree(reglages.finPrevue)} pas={(n) => regler('finPrevue', n * 15, 0, 1425)} />
          <Pas nom="Arrêt ignoré sous" valeur={`${reglages.resteMin} min`} pas={(n) => regler('resteMin', n * 5, 5, 45)} dernier />
        </Bloc>

        <View style={s.marge}><Bouton fonce texte="Exporter le journal" inactif={evts.length === 0} action={exporter} /></View>
        <Pressable accessibilityRole="button" onPress={effacer} style={s.effacer}>
          <Text style={s.effacerTexte}>Effacer le journal</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

// Mémoire de la session : évite un bouton sans effet après le refus de « Toujours ».
const reglagesPosition = { demande: false };

function Bloc({ titre, note, children }: { titre: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={s.bloc}>
      <Text style={s.blocTitre}>{titre}</Text>
      {note && <Text style={s.note}>{note}</Text>}
      {children}
    </View>
  );
}

function Bouton({ texte, action, fonce, jaune, inactif }:
  { texte: string; action: () => void; fonce?: boolean; jaune?: boolean; inactif?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={inactif} onPress={action} style={({ pressed }) => [
      s.bouton, { backgroundColor: fonce ? NOIR : jaune ? JAUNE : '#fff' }, inactif && s.inactif, pressed && s.appui,
    ]}>
      <Text style={[s.boutonTexte, { color: fonce ? '#fff' : NOIR }]}>{texte}</Text>
    </Pressable>
  );
}

function Ligne({ nom, valeur, ok, action, toujours, dernier }:
  { nom: string; valeur: string; ok: boolean; action?: () => void; toujours?: boolean; dernier?: boolean }) {
  const inactif = !action || (ok && !toujours);
  return (
    <Pressable accessibilityRole="button" disabled={inactif} onPress={action}
      style={({ pressed }) => [s.ligne, dernier && s.sansTrait, pressed && s.appui]}>
      <Text style={s.ligneNom}>{nom}</Text>
      <View style={[s.etiquette, { backgroundColor: ok ? '#E4F5E9' : JAUNE }]}>
        <Text style={[s.etiquetteTexte, { color: ok ? '#146C34' : NOIR }]}>{valeur}</Text>
      </View>
    </Pressable>
  );
}

function Fleche({ texte, nom, action, inactif }: { texte: string; nom: string; action: () => void; inactif?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={nom} disabled={inactif} onPress={action}
      style={({ pressed }) => [s.fleche, inactif && s.inactif, pressed && s.appui]}>
      <Text style={s.flecheTexte}>{texte}</Text>
    </Pressable>
  );
}

function Pas({ nom, valeur, pas, dernier }: { nom: string; valeur: string; pas: (n: number) => void; dernier?: boolean }) {
  return (
    <View style={[s.ligne, dernier && s.sansTrait]}>
      <Text style={s.ligneNom}>{nom}</Text>
      <View style={s.pas}>
        <Fleche texte="−" nom={`${nom} : moins`} action={() => pas(-1)} />
        <Text style={s.pasValeur}>{valeur}</Text>
        <Fleche texte="+" nom={`${nom} : plus`} action={() => pas(1)} />
      </View>
    </View>
  );
}

function Resultat({ titre, vraie, retenue, mesures, soir }:
  { titre: string; soir?: boolean; vraie?: number; retenue?: Mesure; mesures: Mesure[] }) {
  const ecart = (t: number) => {
    if (!vraie) return '';
    const m = Math.round((t - vraie) / MIN);
    return m === 0 ? 'pile' : `${m > 0 ? '+' : '−'}${Math.abs(m)} min`;
  };
  return (
    <View style={s.bloc}>
      <View style={s.resTete}>
        <Text style={s.blocTitre}>{titre}</Text>
        <Text style={s.note}>{vraie ? `Heure vraie : ${heure(vraie)}` : 'Heure vraie non notée'}</Text>
      </View>
      <Text style={s.grande}>{retenue ? heure(retenue.heure) : 'Pas détecté'}</Text>
      {mesures.map((m) => (
        <View key={m.source} style={s.mesure}>
          <Text style={[s.mesureNom, m === retenue && s.gras]}>
            {soir && m.source === 'trajet' ? 'Début de trajet' : SOURCES[m.source]}{m === retenue ? ' (retenue)' : ''}
          </Text>
          <Text style={s.mesureHeure}>{heure(m.heure)}</Text>
          <Text style={s.mesureEcart}>{ecart(m.heure)}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  fond: { flex: 1, backgroundColor: '#F3F3F1' },
  page: { paddingBottom: 56, gap: 12 },
  plein: { flex: 1 },
  marge: { marginHorizontal: 12 },
  tete: { paddingTop: 72, paddingHorizontal: 20, paddingBottom: 24, gap: 6 },
  retour: { fontSize: 17, fontWeight: '700', textDecorationLine: 'underline', marginBottom: 12 },
  marque: { fontSize: 14, fontWeight: '600' },
  titre: { fontSize: 32, fontWeight: '800', letterSpacing: -0.6 },
  sous: { fontSize: 16, marginBottom: 14 },
  bloc: { backgroundColor: '#fff', marginHorizontal: 12, borderRadius: 18, padding: 16, gap: 6 },
  blocTitre: { fontSize: 18, fontWeight: '700', color: NOIR },
  note: { fontSize: 14, lineHeight: 20, color: '#5B5E6B' },
  alerte: { fontSize: 14, lineHeight: 20, color: '#A3200D' },
  bouton: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, flexGrow: 1},
  boutonTexte: { fontSize: 17, fontWeight: '700' },
  inactif: { opacity: 0.35 },
  appui: { opacity: 0.6 },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 54, gap: 10, borderBottomWidth: 1, borderBottomColor: '#ECECE8' },
  sansTrait: { borderBottomWidth: 0 },
  ligneNom: { fontSize: 16, color: NOIR, flexShrink: 1 },
  etiquette: { borderRadius: 10, paddingVertical: 7, paddingHorizontal: 11 },
  etiquetteTexte: { fontSize: 14, fontWeight: '700' },
  deux: { flexDirection: 'row', gap: 10, marginTop: 8 },
  jours: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, marginTop: 12 },
  jour: { fontSize: 20, fontWeight: '800', color: NOIR },
  fleche: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#E6E6E1', alignItems: 'center', justifyContent: 'center' },
  flecheTexte: { fontSize: 24, lineHeight: 28, color: NOIR, fontWeight: '600' },
  resTete: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 },
  grande: { fontSize: 36, fontWeight: '800', letterSpacing: -0.8, color: NOIR },
  mesure: { flexDirection: 'row', alignItems: 'center', minHeight: 28 },
  mesureNom: { flex: 1, fontSize: 15, color: NOIR },
  gras: { fontWeight: '700' },
  mesureHeure: { fontSize: 15, color: NOIR, width: 62, textAlign: 'right', fontVariant: ['tabular-nums'] },
  mesureEcart: { fontSize: 15, color: '#5B5E6B', width: 76, textAlign: 'right', fontVariant: ['tabular-nums'] },
  evt: { flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#ECECE8' },
  evtHeure: { width: 52, fontSize: 15, fontWeight: '700', color: NOIR, fontVariant: ['tabular-nums'] },
  evtNom: { fontSize: 15, fontWeight: '600', color: NOIR },
  evtDetail: { fontSize: 13, lineHeight: 18, color: '#5B5E6B' },
  pas: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pasValeur: { minWidth: 62, textAlign: 'center', fontSize: 16, fontWeight: '700', color: NOIR, fontVariant: ['tabular-nums'] },
  effacer: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  effacerTexte: { fontSize: 15, fontWeight: '600', color: '#A3200D' },
});
