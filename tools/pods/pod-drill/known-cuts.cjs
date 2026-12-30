#!/usr/bin/env node
// Cut the KNOWN side of a turn to match target pieces already in place (cs #963; Tom 2026-12-29: "The splits MUST MUST MUST
// match in both languages"; his standing pod rules: the known side is cut from its full sentence to match the target order).
//   node tools/pods/pod-drill/known-cuts.cjs <course> [--host=https://staging.saysomethingin.app]
// Reads  ops/pod-drill/spans/known-cuts/<course>.plan.json
//   { "<SCnn-Snnn>": { target: [..], known: [..], tClip, kClip, tAt: [seconds], kAt: [seconds] } }
//   or, where each target piece already has a recording of its own (the turn's target_splits), tClips: [ids] in place of tAt;
//   and why: { "<piece index>": "reason" } for a piece over size.cjs's limit that cannot be shorter. A cut that only follows
//   the pauses already in the recording leaves pieces far too big (cs #963): such a turn is refused here, not cut.
//   kQuiet: the shortest silence (seconds) to accept on the known side of a line whose join holds a breath, read by eye first.
//   The pieces come in order on both sides, with roughly where the pause between each pair sits in each recording.
// Writes ops/pod-drill/spans/known-cuts/<course>.json  { "<row id>": [[target, known, tClip, kClip, tSpan, kSpan, {kFor}], ..] }
//   which pieces/wire-staging.cjs wires for any turn that has no recorded pieces.
// It renders nothing and touches no database: the clips are read from the app's audio route. Every cut is placed inside a
// MEASURED silence (-35 dB, 100 ms or more) within NEAR of where the plan says; no such silence on either side = the whole
// run is refused, nothing written. Measurement, not ear.
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { piecesJson } = require('./pieces/pieces-format.cjs');
const { turnFaults } = require('./pieces/splits-match.cjs');
const { sizeFaults } = require('./pieces/size.cjs');
const DIR = path.join(__dirname, '../../../ops/pod-drill/spans/known-cuts');
const NEAR = 0.15;
const CLEAR = 90, LEAD = 10; // the app stops a piece 80 ms before the next one starts, so the next starts at least that far into the silence

const course = process.argv[2];
const host = (process.argv.find((a) => a.startsWith('--host=')) || '--host=https://staging.saysomethingin.app').slice(7);
if (!course || course.startsWith('--')) { console.error('usage: known-cuts.cjs <course> [--host=<app origin>]'); process.exit(2); }
const tmp = fs.mkdtempSync(path.join(process.env.CS_SCRATCH || os.tmpdir(), 'known-cuts-'));

/** One clip's length and its silences inside the speech, in seconds. */
function measure(id, quiet = 0.1) {
  const f = path.join(tmp, `${id}.mp3`);
  if (!fs.existsSync(f)) execFileSync('curl', ['-sfL', '--max-time', '30', '--retry', '2', '-o', f, `${host}/api/audio/${id}`]);
  const length = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }));
  const log = spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-af', `silencedetect=noise=-35dB:d=${quiet}`, '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const at = (w) => [...log.matchAll(new RegExp(`silence_${w}: (-?[\\d.]+)`, 'g'))].map((m) => Number(m[1]));
  const ends = at('end');
  return { length, silences: at('start').map((s, i) => [s, ends[i] ?? length]) };
}

/** The pieces' spans in ms, or the reason a cut has no silence to sit in. */
function spans(id, at, quiet) {
  const { length, silences } = measure(id, quiet);
  const starts = [0];
  for (const want of at) {
    const s = silences.map((q) => [Math.abs((q[0] + q[1]) / 2 - want), q]).sort((a, b) => a[0] - b[0])[0];
    if (!s || s[0] > NEAR) return { why: `no silence near ${want}s in ${id}` };
    const [a, b] = s[1].map((x) => x * 1000);
    starts.push(Math.round(Math.max((a + b) / 2, Math.min(a + CLEAR, b - LEAD))));
  }
  const end = Math.round(length * 1000);
  if (starts.some((s, i) => i && s <= starts[i - 1])) return { why: `cuts out of order in ${id}` };
  return { spans: starts.map((s, i) => [s, starts[i + 1] ?? end]) };
}

const plan = JSON.parse(fs.readFileSync(path.join(DIR, `${course}.plan.json`), 'utf8'));
const turns = {}, red = [];
for (const [sid, p] of Object.entries(plan).sort(([a], [b]) => (a < b ? -1 : 1))) {
  const n = p.target.length;
  if (n < 2 || p.known.length !== n || (p.tClips ? p.tClips.length !== n : p.tAt.length !== n - 1) || p.kAt.length !== n - 1) { red.push(`${sid}: ${n} target pieces, ${p.known.length} known, ${(p.tClips || p.tAt).length} target clips or pauses ${p.kAt.length} known pauses`); continue; }
  const t = p.tClips ? { spans: p.tClips.map(() => null) } : spans(p.tClip, p.tAt), k = spans(p.kClip, p.kAt, p.kQuiet);
  if (t.why || k.why) { red.push(`${sid}: ${t.why || k.why}`); continue; }
  const pieces = p.target.map((x, i) => [x, p.known[i], p.tClips ? p.tClips[i] : p.tClip, p.kClip, t.spans[i], k.spans[i], { kFor: p.kClip }]);
  red.push(...turnFaults(pieces).map((f) => `${sid} ${f}`), ...sizeFaults(course, pieces, pieces.map((_, i) => (p.why || {})[i])).map((f) => `${sid} ${f}`));
  turns[`${course}:pod-1:${sid}`] = pieces;
}
fs.rmSync(tmp, { recursive: true, force: true });
if (red.length) { console.error(`REFUSED, nothing written:\n${red.join('\n')}`); process.exit(4); }
fs.writeFileSync(path.join(DIR, `${course}.json`), piecesJson({ course, note: 'GENERATED by tools/pods/pod-drill/known-cuts.cjs from the .plan.json beside it (cs #963).' }, turns));
console.log(`${course}: ${Object.keys(turns).length} turns cut to match in both languages`);
