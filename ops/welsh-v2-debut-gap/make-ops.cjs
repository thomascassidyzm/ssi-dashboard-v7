#!/usr/bin/env node
'use strict';
// Job #829 (step 2 of #820): turn the Aran-approved drafts.json into ONE edit-batch body per course for Popty's
// sanctioned door POST /api/admin/course-edit/<course>/edit-batch (sent with tools/agent-admin/call.cjs).
// Reads only Popty's own GET basket route (no database access). Refuses a LEGO that already has BUILD/USE rows,
// so it can never append on top of practice written since the draft. Rows go in with empty audio slots:
// the player skips a phrase without its audio (ssi-learning-app generateLearningScript.ts phraseHasFullAudio),
// and the booth's phrase queue (services/voice-engine/phrase-queue.cjs) serves the empty slots to the cast voices.
//   [APPLY=1] node ops/welsh-v2-debut-gap/make-ops.cjs cym_nv2_for_eng body.json
const { makePhraseId, computeLegoPosition } = require('../../services/course-builder/lib/phrase-structure.cjs');
const course = process.argv[2];
const drafts = require('./drafts.json').courses[course];
if (!drafts) { console.error('unknown course'); process.exit(64); }
const base = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
(async () => {
  const ops = []; const refused = [];
  for (const l of drafts) {
    const seed = Number(l.lego_id.slice(1, 5)); const idx = Number(l.lego_id.slice(6, 8));
    const b = await (await fetch(`${base}/api/production/${course}/lego/${l.lego_id}/basket`)).json();
    const have = b.phrases || [];
    if (have.some((p) => p.phrase_role === 'build' || p.phrase_role === 'use')) { refused.push(l.lego_id); continue; }
    let pos = Math.max(0, ...have.map((p) => p.position || 0));
    for (const [role, list] of [['build', l.build], ['use', l.use]]) {
      list.forEach((ph, i) => {
        pos += 1;
        ops.push({ op: 'phrase.insert', row: {
          id: makePhraseId(course, seed, idx, role, i + 1), seed_number: seed, lego_index: idx, lego_id: l.lego_id,
          position: pos, phrase_role: role, known_text: ph.known, target_text: ph.target,
          word_count: ph.target.split(/\s+/).length, lego_count: 1, connected_lego_ids: [],
          lego_position: computeLegoPosition(ph.target, l.target), introduce: true, status: 'draft',
          metadata: { format: 'build_use', source: 'welsh-v2-debut-gap', job: '#829', drafted_by: '#820', approved_by: 'Aran 2026-12-09' } } });
      });
    }
  }
  if (refused.length) console.error(`REFUSED (already has BUILD/USE): ${refused.join(', ')}`);
  console.error(`${ops.length} ops for ${drafts.length - refused.length} LEGOs`);
  require("fs").writeFileSync(process.argv[3], JSON.stringify({ ops, apply: process.env.APPLY === "1" }));
  require("../../services/shared/changeset.cjs").write(process.argv[3].replace(/\.json$/, ".changeset.jsonl"), { course, job: "#829·AS", why: "Aran-approved debut BUILD/USE practice (#820 drafts, S0056L01 fixed)" }, ops);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
// The edit door refuses >100 ops (BULK_EDIT): the body is also written as a changeset for
// tools/changeset/apply-changeset.cjs (batches of 25, governed, idempotent ledger).
