#!/usr/bin/env node
'use strict';
// Aran 8 Dec 2026 (cs #801·AR), Welsh v2 North (cym_nv2_for_eng) only, before the 9 Dec launch:
//   "This needs to be 'efo'n gilydd' - that's how Catrin recorded it, so it doesn't need a new recording from her
//    (but probably does from me)."
// Every Welsh 'efo’i gilydd' (straight or curly apostrophe, any case) becomes 'efo’n gilydd', keeping each row's own
// apostrophe. English unchanged; South, cym_n_for_eng and cym_s_for_eng untouched (South scanned as findings only).
//
// Shape: ops/aran-ychydig-bach-yn-hirach-1208/fix.cjs (find rows from Popty's seeds read, tiles in step) + the
// relabel-then-row method of tools/course-optimization/welsh-question-marks-apply.cjs buildOps (Deborah #6001 tool).
// Per Welsh slot:
//   target1 held by Catrin's own v2 take (human_catrinlliar_cym_n, owned by this course) -> RELABEL: audio.update text
//     first, then the row; the trigger sees a matching clip and keeps the link (same clip id).
//   target1 held by a LEGACY clip owned by another course (cym_n_for_eng, voice legacy_import) -> row edit, then
//     audio.link the same clip back (allow_text_mismatch), as the brief rules. Listed as a finding: speaker and words unverified.
//   target2 (Aran's role: his take, a legacy clip or a clone) -> NOT relabelled: the text-change trigger unlinks it and
//     his old take shows on his computed re-record card (or, if not his, the line is pinned in booth-wanted-phrases).
//   presentation (S0294L04, an English-only legacy clip "the way you're going to say 'with each other' is:") -> re-linked.
// SAME-WORDS LEGO: a LEGO whose new text equals another North LEGO that already holds Catrin's and Aran's own takes of
//   exactly those words (live 8 Dec: S1117L06 'efo’n gilydd', 3731ed51 Catrin + 9414740d Aran) links THOSE clips in both
//   Welsh slots (one recording serves identical words); its old clips stay as clips, unlinked. Relabelling its own
//   Catrin clip would collide with 3731ed51 (unique_course_audio_per_voice).
// LEGO S1410L02 components ['efo’i','gilydd'] -> ['efo’n','gilydd'] and its component row C01 'efo’i' -> 'efo’n' (no clips).
// Tiles: the tile holding 'efo’i gilydd' (or a lone 'efo’i' tile followed by a 'gilydd' tile) is swapped in the same op.
// STOP RULE: `expect` pins live text, tiles and clip ids; a row whose tiles do not re-spell the new text, or whose
// match is not a clean swap, is SKIPPED and listed. Nothing rendered, no clip deleted.
//
//   node efo.cjs --scan     read-only -> cym_nv2_for_eng.scan.json (+ south-findings.json)
//   node efo.cjs            dry run    -> plan.json, dryrun.json
//   node efo.cjs --apply               -> applied.json
//   node efo.cjs --verify   re-read    -> verify.json; exit 2 on any mismatch
//   node efo.cjs --cards    reads both North Welsh voices' re-record cards -> cards.json
const fs = require('fs');
const path = require('path');
const { buildOps, clipRefs, probeClips, linksKept } = require('../../tools/course-optimization/welsh-question-marks-apply.cjs');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'aran-efo-n-gilydd-north-1208';
const C = 'cym_nv2_for_eng', S = 'cym_sv2_for_eng';
const CATRIN = 'human_catrinlliar_cym_n', ARAN = 'human_aran_cym_n';
const OUT = path.dirname(__filename);
const mode = ['--apply', '--verify', '--cards', '--scan'].find((a) => process.argv.includes(a)) || 'dry';

const RX = /(efo)(['’])i([\s ]+gilydd)/giu;
const has = (t) => /efo['’]i[\s ]+gilydd/iu.test(t || '');
const swap = (t) => String(t).replace(RX, (m, a, q, g) => `${a}${q}${a === a.toUpperCase() && a !== a.toLowerCase() ? 'N' : 'n'}${g}`);
const hdr = { 'x-agent-id': AGENT };
async function getJson(url) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(url, { headers: hdr, signal: AbortSignal.timeout(300000) }); const j = await r.json(); if (r.ok) return j; last = `HTTP ${r.status} ${JSON.stringify(j).slice(0, 200)}`; }
    catch (e) { last = e.message; }
    await new Promise((r) => setTimeout(r, 10000));
  }
  throw new Error(`${url}: ${last}`);
}
const seedsOf = async (c) => { const j = await getJson(`${BASE}/api/production/${c}/seeds?status=all`); if (j.count !== j.seeds.length) throw new Error(`${c} partial read`); return { ...j, courseCode: c }; };
const post = async (body) => (await fetch(`${BASE}/api/production/${C}/edit-batch`, { method: 'POST',
  headers: { 'content-type': 'application/json', ...hdr }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) })).json();
const tiles = (p) => (p.decomposition || []).map((d) => ({ lego: d.legoId || null, target: d.target }));
const audio = (r) => ({ known: r.known_audio_id || null, target1: r.target1_audio_id || null, target2: r.target2_audio_id || null });
const write = (n, o) => fs.writeFileSync(`${OUT}/${n.includes('/') ? n : `${C}.${n}`}.json`, JSON.stringify(o, null, 1));
const read = (n) => JSON.parse(fs.readFileSync(`${OUT}/${C}.${n}.json`, 'utf8'));

// Swap inside tiles/components: a piece holding the whole pattern, or a piece ending 'efo’i' whose next piece starts 'gilydd'.
function swapPieces(pieces, key) {
  let n = 0;
  const out = pieces.map((d, k) => {
    const t = d[key] || '';
    if (has(t)) { n++; return { ...d, [key]: swap(t) }; }
    const next = pieces[k + 1] && pieces[k + 1][key];
    if (/efo['’]i\s*$/iu.test(t) && next && /^[\s ]*gilydd/iu.test(next)) { n++; return { ...d, [key]: t.replace(/(efo['’])i(\s*)$/iu, (m, a, s) => `${a}n${s}`) }; }
    return d;
  });
  return { out, n };
}

function find(data) {
  const rows = [];
  for (const s of data.seeds) {
    if (has(s.target_text)) rows.push({ kind: 'seed', id: s.seed_number, row: s });
    for (const l of s.legos || []) {
      const compHit = (l.components || []).some((c, k, a) => has(c.target) || (/efo['’]i\s*$/iu.test(c.target || '') && a[k + 1] && /^\s*gilydd/iu.test(a[k + 1].target || '')));
      if (has(l.target_text) || compHit) rows.push({ kind: 'lego', id: l.lego_id, row: l });
      for (const p of l.basket_phrases || []) {
        const tileHit = swapPieces(p.decomposition || [], 'target').n > 0;
        const compRow = p.phrase_role === 'component' && /^efo['’]i$/iu.test((p.target_text || '').trim()) && (l.components || []).some((c) => c.target === p.target_text);
        if (has(p.target_text) || tileHit || compRow) rows.push({ kind: p.phrase_role === 'component' ? 'component' : 'phrase', id: p.id, row: p, lego: l });
      }
    }
  }
  return rows;
}

(async () => {
  const data = await seedsOf(C);
  const found = find(data);

  if (mode === '--scan' || mode === 'dry' || mode === '--apply') {
    const south = await seedsOf(S);
    const sh = find(south).map((h) => ({ kind: h.kind, id: h.id, target: h.row.target_text, known: h.row.known_text }));
    fs.writeFileSync(`${OUT}/south-findings.json`, JSON.stringify({ course: S, count: sh.length, rows: sh }, null, 1));
    if (mode === '--scan') {
      const ids = new Set();
      for (const h of found) for (const k of ['target1', 'target2']) if (h.row[`${k}_audio_id`]) ids.add(h.row[`${k}_audio_id`]);
      const { found: clips, unknown } = await probeClips([...ids], [C, 'cym_n_for_eng', S, 'cym_s_for_eng']);
      const cl = (id) => { const c = id && clips.get(id); return id ? { id, course: c ? c.course_code : '?', voice: c ? c.voice_id : '?', text: c ? c.text : null } : null; };
      const rows = found.map((h) => ({ kind: h.kind, id: h.id, role: h.row.phrase_role || null, target: h.row.target_text, known: h.row.known_text,
        components: h.kind === 'lego' ? h.row.components : undefined, tiles: h.row.decomposition ? tiles(h.row) : undefined,
        target1: cl(h.row.target1_audio_id), target2: cl(h.row.target2_audio_id), presentation: h.row.presentation_audio_id || null }));
      const counts = {}; for (const r of rows) counts[r.kind] = (counts[r.kind] || 0) + 1;
      const byVoice = {}; for (const r of rows) for (const k of ['target1', 'target2']) { const v = r[k] ? r[k].voice : 'empty'; byVoice[`${k}:${v}`] = (byVoice[`${k}:${v}`] || 0) + 1; }
      write('scan', { course: C, at: new Date().toISOString(), counts, byVoice, south: sh.length, unknownClips: unknown, rows });
      console.log(JSON.stringify({ counts, byVoice, south: sh.length, unknown }, null, 1));
      return;
    }
  }

  if (mode === '--cards') {
    const plan = read('plan');
    const want = plan.rows.map((r) => String(r.id).replace(`${C}:`, ''));
    const cards = {};
    for (const v of [CATRIN, ARAN]) {
      const r = await getJson(`${BASE}/api/recording/voice/${v}/rerecord`);
      const items = (r.items || []).filter((i) => /efo['’][in] gilydd/i.test(`${i.oldText || ''} ${i.text || ''}`));
      cards[v] = { total: r.total, fresh: r.fresh, ours: items.length, items };
    }
    write('cards', { at: new Date().toISOString(), rows: want.length, cards });
    for (const [v, c] of Object.entries(cards)) console.log(v, 'total', c.total, 'fresh', c.fresh, 'ours', c.ours);
    return;
  }

  if (mode === '--verify') {
    const plan = read('plan');
    const idx = new Map();
    for (const s of data.seeds) { idx.set(`seed|${s.seed_number}`, s); for (const l of s.legos || []) { idx.set(`lego|${l.lego_id}`, l); for (const p of l.basket_phrases || []) idx.set(`phrase|${p.id}`, p); } }
    const bad = [], rows = [];
    for (const r of plan.rows) {
      const p = idx.get(`${r.kind === 'component' ? 'phrase' : r.kind}|${r.id}`);
      if (!p) { bad.push(`${r.id} missing`); continue; }
      if (p.target_text !== r.newTarget) bad.push(`${r.id} target '${p.target_text}'`);
      if (p.known_text !== r.known) bad.push(`${r.id} known '${p.known_text}'`);
      const a = audio(p);
      if (a.known !== r.audio.known) bad.push(`${r.id} known clip moved`);
      for (const k of ['target1', 'target2']) if (a[k] !== r.expectAfter[k]) bad.push(`${r.id} ${k} ${a[k]} (want ${r.expectAfter[k]}, was ${r.audio[k]})`);
      if ((p.presentation_audio_id || null) !== (r.presentation || null)) bad.push(`${r.id} presentation ${p.presentation_audio_id} (was ${r.presentation})`);
      if (p.decomposition && p.decomposition.length && p.decomposition.map((d) => d.target).join('') !== p.target_text) bad.push(`${r.id} tiles do not spell it`);
      if (r.kind === 'lego' && JSON.stringify(p.components) !== JSON.stringify(r.newComponents || r.components)) bad.push(`${r.id} components ${JSON.stringify(p.components)}`);
      rows.push({ kind: r.kind, id: r.id, target: p.target_text, known: p.known_text, before: r.audio, after: a, keptCatrin: r.keep.target1 ? a.target1 === r.audio.target1 : null,
        tilesAfter: p.decomposition ? tiles(p) : undefined, components: r.kind === 'lego' ? p.components : undefined });
    }
    const left = find(data).filter((h) => h.kind !== 'component' || has(h.row.target_text)).map((h) => `${h.kind} ${h.id}`);
    const leftComp = find(data).filter((h) => h.kind === 'component').map((h) => h.id);
    for (const x of [...left, ...leftComp]) bad.push(`still efo’i: ${x}`);
    write('verify', { course: C, at: new Date().toISOString(), rows, stillMatching: [...left, ...leftComp], bad });
    console.log(JSON.stringify({ rows: rows.length, keptCatrin: rows.filter((r) => r.keptCatrin).length, stillMatching: left.length + leftComp.length, bad }, null, 1));
    process.exit(bad.length ? 2 : 0);
  }

  // Plan: probe every Welsh clip's owner and voice.
  const ids = new Set();
  for (const h of found) for (const k of ['target1', 'target2']) if (h.row[`${k}_audio_id`]) ids.add(h.row[`${k}_audio_id`]);
  const { found: clips, unknown } = await probeClips([...ids], [C, 'cym_n_for_eng', S, 'cym_s_for_eng']);
  for (const id of unknown) clips.set(id, { id, course_code: '(unknown)', voice_id: '?', text: '' });
  const chg = [], skipped = [], rows = [], links = [];
  // Voices of the clips on every North LEGO whose text is already the new form (for sameWordsLego).
  const twinIds = data.seeds.flatMap((s) => s.legos || []).filter((l) => /efo['’]n[\s ]+gilydd/iu.test(l.target_text || '')).flatMap((l) => [l.target1_audio_id, l.target2_audio_id]).filter(Boolean);
  const voiceOf = new Map([...(await probeClips(twinIds, [C])).found].map(([id, c]) => [id, c.voice_id]));
  for (const h of found) {
    const r = h.row;
    const nt = h.kind === 'component' ? r.target_text.replace(/(efo['’])i/iu, '$1n') : swap(r.target_text);
    const base = { kind: h.kind, id: h.id, target: r.target_text, known: r.known_text, newTarget: nt, audio: audio(r), presentation: r.presentation_audio_id || null };
    if (nt === r.target_text) { skipped.push({ ...base, why: 'pattern only in tiles/components, not in text' }); continue; }
    let newTiles = null;
    if (r.decomposition && r.decomposition.length) {
      const { out } = swapPieces(r.decomposition, 'target');
      const t = h.kind === 'component' ? r.decomposition.map((d) => ({ ...d, target: d.target.replace(/(efo['’])i/iu, '$1n') })) : out;
      // #506·AR precedent: the one repair allowed is a trailing punctuation ghost tile the live tiles already lacked.
      const spelt = t.map((d) => d.target).join(''), rest = nt.startsWith(spelt) ? nt.slice(spelt.length) : null;
      if (rest && /^[?!.,]$/.test(rest)) t.push({ known: '', legoId: null, target: rest, isGhost: true });
      if (t.map((d) => d.target).join('') !== nt) { skipped.push({ ...base, why: `tiles '${t.map((d) => d.target).join('|')}' do not spell '${nt}'` }); continue; }
      newTiles = t;
    }
    let newComponents = null;
    if (h.kind === 'lego' && r.components) {
      const { out } = swapPieces(r.components, 'target');
      if (out.map((c) => c.target).join(' ').replace(/\s+/g, ' ').trim() !== nt.replace(/\s+/g, ' ').trim()) { skipped.push({ ...base, why: `components ${JSON.stringify(out)} do not spell '${nt}'` }); continue; }
      newComponents = out;
    }
    const twin = h.kind === 'lego' ? sameWordsLego(data, h.id, nt, voiceOf) : null;
    const c1 = r.target1_audio_id ? clips.get(r.target1_audio_id) : null;
    const keepT1 = !twin && !!c1 && (c1.voice_id === CATRIN || (c1.course_code !== C && c1.voice_id === 'legacy_import'));
    const keep = { target1: keepT1, target2: false };
    const voices = { target1: c1 ? `${c1.voice_id}@${c1.course_code}` : null, target2: r.target2_audio_id ? (() => { const c = clips.get(r.target2_audio_id); return `${c.voice_id}@${c.course_code}`; })() : null };
    // buildOps relabels/relinks every Welsh slot it is given: give it only the kept ones (target1 when Catrin's/legacy).
    chg.push({ kind: h.kind === 'component' ? 'phrase' : h.kind, id: h.id, known: r.known_text, target: r.target_text, newKnown: null, newTarget: nt,
      audio: { known: r.known_audio_id || null, target1: keepT1 ? r.target1_audio_id : null, target2: null } });
    if (newComponents) {
      newComponents.forEach((c, k) => { if (c.target !== r.components[k].target) chg.push({ kind: 'lego_component', lego_id: h.id, index: k, newTarget: c.target, newKnown: null }); });
    }
    if (twin) links.push(...['target1', 'target2'].map((slot) => ({ op: 'audio.link', target: 'lego', lego_id: h.id, slot, audio_id: twin[slot] })))  // no expect: the text trigger may already have re-linked the same-voice clip of these words (seen on S1517L03);
    rows.push({ ...base, keep, voices, twin, expectAfter: twin ? { target1: twin.target1, target2: twin.target2 } : { target1: keepT1 ? r.target1_audio_id : null, target2: null }, newTiles, tilesBefore: r.decomposition ? tiles(r) : undefined, components: r.components || undefined, newComponents: newComponents || undefined,
      legacyTarget1: keepT1 && c1.course_code !== C, aranCard: r.target2_audio_id && clips.get(r.target2_audio_id).voice_id === ARAN ? 'orphan take -> computed card' : 'no take of his: pin' });
  }
  const south = await seedsOf(S);
  const plan = buildOps(C, data, chg, clips, clipRefs([data, south]));
  // Restore the true expect on the slots we hid from buildOps, and carry the tiles in the same op.
  const byKey = new Map(rows.map((r) => [`${r.kind === 'component' ? 'phrase' : r.kind}|${r.id}`, r]));
  for (const op of plan.ops) {
    const kind = op.op.split('.')[0];
    if (!['seed', 'lego', 'phrase'].includes(kind) || !op.expect || !('target_text' in op.set)) continue;
    const r = byKey.get(`${kind}|${op.seed_number || op.lego_id || op.phrase_id}`);
    if (!r) throw new Error(`no row for ${JSON.stringify(op)}`);
    op.expect.target1_audio_id = r.audio.target1; op.expect.target2_audio_id = r.audio.target2;
    if (kind !== 'seed') op.expect.presentation_audio_id = r.presentation;
    if (r.newTiles) { op.set.decomposition = r.newTiles; const live = findRow(data, r); op.expect.decomposition = live.decomposition; }
  }
  plan.ops.push(...links);
  if (plan.holds.length) console.error('HOLDS', JSON.stringify(plan.holds, null, 1));
  write('plan', { course: C, at: new Date().toISOString(), counts: count(rows), relabels: plan.relabelCount, relinks: plan.relinkCount, holds: plan.holds, unknownClips: unknown, skipped, rows, ops: plan.ops });
  if (plan.ops.length > 100) throw new Error(`${plan.ops.length} ops, over the door's 100`);
  if (mode === '--apply' && (plan.holds.length || skipped.length)) throw new Error(`refusing to apply: ${plan.holds.length} holds, ${skipped.length} skipped`);
  const r = await post({ ops: plan.ops, apply: mode === '--apply' });
  const lost = r.results ? linksKept(r.results) : null;
  write(mode === '--apply' ? 'applied' : 'dryrun', { linksChanged: lost, skipped, holds: plan.holds, response: r });
  console.log(JSON.stringify({ ok: r.ok, error: r.error, code: r.code, index: r.index, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file, ops: plan.ops.length,
    counts: count(rows), relabels: plan.relabelCount, relinks: plan.relinkCount, holds: plan.holds.length, skipped: skipped.length, south: JSON.parse(fs.readFileSync(`${OUT}/south-findings.json`)).count,
    linksChanged: lost && lost.map((x) => `${JSON.parse(x.key).id || JSON.parse(x.key).lego_id || JSON.parse(x.key).seed_number} ${x.column} ${String(x.before).slice(0, 8)}=>${String(x.after).slice(0, 8)}`) }, null, 1));
})().catch((e) => { console.error(e.stack || e.message); process.exit(1); });

// Another North LEGO already saying exactly `text`, with Catrin's take in target1 and Aran's in target2 -> {lego, target1, target2}.
function sameWordsLego(data, selfId, text, voiceOf) {
  for (const s of data.seeds) for (const l of s.legos || []) {
    if (l.lego_id === selfId || l.target_text !== text) continue;
    if (voiceOf.get(l.target1_audio_id) === CATRIN && voiceOf.get(l.target2_audio_id) === ARAN) return { lego: l.lego_id, target1: l.target1_audio_id, target2: l.target2_audio_id };
  }
  return null;
}
function count(rows) { const c = {}; for (const r of rows) c[r.kind] = (c[r.kind] || 0) + 1; return c; }
function findRow(data, r) {
  for (const s of data.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) if (p.id === r.id) return p;
  throw new Error(`row ${r.id} not found`);
}
