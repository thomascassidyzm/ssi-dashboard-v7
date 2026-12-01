#!/usr/bin/env node
'use strict';
// cs #498: OFFLINE candidate finder for the ita_for_eng "I need to" (avere bisogno di) / "I have to" (dovere) split.
// Reads a JSON file written by tools/course-optimization/course-dump-readonly-2026-10-14.cjs (no database access here).
// Emits every seed / LEGO / phrase / intro whose English carries need|have to|must|got to OR whose Italian carries a
// form of dovere / bisogno / servire / necessario, with the Italian verb form classified by person and tense.
// The regex is only a net: every row it emits is read back by hand (canon R0.13) in decisions.cjs.
// usage: node candidates.cjs <dump.json> <out.tsv>
const fs = require('fs');
const [dumpPath, out] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(dumpPath, 'utf8'));

const EN_NEED = /\b(need|needs|needed|needing)\b/i;
const EN_HAVE = /\b(have|has|had|having)\s+(got\s+)?to\b|\b(must|mustn't)\b|\bgot\s+to\b|\bgotta\b/i;
// dovere: person + tense
const DOV = [
  [/\bdevo\b/, '1s', 'pres'], [/\bdevi\b/, '2s', 'pres'], [/\bdeve\b/, '3s', 'pres'],
  [/\bdobbiamo\b/, '1p', 'pres'], [/\bdovete\b/, '2p', 'pres'], [/\bdevono\b/, '3p', 'pres'],
  [/\bdovevo\b/, '1s', 'impf'], [/\bdovevi\b/, '2s', 'impf'], [/\bdoveva\b/, '3s', 'impf'],
  [/\bdovevamo\b/, '1p', 'impf'], [/\bdovevate\b/, '2p', 'impf'], [/\bdovevano\b/, '3p', 'impf'],
  [/\bdovrò\b/, '1s', 'fut'], [/\bdovrai\b/, '2s', 'fut'], [/\bdovrà\b/, '3s', 'fut'],
  [/\bdovremo\b/, '1p', 'fut'], [/\bdovrete\b/, '2p', 'fut'], [/\bdovranno\b/, '3p', 'fut'],
  [/\bdovrei\b/, '1s', 'cond'], [/\bdovresti\b/, '2s', 'cond'], [/\bdovrebbe\b/, '3s', 'cond'],
  [/\bdovremmo\b/, '1p', 'cond'], [/\bdovreste\b/, '2p', 'cond'], [/\bdovrebbero\b/, '3p', 'cond'],
  [/\bdebba\b/, '1s/2s/3s', 'subj'], [/\bdobbiate\b/, '2p', 'subj'], [/\bdebbano\b/, '3p', 'subj'],
  [/\bdovessi\b/, '1s/2s', 'impsubj'], [/\bdovesse\b/, '3s', 'impsubj'], [/\bdovessimo\b/, '1p', 'impsubj'], [/\bdovessero\b/, '3p', 'impsubj'],
  [/\bdovut[oaie]\b/, '?', 'pp'], [/\bdover(e|lo|la|li|le|ne|ci|ti|mi|si|vi)?\b/, '-', 'inf'],
];
const AVERE = [
  [/\bho\b/, '1s', 'pres'], [/\bhai\b/, '2s', 'pres'], [/\bha\b/, '3s', 'pres'], [/\babbiamo\b/, '1p', 'pres'],
  [/\bavete\b/, '2p', 'pres'], [/\bhanno\b/, '3p', 'pres'], [/\bavevo\b/, '1s', 'impf'], [/\bavevi\b/, '2s', 'impf'],
  [/\baveva\b/, '3s', 'impf'], [/\bavevamo\b/, '1p', 'impf'], [/\bavevate\b/, '2p', 'impf'], [/\bavevano\b/, '3p', 'impf'],
  [/\bavrò\b/, '1s', 'fut'], [/\bavrai\b/, '2s', 'fut'], [/\bavrà\b/, '3s', 'fut'], [/\bavremo\b/, '1p', 'fut'],
  [/\bavrei\b/, '1s', 'cond'], [/\bavresti\b/, '2s', 'cond'], [/\bavrebbe\b/, '3s', 'cond'],
  [/\babbia\b/, '1s/2s/3s', 'subj'], [/\bavessi\b/, '1s/2s', 'impsubj'], [/\bavesse\b/, '3s', 'impsubj'],
  [/\bavere\b/, '-', 'inf'],
];
const lc = (s) => (s || '').toLowerCase();
function dovForms(it) { const t = lc(it); return DOV.filter(([re]) => re.test(t)).map(([, p, tn]) => `dovere:${p}:${tn}`); }
function bisForms(it) {
  const t = lc(it); if (!/\bbisogno\b/.test(t)) return [];
  const before = t.slice(0, t.indexOf('bisogno'));
  const hits = AVERE.map(([re, p, tn]) => { const m = [...before.matchAll(new RegExp(re.source, 'g'))].pop(); return m ? [m.index, p, tn] : null; }).filter(Boolean).sort((a, b) => b[0] - a[0]);
  return [`bisogno:${hits[0] ? hits[0][1] + ':' + hits[0][2] : '?'}`];
}
function otherForms(it) { const t = lc(it); const o = []; if (/\bserv(e|ono|iva|ivano|irà|irebbe)\b/.test(t)) o.push('servire'); if (/\bnecessari[oaie]\b/.test(t)) o.push('necessario'); if (/\bbisogna\b/.test(t)) o.push('bisogna'); return o; }

const rows = [];
const push = (type, id, seed, lego, known, target, extra = '') => {
  const en = EN_NEED.test(known) ? 'need' : EN_HAVE.test(known) ? 'have' : '';
  const enBoth = EN_NEED.test(known) && EN_HAVE.test(known) ? 'need+have' : en;
  const it = [...dovForms(target), ...bisForms(target), ...otherForms(target)];
  if (!enBoth && !it.length) return;
  rows.push([type, id, seed, lego, enBoth || '-', it.join(',') || '-', known, target, extra]);
};
for (const s of d.seeds) push('seed', `seed${s.seed_number}`, s.seed_number, '', s.known_text, s.target_text);
for (const l of d.legos) push('lego', l.lego_id, l.seed_number, l.lego_id, l.known_text, l.target_text, l.is_new ? 'new' : 'old');
const legoById = new Map(d.legos.map((l) => [l.lego_id, l]));
for (const p of d.phrases) push(p.phrase_role === 'build' ? 'build' : p.phrase_role === 'use' ? 'use' : (p.phrase_role || 'phrase'), p.target_phrase_id || p.id, p.seed_number, p.lego_id || '', p.known_text, p.target_text, `uuid=${p.id}`);
for (const c of d.intros) { const l = legoById.get(c.lego_id); if (!l) continue; const t = (c.text || '').replace(/<[^>]+>/g, '').trim(); if (EN_NEED.test(t) || EN_HAVE.test(t)) push('intro', `intro:${c.lego_id}`, l.seed_number, c.lego_id, t, l.target_text, `audio=${c.audio_id}`); }
fs.writeFileSync(out, ['type\tid\tseed\tlego\ten\tit\tknown\ttarget\textra', ...rows.map((r) => r.join('\t'))].join('\n') + '\n');
console.log(`${rows.length} candidate rows → ${out}`);
