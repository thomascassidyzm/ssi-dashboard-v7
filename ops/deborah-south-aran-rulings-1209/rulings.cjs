#!/usr/bin/env node
'use strict';
// Aran's rulings (9 Dec 2026 10:47Z, review page d/b5b3e0ca) on Deborah's 16 open Welsh v2 SOUTH (cym_sv2_for_eng)
// LEGO proof flags, cs #785·AS. Pattern: ops/deborah-aran-rulings-1208/byddai.cjs (#485·AR). For each accepted
// LEGO the Welsh words change in the LEGO (+components), its seed, and every practice phrase of that LEGO carrying
// it — nothing else (other instances go on the doc's tick list). English unchanged. Through Popty's edit-batch door;
// the apply re-tiles; the text-change trigger nulls the Welsh slots whose words changed, so the old takes land on
// the computed re-record cards. Nothing rendered, relabelled or deleted.
// HELD (not applied, question to Aran): f8 S1211L03, f10 S1269L02, f11 S1282L01. REJECTED: f1, f2, f5.
//   node rulings.cjs [--apply|--verify] [--only f3,f4]
const fs = require('fs');
const path = require('path');
const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'aran-watson-785AS-deborah-south-rulings-1209';
const C = 'cym_sv2_for_eng';
const OUT = path.dirname(__filename);
const apply = process.argv.includes('--apply'), verify = process.argv.includes('--verify');
const oi = process.argv.indexOf('--only');
const only = oi > 0 ? new Set(process.argv[oi + 1].split(',')) : null;

// [item, LEGO id, LEGO Welsh now (guard), [old, new] substring pairs, exact-text map for component rows]
const ITEMS = [
  ['f3', 'S1008L03', 'beth dw i’n ei olygu', [['dw i’n ei olygu', 'dw i’n meddwl']], {}],
  ['f4', 'S1029L01', 'dw i’n edrych ymlaen at', [['edrych ymlaen at', 'disgwyl ymlaen at']], {}],
  ['f6', 'S1052L02', 'sgrifennu', [['sgrifennu', 'sgwennu']], {}],
  ['f7', 'S1143L01', 'mae e’r un peth â', [['mae e’r un peth â', 'ma fe’r un peth â']], {}],
  ['f9', 'S1263L02', 'pwy ti’n ei olygu', [['pwy ti’n ei olygu', 'pwy ti’n meddwl']], {}],
  ['f12', 'S1369L03', 'ar yr hewl', [['ar yr hewl', 'ar yr heol']], {}],
  ['f13', 'S1444L01', 'oedden, o’n nhw’n meddwl', [['oedden, o’n nhw’n meddwl', 'o’n, o’n nhw’n meddwl']], { 'oedden': 'o’n' }],
  ['f14', 'S1463L01', 'rhif fy ystafell', [['rhif fy ystafell', 'rhif fy stafell']], {}],
  ['f15', 'S1464L01', 'ddwedes i rif fy ystafell wrthi', [['fy ystafell wrthi', 'fy stafell wrthi']], {}],
  ['f16', 'S1534L03', 'yn y tywydd ofnadwy ’ma', [['ofnadwy ’ma', 'ofnadw ’ma']], {}],
].filter((i) => !only || only.has(i[0]));

const hdr = { 'x-agent-id': AGENT };
async function getJson(url) {
  const r = await fetch(url, { headers: hdr, signal: AbortSignal.timeout(300000) });
  const j = await r.json(); if (!r.ok) throw new Error(`HTTP ${r.status} ${JSON.stringify(j).slice(0, 200)}`); return j;
}
const post = async (body) => (await fetch(`${BASE}/api/production/${C}/edit-batch`, { method: 'POST',
  headers: { 'content-type': 'application/json', ...hdr }, body: JSON.stringify(body), signal: AbortSignal.timeout(300000) })).json();
const audio = (r) => ({ known: r.known_audio_id || null, target1: r.target1_audio_id || null, target2: r.target2_audio_id || null });
const sub = (t, pairs, exact) => (t in exact ? exact[t] : pairs.reduce((s, [a, b]) => s.split(a).join(b), t));
const tag = only ? `.${[...only].join('-')}` : '';
const write = (n, o) => fs.writeFileSync(`${OUT}/${C}${tag}.${n}.json`, JSON.stringify(o, null, 1));

(async () => {
  const data = await getJson(`${BASE}/api/production/${C}/seeds?status=all`);
  const legos = new Map(), seedOf = new Map();
  for (const s of data.seeds) for (const l of s.legos || []) { legos.set(l.lego_id, l); seedOf.set(l.lego_id, s); }

  if (verify) {
    const plan = JSON.parse(fs.readFileSync(`${OUT}/${C}${tag}.plan.json`, 'utf8'));
    const bad = [], rows = [];
    for (const r of plan.rows) {
      const l = legos.get(r.lego), s = seedOf.get(r.lego);
      const live = r.kind === 'lego' ? l : r.kind === 'seed' ? s : (l.basket_phrases || []).find((p) => p.id === r.id);
      const t = live && (live.target_text || live.target);
      if (t !== r.newTarget) bad.push(`${r.id} target '${t}'`);
      const a = audio(live || {});
      if (a.known !== r.audio.known) bad.push(`${r.id} known clip moved`);
      if (r.kind === 'phrase' && (live.decomposition || []).map((d) => d.target).join('') !== t) bad.push(`${r.id} tiles do not spell the text`);
      rows.push({ item: r.item, id: r.id, kind: r.kind, target: t, clipsBefore: r.audio, clipsAfter: a,
        awaitingTake: Object.keys(a).filter((k) => r.audio[k] && !a[k]) });
    }
    write('verify', { at: new Date().toISOString(), rows, bad });
    const n = {}; for (const r of rows) for (const k of r.awaitingTake) n[k] = (n[k] || 0) + 1;
    console.log(JSON.stringify({ rows: rows.length, slotsAwaitingTake: n, bad }, null, 1));
    process.exit(bad.length ? 2 : 0);
  }

  const ops = [], rows = [], skipped = [];
  for (const [item, id, now, pairs, exact] of ITEMS) {
    const l = legos.get(id), s = seedOf.get(id);
    if (!l || l.target_text !== now) { skipped.push({ item, id, why: `live LEGO '${l && l.target_text}'` }); continue; }
    const st = s.target_text || s.target, nst = sub(st, pairs, {});
    if (nst !== st && !ops.some((o) => o.op === 'seed.update' && o.seed_number === s.seed_number)) {
      ops.push({ op: 'seed.update', seed_number: s.seed_number, set: { target_text: nst }, expect: { target_text: st } });
      rows.push({ item, id: `seed ${s.seed_number}`, lego: id, kind: 'seed', target: st, newTarget: nst, audio: audio(s) });
    }
    const comps = l.components ? l.components.map((c) => ({ ...c, target: sub(c.target, pairs, exact) })) : undefined;
    const set = { target_text: sub(l.target_text, pairs, exact) }; if (comps) set.components = comps;
    ops.push({ op: 'lego.update', lego_id: id, set, expect: { target_text: l.target_text, ...(l.components ? { components: l.components } : {}) } });
    rows.push({ item, id, lego: id, kind: 'lego', target: l.target_text, newTarget: set.target_text, components: comps, audio: audio(l) });
    for (const p of l.basket_phrases || []) {
      const np = sub(p.target_text, pairs, exact);
      if (np === p.target_text) continue;
      ops.push({ op: 'phrase.update', phrase_id: p.id, set: { target_text: np },
        expect: { target_text: p.target_text, known_text: p.known_text, known_audio_id: p.known_audio_id, target1_audio_id: p.target1_audio_id, target2_audio_id: p.target2_audio_id } });
      rows.push({ item, id: p.id, lego: id, kind: 'phrase', target: p.target_text, newTarget: np, known: p.known_text, audio: audio(p) });
    }
  }
  if (skipped.length) { write('plan', { rows, skipped, ops }); console.log('STOP', JSON.stringify(skipped, null, 1)); process.exit(3); }
  if (ops.length > 100) throw new Error(`${ops.length} ops, over the door's 100 — run with --only`);
  write('plan', { rows, ops });
  const r = await post({ ops, apply, previewTiles: !apply });
  write(apply ? 'applied' : 'dryrun', { response: r });
  const tiles = (r.results || []).find((x) => x.op === 'tiles.refresh') || {};
  console.log(JSON.stringify({ ok: r.ok, error: r.error, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file, ops: ops.length,
    tiles: { considered: tiles.considered, rewritten: (tiles.rewritten || []).length, needs_a_person: tiles.needs_a_person } }, null, 1));
  for (const c of rows) console.log(' ', c.item, c.id.replace(`${C}:`, ''), JSON.stringify(c.target), '->', JSON.stringify(c.newTarget));
})().catch((e) => { console.error(e.message); process.exit(1); });
