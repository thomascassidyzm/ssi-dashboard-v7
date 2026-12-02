#!/usr/bin/env node
'use strict';
// cs #894 (brief "888"): APPLY ita_for_eng family-5 long-LEGO splits (Kai YES 2 Dec 2026 12:29Z) from the cs #459 plan
// tools/course-optimization/ita-eng-long-lego-splits-2026-12-01.data.cjs. Writes only through Popty edit-batch; clips only
// through POST /api/audio/render (library first). No database code.
//
// Shape of a split (the eng_for_hin #508 pattern, tools/course-optimization/eng-for-hin-607-117-recut-2026-10-29.cjs):
//   both halves new  → the old LEGO id keeps its index and becomes the FIRST half (new basket from DECISIONS + a bare row);
//                      the SECOND half is inserted at the seed's next free index; the old rows (each holds the whole old LEGO,
//                      so both halves) move under it with their clips (insert copy + delete), plus any row of a LEGO between
//                      the two that now reaches forward to the second half. Old component tiles (the two halves) are deleted.
//   one half reused  → the old LEGO keeps index and rows and becomes the NEW half; the reused half is inserted at the next
//                      free index as a NOT-new LEGO carrying the reused LEGO's clips. No rows move.
// Each re-texted LEGO gets new known/target/intro clips in the same batch (O13).
//
//   node split.cjs check [ID…]          offline: P17 / ZUT / taught-word flags for the new rows (fresh GET /seeds)
//   node split.cjs run ID [--render] [--apply]   plan → clips (dry unless --render) → edit-batch dry run → apply (Kai key)
//   node split.cjs readback ID
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../..');
const PLAN = require(path.join(ROOT, 'tools/course-optimization/ita-eng-long-lego-splits-2026-12-01.data.cjs'));
const { DROP, REWORD, REUSE_AFTER, SPEAKER_GENDER, KNOWN_SUB = {} } = require('./decisions.cjs');
for (const [lid, subs] of Object.entries(KNOWN_SUB)) { // the plan's English follows a later live ruling (decisions.cjs KNOWN_SUB)
  const v = PLAN.legos[lid]; const sub = (t) => subs.reduce((a, [x, y]) => a.split(x).join(y), t);
  v.known = sub(v.known); for (const h of v.halves) { h.known = sub(h.known); if (h.intro) h.intro = sub(h.intro); }
  for (const r of v.row_moves || []) r.known = sub(r.known); for (const r of v.new_rows || []) r.known = sub(r.known);
}
const COURSE = 'ita_for_eng';
const AGENT = 'kai-894-ita-eng-long-lego';
const POPTY = 'http://localhost:3470';
const OUT = path.join(__dirname, 'applied');
const EV = path.join(process.env.HOME, 'ssi-evidence/ssi-dashboard-v7/ops/888-ita-eng-long-lego');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(EV, { recursive: true });
const PURPOSE = 'cs #894 ita_for_eng family-5 long-LEGO split (Kai YES 2 Dec)';
const APPROVAL = 'kai:2026-12-02:YES to the 20 ita_for_eng long-LEGO splits covers re-recording their lines in the course voice (off Azure, his 1 Dec direction) - cs #894';

const sid = (id) => String(id).split(':').pop();
const norm = (s) => String(s || '').toLowerCase().replace(/’/g, "'").replace(/[.,!?;:"«»¿¡]+/g, ' ').replace(/\s+/g, ' ').trim();
const toks = (s) => norm(s).replace(/'/g, "' ").split(' ').filter(Boolean);
const has = (hay, needle) => (` ${norm(hay)} `).includes(` ${norm(needle)} `);
const intro = (k) => `The Italian for: '${k}', is:`;
const pad = (n) => String(n).padStart(2, '0');

async function get(p) { const r = await fetch(POPTY + p, { headers: { 'x-agent-id': AGENT } }); return r.json(); }
async function post(p, body) {
  const r = await fetch(POPTY + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body), signal: AbortSignal.timeout(300000) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
let API;
async function loadApi(fresh) {
  const f = path.join(process.env.CS_SCRATCH || '/tmp', 'seeds.json');
  if (fresh || !fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(await get(`/api/production/${COURSE}/seeds`)));
  API = JSON.parse(fs.readFileSync(f, 'utf8'));
  const L = new Map(), P = new Map(), S = new Map();
  for (const s of API.seeds) { S.set(s.seed_number, s); for (const l of s.legos || []) { L.set(l.lego_id, l); for (const p of l.basket_phrases || []) P.set(sid(p.id), { ...p, _lego: l.lego_id }); } }
  return { L, P, S };
}

/** Course-wide known → Italian answers (phrases + LEGOs), for ZUT. */
function zutIndex({ L, P }) {
  const m = new Map(); const add = (k, t, w) => { const a = m.get(norm(k)) || []; a.push({ t: norm(t), w }); m.set(norm(k), a); };
  for (const l of L.values()) if (l.known_text) add(l.known_text, l.target_text, l.lego_id);
  for (const p of P.values()) if (p.phrase_role !== 'component') add(p.known_text, p.target_text, sid(p.id));
  return m;
}
/** Words (both sides) available at a point: every LEGO + component of earlier seeds and of this seed up to index. */
function taught({ L }, seed, idx, extra = []) {
  const it = new Set(), en = new Set();
  for (const l of L.values()) if (l.seed_number < seed || (l.seed_number === seed && l.lego_index <= idx)) {
    toks(l.target_text).forEach((w) => it.add(w)); toks(l.known_text).forEach((w) => en.add(w));
    for (const c of l.components || []) { toks(c.target).forEach((w) => it.add(w)); toks(c.known).forEach((w) => en.add(w)); }
  }
  for (const [k, t] of extra) { toks(t).forEach((w) => it.add(w)); toks(k).forEach((w) => en.add(w)); }
  return { it, en };
}

function shape(id, D) {
  const v = PLAN.legos[id]; if (!v || v.status !== 'plan') throw new Error(`${id} is not a planned split`);
  const l = D.L.get(id); if (!l) throw new Error(`${id} not live`);
  const first = v.halves.find((h) => h.order === 'first'), second = v.halves.find((h) => h.order === 'second');
  const reuse = v.halves.find((h) => !h.is_new);
  const seedLegos = [...D.L.values()].filter((x) => x.seed_number === v.seed);
  const nextIdx = Math.max(...seedLegos.map((x) => x.lego_index)) + 1;
  return { v, l, first, second, reuse, seedLegos, nextIdx, newId: `S${String(v.seed).padStart(4, '0')}L${pad(nextIdx)}` };
}

function newRowsFor(id) { return (PLAN.legos[id].new_rows || []).filter((r) => !DROP[`${id}|${r.known}`]).map((r) => (REWORD[`${id}|${r.known}`] ? { ...r, known: REWORD[`${id}|${r.known}`], planned_known: r.known } : r)); }

function check(id, D, Z) {
  const { v, l, first, second, reuse, seedLegos } = shape(id, D);
  const flags = [], hold = [];
  if (norm(l.target_text) !== norm(v.target) || norm(l.known_text) !== norm(v.known)) hold.push(`LEGO text changed live: ${l.known_text} | ${l.target_text}`);
  if (seedLegos.some((x) => x.lego_id !== id && x.lego_index > l.lego_index && !reuse && (norm(x.target_text) === norm(second.target)))) hold.push('second half already a LEGO later in the seed');
  // halves: ZUT on the new pairs
  for (const h of v.halves.filter((x) => x.is_new)) {
    const clash = (Z.get(norm(h.known)) || []).filter((a) => a.t !== norm(h.target));
    if (clash.length) flags.push(`HALF ZUT "${h.known}" → also ${[...new Set(clash.map((c) => `${c.t} (${c.w})`))].slice(0, 4).join('; ')}`);
    const later = [...D.L.values()].filter((x) => x.is_new && x.seed_number > v.seed && norm(x.target_text) === norm(h.target));
    if (later.length) flags.push(`REPEAT: later new LEGO ${later.map((x) => `${x.lego_id} ${x.known_text}|${x.target_text}`).join(', ')}`);
  }
  // live rows still hold the whole old LEGO (so both halves)
  for (const p of l.basket_phrases) if (p.phrase_role !== 'component' && !(has(p.target_text, l.target_text) || (has(p.target_text, first.target) && has(p.target_text, second.target)))) flags.push(`ROW ${sid(p.id)} lacks the whole old LEGO: ${p.target_text}`);
  // new rows
  const tw = taught(D, v.seed, l.lego_index, v.halves.map((h) => [h.known, h.target]));
  const half = v.halves.find((h) => h.order === 'first');
  for (const r of newRowsFor(id)) {
    const h = v.halves.find((x) => x.order === r.under);
    if (!has(r.target, h.target)) flags.push(`P17 target "${r.target}" lacks "${h.target}"`);
    if (!has(r.known, h.known)) flags.push(`P17 known "${r.known}" lacks "${h.known}"`);
    const clash = (Z.get(norm(r.known)) || []).filter((a) => a.t !== norm(r.target));
    if (clash.length) flags.push(`ZUT "${r.known}" → course has ${[...new Set(clash.map((c) => `${c.t} (${c.w})`))].join('; ')}`);
    const same = (Z.get(norm(r.known)) || []).filter((a) => a.t === norm(r.target));
    if (same.length) flags.push(`DUP "${r.known}" already ${same.map((c) => c.w).join(',')}`);
    const ui = toks(r.target).filter((w) => !tw.it.has(w)), ue = toks(r.known).filter((w) => !tw.en.has(w));
    if (ui.length) flags.push(`UNTAUGHT-IT [${ui.join(' ')}] in "${r.target}"`);
    if (ue.length) flags.push(`UNTAUGHT-EN [${ue.join(' ')}] in "${r.known}"`);
  }
  void half;
  return { flags, hold };
}

/** Pure: the edit-batch ops and the clip needs for one split. clips = { "role|text": audioId }. */
function build(id, D, clips) {
  const s = shape(id, D); const { v, l, first, second, reuse, seedLegos, nextIdx, newId } = s;
  const ops = [], need = [], log = [], holds = [];
  const clip = (role, text) => { need.push({ role, text }); return clips[`${role}|${text}`] || null; };
  const linkLego = (lid, slot, a) => ops.push({ op: 'audio.link', target: 'lego', lego_id: lid, slot, audio_id: a });
  const linkPhrase = (pid, slot, a) => ops.push({ op: 'audio.link', target: 'phrase', phrase_id: pid, slot, audio_id: a });
  const stayHalf = reuse ? v.halves.find((h) => h.is_new) : first; // the text the old LEGO id takes
  // 1. the old LEGO id becomes stayHalf, with fresh clips
  ops.push({ op: 'lego.update', lego_id: id, set: { known_text: stayHalf.known, target_text: stayHalf.target, type: 'A', components: null, known_audio_id: null, target1_audio_id: null, target2_audio_id: null, presentation_audio_id: null }, expect: { known_text: l.known_text, target_text: l.target_text } });
  const legoClips = (lid, h) => {
    const k = clip('known', h.known), t1 = clip('target1', h.target), t2 = clip('target2', h.target), pr = clip('presentation', intro(h.known));
    for (const [slot, a] of [['known', k], ['target1', t1], ['target2', t2], ['presentation', pr]]) if (a) linkLego(lid, slot, a);
    return { k, t1, t2 };
  };
  const stayClips = legoClips(id, stayHalf);
  // 2. the inserted LEGO
  const tmplPhrase = l.basket_phrases.find((p) => p.phrase_role === 'build') || l.basket_phrases[0];
  if (reuse) {
    const src = D.L.get(REUSE_AFTER[id] || reuse.reuse_of);
    if (!src || norm(src.target_text) !== norm(reuse.target) || norm(src.known_text) !== norm(reuse.known)) holds.push(`reused LEGO ${reuse.reuse_of} is not "${reuse.known} | ${reuse.target}" live (${src ? src.known_text + ' | ' + src.target_text : 'missing'})`);
    ops.push({ op: 'lego.insert', row: { seed_number: v.seed, lego_index: nextIdx, known_text: reuse.known, target_text: reuse.target, type: 'A', is_new: false, components: null, status: 'draft' } });
    if (src) for (const [slot, col] of [['known', 'known_audio_id'], ['target1', 'target1_audio_id'], ['target2', 'target2_audio_id']]) if (src[col]) linkLego(newId, slot, src[col]); else holds.push(`${src.lego_id} has no ${slot} clip`);
    log.push(`${id} → "${stayHalf.known} | ${stayHalf.target}" (new, keeps its ${l.basket_phrases.length} rows); ${newId} inserted not-new "${reuse.known} | ${reuse.target}" = ${src && src.lego_id}`);
  } else {
    ops.push({ op: 'lego.insert', row: { seed_number: v.seed, lego_index: nextIdx, known_text: second.known, target_text: second.target, type: 'A', is_new: true, components: null, status: 'draft' } });
    log.push(`${id} → "${first.known} | ${first.target}" (new basket); ${newId} inserted new "${second.known} | ${second.target}" (gets the old rows)`);
  }
  const secClips = reuse ? null : legoClips(newId, second);
  // 3. old component tiles go (they tiled the old whole)
  for (const p of l.basket_phrases.filter((p) => p.phrase_role === 'component')) { ops.push({ op: 'phrase.delete', phrase_id: p.id }); log.push(`  delete component ${sid(p.id)} ${p.known_text} | ${p.target_text}`); }
  // 4. rows
  const nums = (lid, letter) => { const xs = [...D.P.keys()].filter((k) => k.startsWith(lid + letter)).map((k) => +k.slice(lid.length + 1)); return xs.length ? Math.max(...xs) : 0; };
  const counters = {};
  const used = new Map(); // lego_index -> positions taken after this batch
  const deleted = new Set(l.basket_phrases.filter((p) => p.phrase_role === 'component').map((p) => p.id));
  const usedAt = (idx) => { if (!used.has(idx)) { const o = seedLegos.find((x) => x.lego_index === idx); used.set(idx, new Set((o ? o.basket_phrases : []).filter((p) => !deleted.has(p.id)).map((p) => p.position))); } return used.get(idx); };
  const takePos = (idx, want) => { const u = usedAt(idx); let p = want; while (p == null || u.has(p)) p = p == null ? 1 : p + 1; u.add(p); return p; };
  const nextLabel = (lid, role) => { const L1 = role === 'build' ? 'B' : 'U'; const key = lid + L1; counters[key] = (counters[key] ?? nums(lid, L1)) + 1; return `${lid}${L1}${pad(counters[key])}`; };
  const copyRow = (p, toLid, toIdx, why) => {
    const nid = nextLabel(toLid, p.phrase_role);
    const row = { ...p }; for (const c of ['_lego', 'known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id', 'target1_duration_ms', 'target2_duration_ms', 'last_edit_event_id', 'created_at', 'updated_at', 'version', 'decomposition', 'decomposition_course_version', 'display_tiling', 'display_tiling_version', 'hand_lock_overrides']) delete row[c];
    const md = { ...(p.metadata || {}), moved_from: sid(p.id), moved_by: 'cs #894' }; if (md.buildup === 'lego') delete md.buildup;
    Object.assign(row, { id: `${COURSE}:${nid}`, lego_index: toIdx, metadata: md, position: takePos(toIdx, p.position) });
    ops.push({ op: 'phrase.insert', row });
    usedAt(p.lego_index).delete(p.position); // freed once the old row is deleted (its delete precedes every later insert)
    for (const [slot, col] of [['known', 'known_audio_id'], ['target1', 'target1_audio_id'], ['target2', 'target2_audio_id']]) if (p[col]) ops.push({ op: 'audio.link', target: 'phrase', phrase_id: row.id, slot, audio_id: p[col], allow_text_mismatch: true }); else holds.push(`${sid(p.id)} has no ${slot} clip`); // the same clip the row played (a female take may say 'occupata')
    ops.push({ op: 'phrase.delete', phrase_id: p.id });
    log.push(`  move ${sid(p.id)} → ${nid} (${why}): ${p.known_text} | ${p.target_text}`);
  };
  if (!reuse) {
    for (const p of l.basket_phrases.filter((p) => p.phrase_role !== 'component')) copyRow(p, newId, nextIdx, 'holds the whole old LEGO');
    for (const o of seedLegos.filter((x) => x.lego_index > l.lego_index && x.lego_id !== id)) for (const p of o.basket_phrases) if (p.phrase_role !== 'component' && has(p.target_text, second.target)) copyRow(p, newId, nextIdx, `${o.lego_id} row reaches forward to "${second.target}"`);
  }
  const newRow = (lid, idx, role, position, known, target, cl, gender) => {
    const nid = nextLabel(lid, role);
    const row = { ...tmplPhrase }; for (const c of ['_lego', 'known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id', 'target1_duration_ms', 'target2_duration_ms', 'last_edit_event_id', 'created_at', 'updated_at', 'version', 'decomposition', 'decomposition_course_version', 'display_tiling', 'display_tiling_version', 'hand_lock_overrides', 'qa_checked', 'frame_mask']) delete row[c];
    Object.assign(row, { id: `${COURSE}:${nid}`, seed_number: v.seed, lego_index: idx, phrase_role: role, position: takePos(idx, position), known_text: known, target_text: target, introduce: true, status: 'draft', connected_lego_ids: [], lego_position: 'middle', word_count: target.length, lego_count: 1, metadata: { format: 'build_use', source: 'cs #894 family-5 split (plan cs #459, Kai YES 2 Dec)', ...(cl.bare ? { buildup: 'lego' } : {}) }, hand_edited_by: null, hand_edited_at: null, hand_order: null, hand_edit_held: null });
    ops.push({ op: 'phrase.insert', row });
    const k = cl.k || clip('known', known), t1 = cl.t1 || clip('target1', target), t2 = cl.t2 || clip('target2', target);
    for (const [slot, a] of [['known', k], ['target1', t1], ['target2', t2]]) if (a) linkPhrase(row.id, slot, a);
    log.push(`  new ${nid} ${role}${cl.bare ? ' (bare LEGO)' : ''}: ${known} | ${target}`);
  };
  // bare-LEGO build rows (course norm: B01 = the LEGO itself), on the LEGO's own clips
  newRow(id, l.lego_index, 'build', 1, stayHalf.known, stayHalf.target, { ...stayClips, bare: true });
  if (!reuse) newRow(newId, nextIdx, 'build', 1, second.known, second.target, { ...secClips, bare: true });
  const splitAt = ops.length; // ops before this: the split itself (atomic); after: the first half's new basket (second batch if >100)
  let pos = 2;
  for (const r of newRowsFor(id)) { const under = r.under === 'first' ? [id, l.lego_index] : [newId, nextIdx]; newRow(under[0], under[1], r.role, pos++, r.known, r.target, {}); }
  return { ops, need, log, holds, newId, shape: s, splitAt };
}

async function renderNeeds(id, need, real) {
  const f = path.join(OUT, `${id}.clips.json`); const clips = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  let chars = 0; const refused = []; const seen = new Set();
  for (const n of need) {
    const key = `${n.role}|${n.text}`; if (clips[key] || seen.has(key)) continue; seen.add(key);
    let res = await post('/api/audio/render', { courseCode: COURSE, role: n.role, text: n.text, purpose: `${PURPOSE} ${id}`, dryRun: !real });
    let b = res.body || {};
    if (b.code === 'EXISTS_IN_LANGUAGE') {
      // Kai's room, 2 Dec: link an existing clip ONLY when it is in this course's own voice for the slot (the voice the refusal
      // names for "a second performance"); never pull an Azure/xAI take from another course into ita_for_eng. Otherwise re-record
      // in the course voice under Kai's approval (his YES to the splits; his 1 Dec direction off Azure), as #897·AN does.
      const own = (String(b.error).match(/second performance in (\S+)/) || [])[1];
      const cands = [...String(b.error).matchAll(/([0-9a-f]{8}-[0-9a-f-]{27}) \(voice ([^,]+), (\S+) (\w+)\)/g)].map((m) => ({ id: m[1], voice: m[2], course: m[3], role: m[4] }));
      const pick = own && cands.find((c) => c.voice === own);
      if (pick) {
        if (real) { clips[key] = pick.id; fs.writeFileSync(f, JSON.stringify(clips, null, 1)); fs.appendFileSync(path.join(OUT, 'renders.jsonl'), JSON.stringify({ id, role: n.role, text: n.text, audioId: pick.id, source: `exists-in-language:${pick.voice}:${pick.course}`, charsSpent: 0 }) + '\n'); }
        console.log(`  ${real ? '' : 'DRY '}${n.role} "${n.text}" → EXISTS_IN_LANGUAGE in the course voice, link ${pick.id} (${pick.course} ${pick.role})`);
        continue;
      }
      if (real && process.env.CS_CONV_TOKEN) {
        const r2 = await fetch(POPTY + '/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT, 'x-cs-conv': process.env.CS_CONV_TOKEN },
          body: JSON.stringify({ courseCode: COURSE, role: n.role, text: n.text, purpose: `${PURPOSE} ${id} (re-record in the course voice)`, approval: APPROVAL }) });
        res = { status: r2.status, body: await r2.json().catch(() => ({})) }; b = res.body || {};
        console.log(`  ${n.role} "${n.text}" → EXISTS_IN_LANGUAGE (only other voices: ${cands.map((c) => c.voice).join(', ')}); re-record with Kai approval → ${res.status} ${b.source || b.code || ''}`);
      }
    }
    if (b.code === 'RERECORD_NOT_PERMITTED' && real && process.env.CS_CONV_TOKEN) {
      // a working clip with this text exists in another voice (e.g. a retired xAI intro). Kai's YES covers re-recording in the
      // course voice; the door's own approval field is tried ONCE. A second refusal is the answer and the LEGO is held.
      const r2 = await fetch(POPTY + '/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT, 'x-cs-conv': process.env.CS_CONV_TOKEN },
        body: JSON.stringify({ courseCode: COURSE, role: n.role, text: n.text, purpose: `${PURPOSE} ${id} (re-record in the course voice)`, approval: APPROVAL }) });
      res = { status: r2.status, body: await r2.json().catch(() => ({})) }; b = res.body || {};
      console.log(`  ${n.role} "${n.text}" → RERECORD_NOT_PERMITTED; with Kai approval → ${res.status} ${b.source || b.code || ''}`);
    }
    if (res.status !== 200 || !b.ok) { refused.push({ key, status: res.status, code: b.code, error: b.error }); if (real) break; continue; }
    const spent = real ? (b.charsSpent || 0) : (b.wouldSpendChars ?? (b.source === 'library' ? 0 : n.text.length));
    chars += spent;
    if (real && b.audioId) {
      if (n.role.startsWith('target') && b.renderText && norm(b.renderText) !== norm(n.text) && !SPEAKER_GENDER.has(n.text)) { refused.push({ key, code: 'SPOKEN_DIFFERS', spoken: b.renderText, audioId: b.audioId }); continue; }
      clips[key] = b.audioId; fs.writeFileSync(f, JSON.stringify(clips, null, 1));
      fs.appendFileSync(path.join(OUT, 'renders.jsonl'), JSON.stringify({ id, role: n.role, text: n.text, audioId: b.audioId, s3Key: b.s3Key, source: b.source, charsSpent: b.charsSpent || 0, renderText: b.renderText }) + '\n');
    }
    console.log(`  ${real ? '' : 'DRY '}${n.role} "${n.text}" → ${b.source} ${spent} ${b.audioId || ''}${b.renderText && b.renderText !== n.text ? ' spoken="' + b.renderText + '"' : ''}`);
  }
  return { clips, chars, refused };
}

/** Gender first (cs #460): a new third-person/neutral target text gets a stored no-variant row so the gender prep does not
 *  invent a feminine reading; SPEAKER_GENDER texts (first-person agreement) are left to the route's own prep. */
async function genderRows(texts, real) {
  const ops = [];
  for (const t of [...new Set(texts)]) {
    if (SPEAKER_GENDER.has(t)) continue;
    const r = await get(`/api/production/${COURSE}/gender-expansions?text=${encodeURIComponent(t)}`);
    const row = (r.rows || [])[0];
    if (!row) ops.push({ op: 'gender.insert', row: { course_code: COURSE, original_text: t, language: 'ita', expanded_f: null, expanded_m: null, text_side: 'target', processed_at: new Date().toISOString() } });
  }
  if (!ops.length) return true;
  const d = await post(`/api/production/${COURSE}/edit-batch`, { ops, apply: !!real });
  console.log(`  gender no-variant rows: ${ops.length} ${real ? 'APPLIED' : 'dry'} ${d.status} ${d.body.error || ''}`);
  return d.status === 200;
}


/** Kai's hard rule (2 Dec): at most 3 jobs write to the SSi DB at once, and a writer pauses while the load gate is red.
 *  Popty keeps no registry of writers, so "other writers" is counted conservatively as the active systemd user units
 *  (other than this job's) whose names mark an apply/render/re-record/fill/band run; the load signal is the governor's
 *  own recorder reading (services/shared/db-load-governor.cjs: red = no reading, ≥2 learner backends waiting, ≥3 slow). */
function otherWriters() {
  let out = ''; try { out = execFileSync('systemctl', ['--user', 'list-units', '--state=active', '--no-legend', '--plain', 'cs-long-*'], { encoding: 'utf8' }); } catch {}
  return out.split('\n').map((l) => l.trim().split(/\s+/)[0]).filter((u) => u && /\.service$/.test(u) && !/894/.test(u) && /apply|render|rerec|re-rec|fill|band|night-run|writer|changeset/i.test(u));
}
function loadRed() {
  try { const g = require(path.join(ROOT, 'services/shared/db-load-governor.cjs')).fromRecorder(); return !g || !g.ok || g.learnerWaiting >= 2 || g.learnerSlow >= 3 ? (g ? JSON.stringify(g) : 'no reading') : null; } catch (e) { return 'no reading: ' + e.message; }
}
async function waitTurn(what) {
  for (let i = 0; ; i++) {
    const w = otherWriters(), red = loadRed();
    if (w.length < 3 && !red) { if (i) console.log(`  gate open for ${what} after ${i} min`); return; }
    if (i % 10 === 0) console.log(`  waiting (${what}): ${w.length} other writers [${w.join(' ')}]${red ? '; load RED ' + red : ''}`);
    await new Promise((r) => setTimeout(r, 60000));
  }
}

function signedBatch(body) {
  const f = path.join(process.env.CS_SCRATCH || '/tmp', `batch-${Date.now()}.json`); fs.writeFileSync(f, JSON.stringify(body));
  let out; try { out = execFileSync('node', [path.join(ROOT, 'tools/agent-admin/call.cjs'), '--key', 'kai', '--agent', AGENT, 'POST', `/api/admin/course-edit/${COURSE}/edit-batch`, '--body-file', f], { encoding: 'utf8', maxBuffer: 64 << 20 }); } catch (e) { out = String(e.stdout || '{}'); }
  return JSON.parse(out.slice(out.indexOf('{')));
}

async function run(id, { render, apply }) {
  const D = await loadApi(true); const Z = zutIndex(D);
  const c = check(id, D, Z); if (c.hold.length) { console.log('HOLD', id, c.hold); return { id, held: c.hold }; }
  if (c.flags.length) console.log('flags:\n  ' + c.flags.join('\n  '));
  let b = build(id, D, {});
  if (b.holds.length) { console.log('HOLD', id, b.holds); return { id, held: b.holds }; }
  console.log(b.log.join('\n'));
  await waitTurn(`${id} renders`);
  const tgtTexts = b.need.filter((n) => n.role === 'target1').map((n) => n.text);
  if (!(await genderRows(tgtTexts, render))) return { id, held: ['gender rows refused (see log; a Popty restart drain answers 503)'] };
  const r = await renderNeeds(id, b.need, render);
  console.log(`  clips: ${render ? 'spent' : 'would spend'} ${r.chars} chars, ${r.refused.length} refused ${JSON.stringify(r.refused)}`);
  b = build(id, D, r.clips);
  const missing = [...new Set(b.need.filter((n) => !r.clips[`${n.role}|${n.text}`]).map((n) => `${n.role}|${n.text}`))];
  // Popty refuses >100 ops a request (BULK_EDIT): the split itself goes in one atomic batch, the first half's new rows in a second.
  // Batch 1 must carry at least one practice row beyond the bare LEGO (Popty DEBUT_WITHOUT_PRACTICE), so it is cut at the
  // last new-row boundary that fits in 100 ops.
  let cut = b.splitAt;
  for (let i = b.splitAt + 1; i <= Math.min(100, b.ops.length); i++) if (i === b.ops.length || b.ops[i].op === 'phrase.insert') cut = i;
  const parts = b.ops.length <= 100 ? [b.ops] : [b.ops.slice(0, cut), b.ops.slice(cut)];
  if (parts.some((x) => x.length > 100)) return { id, held: [`a batch would still exceed 100 ops (${parts.map((x) => x.length)})`] };
  const drys = [];
  for (const part of parts) {
    const dry = await post(`/api/production/${COURSE}/edit-batch`, { ops: render ? part : part.filter((o) => o.op !== 'audio.link' || o.audio_id), reason: PURPOSE });
    console.log(`  edit-batch dry: ${dry.status} ${dry.body.ok} ${dry.body.error || ''} ${dry.body.code || ''} (${part.length} ops)`);
    if (dry.status !== 200) console.log(JSON.stringify(dry.body).slice(0, 1500));
    drys.push(dry);
    if (dry.status !== 200) break; // the second part depends on the first (new LEGO ids), so its dry run only means something after it
  }
  fs.writeFileSync(path.join(EV, `${id}-dry.json`), JSON.stringify({ ops: b.ops, response: drys.map((d) => d.body) }, null, 1));
  if (!apply) return { id, dry: drys.map((d) => d.status), chars: r.chars };
  if (missing.length) { console.log('NOT APPLYING, no clip for', missing); return { id, held: ['no clip: ' + missing.join('; ') + ' ' + JSON.stringify(r.refused)] }; }
  if (drys[0].status !== 200) return { id, held: [`dry run ${drys[0].status} ${drys[0].body.code || drys[0].body.error}`] };
  const events = [];
  for (const [i, part] of parts.entries()) {
    await waitTurn(`${id} apply ${i + 1}/${parts.length}`);
    const res = signedBatch({ ops: part, apply: true, reason: PURPOSE });
    fs.writeFileSync(path.join(OUT, `${id}-applied${parts.length > 1 ? '-' + (i + 1) : ''}.json`), JSON.stringify({ log: i ? [] : b.log, ops: part, response: res }, null, 1));
    console.log(`  APPLIED ${i + 1}/${parts.length} ok=${res.ok} event=${res.event_id || res.eventId} ${res.error || ''} ${res.code || ''}`);
    if (!res.ok) return { id, applied: i > 0 ? 'partial' : false, events, held: [`apply ${i + 1}/${parts.length}: ${res.code || res.error}`] };
    events.push(res.event_id || res.eventId);
  }
  return { id, applied: true, event: events.join(','), newId: b.newId };
}

async function readback(id) {
  const D = await loadApi(true); const v = PLAN.legos[id];
  const legos = [...D.L.values()].filter((x) => x.seed_number === v.seed).sort((a, b) => a.lego_index - b.lego_index);
  let silent = 0;
  for (const l of legos) {
    const miss = ['known_audio_id', 'target1_audio_id', 'target2_audio_id'].concat(l.is_new ? ['presentation_audio_id'] : []).filter((c) => !l[c]);
    silent += miss.length;
    const pres = l.is_new ? await get(`/api/production/${COURSE}/presentation/${l.lego_id}`) : {};
    console.log(`${l.lego_id} ${l.is_new ? 'new' : 'not-new'} ${l.type} "${l.known_text} | ${l.target_text}" rows=${l.basket_phrases.length}${miss.length ? ' SILENT ' + miss : ''}${pres.text ? ' intro="' + pres.text.replace(/<[^>]+>/g, '').trim() + '"' : ''}`);
    for (const p of l.basket_phrases.sort((a, b) => a.position - b.position)) {
      const m = ['known_audio_id', 'target1_audio_id', 'target2_audio_id'].filter((c) => !p[c]); silent += m.length;
      const p17 = p.phrase_role === 'component' || has(p.target_text, l.target_text);
      console.log(`   ${sid(p.id)} ${p.phrase_role[0]} ${p.known_text} | ${p.target_text}${m.length ? ' SILENT ' + m : ''}${p17 ? '' : ' P17!'}`);
    }
  }
  console.log(`silent slots: ${silent}`);
  return silent;
}

if (require.main === module) (async () => {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'check') {
    const D = await loadApi(false); const Z = zutIndex(D);
    for (const id of rest.length ? rest : Object.keys(PLAN.legos).filter((k) => PLAN.legos[k].status === 'plan')) { const c = check(id, D, Z); console.log(`## ${id}${c.hold.length ? ' HOLD ' + c.hold : ''}\n  ${c.flags.join('\n  ')}`); }
  } else if (cmd === 'build') { const D = await loadApi(false); const b = build(rest[0], D, {}); console.log(b.log.join('\n'), b.holds, b.ops.length, 'ops'); }
  else if (cmd === 'run') console.log(JSON.stringify(await run(rest[0], { render: rest.includes('--render'), apply: rest.includes('--apply') })));
  else if (cmd === 'relink-known') {
    // relink-known ID "<text>" lego:<id>… phrase:<id>… — make-before-break: record <text> in the course's English voice (Kai approval past
    // EXISTS_IN_LANGUAGE), then point the named known slots at it in one batch (expect = the clip they hold now).
    const [id, text, ...slots] = rest; const f = path.join(OUT, `${id}.clips.json`);
    const c = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; delete c[`known|${text}`]; fs.writeFileSync(f, JSON.stringify(c, null, 1));
    const r = await renderNeeds(id, [{ role: 'known', text }], true); const a = r.clips[`known|${text}`];
    if (!a) { console.log('HELD: no course-voice clip', JSON.stringify(r.refused)); return; }
    const ops = slots.map((x) => { const [t, k] = x.split(':'); return t === 'lego' ? { op: 'audio.link', target: 'lego', lego_id: k, slot: 'known', audio_id: a } : { op: 'audio.link', target: 'phrase', phrase_id: `${COURSE}:${k}`, slot: 'known', audio_id: a }; });
    const d = await post(`/api/production/${COURSE}/edit-batch`, { ops, reason: PURPOSE }); console.log('dry', d.status, d.body.error || '');
    if (d.status !== 200) return;
    const ap = await post(`/api/production/${COURSE}/edit-batch`, { ops, apply: true, reason: `${PURPOSE}: course-voice English replaces a cross-course Azure clip (Kai room 2 Dec)` });
    fs.writeFileSync(path.join(OUT, `${id}-relink-known.json`), JSON.stringify({ ops, response: ap.body }, null, 1)); console.log('APPLIED', ap.status, ap.body.event_id || ap.body.error);
  }
  else if (cmd === 'readback') await readback(rest[0]);
  else console.log('usage: split.cjs check|build|run|readback');
})().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { build, check, shape };
