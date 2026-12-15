#!/usr/bin/env node
'use strict';
// POST /api/production/cym_sv2_for_eng/edit-batch (dry run unless APPLY_CONFIRM=1).
const fs = require('fs');
const COURSE = 'cym_sv2_for_eng';
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
const ID = `${COURSE}:S0108L03B04`;
const OLD = { known_text: 'I’m from China', target_text: 'dw i’n dod o dseina' };
const NEW = { target_text: 'dw i’n dod o Dseina' };
const ops = [{ op: 'phrase.update', phrase_id: ID, expect: OLD, set: NEW }];
async function main() {
  const post = async (body) => { const r = await fetch(`${POPTY}/api/production/${COURSE}/edit-batch`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'sv2-dseina-capital (cs #945)' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const dry = await post({ ops });
  console.log('dry run', dry.status, JSON.stringify(dry.body).slice(0, 1500));
  if (dry.status !== 200 || process.env.APPLY_CONFIRM !== '1') return;
  const ap = await post({ ops, apply: true });
  fs.writeFileSync(process.env.RESULT_FILE || '/dev/null', JSON.stringify({ ops, result: ap }, null, 1));
  console.log('APPLIED', ap.status, 'event', ap.body.event_id, 'undo', ap.body.undo_file, ap.body.error || '');
}
main().catch((e) => { console.error(e.message); process.exit(1); });
