import { NativeModule, requireNativeModule } from 'expo';

import { Etat, EvenementsModule, Mouvement } from './types';

declare class DetectionTrajetModule extends NativeModule<EvenementsModule> {
  etat(): Promise<Etat>;
  /** iPhone : ouvre les demandes d'Apple. Android : les demandes passent par PermissionsAndroid. */
  demanderPosition(): Promise<void>;
  demanderMouvement(): Promise<void>;
  demanderNotifications(): Promise<void>;
  activer(): Promise<void>;
  desactiver(): Promise<void>;
  /** Enregistre la position actuelle, sur le téléphone uniquement. */
  enregistrerLieu(nom: 'travail' | 'maison'): Promise<boolean>;
  /** Vraie position au moment de l'appel, ou null si refusée ou introuvable. */
  position(): Promise<{ lat: number; lon: number; precision: number; heure: number } | null>;
  /** Les heures, dans un fichier écrit d'un seul coup. */
  lireDonnees(): Promise<string>;
  ecrireDonnees(json: string): Promise<void>;
  /** Ce que le widget affiche, voir `instantane` dans coeur.ts. */
  ecrireWidget(json: string): Promise<void>;
  /** Appuis faits sur le widget, une ligne JSON chacun. */
  lireActions(): Promise<string>;
  retirerActions(n: number): Promise<void>;
  /** Fait choisir un emplacement (Drive, iCloud…), y écrit une première fois. Faux si annulé. */
  choisirSauvegarde(nom: string, contenu: string): Promise<boolean>;
  sauvegardeActive(): Promise<boolean>;
  sauvegarder(json: string): Promise<void>;
  arreterSauvegarde(): Promise<void>;
  temoin(sens: 'arrivee' | 'depart'): Promise<void>;
  /** Journal brut : une ligne JSON par événement. */
  lireJournal(): Promise<string>;
  effacerJournal(): Promise<void>;
  mouvements(depuis: number): Promise<Mouvement[]>;
  lireReglages(): Promise<string>;
  ecrireReglages(json: string): Promise<void>;
  /** Écrit un fichier temporaire et ouvre la feuille de partage du téléphone. */
  partager(nom: string, contenu: string): Promise<void>;
}

export default requireNativeModule<DetectionTrajetModule>('DetectionTrajet');
