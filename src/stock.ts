// Les heures en mémoire et sur le disque. Un seul exemplaire, partagé par les écrans
// et par l'automatique quand le téléphone réveille l'app sans l'afficher.
import Detection from '../modules/detection-trajet';
import { absorber as rejouer, Donnees, instantane, lire } from './coeur';
import { programmer } from './rappels';
import { copier } from './copie';

let actuel: Donnees | undefined;
let illisible: string | undefined;
let chargement: Promise<void> | undefined;
let file: Promise<unknown> = Promise.resolve();
let ecritureOk = true;
const abonnes = new Set<() => void>();

export const lu = () => ({ d: actuel, illisible });
export function abonner(f: () => void) { abonnes.add(f); return () => { abonnes.delete(f); }; }

export function charger(): Promise<void> {
  return (chargement ??= Detection.lireDonnees().then((texte) => {
    actuel = lire(texte);
    // Un fichier illisible n'est jamais écrasé.
    if (!actuel) illisible = texte;
    else { programmer(actuel, Date.now()); montrer(actuel); copier(actuel); }
  }).catch((e) => { illisible = String(e); }).then(absorber).then(() => abonnes.forEach((f) => f())));
}

const montrer = (d: Donnees) => { Detection.ecrireWidget(JSON.stringify(instantane(d, Date.now()))).catch(() => {}); };

let absorption: Promise<void> = Promise.resolve();
/** Reprend les appuis faits sur le widget. Ils ne sont effacés qu'une fois les heures écrites. */
export function absorber(): Promise<void> {
  return (absorption = absorption.then(async () => {
    if (!actuel) return;
    const lignes = (await Detection.lireActions()).split('\n').filter((l) => l.trim());
    if (!lignes.length) return;
    changer((d) => rejouer(d, lignes));
    await file;
    if (ecritureOk) await Detection.retirerActions(lignes.length);
  }).catch(() => {}));
}

export function changer(f: (d: Donnees, t: number) => Donnees): Donnees | undefined {
  if (!actuel) return undefined;
  const avant = actuel, t = Date.now(), apres = f(avant, t);
  if (apres === avant) return avant;
  actuel = apres;
  // Les écritures se suivent dans l'ordre : la dernière gagne toujours.
  file = file.then(() => Detection.ecrireDonnees(JSON.stringify(apres))).then(() => { ecritureOk = true; }, () => { ecritureOk = false; });
  montrer(apres);
  copier(apres);
  programmer(apres, t);
  abonnes.forEach((g) => g());
  return apres;
}
/** Attendu par l'automatique : le téléphone rendort l'app dès que la tâche est finie. */
export const ecrit = () => file;
