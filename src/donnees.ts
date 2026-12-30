import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';

import Detection from '../modules/detection-trajet';
import { courante, Donnees, etat, lire, pause, prolonger, ranger, reprendre, Source, start, stop } from './coeur';
import { programmer } from './rappels';

export type Appli = {
  d?: Donnees;
  /** Le fichier existe mais ne se lit pas : on ne l'écrase jamais. */
  illisible?: string;
  maintenant: number;
  changer: (f: (d: Donnees, t: number) => Donnees) => void;
  start: (source?: Source, heure?: number) => void;
  stop: (source?: Source, heure?: number) => void;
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

export function useAppli(): Appli {
  const [d, setD] = useState<Donnees>();
  const [illisible, setIllisible] = useState<string>();
  const [maintenant, setMaintenant] = useState(Date.now());
  const ref = useRef<Donnees>(undefined);
  const file = useRef(Promise.resolve());

  const changer = useCallback((f: (d: Donnees, t: number) => Donnees) => {
    const avant = ref.current;
    if (!avant) return;
    const t = Date.now(), apres = f(avant, t);
    setMaintenant(t);
    if (apres === avant) return;
    ref.current = apres;
    setD(apres);
    // Les écritures se suivent dans l'ordre : la dernière gagne toujours.
    file.current = file.current.then(() => Detection.ecrireDonnees(JSON.stringify(apres))).catch(() => {});
    programmer(apres, t);
  }, []);

  const situer = useCallback((sens: 'debut' | 'fin') => {
    const j = ref.current && courante(ref.current, Date.now());
    if (!j || !j[sens] || j[sens]!.position) return;
    const { jour } = j, heure = j[sens]!.heure;
    chercherPosition().then((p) => changer((x) =>
      // Entre-temps, un Stop a pu être annulé : cette position n'est plus la sienne.
      x.journees[jour]?.[sens]?.heure === heure ? ranger(x, jour, sens, p) : x));
  }, [changer]);

  useEffect(() => {
    Detection.lireDonnees().then((texte) => {
      const lu = lire(texte);
      if (!lu) return setIllisible(texte);
      ref.current = lu;
      setD(lu);
      programmer(lu, Date.now());
    }).catch((e) => setIllisible(String(e)));
    const tic = setInterval(() => setMaintenant(Date.now()), 5000);
    const a = AppState.addEventListener('change', (s) => { if (s === 'active') setMaintenant(Date.now()); });
    return () => { clearInterval(tic); a.remove(); };
  }, []);

  return {
    d, illisible, maintenant, changer,
    start: (source = 'main', heure) => {
      const neuf = ref.current && etat(ref.current, Date.now()) === 'arret';
      changer((x, t) => start(x, t, source, heure ?? t));
      if (neuf) situer('debut');
    },
    stop: (source = 'main', heure) => { changer((x, t) => stop(x, t, source, heure ?? t)); situer('fin'); },
    pause: () => changer((x, t) => pause(x, t)),
    reprendre: () => changer((x, t) => reprendre(x, t)),
    prolonger: () => changer((x, t) => prolonger(x, t)),
  };
}

