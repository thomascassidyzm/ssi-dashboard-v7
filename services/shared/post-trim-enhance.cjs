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
// GATED TWICE, OFF BY DEFAULT. A voice must be on ENHANCE_OPT_IN (a weaker human take is an explicit list, not
// a detector) AND the process must run with POPTY_POST_TRIM_ENHANCE=on. Nothing in the live upload path sets
// either today: the step is proven offline first (tools/audio/post-trim-enhance-probe.cjs) and Tom's ear
// decides any bulk use. It writes no course audio.
//
// Local CPU only: resemble-enhance 0.0.1 from the #976·AO install. No API, no provider key, not TTS.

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
});

// Voices whose takes are enhanced after trim. Dan first (Tom, 2026-12-04).
const ENHANCE_OPT_IN = Object.freeze(new Set(['human_dan_cym_s']));

const DEFAULT_BIN = path.join(os.homedir(), '.tmpbig', '976-enhance', 'rese', 'bin', 'resemble-enhance');

function enhancerBin(env = process.env) {
  return env.RESEMBLE_ENHANCE_BIN || DEFAULT_BIN;
}

/** Pure: does this voice's take get the post-trim enhance in this process? */
function shouldEnhance(voiceId, env = process.env) {
  return env.POPTY_POST_TRIM_ENHANCE === 'on' && ENHANCE_OPT_IN.has(String(voiceId || ''));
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
async function enhanceWav(inputPath, outputPath, { env = process.env } = {}) {
  const bin = enhancerBin(env);
  if (!fs.existsSync(bin)) throw new Error(`resemble-enhance not installed at ${bin} (set RESEMBLE_ENHANCE_BIN)`);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'post-trim-enhance-'));
  try {
    const inDir = path.join(work, 'in');
    const outDir = path.join(work, 'out');
    fs.mkdirSync(inDir);
    fs.copyFileSync(inputPath, path.join(inDir, 'take.wav'));
    const threads = String(ENHANCE_SETTINGS.threads);
    const t0 = Date.now();
    await run(bin, enhanceArgs(inDir, outDir), {
      env: { ...env, OMP_NUM_THREADS: threads, MKL_NUM_THREADS: threads, TORCH_NUM_THREADS: threads },
      maxBuffer: 1 << 24,
      timeout: 15 * 60 * 1000,
    });
    const wallMs = Date.now() - t0;
    const produced = path.join(outDir, 'take.wav');
    if (!fs.existsSync(produced)) throw new Error('resemble-enhance produced no output');
    fs.copyFileSync(produced, outputPath);
    return { wallMs, settings: ENHANCE_SETTINGS };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

module.exports = { ENHANCE_SETTINGS, ENHANCE_OPT_IN, enhancerBin, shouldEnhance, enhanceArgs, enhanceWav };
