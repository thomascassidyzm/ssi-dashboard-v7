#!/usr/bin/env node
'use strict';
/**
 * pod-scene-cast-cost.cjs — READ-ONLY. What would it cost to make a held pod's audio complete under KAI'S VOICE RULE?
 * (cs #235·AN, 2026-12-01). It writes nothing to the database and calls no render route, not even a dry run.
 *
 * THE RULE (Kai, 1 Dec 2026, verbatim): "When I said about different voices for different lines I meant the learner
 * character, and others that aren't specifically named. Characters like Sarah should still have their own voice that
 * doesn't change, and a voice shouldn't change for a character within a scene". Encoded here as:
 *   - a NAMED character keeps ONE voice per side across the whole pod;
 *   - the LEARNER and UNNAMED characters may change voice BETWEEN scenes, never within one;
 *   - (the cast gate's own rule, kept) on the target track two characters in an exchange never share a voice.
 * Which labels are named is DATA passed in (--named=Anna,James,Sarah is the default, from the 22-scene Pod 1 cast);
 * every other label, Learner included, is treated as unnamed.
 *
 * HOW IT PRICES. It runs link-pod-from-siblings.cjs's own buildLinkPlan on the same rows, sibling sources and
 * library (so it starts from exactly what that linker would link), then, per side:
 *   - a named character's voice is the one voice that leaves the fewest characters to render (tie → its stored cast
 *     voice); every line of theirs not available in that voice is a render, even if it exists in another voice;
 *   - an unnamed character's voice is chosen PER SCENE the same way, from the voices already linked in that scene and
 *     the other-voice recordings the linker found (same-gender voices only, where the cast says the gender), never a
 *     voice its exchange partner speaks in that scene on the target side. Lines not available in that one voice are
 *     renders.
 * Characters = the row text's length, the same measure the linker reports. Providers come from the cast entries.
 *
 * XAI IS RETIRED (Kai, 1 Dec 2026, verbatim: "xAI is retired - if you'd need to use it to fill in existing casts, just
 * recast it to cartesia or azure"; cs #260). With --retire=xai (the default; --retire= turns it off) no xAI voice is
 * ever a candidate, not even one already linked. A group (a named character pod-wide, an unnamed one per scene) left
 * with no non-xAI candidate is RECAST: every line in it is a render in a new voice of the character's sex, priced on
 * Cartesia where Cartesia publishes the language (tts-provider-policy's cartesiaCoversLanguage) and on Azure otherwise
 * — the standing Cartesia-over-Azure PREFERENCE, used here only to price; the voice itself is picked at render time.
 * So a named character cast in xAI moves ALL of its lines, never just the missing ones.
 *
 *   node tools/pods/pod-scene-cast-cost.cjs --course=eng_for_zho --target-from=eng_for_fra:pod-1:target \
 *        --known-from=zho_for_eng:pod-1:target [--staged=pod-1-231] [--named=Anna,James,Sarah]
 * Writes one JSON per course under ~/ssi-evidence and prints one summary line.
 */
const path = require('path');
const { buildLinkPlan, parseSource, loadPod, loadLibrary, clipRefusal } = require('./link-pod-from-siblings.cjs');
const { clipsInLanguage } = require('../../services/shared/clip-library.cjs');
const { exchangeEdges } = require('./pod-cast-gate.cjs');
const { canonicalSpeakerName } = require('../pod-voice-colour-n.cjs');
const { bareVoiceId } = require('../../services/audio-reuse-planner.cjs');
const { cartesiaCoversLanguage } = require('../../services/shared/tts-provider-policy.cjs');

const SIDES = ['target', 'known'];
const DEFAULT_NAMED = ['Anna', 'James', 'Sarah'];

/** xAI's voice list (tools/pod-voices-xai.json) names each voice's provider and gender; walked whole, shape-agnostic. */
function xaiVoices() {
  const out = new Map();
  const walk = (o) => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== 'object') return;
    if (o.voice_id) out.set(bareVoiceId(o.voice_id), o.gender || null);
    Object.values(o).forEach(walk);
  };
  try { walk(require('../pod-voices-xai.json')); } catch { /* list absent: fall back to the cast entries */ }
  return out;
}
const XAI = xaiVoices();

/** bare voice → provider, read off every cast entry we were handed; then the id's own shape. */
function providerResolver(castBlocks) {
  const byVoice = new Map();
  for (const block of castBlocks) for (const e of Object.values(block || {})) for (const side of SIDES) {
    const t = e && e[side];
    if (t && t.voice_id && t.provider) byVoice.set(bareVoiceId(t.voice_id), t.provider);
  }
  return (v) => {
    if (!v) return 'unknown';
    if (/Neural$/.test(v)) return 'azure'; // an Azure neural id is Azure whatever a cast entry's provider field says
    if (XAI.has(bareVoiceId(v))) return 'xai';
    const hit = byVoice.get(bareVoiceId(v));
    if (hit) return hit;
    const m = String(v).match(/^(xai|azure|cartesia|elevenlabs|google)_/);
    if (m) return m[1];
    if (/Neural$/.test(v)) return 'azure';
    return 'unknown';
  };
}

/** bare voice → Set of genders it is cast as, across every cast entry we were handed. */
function genderResolver(castBlocks) {
  const byVoice = new Map();
  for (const block of castBlocks) for (const e of Object.values(block || {})) {
    if (!e || !e.gender) continue;
    for (const side of SIDES) {
      const t = e[side];
      if (!t || !t.voice_id) continue;
      const k = bareVoiceId(t.voice_id);
      if (!byVoice.has(k)) byVoice.set(k, new Set());
      byVoice.get(k).add(e.gender);
    }
  }
  for (const [k, g] of XAI) if (g && !byVoice.has(k)) byVoice.set(k, new Set([g]));
  return (v) => byVoice.get(bareVoiceId(v)) || null;
}

/**
 * PURE. Price a link result under Kai's rule.
 * @param link     buildLinkPlan's return value
 * @param staged   the staged pod ({ rows, speakers, course })
 * @param clips    Map id → clip (sibling + staged clips), library: array of course_audio rows
 * @param named    Set of canonical speaker names that are NAMED
 * @param castBlocks cast maps (staged, sources, plan after) used for providers and voice genders
 */
function costUnderSceneRule({ link, staged, clips, library = [], named, castBlocks, retired = new Set(), langs = {} }) {
  const provider0 = providerResolver(castBlocks);
  const RECAST = 'recast:';
  const recastProvider = (side) => (cartesiaCoversLanguage(langs[side]) ? 'cartesia' : 'azure');
  const provider = (v) => (String(v || '').startsWith(RECAST) ? recastProvider(String(v).split(':')[1]) : provider0(v));
  const isRetired = (v) => !!v && retired.has(provider0(v));
  const voiceGenders = genderResolver(castBlocks);
  const libById = new Map(library.map((c) => [c.id, c]));
  const clipOf = (id) => (id ? clips.get(id) || libById.get(id) || null : null);
  const after = new Map(link.plan.rows.map((r) => [r.id, r.after]));
  const castAfter = link.plan.speakers.after || {};
  const stored = staged.speakers || {};
  const rows = staged.rows.map((r) => {
    const a = after.get(r.id) || {};
    return { ...r, speaker: a.speaker || r.speaker, target_audio_id: a.target_audio_id || r.target_audio_id, known_audio_id: a.known_audio_id || r.known_audio_id };
  });
  const other = new Map(); // side|rowId → Map(bare voice → full voice) recorded in another voice
  for (const h of link.inLanguage) {
    const m = new Map();
    for (const e of h.existing) if (e.voiceId) m.set(bareVoiceId(e.voiceId), e.voiceId);
    other.set(`${h.side}|${h.id}`, m);
  }
  const castVoice = (name, side) => (stored[name] && stored[name][side] && stored[name][side].voice_id)
    || (castAfter[name] && castAfter[name][side] && castAfter[name][side].voice_id) || null;
  const genderOf = (name) => (castAfter[name] && castAfter[name].gender) || (stored[name] && stored[name].gender) || null;

  const out = { voicedOk: 0, reusable: 0, reusableOtherVoice: 0, render: 0, renderChars: 0, byReason: {}, byProvider: {},
    blockedByGender: 0, namedVoiceDiffersFromCast: [], renders: [], otherVoiceReuse: [], groups: 0,
    recast: [], recastChars: 0, voices: [] };
  const keptIds = new Map(staged.rows.map((r) => [r.id, r]));

  for (const side of SIDES) {
    const slots = rows.map((r, i) => {
      const name = canonicalSpeakerName(r.speaker);
      const id = r[`${side}_audio_id`];
      const c = clipOf(id);
      const kept = !!keptIds.get(r.id)[`${side}_audio_id`];
      const alts = new Map(other.get(`${side}|${r.id}`) || []);
      const text = r[`${side}_text`] || '';
      // a slot holding a RETIRED (xAI) clip is, for pricing, a hole: any real recording of the same words in the
      // language, in a voice that is not retired, is a reuse candidate (the library is library-first, so it is free)
      if (retired.size && (!c || isRetired(c.voice_id)) && !alts.size) {
        for (const x of clipsInLanguage(library, { language: langs[side], text })) {
          if (clipRefusal(x, langs[side], text) || isRetired(x.voice_id) || !x.voice_id) continue;
          alts.set(bareVoiceId(x.voice_id), x.voice_id);
        }
      }
      return { i, row: r, name, scene: r.scene_number, chars: String(text).length, text, kept,
        linked: c && c.voice_id ? bareVoiceId(c.voice_id) : null, linkedFull: c ? c.voice_id : null, alts };
    });
    // groups: a named character pod-wide; an unnamed one per scene
    const groups = new Map();
    for (const s of slots) {
      if (!s.name) continue;
      const key = named.has(s.name) ? s.name : `${s.name}|${s.scene}`;
      if (!groups.has(key)) groups.set(key, { key, name: s.name, scene: named.has(s.name) ? null : s.scene, slots: [] });
      groups.get(key).slots.push(s);
    }
    const edges = side === 'target' ? exchangeEdges({ rows, speakers: castAfter, track: 'target' }).filter((e) => !e.nonExchange) : [];
    const decided = new Map(); // group key → bare voice
    const voiceFor = (name, scene) => decided.get(named.has(name) ? name : `${name}|${scene}`)
      || (castVoice(name, side) ? bareVoiceId(castVoice(name, side)) : null);
    const ordered = [...groups.values()].sort((a, b) => (named.has(b.name) - named.has(a.name)) || (a.slots[0].i - b.slots[0].i));
    for (const g of ordered) {
      out.groups++;
      const cv0 = castVoice(g.name, side) ? bareVoiceId(castVoice(g.name, side)) : null;
      const cv = cv0 && !isRetired(castVoice(g.name, side)) ? cv0 : null;
      const full = new Map();
      if (cv) full.set(cv, castVoice(g.name, side));
      const gender = genderOf(g.name);
      const genderOk = (v) => { const gs = voiceGenders(v); return !gender || (gs && gs.size === 1 && gs.has(gender)); };
      for (const s of g.slots) {
        if (s.linked && !isRetired(s.linkedFull)) full.set(s.linked, s.linkedFull);
        for (const [b, f] of s.alts) {
          if (isRetired(f)) continue;
          if (named.has(g.name) || genderOk(b)) full.set(b, f);
          else out.blockedByGender++;
        }
      }
      // a voice an exchange partner speaks in this scene (target side) is not a candidate for an unnamed character
      const partnerVoices = new Set();
      if (!named.has(g.name)) for (const e of edges) {
        if (e.scene !== g.scene) continue;
        if (e.a === g.name) { const v = voiceFor(e.b, g.scene); if (v) partnerVoices.add(v); }
        if (e.b === g.name) { const v = voiceFor(e.a, g.scene); if (v) partnerVoices.add(v); }
      }
      let cands = [...full.keys()].filter((v) => named.has(g.name) || !partnerVoices.has(v));
      if (!cands.length) cands = cv ? [cv] : [...full.keys()].slice(0, 1);
      // nothing left once xAI is out: recast — a new voice, unique to this group, every line a render
      if (!cands.length && retired.size) cands = [`${RECAST}${side}:${g.key}`];
      const has = (s, v) => s.linked === v || (s.alts.has(v) && !isRetired(s.alts.get(v)) && (named.has(g.name) || genderOk(v)));
      const cost = (v) => g.slots.reduce((n, s) => n + (has(s, v) ? 0 : s.chars), 0);
      let best = null;
      for (const v of cands) {
        const c = cost(v);
        const linkedN = g.slots.filter((s) => s.linked === v).length;
        if (!best || c < best.c || (c === best.c && ((v === cv) > (best.v === cv) || ((v === cv) === (best.v === cv) && linkedN > best.n)))) best = { v, c, n: linkedN };
      }
      const V = best ? best.v : cv;
      decided.set(g.key, V);
      const recastHere = String(V || '').startsWith(RECAST);
      out.voices.push({ side, name: g.name, scene: g.scene, voice: recastHere ? null : (full.get(V) || V),
        provider: provider(full.get(V) || V), recast: recastHere, gender, castVoice: castVoice(g.name, side) || null,
        lines: g.slots.length });
      if (recastHere) {
        const chars = g.slots.reduce((n, s) => n + s.chars, 0);
        out.recast.push({ side, name: g.name, scene: g.scene, from: castVoice(g.name, side) || g.slots.map((s) => s.linkedFull).find(Boolean) || null,
          gender, provider: recastProvider(side), lines: g.slots.length, chars });
        out.recastChars += chars;
      }
      if (named.has(g.name) && cv && V !== cv) out.namedVoiceDiffersFromCast.push({ side, name: g.name, cast: cv, chosen: V });
      for (const s of g.slots) {
        if (s.kept && s.linked === V) { out.voicedOk++; continue; }
        if (has(s, V)) {
          if (V === cv) out.reusable++;
          else { out.reusableOtherVoice++; out.otherVoiceReuse.push({ side, id: s.row.id, speaker: s.name, scene: s.scene, voice: full.get(V) || V, cast: cv }); }
          continue;
        }
        const reason = recastHere ? 'xai retired: character recast'
          : s.linked || s.alts.size ? (named.has(g.name) ? 'named: exists only in another voice' : 'unnamed: exists only in a voice the scene cannot use') : 'no recording in the language';
        const vFull = recastHere ? V : (full.get(V) || V);
        const prov = provider(vFull);
        out.render++; out.renderChars += s.chars;
        out.byReason[reason] = (out.byReason[reason] || 0) + s.chars;
        out.byProvider[prov] = (out.byProvider[prov] || 0) + s.chars;
        out.renders.push({ side, id: s.row.id, speaker: s.name, scene: s.scene, voice: vFull, provider: prov, chars: s.chars, reason, text: s.text,
          ...(s.linked && s.linked !== V ? { linkedVoice: s.linkedFull } : {}), ...(s.alts.size ? { otherVoices: [...s.alts.values()] } : {}) });
      }
    }
  }
  return out;
}

async function main() {
  const arg = (n) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : null; };
  const course = arg('course');
  if (!course || !course.includes('_for_')) throw new Error('--course=<target>_for_<known> is required');
  const stagedSlug = arg('staged') || 'pod-1-231';
  const tSpec = arg('target-from'), kSpec = arg('known-from');
  if (!tSpec || !kSpec) throw new Error('name --target-from and --known-from (the same sources link-pod-from-siblings would use)');
  const named = new Set((arg('named') || DEFAULT_NAMED.join(',')).split(',').map((s) => s.trim()).filter(Boolean));
  const retireArg = process.argv.find((x) => x.startsWith('--retire='));
  const retired = new Set((retireArg ? retireArg.slice(9) : 'xai').split(',').map((s) => s.trim()).filter(Boolean));
  const [tLang, kLang] = course.split('_for_');
  const fs = require('fs');
  const db = require('../../services/shared/agent-db.cjs');
  const { evidencePath } = require('../lib/evidence-path.cjs');
  const LIB_COLS = 'id::text AS id, course_code, role, language, voice_id, text, s3_key, origin, created_at';
  const pg = await db.connect();
  let staged, sources, clips, library = [], link;
  try {
    staged = await loadPod(pg, `${course}:${stagedSlug}`);
    sources = {};
    for (const [side, spec] of [['target', tSpec], ['known', kSpec]]) {
      const s = parseSource(spec);
      sources[side] = { ...(await loadPod(pg, s.podId)), side: s.side };
    }
    const ids = [...staged.rows, ...sources.target.rows, ...sources.known.rows].flatMap((r) => [r.target_audio_id, r.known_audio_id]).filter(Boolean);
    clips = await db.clipMap(pg, ids, { cols: LIB_COLS });
    const input = { staged, sources, langs: { target: tLang, known: kLang }, clips };
    link = buildLinkPlan(input);
    if (link.holes.length) { library = await loadLibrary(pg, link.holes); link = buildLinkPlan({ ...input, library }); }
    if (retired.size) { // every slot left holding a retired voice's clip (or nothing) is looked up in the library too
      const provider0 = providerResolver([staged.speakers, sources.target.speakers, sources.known.speakers, link.plan.speakers.after]);
      const after = new Map(link.plan.rows.map((r) => [r.id, r.after]));
      const want = [];
      for (const r of staged.rows) for (const side of SIDES) {
        const id = (after.get(r.id) || {})[`${side}_audio_id`] || r[`${side}_audio_id`];
        const c = id ? clips.get(id) : null;
        if (!c || retired.has(provider0(c.voice_id))) want.push({ text: r[`${side}_text`], language: side === 'target' ? tLang : kLang });
      }
      const extra = await loadLibrary(pg, want);
      const seen = new Set(library.map((c) => c.id));
      library = library.concat(extra.filter((c) => !seen.has(c.id)));
    }
  } finally { await pg.end(); }
  const res = costUnderSceneRule({ link, staged, clips, library, named, retired, langs: { target: tLang, known: kLang },
    castBlocks: [staged.speakers, sources.target.speakers, sources.known.speakers, link.plan.speakers.after] });
  const oldRule = { renderLines: link.holes.length, renderChars: link.holes.reduce((n, h) => n + h.chars, 0), otherVoice: link.inLanguage.length };
  const dir = evidencePath(`docs/pods/pod1-scene-cast-cost${retired.size ? `-retire-${[...retired].join('-')}` : ''}-${new Date().toISOString().slice(0, 10)}`);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${course}.json`);
  fs.writeFileSync(file, JSON.stringify({ course, pod: staged.podId, named: [...named], retired: [...retired], sources: { target: tSpec, known: kSpec }, oldRule, ...res }, null, 1));
  const prov = Object.entries(res.byProvider).map(([p, n]) => `${p} ${n}`).join(' · ') || '—';
  console.log(`${course}: ok ${res.voicedOk} · reusable ${res.reusable} (+${res.reusableOtherVoice} other-voice, unnamed) · render ${res.render} lines ${res.renderChars} chars [${prov}] · recast ${res.recast.length} groups ${res.recastChars} chars · old rule ${oldRule.renderLines} lines ${oldRule.renderChars} chars + ${oldRule.otherVoice} other-voice · ${file}`);
}

module.exports = { costUnderSceneRule, DEFAULT_NAMED };

if (require.main === module) main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
