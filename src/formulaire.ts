// Les horaires tels qu'on les saisit : cinq heures par jour, comme dans la badgeuse d'origine.
import type { Horaire } from './coeur';

export type Saisie = { debut?: number; fin?: number; pauseDe?: number; pauseA?: number; due?: number };

const apres = (de: number, a: number) => (a - de + 1440) % 1440;

export const versSaisie = (h?: Horaire): Saisie => (h ? {
  debut: h.debut, fin: h.fin, ...(h.pause > 0 && { pauseDe: h.pauseA, pauseA: (h.pauseA + h.pause) % 1440 }), due: h.due,
} : {});

/** Durée due calculée, ou undefined si les heures ne tiennent pas debout. */
export function calculee(s: Saisie): number | undefined {
  if (s.debut === undefined || s.fin === undefined) return undefined;
  const n = apres(s.debut, s.fin) - (s.pauseDe !== undefined && s.pauseA !== undefined ? apres(s.pauseDe, s.pauseA) : 0);
  return n > 0 ? n : undefined;
}

/** Vide = jour non travaillé. Une fin avant le début = poste de nuit, jusqu'à 16 heures. */
export function versHoraire(s: Saisie): { h?: Horaire; erreur?: 'horaires' | 'pause' | 'due' } {
  if (s.debut === undefined && s.fin === undefined) return {};
  if (s.debut === undefined || s.fin === undefined) return { erreur: 'horaires' };
  const long = apres(s.debut, s.fin);
  if (!long || long > 960) return { erreur: 'horaires' };
  let pause = 0;
  if (s.pauseDe !== undefined || s.pauseA !== undefined) {
    if (s.pauseDe === undefined || s.pauseA === undefined) return { erreur: 'pause' };
    const a = apres(s.debut, s.pauseDe), b = apres(s.debut, s.pauseA);
    if (!(a > 0 && a < b && b < long)) return { erreur: 'pause' };
    pause = b - a;
  }
  if (s.due !== undefined && (s.due <= 0 || s.due > long)) return { erreur: 'due' };
  return { h: { debut: s.debut, fin: s.fin, pauseA: pause ? s.pauseDe! : 750, pause, ...(s.due !== undefined && s.due !== long - pause && { due: s.due }) } };
}
