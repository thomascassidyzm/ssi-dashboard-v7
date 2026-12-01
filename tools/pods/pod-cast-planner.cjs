#!/usr/bin/env node
'use strict';
/**
 * pod-cast-planner.cjs — PLAN a pod cast of the FEWEST voices that leaves no exchange same-voice, and EMIT it as a
 * pod.cast.set edit-batch payload. READ-ONLY: it writes nothing to the database, renders nothing, links nothing.
 * (cs #389·AN, 2026-12-01.)
 *
 * WHY IT EXISTS. The Pod 1 switch (142-line pod → the canonical 231-line pod) is stuck on every course: the 231
 * script has an odd loop of exchanges around Narrator and Interlocutor, so the two-voice recast
 * (pod1-percall-recast.cjs, a 2-colouring) always leaves one place where a voice answers itself, and the cast gate
 * (pod-cast-gate.cjs, run by pod-switchover.cjs) refuses it. The gate has allowed any number of voices since Tom's
 * 2026-09-12 "Yes. Retire"; what was missing was a solver for k ≥ 3 and a sanctioned door to write the result.
 * This is the solver; the door is pod.cast.set in services/shared/pod-edit-ops.cjs (POST
 * /api/production/:course/edit-batch). pod1-percall-recast.cjs's direct-write --apply is retired.
 *
 * THE RULES IT PLANS UNDER (settled; not re-opened here):
 *   - Kai, 1 Dec: a NAMED character (--named, default Anna, James, Sarah) keeps ONE voice per side across the whole
 *     pod; the learner and unnamed characters may change voice BETWEEN scenes, never within one. So the colouring's
 *     nodes are "named label" and "unnamed label × scene". The cast is keyed by canonical label (the gate and the
 *     renderer read it that way), so an unnamed label whose scenes end up in different voices is RELABELLED
 *     scene-unique ("Scene 12 Learner") in the scenes off its majority voice. A relabel moves no progress slot
 *     (slots are `${pod}:SC{scene}-S{sentence}`), so no migration is owed.
 *   - The exchange definition is the gate's own (pod-exchange-graph.cjs, NON_EXCHANGE kept as is), and the target
 *     track is hard: zero same-voice exchange pairs or no plan. The known track is planned the same way; if it
 *     cannot reach zero it is planned soft and the residue reported (the gate does not judge the known track).
 *   - Kai on xAI, 1 Dec, verbatim: "I don't ming xAI being used, it's only if you need to rerecord lines that we
 *     should switch the whole cast." An xAI voice may keep a group only when EVERY line of that group already
 *     exists in that voice; any render in an xAI voice is refused, so a group that needs one moves whole to a
 *     non-xAI voice. The plan never needs a fresh xAI render.
 *   - Voices are drawn ONLY from voices already used for the language: the cast entries of every pod in a course
 *     with that language on that side, voice_config.voices of such courses, and the voices of library clips that
 *     record this pod's lines. Ranked by characters this pod could LINK in that voice (link before render), then by
 *     how widely the voice is cast; Cartesia before Azure only as the last tie-break (a preference, not a rule).
 *   - The tool's old settled rules stand: no script rewrites, nothing deleted or unlinked, no TTS, against-gender
 *     casting an accepted cost (gender is a tie-break below render cost and relabels).
 *   - ENGLISH (Tom, 26 + 29 Oct; r-2026-11-08): English pod lines are Charlotte (f) and Tom-006 (m) only. A third
 *     English voice "only where the script would otherwise put the same voice on both sides of an exchange" is a
 *     Y/N Tom's Watson put to Tom; it is the ONE switch ENGLISH_POD_THIRD_VOICE below, OFF. Off: an English side
 *     that two voices cannot cast is HELD (awaiting Tom's ruling), not failed, and no payload is emitted; the report
 *     still says how many characters/lines the third voice would carry. On: the third voice is used on the fewest
 *     groups that make the exchanges clean (its use is the first thing minimised) — and it needs a voice id.
 *
 * OBJECTIVE, in order: fewest voices k; then (English, switch on) fewest groups on the third voice; then fewest
 * characters to RENDER; then fewest relabels; then fewest against-gender castings. Exact branch-and-bound with
 * forward checking; a search that hits its node budget says so (search: "budget") rather than claiming optimum.
 *
 *   node tools/pods/pod-cast-planner.cjs --course=eus_for_spa [--slug=pod-1-231] [--named=Anna,James,Sarah]
 *        [--max-k=6] [--payload-dir=ops/389-pod-cast/payloads]
 * One summary line per course on stdout; the full report as JSON under ~/ssi-evidence; the payload (only for a
 * course that passes) as <payload-dir>/<course>.edit-batch.json — post it, without "apply", to dry-run the door.
 */
const fs = require('fs');
const path = require('path');
const { canonicalSpeakerName, extractGenderMarker } = require('../pod-voice-colour-n.cjs');
const { NON_EXCHANGE } = require('./pod-exchange-graph.cjs');
const { checkPodCast } = require('./pod-cast-gate.cjs');
const { castStateFingerprint } = require('../../services/shared/pod-edit-ops.cjs');

/**
 * THE ENGLISH THIRD-VOICE SWITCH. OFF. Tom's Watson put the Y/N ("a third English voice only where the script would
 * otherwise put the same voice on both sides of an exchange"); Tom 2026-12-01 17:39Z, as quoted in the revert of
 * cs #383·AN's second male voice (12979f551): "Pod 1 stays two voices only … so human-voiced courses are not
 * disadvantaged". So this stays off. Turning it on is two edits here and nothing else: on: true, and voiceId —
 * REQUIRED, no default (no voice is guessed). Every report also carries `twoVoice`: the exchanges a two-voice cast
 * would leave same-voice, i.e. exactly what a relaxed cast gate would have to accept.
 */
const ENGLISH_POD_THIRD_VOICE = Object.freeze({ on: false, voiceId: null, gender: 'm' });

const DEFAULT_NAMED = ['Anna', 'James', 'Sarah'];
const NAME_GENDER = { Sarah: 'f', Anna: 'f', James: 'm' };
const SIDES = ['target', 'known'];
const W = { third: 1e13, collision: 1e11, char: 1e3, relabel: 10, gender: 1 };
const NODE_BUDGET = 3e6;
const CANDIDATES = 6;       // renderable voices tried per side (by linkable characters)
const COMBO_BUDGET = 4e5;   // search nodes per candidate voice set

const vkey = (v) => String(v || '').replace(/^(xai_|azure_)/, '').replace(/^(xai_|azure_|cartesia_|elevenlabs_|google_)/, '');
const langOf = (course, side) => { const [t, k] = String(course).split('_for_'); return (side === 'target' ? t : k || '').split('_')[0]; };

/** xAI voices by bare id (tools/pod-voices-xai.json), walked shape-agnostic. */
function xaiVoiceSet() {
  const out = new Set();
  const walk = (o) => { if (Array.isArray(o)) return o.forEach(walk); if (!o || typeof o !== 'object') return; if (o.voice_id) out.add(vkey(o.voice_id)); Object.values(o).forEach(walk); };
  try { walk(require('../pod-voices-xai.json')); } catch { /* absent: prefixes and tts_engine still say xai */ }
  return out;
}

/** Sort-stable group key: a named character pod-wide, anyone else per scene. */
const groupKey = (label, scene, named) => (named.has(label) ? label : `${label}|${scene}`);

/**
 * PURE. Exchange edges between groups on one side, the gate's adjacency rule (same scene, different labels, not a
 * NON_EXCHANGE tag). Returns Map "g1\tg2" → turns.
 */
function groupEdges(rows, named) {
  const e = new Map();
  for (let i = 1; i < rows.length; i++) {
    const p = rows[i - 1], c = rows[i];
    if (p.scene_number !== c.scene_number) continue;
    const a = canonicalSpeakerName(p.speaker), b = canonicalSpeakerName(c.speaker);
    if (!a || !b || a === b) continue;
    if (NON_EXCHANGE.has(`${p.scene_number}:${p.sentence_number}->${c.scene_number}:${c.sentence_number}`)) continue;
    const ga = groupKey(a, p.scene_number, named), gb = groupKey(b, c.scene_number, named);
    if (ga === gb) continue;
    const k = ga < gb ? `${ga}\t${gb}` : `${gb}\t${ga}`;
    e.set(k, (e.get(k) || 0) + 1);
  }
  return e;
}

/**
 * PURE. Branch-and-bound colouring of groups with `voices`.
 *   groups: [{key, label, named, expectGender, lines:[{chars, has:Set(vkey)}]}]
 *   voices: [{key, gender, xai, third}]
 *   edges:  Map "a\tb" → turns
 *   hard:   true = an edge may never be same-voice; false = each same-voice edge costs W.collision
 * Returns {assign: Map group→voice key, cost, parts, search:'exact'|'budget'} or null when no assignment exists.
 */
function solveColouring({ groups, voices, edges, hard = true, budget = NODE_BUDGET, hardGender = false }) {
  const n = groups.length, K = voices.length;
  if (!n) return { assign: new Map(), cost: 0, parts: { chars: 0, relabels: 0, gender: 0, third: 0, collisions: 0 }, search: 'exact' };
  const idx = new Map(groups.map((g, i) => [g.key, i]));
  const adj = groups.map(() => []);
  for (const k of edges.keys()) {
    const [a, b] = k.split('\t');
    if (!idx.has(a) || !idx.has(b)) continue;
    adj[idx.get(a)].push(idx.get(b)); adj[idx.get(b)].push(idx.get(a));
  }
  // unary cost: render chars (INF for a render in an xAI voice), gender, third voice
  const unary = groups.map((g) => voices.map((v) => {
    let chars = 0;
    for (const l of g.lines) if (!l.has.has(v.key)) chars += l.chars;
    if (v.xai && chars > 0) return Infinity;
    const gender = g.expectGender && v.gender && v.gender !== g.expectGender ? 1 : 0;
    // ENGLISH: a pod line's English is its speaker's sex — Charlotte (f) / Tom-006 (m), Tom r-2026-11-08, enforced at the
    // render door by englishPodKnownVoice (services/shared/pod-line-voice.cjs). Against-gender is refused there, so here too.
    if (hardGender && gender) return Infinity;
    return chars * W.char + gender * W.gender + (v.third ? W.third : 0);
  }));
  // order: most-constrained first (degree), named first, then script order
  const order = groups.map((_, i) => i).sort((a, b) => (adj[b].length - adj[a].length) || (groups[b].named - groups[a].named) || (a - b));
  const minU = unary.map((u) => Math.min(...u));
  const suffixLB = new Array(n + 1).fill(0);
  for (let p = n - 1; p >= 0; p--) suffixLB[p] = suffixLB[p + 1] + (Number.isFinite(minU[order[p]]) ? minU[order[p]] : Infinity);
  if (!Number.isFinite(suffixLB[0])) return null;

  const colour = new Array(n).fill(-1);
  const labelVoices = new Map(); // unnamed label → Map voice → count
  let best = null, nodes = 0, exhausted = true;
  const domainOk = (i, v) => !hard || adj[i].every((j) => colour[j] !== v);

  function rec(p, cost) {
    if (++nodes > budget) { exhausted = false; return; }
    if (best && cost + suffixLB[p] >= best.cost) return;
    if (p === n) { best = { cost, colour: colour.slice() }; return; }
    const i = order[p], g = groups[i];
    const cands = voices.map((_, v) => v).filter((v) => Number.isFinite(unary[i][v]) && domainOk(i, v))
      .sort((a, b) => unary[i][a] - unary[i][b]);
    for (const v of cands) {
      let add = unary[i][v];
      if (!hard) for (const j of adj[i]) if (colour[j] === v) add += W.collision;
      let lv = null;
      if (!g.named) {
        lv = labelVoices.get(g.label) || new Map();
        if (lv.size && !lv.has(v)) add += W.relabel;
      }
      // forward check: every uncoloured neighbour keeps a usable voice
      colour[i] = v;
      if (hard && adj[i].some((j) => colour[j] === -1 && !voices.some((_, w) => Number.isFinite(unary[j][w]) && domainOk(j, w)))) { colour[i] = -1; continue; }
      if (lv) { lv.set(v, (lv.get(v) || 0) + 1); labelVoices.set(g.label, lv); }
      rec(p + 1, cost + add);
      if (lv) { lv.set(v, lv.get(v) - 1); if (!lv.get(v)) lv.delete(v); }
      colour[i] = -1;
      if (!exhausted) return;
    }
  }
  rec(0, 0);
  if (!best) return exhausted ? null : { assign: null, search: 'budget', cost: Infinity };
  const assign = new Map(groups.map((g, i) => [g.key, voices[best.colour[i]].key]));
  const parts = { chars: 0, relabels: 0, gender: 0, third: 0, collisions: 0 };
  groups.forEach((g, i) => {
    const v = voices[best.colour[i]];
    for (const l of g.lines) if (!l.has.has(v.key)) parts.chars += l.chars;
    if (g.expectGender && v.gender && v.gender !== g.expectGender) parts.gender++;
    if (v.third) parts.third++;
  });
  for (const k of edges.keys()) { const [a, b] = k.split('\t'); if (assign.get(a) && assign.get(a) === assign.get(b)) parts.collisions++; }
  return { assign, cost: best.cost, parts, search: exhausted ? 'exact' : 'budget' };
}

/** PURE. Pick k voices from a ranked pool: the best female and the best male first, then the next best. */
function pickVoices(poolIn, k) {
  // An xAI voice can only KEEP a group whose every line already exists in it (Kai: no new xAI render), so it is a
  // weaker voice than any renderable one: it never takes a slot ahead of one (eus_for_spa's Spanish known side,
  // 1 Dec: Elvira + an xAI man made two voices look infeasible when Elvira + any renderable man was fine).
  const pool = [...poolIn.filter((v) => !v.xai), ...poolIn.filter((v) => v.xai)];
  const out = [];
  const f = pool.find((v) => v.gender === 'f'), m = pool.find((v) => v.gender === 'm');
  for (const v of [f, m]) if (v && out.length < k && !out.includes(v)) out.push(v);
  for (const v of pool) { if (out.length >= k) break; if (!out.includes(v)) out.push(v); }
  return out.length === k ? out : null;
}

/**
 * PURE. Plan one side. lines: [{row, label, scene, chars, has:Set(vkey), linked:vkey|null}], pool ranked.
 * english: {third: voice|null} when the side's language is English (the pool is then Charlotte + Tom-006 only).
 */
function planSide({ lines, rows, named, pool, maxK, hardFirst, english = null, expectGenderOf }) {
  const groups = new Map();
  for (const l of lines) {
    if (!l.label) continue;
    const key = groupKey(l.label, l.scene, named);
    if (!groups.has(key)) groups.set(key, { key, label: l.label, named: named.has(l.label), scene: named.has(l.label) ? null : l.scene, expectGender: expectGenderOf(l), lines: [] });
    groups.get(key).lines.push(l);
  }
  const gs = [...groups.values()];
  const edges = groupEdges(rows, named);
  const tries = [];
  const attempt = (voices, hard) => solveColouring({ groups: gs, voices, edges, hard, hardGender: !!english });
  if (english) {
    const two = pool.slice(0, 2);
    const r2 = attempt(two, true);
    tries.push({ k: 2, voices: two.map((v) => v.key), ok: !!(r2 && r2.assign) });
    if (r2 && r2.assign) return { k: 2, voices: two, result: r2, groups: gs, edges, tries, hard: true };
    // what the third voice would carry — computed with a placeholder when the switch is off, so Tom sees the size
    const third = english.third || { key: 'ENGLISH_THIRD_VOICE (unset)', gender: ENGLISH_POD_THIRD_VOICE.gender, xai: false, third: true, placeholder: true };
    const r3 = attempt([...two, { ...third, third: true }], true);
    tries.push({ k: 3, voices: [...two.map((v) => v.key), third.key], ok: !!(r3 && r3.assign), third: true });
    return { k: r3 && r3.assign ? 3 : null, held3: true, voices: [...two, { ...third, third: true }], result: r3, groups: gs, edges, tries, hard: true,
      held: !english.third, heldWhy: 'English pod lines are Charlotte (f) / Tom-006 (m) by the speaker\'s sex (Tom 26/29 Oct, r-2026-11-08); here two voices leave a same-voice exchange; Tom 17:39Z 1 Dec kept Pod 1 to two voices, so ENGLISH_POD_THIRD_VOICE stays off — see twoVoice for the exchange a relaxed gate would have to accept' };
  }
  // Which k voices: every k-set of the strongest candidates is solved and the cheapest kept (the greedy "best woman,
  // best man" pick dropped eng_for_spa's Spanish voice that 141 known clips are already in). Candidates: the top
  // renderable voices by linkable characters plus the top xAI ones (which can only keep zero-render groups).
  const cand = [...pool.filter((v) => !v.xai).slice(0, CANDIDATES), ...pool.filter((v) => v.xai).slice(0, 2)];
  const combos = (arr, k, from = 0, acc = [], out = []) => {
    if (acc.length === k) { out.push(acc.slice()); return out; }
    for (let i = from; i < arr.length; i++) { acc.push(arr[i]); combos(arr, k, i + 1, acc, out); acc.pop(); }
    return out;
  };
  for (const hard of hardFirst ? [true, false] : [false]) {
    for (let k = 2; k <= Math.min(maxK, cand.length); k++) {
      let best = null;
      for (const voices of combos(cand, k)) {
        if (voices.every((v) => v.xai)) continue;
        const r = solveColouring({ groups: gs, voices, edges, hard, budget: COMBO_BUDGET });
        if (r && r.assign && (!best || r.cost < best.r.cost)) best = { voices, r };
      }
      tries.push({ k, ok: !!best, hard, sets: combos(cand, k).length, voices: best ? best.voices.map((v) => v.key) : null, search: best ? best.r.search : 'infeasible' });
      if (best) return { k, voices: best.voices, result: best.r, groups: gs, edges, tries, hard };
    }
  }
  // a pool of one: everyone on it (soft) — reported as such
  if (pool.length === 1) {
    const r = attempt(pool, false);
    return { k: 1, voices: pool, result: r, groups: gs, edges, tries, hard: false };
  }
  return { k: null, voices: [], result: null, groups: gs, edges, tries, hard: true };
}

// ─── DB side: read the pod, its clips, the library and the language's voices (agent login, linted) ─────────────

const ROW_COLS = 'id, scene_number, sentence_number, global_order, speaker, glue_to_next, target_text, known_text, target_audio_id::text AS target_audio_id, known_audio_id::text AS known_audio_id, sentence_audio_ids, sentence_known_audio_ids, takeg_audio_ids';
const LIB_COLS = 'id::text AS id, course_code, role, language, voice_id, text, s3_key, origin, created_at';

async function loadInputs(pg, db, podId) {
  const { loadLibrary } = require('./link-pod-from-siblings.cjs');
  const pod = (await pg.query('SELECT id, course_code, slug, pod_type, speakers FROM listening_pods WHERE id = $1', [podId])).rows[0];
  if (!pod) throw new Error(`pod ${podId} not found`);
  const rows = (await pg.query(`SELECT ${ROW_COLS} FROM listening_pod_sentences WHERE pod_id = $1 ORDER BY global_order, scene_number, sentence_number`, [podId])).rows;
  const course = (await pg.query('SELECT course_code, voice_config FROM courses WHERE course_code = $1', [pod.course_code])).rows[0];
  const ids = [...new Set(rows.flatMap((r) => [r.target_audio_id, r.known_audio_id, ...['sentence_audio_ids', 'sentence_known_audio_ids', 'takeg_audio_ids'].flatMap((c) => (Array.isArray(r[c]) ? r[c] : []))]).filter(Boolean))];
  const clips = ids.length ? await db.clipMap(pg, ids, { cols: LIB_COLS }) : new Map();
  const langs = { target: langOf(pod.course_code, 'target'), known: langOf(pod.course_code, 'known') };
  const want = rows.flatMap((r) => SIDES.map((s) => ({ text: r[`${s}_text`], language: langs[s] }))).filter((h) => h.text);
  const library = await loadLibrary(pg, want);
  // every pod cast and every course voice_config — small tables; filtered by language in JS
  const allPods = (await pg.query('SELECT id, course_code, speakers FROM listening_pods')).rows;
  const allCourses = (await pg.query('SELECT course_code, voice_config FROM courses')).rows;
  const voiceIds = new Set();
  for (const p of allPods) for (const e of Object.values(p.speakers || {})) for (const s of SIDES) if (e && e[s] && e[s].voice_id) voiceIds.add(vkey(e[s].voice_id));
  for (const c of library) if (c.voice_id) voiceIds.add(vkey(c.voice_id));
  for (const c of clips.values()) if (c.voice_id) voiceIds.add(vkey(c.voice_id));
  const voicesTable = voiceIds.size ? (await pg.query(
    `SELECT voice_id, display_name, gender, tts_engine, tts_locale FROM voices WHERE regexp_replace(voice_id, '^(xai_|azure_|cartesia_|elevenlabs_|google_)', '') = ANY($1::text[])`,
    [[...voiceIds]])).rows : [];
  return { pod, rows, course, clips, library, langs, allPods, allCourses, voicesTable };
}

// ─── the plan for one pod (pure over the inputs) ──────────────────────────────────────────────────────────────

function planPod(inp, { named, maxK, englishThird }) {
  const { clipRefusal } = require('./link-pod-from-siblings.cjs');
  const { TOM_006, CHARLOTTE } = require('../../services/shared/resolve-voice.cjs');
  const { pod, rows, course, clips, library, langs, allPods, allCourses, voicesTable } = inp;
  const XAI = xaiVoiceSet();
  const vt = new Map(voicesTable.map((v) => [vkey(v.voice_id), v]));

  // voice facts, per side: entry template, gender votes, provider, how widely cast
  const facts = new Map(); // vkey → {template, genders:{f,m}, provider, casts, courses:Set}
  const fact = (k) => { if (!facts.has(k)) facts.set(k, { key: k, template: null, genders: { f: 0, m: 0 }, provider: null, casts: { target: 0, known: 0 }, langs: { target: new Set(), known: new Set() } }); return facts.get(k); };
  const castLang = (courseCode, side) => langOf(courseCode, side);
  for (const p of allPods) for (const e of Object.values(p.speakers || {})) for (const s of SIDES) {
    const t = e && e[s];
    if (!t || !t.voice_id) continue;
    const f = fact(vkey(t.voice_id));
    if (!f.template) f.template = { ...t };
    if (e.gender === 'f' || e.gender === 'm') f.genders[e.gender]++;
    if (t.provider && !f.provider) f.provider = t.provider;
    f.casts[s]++; f.langs[s].add(castLang(p.course_code, s));
  }
  for (const c of allCourses) {
    const vs = (c.voice_config && c.voice_config.voices) || {};
    for (const [role, v] of Object.entries(vs)) {
      const id = v && (v.voiceId || v.voice_id);
      if (!id) continue;
      const side = role === 'known' ? 'known' : /^target/.test(role) ? 'target' : null;
      if (!side) continue;
      const f = fact(vkey(id));
      f.langs[side].add(castLang(c.course_code, side));
      if (v.provider && !f.provider) f.provider = v.provider;
      if (role === 'target1') f.genders.f++; if (role === 'target2') f.genders.m++;
    }
  }
  const genderOfVoice = (k) => { const t = vt.get(k); if (t && (t.gender === 'f' || t.gender === 'm')) return t.gender; const f = facts.get(k); if (!f) return null; return f.genders.f > f.genders.m ? 'f' : f.genders.m > f.genders.f ? 'm' : null; };
  const providerOfVoice = (k, full) => {
    const t = vt.get(k);
    if (XAI.has(k) || /^xai_/.test(full || '') || (t && t.tts_engine === 'xai')) return 'xai';
    if (/Neural$/.test(k)) return 'azure';
    const f = facts.get(k);
    return (f && f.provider) || (t && t.tts_engine) || ((String(full || '').match(/^(azure|cartesia|elevenlabs|google)_/) || [])[1]) || 'unknown';
  };
  const templateOf = (k, full) => {
    const f = facts.get(k);
    if (f && f.template) return { ...f.template };
    const t = vt.get(k);
    const provider = providerOfVoice(k, full);
    return { voice_id: k, name: (t && t.display_name) || k, ...(t && t.tts_locale ? { locale: t.tts_locale } : {}), ...(provider !== 'unknown' ? { provider } : {}) };
  };

  // the lines, per side, and which voices already record each one
  const real = (c) => c && c.s3_key && !String(c.s3_key).startsWith('pending/');
  const sideLines = {};
  for (const s of SIDES) {
    sideLines[s] = rows.map((r) => {
      const text = r[`${s}_text`] || '';
      const has = new Set();
      const linkedClip = r[`${s}_audio_id`] ? clips.get(r[`${s}_audio_id`]) : null;
      const linked = real(linkedClip) && linkedClip.voice_id ? vkey(linkedClip.voice_id) : null;
      if (linked) has.add(linked);
      const fullOf = new Map(linked ? [[linked, linkedClip.voice_id]] : []);
      for (const c of library) {
        if (!c.voice_id || clipRefusal(c, langs[s], text)) continue;
        const k = vkey(c.voice_id); has.add(k); if (!fullOf.has(k)) fullOf.set(k, c.voice_id);
        const f = fact(k); f.langs[s].add(langs[s]);
      }
      return { row: r, label: canonicalSpeakerName(r.speaker), scene: r.scene_number, chars: text.length, text, has, linked, fullOf, linkedClipId: linked ? r[`${s}_audio_id`] : null };
    });
  }

  const expectGenderOf = (l) => {
    const m = extractGenderMarker(l.row.speaker);
    if (m === 'f' || m === 'm') return m;
    if (NAME_GENDER[l.label]) return NAME_GENDER[l.label];
    const e = (pod.speakers || {})[l.label];
    return e && (e.gender === 'f' || e.gender === 'm') ? e.gender : null;
  };

  const plans = {};
  for (const s of SIDES) {
    const lang = langs[s];
    const isEnglish = lang === 'eng';
    let pool;
    if (isEnglish) {
      pool = [CHARLOTTE, TOM_006].map((id) => ({ key: vkey(id), full: id, gender: id === CHARLOTTE ? 'f' : 'm', xai: false, provider: 'cartesia' }));
    } else {
      const linkChars = new Map();
      for (const l of sideLines[s]) for (const k of l.has) linkChars.set(k, (linkChars.get(k) || 0) + l.chars);
      pool = [...facts.values()].filter((f) => f.langs[s].has(lang) || [...SIDES].some((x) => f.langs[x].has(lang)))
        .map((f) => ({ key: f.key, gender: genderOfVoice(f.key), provider: providerOfVoice(f.key), xai: providerOfVoice(f.key) === 'xai',
          linkChars: linkChars.get(f.key) || 0, casts: f.casts.target + f.casts.known }))
        // a voice that can only ever take zero-render groups (xAI) still ranks by what it could link
        .sort((a, b) => (b.linkChars - a.linkChars) || (a.xai - b.xai) || (b.casts - a.casts) || ((a.provider === 'cartesia' ? 0 : 1) - (b.provider === 'cartesia' ? 0 : 1)) || a.key.localeCompare(b.key));
    }
    const english = isEnglish ? { third: englishThird ? { key: vkey(englishThird.voiceId), full: englishThird.voiceId, gender: englishThird.gender, xai: false, provider: 'cartesia' } : null } : null;
    plans[s] = { lang, pool, ...planSide({ lines: sideLines[s], rows, named, pool, maxK, hardFirst: true, english, expectGenderOf }) };
    if (s === 'known' && plans[s].held) {
      // the known side is not gated: an English known side that two voices cannot clean is planned soft on two
      const two = pool.slice(0, 2);
      const soft = solveColouring({ groups: plans[s].groups, voices: two, edges: plans[s].edges, hard: false, hardGender: true });
      plans[s] = { ...plans[s], k: 2, voices: two, result: soft, hard: false, held: false, heldWhy: null };
    }
  }

  // ── the two-voice view (Tom 17:39Z "Pod 1 stays two voices"): the fewest same-voice exchanges two voices leave ──
  const t = plans.target, k = plans.known;
  const twoVoice = (() => {
    const two = pickVoices(t.pool, 2);
    if (!two) return { possible: false, note: `only ${t.pool.length} ${t.lang} voice(s) in the library` };
    const r = solveColouring({ groups: t.groups, voices: two, edges: t.edges, hard: false, hardGender: t.lang === 'eng' });
    if (!r || !r.assign) return { possible: false, note: 'no two-voice assignment (xAI-only groups?)' };
    const same = [...t.edges.entries()].filter(([e]) => { const [a, b] = e.split('\t'); return r.assign.get(a) === r.assign.get(b); })
      .map(([e, turns]) => {
        const [a, b] = e.split('\t');
        const at = rows.findIndex((x, i) => i > 0 && x.scene_number === rows[i - 1].scene_number
          && new Set([groupKey(canonicalSpeakerName(rows[i - 1].speaker), x.scene_number, named), groupKey(canonicalSpeakerName(x.speaker), x.scene_number, named)]).size === 2
          && [a, b].includes(groupKey(canonicalSpeakerName(rows[i - 1].speaker), x.scene_number, named)) && [a, b].includes(groupKey(canonicalSpeakerName(x.speaker), x.scene_number, named)));
        return { a, b, turns, voice: r.assign.get(a), first: at > 0 ? { scene: rows[at].scene_number, from: `${rows[at - 1].sentence_number} ${rows[at - 1].speaker}: ${rows[at - 1].target_text}`, to: `${rows[at].sentence_number} ${rows[at].speaker}: ${rows[at].target_text}` } : null };
      });
    return { possible: true, voices: two.map((v) => v.full || v.key), sameVoiceExchanges: same.length, sameVoiceTurns: same.reduce((n, s) => n + s.turns, 0), charsToRender: r.parts.chars, same };
  })();

  // ── turn the colourings into labels, a cast and a payload ────────────────────────────────────────────────
  const targetOk = t.result && t.result.assign && !t.held;
  const voiceOfGroup = (plan, label, scene) => (plan.result && plan.result.assign ? plan.result.assign.get(groupKey(label, scene, named)) : null);
  // a label keeps its name in the scenes on its majority (target voice, known voice) pair; other scenes get "Scene N Label"
  const labels = [...new Set(rows.map((r) => canonicalSpeakerName(r.speaker)).filter(Boolean))];
  const existing = new Set(labels);
  const newLabelOf = new Map(); // `${label}|${scene}` → new canonical label
  const relabelNotes = [];
  for (const L of labels) {
    if (named.has(L)) continue;
    const scenes = [...new Set(rows.filter((r) => canonicalSpeakerName(r.speaker) === L).map((r) => r.scene_number))];
    const pairOf = (sc) => `${voiceOfGroup(t, L, sc)}|${voiceOfGroup(k, L, sc)}`;
    const weight = new Map();
    for (const sc of scenes) weight.set(pairOf(sc), (weight.get(pairOf(sc)) || 0) + rows.filter((r) => r.scene_number === sc && canonicalSpeakerName(r.speaker) === L).length);
    const major = [...weight.entries()].sort((a, b) => b[1] - a[1])[0][0];
    for (const sc of scenes) {
      if (pairOf(sc) === major) continue;
      let name = `Scene ${sc} ${L}`;
      while (existing.has(name)) name += "'";
      existing.add(name);
      newLabelOf.set(`${L}|${sc}`, name);
      relabelNotes.push({ label: L, scene: sc, to: name });
    }
  }
  const nextRaw = (r) => {
    const L = canonicalSpeakerName(r.speaker), to = newLabelOf.get(`${L}|${r.scene_number}`);
    return to ? to + String(r.speaker).slice(String(r.speaker).indexOf(L) + L.length) : r.speaker;
  };
  const relabels = rows.filter((r) => nextRaw(r) !== r.speaker).map((r) => ({ line_id: r.id, from: r.speaker, to: nextRaw(r) }));

  // the new cast: one entry per canonical label after the relabels
  const speakers = {};
  const groupOfNewLabel = new Map();
  for (const r of rows) {
    const nl = canonicalSpeakerName(nextRaw(r));
    if (!groupOfNewLabel.has(nl)) groupOfNewLabel.set(nl, { label: canonicalSpeakerName(r.speaker), scene: r.scene_number, raws: new Set() });
    groupOfNewLabel.get(nl).raws.add(nextRaw(r));
  }
  const fullFor = (plan, side, vk) => {
    const v = plan.voices.find((x) => x.key === vk);
    if (v && v.full) return v.full;
    return vk;
  };
  for (const [nl, g] of groupOfNewLabel) {
    const tv = voiceOfGroup(t, g.label, g.scene), kv = voiceOfGroup(k, g.label, g.scene);
    const e = { gender: (tv && genderOfVoice(tv)) || (t.voices.find((v) => v.key === tv) || {}).gender || expectGenderOf({ row: { speaker: [...g.raws][0] }, label: g.label }) || null,
      variants: [...g.raws].sort() };
    if (tv) e.target = (pod.speakers && pod.speakers[g.label] && pod.speakers[g.label].target && vkey(pod.speakers[g.label].target.voice_id) === tv) ? { ...pod.speakers[g.label].target } : templateOf(tv, fullFor(t, 'target', tv));
    if (kv) e.known = (pod.speakers && pod.speakers[g.label] && pod.speakers[g.label].known && vkey(pod.speakers[g.label].known.voice_id) === kv) ? { ...pod.speakers[g.label].known } : templateOf(kv, fullFor(k, 'known', kv));
    speakers[nl] = e;
  }

  // ── what it costs, and what the gate would say ───────────────────────────────────────────────────────────
  const cost = {};
  for (const s of SIDES) {
    const plan = plans[s];
    const c = { linesKept: 0, charsKept: 0, linesLinkable: 0, charsLinkable: 0, linesRender: 0, charsRender: 0, linesClipRevoiced: 0, renderByProvider: {}, xaiKept: 0 };
    for (const l of sideLines[s]) {
      const v = voiceOfGroup(plan, l.label, l.scene);
      if (!v) continue;
      const prov = providerOfVoice(v, fullFor(plan, s, v));
      if (l.linked === v) { c.linesKept++; c.charsKept += l.chars; if (prov === 'xai') c.xaiKept++; continue; }
      if (l.linked && l.linked !== v) c.linesClipRevoiced++;
      if (l.has.has(v)) { c.linesLinkable++; c.charsLinkable += l.chars; continue; }
      c.linesRender++; c.charsRender += l.chars; c.renderByProvider[prov] = (c.renderByProvider[prov] || 0) + l.chars;
    }
    cost[s] = c;
  }
  const storedVoice = (label, s) => { const e = (pod.speakers || {})[label]; return e && e[s] && e[s].voice_id ? vkey(e[s].voice_id) : null; };
  const linesChangingVoice = rows.filter((r) => {
    const L = canonicalSpeakerName(r.speaker);
    return SIDES.some((s) => { const before = storedVoice(L, s); const after = voiceOfGroup(plans[s], L, r.scene_number); return before && after && before !== after; });
  }).length;
  const gateRows = rows.map((r) => ({ ...r, speaker: nextRaw(r) }));
  const clipObj = Object.fromEntries([...clips.entries()].map(([id, c]) => [id, { text: c.text, voice_id: c.voice_id }]));
  const gate = targetOk ? checkPodCast({ rows: gateRows, speakers, track: 'target', clips: clipObj, course: pod.course_code }) : null;
  const castGateOk = !!(gate && !gate.uncast.length && !gate.sameVoicePairs.length);
  const noTarget = rows.filter((r) => !r.target_audio_id).length, noKnown = rows.filter((r) => !r.known_audio_id).length;
  const switchoverStillRefuses = [];
  if (!castGateOk) switchoverStillRefuses.push('cast');
  if (gate && gate.clipFailures.length) switchoverStillRefuses.push(`clip check: ${gate.clipFailures.length} finding(s)`);
  if (noTarget || noKnown) switchoverStillRefuses.push(`audio: ${noTarget} lines without target audio, ${noKnown} without known`);

  const status = t.held ? 'HELD' : targetOk && castGateOk ? 'PASS' : 'FAIL';
  const podCast = course && course.voice_config && course.voice_config.podCast;
  const op = status === 'PASS' ? {
    op: 'pod.cast.set', pod_slug: pod.slug, speakers, relabels,
    // pod_cast omitted on purpose: courses.voice_config.podCast is the HUMAN recording cast; this plan casts TTS
    // voices and never invents a person's casting, so the op leaves it exactly as it is.
    expect_current: castStateFingerprint({ speakers: pod.speakers || {}, lines: rows, podCast: podCast === undefined ? null : podCast }),
  } : null;

  const sideReport = (s) => {
    const p = plans[s];
    return { language: p.lang, k: p.k, hard: p.hard, held: !!p.held, heldWhy: p.heldWhy || null, tries: p.tries,
      search: p.result ? p.result.search : null, parts: p.result ? p.result.parts : null,
      voices: (p.voices || []).map((v) => ({ voice: v.full || v.key, gender: v.gender, provider: v.provider, xai: !!v.xai, third: !!v.third, placeholder: !!v.placeholder, linkChars: v.linkChars })),
      poolSize: p.pool.length,
      assignment: p.result && p.result.assign ? [...p.result.assign.entries()].map(([g, v]) => ({ group: g, voice: v })) : [],
      thirdVoiceGroups: p.result && p.result.assign ? [...p.result.assign.entries()].filter(([, v]) => (p.voices.find((x) => x.key === v) || {}).third).map(([g]) => g) : [],
      cost: cost[s] };
  };
  return {
    pod: pod.id, course: pod.course_code, slug: pod.slug, rows: rows.length, status,
    named: [...named], englishSwitch: { ...ENGLISH_POD_THIRD_VOICE, ...(englishThird ? { on: true, voiceId: englishThird.voiceId } : {}) },
    target: sideReport('target'), known: sideReport('known'), twoVoice,
    relabels: relabels.length, relabelNotes, linesChangingVoice,
    charsToRender: cost.target.charsRender + cost.known.charsRender, charsLinkable: cost.target.charsLinkable + cost.known.charsLinkable,
    castGate: gate ? { ok: castGateOk, failures: gate.failures, sameVoicePairs: gate.sameVoicePairs.length, uncast: gate.uncast, voicesInUse: gate.voicesInUse, clipFailures: gate.clipFailures } : null,
    switchoverStillRefuses,
    podCast: podCast && Object.keys(podCast).length ? `left as it was (${Object.keys(podCast).length} human cast entries; a person casts those)` : 'none on the course; left absent',
    op,
  };
}

async function main() {
  const arg = (n) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : null; };
  if (process.argv.includes('--apply')) throw new Error('this planner never writes: post its payload to /api/production/<course>/edit-batch (pod.cast.set)');
  const slug = arg('slug') || 'pod-1-231';
  const courses = (arg('course') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const pods = [...courses.map((c) => `${c}:${slug}`), ...process.argv.filter((a) => a.startsWith('--pod=')).map((a) => a.slice(6))];
  if (!pods.length) throw new Error('need --course=<code>[,<code>…] or --pod=<course>:<slug>');
  const named = new Set((arg('named') || DEFAULT_NAMED.join(',')).split(',').map((s) => s.trim()).filter(Boolean));
  const maxK = Number(arg('max-k') || 6);
  const payloadDir = path.resolve(arg('payload-dir') || path.join(__dirname, '../../ops/389-pod-cast/payloads'));
  const englishThird = ENGLISH_POD_THIRD_VOICE.on ? (ENGLISH_POD_THIRD_VOICE.voiceId ? ENGLISH_POD_THIRD_VOICE : (() => { throw new Error('ENGLISH_POD_THIRD_VOICE is on but has no voiceId — it is a required value'); })()) : null;
  const db = require('../../services/shared/agent-db.cjs');
  const { evidencePath } = require('../lib/evidence-path.cjs');
  const dir = evidencePath(`tools/pods/pod-cast-planner-${new Date().toISOString().slice(0, 10)}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(payloadDir, { recursive: true });
  const pg = await db.connect();
  const reports = [];
  try {
    for (const podId of pods) {
      let rep;
      try { rep = planPod(await loadInputs(pg, db, podId), { named, maxK, englishThird }); }
      catch (e) { rep = { pod: podId, course: podId.split(':')[0], status: 'ERROR', error: String(e.message || e) }; }
      reports.push(rep);
      fs.writeFileSync(path.join(dir, `${rep.course}.json`), JSON.stringify(rep, null, 1));
      const pf = path.join(payloadDir, `${rep.course}.edit-batch.json`);
      if (rep.op) fs.writeFileSync(pf, JSON.stringify({ ops: [rep.op] }, null, 1) + '\n');
      if (rep.status === 'ERROR') { console.log(`${rep.course}\tERROR\t${rep.error}`); continue; }
      const t = rep.target, k = rep.known;
      console.log([rep.course, rep.status, `k=${t.k ?? '—'}/${k.k ?? '—'}`,
        `voices=${t.voices.map((v) => `${v.voice}${v.third ? '*' : ''}`).join(',')}`,
        `third=${t.thirdVoiceGroups.length}`, `relabels=${rep.relabels}`, `changeVoice=${rep.linesChangingVoice}`,
        `render=${rep.charsToRender}`, `linkable=${rep.charsLinkable}`, `kept=${t.cost.charsKept + k.cost.charsKept}`,
        `gate=${rep.castGate ? (rep.castGate.ok ? 'cast ok' : 'cast FAIL') : 'not run'}${rep.castGate && rep.castGate.clipFailures.length ? ` +${rep.castGate.clipFailures.length} clip` : ''}`,
        `search=${t.search}`, `2-voice residue=${rep.twoVoice.possible ? `${rep.twoVoice.sameVoiceExchanges} pair(s)/${rep.twoVoice.sameVoiceTurns} turn(s)` : rep.twoVoice.note}`, rep.op ? `payload ${pf}` : '', t.held ? `HELD: ${t.heldWhy}` : ''].join('\t'));
    }
  } finally { await pg.end(); }
  fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(reports.map((r) => ({ course: r.course, status: r.status, k: r.target && r.target.k, thirdGroups: r.target && r.target.thirdVoiceGroups.length, relabels: r.relabels, linesChangingVoice: r.linesChangingVoice, charsToRender: r.charsToRender, charsLinkable: r.charsLinkable, castGate: r.castGate && r.castGate.ok, switchoverStillRefuses: r.switchoverStillRefuses, error: r.error })), null, 1));
  console.log(`\nreports: ${dir}`);
}

module.exports = { solveColouring, pickVoices, groupEdges, planSide, planPod, ENGLISH_POD_THIRD_VOICE, DEFAULT_NAMED };

if (require.main === module) main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
