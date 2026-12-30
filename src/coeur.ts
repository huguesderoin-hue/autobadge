// Le cœur d'Autobadge : une seule façon de démarrer, mettre en pause et arrêter,
// utilisée par l'écran, le widget et la détection automatique.
export const MIN = 60_000;

export type Position = { lat: number; lon: number; precision: number; heure: number };
export type Source = 'main' | 'widget' | 'auto' | 'rattrape';
export type Borne = {
  heure: number;
  source: Source;
  /** Nom du lieu enregistré à moins de 150 m de la position. */
  lieu?: string;
  /** `null` : le téléphone n'a pas trouvé la position. Absent : pas encore cherchée. */
  position?: Position | null;
  /** Heure d'avant la première correction. Sa présence veut dire « modifiée ». */
  origine?: number;
};
export type Pause = { debut: number; fin?: number; payee: boolean };
export type Journee = { jour: string; debut: Borne; fin?: Borne; pauses: Pause[]; /** Horaire du jour au moment du Start : changer ses réglages ne réécrit pas le passé. */ horaire?: Horaire | null; /** Pause prévue pas prise : rien n'est déduit. */ sansPause?: boolean; /** Sortie du lieu avant l'heure du départ : repas, course, ou vrai départ. */ sortie?: { heure: number; position?: Position | null } };
export type Absence = 'conge' | 'off';
/** Minutes depuis minuit. Une fin avant le début = équipe de nuit. */
/** `due` : durée due, seulement si elle diffère de fin - début - pause. */
export type Horaire = { debut: number; fin: number; pauseA: number; pause: number; due?: number };
/** Matin, après-midi, nuit, repos. */
export type Poste = 'M' | 'A' | 'N' | 'R';
export type Equipes = {
  actif: boolean;
  modele: Modele;
  /** Premier jour du cycle. */
  ancre: string;
  postes: Record<'M' | 'A' | 'N', Horaire>;
  /** Jours changés à la main : échange, remplacement. */
  exceptions: Record<string, Poste>;
};
export type Modele = '2x8' | '3x8' | '3x8r' | '5x8';
const S = (p: Poste): Poste[] => [p, p, p, p, p, 'R', 'R'];
export const CYCLES: Record<Modele, Poste[]> = {
  '2x8': [...S('M'), ...S('A')],
  '3x8': [...S('M'), ...S('A'), ...S('N')],
  '3x8r': [...S('N'), ...S('A'), ...S('M')],
  '5x8': ['M', 'M', 'A', 'A', 'N', 'N', 'R', 'R', 'R', 'R'],
};
/** `horsTravail` : la maison, par exemple. L'automatique l'ignore. */
export type Lieu = { nom: string; lat: number; lon: number; horsTravail?: boolean };
export type Reglages = {
  /** 1 = lundi … 7 = dimanche. Absent = non travaillé. */
  horaires: Partial<Record<number, Horaire>>;
  equipes: Equipes;
  /** Jours fériés travaillés, par date. */
  feriesTravailles: string[];
  lieux: Lieu[];
  /** Plage de l'automatique autour des heures prévues, en minutes. */
  auto: { actif: boolean; avant: number; apres: number; departAvant: number };
};
export type Donnees = {
  version: 1;
  journees: Record<string, Journee>;
  absences: Record<string, Absence>;
  reglages: Reglages;
  /** Dernier état connu de la zone de travail. Sert à ignorer les événements répétés. */
  presence?: { lieu: string; dedans: boolean; heure: number };
  /** Jour où l'app a déjà demandé « Tu as commencé ? » : elle ne le redemande pas. */
  demande?: string;
  /** Version de test : voir l'app comme un compte gratuit. */
  testGratuit?: boolean;
};
export type Etat = 'arret' | 'marche' | 'pause' | 'fini';

const TYPE: Horaire = { debut: 510, fin: 1020, pauseA: 750, pause: 60 };
export const REGLAGES: Reglages = {
  horaires: { 1: TYPE, 2: TYPE, 3: TYPE, 4: TYPE, 5: TYPE },
  equipes: {
    actif: false, modele: '3x8', ancre: '2027-01-04', exceptions: {},
    postes: { M: { debut: 300, fin: 780, pauseA: 540, pause: 0 }, A: { debut: 780, fin: 1260, pauseA: 1020, pause: 0 }, N: { debut: 1260, fin: 300, pauseA: 60, pause: 0 } },
  },
  feriesTravailles: [], lieux: [],
  auto: { actif: false, avant: 60, apres: 90, departAvant: 60 },
};
export const vide = (): Donnees => ({ version: 1, journees: {}, absences: {}, reglages: REGLAGES });

// --- Dates, toujours à l'heure du téléphone ---

const p2 = (n: number) => String(n).padStart(2, '0');
export const cleJour = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};
/** Passe par setHours : juste aussi les jours de changement d'heure. */
export const instant = (jour: string, minutes: number) => {
  const [a, m, j] = jour.split('-').map(Number);
  return new Date(a, m - 1, j, Math.floor(minutes / 60), minutes % 60).getTime();
};
export const jourPlus = (jour: string, n: number) => {
  const [a, m, j] = jour.split('-').map(Number);
  return cleJour(new Date(a, m - 1, j + n, 12).getTime());
};
export const numJour = (jour: string) => new Date(instant(jour, 720)).getDay() || 7;
export const lundi = (jour: string) => jourPlus(jour, 1 - numJour(jour));

export function ferie(jour: string): string | undefined {
  const a = Number(jour.slice(0, 4));
  const fixes: Record<string, string> = {
    '01-01': 'Jour de l’an', '05-01': 'Fête du Travail', '05-08': 'Victoire 1945', '07-14': 'Fête nationale',
    '08-15': 'Assomption', '11-01': 'Toussaint', '11-11': 'Armistice', '12-25': 'Noël',
  };
  const fixe = fixes[jour.slice(5)];
  if (fixe) return fixe;
  // Pâques, méthode de Meeus.
  const b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4;
  const g = Math.floor((8 * c + 13) / 25), h = (19 * b + c - e - g + 15) % 30;
  const i = Math.floor(d / 4), k = d % 4, l = (32 + 2 * f + 2 * i - h - k) % 7;
  const m = Math.floor((b + 11 * h + 19 * l) / 433);
  const mois = Math.floor((h + l - 7 * m + 90) / 25), quant = (h + l - 7 * m + 33 * mois + 19) % 32;
  const paques = `${a}-${p2(mois)}-${p2(quant)}`;
  if (jour === jourPlus(paques, 1)) return 'Lundi de Pâques';
  if (jour === jourPlus(paques, 39)) return 'Ascension';
  if (jour === jourPlus(paques, 50)) return 'Lundi de Pentecôte';
  return undefined;
}

// --- État ---

/** La journée ouverte, même commencée la veille (équipe de nuit), sinon celle du jour. */
export function courante(d: Donnees, t: number): Journee | undefined {
  const ouverte = Object.values(d.journees).filter((j) => !j.fin).sort((a, b) => b.debut.heure - a.debut.heure)[0];
  return ouverte ?? d.journees[cleJour(t)];
}
export function etat(d: Donnees, t: number): Etat {
  const j = courante(d, t);
  if (!j) return 'arret';
  if (j.fin) return 'fini';
  return enPause(j, d.reglages, t) ? 'pause' : 'marche';
}

/** La pause du midi prévue, si rien ne dit que la personne l'a prise autrement ou refusée. */
export function repasPrevu(j: Journee, r: Reglages): [number, number] | undefined {
  const h = horaireDe(j, r);
  if (!h?.pause || j.sansPause) return undefined;
  const [a, b] = fenetrePause(j.jour, h);
  // Arrivé pendant le repas : la personne vient de dire qu'elle travaille.
  if (j.debut.heure >= a) return undefined;
  const reglee = j.pauses.some((p) => !p.payee && (
    (p.debut <= b && (p.fin ?? Infinity) >= a)
    // Repas pris en avance : au moins la moitié de la durée, dans les deux heures d'avant.
    || (p.debut < a && p.debut >= a - 120 * MIN && (p.fin ?? Infinity) - p.debut >= (h.pause / 2) * MIN)));
  return reglee ? undefined : [a, b];
}
/** La pause en cours : notée par la personne, ou celle du midi qui se lance toute seule. */
export function enPause(j: Journee, r: Reglages, t: number): { debut: number; reprise?: number } | undefined {
  if (j.fin) return undefined;
  const p = j.pauses.find((x) => !x.fin);
  if (p) return { debut: p.debut };
  const m = repasPrevu(j, r);
  return m && t >= m[0] && t < m[1] ? { debut: m[0], reprise: m[1] } : undefined;
}
/** Le repas passé devient une pause notée, pour qu'une nouvelle action ne l'efface pas. */
function figer(j: Journee, r: Reglages, t: number): Pause[] {
  const m = repasPrevu(j, r);
  if (!m || t < m[0]) return j.pauses;
  return [...j.pauses, { debut: m[0], fin: Math.min(m[1], t), payee: false }].sort((p, q) => p.debut - q.debut);
}

// --- Actions : chacune rend de nouvelles données, ou les mêmes si elle n'a pas de sens ---

const poser = (d: Donnees, j: Journee): Donnees => ({ ...d, journees: { ...d.journees, [j.jour]: j } });
/** Un Stop annulé dans les 5 minutes est une erreur : aucune coupure n'est comptée. */
const ERREUR = 5 * MIN;

export function start(d: Donnees, t: number, source: Source = 'main', heure = t): Donnees {
  const e = etat(d, t);
  if (e === 'pause') return reprendre(d, t);
  if (e === 'marche') return d;
  if (e === 'fini') {
    // Un Stop appuyé puis une détection : la personne a décidé, l'automatique se tait.
    if (source === 'auto') return d;
    const j = courante(d, t)!;
    const { fin, ...reste } = j;
    const pauses = t - fin!.heure <= ERREUR ? j.pauses
      : [...figer(j, d.reglages, fin!.heure), { debut: fin!.heure, fin: t, payee: false }];
    return poser(d, { ...reste, pauses });
  }
  const jour = cleJour(heure);
  if (source === 'auto' && d.absences[jour]) return d;
  const debut: Borne = { heure, source: heure === t || source === 'auto' ? source : 'rattrape' };
  const { [jour]: _, ...absences } = d.absences;
  return poser({ ...d, absences }, { jour, horaire: horaire(d.reglages, jour) ?? null, debut, pauses: [] });
}

export function pause(d: Donnees, t: number, payee = false): Donnees {
  if (etat(d, t) !== 'marche') return d;
  const j = courante(d, t)!;
  return poser(d, { ...j, pauses: [...figer(j, d.reglages, t), { debut: t, payee }] });
}

export function reprendre(d: Donnees, t: number): Donnees {
  if (etat(d, t) !== 'pause') return d;
  const j = courante(d, t)!;
  // Pendant la pause du midi automatique, elle s'arrête ici et ne revient pas.
  const pauses = j.pauses.some((p) => !p.fin) ? j.pauses : figer(j, d.reglages, t);
  return poser(d, { ...j, pauses: pauses.map((p) => (p.fin ? p : { ...p, fin: t })) });
}

/** Garde la pause du midi ouverte après l'heure prévue, jusqu'à « Reprendre ». */
export function prolonger(d: Donnees, t: number): Donnees {
  const j = courante(d, t), p = j && enPause(j, d.reglages, t);
  if (!j || !p?.reprise) return d;
  return poser(d, { ...j, pauses: [...j.pauses, { debut: p.debut, payee: false }] });
}

export function stop(d: Donnees, t: number, source: Source = 'main', heure = t): Donnees {
  const e = etat(d, t);
  if (e !== 'marche' && e !== 'pause') return d;
  const j = courante(d, t)!;
  const h = Math.max(heure, j.debut.heure);
  const pauses = j.pauses.filter((p) => p.debut < h).map((p) => ({ ...p, fin: Math.min(p.fin ?? h, h) }));
  return poser(d, { ...j, pauses, fin: { heure: h, source: heure === t || source === 'auto' ? source : 'rattrape' } });
}

/** La position arrive quelques secondes après l'appui : on la range sans toucher à l'heure. */
export function ranger(d: Donnees, jour: string, sens: 'debut' | 'fin', position: Position | null): Donnees {
  const j = d.journees[jour];
  const b = j?.[sens];
  if (!j || !b || b.position) return d;
  const lieu = position ? nommer(d.reglages.lieux, position) : undefined;
  return poser(d, { ...j, [sens]: { ...b, position, ...(lieu && { lieu }) } });
}
export function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const k = Math.PI / 180, x = (b.lon - a.lon) * k * Math.cos(((a.lat + b.lat) / 2) * k), y = (b.lat - a.lat) * k;
  return Math.hypot(x, y) * 6371000;
}
const nommer = (l: Lieu[], p: Position) =>
  l.map((x) => ({ nom: x.nom, m: metres(x, p) })).filter((x) => x.m <= 150).sort((a, b) => a.m - b.m)[0]?.nom;

/** Corrige une heure et garde celle d'origine. Refuse un résultat impossible. */
export function corriger(d: Donnees, jour: string, sens: 'debut' | 'fin', heure: number, t: number): Donnees {
  const j = d.journees[jour];
  const b = j?.[sens];
  if (!j || !b || heure > t || heure === b.heure) return d;
  if (sens === 'debut' && heure >= (j.pauses[0]?.debut ?? j.fin?.heure ?? t)) return d;
  if (sens === 'fin' && heure <= (j.pauses[j.pauses.length - 1]?.fin ?? j.debut.heure)) return d;
  const origine = b.origine ?? b.heure;
  const { origine: _, ...base } = b;
  return poser(d, { ...j, [sens]: heure === origine ? { ...base, heure } : { ...base, heure, origine } });
}

/** Remplit après coup une journée oubliée. Aucune position : on ne l'invente pas. */
export function completer(d: Donnees, jour: string, t: number): Donnees {
  const hr = horaire(d.reglages, jour) ?? TYPE;
  const debut = instant(jour, hr.debut), fin = instant(jour, apres(hr.debut, hr.fin));
  if (d.journees[jour] || fin > t) return d;
  const borne = (heure: number): Borne => ({ heure, source: 'rattrape', position: null });
  return poser(absent(d, jour, undefined), { jour, horaire: horaire(d.reglages, jour) ?? null, debut: borne(debut), fin: borne(fin), pauses: [] });
}

// --- Automatique : arrivée et départ du lieu de travail ---

export type Effet = 'start' | 'stop' | 'annule' | 'deja';
/** Revenu dans les 20 minutes : ce n'était pas un départ. */
const RETOUR = 20 * MIN;

export function plage(r: Reglages, jour: string): { arrivee: [number, number]; depart: number } | undefined {
  const h = horaire(r, jour);
  if (!h) return undefined;
  const debut = instant(jour, h.debut), fin = instant(jour, apres(h.debut, h.fin));
  return { arrivee: [debut - r.auto.avant * MIN, debut + r.auto.apres * MIN], depart: fin - r.auto.departAvant * MIN };
}

/** Le téléphone entre dans un lieu de travail, ou en sort. */
export function zone(d: Donnees, lieu: string, dedans: boolean, t: number): { d: Donnees; effet?: Effet } {
  const avant = d.presence;
  // iPhone et Android répètent l'état à chaque inscription : seul un vrai changement compte.
  if (avant && avant.dedans === dedans && (avant.lieu === lieu || !dedans)) return { d };
  // Sortie d'un lieu alors qu'on est déjà dans un autre.
  if (avant?.dedans && !dedans && avant.lieu !== lieu) return { d };
  let x: Donnees = { ...d, presence: { lieu, dedans, heure: t } };
  if (!d.reglages.auto.actif) return { d: x };
  const j = courante(d, t);
  if (!avant) {
    // Premier état connu. Déjà au travail sans avoir démarré : l'heure d'arrivée est inconnue, on la demande.
    const jour = cleJour(t), p = plage(d.reglages, jour);
    if (!dedans || j || !p || !travaille(d, jour) || d.demande === jour) return { d: x };
    if (t < p.arrivee[0] || t > instant(jour, apres(horaire(d.reglages, jour)!.debut, horaire(d.reglages, jour)!.fin))) return { d: x };
    return { d: { ...x, demande: jour }, effet: 'deja' };
  }
  if (dedans) {
    if (j && !j.fin && j.sortie) { const { sortie, ...reste } = j; return { d: poser(x, reste) }; }
    if (j?.fin?.source === 'auto' && t - j.fin.heure <= RETOUR) { const { fin, ...reste } = j; return { d: poser(x, reste), effet: 'annule' }; }
    if (j) return { d: x };
    const jour = cleJour(t), p = plage(d.reglages, jour);
    if (!p || !travaille(d, jour) || t < p.arrivee[0] || t > p.arrivee[1]) return { d: x };
    x = start(x, t, 'auto');
    return { d: x, effet: 'start' };
  }
  if (!j || j.fin) return { d: x };
  // Sans horaire ce jour-là, on ne devine pas : la sortie est gardée pour la question du soir.
  const p = travaille(d, j.jour) ? plage(d.reglages, j.jour) : undefined;
  if (p && t >= p.depart) return { d: stop(x, t, 'auto'), effet: 'stop' };
  return { d: poser(x, { ...j, sortie: { heure: t } }) };
}

/** Sorti depuis plus de 90 minutes sans revenir : la personne est sans doute partie. */
export function departProbable(d: Donnees, t: number): number | undefined {
  const j = courante(d, t);
  return j && !j.fin && j.sortie && t - j.sortie.heure > 90 * MIN ? j.sortie.heure : undefined;
}
export function partirA(d: Donnees, t: number): Donnees {
  const j = courante(d, t);
  if (!j || j.fin || !j.sortie) return d;
  const { sortie } = j, x = stop(d, t, 'auto', sortie.heure);
  return sortie.position === undefined ? x : ranger(x, j.jour, 'fin', sortie.position);
}
export function rangerSortie(d: Donnees, jour: string, heure: number, position: Position | null): Donnees {
  const j = d.journees[jour];
  return j?.sortie?.heure === heure ? poser(d, { ...j, sortie: { heure, position } }) : d;
}

// --- Widget ---

/** Ce que le widget doit savoir pour avancer seul. Les heures sont en ms. */
export function instantane(d: Donnees, t: number) {
  const j = courante(d, t), r = d.reglages, jour = j?.jour ?? cleJour(t), hr = travaille(d, jour) ? horaire(r, jour) : undefined;
  const commun = { finJour: instant(jourPlus(cleJour(t), 1), 0), prevu: hr ? h(hr.debut) : '', finPrevue: hr ? h(hr.fin) : '', lieu: j?.debut.lieu ?? '' };
  const vide = { etat: 'arret' as Etat, base: 0, depuis: 0, debut: 0, pauseDepuis: 0, midi: null as [number, number] | null, reprise: 0 };
  if (!j) return { ...vide, ...commun };
  const fin = j.fin?.heure ?? t, p = j.fin ? undefined : j.pauses.find((x) => !x.fin), midi = repasPrevu(j, r);
  // Avant ou pendant le repas, le widget déduit la pause lui-même ; après, elle est déjà déduite ici.
  const devant = !j.fin && !p && midi && t < midi[1] ? midi : null;
  const jusque = devant ? Math.min(t, devant[0]) : fin;
  const notees = j.pauses.filter((x) => !x.payee).reduce((s, x) => s + Math.max(0, Math.min(x.fin ?? t, jusque) - x.debut), 0);
  const repas = midi && !devant ? Math.max(0, Math.min(midi[1], fin) - midi[0]) : 0;
  return {
    ...commun, ...vide, etat: (j.fin ? 'fini' : p ? 'pause' : 'marche') as Etat, base: Math.max(0, jusque - j.debut.heure - notees - repas),
    depuis: jusque, debut: j.debut.heure, pauseDepuis: p?.debut ?? 0, midi: p && midi && t < midi[0] ? midi : devant,
  };
}

/** Rejoue les appuis faits sur le widget pendant que l'app dormait. */
export function absorber(d: Donnees, lignes: string[]): Donnees {
  let x = d;
  for (const l of lignes) {
    try {
      const o = JSON.parse(l);
      if (typeof o.t !== 'number') continue;
      if (o.a === 'start') x = start(x, o.t, 'widget');
      else if (o.a === 'pause') x = pause(x, o.t);
      else if (o.a === 'reprendre') x = reprendre(x, o.t);
      else if (o.a === 'stop') x = stop(x, o.t, 'widget');
      else if (o.sens === 'debut' || o.sens === 'fin') {
        const j = Object.values(x.journees).find((y) => y[o.sens as 'debut' | 'fin']?.heure === o.t);
        if (j) x = ranger(x, j.jour, o.sens, o.p ?? null);
      }
    } catch { /* ligne coupée : on l'ignore */ }
  }
  return x;
}

export function absent(d: Donnees, jour: string, type: Absence | undefined): Donnees {
  const { [jour]: _, ...absences } = d.absences;
  return { ...d, absences: type ? { ...absences, [jour]: type } : absences };
}

// --- Calculs, en minutes entières ---

const apres = (debut: number, x: number) => (x > debut ? x : x + 1440);
const ecartJours = (a: string, b: string) => Math.round((instant(b, 720) - instant(a, 720)) / (1440 * MIN));
/** Le poste du jour, pour qui travaille en équipe. */
export function poste(r: Reglages, jour: string): Poste | undefined {
  const e = r.equipes;
  if (!e.actif) return undefined;
  const cycle = CYCLES[e.modele], n = cycle.length;
  return e.exceptions[jour] ?? cycle[((ecartJours(e.ancre, jour) % n) + n) % n];
}
export function horaire(r: Reglages, jour: string): Horaire | undefined {
  const p = poste(r, jour);
  if (!p) return r.horaires[numJour(jour)];
  return p === 'R' ? undefined : r.equipes.postes[p];
}
/** Horaire d'une journée badgée : celui du jour où elle a été faite. */
const horaireDe = (j: Journee, r: Reglages) => (j.horaire === undefined ? horaire(r, j.jour) : j.horaire ?? undefined);
export const dureeDue = (h: Horaire) => h.due ?? apres(h.debut, h.fin) - h.debut - h.pause;
export const fenetrePause = (jour: string, h: Horaire): [number, number] =>
  [instant(jour, apres(h.debut, h.pauseA)), instant(jour, apres(h.debut, h.pauseA) + h.pause)];

export type Compte = { travail: number; pauses: number; deduite: number };
/** La pause du midi est déduite à son heure, sauf si la personne en a décidé autrement. */
export function compter(j: Journee, r: Reglages, t: number): Compte {
  const fin = j.fin?.heure ?? t;
  const notees = j.pauses.filter((p) => !p.payee);
  const pauses = Math.round(notees.reduce((s, p) => s + Math.max(0, (p.fin ?? t) - p.debut), 0) / MIN);
  const m = repasPrevu(j, r);
  const deduite = m ? Math.floor(Math.max(0, Math.min(m[1], fin) - m[0]) / MIN) : 0;
  const presence = Math.floor((fin - j.debut.heure) / MIN);
  return { travail: Math.max(0, presence - pauses - deduite), pauses, deduite };
}

export function travaille(d: Donnees, jour: string): boolean {
  const r = d.reglages;
  const j = d.journees[jour];
  return !!(j ? horaireDe(j, r) : horaire(r, jour)) && !d.absences[jour] && (!ferie(jour) || r.feriesTravailles.includes(jour));
}
export const prevu = (d: Donnees, jour: string) => (travaille(d, jour) ? dureeDue((d.journees[jour] ? horaireDe(d.journees[jour], d.reglages) : horaire(d.reglages, jour))!) : 0);
/** Solde d'une journée finie. Un jour de repos travaillé compte en entier. */
export const ecart = (d: Donnees, j: Journee, t: number) => (j.fin ? compter(j, d.reglages, t).travail - prevu(d, j.jour) : 0);
/** Heures supplémentaires du jour, en direct. Une journée courte n'en retire jamais. */
export const supp = (d: Donnees, j: Journee, t: number) => Math.max(0, compter(j, d.reglages, t).travail - prevu(d, j.jour));

/** Heure à laquelle la durée due sera faite, pause à venir comprise. */
export function finEstimee(d: Donnees, j: Journee, t: number): number {
  const reste = prevu(d, j.jour) - compter(j, d.reglages, t).travail;
  let fin = t + reste * MIN;
  const m = repasPrevu(j, d.reglages);
  if (m && t < m[0] && fin > m[0]) fin += m[1] - m[0];
  else if (m && t >= m[0] && t < m[1]) fin = m[1] + reste * MIN;
  return fin;
}

export type Bilan = { finis: number; travail: number; prevu: number; supp: number; ecart: number; enCours: number };
export function bilan(d: Donnees, js: Journee[], t: number): Bilan {
  const b: Bilan = { finis: 0, travail: 0, prevu: 0, supp: 0, ecart: 0, enCours: 0 };
  for (const j of js) {
    b.travail += compter(j, d.reglages, t).travail;
    b.supp += supp(d, j, t);
    if (!j.fin) { b.enCours++; continue; }
    b.finis++;
    b.prevu += prevu(d, j.jour);
    b.ecart += ecart(d, j, t);
  }
  return b;
}
export const entre = (d: Donnees, du: string, au: string) =>
  Object.values(d.journees).filter((j) => j.jour >= du && j.jour <= au).sort((a, b) => (a.jour < b.jour ? -1 : 1));
export function semaine(d: Donnees, jour: string, t: number) {
  const l = lundi(jour), jours = [0, 1, 2, 3, 4, 5, 6].map((n) => jourPlus(l, n));
  return { jours, du: jours.reduce((s, x) => s + prevu(d, x), 0), ...bilan(d, entre(d, jours[0], jours[6]), t) };
}
export function numSemaine(jour: string): number {
  const jeudi = jourPlus(lundi(jour), 3), [a] = jeudi.split('-').map(Number);
  return 1 + Math.round((instant(jeudi, 720) - instant(jourPlus(lundi(`${a}-01-04`), 3), 720)) / (7 * 1440 * MIN));
}
/** Un jour travaillé passé sans aucune heure : à compléter, sans insister. */
export const aCompleter = (d: Donnees, jour: string, t: number) =>
  jour < cleJour(t) && travaille(d, jour) && !d.journees[jour];

// --- Rappels : un seul par oubli, rien les jours de repos ---

export type Rappel = {
  id: string;
  heure: number;
  type: 'start' | 'stop' | 'sortie' | 'pause';
  titre: string;
  texte: string;
};
const h = (m: number) => `${Math.floor(m / 60)}h${p2(m % 60)}`;
const heureDe = (t: number) => { const x = new Date(t); return h(x.getHours() * 60 + x.getMinutes()); };

/** Un jour sans horaire : on ne s'inquiète qu'au bout de 10 heures. */
export function finPrevue(j: Journee, r: Reglages): number {
  const x = horaireDe(j, r);
  return x ? instant(j.jour, apres(x.debut, x.fin)) : j.debut.heure + 600 * MIN;
}
export function rappels(d: Donnees, t: number, joursDevant = 7): Rappel[] {
  const r = d.reglages, auto = r.auto.actif, l: Rappel[] = [];
  const j = courante(d, t);
  if (j && !j.fin) {
    l.push({
      id: `stop-${j.jour}`, type: j.sortie ? 'sortie' : 'stop', heure: finPrevue(j, r) + (auto ? 120 : 15) * MIN,
      titre: auto ? 'Toujours au travail ?' : 'Tu as fini ?', texte: j.sortie ? `Tu es sorti à ${heureDe(j.sortie.heure)} et ta journée tourne encore.` : 'Ta journée tourne encore.',
    });
    const p = j.pauses.find((x) => !x.fin);
    if (p) l.push({
      id: `pause-${p.debut}`, type: 'pause', heure: p.debut + ((horaireDe(j, r)?.pause || 15) + 10) * MIN,
      titre: 'Toujours en pause ?', texte: 'Appuie sur Reprendre si tu as recommencé.',
    });
  }
  for (let n = 0; n < joursDevant; n++) {
    const jour = jourPlus(cleJour(t), n);
    if (!travaille(d, jour) || d.journees[jour] || d.demande === jour) continue;
    const hr = horaire(r, jour)!;
    l.push({
      id: `start-${jour}`, type: 'start',
      heure: instant(jour, hr.debut) + (auto ? r.auto.apres : 10) * MIN,
      titre: auto ? 'Tu travailles aujourd’hui ?' : 'Tu as commencé ?', texte: `Début prévu : ${h(hr.debut)}.`,
    });
  }
  return l.filter((x) => x.heure > t).sort((a, b) => a.heure - b.heure);
}

// --- Lecture ---

/** Un fichier illisible ne doit jamais être remplacé en silence : l'appelant décide. */
export function lire(texte: string): Donnees | undefined {
  if (!texte) return vide();
  try {
    const x = JSON.parse(texte);
    if (x?.version !== 1 || !x.journees || typeof x.journees !== 'object') return undefined;
    return { ...vide(), ...x, reglages: { ...REGLAGES, ...x.reglages, auto: { ...REGLAGES.auto, ...x.reglages?.auto }, equipes: { ...REGLAGES.equipes, ...x.reglages?.equipes } } };
  } catch {
    return undefined;
  }
}
/** Reprend une sauvegarde sans rien écraser : les journées déjà dans le téléphone sont gardées. */
export function restaurer(d: Donnees, texte: string): { d: Donnees; journees: number } | undefined {
  const x = texte.trim() ? lire(texte) : undefined;
  const nombre = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
  if (!x || !Object.entries(x.journees).every(([k, j]) => /^\d{4}-\d\d-\d\d$/.test(k) && j?.jour === k && nombre(j.debut?.heure) && (!j.fin || nombre(j.fin.heure)) && Array.isArray(j.pauses))) return undefined;
  return {
    d: { ...d, journees: { ...x.journees, ...d.journees }, absences: { ...x.absences, ...d.absences }, reglages: x.reglages },
    journees: Object.keys(x.journees).filter((k) => !d.journees[k]).length,
  };
}
export const lienCarte = (p: Position) => `https://maps.google.com/?q=${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
