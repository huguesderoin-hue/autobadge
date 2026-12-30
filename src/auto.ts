// Démarrage et arrêt automatiques. Le téléphone surveille lui-même les zones et réveille
// l'app à l'entrée et à la sortie, même fermée : aucun GPS allumé en continu.
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import Detection from '../modules/detection-trajet';
import { compter, courante, Effet, Lieu, rangerSortie, ranger, zone } from './coeur';
import { annoncer, demanderStart, retirer } from './rappels';
import { absorber, changer, charger, ecrit, lu } from './stock';

const TACHE = 'autobadge-zones', PREFIXE = 'lieu:';
export const RAYON = 150;

type Zone = { eventType: Location.GeofencingEventType; region: Location.LocationRegion };

export async function traiter(nom: string, dedans: boolean) {
  await charger();
  await absorber();
  let effet: Effet | undefined;
  const d = changer((x, t) => { const r = zone(x, nom, dedans, t); effet = r.effet; return r.d; });
  if (effet === 'deja') await demanderStart(d!.demande!, nom);
  const j = d && courante(d, Date.now());
  if (!d || !j) return ecrit();
  if (effet === 'start') await annoncer('auto', `Badgé à ${lisible(j.debut.heure)}`, nom);
  if (effet === 'stop') await annoncer('auto', `Journée terminée, ${minutes(compter(j, d.reglages, Date.now()).travail)}`, `Départ à ${lisible(j.fin!.heure)}`);
  if (effet === 'annule') await retirer('auto');
  await ecrit();
  // L'heure est déjà enregistrée : si la position échoue ou traîne, rien n'est perdu.
  const sens = effet === 'start' ? 'debut' : effet === 'stop' ? 'fin' : !dedans && j.sortie ? 'sortie' : undefined;
  if (!sens) return;
  const { jour } = j, heure = sens === 'sortie' ? j.sortie!.heure : j[sens]!.heure;
  const p = await Promise.race([Detection.position().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 15000))]);
  changer((x) => sens === 'sortie' ? rangerSortie(x, jour, heure, p) : x.journees[jour]?.[sens]?.heure === heure ? ranger(x, jour, sens, p) : x);
  await ecrit();
}
const lisible = (t: number) => { const x = new Date(t); return `${x.getHours()}h${String(x.getMinutes()).padStart(2, '0')}`; };
const minutes = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;

if (Platform.OS !== 'web') {
  TaskManager.defineTask<Zone>(TACHE, async ({ data, error }) => {
    if (error || !data?.region?.identifier?.startsWith(PREFIXE)) return;
    await traiter(data.region.identifier.slice(PREFIXE.length), data.eventType === Location.GeofencingEventType.Enter);
  });
}

export const lieuxSuivis = (l: Lieu[]) => l.filter((x) => !x.horsTravail).slice(0, 10);

export type Autorisation = 'ok' | 'pendant' | 'non';
export async function autorisation(): Promise<Autorisation> {
  if (Platform.OS === 'web') return 'ok';
  if (!(await Location.getForegroundPermissionsAsync()).granted) return 'non';
  return (await Location.getBackgroundPermissionsAsync()).granted ? 'ok' : 'pendant';
}
/** Vrai si le téléphone a encore quelque chose à demander ; sinon il faut passer par ses réglages. */
export async function autoriser(): Promise<boolean> {
  const p = await Location.getForegroundPermissionsAsync();
  const r = p.granted ? await Location.requestBackgroundPermissionsAsync() : await Location.requestForegroundPermissionsAsync();
  return r.granted || r.canAskAgain;
}

let file: Promise<unknown> = Promise.resolve();
/** Met les zones surveillées en accord avec les réglages. Sans effet si rien n'a changé. */
export function surveiller() {
  if (Platform.OS === 'web') return;
  file = file.then(async () => {
    const { d } = lu();
    if (!d) return;
    const l = d.reglages.auto.actif ? lieuxSuivis(d.reglages.lieux) : [];
    const inscrite = await TaskManager.isTaskRegisteredAsync(TACHE);
    if (!l.length || (await autorisation()) !== 'ok') {
      if (inscrite) await Location.stopGeofencingAsync(TACHE);
      // Le dernier état connu ne vaut plus rien si on ne surveille plus.
      changer((x) => { if (!x.presence) return x; const { presence, ...reste } = x; return reste; });
      return;
    }
    const regions = l.map((x) => ({ identifier: PREFIXE + x.nom, latitude: x.lat, longitude: x.lon, radius: RAYON, notifyOnEnter: true, notifyOnExit: true }));
    const cle = (r: { identifier?: string; latitude: number; longitude: number }[]) => JSON.stringify(r.map((x) => [x.identifier, x.latitude, x.longitude]));
    if (inscrite) {
      const o = await TaskManager.getTaskOptionsAsync<{ regions?: typeof regions }>(TACHE);
      if (o?.regions && cle(o.regions) === cle(regions)) return;
    }
    await Location.startGeofencingAsync(TACHE, regions);
  }).catch(() => {});
}
