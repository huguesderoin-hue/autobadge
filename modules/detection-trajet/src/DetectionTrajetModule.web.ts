import type { Etat, Evenement, Mouvement } from './types';

// Aperçu dans un navigateur : données inventées, rien n'est détecté.
const t = (h: number, m: number) => new Date().setHours(h, m, 0, 0);
const journal: Evenement[] = [
  { type: 'zone_sortie', heure: t(7, 34), recu: t(7, 36), lieu: 'maison', batterie: 91, etat: 'relancee' },
  { type: 'zone_entree', heure: t(8, 1), recu: t(8, 1), lieu: 'travail', distance: 100, batterie: 90, etat: 'arriere_plan' },
  { type: 'temoin_arrivee', heure: t(8, 2), recu: t(8, 2), batterie: 90, etat: 'ouverte' },
  { type: 'visite_arrivee', heure: t(8, 3), recu: t(8, 11), lieu: 'travail', distance: 0, batterie: 89, etat: 'arriere_plan' },
  { type: 'temoin_depart', heure: t(17, 31), recu: t(17, 31), batterie: 62, etat: 'ouverte' },
  { type: 'zone_sortie', heure: t(17, 35), recu: t(17, 35), lieu: 'travail', distance: 250, batterie: 62, etat: 'relancee' },
  { type: 'visite_depart', heure: t(17, 32), recu: t(17, 41), lieu: 'travail', distance: 0, batterie: 61, etat: 'arriere_plan' },
];
const mouvements: Mouvement[] = [
  { debut: t(7, 32), mode: 'vehicule' }, { debut: t(8, 0), mode: 'marche' }, { debut: t(8, 2), mode: 'immobile' },
  { debut: t(17, 33), mode: 'vehicule' }, { debut: t(17, 58), mode: 'immobile' },
];
const etat: Etat = {
  active: true, position: 'toujours', positionPrecise: true, mouvement: 'ok', notifications: 'ok',
  travail: true, maison: false, batterie: 61,
};
let sauvegarde = false;
const rien = async () => {};

export default {
  etat: async () => etat,
  demanderPosition: rien, demanderMouvement: rien, demanderNotifications: rien,
  activer: async () => { etat.active = true; }, desactiver: async () => { etat.active = false; },
  enregistrerLieu: async (nom: 'travail' | 'maison') => { etat[nom] = true; return true; },
  position: async () => { await new Promise((r) => setTimeout(r, 300)); return { lat: 49.2757, lon: -0.259, precision: 12, heure: Date.now() }; },
  lireDonnees: async () => (globalThis as any).DONNEES ?? '', ecrireDonnees: async (x: string) => { (globalThis as any).DONNEES = x; },
  ecrireWidget: rien, lireActions: async () => '', retirerActions: rien,
  choisirSauvegarde: async () => (sauvegarde = true), sauvegardeActive: async () => sauvegarde,
  sauvegarder: async (x: string) => { (globalThis as any).COPIE = x; }, arreterSauvegarde: async () => { sauvegarde = false; },
  temoin: rien,
  lireJournal: async () => journal.map((e) => JSON.stringify(e)).join('\n'),
  effacerJournal: rien,
  mouvements: async () => mouvements,
  lireReglages: async () => '', ecrireReglages: rien, partager: rien,
  addListener: (_: string, __: () => void) => ({ remove() {} }),
};
