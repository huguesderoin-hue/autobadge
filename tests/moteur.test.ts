import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyser, lireJournal, REGLAGES, trajets, versCsv } from '../src/moteur.ts';

const t = (s: string) => { const [h, m] = s.split(':').map(Number); return new Date(2027, 0, 5, h, m).getTime(); };
const mv = (...l: [string, any][]) => l.map(([h, mode]) => ({ debut: t(h), mode }));
const ev = (type: any, heure: string, lieu?: any, recu = heure): any => ({ type, heure: t(heure), recu: t(recu), lieu });
const jour = (e: any[], m: any[], fin = '22:00', r = REGLAGES) => analyser(t('12:00'), e, m, r, t(fin));
const hm = (x?: { heure: number }) => x && new Date(x.heure).toTimeString().slice(0, 5);

const voiture = mv(['7:30', 'vehicule'], ['7:58', 'marche'], ['8:00', 'immobile'], ['17:10', 'vehicule'], ['17:40', 'immobile']);

test('voiture : arrivée et départ', () => {
  const j = jour([], voiture);
  assert.equal(hm(j.arrivee), '08:00'); assert.equal(hm(j.depart), '17:10');
});
test('école puis travail : le petit arrêt ne compte pas', () => {
  const j = jour([], mv(['7:20', 'vehicule'], ['7:35', 'marche'], ['7:40', 'immobile'], ['7:44', 'vehicule'], ['8:05', 'immobile']));
  assert.equal(hm(j.arrivee), '08:05');
});
test('bus : marche, attente, bus, marche', () => {
  const j = jour([], mv(['7:10', 'marche'], ['7:18', 'immobile'], ['7:26', 'vehicule'], ['7:50', 'marche'], ['7:58', 'immobile']));
  assert.equal(hm(j.arrivee), '07:58');
});
test('train avec correspondance de 12 minutes', () => {
  const j = jour([], mv(['6:50', 'vehicule'], ['7:20', 'marche'], ['7:23', 'immobile'], ['7:32', 'vehicule'], ['7:55', 'marche'], ['8:02', 'immobile']));
  assert.equal(hm(j.arrivee), '08:02');
});
test('vélo', () => {
  assert.equal(hm(jour([], mv(['7:40', 'velo'], ['7:59', 'marche'], ['8:01', 'immobile'])).arrivee), '08:01');
});
test('trop tôt pour décider : rien n’est écrit', () => {
  assert.equal(jour([], voiture.slice(0, 3), '8:05').arrivee, undefined);
  assert.equal(hm(jour([], voiture.slice(0, 3), '8:16').arrivee), '08:00');
});
test('retour à la maison le matin : pas une arrivée', () => {
  const e = [ev('zone_entree', '7:59', 'maison')];
  assert.equal(jour(e, voiture.slice(0, 3)).arrivee, undefined);
});
test('marcher dans l’atelier n’est pas un trajet', () => {
  assert.equal(trajets(mv(['9:00', 'marche'], ['9:20', 'immobile'], ['10:00', 'marche'], ['10:05', 'immobile']), t('12:00'), 15).length, 0);
});
test('un tour en voiture à midi ne coupe pas la journée', () => {
  const j = jour([], mv(['7:30', 'vehicule'], ['8:00', 'immobile'], ['12:00', 'vehicule'], ['12:10', 'immobile'], ['13:00', 'vehicule'], ['13:10', 'immobile'], ['17:05', 'vehicule'], ['17:30', 'immobile']));
  assert.equal(hm(j.arrivee), '08:00'); assert.equal(hm(j.depart), '17:05');
});
test('courses après le travail : premier départ retenu', () => {
  const j = jour([], mv(['7:30', 'vehicule'], ['8:00', 'immobile'], ['17:05', 'vehicule'], ['17:15', 'immobile'], ['17:50', 'vehicule'], ['18:00', 'immobile']));
  assert.equal(hm(j.depart), '17:05');
});
test('lieu connu prioritaire, visite ignorée si trop courte', () => {
  const e = [ev('visite_arrivee', '7:35', 'autre'), ev('visite_depart', '7:42', 'autre'), ev('zone_entree', '8:01', 'travail'), ev('visite_arrivee', '8:03', 'travail', '8:12')];
  const j = jour(e, voiture);
  assert.equal(j.arrivee?.source, 'zone');
  assert.equal(hm(j.arrivees.find((a) => a.source === 'visite')), '08:03');
});
test('sortie de zone puis retour rapide : pas un départ', () => {
  const e = [ev('zone_entree', '8:00', 'travail'), ev('zone_sortie', '16:30', 'travail'), ev('zone_entree', '16:36', 'travail'), ev('zone_sortie', '17:08', 'travail')];
  assert.equal(hm(jour(e, []).depart), '17:08');
});
test('changement d’heure : la journée reste entière', () => {
  const d = (h: number) => new Date(2027, 2, 28, h).getTime();
  const j = analyser(d(12), [{ type: 'zone_entree', heure: d(8), recu: d(8), lieu: 'travail' }], [], REGLAGES, d(23));
  assert.equal(j.arrivee?.heure, d(8));
});
test('journal abîmé et export', () => {
  const e = lireJournal('{"type":"zone_entree","heure":2,"recu":2,"lieu":"travail"}\n{"type":"zo');
  assert.equal(e.length, 1);
  assert.match(versCsv([{ ...e[0], detail: 'a;b' }], []), /"a;b"/);
});
test('mouvement renvoyé par Android : compté une fois', () => {
  const l = (recu: number, heure = 5000) => JSON.stringify({ type: 'mouvement', mode: 'vehicule', heure, recu });
  const e = lireJournal([l(90000, 5400), l(5001), l(5001)].join('\n'));
  assert.deepEqual(e.map((x) => x.recu), [5001]);
});
