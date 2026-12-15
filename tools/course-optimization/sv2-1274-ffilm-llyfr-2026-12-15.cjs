#!/usr/bin/env node
'use strict';
// cs #1274 (Aran 2026-12-15): S0090L01U01 said "ffilm" (feminine) with "'na" -> now "llyfr" (Deborah approved, 15 Dec 19:52Z).
// Both sides change: known "did you enjoy that film?..." -> "...that book?...". One phrase.update through
// POST /api/production/cym_sv2_for_eng/edit-batch (dry run unless APPLY_CONFIRM=1).
const fs = require('fs');
const COURSE = 'cym_sv2_for_eng';
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
const ID = `${COURSE}:S0090L01U01`;
const OLD = { known_text: 'did you enjoy that film? yes, I enjoyed it', target_text: "wnest ti joio'r ffilm 'na? do, joies i fe" };
const NEW = { known_text: 'did you enjoy that book? yes, I enjoyed it', target_text: "wnest ti joio'r llyfr 'na? do, joies i fe" };
const ops = [{ op: 'phrase.update', phrase_id: ID, expect: OLD, set: NEW }];
async function main() {
  const post = async (body) => { const r = await fetch(`${POPTY}/api/production/${COURSE}/edit-batch`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'sv2-ffilm-llyfr (cs #1274)' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const dry = await post({ ops });
  console.log('dry run', dry.status, JSON.stringify(dry.body).slice(0, 1500));
  if (dry.status !== 200 || process.env.APPLY_CONFIRM !== '1') return;
  const ap = await post({ ops, apply: true });
  fs.writeFileSync(process.env.RESULT_FILE || '/dev/null', JSON.stringify({ ops, result: ap }, null, 1));
  console.log('APPLIED', ap.status, 'event', ap.body.event_id, 'undo', ap.body.undo_file, ap.body.error || '');
}
main().catch((e) => { console.error(e.message); process.exit(1); });
