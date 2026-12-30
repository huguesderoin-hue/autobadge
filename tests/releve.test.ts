import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { test } from 'node:test';
import * as C from '../src/coeur.ts';
import { excel, html, remarque } from '../src/releve.ts';

const t = (jour: string, m: number) => C.instant(jour, m);
const pos = { lat: 49.18, lon: -0.37, precision: 9, heure: 0 };
let d = C.vide();
for (const [j, a, z] of [['2027-01-04', 522, 1058], ['2027-01-05', 510, 1020], ['2027-02-01', 500, 1030]] as const) {
  d = C.stop(C.start(d, t(j, a)), t(j, z));
  d = C.ranger(C.ranger(d, j, 'debut', pos), j, 'fin', j === '2027-01-05' ? null : pos);
}
d = C.corriger(d, '2027-01-04', 'debut', t('2027-01-04', 510), t('2027-03-01', 0));
d.journees['2027-02-01'].debut.lieu = 'Atelier <&> "Nord"';
const js = C.entre(d, '2027-01-01', '2027-12-31');

test('remarques honnêtes', () => {
  assert.equal(remarque(js[0]), 'Arrivée modifiée, relevée à 08:42'); assert.equal(remarque(js[1]), 'Départ sans position'); assert.equal(remarque(js[2]), '');
});
test('PDF : totaux, liens, textes protégés', () => {
  const h = html(d, js, 'Année 2027', t('2027-03-01', 0));
  assert.match(h, /q=49\.18000,-0\.37000/); assert.match(h, /Atelier &lt;&amp;&gt;/); assert.match(h, /sans valeur juridique/); assert.match(h, /<h2>Février 2027/);
});
test('Excel : fichier fabriqué', () => {
  const x = excel(d, js, t('2027-03-01', 0)); assert.equal(x[0], 0x50); if (process.env.SORTIE) { writeFileSync(`${process.env.SORTIE}/r.xlsx`, x); writeFileSync(`${process.env.SORTIE}/r.html`, html(d, js, 'Année 2027', 0)); }
});
