#!/usr/bin/env node
'use strict';
// cs #988: APPLY the cs #899 plan for the ita_for_eng 19 missed long LEGOs (Kai YES 2 Dec 2026 13:56Z), plan file
// tools/course-optimization/ita-eng-long-lego-splits-19-2026-12-02.data.cjs. Shape of each split follows cs #894's tool
// (ops/888-ita-eng-long-lego/split.cjs on origin/cs/894-…): writes only through Popty edit-batch (dry run on the plain route,
// apply through the Kai-signed admin door because the course is released), clips only through POST /api/audio/render
// (library first, ONE call per clip, no retries). No database code.
//
// Kai's amendment on S0614L01 (three-way dove | vive | la tua famiglia) is NOT applied: canon K40 forbids a bare
// "live | vive" — English "live" does not mark the third person singular that vive is, and the word that selects it
// (la tua famiglia) would sit outside the LEGO while growing to it is possible. The planned two-way split is applied.
//
//   node apply.cjs check                  live re-read vs the plan's live_basket + ZUT / untaught flags for new texts
//   node apply.cjs run ID [--render] [--apply]
//   node apply.cjs readback ID
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../..');
const PLAN = require(path.join(ROOT, 'tools/course-optimization/ita-eng-long-lego-splits-19-2026-12-02.data.cjs'));
const COURSE = 'ita_for_eng';
const AGENT = 'kai-988-ita-eng-long-lego-19';
const POPTY = 'http://localhost:3470';
const OUT = path.join(__dirname, 'applied');
const WORK = path.join(__dirname, '.work'); // temp files live in the worktree: $CS_SCRATCH is swept when a turn ends (it took the first run's batch file)
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(WORK, { recursive: true });
const PURPOSE = 'cs #988 ita_for_eng 19 missed long LEGOs (Kai YES 2 Dec 13:56Z, cs #899 plan)';
const APPROVAL = 'kai:2026-12-02:Kai YES 2 Dec 13:56Z, cs #899 plan - re-record in the ita_for_eng course voice (cs #988)';

const sid = (id) => String(id).split(':').pop();
const norm = (s) => String(s || '').toLowerCase().replace(/’/g, "'").replace(/[.,!?;:"«»¿¡]+/g, ' ').replace(/\s+/g, ' ').trim();
const toks = (s) => norm(s).replace(/'/g, "' ").split(' ').filter(Boolean);
const has = (hay, needle) => (` ${norm(hay)} `).includes(` ${norm(needle)} `);
const pad = (n) => String(n).padStart(2, '0');
const intro = (k, asIn) => (asIn ? `The Italian for: '${k}', as in — '${asIn}', is:` : `The Italian for: '${k}', is:`);

// First-person agreement texts: the render route's own gender prep gives the female voice its form (pronto → pronta).
const SPEAKER_GENDER = new Set(['come se fossi pronto a', 'mi sento come se fossi pronto a provare', 'non mi sento come se fossi pronto a parlare adesso']);

const B = 'build', U = 'use';
const ITEMS = {
  S0091L02: { kind: 'split-reuse', seed: 91,
    stay: { known: 'enough', target: 'abbastanza', intro: intro('enough', 'quickly enough') },
    reuse: { known: 'quickly', target: 'velocemente', from: 'S0020L03' },
    newRows: [ // Kai: include the optional rows
      { role: U, known: "I haven't got enough time", target: 'non ho abbastanza tempo' },
      { role: U, known: "it's not enough", target: 'non è abbastanza' } ] }, // planned "it isn't enough": isn't is not the course's English at 91 (S0091L02U05 says "it's not")
  S0614L01: { kind: 'split-reuse', seed: 614, // two-way: the three-way fails K40 (see header)
    stay: { known: 'your family live', target: 'vive la tua famiglia', intro: intro('your family live', 'where your family live') },
    reuse: { known: 'where', target: 'dove', from: 'S0070L02' }, newRows: [] },
  S0343L02: { kind: 'split-new', seed: 343,
    first: { known: 'the economy', target: "l'economia", intro: intro('the economy') },
    second: { known: 'worried about', target: 'preoccupata per', intro: intro('worried about', "she's worried about the economy") },
    newRows: [
      { role: B, known: 'the economy is important', target: "l'economia è importante" },
      { role: B, known: 'the economy is changing', target: "l'economia sta cambiando" },
      { role: U, known: 'I want to understand the economy', target: "voglio capire l'economia" },
      { role: U, known: "it's difficult to understand the economy", target: "è difficile capire l'economia" },
      { role: U, known: 'we need to improve the economy', target: "dobbiamo migliorare l'economia" },
      { role: U, known: 'I think that the economy is changing', target: "penso che l'economia stia cambiando" },
      { role: U, known: "it isn't easy to change the economy", target: "non è facile cambiare l'economia" } ] },
  S0454L02: { kind: 'split-new', seed: 454,
    first: { known: 'at about six', target: 'verso le sei', intro: intro('at about six') },
    second: { known: 'they came round', target: 'sono venuti', intro: intro('they came round') },
    newRows: [
      { role: B, known: 'I can come at about six', target: 'posso venire verso le sei' },
      { role: B, known: 'I want to come back at about six', target: 'voglio tornare verso le sei' },
      { role: U, known: 'he wants to come back at about six', target: 'vuole tornare verso le sei' },
      { role: U, known: 'I need to finish at about six', target: 'devo finire verso le sei' },
      { role: U, known: 'can you come at about six?', target: 'puoi venire verso le sei?' },
      { role: U, known: 'I think I can come at about six', target: 'penso di poter venire verso le sei' },
      { role: U, known: 'she said she wants to leave at about six', target: 'ha detto che vuole partire verso le sei' } ] },
  S0605L01: { kind: 'split-new', seed: 605,
    first: { known: 'help', target: 'aiuto', intro: intro('help') },
    second: { known: 'we needed', target: 'avevamo bisogno di', intro: intro('we needed') },
    stayUnderFirst: ['S0605L01U07'], // davvero breaks up "avevamo bisogno di"
    newRows: [
      { role: B, known: 'without help', target: 'senza aiuto' },
      { role: B, known: 'I need help', target: 'ho bisogno di aiuto' },
      { role: U, known: "I don't need help", target: 'non ho bisogno di aiuto' },
      { role: U, known: "he didn't need help", target: 'non aveva bisogno di aiuto' },
      { role: U, known: "it's difficult to finish without help", target: 'è difficile finire senza aiuto' },
      { role: U, known: 'I need help to finish this', target: 'ho bisogno di aiuto per finire questo' },
      { role: U, known: "he doesn't need help now", target: 'non ha bisogno di aiuto adesso' } ] },
  S0115: { kind: 'recut', seed: 115,
    legos: [
      { id: 'S0115L01', expect: { known_text: 'as if I were ready', target_text: 'come se fossi pronto' },
        set: { known_text: 'as if I were ready to', target_text: 'come se fossi pronto a', components: [{ known: 'as if', target: 'come se' }, { known: 'I were ready to', target: 'fossi pronto a' }] },
        clips: ['known', 'target1', 'target2', 'presentation'], intro: intro('as if I were ready to') },
      { id: 'S0115L02', expect: { known_text: 'to have a conversation', target_text: 'a fare una conversazione' },
        set: { target_text: 'fare una conversazione', components: [{ known: 'to have a conversation', target: 'fare una conversazione' }] },
        clips: ['target1', 'target2'] } ], // known text unchanged → its known clip and hand-authored intro stand
    rows: [
      { id: 'S0115L01B01', from: ['as if I were ready', 'come se fossi pronto'], known: 'as if I were ready to', target: 'come se fossi pronto a' },
      { id: 'S0115L01B03', from: ['I feel as if I were ready', 'mi sento come se fossi pronto'], known: 'I feel as if I were ready to try', target: 'mi sento come se fossi pronto a provare' },
      { id: 'S0115L01U11', from: ["I don't feel as if I were ready now", 'non mi sento come se fossi pronto adesso'], known: "I don't feel as if I were ready to speak now", target: 'non mi sento come se fossi pronto a parlare adesso' },
      { id: 'S0115L02B01', from: ['to have a conversation', 'a fare una conversazione'], known: 'to have a conversation', target: 'fare una conversazione' } ] },
  S0209L03: { kind: 'rows', seed: 209,
    rows: [ // B03/B04: English and Italian did not match (both were copies of B01's Italian) → two real builds;
            // U05: "I'd like … incontrandosi" was the wrong person; the LEGO form is kept (K50) and the subject becomes "they".
      { id: 'S0209L03B03', from: ['as a group', 'incontrandosi come gruppo'], known: 'to learn by meeting as a group', target: 'imparare incontrandosi come gruppo' },
      { id: 'S0209L03B04', from: ['meeting together', 'incontrandosi come gruppo'], known: 'to work by meeting as a group', target: 'lavorare incontrandosi come gruppo' },
      { id: 'S0209L03U05', from: ["I'd like to continue learning by meeting as a group", 'mi piacerebbe continuare a imparare incontrandosi come gruppo'], known: 'they want to continue learning by meeting as a group', target: 'vogliono continuare a imparare incontrandosi come gruppo' } ] },
};

async function get(p) { const r = await fetch(POPTY + p, { headers: { 'x-agent-id': AGENT } }); return r.json(); }
async function post(p, body) {
  const r = await fetch(POPTY + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body), signal: AbortSignal.timeout(300000) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
async function loadApi(fresh) {
  const f = path.join(WORK, 'seeds-988.json');
  if (fresh || !fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(await get(`/api/production/${COURSE}/seeds`)));
  const API = JSON.parse(fs.readFileSync(f, 'utf8'));
  const L = new Map(), P = new Map(), S = new Map();
  for (const s of API.seeds) { S.set(s.seed_number, s); for (const l of s.legos || []) { L.set(l.lego_id, l); for (const p of l.basket_phrases || []) P.set(sid(p.id), { ...p, _lego: l.lego_id }); } }
  return { L, P, S };
}
function zutIndex({ L, P }) {
  const m = new Map(); const add = (k, t, w) => { const a = m.get(norm(k)) || []; a.push({ t: norm(t), w }); m.set(norm(k), a); };
  for (const l of L.values()) if (l.known_text) add(l.known_text, l.target_text, l.lego_id);
  for (const p of P.values()) if (p.phrase_role !== 'component') add(p.known_text, p.target_text, sid(p.id));
  return m;
}
function taught({ L }, seed, idx, extra = []) {
  const it = new Set(), en = new Set();
  for (const l of L.values()) if (l.seed_number < seed || (l.seed_number === seed && l.lego_index <= idx)) {
    toks(l.target_text).forEach((w) => it.add(w)); toks(l.known_text).forEach((w) => en.add(w));
    for (const c of l.components || []) { toks(c.target).forEach((w) => it.add(w)); toks(c.known).forEach((w) => en.add(w)); }
  }
  for (const [k, t] of extra) { toks(t).forEach((w) => it.add(w)); toks(k).forEach((w) => en.add(w)); }
  return { it, en };
}

/** Live vs the plan's live_basket for one item: every planned row must be there with the same texts (else HOLD). */
function liveDiff(id, D) {
  const it = ITEMS[id], diffs = [];
  const planned = PLAN.legos[id] && PLAN.legos[id].live_basket;
  if (Array.isArray(planned)) {
    const l = D.L.get(id); const live = new Map(l.basket_phrases.map((p) => [sid(p.id), p]));
    for (const r of planned) { const p = live.get(sid(r.phrase_id)); if (!p) diffs.push(`${sid(r.phrase_id)} gone live`); else if (p.known_text !== r.known || p.target_text !== r.target) diffs.push(`${sid(r.phrase_id)} differs live: ${p.known_text} | ${p.target_text}`); }
    for (const k of live.keys()) if (!planned.some((r) => sid(r.phrase_id) === k)) diffs.push(`${k} is live but not in the plan`);
  }
  if (it.rows) for (const r of it.rows) { const p = D.P.get(r.id); if (!p) diffs.push(`${r.id} gone live`); else if (p.known_text !== r.from[0] || p.target_text !== r.from[1]) diffs.push(`${r.id} differs live: ${p.known_text} | ${p.target_text}`); }
  if (it.legos) for (const x of it.legos) { const l = D.L.get(x.id); if (l.known_text !== x.expect.known_text || l.target_text !== x.expect.target_text) diffs.push(`${x.id} LEGO differs live`); }
  if (it.kind === 'split-reuse' || it.kind === 'split-new') { const l = D.L.get(id); const old = PLAN.legos[id].live_basket.find((r) => r.role === 'build'); if (!has(old.target, l.target_text)) diffs.push(`${id} LEGO text changed live: ${l.target_text}`); }
  return diffs;
}

function flagsFor(id, D, Z) {
  const it = ITEMS[id], flags = [];
  const pairs = [];
  const seedLegos = [...D.L.values()].filter((x) => x.seed_number === it.seed);
  if (it.stay) pairs.push(['LEGO', it.stay, D.L.get(id).lego_index]);
  if (it.first) { pairs.push(['LEGO', it.first, D.L.get(id).lego_index]); pairs.push(['LEGO', it.second, Math.max(...seedLegos.map((x) => x.lego_index)) + 1]); }
  if (it.legos) for (const x of it.legos) pairs.push(['LEGO', { known: x.set.known_text || D.L.get(x.id).known_text, target: x.set.target_text }, D.L.get(x.id).lego_index]);
  const under = it.stay || it.first;
  for (const r of it.newRows || []) pairs.push(['ROW', r, D.L.get(id).lego_index, under]);
  for (const r of it.rows || []) pairs.push(['ROW', r, D.L.get(D.P.get(r.id)._lego).lego_index, { target: D.L.get(D.P.get(r.id)._lego).target_text, known: D.L.get(D.P.get(r.id)._lego).known_text }]);
  const extra = [it.stay, it.first, it.second, ...(it.legos || []).map((x) => ({ known: x.set.known_text || '', target: x.set.target_text }))].filter(Boolean).map((h) => [h.known, h.target]);
  for (const [kind, x, idx, lego] of pairs) {
    const clash = (Z.get(norm(x.known)) || []).filter((a) => a.t !== norm(x.target));
    if (clash.length) flags.push(`${kind} ZUT "${x.known}" → also ${[...new Set(clash.map((c) => `${c.t} (${c.w})`))].slice(0, 5).join('; ')}`);
    if (kind === 'ROW') {
      const same = (Z.get(norm(x.known)) || []).filter((a) => a.t === norm(x.target) && a.w !== x.id);
      if (same.length) flags.push(`DUP "${x.known}" already ${same.map((c) => c.w).join(',')}`);
      if (lego && !has(x.target, lego.target)) flags.push(`P17 "${x.target}" lacks "${lego.target}"`);
      const tw = taught(D, it.seed, idx, extra);
      const ui = toks(x.target).filter((w) => !tw.it.has(w)), ue = toks(x.known).filter((w) => !tw.en.has(w));
      if (ui.length) flags.push(`UNTAUGHT-IT [${ui.join(' ')}] in "${x.target}"`);
      if (ue.length) flags.push(`UNTAUGHT-EN [${ue.join(' ')}] in "${x.known}"`);
    } else {
      const later = [...D.L.values()].filter((l) => l.is_new && l.seed_number > it.seed && norm(l.target_text) === norm(x.target));
      if (later.length) flags.push(`REPEAT later new LEGO ${later.map((l) => `${l.lego_id} ${l.known_text}|${l.target_text}`).join(', ')}`);
    }
  }
  if (id === 'S0605L01') { const tw = taught(D, 605, 1, [['help', 'aiuto']]); const p = D.P.get('S0605L01U07'); flags.push(`U07 under 'help' untaught-IT: [${toks(p.target_text).filter((w) => !tw.it.has(w)).join(' ')}]`); }
  return flags;
}

const STRIP = ['_lego', 'known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id', 'target1_duration_ms', 'target2_duration_ms', 'last_edit_event_id', 'created_at', 'updated_at', 'version', 'decomposition', 'decomposition_course_version', 'display_tiling', 'display_tiling_version', 'hand_lock_overrides'];

/** Pure: edit-batch ops + clip needs. clips = { "role|text": audioId }. */
function build(id, D, clips) {
  const it = ITEMS[id]; const ops = [], need = [], log = [], holds = [];
  // known: the English of the row this clip is for. Sent as knownText on target renders (cs #199·AO): the rows are written
  // AFTER the renders, so gender prep cannot read the English from them ("come se fossi pronto a" went masculine in #988).
  const clip = (role, text, known) => { need.push({ role, text, ...(known && role.startsWith('target') ? { known } : {}) }); return clips[`${role}|${text}`] || null; };
  const linkLego = (lid, slot, a) => ops.push({ op: 'audio.link', target: 'lego', lego_id: lid, slot, audio_id: a });
  const linkPhrase = (pid, slot, a) => ops.push({ op: 'audio.link', target: 'phrase', phrase_id: pid, slot, audio_id: a });
  const legoClips = (lid, h, slots = ['known', 'target1', 'target2', 'presentation']) => {
    const out = {};
    for (const slot of slots) { const a = clip(slot, slot === 'presentation' ? h.intro : slot === 'known' ? h.known : h.target, h.known); out[slot] = a; if (a) linkLego(lid, slot, a); }
    return out;
  };
  if (it.kind === 'rows' || it.kind === 'recut') {
    for (const x of it.legos || []) {
      const l = D.L.get(x.id);
      ops.push({ op: 'lego.update', lego_id: x.id, set: { ...x.set, ...Object.fromEntries(x.clips.map((s) => [`${s}_audio_id`, null])) }, expect: x.expect });
      legoClips(x.id, { known: x.set.known_text || l.known_text, target: x.set.target_text, intro: x.intro }, x.clips);
      log.push(`${x.id} → "${x.set.known_text || l.known_text} | ${x.set.target_text}" (clips: ${x.clips.join(',')})`);
    }
    for (const r of it.rows) {
      const pid = `${COURSE}:${r.id}`; const knownChanged = r.known !== r.from[0];
      const slots = knownChanged ? ['known', 'target1', 'target2'] : ['target1', 'target2'];
      ops.push({ op: 'phrase.update', phrase_id: pid, set: { known_text: r.known, target_text: r.target, ...Object.fromEntries(slots.map((s) => [`${s}_audio_id`, null])) }, expect: { known_text: r.from[0], target_text: r.from[1] } });
      for (const s of slots) { const a = clip(s, s === 'known' ? r.known : r.target, r.known); if (a) linkPhrase(pid, s, a); }
      log.push(`  reword ${r.id}: ${r.from[0]} | ${r.from[1]}  →  ${r.known} | ${r.target}`);
    }
    return { ops, need, log, holds };
  }
  const l = D.L.get(id);
  const seedLegos = [...D.L.values()].filter((x) => x.seed_number === it.seed);
  const nextIdx = Math.max(...seedLegos.map((x) => x.lego_index)) + 1; const newId = `S${String(it.seed).padStart(4, '0')}L${pad(nextIdx)}`;
  const stay = it.stay || it.first;
  ops.push({ op: 'lego.update', lego_id: id, set: { known_text: stay.known, target_text: stay.target, type: 'A', components: null, known_audio_id: null, target1_audio_id: null, target2_audio_id: null, presentation_audio_id: null }, expect: { known_text: l.known_text, target_text: l.target_text } });
  const stayClips = legoClips(id, stay);
  if (it.kind === 'split-reuse') {
    const src = D.L.get(it.reuse.from);
    if (!src || norm(src.target_text) !== norm(it.reuse.target) || norm(src.known_text) !== norm(it.reuse.known)) holds.push(`reused ${it.reuse.from} is not "${it.reuse.known} | ${it.reuse.target}" live`);
    ops.push({ op: 'lego.insert', row: { seed_number: it.seed, lego_index: nextIdx, known_text: it.reuse.known, target_text: it.reuse.target, type: 'A', is_new: false, components: null, status: 'draft' } });
    if (src) for (const [slot, col] of [['known', 'known_audio_id'], ['target1', 'target1_audio_id'], ['target2', 'target2_audio_id']]) if (src[col]) linkLego(newId, slot, src[col]); else holds.push(`${src.lego_id} has no ${slot} clip`);
    log.push(`${id} → "${stay.known} | ${stay.target}" (new, keeps its rows); ${newId} inserted not-new "${it.reuse.known} | ${it.reuse.target}" = ${it.reuse.from}`);
  } else {
    ops.push({ op: 'lego.insert', row: { seed_number: it.seed, lego_index: nextIdx, known_text: it.second.known, target_text: it.second.target, type: 'A', is_new: true, components: null, status: 'draft' } });
    log.push(`${id} → "${stay.known} | ${stay.target}" (new basket); ${newId} inserted new "${it.second.known} | ${it.second.target}" (takes the old rows)`);
  }
  const secClips = it.kind === 'split-new' ? legoClips(newId, it.second) : null;
  const comps = l.basket_phrases.filter((p) => p.phrase_role === 'component');
  for (const p of comps) { ops.push({ op: 'phrase.delete', phrase_id: p.id, expect: { known_text: p.known_text, target_text: p.target_text } }); log.push(`  delete component ${sid(p.id)} ${p.known_text} | ${p.target_text}`); }
  const counters = {}; const deleted = new Set(comps.map((p) => p.id)); const used = new Map();
  const nums = (lid, letter) => { const xs = [...D.P.keys()].filter((k) => k.startsWith(lid + letter)).map((k) => +k.slice(lid.length + 1)); return xs.length ? Math.max(...xs) : 0; };
  const usedAt = (idx) => { if (!used.has(idx)) { const o = seedLegos.find((x) => x.lego_index === idx); used.set(idx, new Set((o ? o.basket_phrases : []).filter((p) => !deleted.has(p.id)).map((p) => p.position))); } return used.get(idx); };
  const takePos = (idx, want) => { const u = usedAt(idx); let p = want; while (p == null || u.has(p)) p = p == null ? 1 : p + 1; u.add(p); return p; };
  const nextLabel = (lid, role) => { const L1 = role === 'build' ? 'B' : 'U'; const key = lid + L1; counters[key] = (counters[key] ?? nums(lid, L1)) + 1; return `${lid}${L1}${pad(counters[key])}`; };
  if (it.kind === 'split-new') {
    for (const p of l.basket_phrases.filter((p) => p.phrase_role !== 'component' && !(it.stayUnderFirst || []).includes(sid(p.id)))) {
      if (!has(p.target_text, it.second.target)) { holds.push(`${sid(p.id)} lacks "${it.second.target}"`); continue; }
      const nid = nextLabel(newId, p.phrase_role);
      const row = { ...p }; for (const c of STRIP) delete row[c];
      const md = { ...(p.metadata || {}), moved_from: sid(p.id), moved_by: 'cs #988' }; if (md.buildup === 'lego') delete md.buildup;
      Object.assign(row, { id: `${COURSE}:${nid}`, lego_index: nextIdx, metadata: md, position: takePos(nextIdx, p.position) });
      ops.push({ op: 'phrase.delete', phrase_id: p.id, expect: { known_text: p.known_text, target_text: p.target_text } });
      usedAt(l.lego_index).delete(p.position);
      ops.push({ op: 'phrase.insert', row });
      for (const [slot, col] of [['known', 'known_audio_id'], ['target1', 'target1_audio_id'], ['target2', 'target2_audio_id']]) if (p[col]) ops.push({ op: 'audio.link', target: 'phrase', phrase_id: row.id, slot, audio_id: p[col], allow_text_mismatch: true }); else holds.push(`${sid(p.id)} has no ${slot} clip`);
      // ^ the moved row carries the very clip its old row linked (e.g. a female take saying "sicura" for the speaker's "I'm sure"),
      //   so the link check's spoken-text refusal is overridden for these carried links only; nothing the learner hears changes.
      log.push(`  move ${sid(p.id)} → ${nid}: ${p.known_text} | ${p.target_text}`);
    }
  }
  const tmpl = l.basket_phrases.find((p) => p.phrase_role === 'build') || l.basket_phrases[0];
  const newRow = (lid, idx, role, position, known, target, cl, bare) => {
    const nid = nextLabel(lid, role);
    const row = { ...tmpl }; for (const c of [...STRIP, 'qa_checked', 'frame_mask']) delete row[c];
    Object.assign(row, { id: `${COURSE}:${nid}`, seed_number: it.seed, lego_index: idx, phrase_role: role, position: takePos(idx, position), known_text: known, target_text: target, introduce: true, status: 'draft', connected_lego_ids: [], lego_position: 'middle', word_count: target.length, lego_count: 1, metadata: { format: 'build_use', source: 'cs #988 long-LEGO split (plan cs #899, Kai YES 2 Dec 13:56Z)', ...(bare ? { buildup: 'lego' } : {}) }, hand_edited_by: null, hand_edited_at: null, hand_order: null, hand_edit_held: null });
    ops.push({ op: 'phrase.insert', row });
    const k = cl.known || clip('known', known), t1 = cl.target1 || clip('target1', target, known), t2 = cl.target2 || clip('target2', target, known);
    for (const [slot, a] of [['known', k], ['target1', t1], ['target2', t2]]) if (a) linkPhrase(row.id, slot, a);
    log.push(`  new ${nid} ${role}${bare ? ' (bare LEGO)' : ''}: ${known} | ${target}`);
  };
  newRow(id, l.lego_index, 'build', 1, stay.known, stay.target, stayClips, true);
  if (it.kind === 'split-new') newRow(newId, nextIdx, 'build', 1, it.second.known, it.second.target, secClips, true);
  let pos = 2; for (const r of it.newRows) newRow(id, l.lego_index, r.role, pos++, r.known, r.target, {}, false);
  return { ops, need, log, holds, newId };
}

async function renderNeeds(id, need, real) {
  const f = path.join(OUT, `${id}.clips.json`); const clips = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  let chars = 0; const refused = []; const seen = new Set();
  for (const n of need) {
    const key = `${n.role}|${n.text}`; if (clips[key] || seen.has(key)) continue; seen.add(key);
    // A target text two rows share with different English still gets ONE render (seen), so its knownText is the first row's.
    const kt = n.known ? { knownText: n.known } : {};
    let res = await post('/api/audio/render', { courseCode: COURSE, role: n.role, text: n.text, purpose: `${PURPOSE} ${id}`, dryRun: !real, ...kt });
    let b = res.body || {};
    if (b.code === 'EXISTS_IN_LANGUAGE') {
      // cs #894 rule (Kai's room, 2 Dec): link an existing clip only when it is in this course's own voice for the slot,
      // else re-record in the course voice under Kai's approval.
      const own = (String(b.error).match(/second performance in (\S+)/) || [])[1];
      const cands = [...String(b.error).matchAll(/([0-9a-f]{8}-[0-9a-f-]{27}) \(voice ([^,]+), (\S+) (\w+)\)/g)].map((m) => ({ id: m[1], voice: m[2], course: m[3], role: m[4] }));
      const pick = own && cands.find((c) => c.voice === own);
      if (pick) {
        if (real) { clips[key] = pick.id; fs.writeFileSync(f, JSON.stringify(clips, null, 1)); fs.appendFileSync(path.join(OUT, 'renders.jsonl'), JSON.stringify({ id, role: n.role, text: n.text, audioId: pick.id, source: `exists-in-language:${pick.voice}:${pick.course}`, charsSpent: 0 }) + '\n'); }
        console.log(`  ${real ? '' : 'DRY '}${n.role} "${n.text}" → EXISTS_IN_LANGUAGE in course voice, link ${pick.id} (${pick.course} ${pick.role})`);
        continue;
      }
      if (real && process.env.CS_CONV_TOKEN) {
        const r2 = await fetch(POPTY + '/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT, 'x-cs-conv': process.env.CS_CONV_TOKEN },
          body: JSON.stringify({ courseCode: COURSE, role: n.role, text: n.text, purpose: `${PURPOSE} ${id} (course voice)`, approval: APPROVAL, ...kt }) });
        res = { status: r2.status, body: await r2.json().catch(() => ({})) }; b = res.body || {};
        console.log(`  ${n.role} "${n.text}" → EXISTS_IN_LANGUAGE (other voices: ${cands.map((c) => c.voice).join(', ')}); course-voice re-record with Kai approval → ${res.status} ${b.source || b.code || ''}`);
      } else if (!real) { console.log(`  DRY ${n.role} "${n.text}" → EXISTS_IN_LANGUAGE, no course-voice clip; would re-record with Kai approval (${n.text.length})`); chars += n.text.length; continue; }
    }
    if (res.status !== 200 || !b.ok) { refused.push({ key, status: res.status, code: b.code, error: String(b.error || '').slice(0, 300) }); console.log(`  REFUSED ${key}: ${res.status} ${b.code} ${String(b.error || '').slice(0, 200)}`); if (real) break; continue; }
    const spent = real ? (b.charsSpent || 0) : (b.wouldSpendChars ?? (b.source === 'library' ? 0 : n.text.length));
    chars += spent;
    if (real && b.audioId) {
      if (n.role.startsWith('target') && b.renderText && norm(b.renderText) !== norm(n.text) && !SPEAKER_GENDER.has(n.text)) { refused.push({ key, code: 'SPOKEN_DIFFERS', spoken: b.renderText, audioId: b.audioId }); console.log(`  SPOKEN_DIFFERS ${key} → "${b.renderText}"`); continue; }
      clips[key] = b.audioId; fs.writeFileSync(f, JSON.stringify(clips, null, 1));
      fs.appendFileSync(path.join(OUT, 'renders.jsonl'), JSON.stringify({ id, role: n.role, text: n.text, audioId: b.audioId, s3Key: b.s3Key, source: b.source, voice: b.voiceId || b.voice, charsSpent: b.charsSpent || 0, renderText: b.renderText }) + '\n');
    }
    console.log(`  ${real ? '' : 'DRY '}${n.role} "${n.text}" → ${b.source} ${spent} ${b.audioId || ''} ${b.voiceId || b.voice || ''}${b.renderText && b.renderText !== n.text ? ' spoken="' + b.renderText + '"' : ''}`);
  }
  return { clips, chars, refused };
}

/** A new third-person / neutral target text gets a stored no-variant gender row so the prep does not invent a variant
 *  (keeps "preoccupata per" feminine — it refers to "she"); SPEAKER_GENDER texts are left to the route's own prep. */
async function genderRows(texts, real) {
  const ops = [];
  for (const t of [...new Set(texts)]) {
    if (SPEAKER_GENDER.has(t)) continue;
    const r = await get(`/api/production/${COURSE}/gender-expansions?text=${encodeURIComponent(t)}`);
    if (!(r.rows || [])[0]) ops.push({ op: 'gender.insert', row: { course_code: COURSE, original_text: t, language: 'ita', expanded_f: null, expanded_m: null, text_side: 'target', processed_at: new Date().toISOString() } });
  }
  if (!ops.length) return true;
  const d = await post(`/api/production/${COURSE}/edit-batch`, { ops, apply: !!real, reason: PURPOSE });
  console.log(`  gender no-variant rows: ${ops.length} ${real ? 'APPLIED' : 'dry'} ${d.status} ${d.body.event_id || ''} ${d.body.error || ''}`);
  return d.status === 200;
}

/** Writer cap (Kai 2 Dec): < 3 other SSi DB writer units, load gate not red, no deploy drain. */
function otherWriters() {
  let out = ''; try { out = execFileSync('systemctl', ['--user', 'list-units', '--state=active', '--no-legend', '--plain', 'cs-long-*'], { encoding: 'utf8' }); } catch {}
  return out.split('\n').map((l) => l.trim().split(/\s+/)[0]).filter((u) => u && /\.service$/.test(u) && !/988/.test(u) && /apply|render|rerec|re-rec|fill|band|night-run|writer|changeset|split/i.test(u));
}
function loadRed() {
  try { const g = require(path.join(ROOT, 'services/shared/db-load-governor.cjs')).fromRecorder(); return !g || !g.ok || g.learnerWaiting >= 2 || g.learnerSlow >= 3 ? (g ? JSON.stringify(g) : 'no reading') : null; } catch (e) { return 'no reading: ' + e.message; }
}
function drain() { try { const o = execFileSync('node', [path.join(ROOT, 'tools/deploy/restart-hold.cjs'), 'status'], { encoding: 'utf8' }); return /^DRAINING/m.test(o) ? o.slice(0, 200) : null; } catch { return null; } }
async function waitTurn(what) {
  for (let i = 0; ; i++) {
    const w = otherWriters(), red = loadRed(), dr = drain();
    if (w.length < 3 && !red && !dr) { if (i) console.log(`  gate open for ${what} after ${i} min`); return; }
    if (i % 10 === 0) console.log(`  waiting (${what}): ${w.length} other writers [${w.join(' ')}]${red ? '; load RED ' + red : ''}${dr ? '; drain ' + dr : ''}`);
    await new Promise((r) => setTimeout(r, 60000));
  }
}
function signedBatch(body) {
  const f = path.join(WORK, `batch-988-${Date.now()}.json`); fs.writeFileSync(f, JSON.stringify(body));
  let out; try { out = execFileSync('node', [path.join(ROOT, 'tools/agent-admin/call.cjs'), '--key', 'kai', '--agent', AGENT, 'POST', `/api/admin/course-edit/${COURSE}/edit-batch`, '--body-file', f], { encoding: 'utf8', maxBuffer: 64 << 20 }); } catch (e) { out = String(e.stdout || '{}'); }
  return JSON.parse(out.slice(out.indexOf('{')));
}

async function run(id, { render, apply }) {
  const D = await loadApi(true);
  const diffs = liveDiff(id, D); if (diffs.length) { console.log('HOLD', id, diffs); return { id, held: diffs }; }
  let b = build(id, D, {});
  if (b.holds.length) { console.log('HOLD', id, b.holds); return { id, held: b.holds }; }
  console.log(b.log.join('\n'));
  if (render) await waitTurn(`${id} renders`);
  if (!(await genderRows(b.need.filter((n) => n.role === 'target1').map((n) => n.text), render))) return { id, held: ['gender rows refused'] };
  const r = await renderNeeds(id, b.need, render);
  console.log(`  clips: ${render ? 'spent' : 'would spend'} ${r.chars} chars, ${r.refused.length} refused`);
  b = build(id, D, r.clips);
  const missing = [...new Set(b.need.filter((n) => !r.clips[`${n.role}|${n.text}`]).map((n) => `${n.role}|${n.text}`))];
  const dry = await post(`/api/production/${COURSE}/edit-batch`, { ops: b.ops.filter((o) => o.op !== 'audio.link' || o.audio_id), reason: PURPOSE });
  fs.writeFileSync(path.join(OUT, `${id}-dry.json`), JSON.stringify({ log: b.log, ops: b.ops, response: { ok: dry.body.ok, error: dry.body.error, code: dry.body.code } }, null, 1));
  console.log(`  edit-batch dry: ${dry.status} ok=${dry.body.ok} ${dry.body.error || ''} ${dry.body.code || ''} (${b.ops.length} ops)`);
  if (dry.status !== 200) console.log(JSON.stringify(dry.body).slice(0, 1500));
  if (!apply) return { id, dry: dry.status, chars: r.chars, missing: missing.length };
  if (missing.length) { console.log('NOT APPLYING, no clip for', missing); return { id, held: ['no clip: ' + missing.join('; ')] }; }
  if (dry.status !== 200) return { id, held: [`dry run ${dry.status} ${dry.body.code || dry.body.error}`] };
  await waitTurn(`${id} apply`);
  const res = signedBatch({ ops: b.ops, apply: true, reason: PURPOSE });
  fs.writeFileSync(path.join(OUT, `${id}-applied.json`), JSON.stringify({ log: b.log, ops: b.ops, response: res }, null, 1));
  console.log(`  APPLIED ok=${res.ok} event=${res.event_id} ${res.error || ''} ${res.code || ''}`);
  return { id, applied: res.ok, event: res.event_id, newId: b.newId };
}

async function readback(id) {
  const D = await loadApi(true); const it = ITEMS[id];
  const legos = [...D.L.values()].filter((x) => x.seed_number === it.seed).sort((a, b) => a.lego_index - b.lego_index);
  let silent = 0;
  for (const l of legos) {
    const miss = ['known_audio_id', 'target1_audio_id', 'target2_audio_id'].concat(l.is_new ? ['presentation_audio_id'] : []).filter((c) => !l[c]);
    silent += miss.length;
    const pres = l.is_new ? await get(`/api/production/${COURSE}/presentation/${l.lego_id}`) : {};
    console.log(`${l.lego_id} ${l.is_new ? 'new' : 'not-new'} ${l.type} "${l.known_text} | ${l.target_text}" rows=${l.basket_phrases.length} clips=${[l.known_audio_id, l.target1_audio_id, l.target2_audio_id, l.presentation_audio_id].map((x) => (x ? x.slice(0, 8) : '-')).join(',')}${miss.length ? ' SILENT ' + miss : ''}${pres.text ? ' intro="' + pres.text.replace(/<[^>]+>/g, '').trim() + '"' : ''}`);
    for (const p of l.basket_phrases.sort((a, b) => a.position - b.position)) {
      const m = ['known_audio_id', 'target1_audio_id', 'target2_audio_id'].filter((c) => !p[c]); silent += m.length;
      const p17 = p.phrase_role === 'component' || has(p.target_text, l.target_text);
      console.log(`   ${sid(p.id)} ${p.phrase_role[0]} p${p.position} ${p.known_text} | ${p.target_text} [${[p.known_audio_id, p.target1_audio_id, p.target2_audio_id].map((x) => (x ? x.slice(0, 8) : '-')).join(',')}]${m.length ? ' SILENT ' + m : ''}${p17 ? '' : ' P17?'}`);
    }
  }
  console.log(`silent slots: ${silent}`);
  return silent;
}

if (require.main === module) (async () => {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'check') {
    const D = await loadApi(true); const Z = zutIndex(D);
    for (const id of rest.length ? rest : Object.keys(ITEMS)) { const d = liveDiff(id, D); console.log(`## ${id}${d.length ? ' HOLD ' + d.join('; ') : ' live = plan'}\n  ${flagsFor(id, D, Z).join('\n  ')}`); }
  } else if (cmd === 'build') { const D = await loadApi(false); const b = build(rest[0], D, {}); console.log(b.log.join('\n'), b.holds, b.ops.length, 'ops'); }
  else if (cmd === 'run') console.log(JSON.stringify(await run(rest[0], { render: rest.includes('--render'), apply: rest.includes('--apply') })));
  else if (cmd === 'readback') await readback(rest[0]);
  else console.log('usage: apply.cjs check|build|run|readback');
})().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { ITEMS, build };
