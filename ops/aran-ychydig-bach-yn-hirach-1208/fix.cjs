#!/usr/bin/env node
'use strict';
// Aran 8 Dec 2026 (cs #506·AR): North v2 'ychydig bach hirach' -> 'ychydig bach yn hirach', before the 9 Dec launch,
// matching the taught 'yn hirach' (S1275L01 'hirach' tiled ' yn hirach', and #5058). English unchanged. Leftover of #919 (ops/am-yn-hirach-919), which did
// 'am hirach' -> 'am yn hirach' and deliberately left this one. Model: ops/deborah-aran-rulings-1208/rulings.cjs.
//
// Rows are FOUND, not listed: every phrase, LEGO (text + components) and seed in Popty's live seeds read is scanned.
// Phrases go through the edit door as phrase.update (text + tiles); the text-change trigger nulls each Welsh slot,
// so the old take is an orphan on the voice's computed re-record card. Nothing rendered, no clip deleted.
// A LEGO or seed match is NOT edited here (it would null its Welsh clips and break its intro): listed in plan.json
// as a gap for Aran. Live 8 Dec: LEGO S1276L02 'ychydig bach hirach' and seed 1276 carry it.
//
// STOP RULE: `expect` pins the live text, tiles and clip ids read in the same run; anything odd is SKIPPED and listed.
//
//   node fix.cjs           scan + dry run: plan.json, dryrun.json, tiles-before.json, south-findings.json
//   node fix.cjs --apply   applies, applied.json (event + undo_file inside)
//   node fix.cjs --verify  re-reads live -> verify.json + tiles-after.json; exit 2 on any mismatch
//   node fix.cjs --scan    read-only: every 'hirach' phrase/LEGO/seed in North with its running n and tiles -> scan.json
//   node fix.cjs --cards   reads the North Welsh voices' computed re-record cards -> cards.json (read-only)
//
// --taught (cs #544·AR, Aran Y 12-08: "change LEGO S1276L02 and seed 1276 too, so the taught form matches"):
//   node fix.cjs --taught            dry run (previewTiles) -> taught-plan.json, taught-dryrun.json
//   node fix.cjs --taught --apply    -> taught-applied.json
//   node fix.cjs --taught --verify   -> taught-verify.json; exit 2 on any mismatch
//   node fix.cjs --taught --cards    -> taught-cards.json (LEGO, seed, component, intro lines on the North cards)
// Ops, each with `expect` on the live text, components and clip ids:
//   lego.update S1276L02  'ychydig bach hirach' -> 'ychydig bach yn hirach'; components 'ychydig bach' + 'yn hirach'
//     (English 'a little' + 'longer' unchanged). The split mirrors how North teaches it: S1275L01 'hirach' is tiled
//     ' yn hirach' (#5053-#5056) and S1563L02 keeps the particle in its second component ('’n hirach' | 'any longer').
//   seed.update 1276      '... am ychydig bach hirach' -> '... am ychydig bach yn hirach' (English unchanged)
//   phrase.update S1276L02C02 (the component row, which mirrors components[1]) 'hirach' -> 'yn hirach', its one
//     S1275L01 tile following (S1275L01 is tiled 'yn hirach' wherever the particle is spoken, #5053).
// The LEGO intro: presentation_audio_id is empty on S1276L02, and the Introductions card line on Aran's English booth
// (#587) is computed from target_text (intro-sentence-lines.cjs introTextOf), so it follows the edit with no write.
// The database triggers null the Welsh slots of the LEGO, seed and component on a text change; known clips stay.
const fs = require('fs');
const path = require('path');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'aran-ychydig-yn-hirach-1208';
const C = 'cym_nv2_for_eng';
const S = 'cym_sv2_for_eng';
const OUT = path.dirname(__filename);
const mode = ['--apply', '--verify', '--cards', '--scan'].find((a) => process.argv.includes(a)) || 'dry';
const TAUGHT = process.argv.includes('--taught');
// Held by #485·AR for Aran: never touched here.
const HELD = [/^cym_nv2_for_eng:S1151L02/];
const VOICES = ['human_catrinlliar_cym_n', 'human_aran_cym_n'];

// Broad net (finding) and the exact pattern (edited). Apostrophes/spacing tolerated.
const WIDE = /bach[\s ]+hirach/iu;
const RX = /(^|[^\p{L}’'])(y?chydig)([\s ]+bach)([\s ]+)(hirach)(?=[^\p{L}]|$)/iu;
const swap = (t) => t.replace(new RegExp(RX.source, 'giu'), '$1$2$3$4yn $5');

const hdr = { 'x-agent-id': AGENT };
async function getJson(url) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: hdr, signal: AbortSignal.timeout(300000) });
      const j = await r.json(); if (r.ok) return j; last = `HTTP ${r.status} ${JSON.stringify(j).slice(0, 200)}`;
    } catch (e) { last = e.message; }
    await new Promise((r) => setTimeout(r, 10000));
  }
  throw new Error(`${url}: ${last}`);
}
const seedsOf = async (c) => { const j = await getJson(`${BASE}/api/production/${c}/seeds?status=all`); if (j.count !== j.seeds.length) throw new Error(`${c} partial read`); return j.seeds; };
const post = async (body) => (await fetch(`${BASE}/api/production/${C}/edit-batch`, { method: 'POST',
  headers: { 'content-type': 'application/json', ...hdr }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) })).json();
const tiles = (p) => (p.decomposition || []).map((d) => ({ lego: d.legoId || null, target: d.target, known: d.known }));
const audio = (r) => ({ known: r.known_audio_id || null, target1: r.target1_audio_id || null, target2: r.target2_audio_id || null });
const write = (n, o) => fs.writeFileSync(`${OUT}/${C}.${n}.json`, JSON.stringify(o, null, 1));
const legoFields = (l) => { const { basket_phrases, ...rest } = l; return JSON.stringify(rest); };

// Every match in one course: phrases, LEGOs (any field but its phrases), seeds (any field but its LEGOs).
function scan(seeds) {
  const phrases = [], legos = [], seedHits = [];
  for (const s of seeds) {
    const { legos: ls, ...srest } = s;
    if (WIDE.test(JSON.stringify(srest))) seedHits.push({ seed: s.seed_number, target: s.target_text });
    for (const l of ls || []) {
      if (WIDE.test(legoFields(l))) legos.push({ lego: l.lego_id, target: l.target_text, components: l.components || null });
      for (const p of l.basket_phrases || []) if (WIDE.test(p.target_text || '') || WIDE.test(JSON.stringify(p.decomposition || []))) phrases.push(p);
    }
  }
  return { phrases, legos, seeds: seedHits };
}

// New tiles: the tile that holds the pattern (the phrase's own LEGO S1276L02 'ychydig bach hirach') keeps its link and
// takes the 'yn' inside it, exactly as #5058 S1276L02B01 is stored live ('S1276L02: ychydig bach yn hirach'). Splitting
// a separate ' yn hirach' tile onto S1275L01 would cut these basket phrases off the LEGO they practise. Must re-tile
// the new text exactly or the row skips.
function newTiles(dec, text) {
  if (!dec.length) return { tiles: null };
  const hit = dec.map((d, k) => (RX.test(d.target || '') ? k : -1)).filter((k) => k >= 0);
  if (hit.length !== 1) return { error: `${hit.length} tiles hold the pattern` };
  const out = dec.map((d, k) => (k === hit[0] ? { ...d, target: swap(d.target) } : d));
  // The live tiles of #5062 S1276L02U01 already lacked the closing '?' its text has: the one repair allowed is a
  // trailing punctuation ghost tile, in the shape the course stores ({known:'',legoId:null,target:'?',isGhost:true}).
  const spelt = out.map((t) => t.target).join('');
  const rest = text.startsWith(spelt) ? text.slice(spelt.length) : null;
  if (rest && /^[?!.,]$/.test(rest)) out.push({ known: '', legoId: null, target: rest, isGhost: true });
  if (out.map((t) => t.target).join('') !== text) return { error: `tiles '${out.map((t) => t.target).join('|')}' do not spell the new text` };
  return { tiles: out };
}

const LEGO = 'S1276L02', SEED = 1276, COMP = `${C}:S1276L02C02`;
const OLD = { lego: 'ychydig bach hirach', comps: [{ known: 'a little', target: 'ychydig bach' }, { known: 'longer', target: 'hirach' }], comp: 'hirach' };
const NEW = { lego: 'ychydig bach yn hirach', comps: [{ known: 'a little', target: 'ychydig bach' }, { known: 'longer', target: 'yn hirach' }], comp: 'yn hirach' };
const slots = (r) => ({ ...audio(r), presentation: r.presentation_audio_id || null });
const fold = (t) => String(t || '').replace(/[’‘]/g, "'").replace(/[^\p{L}' ]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

async function taughtMode() {
  const tag = (n) => `taught-${n}`;
  if (mode === '--cards') {
    const plan = JSON.parse(fs.readFileSync(`${OUT}/${C}.${tag('plan')}.json`, 'utf8'));
    const ids = [plan.lego.row_id, LEGO, `seed:${SEED}`, String(SEED), 'S1276L02C02'].filter(Boolean);
    const cards = {};
    for (const v of [...VOICES, 'human_aran_eng']) {
      let r; try { r = await getJson(`${BASE}/api/recording/voice/${v}/rerecord`); } catch (e) { cards[v] = { error: e.message }; continue; }
      const items = (r.items || []).filter((i) => { const j = JSON.stringify(i); return ids.some((w) => j.includes(w)) || /ychydig bach (yn )?hirach|aros yma am/i.test(`${i.oldText || ''} ${i.text || ''}`); });
      cards[v] = { total: r.total, fresh: r.fresh, ours: items.length, items };
    }
    write(tag('cards'), { at: new Date().toISOString(), cards });
    for (const [v, c] of Object.entries(cards)) console.log(v, c.error || `card total ${c.total} fresh ${c.fresh} ours ${c.ours}`, (c.items || []).map((i) => `${i.kind || i.role || ''}:${i.text || ''}`).join(' | '));
    return;
  }
  const seeds = await seedsOf(C);
  const seed = seeds.find((s) => s.seed_number === SEED);
  const lego = (seed && seed.legos || []).find((l) => l.lego_id === LEGO);
  const comp = lego && (lego.basket_phrases || []).find((p) => p.id === COMP);
  if (!seed || !lego || !comp) throw new Error(`missing: seed ${!!seed} lego ${!!lego} component ${!!comp}`);
  const own = (p) => (p.decomposition || []).filter((d) => d.legoId === LEGO);
  const practising = seeds.flatMap((s) => (s.legos || []).flatMap((l) => l.basket_phrases || [])).filter((p) => own(p).length);

  if (mode === '--verify') {
    const plan = JSON.parse(fs.readFileSync(`${OUT}/${C}.${tag('plan')}.json`, 'utf8'));
    const bad = [];
    const L = slots(lego), Sd = audio(seed), P = audio(comp);
    if (lego.target_text !== NEW.lego) bad.push(`LEGO target '${lego.target_text}'`);
    if (lego.known_text !== plan.lego.known) bad.push(`LEGO known '${lego.known_text}'`);
    if (JSON.stringify(lego.components) !== JSON.stringify(NEW.comps)) bad.push(`LEGO components ${JSON.stringify(lego.components)}`);
    if (L.known !== plan.lego.slots.known) bad.push('LEGO known clip moved');
    for (const k of ['target1', 'target2']) if (L[k]) bad.push(`LEGO ${k} still has a clip`);
    if (seed.target_text !== plan.seed.newTarget) bad.push(`seed target '${seed.target_text}'`);
    if (seed.known_text !== plan.seed.known) bad.push(`seed known '${seed.known_text}'`);
    if (Sd.known !== plan.seed.slots.known) bad.push('seed known clip moved');
    for (const k of ['target1', 'target2']) if (Sd[k]) bad.push(`seed ${k} still has a clip`);
    if (comp.target_text !== NEW.comp || comp.known_text !== plan.component.known) bad.push(`component '${comp.target_text}' | '${comp.known_text}'`);
    if ((comp.decomposition || []).map((d) => d.target).join('') !== comp.target_text) bad.push('component tiles do not spell it');
    for (const k of ['target1', 'target2']) if (P[k]) bad.push(`component ${k} still has a clip`);
    const tilesAfter = {};
    for (const p of practising) {
      const t = (p.decomposition || []).map((d) => d.target).join('');
      tilesAfter[p.id] = tiles(p);
      if (t !== p.target_text) bad.push(`${p.id} tiles '${t}' do not spell '${p.target_text}'`);
      if (own(p).some((d) => fold(d.target) !== fold(NEW.lego))) bad.push(`${p.id} LEGO tile '${own(p).map((d) => d.target).join('|')}'`);
    }
    const left = [];
    for (const s of seeds) {
      if (WIDE.test(s.target_text || '')) left.push(`seed ${s.seed_number}`);
      for (const l of s.legos || []) {
        if (WIDE.test(legoFields(l))) left.push(`lego ${l.lego_id}`);
        for (const p of l.basket_phrases || []) if (WIDE.test(p.target_text || '') || WIDE.test(JSON.stringify(p.decomposition || []))) left.push(p.id);
      }
    }
    for (const x of left) bad.push(`still 'bach hirach': ${x}`);
    const out = { at: new Date().toISOString(), lego: { target: lego.target_text, known: lego.known_text, components: lego.components, slotsBefore: plan.lego.slots, slotsAfter: L },
      seed: { target: seed.target_text, known: seed.known_text, slotsBefore: plan.seed.slots, slotsAfter: Sd },
      component: { id: comp.id, target: comp.target_text, known: comp.known_text, tiles: tiles(comp), slotsBefore: plan.component.slots, slotsAfter: P },
      practising: practising.length, tilesAfter, stillMatching: left, bad };
    write(tag('verify'), out);
    console.log(JSON.stringify({ lego: out.lego.target, seed: out.seed.target, component: out.component.target, practising: practising.length, stillMatching: left.length, bad }, null, 1));
    process.exit(bad.length ? 2 : 0);
  }

  // Stop rule: the live rows must be exactly what Aran's Y was given.
  const odd = [];
  if (lego.target_text !== OLD.lego) odd.push(`LEGO target '${lego.target_text}'`);
  if (JSON.stringify(lego.components) !== JSON.stringify(OLD.comps)) odd.push(`LEGO components ${JSON.stringify(lego.components)}`);
  if (!RX.test(seed.target_text || '')) odd.push(`seed '${seed.target_text}'`);
  if (comp.target_text !== OLD.comp || (comp.decomposition || []).length !== 1 || comp.decomposition[0].legoId !== 'S1275L01') odd.push(`component '${comp.target_text}' ${JSON.stringify(comp.decomposition)}`);
  if (odd.length) throw new Error(`STOP, live is not as briefed: ${odd.join('; ')}`);
  const newSeed = swap(seed.target_text);
  // Any phrase that holds the seed sentence (its words after the opening 'na,') — would need the same change.
  const seedCore = fold(seed.target_text.replace(/^na,\s*/i, ''));
  const holdsSeed = seeds.flatMap((s) => (s.legos || []).flatMap((l) => l.basket_phrases || [])).filter((p) => fold(p.target_text).includes(seedCore) || fold(p.target_text).includes(fold(newSeed.replace(/^na,\s*/i, '')))).map((p) => ({ id: p.id, target: p.target_text }));
  const compTiles = [{ ...comp.decomposition[0], target: NEW.comp }];
  const ops = [
    { op: 'lego.update', lego_id: LEGO, set: { target_text: NEW.lego, components: NEW.comps },
      expect: { target_text: lego.target_text, known_text: lego.known_text, components: lego.components,
        known_audio_id: lego.known_audio_id, target1_audio_id: lego.target1_audio_id, target2_audio_id: lego.target2_audio_id, presentation_audio_id: lego.presentation_audio_id } },
    { op: 'seed.update', seed_number: SEED, set: { target_text: newSeed },
      expect: { target_text: seed.target_text, known_text: seed.known_text, known_audio_id: seed.known_audio_id, target1_audio_id: seed.target1_audio_id, target2_audio_id: seed.target2_audio_id } },
    { op: 'phrase.update', phrase_id: COMP, set: { target_text: NEW.comp, decomposition: compTiles },
      expect: { target_text: comp.target_text, known_text: comp.known_text, decomposition: comp.decomposition,
        known_audio_id: comp.known_audio_id, target1_audio_id: comp.target1_audio_id, target2_audio_id: comp.target2_audio_id } },
  ];
  const plan = { at: new Date().toISOString(),
    lego: { id: LEGO, row_id: lego.id, target: lego.target_text, newTarget: NEW.lego, known: lego.known_text, components: lego.components, newComponents: NEW.comps, slots: slots(lego), hand: lego.hand_edited_by || null },
    seed: { n: SEED, target: seed.target_text, newTarget: newSeed, known: seed.known_text, slots: audio(seed) },
    component: { id: COMP, target: comp.target_text, newTarget: NEW.comp, known: comp.known_text, tiles: tiles(comp), newTiles: compTiles, slots: audio(comp) },
    practising: practising.map((p) => ({ id: p.id, target: p.target_text, legoTiles: own(p).map((d) => d.target) })),
    holdsSeed, ops };
  write(tag('plan'), plan);
  const r = await post({ ops, apply: mode === '--apply', previewTiles: true });
  write(tag(mode === '--apply' ? 'applied' : 'dryrun'), r);
  console.log(JSON.stringify({ ok: r.ok, error: r.error, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file, holdsSeed, practising: practising.length }, null, 1));
  for (const x of r.results || []) {
    const a = x.after || {}, b = x.before || {};
    console.log(x.op, b.lego_id || b.seed_number || b.id || '', x.skipped ? 'skipped' : '', JSON.stringify(b.target_text), '->', JSON.stringify(a.target_text),
      ['known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id'].filter((k) => k in b || k in a).map((k) => `${k.split('_')[0]}:${b[k] ? 'clip' : '-'}=>${a[k] ? (a[k] === b[k] ? 'same' : 'NEW') : '-'}`).join(' '),
      x.op === 'tiles.refresh' ? JSON.stringify(x).slice(0, 400) : '');
  }
}

(async () => {
  if (TAUGHT) return taughtMode();
  if (mode === '--cards') {
    const plan = JSON.parse(fs.readFileSync(`${OUT}/${C}.plan.json`, 'utf8'));
    const want = new Set(plan.rows.map((r) => r.id.split(':')[1]));
    const cards = {};
    for (const v of VOICES) {
      const r = await getJson(`${BASE}/api/recording/voice/${v}/rerecord`);
      const items = (r.items || []).filter((i) => /hirach/i.test(`${i.oldText || ''} ${i.text || ''}`) || [...want].some((w) => JSON.stringify(i).includes(w)));
      cards[v] = { total: r.total, fresh: r.fresh, ours: items.length, items };
    }
    write('cards', { at: new Date().toISOString(), rows: plan.rows.length, cards });
    for (const [v, c] of Object.entries(cards)) console.log(v, 'card total', c.total, 'fresh', c.fresh, 'ours', c.ours);
    return;
  }

  const seeds = await seedsOf(C);
  const live = new Map();
  for (const s of seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) live.set(p.id, p);

  if (mode === '--verify') {
    const plan = JSON.parse(fs.readFileSync(`${OUT}/${C}.plan.json`, 'utf8'));
    const bad = [], rows = [], after = {};
    for (const r of plan.rows) {
      const p = live.get(r.id);
      if (!p) { bad.push(`${r.id} missing`); continue; }
      if (p.target_text !== r.newTarget) bad.push(`${r.id} target '${p.target_text}'`);
      if (p.known_text !== r.known) bad.push(`${r.id} known '${p.known_text}'`);
      const a = audio(p);
      if (a.known !== r.audio.known) bad.push(`${r.id} known clip moved`);
      for (const k of ['target1', 'target2']) if (a[k]) bad.push(`${r.id} ${k} still has a clip`);
      after[r.id] = tiles(p);
      if (r.newTiles && JSON.stringify(after[r.id].map((t) => [t.lego, t.target])) !== JSON.stringify(r.newTiles.map((t) => [t.legoId || null, t.target]))) bad.push(`${r.id} tiles not as set`);
      rows.push({ id: r.id, n: r.n, target: p.target_text, known: p.known_text, clipsBefore: r.audio, clipsAfter: a,
        awaitingTake: Object.keys(a).filter((k) => r.audio[k] && !a[k]), tilesAfter: after[r.id] });
    }
    const left = scan(seeds).phrases.filter((p) => RX.test(p.target_text || '') && !HELD.some((h) => h.test(p.id)));
    for (const p of left) bad.push(`${p.id} still '${p.target_text}'`);
    write('tiles-after', after);
    write('verify', { course: C, at: new Date().toISOString(), rows, stillMatching: left.map((p) => p.id), bad });
    console.log(JSON.stringify({ rows: rows.map((r) => [r.id, r.awaitingTake]), stillMatching: left.length, bad }, null, 1));
    process.exit(bad.length ? 2 : 0);
  }

  if (mode === '--scan') {
    const proof = await getJson(`${BASE}/api/production/${C}/phrase-proof`);
    const nOf = new Map(proof.phrases.map((p) => [`${C}:${p.id}`, p]));
    const H = /hirach/iu, out = { legos: [], seeds: [], phrases: [] };
    for (const s of seeds) {
      if (H.test(s.target_text || '')) out.seeds.push({ seed: s.seed_number, target: s.target_text, known: s.known_text });
      for (const l of s.legos || []) {
        if (H.test(legoFields(l))) out.legos.push({ lego: l.lego_id, target: l.target_text, known: l.known_text, is_new: l.is_new, components: l.components || null,
          audio: { ...audio(l), presentation: l.presentation_audio_id || null } });
        for (const p of l.basket_phrases || []) if (H.test(p.target_text || '')) {
          const pr = nOf.get(p.id);
          out.phrases.push({ id: p.id, n: pr ? pr.n : null, flagged: pr ? !!pr.flagged : null, role: p.phrase_role, target: p.target_text, known: p.known_text, tiles: tiles(p), audio: audio(p) });
        }
      }
    }
    out.phrases.sort((a, b) => (a.n || 1e9) - (b.n || 1e9));
    write('scan', out);
    for (const l of out.legos) console.log('LEGO', l.lego, JSON.stringify(l.target), '|', l.known, 'new', l.is_new, JSON.stringify(l.components), JSON.stringify(l.audio));
    for (const s of out.seeds) console.log('SEED', s.seed, JSON.stringify(s.target), '|', s.known);
    for (const p of out.phrases) console.log(p.n, p.id.split(':')[1], p.role, JSON.stringify(p.target), '|', p.known, '|', p.tiles.map((t) => `${t.lego}:${t.target}`).join(' + '), JSON.stringify(p.audio));
    return;
  }

  // Running numbers as Aran and Deborah read them (the phrase proof page's `n`), and any open flag.
  const proof = await getJson(`${BASE}/api/production/${C}/phrase-proof`);
  const nOf = new Map(proof.phrases.map((p) => [`${C}:${p.id}`, p]));
  const allLegos = seeds.flatMap((s) => s.legos || []);
  // There is no 'yn hirach' LEGO in North: 'yn hirach' is taught as S1275L01 'hirach' tiled ' yn hirach' (#5053-#5056).
  const taughtAll = allLegos.filter((l) => /^\s*hirach\s*$/i.test(l.target_text || ''));
  const taught = taughtAll[0] || {};

  const hits = scan(seeds);
  const rows = [], skipped = [], ops = [], before = {}, findings = [];
  for (const p of hits.phrases) {
    const pr = nOf.get(p.id);
    const base = { id: p.id, n: pr ? pr.n : null, target: p.target_text, known: p.known_text, role: p.phrase_role };
    if (!RX.test(p.target_text || '')) { findings.push({ ...base, why: "'bach hirach' without ychydig: not in the ruling" }); continue; }
    if (HELD.some((h) => h.test(p.id))) { skipped.push({ ...base, why: 'held by #485·AR for Aran' }); continue; }
    if (pr && pr.flagged) { skipped.push({ ...base, why: `open proof flag: ${pr.note || ''}` }); continue; }
    const nt = swap(p.target_text);
    const t = newTiles(p.decomposition || [], nt);
    if (t.error) { skipped.push({ ...base, why: t.error }); continue; }
    before[p.id] = tiles(p);
    const set = { target_text: nt };
    if (t.tiles) set.decomposition = t.tiles;
    ops.push({ op: 'phrase.update', phrase_id: p.id, set,
      expect: { target_text: p.target_text, known_text: p.known_text, decomposition: p.decomposition,
        known_audio_id: p.known_audio_id, target1_audio_id: p.target1_audio_id, target2_audio_id: p.target2_audio_id } });
    rows.push({ ...base, newTarget: nt, newTiles: t.tiles, audio: audio(p), tilesBefore: before[p.id] });
  }
  rows.sort((a, b) => (a.n || 1e9) - (b.n || 1e9));
  const south = scan(await seedsOf(S));
  fs.writeFileSync(`${OUT}/south-findings.json`, JSON.stringify({ course: S, phrases: south.phrases.map((p) => ({ id: p.id, target: p.target_text, known: p.known_text })), legos: south.legos, seeds: south.seeds }, null, 1));
  write('tiles-before', before);
  write('plan', { taught: { lego: taught.lego_id, target: taught.target_text, known: taught.known_text, is_new: taught.is_new, all: taughtAll.map((l) => l.lego_id) },
    counts: { phrases: rows.length, skipped: skipped.length, findings: findings.length, legoGaps: hits.legos.length, seedGaps: hits.seeds.length, south: south.phrases.length + south.legos.length + south.seeds.length },
    rows, skipped, findings, legoGaps: hits.legos, seedGaps: hits.seeds, ops });
  if (!ops.length) { console.log('nothing to do', JSON.stringify({ skipped, findings, legoGaps: hits.legos, seedGaps: hits.seeds })); return; }
  const r = await post({ ops, apply: mode === '--apply' });
  write(mode === '--apply' ? 'applied' : 'dryrun', { skipped, response: r });
  console.log(JSON.stringify({ ok: r.ok, error: r.error, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file, ops: ops.length,
    taught: taught.lego_id, skipped, findings: findings.length, legoGaps: hits.legos.length, seedGaps: hits.seeds.length, south: south.phrases.length }, null, 1));
  for (const c of rows) console.log(' ', c.n, c.id.split(':')[1], JSON.stringify(c.target), '->', JSON.stringify(c.newTarget), '|', JSON.stringify(c.known), (c.newTiles || []).map((t) => `${t.legoId}:${t.target}`).join(' + '));
})().catch((e) => { console.error(e.message); process.exit(1); });
