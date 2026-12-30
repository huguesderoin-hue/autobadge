// Fabrique le relevé Excel et le relevé PDF, dans le téléphone.
import { strToU8, zipSync } from 'fflate';

import { bilan, type Bilan, type Borne, compter, type Donnees, type Journee, lienCarte, numJour, numSemaine, lundi, jourPlus, supp } from './coeur.ts';

const p2 = (n: number) => String(n).padStart(2, '0');
const hm = (m: number) => `${m < 0 ? '−' : ''}${Math.floor(Math.abs(m) / 60)}h${p2(Math.abs(m) % 60)}`;
const hh = (t: number) => { const d = new Date(t); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const fr = (j: string) => j.split('-').reverse().join('/');
const JOURS = ['', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
export const parMois = (jour: string) => `${MOIS[Number(jour.slice(5, 7)) - 1]} ${jour.slice(0, 4)}`;
export const parSemaine = (jour: string) => `S${p2(numSemaine(jour))} ${jourPlus(lundi(jour), 3).slice(0, 4)}`;

export function grouper(d: Donnees, js: Journee[], par: (j: string) => string, t: number): (Bilan & { nom: string })[] {
  const m = new Map<string, Journee[]>();
  for (const j of js) m.set(par(j.jour), [...(m.get(par(j.jour)) ?? []), j]);
  return [...m].map(([nom, l]) => ({ nom, ...bilan(d, l, t) }));
}

/** Ce que vaut une heure : badgée, modifiée (avec l'heure d'origine) ou notée après coup. */
const statut = (nom: string, b?: Borne) => !b ? '' : b.origine != null ? `${nom} modifiée, relevée à ${hh(b.origine)}`
  : b.source === 'rattrape' ? `${nom} notée après coup` : '';
export const remarque = (j: Journee) => [
  statut('Arrivée', j.debut), statut('Départ', j.fin), j.fin ? '' : 'En cours, non comptée',
  !j.debut.position ? 'Arrivée sans position' : '', j.fin && !j.fin.position ? 'Départ sans position' : '',
].filter(Boolean).join('. ');

const x = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const AVIS = 'Suivi personnel fait avec Autobadge, sans valeur juridique.';

// --- Excel ---

type Cellule = string | { n: number; s: number } | { lien: string };
const lettre = (i: number) => String.fromCharCode(65 + i);
function feuille(lignes: Cellule[][], largeurs: number[], gras: number[]) {
  const liens: string[] = [];
  const rangs = lignes.map((l, r) => `<row r="${r + 1}">${l.map((c, i) => {
    const ref = `${lettre(i)}${r + 1}`, g = gras.includes(r);
    if (typeof c === 'object' && 'n' in c) return `<c r="${ref}" s="${c.s + (g ? 10 : 0)}"><v>${c.n}</v></c>`;
    if (typeof c === 'object') { liens.push(`${ref}|${c.lien}`); return `<c r="${ref}" s="5" t="inlineStr"><is><t>Voir la carte</t></is></c>`; }
    return c ? `<c r="${ref}" s="${g ? 10 : 0}" t="inlineStr"><is><t xml:space="preserve">${x(c)}</t></is></c>` : g ? `<c r="${ref}" s="10"/>` : '';
  }).join('')}</row>`).join('');
  const R = 'http://schemas.openxmlformats.org';
  return {
    xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${R}/spreadsheetml/2006/main" xmlns:r="${R}/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${largeurs.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rangs}</sheetData>${liens.length ? `<hyperlinks>${liens.map((l, i) => `<hyperlink ref="${l.split('|')[0]}" r:id="rId${i + 1}"/>`).join('')}</hyperlinks>` : ''}</worksheet>`,
    rels: liens.length ? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${R}/package/2006/relationships">${liens.map((l, i) => `<Relationship Id="rId${i + 1}" Type="${R}/officeDocument/2006/relationships/hyperlink" Target="${x(l.slice(l.indexOf('|') + 1))}" TargetMode="External"/>`).join('')}</Relationships>` : undefined,
  };
}

export function excel(d: Donnees, js: Journee[], t: number): Uint8Array {
  // Styles : 1 date, 2 heure, 3 durée, 4 solde en heures, 5 lien ; +10 = gras sur fond jaune.
  const D = (m: number): Cellule => ({ n: m / 1440, s: 3 }), H = (h: number): Cellule => { const q = new Date(h); return { n: (q.getHours() * 60 + q.getMinutes()) / 1440, s: 2 }; };
  const serie = (j: string): Cellule => { const [a, m, n] = j.split('-').map(Number); return { n: Date.UTC(a, m - 1, n) / 864e5 + 25569, s: 1 }; };
  const carte = (b?: Borne): Cellule => (b?.position ? { lien: lienCarte(b.position) } : '');
  const finis = js.filter((j) => j.fin), T = bilan(d, finis, t);
  const jours: Cellule[][] = [
    ['Date', 'Jour', 'Arrivée', 'Départ', 'Pause', 'Durée', 'Heures supp.', 'Lieu d’arrivée', 'Carte arrivée', 'Lieu de départ', 'Carte départ', 'Remarque'],
    ...js.map((j): Cellule[] => {
      const c = compter(j, d.reglages, t), s = supp(d, j, t);
      return [serie(j.jour), JOURS[numJour(j.jour)], H(j.debut.heure), j.fin ? H(j.fin.heure) : '', j.fin ? D(c.pauses + c.deduite) : '', j.fin ? D(c.travail) : '', j.fin && s ? D(s) : '',
        j.debut.lieu ?? '', carte(j.debut), j.fin?.lieu ?? '', carte(j.fin), remarque(j)];
    }),
    ['Total', '', '', '', '', D(T.travail), D(T.supp), '', '', '', '', ''],
  ];
  const f1 = feuille(jours, [12, 7, 9, 9, 8, 8, 13, 22, 14, 22, 14, 46], [0, jours.length - 1]);
  const groupe = (par: (j: string) => string) => {
    const l = grouper(d, finis, par, t);
    const rang = (n: string, b: Bilan): Cellule[] => [n, { n: b.finis, s: 0 }, D(b.prevu), D(b.travail), D(b.supp), { n: Math.round(b.ecart / 0.6) / 100, s: 4 }];
    return feuille([['Période', 'Jours', 'Prévu', 'Travaillé', 'Heures supp.', 'Solde (heures)'], ...l.map((b) => rang(b.nom, b)), rang('Total', T)], [20, 8, 10, 10, 13, 15], [0, l.length + 1]);
  };
  const fs = [f1, groupe(parSemaine), groupe(parMois)], noms = ['Pointages', 'Par semaine', 'Par mois'];
  const R = 'http://schemas.openxmlformats.org', X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const nf = [0, 14, 20, 164, 165, 0], xf = (i: number, g: boolean) => `<xf numFmtId="${nf[i]}" fontId="${g ? 1 : i === 5 ? 2 : 0}" fillId="${g ? 2 : 0}" borderId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`;
  const styles = `${X}<styleSheet xmlns="${R}/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="[h]:mm"/><numFmt numFmtId="165" formatCode="+0.00;-0.00;0.00"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFC92E"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="16">${Array.from({ length: 16 }, (_, i) => xf(i % 10 > 5 ? 0 : i % 10, i >= 10)).join('')}</cellXfs></styleSheet>`;
  const z: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`${X}<Types xmlns="${R}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${fs.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    '_rels/.rels': strToU8(`${X}<Relationships xmlns="${R}/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`${X}<workbook xmlns="${R}/spreadsheetml/2006/main" xmlns:r="${R}/officeDocument/2006/relationships"><sheets>${noms.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`${X}<Relationships xmlns="${R}/package/2006/relationships">${fs.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId9" Type="${R}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    'xl/styles.xml': strToU8(styles),
  };
  fs.forEach((f, i) => {
    z[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(f.xml);
    if (f.rels) z[`xl/worksheets/_rels/sheet${i + 1}.xml.rels`] = strToU8(f.rels);
  });
  return zipSync(z);
}

// --- PDF : une page web que le téléphone imprime ---

export function html(d: Donnees, js: Journee[], titre: string, t: number): string {
  const finis = js.filter((j) => j.fin), T = bilan(d, finis, t), S = (m: number) => (m > 0 ? '+' : '') + hm(m);
  const carte = (b?: Borne) => (b?.position ? `<a href="${x(lienCarte(b.position))}">${x(b.lieu ?? 'Carte')}</a>` : b ? 'sans position' : '');
  const rang = (n: string, b: Bilan) => `<td>${n}</td><td>${b.finis}</td><td>${hm(b.prevu)}</td><td>${hm(b.travail)}</td><td>+${hm(b.supp)}</td><td>${S(b.ecart)}</td>`;
  const mois = grouper(d, finis, parMois, t), tous = [...new Set(js.map((j) => parMois(j.jour)))];
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${x(titre)}</title><style>
@page{margin:14mm}body{font:11px/1.35 Helvetica,Arial,sans-serif;color:#14161F;margin:0}h1{font-size:24px;margin:0}h2{font-size:16px;margin:0 0 8px;break-before:page}p{margin:4px 0}
.g{display:flex;gap:60px;margin:16px 0 6px}.g b{display:block;font-size:32px}table{border-collapse:collapse;width:100%;margin-top:10px}thead{display:table-header-group}tr{break-inside:avoid}
th{background:#14161F;color:#fff;text-align:left}th,td{padding:5px 6px;border-bottom:1px solid #ddd}tfoot td{background:#FFC92E;font-weight:bold}a{color:#0563C1}.n{color:#555}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style>
<h1>Relevé d’heures</h1><p>${x(titre)}</p><div class="g"><div>Heures travaillées<b>${hm(T.travail)}</b></div><div>Heures supplémentaires<b>+${hm(T.supp)}</b></div></div>
<p>${T.finis} jour${T.finis > 1 ? 's' : ''}, ${hm(T.prevu)} prévues, solde ${S(T.ecart)}.</p>
<table><thead><tr><th>Mois<th>Jours<th>Prévu<th>Travaillé<th>Heures supp.<th>Solde</tr></thead><tbody>${mois.map((b) => `<tr>${rang(b.nom, b)}</tr>`).join('')}</tbody><tfoot><tr>${rang('Total', T)}</tr></tfoot></table><p class="n">${AVIS}</p>
${tous.map((m) => {
    const b = mois.find((q) => q.nom === m);
    return `<h2>${m}</h2><table><thead><tr><th>Date<th>Arrivée<th>Lieu<th>Départ<th>Lieu<th>Pause<th>Durée<th>Supp.<th>Remarque</tr></thead><tbody>${js.filter((j) => parMois(j.jour) === m).map((j) => {
      const c = compter(j, d.reglages, t), s = supp(d, j, t);
      return `<tr><td>${JOURS[numJour(j.jour)]} ${fr(j.jour)}<td>${hh(j.debut.heure)}<td>${carte(j.debut)}<td>${j.fin ? hh(j.fin.heure) : ''}<td>${carte(j.fin)}<td>${j.fin ? hm(c.pauses + c.deduite) : ''}<td>${j.fin ? hm(c.travail) : ''}<td>${j.fin && s ? `+${hm(s)}` : ''}<td class="n">${x(remarque(j))}</tr>`;
    }).join('')}</tbody>${b ? `<tfoot><tr><td>Total<td><td><td><td><td><td>${hm(b.travail)}<td>+${hm(b.supp)}<td></tr></tfoot>` : ''}</table>`;
  }).join('')}</html>`;
}
