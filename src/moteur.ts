// Règle : « tu arrives et tu restes ». On ne décide jamais sur un simple arrêt :
// on attend d'être sûr, puis on retient la vraie heure, après coup.
import type { Evenement, Mouvement } from '../modules/detection-trajet/src/types';

export const MIN = 60_000;

export type Reglages = {
  /** Minutes depuis minuit. */
  debutPrevu: number;
  finPrevue: number;
  /** En dessous, un arrêt ne compte pas (école, boulangerie, arrêt de bus). */
  resteMin: number;
};
export const REGLAGES: Reglages = { debutPrevu: 8 * 60, finPrevue: 17 * 60, resteMin: 15 };

export type Trajet = { debut: number; fin: number; enCours: boolean };
export type Source = 'visite' | 'zone' | 'trajet';
export type Mesure = {
  source: Source;
  heure: number;
  /** Moment où le téléphone a prévenu l'app. Absent pour un trajet lu après coup. */
  recu?: number;
};
export type Journee = {
  arrivees: Mesure[];
  departs: Mesure[];
  temoinArrivee?: number;
  temoinDepart?: number;
  /** Ce que l'app écrirait toute seule. */
  arrivee?: Mesure;
  depart?: Mesure;
};

export function lireJournal(texte: string): Evenement[] {
  const sortie: Evenement[] = [];
  for (const ligne of texte.split('\n')) {
    if (!ligne.trim()) continue;
    try { sortie.push(JSON.parse(ligne)); } catch { /* ligne coupée : on l'ignore */ }
  }
  sortie.sort((a, b) => a.heure - b.heure || a.recu - b.recu);
  // Android renvoie parfois deux fois le même mouvement : on garde le premier reçu.
  return sortie.filter((e, i) => e.type !== 'mouvement' || !sortie.some((x, j) =>
    j !== i && x.type === 'mouvement' && x.mode === e.mode && Math.abs(x.heure - e.heure) < 2000
    && (x.recu < e.recu || (x.recu === e.recu && j < i))));
}

export const mouvementsDuJournal = (evts: Evenement[]): Mouvement[] =>
  evts.filter((e) => e.type === 'mouvement' && e.mode).map((e) => ({ debut: e.heure, mode: e.mode! }));

/**
 * Regroupe voiture, vélo et marche en trajets. Une pause de moins de `resteMin`
 * (feu, attente du bus, changement de train) ne coupe pas le trajet.
 * Marcher seul, dans un atelier par exemple, n'est jamais un trajet.
 */
export function trajets(mouvements: Mouvement[], maintenant: number, resteMin: number): Trajet[] {
  const m = [...mouvements].sort((a, b) => a.debut - b.debut);
  const morceaux: { debut: number; fin: number; roule: boolean }[] = [];
  m.forEach((x, i) => {
    const fin = m[i + 1]?.debut ?? maintenant;
    const roule = x.mode === 'vehicule' || x.mode === 'velo';
    // Moins d'une minute de voiture ou de vélo : erreur du capteur.
    if (roule && fin - x.debut < MIN) return;
    if (!roule && x.mode !== 'marche') return;
    const d = morceaux[morceaux.length - 1];
    if (d && d.roule === roule && x.debut - d.fin < MIN) d.fin = fin;
    else morceaux.push({ debut: x.debut, fin, roule });
  });

  const sortie: Trajet[] = [];
  let i = 0;
  while (i < morceaux.length) {
    if (!morceaux[i].roule) { i++; continue; }
    const debut = morceaux[i].debut;
    let fin = morceaux[i].fin;
    let j = i + 1;
    for (; j < morceaux.length; j++) {
      const x = morceaux[j];
      if (x.roule) {
        if (x.debut - fin >= resteMin * MIN) break;
        fin = x.fin;
      } else if (x.debut - fin <= 3 * MIN && x.fin - x.debut <= 25 * MIN && morceaux[j - 1].roule) {
        // La marche juste après le bus ou le parking fait partie du trajet.
        fin = x.fin;
      }
    }
    sortie.push({ debut, fin, enCours: maintenant - fin < resteMin * MIN });
    i = j;
  }
  return sortie;
}

const minuit = (jour: number) => new Date(jour).setHours(0, 0, 0, 0);
const heureDuJour = (jour: number, minutes: number) =>
  new Date(jour).setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);

export function analyser(
  jour: number, evts: Evenement[], mouvements: Mouvement[], r: Reglages, maintenant: number,
): Journee {
  const debutJour = minuit(jour);
  const finJour = new Date(debutJour).setHours(24, 0, 0, 0);
  const duJour = <T,>(liste: T[], h: (x: T) => number) => liste.filter((x) => h(x) >= debutJour && h(x) < finJour);
  const e = duJour(evts, (x) => x.heure);
  const limite = Math.min(finJour, maintenant);
  const tj = trajets(duJour(mouvements, (x) => x.debut), limite, r.resteMin);

  // Fenêtres larges : de 3 h avant à 4 h après l'heure prévue.
  const debutPrevu = heureDuJour(jour, r.debutPrevu);
  const finPrevue = heureDuJour(jour, r.finPrevue);
  const matin = (h: number) => h >= debutPrevu - 180 * MIN && h <= Math.min(debutPrevu + 240 * MIN, finPrevue);
  // On part rarement plus d'une heure avant la fin prévue ; sinon, c'est une course.
  const soir = (h: number) => h >= finPrevue - 60 * MIN;

  const maison = (h: number) =>
    e.some((x) => x.lieu === 'maison' && (x.type === 'visite_arrivee' || x.type === 'zone_entree')
      && Math.abs(x.heure - h) <= 10 * MIN);

  const reste = (h: number, sorties: number[]) => {
    const suivante = sorties.find((s) => s > h);
    return (suivante ?? limite) - h >= r.resteMin * MIN;
  };

  const visites = e.filter((x) => x.type.startsWith('visite') && x.lieu !== 'maison');
  const zones = e.filter((x) => x.type.startsWith('zone') && x.lieu === 'travail');
  const mesure = (source: Source) => (x: Evenement): Mesure => ({ source, heure: x.heure, recu: x.recu });
  const departsVisite = visites.filter((x) => x.type === 'visite_depart');
  const sortiesZone = zones.filter((x) => x.type === 'zone_sortie');

  const premiere = <T,>(l: T[]) => l.slice(0, 1);
  const arrivees: Mesure[] = [
    ...premiere(visites.filter((x) => x.type === 'visite_arrivee' && matin(x.heure)
      && reste(x.heure, departsVisite.map((d) => d.heure)))).map(mesure('visite')),
    ...premiere(zones.filter((x) => x.type === 'zone_entree' && matin(x.heure)
      && reste(x.heure, sortiesZone.map((d) => d.heure)))).map(mesure('zone')),
    ...premiere(tj.filter((t) => !t.enCours && matin(t.fin) && !maison(t.fin)))
      .map((t): Mesure => ({ source: 'trajet', heure: t.fin })),
  ];

  // Un départ ne compte que si on ne revient pas dans le quart d'heure.
  const sansRetour = (h: number, entrees: number[]) => !entrees.some((x) => x > h && x - h < r.resteMin * MIN);
  const departs: Mesure[] = [
    ...premiere(departsVisite.filter((x) => soir(x.heure))).map(mesure('visite')),
    ...premiere(sortiesZone.filter((x) => soir(x.heure)
      && sansRetour(x.heure, zones.filter((z) => z.type === 'zone_entree').map((z) => z.heure)))).map(mesure('zone')),
    ...premiere(tj.filter((t) => soir(t.debut))).map((t): Mesure => ({ source: 'trajet', heure: t.debut })),
  ];

  // Lieu connu d'abord, puis fin de trajet, puis visite (la plus lente et la moins sûre).
  const choisir = (l: Mesure[]) =>
    l.find((m) => m.source === 'zone') ?? l.find((m) => m.source === 'trajet') ?? l[0];

  return {
    arrivees, departs,
    temoinArrivee: e.find((x) => x.type === 'temoin_arrivee')?.heure,
    temoinDepart: [...e].reverse().find((x) => x.type === 'temoin_depart')?.heure,
    arrivee: choisir(arrivees), depart: choisir(departs),
  };
}

/** Fichier pour un tableur : une ligne par événement, sans aucune position GPS. */
export function versCsv(evts: Evenement[], mouvements: Mouvement[]): string {
  const h = (t: number) => new Date(t).toLocaleString('fr-FR').replace(',', '');
  const lignes = [
    ...evts.map((e) => ({
      t: e.heure,
      l: [h(e.heure), h(e.recu), Math.round((e.recu - e.heure) / MIN), e.type, e.lieu ?? '', e.distance ?? '',
        e.mode ?? '', e.batterie ?? '', e.etat ?? '', e.detail ?? ''],
    })),
    ...mouvements.map((m) => ({ t: m.debut, l: [h(m.debut), '', '', 'mouvement', '', '', m.mode, '', '', ''] })),
  ].sort((a, b) => a.t - b.t);
  const cellule = (v: string | number) => {
    const s = String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const entete = 'heure;recu;retard_min;type;lieu;distance_m;mode;batterie;etat;detail';
  return '\uFEFF' + [entete, ...lignes.map((x) => x.l.map(cellule).join(';'))].join('\r\n');
}
