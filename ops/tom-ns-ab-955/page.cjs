#!/usr/bin/env node
'use strict';
// Build a clip-page SPEC, not a bespoke player. Publishing is the estate's unchanged clip-page.cjs.
const fs = require('node:fs');
const path = require('node:path');
const n = x => x.toFixed(1);
function makeSpec(m) {
  const missing = m.rounds.flatMap(r => r.sentences.filter(s => !s.audioId).map(s => `- Round ${r.round}, ${s.id.split(':').at(-1)}: ${s.text}`));
  const summary = [];
  for (const r of m.rounds) for (const [v, name] of [['raw', 'Raw'], ['processed', 'Current master'], ['enhanced', 'Enhanced']]) {
    const mm = m.clips.filter(c => c.round === r.round).map(c => c.variants[v]);
    if (!mm.length) continue;
    const range = vals => `${n(Math.min(...vals))} to ${n(Math.max(...vals))}`;
    const avg = vals => n(vals.reduce((a, b) => a + b, 0) / vals.length);
    summary.push(`| ${r.round} | ${name} (${mm.length}) | ${range(mm.map(x => x.original.lufs))} | ${range(mm.map(x => x.listen.lufs))} | ${n(Math.max(...mm.map(x => x.listen.truePeakDb)))} | ${avg(mm.map(x => x.listen.contrastDb))} |`);
  }
  const intro = [
    'Compare **raw / current master / enhanced** for each sentence below. Start with the same sentence to judge the processing; then compare the rounds to judge the overall recording sound. Enhancement is a candidate for your ear, not a selected replacement.',
    `**Identity checked ${m.checkedAt}.** ${m.rounds.map(r => `Round ${r.round}: ${r.sentences.filter(s => s.audioId).length}/10 stored takes`).join('; ')}. These are the exact round-2 and round-3 pod sentence IDs. No round-1 takes have been substituted. Round 2 was genuinely recorded after the earlier 13:08 UTC missing-takes check.`,
    '**Microphone provenance GAP:** round 2 was intended for NEOM; round 3 was intended for the Mac built-in with NEOM unplugged. ' + m.captureGap + ' The #946 check established requested NS on, EC off and AGC off for pro capture, not what these tracks actually applied. Capture-processing differences therefore remain unknown.',
    '**Different sentences and different performances:** this is not a controlled same-utterance microphone A/B. It can guide a preference, but cannot isolate microphone quality. A decisive hardware test needs the same words, position and room, plus verified applied capture settings.',
    `**Matched listening:** all players target ${n(m.targetLufs)} LUFS, within 0.2 LU, with true peaks at or below −1.5 dBTP. One quieter common target protects the most transient raw; playback uses only a constant gain, never dynamic loudness normalisation. Keep your volume fixed. Raw players are level-matched MP3 audition copies of the untouched browser originals; they retain their lead-in/tail and any browser processing. Masters retain Popty's trimming. The unmodified raw files and their SHA-256 hashes are preserved separately.`,
    '**Offline enhancement:** 80 Hz high-pass → gentle FFT de-hiss (8 dB maximum reduction) → gain-only working level towards −23 LUFS with 6 dB peak headroom → +1.5 dB low shelf at 180 Hz → +1.5 dB presence at 3.8 kHz, one-octave width → gentle de-esser (intensity 0.15, maximum 0.25, normalised frequency 0.5) → soft-knee 1.6:1 compression at −24 dBFS, 15 ms attack / 120 ms release, no makeup → existing local Popty mastering → common playback gain. The de-esser frequency is the FFmpeg normalised parameter, not 0.5 kHz.',
    'This reuses the Catrin rescue’s FFT denoiser and guarded 0.02–0.35 s noise profile: learn only if every 50 ms lead-in frame stays at or below −45 dBFS; otherwise use tracking only. Reduction is restrained to 8 dB rather than Catrin’s 24 dB. Her corrective EQ was specific to her recordings and is not copied onto Tom. [Earlier audition](https://watson-1.tail4968cb.ts.net/d/9fd5ee52); [chosen Catrin result](https://watson-1.tail4968cb.ts.net/d/bea7217c). No rescue was repeated.',
    '**Measurements:** LUFS and true peak are measured from the actual encoded files. Contrast is the mean RMS of the loudest 30% minus the quietest 10% of 50 ms frames, following the prior rescue measurement. It is a speech/quiet proxy, not a calibrated signal-to-noise ratio: pauses, breaths and trimming affect it. Larger contrast alone does not establish a better voice.',
    '| Round | Version (takes) | Before playback gain, LUFS range | Player LUFS range | Highest player dBTP | Mean contrast dB |\n|---|---|---:|---:|---:|---:|\n' + summary.join('\n'),
    missing.length ? '**Missing takes — no substitute audio:**\n\n' + missing.join('\n') : '**Missing takes:** none at the snapshot above.',
    '**Selection:** listen for warmth without boom, consonants without sharpness, and quiet gaps without watery artefacts. A listening judgement remains unheard until Tom auditions it. No live capture code, mastering code, stored originals or learner audio has been changed.',
  ].join('\n\n');
  const clips = [];
  for (let line = 1; line <= 10; line++) for (const round of [2, 3]) {
    const c = m.clips.find(c => c.round === round && c.label.endsWith(`p${String(line).padStart(2, '0')}`));
    if (!c) continue;
    for (const [variant, title] of [['raw', 'Raw'], ['processed', 'Current master'], ['enhanced', 'Enhanced']]) {
      const v = c.variants[variant];
      clips.push({ file: v.listenFile, label: `Round ${round}, line ${line} — ${title} — “${c.text}” · ${n(v.listen.lufs)} LUFS · ${n(v.listen.truePeakDb)} dBTP · quiet ${n(v.listen.quietDb)} dBFS · contrast ${n(v.listen.contrastDb)} dB · ${n(v.listen.seconds)} s` });
    }
  }
  return { title: `Tom round 2 and round 3 offline voice audition${missing.length ? ' — partial' : ''}`, intro, clips };
}
if (require.main === module) {
  const file = process.argv[2];
  const spec = makeSpec(JSON.parse(fs.readFileSync(file, 'utf8')));
  fs.writeFileSync(path.join(path.dirname(file), 'page-spec.json'), JSON.stringify(spec, null, 2) + '\n');
  console.log(`${spec.clips.length} players prepared`);
}
module.exports = { makeSpec };
