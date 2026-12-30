export type Lieu = 'travail' | 'maison' | 'autre' | 'inconnu';

export type TypeEvenement =
  | 'visite_arrivee' | 'visite_depart'   // iPhone : « tu es resté quelque part »
  | 'zone_entree' | 'zone_sortie'        // cercle autour d'un lieu enregistré
  | 'deplacement'                        // iPhone : gros changement de position
  | 'mouvement'                          // Android : début d'une activité (voiture, marche…)
  | 'temoin_arrivee' | 'temoin_depart'   // bouton appuyé par le testeur : l'heure vraie
  | 'lancement' | 'reglage' | 'erreur';

export type Mode = 'vehicule' | 'velo' | 'marche' | 'immobile' | 'inconnu';

/** Aucune coordonnée GPS ici : seulement le nom du lieu et une distance. */
export type Evenement = {
  type: TypeEvenement;
  /** Quand ça s'est vraiment passé (ms). */
  heure: number;
  /** Quand le téléphone a réveillé l'app (ms). */
  recu: number;
  lieu?: Lieu;
  /** Distance au lieu de travail, en mètres arrondis à 50. */
  distance?: number;
  mode?: Mode;
  /** De 0 à 100. */
  batterie?: number;
  etat?: 'ouverte' | 'arriere_plan' | 'relancee';
  detail?: string;
};

export type Mouvement = { debut: number; mode: Mode };

export type Etat = {
  active: boolean;
  position: 'toujours' | 'pendant' | 'refusee' | 'a_demander';
  positionPrecise: boolean;
  mouvement: 'ok' | 'refusee' | 'a_demander' | 'absent';
  notifications: 'ok' | 'refusee' | 'a_demander';
  travail: boolean;
  maison: boolean;
  batterie: number;
};

export type EvenementsModule = { onEvenement: () => void };
