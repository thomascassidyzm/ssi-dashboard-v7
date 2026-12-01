#!/usr/bin/env node
'use strict';
/**
 * pod-cast-planner.cjs — PLAN a TWO-voice Pod 1 cast that reuses the language's SHARED recording set, and EMIT it as
 * a pod.cast.set edit-batch payload plus a link-clip payload. READ-ONLY: it writes nothing, renders nothing, links
 * nothing. (cs #389·AN, 2026-12-01; rewritten the same evening on Tom's ruling.)
 *
 * TOM, 2026-12-01 17:39Z (via his Watson): Pod 1 stays TWO voices — no third voice, no extra male voice — so
 * human-voiced courses are not disadvantaged; and, verbatim, "basically Pods are per language, not per course, so all
 * English lines should be the same - whatever the course (unless they reference the target language by name of
 * course)". So:
 *   - exactly two voices per side (the language's pair: English is Charlotte (f) + Tom-006 (m) by the speaker's sex,
 *     enforced at the render door by englishPodKnownVoice; another language takes the pair that reuses the most);
 *   - each line PREFERS the clip the language's live Pod 1 pods already share for those words (the "shared set": the
 *     clip most live pod-1 pods serve for the line's text on that language's side — pod-language-share-census.cjs).
 *     Deviating from the shared set is the most expensive thing the plan can do; rendering is next;
 *   - a same-voice exchange is allowed ONLY where the relaxed cast gate accepts it (TWO_VOICE_ACCEPTED in
 *     pod-exchange-graph.cjs: the odd-cycle pairs of scenes 16/17/21, men answer men in scenes 8/9); every other
 *     exchange must be two voices. Fewer accepted same-voice exchanges is still better, when it costs nothing;
 *   - Kai, 1 Dec: a NAMED character (Anna, James, Sarah) keeps one voice per side across the pod; the learner and
 *     unnamed characters may change voice BETWEEN scenes, never within one. The cast is keyed by label, so an unnamed
 *     label whose scenes take different voices is relabelled "Scene N <label>" in the scenes off its majority voice
 *     (a relabel moves no progress slot: slots are `${pod}:SC{scene}-S{sentence}`). The gate refuses a scene label on a
 *     named character, or one that speaks outside its scene;
 *   - Kai on xAI, 1 Dec, verbatim: "I don't ming xAI being used, it's only if you need to rerecord lines that we
 *     should switch the whole cast." An xAI voice may keep a group only when every line of it already exists in that
 *     voice; never a fresh xAI render;
 *   - the old settled rules: no script rewrites, nothing deleted or unlinked, no TTS, voices only from those already
 *     used for the language; against-gender casting is an accepted cost on a non-English side (a tie-break only).
 * An unnamed English group's sex is the sex of the voice its shared clips are in (that is how eng_for_spa's Bar
 * Customer 2 and Diner 2 become the women every live English Pod 1 has: Charlotte opposite Tom-006), else its cast's.
 *
 *   node tools/pods/pod-cast-planner.cjs --course=eus_for_spa[,…] [--slug=pod-1-231] [--payload-dir=ops/389-pod-cast/payloads]
 * One summary line per course; full JSON under ~/ssi-evidence; for a course that passes, <course>.edit-batch.json
 * (POST /api/production/<course>/edit-batch, a dry run without "apply") and <course>.link-clip.json (POST
 * /api/production/<course>/link-clip after the cast is set — the clips the shared set and the library already hold).
 */
const fs = require('fs');
const path = require('path');
const { canonicalSpeakerName, extractGenderMarker } = require('../pod-voice-colour-n.cjs');
const { NON_EXCHANGE, isTwoVoiceAccepted, NAMED_CHARACTERS } = require('./pod-exchange-graph.cjs');
const { checkPodCast } = require('./pod-cast-gate.cjs');
const { castStateFingerprint } = require('../../services/shared/pod-edit-ops.cjs');
const { census, textKey, langOf } = require('./pod-language-share-census.cjs');

const NAME_GENDER = { Sarah: 'f', Anna: 'f', James: 'm' };
const SIDES = ['target', 'known'];
// Objective weights, in priority order: keep the shared set; avoid an accepted same-voice exchange; render less;
// relabel less; against-gender (non-English) last.
const W = { share: 1e6, collision: 1e5, char: 1e3, relabel: 10, gender: 1 };
const NODE_BUDGET = 4e5;
const CANDIDATES = 6;
const CANONICAL_ROWS = 231;

const vkey = (v) => String(v || '').replace(/^(xai_|azure_)/, '').replace(/^(xai_|azure_|cartesia_|elevenlabs_|google_)/, '');

function xaiVoiceSet() {
  const out = new Set();
  const walk = (o) => { if (Array.isArray(o)) return o.forEach(walk); if (!o || typeof o !== 'object') return; if (o.voice_id) out.add(vkey(o.voice_id)); Object.values(o).forEach(walk); };
  try { walk(require('../pod-voices-xai.json')); } catch { /* absent */ }
  return out;
}

const groupKey = (label, scene) => (NAMED_CHARACTERS.has(label) ? label : `${label}|${scene}`);

/** PURE. Exchange edges between groups: Map "g1\tg2" → {turns, accepted} (accepted = every occurrence is in TWO_VOICE_ACCEPTED). */
function groupEdges(rows) {
  const e = new Map();
  for (let i = 1; i < rows.length; i++) {
    const p = rows[i - 1], c = rows[i];
    if (p.scene_number !== c.scene_number) continue;
    const a = canonicalSpeakerName(p.speaker), b = canonicalSpeakerName(c.speaker);
    if (!a || !b || a === b) continue;
    if (NON_EXCHANGE.has(`${p.scene_number}:${p.sentence_number}->${c.scene_number}:${c.sentence_number}`)) continue;
    const ga = groupKey(a, p.scene_number), gb = groupKey(b, c.scene_number);
    if (ga === gb) continue;
    const k = ga < gb ? `${ga}\t${gb}` : `${gb}\t${ga}`;
    const ok = isTwoVoiceAccepted(c.scene_number, a, b);
    const cur = e.get(k) || { turns: 0, accepted: true };
    e.set(k, { turns: cur.turns + 1, accepted: cur.accepted && ok });
  }
  return e;
}

/**
 * PURE. Branch-and-bound assignment of groups to the given voices.
 *   groups: [{key, label, named, expectGender, lines:[{chars, has:Set(vkey), shared:vkey|null}]}]
 *   voices: [{key, gender, xai}]; edges: groupEdges(); hardGender: refuse against-gender (English)
 * A non-accepted edge may never be same-voice; an accepted one costs W.collision. Returns null when infeasible.
 */
function solveColouring({ groups, voices, edges, hardGender = false, budget = NODE_BUDGET }) {
  const n = groups.length;
  const zero = { chars: 0, notShared: 0, relabels: 0, gender: 0, acceptedSameVoice: 0 };
  if (!n) return { assign: new Map(), cost: 0, parts: zero, search: 'exact' };
  const idx = new Map(groups.map((g, i) => [g.key, i]));
  const hardAdj = groups.map(() => []), softAdj = groups.map(() => []);
  for (const [k, e] of edges) {
    const [a, b] = k.split('\t');
    if (!idx.has(a) || !idx.has(b)) continue;
    const ia = idx.get(a), ib = idx.get(b);
    (e.accepted ? softAdj : hardAdj)[ia].push(ib); (e.accepted ? softAdj : hardAdj)[ib].push(ia);
  }
  const unary = groups.map((g) => voices.map((v) => {
    let chars = 0, notShared = 0;
    for (const l of g.lines) { if (!l.has.has(v.key)) chars += l.chars; if (l.shared && l.shared !== v.key) notShared += l.chars; }
    if (v.xai && chars > 0) return Infinity;
    const mism = g.expectGender && v.gender && v.gender !== g.expectGender;
    if (hardGender && mism) return Infinity;
    return notShared * W.share + chars * W.char + (mism ? W.gender : 0);
  }));
  const deg = (i) => hardAdj[i].length + softAdj[i].length;
  const order = groups.map((_, i) => i).sort((a, b) => (hardAdj[b].length - hardAdj[a].length) || (deg(b) - deg(a)) || (groups[b].named - groups[a].named) || (a - b));
  const minU = unary.map((u) => Math.min(...u));
  if (minU.some((m) => !Number.isFinite(m))) return null;
  const suffixLB = new Array(n + 1).fill(0);
  for (let p = n - 1; p >= 0; p--) suffixLB[p] = suffixLB[p + 1] + minU[order[p]];
  const colour = new Array(n).fill(-1);
  const labelVoices = new Map();
  let best = null, nodes = 0, exhausted = true;
  const ok = (i, v) => hardAdj[i].every((j) => colour[j] !== v);
  function rec(p, cost) {
    if (++nodes > budget) { exhausted = false; return; }
    if (best && cost + suffixLB[p] >= best.cost) return;
    if (p === n) { best = { cost, colour: colour.slice() }; return; }
    const i = order[p], g = groups[i];
    const cands = voices.map((_, v) => v).filter((v) => Number.isFinite(unary[i][v]) && ok(i, v)).sort((a, b) => unary[i][a] - unary[i][b]);
    for (const v of cands) {
      let add = unary[i][v];
      for (const j of softAdj[i]) if (colour[j] === v) add += W.collision;
      let lv = null;
      if (!g.named) { lv = labelVoices.get(g.label) || new Map(); if (lv.size && !lv.has(v)) add += W.relabel; }
      colour[i] = v;
      if (hardAdj[i].some((j) => colour[j] === -1 && !voices.some((_, w) => Number.isFinite(unary[j][w]) && ok(j, w)))) { colour[i] = -1; continue; }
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
  const parts = { ...zero };
  groups.forEach((g, i) => {
    const v = voices[best.colour[i]];
    for (const l of g.lines) { if (!l.has.has(v.key)) parts.chars += l.chars; if (l.shared && l.shared !== v.key) parts.notShared += l.chars; }
    if (g.expectGender && v.gender && v.gender !== g.expectGender) parts.gender++;
  });
  for (const [k, e] of edges) { const [a, b] = k.split('\t'); if (e.accepted && assign.get(a) && assign.get(a) === assign.get(b)) parts.acceptedSameVoice++; }
  return { assign, cost: best.cost, parts, search: exhausted ? 'exact' : 'budget' };
}

const combos = (arr, k, from = 0, acc = [], out = []) => {
  if (acc.length === k) { out.push(acc.slice()); return out; }
  for (let i = from; i < arr.length; i++) { acc.push(arr[i]); combos(arr, k, i + 1, acc, out); acc.pop(); }
  return out;
};

/** PURE. Plan one side on two voices: English = the pair; otherwise the cheapest pair of the top candidates. */
function planSide({ groups, edges, pool, english, hardGender = true }) {
  if (english) {
    const r = solveColouring({ groups, voices: pool, edges, hardGender: true, budget: NODE_BUDGET * 5 });
    // why infeasible, when it is: a non-accepted exchange between two groups of the same (hard) sex
    const sexOf = new Map(groups.map((g) => [g.key, g.expectGender]));
    const conflicts = [...edges.entries()].filter(([k, e]) => { const [a, b] = k.split('\t'); return !e.accepted && sexOf.get(a) && sexOf.get(a) === sexOf.get(b); })
      .map(([k, e]) => ({ pair: k.replace('\t', ' <-> '), sex: sexOf.get(k.split('\t')[0]), turns: e.turns }));
    return { voices: pool, result: r && r.assign ? r : null, search: r ? r.search : 'infeasible', sets: 1, conflicts };
  }
  if (pool.length < 2) {
    const r = pool.length ? solveColouring({ groups, voices: pool, edges: new Map(), budget: NODE_BUDGET }) : null;
    return { voices: pool, result: r && r.assign ? r : null, search: 'one voice in the library', sets: pool.length };
  }
  const cand = [...pool.filter((v) => !v.xai).slice(0, CANDIDATES), ...pool.filter((v) => v.xai).slice(0, 2)];
  let best = null, sets = 0;
  for (const voices of combos(cand, 2)) {
    // An all-xAI pair IS a candidate (cs #443, 1 Dec). Skipping it forced one non-xAI voice into
    // every plan, so a pod already cast on two xAI voices with every line recorded (pol_for_eng,
    // tha_for_eng) had its male half re-voiced: 3,268 / 2,897 chars that Kai's rule says not to
    // spend ("it's only if you need to rerecord lines that we should switch the whole cast").
    // Nothing new is rendered in xAI either way: solveColouring prices an xAI voice at Infinity
    // for any group with a line missing in it, so an all-xAI pair only wins when it costs 0.
    sets++;
    const r = solveColouring({ groups, voices, edges, hardGender });
    if (r && r.assign && (!best || r.cost < best.r.cost)) best = { voices, r };
  }
  return { voices: best ? best.voices : [], result: best ? best.r : null, search: best ? best.r.search : 'infeasible', sets };
}

// ─── DB reads (agent login, linted) ────────────────────────────────────────────────────────────────────────────

const ROW_COLS = 'id, scene_number, sentence_number, global_order, speaker, glue_to_next, target_text, known_text, target_audio_id::text AS target_audio_id, known_audio_id::text AS known_audio_id, sentence_audio_ids, sentence_known_audio_ids, takeg_audio_ids';
const LIB_COLS = 'id::text AS id, course_code, role, language, voice_id, text, s3_key, origin, created_at';

/** The shared set of every language: what the live pod-1 pods serve, by line text (pod-language-share-census.cjs). */
async function loadSharedSet(pg, db) {
  const pods = (await pg.query(`SELECT id, course_code, slug, speakers FROM listening_pods WHERE slug = 'pod-1' AND course_code NOT LIKE 'zzz%'`)).rows;
  const rows = (await pg.query(`SELECT id, pod_id, scene_number, sentence_number, global_order, speaker, target_text, known_text, target_audio_id::text AS target_audio_id, known_audio_id::text AS known_audio_id
    FROM listening_pod_sentences WHERE pod_id = ANY($1::text[]) ORDER BY pod_id, global_order`, [pods.map((p) => p.id)])).rows;
  const ids = [...new Set(rows.flatMap((r) => [r.target_audio_id, r.known_audio_id]).filter(Boolean))];
  const clips = await db.clipMap(pg, ids, { cols: 'id::text AS id, voice_id' });
  const rowsByPod = new Map();
  for (const r of rows) { if (!rowsByPod.has(r.pod_id)) rowsByPod.set(r.pod_id, []); rowsByPod.get(r.pod_id).push(r); }
  // Only the canonical 231-line pods define the shared set: the older 142-line pods are mostly ONE voice (Tom-006 on
  // every English line), so letting them vote made every unnamed English role a man and the cast infeasible (first
  // 2-voice run, 1 Dec: Bartender and Bar Customer 1 both "m" in scene 8).
  for (const [id, rs] of rowsByPod) if (rs.length !== CANONICAL_ROWS) rowsByPod.delete(id);
  const majority = census({ pods: pods.filter((p) => rowsByPod.has(p.id)), rowsByPod, clips, voiceSex: () => null, scenes: [] }).majority;
  // THE SCRIPT'S SEX per canonical line (scene|sentence): the sex of the English voice the live canonical pods serve it
  // in (Charlotte f, Tom-006 m), counted over every English side. Tom/Watson 1 Dec 18:3xZ: "if a live cast already
  // avoids Tom-006 on both sides, that cast is the answer for eng_for_spa; copy it" — every live canonical pod but
  // spa_for_eng casts a character the same sex on BOTH sides (Bar Customer 2 / Diner 2 are women: Charlotte opposite
  // the Tom-006 Bartender / Waiter, and Viktoria / Inaya / Salma … on the other side), so every side, English or not,
  // follows this. The 231-line structure is byte-identical across canonical pods, so the position is the key.
  const { CHARLOTTE, TOM_006 } = require('../../services/shared/resolve-voice.cjs');
  const sexOfEng = { [vkey(CHARLOTTE)]: 'f', [vkey(TOM_006)]: 'm' };
  const tally = new Map();
  for (const p of pods) {
    const rs = rowsByPod.get(p.id); if (!rs) continue;
    for (const s of SIDES) {
      if (langOf(p.course_code, s) !== 'eng') continue;
      for (const r of rs) {
        const c = r[`${s}_audio_id`] && clips.get(r[`${s}_audio_id`]);
        const sex = c && sexOfEng[vkey(c.voice_id)];
        if (!sex) continue;
        const k = `${r.scene_number}|${r.sentence_number}`;
        const t = tally.get(k) || { f: 0, m: 0 }; t[sex]++; tally.set(k, t);
      }
    }
  }
  const scriptSex = new Map([...tally].map(([k, t]) => [k, t.f > t.m ? 'f' : t.m > t.f ? 'm' : null]));
  return { majority, scriptSex };
}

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

// ─── the plan for one pod (pure over the inputs) ───────────────────────────────────────────────────────────────

function planPod(inp, sharedSet) {
  const shared = sharedSet.majority, scriptSex = sharedSet.scriptSex;
  const { clipRefusal } = require('./link-pod-from-siblings.cjs');
  const { TOM_006, CHARLOTTE } = require('../../services/shared/resolve-voice.cjs');
  const { pod, rows, course, clips, library, langs, allPods, allCourses, voicesTable } = inp;
  const XAI = xaiVoiceSet();
  const vt = new Map(voicesTable.map((v) => [vkey(v.voice_id), v]));

  const facts = new Map();
  const fact = (k) => { if (!facts.has(k)) facts.set(k, { key: k, template: null, genders: { f: 0, m: 0 }, provider: null, casts: 0, langs: new Set() }); return facts.get(k); };
  for (const p of allPods) for (const e of Object.values(p.speakers || {})) for (const s of SIDES) {
    const t = e && e[s];
    if (!t || !t.voice_id) continue;
    const f = fact(vkey(t.voice_id));
    if (!f.template) f.template = { ...t };
    if (e.gender === 'f' || e.gender === 'm') f.genders[e.gender]++;
    if (t.provider && !f.provider) f.provider = t.provider;
    f.casts++; f.langs.add(langOf(p.course_code, s));
  }
  for (const c of allCourses) for (const [role, v] of Object.entries((c.voice_config && c.voice_config.voices) || {})) {
    const id = v && (v.voiceId || v.voice_id);
    const side = role === 'known' ? 'known' : /^target/.test(role) ? 'target' : null;
    if (!id || !side) continue;
    const f = fact(vkey(id));
    f.langs.add(langOf(c.course_code, side));
    if (v.provider && !f.provider) f.provider = v.provider;
    if (role === 'target1') f.genders.f++; if (role === 'target2') f.genders.m++;
  }
  const genderOfVoice = (k) => {
    if (k === vkey(CHARLOTTE)) return 'f'; if (k === vkey(TOM_006)) return 'm';
    const t = vt.get(k); if (t && (t.gender === 'f' || t.gender === 'm')) return t.gender;
    const f = facts.get(k); if (!f) return null; return f.genders.f > f.genders.m ? 'f' : f.genders.m > f.genders.f ? 'm' : null;
  };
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
    return { voice_id: full || k, name: (t && t.display_name) || k, ...(t && t.tts_locale ? { locale: t.tts_locale } : {}), ...(provider !== 'unknown' ? { provider } : {}) };
  };

  // lines per side: which voices already record each one (with a clip id), and the shared-set clip
  const real = (c) => c && c.s3_key && !String(c.s3_key).startsWith('pending/');
  const sideLines = {};
  for (const s of SIDES) {
    sideLines[s] = rows.map((r) => {
      const text = r[`${s}_text`] || '';
      const clipFor = new Map(); // vkey → clip id
      const linkedClip = r[`${s}_audio_id`] ? clips.get(r[`${s}_audio_id`]) : null;
      const linked = real(linkedClip) && linkedClip.voice_id ? vkey(linkedClip.voice_id) : null;
      if (linked) clipFor.set(linked, r[`${s}_audio_id`]);
      const maj = shared.get(`${langs[s]}|${textKey(text)}`) || null;
      if (maj && maj.voice && !clipFor.has(maj.voice)) clipFor.set(maj.voice, maj.clip);
      for (const c of library) {
        if (!c.voice_id || clipRefusal(c, langs[s], text)) continue;
        const k = vkey(c.voice_id);
        if (!clipFor.has(k)) clipFor.set(k, c.id);
        fact(k).langs.add(langs[s]);
      }
      return { row: r, label: canonicalSpeakerName(r.speaker), scene: r.scene_number, chars: text.length, text,
        has: new Set(clipFor.keys()), clipFor, linked, linkedClipId: linked ? r[`${s}_audio_id`] : null,
        shared: maj && maj.voice ? maj.voice : null, sharedClip: maj ? maj.clip : null, sharedPods: maj ? maj.pods : 0 };
    });
  }

  const edges = groupEdges(rows);
  const plans = {};
  for (const s of SIDES) {
    const lang = langs[s], english = lang === 'eng';
    const groupsMap = new Map();
    for (const l of sideLines[s]) {
      if (!l.label) continue;
      const key = groupKey(l.label, l.scene);
      if (!groupsMap.has(key)) groupsMap.set(key, { key, label: l.label, named: NAMED_CHARACTERS.has(l.label), scene: NAMED_CHARACTERS.has(l.label) ? null : l.scene, lines: [] });
      groupsMap.get(key).lines.push(l);
    }
    const groups = [...groupsMap.values()];
    for (const g of groups) {
      // sex: a gender marker or a named character's; else (unnamed) the sex of the voice its SHARED clips are in; else the cast's
      const marker = g.lines.map((l) => extractGenderMarker(l.row.speaker)).find((m) => m === 'f' || m === 'm');
      const sharedSex = (() => { const c = { f: 0, m: 0 }; for (const l of g.lines) { const x = scriptSex.get(`${l.row.scene_number}|${l.row.sentence_number}`); if (x) c[x] += l.chars; } return c.f > c.m ? 'f' : c.m > c.f ? 'm' : null; })();
      const e = (pod.speakers || {})[g.label];
      g.castGender = e && (e.gender === 'f' || e.gender === 'm') ? e.gender : null;
      g.expectGender = marker || NAME_GENDER[g.label] || (g.named ? null : sharedSex) || g.castGender || null;
    }
    let pool;
    if (english) pool = [CHARLOTTE, TOM_006].map((id) => ({ key: vkey(id), full: id, gender: id === CHARLOTTE ? 'f' : 'm', xai: false, provider: 'cartesia' }));
    else {
      const score = new Map();
      for (const l of sideLines[s]) for (const k of l.has) score.set(k, (score.get(k) || 0) + l.chars + (l.shared === k ? l.chars * 10 : 0));
      pool = [...facts.values()].filter((f) => f.langs.has(lang))
        .map((f) => ({ key: f.key, gender: genderOfVoice(f.key), provider: providerOfVoice(f.key), xai: providerOfVoice(f.key) === 'xai', score: score.get(f.key) || 0, casts: f.casts }))
        .sort((a, b) => (b.score - a.score) || (a.xai - b.xai) || (b.casts - a.casts) || ((a.provider === 'cartesia' ? 0 : 1) - (b.provider === 'cartesia' ? 0 : 1)) || a.key.localeCompare(b.key));
    }
    plans[s] = { lang, english, groups, pool, ...planSide({ groups, edges, pool, english }) };
    if (!plans[s].result && !english) { // a language whose library cannot cast both sexes: against-gender becomes a cost again
      plans[s] = { lang, english, groups, pool, ...planSide({ groups, edges, pool, english, hardGender: false }), sexSoftened: true };
    }
  }

  // ── labels, cast, links ────────────────────────────────────────────────────────────────────────────────────
  const t = plans.target, k = plans.known;
  const vOf = (plan, label, scene) => (plan.result ? plan.result.assign.get(groupKey(label, scene)) : null);
  const labels = [...new Set(rows.map((r) => canonicalSpeakerName(r.speaker)).filter(Boolean))];
  const existing = new Set(labels);
  const newLabelOf = new Map();
  const relabelNotes = [];
  for (const L of labels) {
    if (NAMED_CHARACTERS.has(L)) continue;
    const scenes = [...new Set(rows.filter((r) => canonicalSpeakerName(r.speaker) === L).map((r) => r.scene_number))];
    const pairOf = (sc) => `${vOf(t, L, sc)}|${vOf(k, L, sc)}`;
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

  const fullFor = (plan, vk) => { const v = (plan.voices || []).find((x) => x.key === vk); return (v && v.full) || vk; };
  const speakers = {};
  const groupOfNewLabel = new Map();
  for (const r of rows) {
    const nl = canonicalSpeakerName(nextRaw(r));
    if (!groupOfNewLabel.has(nl)) groupOfNewLabel.set(nl, { label: canonicalSpeakerName(r.speaker), scene: r.scene_number, raws: new Set() });
    groupOfNewLabel.get(nl).raws.add(nextRaw(r));
  }
  const keepOrTemplate = (label, side, vk, plan) => {
    const e = (pod.speakers || {})[label];
    return e && e[side] && vkey(e[side].voice_id) === vk ? { ...e[side] } : templateOf(vk, fullFor(plan, vk));
  };
  for (const [nl, g] of groupOfNewLabel) {
    const tv = vOf(t, g.label, g.scene), kv = vOf(k, g.label, g.scene);
    const entry = { gender: (tv && genderOfVoice(tv)) || null, variants: [...g.raws].sort() };
    if (tv) entry.target = keepOrTemplate(g.label, 'target', tv, t);
    if (kv) entry.known = keepOrTemplate(g.label, 'known', kv, k);
    speakers[nl] = entry;
  }

  // cost and links, per side
  const cost = {};
  const links = [];
  const finals = { target: [], known: [] };
  for (const s of SIDES) {
    const plan = plans[s];
    const c = { lines: 0, kept: 0, charsKept: 0, linkShared: 0, charsLinkShared: 0, linkLibrary: 0, charsLinkLibrary: 0, render: 0, charsRender: 0, offShared: 0, renderByProvider: {}, clipsReplaced: 0 };
    for (const l of sideLines[s]) {
      const v = vOf(plan, l.label, l.scene);
      if (!v) continue;
      c.lines++;
      if (l.shared && l.shared !== v) c.offShared++;
      // the SHARED clip wins over the course's own clip in the same voice: one recording per line per language (Tom 1 Dec)
      const clipId = l.shared === v && l.sharedClip ? l.sharedClip : l.clipFor.get(v);
      finals[s].push({ scene: l.row.scene_number, sentence: l.row.sentence_number, voice: v, clip: clipId || null, onShared: !!(clipId && clipId === l.sharedClip), hasShared: !!l.sharedClip });
      if (l.linked === v && (!clipId || clipId === l.linkedClipId)) { c.kept++; c.charsKept += l.chars; continue; }
      if (clipId) {
        const isShared = l.sharedClip && clipId === l.sharedClip;
        if (isShared) { c.linkShared++; c.charsLinkShared += l.chars; } else { c.linkLibrary++; c.charsLinkLibrary += l.chars; }
        if (l.linkedClipId) c.clipsReplaced++;
        links.push({ podSentenceId: l.row.id, role: s, audioId: clipId, ...(l.linkedClipId ? { replace: true, expectCurrent: l.linkedClipId } : {}) });
        continue;
      }
      const prov = providerOfVoice(v, fullFor(plan, v));
      c.render++; c.charsRender += l.chars; c.renderByProvider[prov] = (c.renderByProvider[prov] || 0) + l.chars;
    }
    cost[s] = c;
  }

  // sex changes against the course's own cast (the eng_for_spa question), with the lines' words on both sides
  const sexChanges = [];
  for (const s of SIDES) for (const g of plans[s].groups) {
    const v = vOf(plans[s], g.label, g.scene), sex = v && genderOfVoice(v);
    if (g.castGender && sex && sex !== g.castGender) {
      sexChanges.push({ side: s, language: plans[s].lang, group: g.key, castWas: g.castGender, now: sex,
        lines: g.lines.map((l) => ({ id: l.row.id, target_text: l.row.target_text, known_text: l.row.known_text })) });
    }
  }

  const gateRows = rows.map((r) => ({ ...r, speaker: nextRaw(r) }));
  const clipObj = Object.fromEntries([...clips.entries()].map(([id, c]) => [id, { text: c.text, voice_id: c.voice_id }]));
  const planned = !!(t.result && k.result);
  const gate = planned ? checkPodCast({ rows: gateRows, speakers, track: 'target', clips: clipObj, course: pod.course_code }) : null;
  const castOk = !!(gate && !gate.uncast.length && !gate.sameVoicePairs.length && !gate.failures.some((f) => /Kai's pod voice rule/.test(f)));
  const status = castOk ? 'PASS' : 'FAIL';
  const podCast = course && course.voice_config && course.voice_config.podCast;
  const op = castOk ? {
    op: 'pod.cast.set', pod_slug: pod.slug, speakers, relabels,
    // pod_cast omitted on purpose: voice_config.podCast is the HUMAN recording cast; this plan never invents a person's casting.
    expect_current: castStateFingerprint({ speakers: pod.speakers || {}, lines: rows, podCast: podCast === undefined ? null : podCast }),
  } : null;
  const sideReport = (s) => {
    const p = plans[s];
    return { language: p.lang, english: p.english, search: p.search, setsTried: p.sets, sexSoftened: !!p.sexSoftened, parts: p.result ? p.result.parts : null,
      conflicts: p.conflicts || [], groupSex: p.groups.map((g) => ({ group: g.key, expect: g.expectGender, cast: g.castGender })),
      voices: (p.voices || []).map((v) => ({ voice: v.full || v.key, gender: v.gender, provider: v.provider, xai: !!v.xai })),
      poolSize: p.pool.length, xaiGroups: p.result ? [...p.result.assign.entries()].filter(([, v]) => (p.voices.find((x) => x.key === v) || {}).xai).map(([g]) => g) : [],
      assignment: p.result ? [...p.result.assign.entries()].map(([g, v]) => ({ group: g, voice: v })) : [], cost: cost[s] };
  };
  return {
    pod: pod.id, course: pod.course_code, slug: pod.slug, rows: rows.length, status,
    target: sideReport('target'), known: sideReport('known'),
    relabels: relabels.length, relabelNotes, sexChanges,
    charsToRender: cost.target.charsRender + cost.known.charsRender,
    charsLinkShared: cost.target.charsLinkShared + cost.known.charsLinkShared,
    charsLinkLibrary: cost.target.charsLinkLibrary + cost.known.charsLinkLibrary,
    castGate: gate ? { castOk, failures: gate.failures, sameVoicePairs: gate.sameVoicePairs, acceptedSameVoicePairs: gate.acceptedSameVoicePairs, uncast: gate.uncast, voicesInUse: gate.voicesInUse, clipFailures: gate.clipFailures } : null,
    switchoverStillNeeds: [
      ...(gate && gate.clipFailures.length ? ['the links/renders below (clip check reads the current clips)'] : []),
      ...(rows.some((r) => !r.target_audio_id || !r.known_audio_id) ? [`audio on ${rows.filter((r) => !r.target_audio_id).length} target / ${rows.filter((r) => !r.known_audio_id).length} known lines`] : []),
    ],
    podCast: podCast && Object.keys(podCast).length ? `left as it was (${Object.keys(podCast).length} human cast entries)` : 'none; left absent',
    op, links: castOk ? links : [], finals,
  };
}

async function main() {
  const arg = (n) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : null; };
  if (process.argv.includes('--apply')) throw new Error('this planner never writes: post its payloads to /api/production/<course>/edit-batch then /link-clip');
  const slug = arg('slug') || 'pod-1-231';
  const pods = [...(arg('course') || '').split(',').map((s) => s.trim()).filter(Boolean).map((c) => `${c}:${slug}`),
    ...process.argv.filter((a) => a.startsWith('--pod=')).map((a) => a.slice(6))];
  if (!pods.length) throw new Error('need --course=<code>[,<code>…] or --pod=<course>:<slug>');
  const payloadDir = path.resolve(arg('payload-dir') || path.join(__dirname, '../../ops/389-pod-cast/payloads'));
  const db = require('../../services/shared/agent-db.cjs');
  const { evidencePath } = require('../lib/evidence-path.cjs');
  const dir = evidencePath(`tools/pods/pod-cast-planner-2v-${new Date().toISOString().slice(0, 10)}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(payloadDir, { recursive: true });
  const pg = await db.connect();
  const reports = [];
  try {
    const shared = await loadSharedSet(pg, db);
    console.log(`script sex known for ${shared.scriptSex.size} canonical lines`);
    for (const podId of pods) {
      let rep;
      try { rep = planPod(await loadInputs(pg, db, podId), shared); }
      catch (e) { rep = { pod: podId, course: podId.split(':')[0], status: 'ERROR', error: String(e.message || e) }; }
      reports.push(rep);
      fs.writeFileSync(path.join(dir, `${rep.course}.json`), JSON.stringify(rep, null, 1));
      for (const f of ['edit-batch', 'link-clip']) { const p = path.join(payloadDir, `${rep.course}.${f}.json`); if (fs.existsSync(p)) fs.unlinkSync(p); }
      if (rep.op) {
        fs.writeFileSync(path.join(payloadDir, `${rep.course}.edit-batch.json`), JSON.stringify({ ops: [rep.op] }, null, 1) + '\n');
        fs.writeFileSync(path.join(payloadDir, `${rep.course}.link-clip.json`), JSON.stringify({ dryRun: true, links: rep.links }, null, 1) + '\n');
      }
      if (rep.status === 'ERROR') { console.log(`${rep.course}\tERROR\t${rep.error}`); continue; }
      const t = rep.target, k = rep.known;
      console.log([rep.course, rep.status, `T=${t.voices.map((v) => v.voice).join('+')}`, `K=${k.voices.map((v) => v.voice).join('+')}`,
        `relabels=${rep.relabels}`, `sexChanges=${rep.sexChanges.length}`, `offShared=${t.cost.offShared}/${k.cost.offShared}`,
        `render=${rep.charsToRender}`, `linkShared=${rep.charsLinkShared}`, `linkLib=${rep.charsLinkLibrary}`,
        `accepted=${rep.castGate ? rep.castGate.acceptedSameVoicePairs.length : '—'}`,
        `gate=${rep.castGate ? (rep.castGate.castOk ? 'cast ok' : 'FAIL: ' + rep.castGate.failures.join(' | ').slice(0, 200)) : 'no plan'}`,
        `search=${t.search}/${k.search}`].join('\t'));
    }
    // Is the planned English side ONE set across the courses planned together? (Tom 1 Dec: same cast, same clips.)
    const byPos = new Map();
    for (const rep of reports) for (const s of SIDES) {
      if (!rep.finals || langOf(rep.course, s) !== 'eng') continue;
      for (const f of rep.finals[s]) {
        const k = `${f.scene}|${f.sentence}`;
        if (!byPos.has(k)) byPos.set(k, new Map());
        byPos.get(k).set(rep.course, f.clip ? `clip ${f.clip}` : `render in ${f.voice}`);
      }
    }
    const differ = [...byPos].filter(([, m]) => new Set(m.values()).size > 1);
    const english = { courses: [...new Set([...byPos.values()].flatMap((m) => [...m.keys()]))], positions: byPos.size, identical: byPos.size - differ.length,
      differ: differ.map(([k, m]) => ({ line: k, byCourse: Object.fromEntries(m) })) };
    fs.writeFileSync(path.join(dir, '_english-one-set.json'), JSON.stringify(english, null, 1));
    console.log(`\nEnglish side across ${english.courses.length} courses: ${english.identical}/${english.positions} lines on the same clip everywhere; ${differ.length} differ (${differ.map(([k]) => k).join(' ')})`);
  } finally { await pg.end(); }
  console.log(`\nreports: ${dir}\npayloads: ${payloadDir}`);
}

module.exports = { solveColouring, groupEdges, planSide, planPod };

if (require.main === module) main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
