#!/usr/bin/env node
'use strict';
// cs #785·AS follow-up: the two component rows whose stored tiles still spelled the old Welsh after rulings.cjs
// (C rows carry ghost tiles, not refreshed by the slot re-tile). Ghost tiles set to spell the new text. Same door.
//   node tiles.cjs [--apply]
const fs = require('fs');
const C = 'cym_sv2_for_eng', BASE = process.env.POPTY_URL || 'http://localhost:3470';
const apply = process.argv.includes('--apply');
const g = (t) => ({ known: '', legoId: null, target: t, isGhost: true });
const ops = [
  { op: 'phrase.update', phrase_id: `${C}:S1008L03C02`, set: { decomposition: [g('dw i’n'), g(' meddwl')] }, expect: { target_text: 'dw i’n meddwl' } },
  { op: 'phrase.update', phrase_id: `${C}:S1444L01C01`, set: { decomposition: [g('o’n')] }, expect: { target_text: 'o’n' } },
];
(async () => {
  const r = await (await fetch(`${BASE}/api/production/${C}/edit-batch`, { method: 'POST',
    headers: { 'content-type': 'application/json', 'x-agent-id': 'aran-watson-785AS-deborah-south-rulings-1209' },
    body: JSON.stringify({ ops, apply }) })).json();
  fs.writeFileSync(`${__dirname}/${C}.tiles.${apply ? 'applied' : 'dryrun'}.json`, JSON.stringify(r, null, 1));
  console.log(JSON.stringify({ ok: r.ok, error: r.error, applied: r.applied, event_id: r.event_id }));
})();
