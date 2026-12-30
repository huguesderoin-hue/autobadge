import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/coeur.ts';
import { calculee, versHoraire, versSaisie } from '../src/formulaire.ts';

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
test('pause prévue déduite si la journée la traverse, en direct aussi', () => {
  assert.equal(compte(journee('8:30', '17:00')).travail, 450);
  assert.equal(compte(journee('8:30', '12:30')).travail, 240);
  const d = C.start(C.vide(), t('8:30'));
  const v = (x: string) => C.compter(d.journees[J], d.reglages, t(x)).travail;
  assert.deepEqual([v('12:30'), v('13:00'), v('13:30'), v('16:00')], [240, 240, 240, 390]);
  const s = journee('8:30', '17:00'); s.journees[J].sansPause = true; assert.equal(compte(s).travail, 510);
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
  let d = C.vide(); d = { ...d, reglages: { ...d.reglages, horaires: { 2: { debut: 1260, fin: 300, pauseA: 60, pause: 30 } } } };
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
  const s = C.semaine(d, J, t('12:00', sam)); assert.equal(s.travail, 495 + 120); assert.equal(s.supp, 45 + 120); assert.equal(s.du, 2250); assert.equal(s.ecart, 45 + 120);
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
  d = { ...d, reglages: { ...d.reglages, auto: { ...d.reglages.auto, actif: true } } };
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
  let d = C.vide();
  d = C.stop(C.start(d, C.instant('2027-03-27', 22 * 60)), C.instant('2027-03-28', 7 * 60));
  assert.equal(C.compter(d.journees['2027-03-27'], d.reglages, 0).travail, 480);
});
test('lecture : fichier abîmé signalé, réglages complétés', () => {
  assert.equal(C.lire('{oups'), undefined); assert.equal(C.lire('')!.version, 1);
  const d = C.lire('{"version":1,"journees":{},"reglages":{"lieux":[{"nom":"A","lat":1,"lon":2}]}}')!;
  assert.equal(d.reglages.lieux.length, 1); assert.equal(d.reglages.horaires[1]!.debut, 510); assert.equal(d.reglages.auto.actif, false);
});
test('journée oubliée complétée : marquée, sans position', () => {
  const d = C.completer(C.vide(), J, t('20:00')); assert.equal(compte(d).travail, 450);
  assert.equal(d.journees[J].debut.source, 'rattrape'); assert.equal(d.journees[J].debut.position, null);
  assert.equal(C.completer(d, J, t('20:00')), d); assert.deepEqual(C.completer(C.vide(), J, t('12:00')).journees, {});
});
test('fin estimée : la pause à venir la repousse', () => {
  const d = C.start(C.vide(), t('8:40')); const f = (x: string) => C.finEstimee(d, d.journees[J], t(x));
  assert.deepEqual([f('9:00'), f('12:40'), f('15:00')], [t('17:10'), t('17:10'), t('17:10')]);
});
test('une journée courte ne retire pas d’heures supplémentaires', () => {
  let d = journee('8:30', '18:00'); const mer = C.jourPlus(J, 1); d = C.stop(C.start(d, t('8:30', mer)), t('16:00', mer));
  const b = C.bilan(d, C.entre(d, J, mer), 0); assert.equal(b.supp, 60); assert.equal(b.ecart, 0);
});
test('lieu nommé à moins de 150 m, jamais inventé', () => {
  let d = C.start(C.vide(), t('8:30')); d.reglages = { ...d.reglages, lieux: [{ nom: 'Atelier', lat: 49.18, lon: -0.37 }] };
  const p = (lat: number) => C.ranger(d, J, 'debut', { lat, lon: -0.37, precision: 10, heure: 0 }).journees[J].debut.lieu;
  assert.equal(p(49.181), 'Atelier'); assert.equal(p(49.183), undefined);
});
test('numéro de semaine', () => {
  assert.equal(C.numSemaine('2026-12-30'), 53); assert.equal(C.numSemaine('2027-01-04'), 1); assert.equal(C.numSemaine('2027-07-01'), 26);
});
test('férié travaillé', () => {
  const d = C.vide(); assert.equal(C.prevu(d, '2027-05-06'), 0);
  d.reglages = { ...d.reglages, feriesTravailles: ['2027-05-06'] }; assert.equal(C.prevu(d, '2027-05-06'), 450);
});
test('pause du midi automatique : commence et finit seule', () => {
  const d = C.start(C.vide(), t('8:30')); const e = (x: string) => C.etat(d, t(x));
  assert.deepEqual([e('12:29'), e('12:30'), e('13:29'), e('13:30')], ['marche', 'pause', 'pause', 'marche']);
  assert.equal(C.pause(d, t('12:40')), d); assert.ok(C.rappels(d, t('12:40')).every((r) => r.type !== 'pause'));
});
test('midi : reprendre plus tôt, la pause ne revient pas', () => {
  const d = C.reprendre(C.start(C.vide(), t('8:30')), t('12:50'));
  assert.equal(C.etat(d, t('12:51')), 'marche'); assert.equal(C.etat(d, t('13:10')), 'marche');
  assert.equal(compte(C.stop(d, t('17:00'))).travail, 490);
});
test('midi : reprendre à la seconde même', () => {
  const d = C.reprendre(C.start(C.vide(), t('8:30')), t('12:30')); assert.equal(C.etat(d, t('12:45')), 'marche');
  assert.equal(compte(C.stop(d, t('17:00'))).travail, 510);
});
test('midi : rester en pause après l’heure', () => {
  let d = C.prolonger(C.start(C.vide(), t('8:30')), t('13:20')); assert.equal(C.etat(d, t('13:45')), 'pause');
  d = C.stop(C.reprendre(d, t('14:00')), t('17:00')); assert.deepEqual(compte(d), { travail: 420, pauses: 90, deduite: 0 });
});
test('un café à 10 h ou à 16 h n’efface pas la pause du midi', () => {
  let d = C.start(C.vide(), t('8:30'));
  d = C.reprendre(C.pause(d, t('10:00')), t('10:15')); d = C.reprendre(C.pause(d, t('13:30')), t('13:40')); d = C.reprendre(C.pause(d, t('16:00')), t('16:10'));
  assert.equal(compte(C.stop(d, t('17:00'))).travail, 510 - 60 - 35);
});
test('repas noté à la main, avant ou à cheval : pas de deuxième pause', () => {
  for (const [a, b] of [['12:10', '13:00'], ['11:30', '12:20'], ['12:20', '13:15']]) {
    const d = C.reprendre(C.pause(C.start(C.vide(), t('8:30')), t(a)), t(b)); assert.equal(C.etat(d, t('13:20')), 'marche');
    assert.equal(compte(C.stop(d, t('17:00'))).deduite, 0);
  }
});
test('arrivé pendant le repas : on travaille', () => {
  assert.equal(C.etat(C.start(C.vide(), t('12:45')), t('12:46')), 'marche');
});
test('stop pendant le repas : la pause ne compte pas', () => {
  assert.equal(compte(C.stop(C.start(C.vide(), t('8:30')), t('13:00'))).travail, 240);
});
test('reprise dans la journée : le midi déjà passé reste déduit', () => {
  let d = C.stop(C.start(C.vide(), t('8:30')), t('14:30')); d = C.stop(C.start(d, t('15:00')), t('17:00'));
  assert.equal(compte(d).travail, 510 - 60 - 30);
});
const equipe = (modele: C.Modele, ancre: string, exceptions = {}) => { const d = C.vide(); return { ...d, reglages: { ...d.reglages, equipes: { ...d.reglages.equipes, actif: true, modele, ancre, exceptions } } }; };
test('3x8 : une semaine de chaque, week-end de repos', () => {
  const r = equipe('3x8', '2027-01-04').reglages; const s = (x: string) => [0, 1, 2, 3, 4, 5, 6].map((i) => C.poste(r, C.jourPlus(x, i))).join('');
  assert.deepEqual(['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2026-12-28'].map(s), ['MMMMMRR', 'AAAAARR', 'NNNNNRR', 'MMMMMRR', 'NNNNNRR']);
  assert.equal(s('2027-03-29'), 'MMMMMRR'); // après le changement d'heure
});
test('5x8 : cycle de 10 jours, et échange d’un jour', () => {
  const r = equipe('5x8', '2027-01-05', { '2027-01-06': 'N' }).reglages;
  assert.equal(Array.from({ length: 12 }, (_, i) => C.poste(r, C.jourPlus('2027-01-05', i))).join(''), 'MNAANNRRRRMM');
  assert.equal(C.horaire(r, '2027-01-11'), undefined); assert.equal(C.dureeDue(C.horaire(r, '2027-01-09')!), 480);
});
test('semaine de nuit : rien en plus, rien à compléter à tort', () => {
  let d: C.Donnees = equipe('3x8r', '2027-01-04'); for (let i = 0; i < 5; i++) { const x = C.jourPlus('2027-01-04', i); d = C.stop(C.start(d, t('21:00', x)), t('5:10', C.jourPlus(x, 1))); }
  const s = C.semaine(d, J, t('12:00', '2027-01-10')); assert.equal(s.travail, 5 * 490); assert.equal(s.supp, 50); assert.equal(s.du, 2400);
  assert.ok(!C.aCompleter(d, '2027-01-09', t('12:00', '2027-01-10')));
});
test('changer ses horaires ne réécrit pas le passé', () => {
  let d = journee('8:30', '17:30'); const avant = C.ecart(d, d.journees[J], 0);
  d = { ...d, reglages: { ...d.reglages, horaires: {}, equipes: { ...d.reglages.equipes, actif: true } } };
  assert.equal(C.ecart(d, d.journees[J], 0), avant); assert.equal(avant, 30);
});

const auto = () => { const d = C.vide(); return C.zone({ ...d, reglages: { ...d.reglages, auto: { ...d.reglages.auto, actif: true } } }, 'Atelier', false, t('6:00')).d; };
test('automatique : arrivée et départ', () => {
  let r = C.zone(auto(), 'Atelier', true, t('8:42')); assert.equal(r.effet, 'start'); assert.equal(r.d.journees[J].debut.source, 'auto'); assert.equal(r.d.journees[J].debut.heure, t('8:42'));
  assert.equal(C.zone(r.d, 'Atelier', true, t('9:30')).d, r.d); // événement répété
  r = C.zone(r.d, 'Atelier', false, t('17:12')); assert.equal(r.effet, 'stop'); assert.equal(r.d.journees[J].fin!.heure, t('17:12'));
});
test('automatique : premier état connu, rien n’est badgé', () => {
  const d = { ...auto(), presence: undefined }; const r = C.zone(d, 'Atelier', true, t('8:42')); assert.equal(r.effet, 'deja'); assert.deepEqual(r.d.journees, {});
  assert.ok(C.rappels(r.d, t('8:43')).every((x) => x.id !== `start-${J}`)); // une seule question par jour
  assert.equal(C.zone({ ...r.d, presence: undefined }, 'Atelier', true, t('9:00')).effet, undefined);
  assert.equal(C.zone(C.start(r.d, t('8:50')), 'Atelier', false, t('17:05')).effet, 'stop');
  assert.equal(C.zone(C.start(d, t('8:30')), 'Atelier', true, t('8:42')).effet, undefined); // journée déjà lancée
  for (const x of [t('6:00'), t('18:00'), t('9:00', '2027-01-09')]) assert.equal(C.zone(d, 'Atelier', true, x).effet, undefined);
  assert.equal(C.zone(d, 'Atelier', false, t('8:42')).effet, undefined);
});
test('automatique : hors plage, congé, samedi, désactivé', () => {
  for (const [d, x] of [[auto(), t('7:00')], [auto(), t('10:30')], [C.absent(auto(), J, 'conge'), t('8:30')], [auto(), t('8:30', '2027-01-09')], [{ ...auto(), reglages: C.vide().reglages }, t('8:30')]] as const)
    assert.deepEqual(C.zone(d, 'Atelier', true, x).d.journees, {});
});
test('automatique : sortir le midi ne termine pas la journée', () => {
  let d = C.zone(auto(), 'Atelier', true, t('8:30')).d; let r = C.zone(d, 'Atelier', false, t('12:35')); assert.equal(r.effet, undefined);
  d = C.zone(r.d, 'Atelier', true, t('13:25')).d; assert.equal(d.journees[J].sortie, undefined); assert.equal(C.etat(d, t('14:00')), 'marche');
  d = C.zone(d, 'Atelier', false, t('17:00')).d; assert.equal(compte(d).travail, 450);
});
test('automatique : revenu dans les 20 minutes, puis vrai départ', () => {
  let d = C.zone(C.zone(auto(), 'Atelier', true, t('8:30')).d, 'Atelier', false, t('16:30')).d;
  const r = C.zone(d, 'Atelier', true, t('16:44')); assert.equal(r.effet, 'annule'); assert.equal(C.etat(r.d, t('16:45')), 'marche'); assert.equal(r.d.journees[J].pauses.length, 0);
  d = C.zone(r.d, 'Atelier', false, t('17:30')).d; assert.equal(d.journees[J].fin!.heure, t('17:30'));
  assert.equal(C.zone(d, 'Atelier', true, t('18:30')).effet, undefined);
});
test('automatique : le bouton garde la priorité', () => {
  const d = C.start(auto(), t('8:25')); const r = C.zone(d, 'Atelier', true, t('8:42')); assert.equal(r.effet, undefined); assert.equal(r.d.journees[J].debut.heure, t('8:25'));
  const s = C.zone(C.stop(r.d, t('17:00')), 'Atelier', false, t('17:10')); assert.equal(s.d.journees[J].fin!.heure, t('17:00'));
  assert.equal(C.zone(s.d, 'Atelier', true, t('17:15')).effet, undefined);
});
test('automatique : parti plus tôt, la bonne heure est proposée', () => {
  let d = C.zone(C.zone(auto(), 'Atelier', true, t('8:30')).d, 'Atelier', false, t('14:12')).d;
  d = C.rangerSortie(d, J, t('14:12'), { lat: 1, lon: 2, precision: 9, heure: 0 });
  assert.equal(C.departProbable(d, t('15:00')), undefined); assert.equal(C.departProbable(d, t('19:00')), t('14:12'));
  const r = C.rappels(d, t('15:00'))[0]; assert.equal(r.type, 'sortie'); assert.equal(r.heure, t('19:00')); assert.match(r.texte, /14h12/);
  d = C.partirA(d, t('19:00')); assert.equal(d.journees[J].fin!.heure, t('14:12')); assert.equal(d.journees[J].fin!.position!.lat, 1); assert.equal(C.etat(d, t('19:01')), 'fini');
});
test('automatique : deux lieux de travail', () => {
  let d = C.zone(auto(), 'Atelier', true, t('8:30')).d; d = C.zone(d, 'Atelier', false, t('10:00')).d; d = C.zone(d, 'Dépôt', true, t('10:20')).d;
  assert.equal(C.zone(d, 'Atelier', false, t('10:21')).d, d); assert.equal(d.journees[J].sortie, undefined);
  assert.equal(C.zone(d, 'Dépôt', false, t('17:00')).effet, 'stop');
});
test('automatique : équipe de nuit', () => {
  const b = auto(); let d: C.Donnees = { ...b, reglages: { ...equipe('3x8r', '2027-01-04').reglages, auto: b.reglages.auto } }; const dem = C.jourPlus(J, 1);
  d = C.zone(d, 'Usine', true, t('20:50')).d; assert.ok(d.journees[J]);
  const r = C.zone(d, 'Usine', false, t('5:08', dem)); assert.equal(r.effet, 'stop'); assert.equal(r.d.journees[J].fin!.heure, t('5:08', dem));
});
test('automatique : lieu ajouté pendant une sortie, rien ne s’arrête', () => {
  const d = C.zone(C.zone(auto(), 'Atelier', true, t('8:30')).d, 'Atelier', false, t('15:50')).d;
  assert.equal(C.zone(d, 'Dépôt', false, t('16:10')).d, d);
});

// Le widget (Kotlin) avance seul : cette copie de sa règle doit toujours donner le même temps que l'app.
type Inst = ReturnType<typeof C.instantane>;
const avancer = (e: Inst, x: number): Inst => {
  const m = e.midi; if (e.etat !== 'marche' || !m || x < m[0]) return e; const matin = e.base + m[0] - e.depuis;
  return x < m[1] ? { ...e, etat: 'pause', base: matin, pauseDepuis: m[0], reprise: m[1] } : { ...e, base: matin, depuis: m[1], midi: null };
};
const affiche = (e0: Inst, x: number) => { const e = avancer(e0, x); return [e.etat, Math.floor((e.base + (e.etat === 'marche' ? x - e.depuis : 0)) / C.MIN)]; };
test('widget : même temps que l’app, à toute heure', () => {
  const suites = [C.start(C.vide(), t('8:30')), C.reprendre(C.pause(C.start(C.vide(), t('8:30')), t('10:00')), t('10:12')), C.pause(C.start(C.vide(), t('8:30')), t('10:00')), C.reprendre(C.start(C.vide(), t('8:30')), t('12:50')), journee('8:30', '17:00')];
  for (const d of suites) for (let a = 8 * 60 + 30; a < 1140; a += 7) for (const b of [0, 13, 95, 260]) {
    if (d.journees[J].pauses.some((p) => Math.max(p.debut, p.fin ?? 0) > C.instant(J, a))) continue; // l'app ne connaît pas encore cette pause
    const i = C.instantane(d, C.instant(J, a)), x = C.instant(J, a + b);
    if (d.journees[J].fin && a < 1020) continue;
    assert.deepEqual(affiche(i, x), [C.etat(d, x), C.compter(d.journees[J], d.reglages, x).travail], `${a}+${b}`);
  }
});
test('widget : les appuis sont rejoués, position comprise', () => {
  const l = [{ a: 'start', t: t('8:42') }, { sens: 'debut', t: t('8:42'), p: { lat: 1, lon: 2, precision: 8, heure: 0 } }, { a: 'pause', t: t('10:00') }, { a: 'reprendre', t: t('10:10') }, { a: 'stop', t: t('17:00') }, { sens: 'fin', t: t('17:00'), p: null }].map((o) => JSON.stringify(o));
  const d = C.absorber(C.vide(), [...l, '{"a":"sto']); const j = d.journees[J];
  assert.equal(j.debut.source, 'widget'); assert.equal(j.debut.position!.lat, 1); assert.equal(j.fin!.position, null); assert.equal(compte(d).travail, 498 - 60 - 10);
  assert.equal(C.absorber(d, l).journees[J].fin!.heure, t('17:00')); // relu deux fois : sans effet
});

test('horaires saisis : mêmes règles que la badgeuse', () => {
  const s = { debut: 525, fin: 1050, pauseDe: 780, pauseA: 840 };
  assert.deepEqual(versHoraire(s), { h: { debut: 525, fin: 1050, pauseA: 780, pause: 60 } });
  assert.deepEqual(versSaisie(versHoraire(s).h), { ...s, due: undefined }); assert.equal(calculee(s), 465);
  const h = versHoraire({ ...s, due: 450 }).h!; assert.equal(C.dureeDue(h), 450); assert.equal(versSaisie(h).due, 450);
  assert.deepEqual(versHoraire({}), {}); assert.equal(versHoraire({ debut: 525 }).erreur, 'horaires');
  assert.equal(versHoraire({ debut: 1050, fin: 525 }).h!.pause, 0); assert.equal(versHoraire({ debut: 525, fin: 500 }).erreur, 'horaires');
  assert.equal(versHoraire({ ...s, pauseA: undefined }).erreur, 'pause'); assert.equal(versHoraire({ ...s, pauseA: 1100 }).erreur, 'pause');
  assert.deepEqual(versHoraire({ debut: 1260, fin: 300, pauseDe: 1430, pauseA: 10 }).h, { debut: 1260, fin: 300, pauseA: 1430, pause: 20 });
  assert.equal(versHoraire({ ...s, due: 600 }).erreur, 'due');
});
test('durée due fixée : heures supp. comptées à partir d’elle', () => {
  const h = { debut: 510, fin: 1020, pauseA: 750, pause: 60, due: 420 };
  const v = C.vide(), d0 = { ...v, reglages: { ...v.reglages, horaires: { 2: h } } };
  const d = C.stop(C.start(d0, t('8:30')), t('17:00')); assert.equal(C.prevu(d, J), 420); assert.equal(compte(d).travail, 450);
});
test('reprendre une sauvegarde : ajoute sans écraser, refuse le reste', () => {
  const ici = journee('8:30', '17:00'), la = journee('9:00', '18:00');
  la.journees['2027-01-04'] = { ...la.journees[J], jour: '2027-01-04' };
  const r = C.restaurer(ici, JSON.stringify(la))!;
  assert.equal(r.journees, 1); assert.equal(r.d.journees[J].debut.heure, t('8:30')); assert.ok(r.d.journees['2027-01-04']);
  for (const x of ['', ' ', '{}', 'abc', '{"version":1}', '{"version":1,"journees":null}', '{"version":1,"journees":{"2027-01-04":{}}}']) assert.equal(C.restaurer(ici, x), undefined, x);
});
