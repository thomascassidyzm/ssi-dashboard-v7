#!/usr/bin/env node
'use strict';
// cs #513 Part B (read-only, offline): for seeds 22-30, compare a saved live read (argv[2]) with the rows the
// #374 plan produces (a) at the commit that applied them (221667271, via the old check.json drop list) and
// (b) at HEAD (after #464 unheld seeds 20/21 and regenerated). Prints live-only and plan-only rows, the
// last_edit_event_id set and the newest updated_at per seed. No DB access.
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const T = require(path.join(ROOT, 'tools/course-optimization/bre-rebuild-374.cjs'));
const live = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const norm = (s) => String(s || '').toLowerCase().replace(/[.,?!]/g, '').replace(/\s+/g, ' ').trim();
const dropAt = (chk) => new Set(chk.dropped.map((d) => `${d.lego}|${d.target}`));
const chkHead = JSON.parse(fs.readFileSync(path.join(ROOT, 'ops/bre-rebuild-374/check.json')));
const chkOld = JSON.parse(execFileSync('git', ['show', '221667271:ops/bre-rebuild-374/check.json'], { cwd: ROOT }));
const { seeds } = T.parse();
const out = [];
for (let n = 22; n <= 30; n++) {
  const s = seeds.get(n); const L = live.seeds.find((x) => x.seed_number === n);
  const liveSet = new Set(); const evs = new Set(); let newest = L.updated_at;
  evs.add(`seed:${L.last_edit_event_id}`);
  for (const l of L.legos) { liveSet.add(`L|${l.lego_id}|${norm(l.target_text)}|${norm(l.known_text)}`); evs.add(`lego:${l.last_edit_event_id}`); if (l.updated_at > newest) newest = l.updated_at;
    for (const p of l.basket_phrases || []) { liveSet.add(`P|${l.lego_id}|${norm(p.target_text)}|${norm(p.known_text)}`); evs.add(`phrase:${p.last_edit_event_id}`); if (p.updated_at > newest) newest = p.updated_at; } }
  const planSet = (drop) => { const r = T.rowsFor(s, drop); const m = new Set();
    for (const l of r.legoRows) m.add(`L|${l.lego_id || `S${String(n).padStart(4, '0')}L${String(l.lego_index).padStart(2, '0')}`}|${norm(l.target_text)}|${norm(l.known_text)}`);
    for (const p of r.phraseRows) m.add(`P|${p.lego_id || p.id.split(':')[1].slice(0, 8)}|${norm(p.target_text)}|${norm(p.known_text)}`); return m; };
  const row = { seed: n, seed_text_live: L.known_text, edit_events: [...evs], newest_updated_at: newest };
  for (const [name, chk] of [['plan_at_apply_221667271', chkOld], ['plan_at_HEAD', chkHead]]) {
    const ps = planSet(dropAt(chk));
    row[name] = { live_only: [...liveSet].filter((k) => !ps.has(k)), plan_only: [...ps].filter((k) => !liveSet.has(k)) };
  }
  out.push(row);
}
console.log(JSON.stringify(out, null, 1));
