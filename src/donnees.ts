import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';

import Detection from '../modules/detection-trajet';
import { surveiller } from './auto';
import { courante, Donnees, etat, partirA, pause, prolonger, ranger, reprendre, Source, start, stop } from './coeur';
import { abonner, absorber, changer, charger, lu } from './stock';

export type Appli = {
  d?: Donnees;
  /** Le fichier existe mais ne se lit pas : on ne l'écrase jamais. */
  illisible?: string;
  maintenant: number;
  changer: typeof changer;
  start: (source?: Source, heure?: number) => void;
  stop: (source?: Source, heure?: number) => void;
  /** Arrête la journée à l'heure de la dernière sortie détectée. */
  partir: () => void;
  pause: () => void;
  reprendre: () => void;
  prolonger: () => void;
};

export async function chercherPosition() {
  if (Platform.OS === 'android') {
    const P = PermissionsAndroid.PERMISSIONS;
    const ok = (await PermissionsAndroid.check(P.ACCESS_FINE_LOCATION)) || (await PermissionsAndroid.check(P.ACCESS_COARSE_LOCATION));
    if (!ok) await PermissionsAndroid.requestMultiple([P.ACCESS_FINE_LOCATION, P.ACCESS_COARSE_LOCATION]);
  }
  try { return await Detection.position(); } catch { return null; }
}

/** Cherche une adresse avec le service de cartes du téléphone, et redonne celle qu'il a trouvée. */
export async function chercherAdresse(texte: string) {
  try {
    // Android refuse la recherche sans l'accès à la position.
    if (Platform.OS === 'android') await Location.requestForegroundPermissionsAsync();
    const [p] = await Location.geocodeAsync(texte);
    if (!p) return null;
    const [r] = await Location.reverseGeocodeAsync(p).catch(() => []);
    const rue = [r?.streetNumber, r?.street].filter(Boolean).join(' '), ville = [r?.postalCode, r?.city].filter(Boolean).join(' ');
    return { lat: p.latitude, lon: p.longitude, texte: `Trouvé : ${[rue, ville].filter(Boolean).join(', ') || texte}.` };
  } catch { return null; }
}

/** Relève la position après coup, sans retarder l'heure. */
export async function situer(sens: 'debut' | 'fin') {
  const { d } = lu(), j = d && courante(d, Date.now());
  if (!j?.[sens] || j[sens]!.position) return;
  const { jour } = j, heure = j[sens]!.heure, p = await chercherPosition();
  // Entre-temps, un Stop a pu être annulé : cette position n'est plus la sienne.
  changer((x) => (x.journees[jour]?.[sens]?.heure === heure ? ranger(x, jour, sens, p) : x));
}

export function useAppli(): Appli {
  const [, redessiner] = useState(0);
  const [maintenant, setMaintenant] = useState(Date.now());
  useEffect(() => {
    const fin = abonner(() => { setMaintenant(Date.now()); redessiner((n) => n + 1); });
    charger().then(() => { surveiller(); });
    const tic = setInterval(() => setMaintenant(Date.now()), 5000);
    const a = AppState.addEventListener('change', (s) => { if (s === 'active') { setMaintenant(Date.now()); absorber(); } });
    const e = Detection.addListener('onEvenement', () => { absorber(); });
    return () => { fin(); clearInterval(tic); a.remove(); e.remove(); };
  }, []);
  return {
    ...lu(), maintenant, changer,
    start: (source = 'main', heure) => {
      const { d } = lu(), neuf = d && etat(d, Date.now()) === 'arret';
      changer((x, t) => start(x, t, source, heure ?? t));
      if (neuf) situer('debut');
    },
    stop: (source = 'main', heure) => { changer((x, t) => stop(x, t, source, heure ?? t)); situer('fin'); },
    partir: () => { changer((x, t) => partirA(x, t)); },
    pause: () => { changer((x, t) => pause(x, t)); },
    reprendre: () => { changer((x, t) => reprendre(x, t)); },
    prolonger: () => { changer((x, t) => prolonger(x, t)); },
  };
}
