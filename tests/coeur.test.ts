import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/coeur.ts';

const J = '2027-01-05'; // mardi
const t = (s: string, jour = J) => { const [h, m] = s.split(':').map(Number); return C.instant(jour, h * 60 + m); };
const journee = (a: string, b: string) => C.stop(C.start(C.vide(), t(a)), t(b));
const compte = (d: C.Donnees, jour = J) => C.compter(d.journees[jour], d.reglages, t('23:59', jour));

test('start, pause, reprendre, stop', () => {
  let d = C.start(C.vide(), t('8:30')); assert.equal(C.etat(d, t('9:00')), 'marche');
  d = C.pause(d, t('12:00')); assert.equal(C.etat(d, t('12:10')), 'pause');
  d = C.reprendre(d, t('12:45')); d = C.stop(d, t('17:00'));
  assert.equal(C.etat(d, t('17:01')), 'fini');
  assert.deepEqual(compte(d), { travail: 465, pauses: 45, deduite: 0 });
});
test('double appui : rien ne change', () => {
  const d = C.start(C.vide(), t('8:30'));
  assert.equal(C.start(d, t('8:31')), d); assert.equal(C.start(d, t('8:42'), 'auto'), d);
  assert.equal(C.reprendre(d, t('9:00')), d); assert.equal(C.stop(C.vide(), t('9:00')).journees[J], undefined);
});
test('pause prévue déduite seulement si aucune notée et journée longue', () => {
  assert.equal(compte(journee('8:30', '17:00')).travail, 450);
  assert.equal(compte(journee('8:30', '12:30')).travail, 240);
  const d = C.start(C.vide(), t('8:30'));
  assert.equal(C.compter(d.journees[J], d.reglages, t('16:00')).travail, 450); // pas de saut en direct
});
test('stop par erreur puis reprise : aucune coupure', () => {
  let d = C.stop(C.start(C.vide(), t('8:30')), t('10:00')); d = C.start(d, t('10:03'));
  assert.equal(C.etat(d, t('10:04')), 'marche'); assert.equal(d.journees[J].pauses.length, 0);
  assert.equal(d.journees[J].debut.heure, t('8:30'));
});
test('reprise le même jour : le trou devient une pause non payée', () => {
  let d = C.stop(C.start(C.vide(), t('8:00')), t('12:00')); d = C.stop(C.start(d, t('14:00')), t('18:00'));
  assert.deepEqual(compte(d), { travail: 480, pauses: 120, deduite: 0 });
});
test('après un Stop, l’automatique ne relance pas', () => {
  const d = journee('8:30', '17:00'); assert.equal(C.start(d, t('17:05'), 'auto'), d);
});
test('stop pendant la pause', () => {
  const d = C.stop(C.pause(C.start(C.vide(), t('8:00')), t('12:00')), t('12:30'));
  assert.equal(compte(d).travail, 240); assert.ok(d.journees[J].pauses[0].fin);
});
test('équipe de nuit : compte pour le jour du début', () => {
  let d = C.vide(); d = { ...d, reglages: { ...d.reglages, debut: 21 * 60, fin: 5 * 60, pausePrevue: 30 } };
  d = C.start(d, t('21:00')); const demain = C.jourPlus(J, 1);
  assert.equal(C.etat(d, t('2:00', demain)), 'marche');
  assert.equal(C.rappels(d, t('2:00', demain))[0].heure, t('5:15', demain));
  d = C.stop(d, t('5:00', demain));
  assert.equal(d.journees[demain], undefined); assert.equal(C.compter(d.journees[J], d.reglages, 0).travail, 450);
  assert.equal(C.ecart(d, d.journees[J], 0), 0);
});
test('oubli rattrapé : marqué, position au moment de la réponse', () => {
  let d = C.start(C.vide(), t('8:45'), 'main', t('8:30'));
  assert.equal(d.journees[J].debut.source, 'rattrape');
  const p = { lat: 49.18, lon: -0.37, precision: 12, heure: t('8:45') };
  d = C.ranger(d, J, 'debut', p); assert.deepEqual(d.journees[J].debut.position, p);
  assert.equal(C.ranger(d, J, 'debut', null), d);
  assert.equal(C.lienCarte(p), 'https://maps.google.com/?q=49.18000,-0.37000');
});
test('correction : l’heure d’origine reste, même après deux corrections', () => {
  const now = t('20:00'); let d = journee('8:42', '17:00');
  d = C.corriger(d, J, 'debut', t('8:30'), now); d = C.corriger(d, J, 'debut', t('8:35'), now);
  assert.equal(d.journees[J].debut.origine, t('8:42'));
  assert.equal(C.corriger(d, J, 'debut', t('8:42'), now).journees[J].debut.origine, undefined);
  assert.equal(C.corriger(d, J, 'debut', t('18:00'), now), d);
  assert.equal(C.corriger(d, J, 'fin', t('21:00'), now), d);
});
test('heures en plus de la semaine, samedi compté en entier', () => {
  let d = journee('8:30', '17:45'); const sam = '2027-01-09';
  d = C.stop(C.start(d, t('9:00', sam)), t('11:00', sam));
  const s = C.semaine(d, J, t('12:00', sam)); assert.equal(s.total, 495 + 120); assert.equal(s.ecart, 45 + 120);
});
test('jours fériés', () => {
  assert.equal(C.ferie('2027-03-29'), 'Lundi de Pâques'); assert.equal(C.ferie('2027-05-06'), 'Ascension');
  assert.equal(C.ferie('2027-05-17'), 'Lundi de Pentecôte'); assert.equal(C.ferie('2026-04-06'), 'Lundi de Pâques');
  assert.equal(C.ferie('2027-01-05'), undefined);
});
test('rappels : manuel, automatique, congé, férié', () => {
  let d = C.vide();
  assert.equal(C.rappels(d, t('7:00'))[0].heure, t('8:40'));
  assert.equal(C.rappels(d, t('8:41')).some((r) => r.id === `start-${J}`), false); // une seule fois
  d = { ...d, reglages: { ...d.reglages, auto: { actif: true, arriveeJusqua: 600 } } };
  assert.equal(C.rappels(d, t('7:00'))[0].heure, t('10:00'));
  assert.equal(C.rappels(C.start(d, t('8:30')), t('9:00'))[0].heure, t('19:00'));
  assert.ok(C.rappels(C.absent(d, J, 'conge'), t('7:00')).every((r) => r.id !== `start-${J}`));
  assert.ok(C.rappels(C.vide(), t('7:00', '2027-05-06'), 1).length === 0);
  assert.equal(C.start(C.absent(d, J, 'conge'), t('8:30'), 'auto').journees[J], undefined);
});
test('rappel de pause et de fin', () => {
  const d = C.pause(C.start(C.vide(), t('8:30')), t('12:00'));
  assert.deepEqual(C.rappels(d, t('12:01')).slice(0, 2).map((r) => r.heure), [t('13:10'), t('17:15')]);
});
test('à compléter', () => {
  const d = C.vide(); assert.ok(C.aCompleter(d, '2027-01-04', t('9:00'))); assert.ok(!C.aCompleter(d, J, t('9:00')));
  assert.ok(!C.aCompleter(d, '2027-01-03', t('9:00')));
});
test('changement d’heure : 8 h réelles', () => {
  let d = C.vide(); d = { ...d, reglages: { ...d.reglages, pausePrevue: 0 } };
  d = C.stop(C.start(d, C.instant('2027-03-27', 22 * 60)), C.instant('2027-03-28', 7 * 60));
  assert.equal(C.compter(d.journees['2027-03-27'], d.reglages, 0).travail, 480);
});
test('lecture : fichier abîmé signalé, réglages complétés', () => {
  assert.equal(C.lire('{oups'), undefined); assert.equal(C.lire('')!.version, 1);
  const d = C.lire('{"version":1,"journees":{},"reglages":{"debut":480}}')!;
  assert.equal(d.reglages.debut, 480); assert.equal(d.reglages.auto.actif, false);
});
test('journée oubliée complétée : marquée, sans position', () => {
  const d = C.completer(C.vide(), J, t('20:00')); assert.equal(compte(d).travail, 450);
  assert.equal(d.journees[J].debut.source, 'rattrape'); assert.equal(d.journees[J].debut.position, null);
  assert.equal(C.completer(d, J, t('20:00')), d); assert.deepEqual(C.completer(C.vide(), J, t('12:00')).journees, {});
});
