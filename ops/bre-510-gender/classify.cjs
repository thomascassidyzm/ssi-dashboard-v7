#!/usr/bin/env node
'use strict';
// cs #513 Part A: classify every bre_for_fra 1-300 row (outside the #464 seeds and Part B's 22-30) whose Breton
// marks his/her (or him/her/it) — offline, from a saved live read (argv[2]). Writes census.json + table.md body.
// Verdicts are judgement, written here as rules so they can be re-run: see VERDICT below.
const fs = require('fs');
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const EXCL = new Set([20, 21, 52, 53, 136, 176, 177, 241, 242, 244]);
const PARTB = new Set([22, 23, 24, 25, 26, 27, 28, 29, 30]);
const rows = [];
for (const s of d.seeds) { const n = s.seed_number; if (n < 1 || n > 300) continue;
  rows.push({ seed: n, kind: 'seed', id: s.seed_id, known: s.known_text, target: s.target_text, kaud: s.known_audio_id });
  for (const l of s.legos || []) { rows.push({ seed: n, kind: 'LEGO', id: l.lego_id, known: l.known_text, target: l.target_text, kaud: l.known_audio_id, comps: l.components });
    for (const c of l.components || []) rows.push({ seed: n, kind: 'component', id: l.lego_id + ' comp', known: c.known, target: c.target });
    for (const p of l.basket_phrases || []) rows.push({ seed: n, kind: p.phrase_role || 'phrase', id: p.id.replace('bre_for_fra:', ''), known: p.known_text, target: p.target_text, kaud: p.known_audio_id }); } }
const W = (re) => new RegExp(`(?<![\\p{L}'’])(?:${re})(?![\\p{L}'’])`, 'iu');
const BR = W("dezhañ|dezhi|anezhañ|anezhi|gantañ|ganti|ennañ|enni|digantañ|diganti|evitañ|eviti|outañ|outi|warnañ|warni|en deus|he deus|en doa|he doa|en dije|he dije|he|hec'h|e vignon|e anv|hi");
const FRAMB = W("son|sa|ses|lui|leur|leurs") ; const FREL = /(^|[^\p{L}])l['’]/u;
const WA = (re) => new RegExp(`(?<![\\p{L}])(?:${re})(?![\\p{L}'’])`, 'iu'); // allows qu'il / s'il / l'homme
const FRG = WA("il|ils|elle|elles|à lui|à elle|avec lui|avec elle|homme|femme|fille|garçon|sœur|frère|mère|père|mon ami|ton ami|amie|quelqu'un");
const TAUGHT = (re) => rows.some((r) => !['component'].includes(r.kind) && W(re).test(r.target));
const anezhiTaught = TAUGHT('anezhi'), enniTaught = TAUGHT('enni'), gantiTaught = TAUGHT('ganti');
function verdict(r) {
  const t = r.target, k = r.known;
  if (r.kind === 'component') return ['not prompted', 'component gloss: components are never introduced or prompted'];
  if (/hag-eñ/i.test(t) && !BR.test(t.replace(/hag-eñ/gi, ''))) return null; // "whether", not a pronoun
  if (!BR.test(t)) return null;
  if (W('anezhañ').test(t) && !W('dezhañ|dezhi|gantañ|ganti|he|hec\x27h|en deus|he deus').test(t)) {
    if (W('le').test(k)) return ['clear', 'French "le" is masculine/neuter = anezhañ'];
    if (FREL.test(k)) return ['clear', `French l' = neuter "it" (a thing, not a person); anezhi is taught nowhere in 1-300${anezhiTaught ? ' (CHECK: it is!)' : ''}, so l' has one answer`];
    if (/dont/.test(k)) return ['clear', '"dont" → anezhañ refers back to a thing (ar pezh / an istor); not a his/her prompt'];
  }
  if (W('ennañ').test(t) && WA('y|en lui').test(k)) return ['clear', `"y" = ennañ (it); enni is taught nowhere in 1-300${enniTaught ? ' (CHECK)' : ''}`];
  if (W('gantañ').test(t) && !gantiTaught && /avec (qui|lui)/.test(k)) return ['clear', '"avec lui"/"avec qui" = gantañ; ganti is taught nowhere in 1-300, so one answer'];
  if (FRG.test(k)) {
    if (/quelqu'un/.test(k) && !WA("il|elle|homme|femme|mon ami|lui").test(k)) return ['clear (generic masculine)', '"quelqu\'un" is grammatically masculine in French and unan bennak takes the masculine in Breton; seed 236 marks the feminine with its own "qu\'elle"'];
    return ['clear', 'the French already shows the gender (il/elle/à lui/à elle/homme/femme…)'];
  }
  if (FRAMB.test(k)) return ['AMBIGUOUS', 'son/sa/ses/lui with no gender shown'];
  return ['AMBIGUOUS', 'Breton marks the gender; the French shows none'];
}
const out = []; const tally = {};
for (const r of rows) { const v = verdict(r); if (!v) continue;
  const scope = EXCL.has(r.seed) ? 'excluded (#464)' : PARTB.has(r.seed) ? 'excluded (Part B)' : 'in scope';
  const o = { ...r, comps: undefined, scope, verdict: v[0], why: v[1] }; out.push(o);
  const key = `${scope} / ${v[0]}`; tally[key] = (tally[key] || 0) + 1; }
const inScope = rows.filter((r) => !EXCL.has(r.seed) && !PARTB.has(r.seed));
const res = { read: process.argv[2].split('/').pop(), rows_1_300: rows.length, rows_in_scope: inScope.length, rows_in_scope_prompted: inScope.filter((r) => r.kind !== 'component').length,
  french_son_sa_ses_lui_in_scope: inScope.filter((r) => r.kind !== 'component' && FRAMB.test(r.known)).map((r) => `${r.id}: ${r.known}`), taught: { anezhi: anezhiTaught, enni: enniTaught, ganti: gantiTaught }, tally, rows: out };
fs.writeFileSync('census.json', JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ...res, rows: undefined }, null, 1));
for (const o of out.filter((x) => x.scope === 'in scope' && /AMBIG|generic/.test(x.verdict))) console.log(o.verdict, '|', o.id, '|', o.known, '|', o.target);
