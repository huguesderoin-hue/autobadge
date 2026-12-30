// Le cœur d'Autobadge : une seule façon de démarrer, mettre en pause et arrêter,
// utilisée par l'écran, le widget et la détection automatique.
export const MIN = 60_000;

export type Position = { lat: number; lon: number; precision: number; heure: number };
export type Source = 'main' | 'widget' | 'auto' | 'rattrape';
export type Borne = {
  heure: number;
  source: Source;
  /** `null` : le téléphone n'a pas trouvé la position. Absent : pas encore cherchée. */
  position?: Position | null;
  /** Heure d'avant la première correction. Sa présence veut dire « modifiée ». */
  origine?: number;
};
export type Pause = { debut: number; fin?: number; payee: boolean };
export type Journee = { jour: string; debut: Borne; fin?: Borne; pauses: Pause[] };
export type Absence = 'conge' | 'off';
export type Reglages = {
  /** 1 = lundi … 7 = dimanche. */
  jours: number[];
  /** Minutes depuis minuit. Une fin avant le début = équipe de nuit. */
  debut: number;
  fin: number;
  /** Pause non payée, déduite à la fin si aucune n'a été notée. */
  pausePrevue: number;
  feriesTravailles: boolean;
  auto: { actif: boolean; arriveeJusqua: number };
};
export type Donnees = {
  version: 1;
  journees: Record<string, Journee>;
  absences: Record<string, Absence>;
  reglages: Reglages;
};
export type Etat = 'arret' | 'marche' | 'pause' | 'fini';

export const REGLAGES: Reglages = {
  jours: [1, 2, 3, 4, 5], debut: 510, fin: 1020, pausePrevue: 60, feriesTravailles: false,
  auto: { actif: false, arriveeJusqua: 600 },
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
  return j.pauses.some((p) => !p.fin) ? 'pause' : 'marche';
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
    const pauses = t - fin!.heure <= ERREUR ? j.pauses : [...j.pauses, { debut: fin!.heure, fin: t, payee: false }];
    return poser(d, { ...reste, pauses });
  }
  const jour = cleJour(heure);
  if (source === 'auto' && d.absences[jour]) return d;
  const debut: Borne = { heure, source: heure === t || source === 'auto' ? source : 'rattrape' };
  const { [jour]: _, ...absences } = d.absences;
  return poser({ ...d, absences }, { jour, debut, pauses: [] });
}

export function pause(d: Donnees, t: number, payee = false): Donnees {
  if (etat(d, t) !== 'marche') return d;
  const j = courante(d, t)!;
  return poser(d, { ...j, pauses: [...j.pauses, { debut: t, payee }] });
}

export function reprendre(d: Donnees, t: number): Donnees {
  if (etat(d, t) !== 'pause') return d;
  const j = courante(d, t)!;
  return poser(d, { ...j, pauses: j.pauses.map((p) => (p.fin ? p : { ...p, fin: t })) });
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
  return poser(d, { ...j, [sens]: { ...b, position } });
}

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
  const r = d.reglages, debut = instant(jour, r.debut), fin = instant(jour, r.fin > r.debut ? r.fin : r.fin + 1440);
  if (d.journees[jour] || fin > t) return d;
  const borne = (heure: number): Borne => ({ heure, source: 'rattrape', position: null });
  return poser(absent(d, jour, undefined), { jour, debut: borne(debut), fin: borne(fin), pauses: [] });
}

export function absent(d: Donnees, jour: string, type: Absence | undefined): Donnees {
  const { [jour]: _, ...absences } = d.absences;
  return { ...d, absences: type ? { ...absences, [jour]: type } : absences };
}

// --- Calculs, en minutes entières ---

export type Compte = { travail: number; pauses: number; deduite: number };
/** Au-delà de 6 h sans pause notée, la pause prévue est déduite, au Stop seulement. */
const SEUIL = 360;

export function compter(j: Journee, r: Reglages, t: number): Compte {
  const fin = j.fin?.heure ?? t;
  const pauses = j.pauses.filter((p) => !p.payee).reduce((s, p) => s + Math.max(0, (p.fin ?? t) - p.debut), 0);
  const presence = Math.max(0, Math.floor((fin - j.debut.heure) / MIN));
  const prises = Math.round(pauses / MIN);
  const deduite = j.fin && prises === 0 && presence > SEUIL ? r.pausePrevue : 0;
  return { travail: Math.max(0, presence - prises - deduite), pauses: prises, deduite };
}
export const dureePrevue = (r: Reglages) => ((r.fin - r.debut + 1440) % 1440) - r.pausePrevue;

export function travaille(d: Donnees, jour: string): boolean {
  const r = d.reglages;
  return r.jours.includes(numJour(jour)) && !d.absences[jour] && (r.feriesTravailles || !ferie(jour));
}
/** Heures en plus (ou en moins) d'une journée finie. Un jour de repos travaillé compte en entier. */
export function ecart(d: Donnees, j: Journee, t: number): number {
  if (!j.fin) return 0;
  return compter(j, d.reglages, t).travail - (travaille(d, j.jour) ? dureePrevue(d.reglages) : 0);
}
export function semaine(d: Donnees, jour: string, t: number) {
  const l = lundi(jour);
  const jours = [0, 1, 2, 3, 4, 5, 6].map((n) => jourPlus(l, n));
  const js = jours.map((x) => d.journees[x]).filter(Boolean);
  return {
    jours,
    total: js.reduce((s, j) => s + compter(j, d.reglages, t).travail, 0),
    ecart: js.reduce((s, j) => s + ecart(d, j, t), 0),
  };
}
/** Un jour travaillé passé sans aucune heure : à compléter, sans insister. */
export const aCompleter = (d: Donnees, jour: string, t: number) =>
  jour < cleJour(t) && travaille(d, jour) && !d.journees[jour];

// --- Rappels : un seul par oubli, rien les jours de repos ---

export type Rappel = {
  id: string;
  heure: number;
  type: 'start' | 'stop' | 'pause';
  titre: string;
  texte: string;
};
const h = (m: number) => `${Math.floor(m / 60)}h${p2(m % 60)}`;

export function finPrevue(j: Journee, r: Reglages): number {
  return instant(j.jour, r.fin > r.debut ? r.fin : r.fin + 1440);
}
export function rappels(d: Donnees, t: number, joursDevant = 7): Rappel[] {
  const r = d.reglages, auto = r.auto.actif, l: Rappel[] = [];
  const j = courante(d, t);
  if (j && !j.fin) {
    l.push({
      id: `stop-${j.jour}`, type: 'stop', heure: finPrevue(j, r) + (auto ? 120 : 15) * MIN,
      titre: auto ? 'Toujours au travail ?' : 'Tu as fini ?', texte: `Ta journée tourne encore. Fin prévue : ${h(r.fin)}.`,
    });
    const p = j.pauses.find((x) => !x.fin);
    if (p) l.push({
      id: `pause-${p.debut}`, type: 'pause', heure: p.debut + ((r.pausePrevue || 15) + 10) * MIN,
      titre: 'Toujours en pause ?', texte: 'Appuie sur Reprendre si tu as recommencé.',
    });
  }
  for (let n = 0; n < joursDevant; n++) {
    const jour = jourPlus(cleJour(t), n);
    if (!travaille(d, jour) || d.journees[jour]) continue;
    l.push({
      id: `start-${jour}`, type: 'start',
      heure: auto ? instant(jour, r.auto.arriveeJusqua) : instant(jour, r.debut) + 10 * MIN,
      titre: auto ? 'Tu travailles aujourd’hui ?' : 'Tu as commencé ?', texte: `Début prévu : ${h(r.debut)}.`,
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
    if (x?.version !== 1 || typeof x.journees !== 'object') return undefined;
    return { ...vide(), ...x, reglages: { ...REGLAGES, ...x.reglages, auto: { ...REGLAGES.auto, ...x.reglages?.auto } } };
  } catch {
    return undefined;
  }
}
export const lienCarte = (p: Position) => `https://maps.google.com/?q=${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
