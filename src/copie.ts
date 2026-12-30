// Copie automatique des heures dans le fichier que la personne a choisi sur son cloud.
import Detection from '../modules/detection-trajet';
import type { Donnees } from './coeur';

export type EtatCopie = { active: boolean; heure?: number; erreur?: boolean };
let etat: EtatCopie = { active: false };
let attente: ReturnType<typeof setTimeout> | undefined, dernier = '', file: Promise<unknown> = Promise.resolve();
const abonnes = new Set<() => void>();
const poser = (x: EtatCopie) => { etat = x; abonnes.forEach((f) => f()); };

export const etatCopie = () => etat;
export function suivreCopie(f: () => void) { abonnes.add(f); return () => { abonnes.delete(f); }; }

/** `presence` et le mode de test ne concernent que ce téléphone. */
const texte = ({ presence, demande, testGratuit, ...d }: Donnees) => JSON.stringify(d);

const ecrire = (d: Donnees) => {
  file = file.then(async () => {
    if (!(await Detection.sauvegardeActive())) { if (etat.active) poser({ active: false }); return; }
    const t = texte(d);
    if (t === dernier && !etat.erreur) return;
    try { await Detection.sauvegarder(t); dernier = t; poser({ active: true, heure: Date.now() }); }
    catch { poser({ active: true, heure: etat.heure, erreur: true }); }
  }).catch(() => {});
  return file;
};
/** Regroupe les changements rapprochés. Un oubli est rattrapé à la prochaine ouverture. */
export function copier(d: Donnees) {
  clearTimeout(attente);
  attente = setTimeout(() => { ecrire(d); }, 2000);
}
/** Faux si la personne a annulé. */
export async function activerCopie(d: Donnees) {
  const t = texte(d);
  if (!(await Detection.choisirSauvegarde('Autobadge-sauvegarde.json', t))) return false;
  dernier = t;
  poser({ active: true, heure: Date.now() });
  return true;
}
export async function arreterCopie() { await Detection.arreterSauvegarde(); dernier = ''; poser({ active: false }); }
export const reessayer = ecrire;
