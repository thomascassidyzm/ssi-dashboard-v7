#!/usr/bin/env node
'use strict';
// node tools/audio/take-capture-record.cjs --who <recorded_by substring> [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--rows | --json]
//
// READ-ONLY (cs #969). What each human take was captured WITH, from the take's own stored record:
// recording_provenance.recording_device, which the booth writes per take (src/views/RecordistRoom.vue
// micLabel()) as "<mic label> · capture:<phone|pro> · got:ec<0|1>ns<0|1>agc<0|1>@<kHz>k", and the
// upload path writes as "<mic label> · <user agent>". The "got:" part is the browser's own
// getSettings() answer — what the track actually ran with, not what was asked for.
//
// WHY IT EXISTS. #916 had to argue Aran's 1 Dec noise from the audio alone ("same mic, noisier room")
// because no route exposed this field and hand-written queries are barred. One call settles
// "did the mic, the profile or the browser processing change between the good and the bad session".
//
// WHAT IT CANNOT SEE: the OS/hardware input gain. Browsers expose no input-gain reading at all, so a
// gain change shows only in the raw bytes (raw/{uuid} in S3, via quality_notes.raw_s3_key).
//
// Default output groups takes by UTC day x capture record; --rows prints one line per take.
// Seq-scans recording_provenance (PK only, a few tens of thousands of rows) under the agent-db 5 s cap.
const { connect } = require('../../services/shared/agent-db.cjs');

/** Split a recording_device string into its parts. Pure; unknown shapes come back as { mic: raw }. */
function parseDevice(device) {
  if (!device) return { mic: null, profile: null, got: null, ua: null };
  const parts = String(device).split(' · ');
  const out = { mic: null, profile: null, got: null, ua: null };
  for (const p of parts) {
    const prof = p.match(/^capture:(\w+)$/);
    const got = p.match(/^got:ec(\d)ns(\d)agc(\d)@(\d+)k$/);
    if (prof) out.profile = prof[1];
    else if (got) out.got = { ec: +got[1], ns: +got[2], agc: +got[3], kHz: +got[4] };
    else if (/Mozilla\//.test(p)) out.ua = p;
    else if (out.mic === null) out.mic = p;
  }
  return out;
}

function gotLabel(g) {
  return g ? `ec${g.ec} ns${g.ns} agc${g.agc} @${g.kHz}k` : 'no settings recorded';
}

function uaShort(ua) {
  if (!ua) return null;
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'other';
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'other';
  return `${os}/${br}`;
}

function notes(q) {
  try { return JSON.parse(q || 'null') || {}; } catch { return {}; }
}

// Batch rebuilds need the exact capture string and immutable keys, not a session-wide device guess.
// This is an export of the selected connection (which may be the nightly copy), not a live check.
function captureRecords(rows) {
  return rows.map(r => {
    const n = notes(r.quality_notes);
    return { audioUuid: r.audio_uuid, recordedAt: r.recorded_at, recordingDevice: r.recording_device || null,
      voiceId: n.voice_id || null, courseCode: n.course_code || null, masteredKey: n.s3_key || null,
      rawKey: n.raw_s3_key || null, cadence: n.cadence || null };
  });
}

/** Group rows by UTC day + capture record. Pure. */
function summarise(rows) {
  const groups = new Map();
  for (const r of rows) {
    const d = parseDevice(r.recording_device);
    const day = new Date(r.recorded_at).toISOString().slice(0, 10);
    const n = notes(r.quality_notes);
    const key = [day, d.mic, d.profile, gotLabel(d.got), uaShort(d.ua)].join('|');
    const g = groups.get(key) || { day, mic: d.mic, profile: d.profile, got: gotLabel(d.got), ua: uaShort(d.ua), takes: 0, first: r.recorded_at, last: r.recorded_at, voices: new Set(), raw: 0 };
    g.takes += 1;
    if (r.recorded_at < g.first) g.first = r.recorded_at;
    if (r.recorded_at > g.last) g.last = r.recorded_at;
    if (n.voice_id) g.voices.add(n.voice_id);
    if (n.raw_s3_key) g.raw += 1;
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({ ...g, voices: [...g.voices] })).sort((a, b) => (a.first < b.first ? -1 : 1));
}

function arg(name, dflt = null) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : dflt;
}

async function main() {
  const who = arg('--who');
  if (!who) throw new Error('usage: --who <recorded_by substring> [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--rows]');
  const from = arg('--from', '2026-01-01');
  const to = arg('--to', '2100-01-01');
  const pg = await connect();
  try {
    const { rows } = await pg.query(
      `SELECT audio_uuid, recorded_by, recorded_at, recording_device, quality_notes
         FROM recording_provenance
        WHERE recorded_by ILIKE $1 AND recorded_at >= $2::timestamptz AND recorded_at < $3::timestamptz
        ORDER BY recorded_at`,
      [`%${who}%`, from, to],
    );
    if (process.argv.includes('--json')) {
      console.log(JSON.stringify({ source: 'recording_provenance', exportedAt: new Date().toISOString(),
        who, from, to, records: captureRecords(rows) }, null, 2));
      return;
    }
    if (process.argv.includes('--rows')) {
      for (const r of rows) {
        const d = parseDevice(r.recording_device);
        const n = notes(r.quality_notes);
        console.log([new Date(r.recorded_at).toISOString(), r.audio_uuid, d.mic, d.profile, gotLabel(d.got), uaShort(d.ua), n.voice_id || '', n.raw_s3_key || ''].join('\t'));
      }
      return;
    }
    console.log(`${rows.length} takes for "${who}" ${from}..${to}`);
    for (const g of summarise(rows)) {
      console.log(`${g.day}  ${String(g.takes).padStart(4)} takes  ${g.first.toISOString().slice(11, 16)}-${g.last.toISOString().slice(11, 16)}Z  mic=${g.mic || '?'}  profile=${g.profile || '?'}  got=${g.got}  ${g.ua || ''}  raw=${g.raw}/${g.takes}  voices=${g.voices.join(',')}`);
    }
  } finally { await pg.end(); }
}

module.exports = { parseDevice, summarise, uaShort, captureRecords };
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
