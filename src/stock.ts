// Les heures en mémoire et sur le disque. Un seul exemplaire, partagé par les écrans
// et par l'automatique quand le téléphone réveille l'app sans l'afficher.
import Detection from '../modules/detection-trajet';
import { Donnees, lire } from './coeur';
import { programmer } from './rappels';

let actuel: Donnees | undefined;
let illisible: string | undefined;
let chargement: Promise<void> | undefined;
let file: Promise<unknown> = Promise.resolve();
const abonnes = new Set<() => void>();

export const lu = () => ({ d: actuel, illisible });
export function abonner(f: () => void) { abonnes.add(f); return () => { abonnes.delete(f); }; }

export function charger(): Promise<void> {
  return (chargement ??= Detection.lireDonnees().then((texte) => {
    actuel = lire(texte);
    // Un fichier illisible n'est jamais écrasé.
    if (!actuel) illisible = texte;
    else programmer(actuel, Date.now());
  }).catch((e) => { illisible = String(e); }).then(() => abonnes.forEach((f) => f())));
}

export function changer(f: (d: Donnees, t: number) => Donnees): Donnees | undefined {
  if (!actuel) return undefined;
  const avant = actuel, t = Date.now(), apres = f(avant, t);
  if (apres === avant) return avant;
  actuel = apres;
  // Les écritures se suivent dans l'ordre : la dernière gagne toujours.
  file = file.then(() => Detection.ecrireDonnees(JSON.stringify(apres))).catch(() => {});
  programmer(apres, t);
  abonnes.forEach((g) => g());
  return apres;
}
/** Attendu par l'automatique : le téléphone rendort l'app dès que la tâche est finie. */
export const ecrit = () => file;
