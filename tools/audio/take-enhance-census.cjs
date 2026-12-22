#!/usr/bin/env node
'use strict';
// node tools/audio/take-enhance-census.cjs --voices human_dan_cym_s,human_eleri_cym_s [--rows]
//
// READ-ONLY (cs #621, Tom 2026-12-22: "Have we definitely put all of Dan's and Eleri's recordings through
// the Resemble mastering process?"). For every human clip in these voices, what the take's OWN stored
// record says about enhancement: recording_provenance.quality_notes.enhance, written by the upload path at
// mastering time. The nightly queue (batch.json) cannot answer this: it lists what is left to visit, and a
// clip enhanced at upload sits there as "pending".
//
// Clip -> take is by the uuid inside course_audio.s3_key (mastered/<UUID>.mp3), i.e. the bytes served now,
// not the row's id, which survives an in-place revision.
//
// Run it on the nightly copy, not the live DB. Default prints counts by course, dialogue use, voice,
// recording day and verdict; --rows prints one line per clip.
const VERDICTS = {
  ENHANCED: 'enhanced', // applied: true — the served bytes came out of Resemble
  KEPT_PLAIN: 'tried-kept-plain', // it ran, but came out quieter than allowed, so the plain master is served
  FAILED: 'failed-plain', // enhancement was asked for and did not run (e.g. not installed): plain master served
  NEVER: 'never-tried', // a take record with no enhancement entry at all
  UNKNOWN: 'no-take-record', // no provenance row, or an unreadable one, for the served file
};

function parseNotes(q) {
  if (q && typeof q === 'object') return q;
  try { return JSON.parse(q || 'null'); } catch { return null; }
}

/** Pure: a take's stored notes -> one of VERDICTS, with the recorded reason. */
function verdict(notes) {
  if (!notes) return { verdict: VERDICTS.UNKNOWN, reason: null };
  const e = notes.enhance;
  if (!e) return { verdict: VERDICTS.NEVER, reason: null };
  if (e.applied === true) return { verdict: VERDICTS.ENHANCED, reason: e.reason || null };
  if (e.error) return { verdict: VERDICTS.FAILED, reason: String(e.error).replace(/\s+/g, ' ').slice(0, 120) };
  if (e.reason === 'quieter-at-safe-peak-cap') return { verdict: VERDICTS.KEPT_PLAIN, reason: e.reason };
  return { verdict: VERDICTS.FAILED, reason: e.reason || 'not applied, no reason recorded' };
}

/** The take uuid inside a served key, or null when the key is not a booth master. Pure. */
function takeUuid(s3Key) {
  const m = /^mastered\/([0-9a-f-]{36})\.mp3$/i.exec(s3Key || '');
  return m ? m[1] : null;
}

/** Group classified clips. Pure. */
function summarise(clips) {
  const groups = new Map();
  for (const c of clips) {
    const key = [c.course, c.dialogue ? 'dialogue' : 'course', c.voice, c.day || 'no-date', c.verdict, c.reason || ''].join('\t');
    groups.set(key, (groups.get(key) || 0) + 1);
  }
  return [...groups].map(([key, n]) => `${key}\t${n}`).sort();
}

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : null;
}

const PAGE = 1000;

async function main() {
  const voices = String(arg('--voices') || '').split(',').filter(Boolean);
  if (!voices.length || voices.some((v) => !/^human_[a-z0-9_]+$/.test(v))) throw new Error('usage: --voices human_x[,human_y] [--rows]');
  const { connect } = require('../../services/shared/agent-db.cjs');
  const pg = await connect();
  try {
    const { rows: clips } = await pg.query(
      `SELECT id, course_code, voice_id, role, text, s3_key, audio_revision
         FROM course_audio WHERE voice_id = ANY($1::text[]) AND origin = 'human'`, [voices]);
    const { rows: used } = await pg.query(
      `SELECT DISTINCT u.clip FROM listening_pod_sentences s
        CROSS JOIN LATERAL unnest(ARRAY[s.target_audio_id, s.known_audio_id, s.explainer_audio_id, s.note_audio_id]
          || coalesce(s.sentence_audio_ids, '{}') || coalesce(s.sentence_known_audio_ids, '{}')
          || coalesce(s.takeg_audio_ids, '{}')) AS u(clip) WHERE u.clip IS NOT NULL`);
    const inDialogue = new Set(used.map((r) => r.clip));
    const uuids = [...new Set(clips.map((c) => takeUuid(c.s3_key)).filter(Boolean).flatMap((u) => [u, u.toLowerCase(), u.toUpperCase()]))];
    const takes = new Map();
    for (let i = 0; i < uuids.length; i += PAGE) {
      const { rows } = await pg.query(
        'SELECT audio_uuid, recorded_at, quality_notes FROM recording_provenance WHERE audio_uuid = ANY($1::text[])', [uuids.slice(i, i + PAGE)]);
      for (const r of rows) takes.set(r.audio_uuid.toLowerCase(), r);
    }
    const out = clips.map((c) => {
      const uuid = takeUuid(c.s3_key);
      const take = uuid && takes.get(uuid.toLowerCase());
      const notes = take ? parseNotes(take.quality_notes) : null;
      return { id: c.id, course: c.course_code, voice: c.voice_id, role: c.role, dialogue: inDialogue.has(c.id),
        revision: c.audio_revision, text: c.text, s3Key: c.s3_key, rawKey: notes?.raw_s3_key || null,
        mode: notes?.mode || null, day: take ? new Date(take.recorded_at).toISOString().slice(0, 10) : null, ...verdict(notes) };
    });
    if (process.argv.includes('--rows')) {
      console.log(['id', 'course', 'voice', 'role', 'dialogue', 'revision', 'day', 'verdict', 'reason', 'mode', 's3Key', 'rawKey', 'text'].join('\t'));
      for (const c of out) console.log([c.id, c.course, c.voice, c.role, c.dialogue ? 1 : 0, c.revision, c.day || '', c.verdict, c.reason || '', c.mode || '', c.s3Key, c.rawKey || '', String(c.text).replace(/\s+/g, ' ')].join('\t'));
      return;
    }
    console.log(['course', 'use', 'voice', 'recorded', 'verdict', 'reason', 'clips'].join('\t'));
    for (const line of summarise(out)) console.log(line);
  } finally { await pg.end(); }
}

module.exports = { VERDICTS, verdict, takeUuid, summarise };
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
