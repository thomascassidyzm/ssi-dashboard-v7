#!/usr/bin/env node
'use strict';
// #753·AS: render audio for the fra_for_zho fix (plan d/ecff94d1, changeset applied 8 Dec by #974·AR) through Popty's
// ONE audio route (POST :3470/api/audio/render). LIVE-ROW PRECHECK: a text is rendered only if the live row (Popty
// GET /api/production/fra_for_zho/seeds) still carries exactly the text the changeset set; drift is reported, never rendered.
// Usage: node tools/audio/fra-zho-fix-render-753.cjs [--go]   (default: dry-run through the route, spends nothing)
const fs = require('fs'), path = require('path');
const POPTY = process.env.POPTY_URL || 'http://localhost:3470';
const GO = process.argv.includes('--go');
const cs = path.join(__dirname, '../../ops/fra-zho-fix-519/fra_for_zho.changeset.jsonl');
const ops = fs.readFileSync(cs, 'utf8').trim().split('\n').slice(1).map(JSON.parse);
(async () => {
  const j = await (await fetch(`${POPTY}/api/production/fra_for_zho/seeds`)).json();
  const phr = new Map(), leg = new Map();
  for (const s of j.seeds) for (const l of s.legos || []) { leg.set(l.lego_id, l); for (const p of l.basket_phrases || []) phr.set(p.id, p); }
  const want = new Map(); const drift = [];
  const add = (role, text, lego, id) => { if (text) want.set(role + '\u0001' + text, { role, text, lego, id }); };
  for (const o of ops) {
    if (o.op === 'phrase.delete') continue;
    const set = o.op === 'phrase.insert' ? o.row : o.set;
    const id = o.phrase_id || o.lego_id || o.row.id;
    const live = o.op.startsWith('lego') ? leg.get(o.lego_id) : phr.get(id);
    if (!live) { drift.push({ id, why: 'live row missing' }); continue; }
    for (const [f, role] of [['target_text', 'target1'], ['known_text', 'known']]) {
      if (set[f] === undefined) continue;
      if (live[f] !== set[f]) { drift.push({ id, field: f, live: live[f], want: set[f] }); continue; }
      add(role, set[f], live.lego_id || null, id);
    }
  }
  const items = [...want.values()];
  console.log(`distinct texts ${items.length}, drift ${drift.length}, mode ${GO ? 'RENDER' : 'DRY-RUN'}`);
  const out = { drift, results: [] }; let chars = 0, rendered = 0, library = 0, refused = 0;
  for (const it of items) {
    const body = { courseCode: 'fra_for_zho', role: it.role, text: it.text, purpose: '#753 fra_for_zho fix audio (Kai 9 Dec, plan d/ecff94d1)', dryRun: !GO };
    let r;
    try {
      const res = await fetch(`${POPTY}/api/audio/render`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'job-753-kai-watson' }, body: JSON.stringify(body) });
      r = await res.json(); r._http = res.status;
    } catch (e) { r = { error: String(e) }; }
    out.results.push({ ...it, r });
    if (r.ok === false || r.error || r._http >= 400) { refused++; if (GO) { console.log('REFUSED', it.id, JSON.stringify(r).slice(0, 200)); if (/DAILY|CAP|NOT_IN_CHAIN/.test(JSON.stringify(r))) break; } }
    else if (r.source === 'library') library++; else { rendered++; chars += r.charsSpent || r.wouldSpendChars || 0; }
  }
  console.log({ rendered_or_would: rendered, library, refused, chars });
  const dir = path.join(process.env.HOME, 'ssi-evidence/fra-zho-fix-753'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, GO ? 'render-run.json' : 'dryrun.json'), JSON.stringify(out, null, 1));
})();
