'use strict';

// POST-TRIM RESEMBLE ENHANCE (cs #9·AP). Tom, 2026-12-04, on Dan's rebuilt clips (#2·AP): "much nicer …
// I propose only rebuilding the part of the clip we use rather than the whole of the raw audio".
//
// So the enhancer sees ONLY the phrase that processRecordingBuffer has already isolated (detectReadBounds +
// atrim), never the raw take. The chain becomes: trim -> enhance -> highpass/limiter -> phone warmth EQ (#974)
// -> capped house loudness (#967). Enhance sits BEFORE the warmth EQ because the EQ was approved by ear on the
// mastered sound; the enhancer re-synthesises the band the EQ shapes, so EQ-then-enhance would hand it a
// coloured input and undo the colour.
//
// POPTY_POST_TRIM_ENHANCE=on enables the runtime; each human voice has its own saved option.
// Every candidate is compared with the same take's plain master before it can replace it.
//
// Local CPU only: pinned managed install in tools/audio/resemble. No provider, not TTS.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const run = promisify(execFile);

// Exactly the #2·AP / #976·AO settings (ops/dan-resemble-2ap/manifest.json on cs/2-popty-redo-1-ap-publish-5-of-dan).
// Not tuned: tuning is Tom's ear call.
const ENHANCE_SETTINGS = Object.freeze({
  package: 'resemble-enhance',
  version: '0.0.1',
  checkpointSha256: 'f9d035f318de3e6d919bc70cf7ad7d32b4fe92ec5cbe0b30029a27f5db07d9d6',
  operation: 'enhance',
  device: 'cpu',
  threads: 8,
  lambd: 1,
  tau: 0.5,
  solver: 'midpoint',
  nfe: 64,
  seed: 0,
});

const { isEnabled } = require('./human-enhancement-options.cjs');
const { YIELD_PREFIX } = require('./enhancement-headroom.cjs');

const DEFAULT_BIN = path.join(os.homedir(), '.local', 'share', 'popty', 'resemble-enhance', '0.0.1-cpu-v1', 'bin', 'resemble-enhance');

function enhancerBin(env = process.env) {
  return env.RESEMBLE_ENHANCE_BIN || DEFAULT_BIN;
}

/** Pure: does this voice's take get the post-trim enhance in this process? */
function shouldEnhance(voiceId, env = process.env, recordingDevice) {
  return env.POPTY_POST_TRIM_ENHANCE === 'on' && isEnabled(String(voiceId || ''), recordingDevice);
}

// Every microphone is eligible. Minimal-phrase-set gaps are data and retain their processing.
function enhancerForTake({ voiceId, recordingDevice, readStyle = 'natural' }, env = process.env) {
  return shouldEnhance(voiceId, env, recordingDevice) && readStyle === 'natural' ? enhanceWav : null;
}

/** Preserve the original master if reconstruction cannot match its level under the human peak cap. */
function selectEnhancedMaster(plain, candidate, existingMasterLufs = null) {
  const plainLufs = plain.metadata.loudnessOutLufs;
  const referenceLufs = Number.isFinite(existingMasterLufs) && Number.isFinite(plainLufs)
    ? Math.max(existingMasterLufs, plainLufs) : plainLufs;
  const candidateLufs = candidate.metadata.loudnessOutLufs;
  const applied = candidate.metadata.processed && candidate.metadata.enhance?.applied === true;
  const measured = Number.isFinite(referenceLufs) && Number.isFinite(candidateLufs);
  const accepted = applied && measured && candidateLufs >= referenceLufs - 0.5;
  const chosen = accepted ? candidate : plain;
  return { ...chosen, metadata: { ...chosen.metadata, enhance: {
    ...candidate.metadata.enhance, applied: !!accepted,
    referenceLufs, plainLufs, candidateLufs,
    reason: accepted ? 'level-preserved' : !applied ? 'enhancer-unavailable-or-no-read' :
      !measured ? 'unmeasured-level' : 'quieter-at-safe-peak-cap',
  } } };
}

/** The CLI argv for one directory, from the pinned settings. Pure. */
function enhanceArgs(inDir, outDir, s = ENHANCE_SETTINGS) {
  return [inDir, outDir, '--device', s.device, '--lambd', String(s.lambd), '--tau', String(s.tau),
    '--solver', s.solver, '--nfe', String(s.nfe)];
}

/**
 * Enhance one WAV (the trimmed phrase) to outputPath (44.1 kHz WAV, as the model writes it).
 * Returns { wallMs, settings }. Throws if the enhancer is missing or fails — the caller decides whether a
 * failed enhance falls back to the plain chain.
 */
async function enhanceWav(inputPath, outputPath, { env = process.env, background = false } = {}) {
  const bin = enhancerBin(env);
  if (!fs.existsSync(bin)) throw new Error(`resemble-enhance not installed at ${bin} (set RESEMBLE_ENHANCE_BIN)`);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'post-trim-enhance-'));
  let monitor;
  try {
    const inDir = path.join(work, 'in');
    const outDir = path.join(work, 'out');
    fs.mkdirSync(inDir);
    fs.copyFileSync(inputPath, path.join(inDir, 'take.wav'));
    const threads = String(background ? 2 : ENHANCE_SETTINGS.threads);
    const t0 = Date.now();
    // The expensive inference inherits these priorities even when requested through the API.
    const command = background ? '/usr/bin/nice' : bin;
    const args = background ? ['-n', '19', '/usr/bin/ionice', '-c', '3', bin, ...enhanceArgs(inDir, outDir)] : enhanceArgs(inDir, outDir);
    const controller = new AbortController();
    let pressureStrikes = 0, abortReason = null;
    if (background) monitor = setInterval(() => {
      try {
        const { snapshot, runningPressure } = require('./enhancement-headroom.cjs');
        const state = runningPressure(snapshot(), pressureStrikes);
        pressureStrikes = state.strikes;
        if (state.reason) { abortReason = state.reason; controller.abort(); }
      } catch { abortReason = 'headroom measurement unavailable'; controller.abort(); }
    }, 5000);
    await run(command, args, {
      signal: controller.signal,
      env: { ...env, MPLCONFIGDIR: path.join(work, 'matplotlib'),
        OMP_NUM_THREADS: threads, MKL_NUM_THREADS: threads, TORCH_NUM_THREADS: threads },
      maxBuffer: 1 << 24,
      timeout: 15 * 60 * 1000,
    }).catch(error => {
      if (abortReason) throw new Error(`${YIELD_PREFIX}${abortReason}`);
      throw error;
    });
    const wallMs = Date.now() - t0;
    const produced = path.join(outDir, 'take.wav');
    if (!fs.existsSync(produced)) throw new Error('resemble-enhance produced no output');
    fs.copyFileSync(produced, outputPath);
    return { wallMs, settings: { ...ENHANCE_SETTINGS, threads: Number(threads) }, background };
  } finally {
    clearInterval(monitor);
    fs.rmSync(work, { recursive: true, force: true });
  }
}

module.exports = { ENHANCE_SETTINGS, enhancerBin, shouldEnhance, enhancerForTake, selectEnhancedMaster, enhanceArgs, enhanceWav };
