#!/usr/bin/env node
'use strict';
// north-ty-bwyta-apply-490.cjs — Aran's ruling (2026-12-07, job #490), cym_nv2_for_eng (North) ONLY:
// "Let's adjust to ty bwyta throughout in the north, you hear it much more often than bwyty."
// restaurant = 'tŷ bwyta', never 'bwyty'; the mutation follows the context (i/am fwyty -> i/am dŷ bwyta).
// Explicit before->after pairs (LEGO S1156L02 + its 13 practice phrases); a row whose live target text is
// not the expected BEFORE is refused (edit-batch `expect`). Punctuation and English are untouched.
// The spoken words change, so this is a PLAIN row edit: the text-change trigger unlinks the clip and the
// booth Re-record card computes the old take as an orphan. Nothing is queued by hand, no TTS.
// Seed S1156's own sentence and the C02 component row are NOT here: they go to Aran for a one-word OK.
//   node north-ty-bwyta-apply-490.cjs --out <dir> [--tiles | --round2] [--apply]
const fs = require('fs');
const path = require('path');
const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'aran-watson-490-north-ty-bwyta';
const COURSE = 'cym_nv2_for_eng';
const P = (s) => `${COURSE}:${s}`;

const LEGO = {
  lego_id: 'S1156L02',
  before: { target_text: 'i fwyty', components: [{ known: 'to', target: 'i' }, { known: 'restaurant', target: 'fwyty' }] },
  after: { target_text: 'i dŷ bwyta', components: [{ known: 'to', target: 'i' }, { known: 'restaurant', target: 'dŷ bwyta' }] },
};

const PHRASES = [
  [P('S1156L02B01'), 'i fwyty heno', 'i dŷ bwyta heno'],
  [P('S1156L02B02'), 'dod yn ôl i fwyty fel hyn', 'dod yn ôl i dŷ bwyta fel hyn'],
  [P('S1156L02B03'), 'dod yn ôl nes ymlaen i fwyty', 'dod yn ôl nes ymlaen i dŷ bwyta'],
  [P('S1156L02B04'), 'mae’n amser mynd i fwyty', 'mae’n amser mynd i dŷ bwyta'],
  [P('S1156L02U01'), 'dw i isio dod yn ôl i fwyty fel hyn', 'dw i isio dod yn ôl i dŷ bwyta fel hyn'],
  [P('S1156L02U02'), 'dydy o ddim isio dod yn ôl i fwyty heno', 'dydy o ddim isio dod yn ôl i dŷ bwyta heno'],
  [P('S1156L02U03'), 'mae’n amser mynd i fwyty rŵan', 'mae’n amser mynd i dŷ bwyta rŵan'],
  [P('S1156L02U04'), 'dw i’n gobeithio dod yn ôl i fwyty wythnos nesa’', 'dw i’n gobeithio dod yn ôl i dŷ bwyta wythnos nesa’'],
  [P('S1156L02U05'), 'dan ni isio dod yn ôl i fwyty ar ôl i ni orffen', 'dan ni isio dod yn ôl i dŷ bwyta ar ôl i ni orffen'],
  [P('S1156L02U06'), 'diolch yn fawr, ond dw i ddim isio dod yn ôl i fwyty yfory', 'diolch yn fawr, ond dw i ddim isio dod yn ôl i dŷ bwyta yfory'],
  [P('S1162L02U05'), 'felly be’ ti’n meddwl am fwyty heno?', 'felly be’ ti’n meddwl am dŷ bwyta heno?'],
  [P('S1181L02U01'), 'nos Sadwrn rhaid i mi fynd â ffrind i fwyty', 'nos Sadwrn rhaid i mi fynd â ffrind i dŷ bwyta'],
  [P('S1181L02U02'), 'fydda i ddim yn medru cyfarfod heno achos rhaid i mi fynd â fy mam i fwyty', 'fydda i ddim yn medru cyfarfod heno achos rhaid i mi fynd â fy mam i dŷ bwyta'],
];

/** The only allowed difference between before and after: the restaurant word(s). Punctuation must match. */
function onlyRestaurantChanged(before, after) {
  const norm = (s) => s.replace(/\b[bfm]wyty\b/g, '@').replace(/\b(t|d|nh)ŷ bwyta\b/g, '@');
  return /\b[bfm]wyty\b/.test(before) && !/\b[bfm]wyty\b/.test(after) && norm(before) === norm(after);
}

function opsFor() {
  for (const [id, b, a] of PHRASES) if (!onlyRestaurantChanged(b, a)) throw new Error(`pair ${id} changes more than the restaurant word`);
  return [
    { op: 'lego.update', lego_id: LEGO.lego_id, set: LEGO.after, expect: LEGO.before },
    ...PHRASES.map(([id, b, a]) => ({ op: 'phrase.update', phrase_id: id, set: { target_text: a }, expect: { target_text: b } })),
  ];
}

// A GHOST tile (legoId null) is not recomputed by the LEGO tile refresh, so S1162L02U05 kept ' fwyty'
// after its text changed. --tiles sends only this follow-up op (expect = the whole stale decomposition).
function ghostTileOps(decomposition) {
  const before = decomposition;
  const after = before.map((t) => (t.isGhost && t.legoId == null && t.target === ' fwyty' ? { ...t, target: ' dŷ bwyta' } : t));
  if (JSON.stringify(after) === JSON.stringify(before)) return [];
  return [{ op: 'phrase.update', phrase_id: P('S1162L02U05'), set: { decomposition: after }, expect: { decomposition: before } }];
}

// ROUND 2 (Aran's Watson, 12-07: both held items are covered by "throughout"): the seed sentence changes
// (spoken words: re-record), and the STANDALONE component reads radical 'tŷ bwyta' (Aran 10-23: components
// unmutated, mutated only with the trigger) — both the LEGO's components[] entry and the C02 component row.
const SEED = { seed_number: 1156, before: 'wyt ti isio mynd i fwyty heno?', after: 'wyt ti isio mynd i dŷ bwyta heno?' };
const COMPONENTS_RADICAL = [{ known: 'to', target: 'i' }, { known: 'restaurant', target: 'tŷ bwyta' }];
const C02 = { id: P('S1156L02C02'), before: 'fwyty', after: 'tŷ bwyta' };

function round2Ops(c02Decomposition) {
  if (!onlyRestaurantChanged(SEED.before, SEED.after)) throw new Error('seed pair changes more than the restaurant word');
  const decAfter = (c02Decomposition || []).map((t) => (t.target === 'fwyty' ? { ...t, target: 'tŷ bwyta' } : t));
  return [
    { op: 'seed.update', seed_number: SEED.seed_number, set: { target_text: SEED.after }, expect: { target_text: SEED.before } },
    { op: 'lego.update', lego_id: LEGO.lego_id, set: { components: COMPONENTS_RADICAL }, expect: { target_text: LEGO.after.target_text, components: LEGO.after.components } },
    { op: 'phrase.update', phrase_id: C02.id, set: { target_text: C02.after, ...(c02Decomposition ? { decomposition: decAfter } : {}) },
      expect: { target_text: C02.before, ...(c02Decomposition ? { decomposition: c02Decomposition } : {}) } },
  ];
}

module.exports = { COURSE, LEGO, PHRASES, SEED, C02, COMPONENTS_RADICAL, onlyRestaurantChanged, opsFor, ghostTileOps, round2Ops };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  const apply = argv.includes('--apply');
  const out = arg('--out');
  if (!out) { console.error('usage: --out <dir> [--apply]'); process.exit(2); }
  (async () => {
    let ops = opsFor();
    if (argv.includes('--tiles')) {
      const d = await (await fetch(`${BASE}/api/production/${COURSE}/seeds?status=all`, { headers: { 'x-agent-id': AGENT } })).json();
      const ph = d.seeds.flatMap((s) => (s.legos || []).flatMap((l) => l.basket_phrases || [])).find((x) => x.id === P('S1162L02U05'));
      ops = ghostTileOps(ph.decomposition);
    }
    if (argv.includes('--round2')) {
      const d = await (await fetch(`${BASE}/api/production/${COURSE}/seeds?status=all`, { headers: { 'x-agent-id': AGENT } })).json();
      const ph = d.seeds.flatMap((s) => (s.legos || []).flatMap((l) => l.basket_phrases || [])).find((x) => x.id === C02.id);
      ops = round2Ops(ph && Array.isArray(ph.decomposition) ? ph.decomposition : null);
    }
    fs.mkdirSync(out, { recursive: true });
    const r = await fetch(`${BASE}/api/production/${COURSE}/edit-batch`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify({ ops, apply }) });
    const json = await r.json();
    fs.writeFileSync(path.join(out, `${COURSE}${argv.includes('--tiles') ? '.tiles' : ''}${argv.includes('--round2') ? '.round2' : ''}.${apply ? 'applied' : 'dryrun'}.json`), JSON.stringify(json, null, 1));
    console.log(JSON.stringify({ course: COURSE, ops: ops.length, ok: json.ok, applied: json.applied, results: (json.results || []).length, undo_file: json.undo_file || null, err: json.ok ? undefined : JSON.stringify(json).slice(0, 800) }));
    if (!json.ok) process.exit(1);
  })().catch((e) => { console.error(e); process.exit(1); });
}
