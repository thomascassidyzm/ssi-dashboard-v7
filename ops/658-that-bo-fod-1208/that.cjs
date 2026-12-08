#!/usr/bin/env node
'use strict';
// cs #658·AR — Welsh v2 North (cym_nv2_for_eng), Aran's ruling 8 Dec 2026 on Deborah's list d/321e83bb:
// "Add "that" to all 32 and change to "yes, I had" … do it now, not after launch".
// Pattern: ops/deborah-aran-rulings-1208/rulings.cjs (word changes through Popty's edit-batch door; the text-change
// trigger empties each English slot whose words change, so nothing is relabelled; Welsh is a guard, never written).
//
// WHAT CHANGES (found live, never from a pasted list):
//  - THAT_LEGOS: the bo'/bod/fo'/fod LEGOs that open a 'that'-clause and whose English lacks 'that' -> 'that ' + English.
//  - S0097L01 'do, ges i': 'I had' -> 'yes, I had' (its carriers already say 'yes, I had').
//  - TAUGHT PROMPT LOCKED (Aran 12-02): every practice phrase and seed carrying one of THAT_LEGOS gets 'that ' put in
//    front of the LEGO's English where it sits, unless 'that' is already there. This covers Deborah's list phrases too.
// HELD, NOT CHANGED (listed in the plan, for Aran):
//  - INFINITIVE bod/fod rows ('bod yn ddistaw' = 'to be quiet', 'bod yn wallgof' = 'being crazy'): 'that to be quiet'
//    is not English, so these 12 of Deborah's 32 wait for Aran's word.
//  - carriers where 'that' would follow 'although' / 'because' ('although that I haven't seen them' is not English).
//
//   node that.cjs            dry run (tiles previewed): plan.json + dryrun.json
//   node that.cjs --apply    applies in ONE batch: applied.json (event + undo_file)
//   node that.cjs --verify   re-reads live: verify.json (texts, which English slots now wait for a clip)
const fs = require('fs');
const path = require('path');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'aran-that-bo-fod-1208';
const C = 'cym_nv2_for_eng';
const OUT = path.dirname(__filename);
const apply = process.argv.includes('--apply');
const verify = process.argv.includes('--verify');

const THAT_LEGOS = ['S0174L02', 'S1210L02', 'S1063L02', 'S1183L02', 'S1185L02', 'S1339L02', 'S1387L01', 'S1421L03',
  'S1444L01', 'S1587L02', 'S1617L02'];
const INFINITIVE_LEGOS = ['S0177L02', 'S1034L02', 'S1137L04', 'S1270L03', 'S1536L02', 'S1549L03'];
// Deborah's list phrases opening with bo' whose tiles are ghost tiles (no LEGO to carry 'that'): 'that ' + English.
const LIST_PHRASES = ['S0130L01B01', 'S0130L01B02'];
const MAX_OPS = 100; // the edit door's ceiling per request: each batch keeps a LEGO with every row carrying it
const YES_LEGO = ['S0097L01', 'I had', 'yes, I had'];
const NO_THAT_AFTER = /\b(although|because)\s*$/i;
const STARTER = /^(bo’|bo'|bod|fo’|fo'|fod)(\s|$)/i;

const loose = (s) => String(s || '').normalize('NFC').replace(/[’‘]/g, "'").toLowerCase();
const hdr = { 'x-agent-id': AGENT };
async function getJson(url) {
  const r = await fetch(url, { headers: hdr, signal: AbortSignal.timeout(600000) });
  const j = await r.json(); if (!r.ok) throw new Error(`HTTP ${r.status} ${JSON.stringify(j).slice(0, 200)}`); return j;
}
const post = async (body) => (await fetch(`${BASE}/api/production/${C}/edit-batch`, { method: 'POST',
  headers: { 'content-type': 'application/json', ...hdr }, body: JSON.stringify(body), signal: AbortSignal.timeout(600000) })).json();
const write = (n, o) => fs.writeFileSync(`${OUT}/${C}.${n}.json`, JSON.stringify(o, null, 1));

// Put 'that ' in front of `gloss` inside `text`. Returns {text} | {hold} | {same}.
function addThat(text, gloss) {
  const i = loose(text).indexOf(loose(gloss.trim()));
  if (i < 0) return { hold: `LEGO English '${gloss.trim()}' not found in '${text}'` };
  const pre = text.slice(0, i);
  if (/\bthat\s*$/i.test(pre)) return { same: true };
  if (NO_THAT_AFTER.test(pre)) return { hold: `'that' would follow '${pre.trim().split(/\s+/).pop()}'` };
  return { text: `${pre}that ${text.slice(i)}` };
}

(async () => {
  const data = await getJson(`${BASE}/api/production/${C}/seeds?status=all`);
  const legos = new Map(), phrases = [];
  for (const s of data.seeds) for (const l of s.legos || []) { legos.set(l.lego_id, l); for (const p of l.basket_phrases || []) phrases.push(p); }
  const seenP = new Set(), uniq = phrases.filter((p) => !seenP.has(p.id) && seenP.add(p.id));

  if (verify) {
    const plan = JSON.parse(fs.readFileSync(`${OUT}/${C}.plan.json`, 'utf8'));
    const pmap = new Map(uniq.map((p) => [p.id, p])), smap = new Map(data.seeds.map((s) => [s.seed_number, s]));
    const bad = [], rows = [];
    for (const r of plan.rows) {
      const live = r.kind === 'lego' ? legos.get(r.id) : r.kind === 'seed' ? smap.get(r.seed_number) : pmap.get(r.id);
      if (!live) { bad.push(`${r.id} missing`); continue; }
      if (live.known_text !== r.newKnown) bad.push(`${r.id} known '${live.known_text}'`);
      if (live.target_text !== r.target) bad.push(`${r.id} Welsh moved '${live.target_text}'`);
      for (const k of ['target1', 'target2']) if ((live[`${k}_audio_id`] || null) !== r.audio[k]) bad.push(`${r.id} ${k} clip moved`);
      rows.push({ kind: r.kind, id: r.id, target: live.target_text, before: r.known, after: live.known_text,
        knownClipBefore: r.audio.known, knownClipNow: live.known_audio_id || null, presentationNow: live.presentation_audio_id || null });
    }
    write('verify', { course: C, at: new Date().toISOString(), rows, bad });
    console.log(JSON.stringify({ rows: rows.length, englishNowEmpty: rows.filter((r) => !r.knownClipNow).length, bad }, null, 1));
    process.exit(bad.length ? 2 : 0);
  }

  const rows = [], held = [], ops = [];
  const audio = (r) => ({ known: r.known_audio_id || null, target1: r.target1_audio_id || null, target2: r.target2_audio_id || null });
  const push = (kind, id, row, newKnown, opKey, group) => {
    rows.push({ group, kind, id, seed_number: row.seed_number, target: row.target_text, known: row.known_text, newKnown, audio: audio(row),
      presentation: row.presentation_audio_id || null });
    ops.push({ op: `${kind}.update`, ...opKey, set: { known_text: newKnown }, expect: { known_text: row.known_text, target_text: row.target_text } });
  };
  // 1. the LEGOs
  for (const id of THAT_LEGOS) {
    const l = legos.get(id); if (!l) { held.push({ id, why: 'LEGO not found live' }); continue; }
    if (/^that\b/i.test(l.known_text)) { held.push({ id, why: `already '${l.known_text}'` }); continue; }
    push('lego', id, l, `that ${l.known_text}`, { lego_id: id }, [id]);
  }
  {
    const [id, from, to] = YES_LEGO, l = legos.get(id);
    if (!l) held.push({ id, why: 'not found' });
    else if (l.known_text === to) held.push({ id, why: 'already done' });
    else if (l.known_text !== from) held.push({ id, why: `live English '${l.known_text}' is not '${from}'` });
    else push('lego', id, l, to, { lego_id: id }, [id]);
  }
  // 2. every practice phrase carrying a THAT LEGO (Deborah's list phrases included)
  for (const p of uniq) {
    const tiles = (p.decomposition || []).filter((t) => THAT_LEGOS.includes(t.legoId));
    if (!tiles.length) continue;
    let text = p.known_text, why = null;
    for (const t of tiles) { const r = addThat(text, t.known); if (r.hold) { why = r.hold; break; } if (r.text) text = r.text; }
    if (why) { held.push({ id: p.id, target: p.target_text, known: p.known_text, why }); continue; }
    if (text !== p.known_text) push('phrase', p.id, p, text, { phrase_id: p.id }, tiles.map((t) => t.legoId));
  }
  for (const sfx of LIST_PHRASES) {
    const p = uniq.find((x) => x.id === `${C}:${sfx}`);
    if (!p) { held.push({ id: sfx, why: 'not found live' }); continue; }
    if (/^that\b/i.test(p.known_text)) { held.push({ id: sfx, why: `already '${p.known_text}'` }); continue; }
    push('phrase', p.id, p, `that ${p.known_text}`, { phrase_id: p.id }, [sfx]);
  }
  // 3. seeds carrying a THAT LEGO
  for (const s of data.seeds) {
    const ls = (s.legos || []).filter((l) => THAT_LEGOS.includes(l.lego_id));
    if (!ls.length) continue;
    let text = s.known_text, why = null;
    for (const l of ls) { const r = addThat(text, l.known_text); if (r.hold) { why = r.hold; break; } if (r.text) text = r.text; }
    if (why) { held.push({ id: s.seed_id, target: s.target_text, known: s.known_text, why }); continue; }
    if (text !== s.known_text) push('seed', s.seed_id, s, text, { seed_number: s.seed_number }, ls.map((l) => l.lego_id));
  }
  // 4. held for Aran: infinitive bod/fod rows (LEGOs + phrases starting with them), not touched
  const infinitive = [];
  for (const id of INFINITIVE_LEGOS) { const l = legos.get(id); if (l) infinitive.push({ kind: 'lego', id, target: l.target_text, known: l.known_text }); }
  for (const p of uniq) if (STARTER.test(p.target_text) && !/^that\b/i.test(p.known_text) && !rows.some((r) => r.id === p.id) && p.phrase_role !== 'component')
    infinitive.push({ kind: 'phrase', id: p.id, target: p.target_text, known: p.known_text });

  // Groups: LEGOs joined by any row carrying both; each group whole in one batch, batches packed up to MAX_OPS.
  const parent = new Map(), find = (x) => { while (parent.get(x) !== x) x = parent.get(x); return x; };
  for (const r of rows) for (const g of r.group) if (!parent.has(g)) parent.set(g, g);
  for (const r of rows) for (const g of r.group.slice(1)) parent.set(find(g), find(r.group[0]));
  const groups = new Map();
  rows.forEach((r, i) => { const k = find(r.group[0]); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
  const batches = [];
  for (const idx of [...groups.values()].sort((a, b) => b.length - a.length)) {
    if (idx.length > MAX_OPS) throw new Error(`a LEGO group has ${idx.length} rows, over ${MAX_OPS}`);
    const b = batches.find((x) => x.length + idx.length <= MAX_OPS);
    b ? b.push(...idx) : batches.push([...idx]);
  }
  rows.forEach((r, i) => { r.batch = batches.findIndex((b) => b.includes(i)) + 1; });
  write('plan', { rows, held, infinitive, ops, batches: batches.map((b) => b.length) });
  const responses = [];
  for (const [n, b] of batches.entries()) {
    const r = await post({ ops: b.map((i) => ops[i]), apply, previewTiles: !apply });
    const tiles = (r.results || []).find((x) => x.op === 'tiles.refresh') || {};
    responses.push(r);
    console.log(JSON.stringify({ batch: n + 1, ops: b.length, ok: r.ok, error: r.error, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file,
      tileRefresh: { considered: tiles.considered, rewritten: (tiles.rewritten || []).length, needs_a_person: tiles.needs_a_person } }));
    write(apply ? 'applied' : 'dryrun', { held, responses });
    if (!r.ok && !(r.applied === false && !apply && !r.error)) { if (r.error) { console.error('STOP: batch failed'); process.exit(1); } }
  }
  console.log(JSON.stringify({ ops: ops.length, batches: batches.map((b) => b.length), byKind: rows.reduce((a, x) => ((a[x.kind] = (a[x.kind] || 0) + 1), a), {}),
    held: held.length, infinitive: infinitive.length }, null, 1));
})().catch((e) => { console.error(e.message); process.exit(1); });
