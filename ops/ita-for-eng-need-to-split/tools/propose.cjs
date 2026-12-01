#!/usr/bin/env node
'use strict';
// cs #498: OFFLINE. From candidates.tsv (+ the same course dump) propose the known-side rewrite for every row whose
// English says need/needs/needed and whose Italian uses dovere for it; flag the reverse rows; resolve intro examples.
// Every proposal is then read back by hand; overrides live in ../decisions.cjs (applied here, last word).
// usage: node propose.cjs <dump.json> <candidates.tsv> <out-dir>
const fs = require('fs');
const path = require('path');
const [dumpPath, candPath, outDir] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(dumpPath, 'utf8'));
const decisions = require('../decisions.cjs');
const lines = fs.readFileSync(candPath, 'utf8').trim().split('\n');
const head = lines.shift().split('\t');
const cand = lines.map((l) => Object.fromEntries(l.split('\t').map((v, i) => [head[i], v])));

// need -> have, keeping the person and tense the English already carries
function needToHave(en) {
  return en
    .replace(/\bneeds to\b/g, 'has to').replace(/\bneeded to\b/g, 'had to').replace(/\bneed to\b/g, 'have to')
    .replace(/\bNeeds to\b/g, 'Has to').replace(/\bNeeded to\b/g, 'Had to').replace(/\bNeed to\b/g, 'Have to')
    .replace(/\b(we|I|you|they) (just )?need$/i, (m, p, j) => `${p} ${j || ''}have to`).replace(/^needs to$/, 'has to');
}
// have -> need (reverse rows, bisogno under have to)
function haveToNeed(en) { return en.replace(/\bhad to\b/g, 'needed to').replace(/\bhas to\b/g, 'needs to').replace(/\b(I'll|I will) have to\b/g, 'I need to').replace(/\bhave to\b/g, 'need to'); }

const out = [];
for (const r of cand) {
  const it = r.it; const dov = /dovere/.test(it); const bis = /bisogno/.test(it);
  const base = { type: r.type, id: r.id, seed: +r.seed, lego: r.lego, known_old: r.known, target: r.target, it_forms: it, extra: r.extra };
  if (r.type === 'intro') continue; // handled below
  if (r.en === 'need' && dov && !bis) out.push({ ...base, cls: 'need/dovere', action: 'change', known_new: needToHave(r.known) });
  else if (r.en === 'need' && dov && bis) out.push({ ...base, cls: 'need/both', action: 'manual', known_new: '' });
  else if (r.en === 'need' && bis) out.push({ ...base, cls: 'need/bisogno', action: 'keep', known_new: '' });
  else if (r.en === 'have' && bis) out.push({ ...base, cls: 'have/bisogno', action: 'change', known_new: haveToNeed(r.known) });
  else if (r.en === 'have' && dov) out.push({ ...base, cls: 'have/dovere', action: 'keep', known_new: '' });
  else if (r.en === 'need' || r.en === 'have') out.push({ ...base, cls: `${r.en}/other`, action: 'out-of-scope', known_new: '' });
  else out.push({ ...base, cls: 'dovere-not-need', action: 'out-of-scope', known_new: '' });
}
// intros: the example in "as in — '<example>'" is the English of some row; find it and read its Italian
const allRows = [...d.seeds.map((s) => ({ k: s.known_text, t: s.target_text })), ...d.legos.map((l) => ({ k: l.known_text, t: l.target_text })), ...d.phrases.map((p) => ({ k: p.known_text, t: p.target_text }))];
const norm = (s) => (s || '').toLowerCase().replace(/[.,!?;:'’"]/g, '').replace(/\s+/g, ' ').trim();
const byKnown = new Map(); for (const r of allRows) { const k = norm(r.k); if (!byKnown.has(k)) byKnown.set(k, new Set()); byKnown.get(k).add(r.t); }
for (const r of cand.filter((c) => c.type === 'intro')) {
  const m = r.known.match(/as in — '(.*)', is:/); const ex = m ? m[1] : null;
  const gloss = (r.known.match(/^The Italian for: '(.*?)'(,| as in)/) || [])[1] || '';
  const its = ex ? [...(byKnown.get(norm(ex)) || [])] : [];
  const itj = its.join(' / ');
  const exDov = /\b(dev[oiea]|devono|dobbiamo|dovete|dovev\w+|dovr\w+|debb\w+|dovess\w+|dovut\w)\b/i.test(itj); const exBis = /\bbisogno\b/i.test(itj);
  const needInGloss = /\bneed/i.test(gloss); const needInEx = ex && /\bneed/i.test(ex); const haveInEx = ex && /\bhave (got )?to|has to|had to|must\b/i.test(ex);
  const base = { type: 'intro', id: r.id, seed: +r.seed, lego: r.lego, known_old: r.known, target: r.target, it_forms: `example Italian: ${itj || '(no row with that English)'}`, extra: r.extra };
  if ((needInEx && exDov && !exBis) || (needInGloss && /dov|dev|dobb|debb/.test(r.target))) out.push({ ...base, cls: 'intro need/dovere', action: 'change', known_new: needToHave(r.known) });
  else if (haveInEx && exBis && !exDov) out.push({ ...base, cls: 'intro have/bisogno', action: 'change', known_new: haveToNeed(r.known) });
  else if (!its.length) out.push({ ...base, cls: 'intro unresolved', action: 'manual', known_new: '' });
  else out.push({ ...base, cls: 'intro ok', action: 'keep', known_new: '' });
}
// hand decisions win
for (const o of out) { const h = decisions[o.id]; if (h) Object.assign(o, h, { hand: true }); }
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'rows.json'), JSON.stringify(out, null, 1));
const cols = ['action', 'cls', 'type', 'id', 'seed', 'lego', 'known_old', 'known_new', 'target', 'it_forms', 'note'];
fs.writeFileSync(path.join(outDir, 'rows.tsv'), [cols.join('\t'), ...out.sort((a, b) => a.seed - b.seed || a.id.localeCompare(b.id)).map((o) => cols.map((c) => String(o[c] ?? '')).join('\t'))].join('\n') + '\n');
const c = {}; for (const o of out) c[`${o.action} ${o.cls}`] = (c[`${o.action} ${o.cls}`] || 0) + 1; console.log(c);
