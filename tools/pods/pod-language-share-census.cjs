#!/usr/bin/env node
'use strict';
/**
 * pod-language-share-census.cjs — READ-ONLY. Do the Pod 1 pods share ONE recording set per language? (cs #389·AN, 1 Dec)
 *
 * Tom, 2026-12-01 17:39Z (via his Watson), verbatim: "basically Pods are per language, not per course, so all English
 * lines should be the same - whatever the course (unless they reference the target language by name of course)".
 * So a language's Pod 1 lines are ONE set: one cast, the same clips, in every course that has that language on either
 * side. This census measures how far the estate is from that, for EVERY language, and what live pods already do in
 * the scenes a two-voice cast cannot keep clean.
 *
 * For each pod on a Pod 1 slug (pod-1 live, pod-1-231 staged) it reads every line and the voice of the clip that
 * line SERVES (course_audio.voice_id of target_audio_id / known_audio_id — never a transcript). Per language:
 *   - the SHARED SET: for each line text (normalizeForAudio) on that language's side, the clip most live pod-1 pods
 *     serve for it ("majority clip"), and its voice;
 *   - per course, per side in that language: lines, linked, on the majority clip, on another clip in the SAME voice,
 *     on a clip in ANOTHER voice, silent; plus the cast voices the pod names for that side.
 *   - per pod: who speaks each role in the scenes listed in --scenes (default 8,9: Bar Customer 2 opposite the
 *     Bartender, Diner 2 opposite the Waiter), side by side, with each served voice's sex.
 * Writes JSON under ~/ssi-evidence and prints a summary. Nothing is written to the database.
 *
 *   node tools/pods/pod-language-share-census.cjs [--scenes=8,9] [--slugs=pod-1,pod-1-231]
 */
const fs = require('fs');
const path = require('path');
const { canonicalSpeakerName } = require('../pod-voice-colour-n.cjs');
const { normalizeForAudio } = require('../../services/shared/text-normalize.cjs');
const { NON_EXCHANGE } = require('./pod-exchange-graph.cjs');

const SIDES = ['target', 'known'];
const langOf = (course, side) => { const [t, k] = String(course).split('_for_'); return (side === 'target' ? t : k || '').split('_')[0]; };
const vkey = (v) => String(v || '').replace(/^(xai_|azure_)/, '').replace(/^(xai_|azure_|cartesia_|elevenlabs_|google_)/, '');
const textKey = (t) => normalizeForAudio(String(t || ''));

/** PURE. The whole census from rows already read. */
function census({ pods, rowsByPod, clips, voiceSex, scenes }) {
  const voiceOf = (id) => { const c = id ? clips.get(String(id)) : null; return c && c.voice_id ? vkey(c.voice_id) : null; };
  // language → textKey → Map clipId → count of LIVE pod-1 pods serving it
  const votes = new Map();
  for (const p of pods) {
    if (p.slug !== 'pod-1') continue;
    for (const s of SIDES) {
      const L = langOf(p.course_code, s);
      if (!votes.has(L)) votes.set(L, new Map());
      const m = votes.get(L);
      for (const r of rowsByPod.get(p.id) || []) {
        const id = r[`${s}_audio_id`], k = textKey(r[`${s}_text`]);
        if (!id || !k) continue;
        if (!m.has(k)) m.set(k, new Map());
        m.get(k).set(String(id), (m.get(k).get(String(id)) || 0) + 1);
      }
    }
  }
  const majority = new Map(); // L|textKey → {clip, voice, pods, clipsSeen}
  for (const [L, m] of votes) for (const [k, cm] of m) {
    const [clip, n] = [...cm.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    majority.set(`${L}|${k}`, { clip, voice: voiceOf(clip), pods: n, clipsSeen: cm.size });
  }

  const perPod = [];
  for (const p of pods) {
    const rows = rowsByPod.get(p.id) || [];
    const sides = {};
    for (const s of SIDES) {
      const L = langOf(p.course_code, s);
      const c = { language: L, lines: rows.length, linked: 0, onShared: 0, otherClipSameVoice: 0, otherVoice: 0, silent: 0, noSharedYet: 0, servedVoices: {}, castVoices: [] };
      for (const r of rows) {
        const id = r[`${s}_audio_id`], k = textKey(r[`${s}_text`]);
        const v = voiceOf(id);
        if (v) c.servedVoices[v] = (c.servedVoices[v] || 0) + 1;
        const maj = majority.get(`${L}|${k}`);
        if (!id) { c.silent++; continue; }
        c.linked++;
        if (!maj) { c.noSharedYet++; continue; }
        if (maj.clip === String(id)) c.onShared++;
        else if (maj.voice && maj.voice === v) c.otherClipSameVoice++;
        else c.otherVoice++;
      }
      c.castVoices = [...new Set(Object.values(p.speakers || {}).map((e) => e && e[s] && e[s].voice_id ? vkey(e[s].voice_id) : null).filter(Boolean))];
      sides[s] = c;
    }
    const roles = {};
    for (const r of rows) {
      if (!scenes.includes(Number(r.scene_number))) continue;
      const key = `${r.scene_number}|${canonicalSpeakerName(r.speaker)}`;
      if (!roles[key]) roles[key] = { scene: r.scene_number, role: canonicalSpeakerName(r.speaker), lines: 0, target: {}, known: {}, cast: {} };
      const o = roles[key];
      o.lines++;
      for (const s of SIDES) {
        const v = voiceOf(r[`${s}_audio_id`]) || 'silent';
        o[s][v] = (o[s][v] || 0) + 1;
        const e = (p.speakers || {})[canonicalSpeakerName(r.speaker)];
        o.cast[s] = e && e[s] && e[s].voice_id ? vkey(e[s].voice_id) : null;
        if (e && e.gender) o.cast.gender = e.gender;
      }
    }
    for (const o of Object.values(roles)) for (const s of SIDES) {
      o[`${s}Sex`] = Object.keys(o[s]).filter((v) => v !== 'silent').map((v) => voiceSex(v) || '?');
    }
    // what the pod SHIPS: same-voice exchanges by served clip voice, per side, under the gate's own exchange rule
    const shipped = {};
    for (const s of SIDES) {
      const list = [];
      for (let i = 1; i < rows.length; i++) {
        const a = rows[i - 1], b = rows[i];
        if (a.scene_number !== b.scene_number) continue;
        const la = canonicalSpeakerName(a.speaker), lb = canonicalSpeakerName(b.speaker);
        if (!la || !lb || la === lb) continue;
        if (NON_EXCHANGE.has(`${a.scene_number}:${a.sentence_number}->${b.scene_number}:${b.sentence_number}`)) continue;
        const va = voiceOf(a[`${s}_audio_id`]), vb = voiceOf(b[`${s}_audio_id`]);
        if (va && va === vb) list.push({ scene: a.scene_number, at: `${a.sentence_number}->${b.sentence_number}`, a: la, b: lb, voice: va });
      }
      shipped[s] = list;
    }
    perPod.push({ pod: p.id, course: p.course_code, slug: p.slug, rows: rows.length, sides, roles: Object.values(roles), shippedSameVoice: shipped });
  }

  // per language: how many distinct clips the live pods use per line (1 = one shared set)
  const languages = [];
  for (const [L, m] of votes) {
    let lines = 0, oneClip = 0, multi = 0;
    for (const cm of m.values()) { lines++; if (cm.size === 1) oneClip++; else multi++; }
    languages.push({ language: L, lineTexts: lines, oneClipEverywhere: oneClip, severalClips: multi,
      livePods: pods.filter((p) => p.slug === 'pod-1' && SIDES.some((s) => langOf(p.course_code, s) === L)).length });
  }
  languages.sort((a, b) => b.livePods - a.livePods || a.language.localeCompare(b.language));
  return { languages, perPod, majority };
}

async function main() {
  const arg = (n) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : null; };
  const scenes = (arg('scenes') || '8,9,17,21').split(',').map(Number);
  const slugs = (arg('slugs') || 'pod-1,pod-1-231').split(',');
  const db = require('../../services/shared/agent-db.cjs');
  const { evidencePath } = require('../lib/evidence-path.cjs');
  const { TOM_006, CHARLOTTE } = require('../../services/shared/resolve-voice.cjs');
  const pg = await db.connect();
  let pods, rows, clips, voicesTable;
  try {
    pods = (await pg.query(`SELECT id, course_code, slug, visibility, speakers FROM listening_pods WHERE slug = ANY($1::text[]) AND course_code NOT LIKE 'zzz%' ORDER BY course_code, slug`, [slugs])).rows;
    rows = (await pg.query(`SELECT id, pod_id, scene_number, sentence_number, global_order, speaker, target_text, known_text, target_audio_id::text AS target_audio_id, known_audio_id::text AS known_audio_id
      FROM listening_pod_sentences WHERE pod_id = ANY($1::text[]) ORDER BY pod_id, global_order`, [pods.map((p) => p.id)])).rows;
    const ids = [...new Set(rows.flatMap((r) => [r.target_audio_id, r.known_audio_id]).filter(Boolean))];
    clips = await db.clipMap(pg, ids, { cols: 'id::text AS id, voice_id' });
    const vids = [...new Set([...clips.values()].map((c) => vkey(c.voice_id)).filter(Boolean))];
    voicesTable = vids.length ? (await pg.query(`SELECT voice_id, display_name, gender FROM voices WHERE regexp_replace(voice_id, '^(xai_|azure_|cartesia_|elevenlabs_|google_)', '') = ANY($1::text[])`, [vids])).rows : [];
  } finally { await pg.end(); }
  const rowsByPod = new Map();
  for (const r of rows) { if (!rowsByPod.has(r.pod_id)) rowsByPod.set(r.pod_id, []); rowsByPod.get(r.pod_id).push(r); }
  const sex = new Map(voicesTable.filter((v) => v.gender === 'f' || v.gender === 'm').map((v) => [vkey(v.voice_id), v.gender]));
  sex.set(vkey(CHARLOTTE), 'f'); sex.set(vkey(TOM_006), 'm');
  // a voice the voices table cannot sex: the pod casts' own gender for it, by majority
  const castVotes = new Map();
  for (const p of pods) for (const e of Object.values(p.speakers || {})) for (const s of SIDES) {
    const v = e && e[s] && e[s].voice_id ? vkey(e[s].voice_id) : null;
    if (!v || !(e.gender === 'f' || e.gender === 'm')) continue;
    if (!castVotes.has(v)) castVotes.set(v, { f: 0, m: 0 });
    castVotes.get(v)[e.gender]++;
  }
  const voiceSex = (v) => sex.get(v) || (castVotes.has(v) ? (castVotes.get(v).f > castVotes.get(v).m ? 'f' : castVotes.get(v).m > castVotes.get(v).f ? 'm' : null) : null);
  const names = new Map(voicesTable.map((v) => [vkey(v.voice_id), v.display_name]));
  names.set(vkey(CHARLOTTE), 'Charlotte'); names.set(vkey(TOM_006), 'Tom-006');
  const res = census({ pods, rowsByPod, clips, voiceSex, scenes });
  const dir = evidencePath(`tools/pods/pod-language-share-census-${new Date().toISOString().slice(0, 10)}`);
  fs.mkdirSync(dir, { recursive: true });
  const out = { scenes, slugs, pods: pods.length, rows: rows.length, voiceNames: Object.fromEntries(names), voiceSexes: Object.fromEntries([...new Set([...clips.values()].map((c) => vkey(c.voice_id)))].map((v) => [v, voiceSex(v)])),
    languages: res.languages, perPod: res.perPod };
  fs.writeFileSync(path.join(dir, 'census.json'), JSON.stringify(out, null, 1));
  // the shared set itself, per language, for the planner: L|textKey → majority clip + voice
  fs.writeFileSync(path.join(dir, 'shared-set.json'), JSON.stringify(Object.fromEntries(res.majority), null, 0));
  for (const l of res.languages) console.log(`${l.language}\tlive pods ${l.livePods}\tline texts ${l.lineTexts}\tone clip everywhere ${l.oneClipEverywhere}\tseveral clips ${l.severalClips}`);
  console.log(`\n${pods.length} pods, ${rows.length} lines → ${dir}`);
}

module.exports = { census, textKey, langOf };

if (require.main === module) main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
