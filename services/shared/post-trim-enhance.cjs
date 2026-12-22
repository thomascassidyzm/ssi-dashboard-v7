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

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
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

const { isEnabled, stateDir } = require('./human-enhancement-options.cjs');

const DEFAULT_BIN = path.join(os.homedir(), '.local', 'share', 'popty', 'resemble-enhance', '0.0.1-cpu-v1', 'bin', 'resemble-enhance');

function enhancerBin(env = process.env) {
  return env.RESEMBLE_ENHANCE_BIN || DEFAULT_BIN;
}

/** Pure: does this voice's take get the post-trim enhance in this process? */
function shouldEnhance(voiceId, env = process.env) {
  return env.POPTY_POST_TRIM_ENHANCE === 'on' && isEnabled(String(voiceId || ''));
}

// Every microphone is eligible. Minimal-phrase-set gaps are data and retain their processing.
function enhancerForTake({ voiceId, recordingDevice, readStyle = 'natural' }, env = process.env) {
  return shouldEnhance(voiceId, env) && readStyle === 'natural' ? enhanceWav : null;
}

/** A quieter result is levelled, not refused (Tom, cs #621): processRecordingBuffer already raised the candidate
 *  to the plain master's level under the true-peak limit. Damage is judged on the audio itself (enhance-check.cjs). */
function selectEnhancedMaster(plain, candidate, existingMasterLufs = null) {
  const plainLufs = plain.metadata.loudnessOutLufs;
  const candidateLufs = candidate.metadata.loudnessOutLufs;
  const applied = candidate.metadata.processed && candidate.metadata.enhance?.applied === true;
  const accepted = applied && Number.isFinite(candidateLufs);
  const chosen = accepted ? candidate : plain;
  return { ...chosen, metadata: { ...chosen.metadata, enhance: {
    ...candidate.metadata.enhance, applied: !!accepted,
    referenceLufs: Number.isFinite(existingMasterLufs) ? existingMasterLufs : plainLufs, plainLufs, candidateLufs,
    reason: accepted ? 'levelled' : !applied ? 'enhancer-unavailable-or-no-read' : 'unmeasured-level',
  } } };
}

/** The CLI argv for one directory, from the pinned settings. Pure. */
function enhanceArgs(inDir, outDir, s = ENHANCE_SETTINGS) {
  return [inDir, outDir, '--device', s.device, '--lambd', String(s.lambd), '--tau', String(s.tau),
    '--solver', s.solver, '--nfe', String(s.nfe)];
}

// The kept-loaded model on this machine (ops/systemd/popty-resemble.service). Same settings, same output.
const SERVICE = { host: '127.0.0.1', port: Number(process.env.RESEMBLE_PORT) || 3491 };

function callService(method, route, body = null, timeoutMs = 45 * 60 * 1000) {
  // http, not fetch: fetch gives up after 300 s without headers, and a busy machine may hold a take longer.
  return new Promise((resolve, reject) => {
    const req = http.request({ ...SERVICE, method, path: route, headers: body ? { 'content-length': body.length } : {} }, res => {
      const out = [];
      res.on('data', d => out.push(d)); res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(out) }));
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('resemble service timed out')));
    req.on('error', reject);
    req.end(body || undefined);
  });
}

/** { workers, threads, … } when the service is up with its model loaded, else null. */
async function serviceHealth() {
  try { const r = await callService('GET', '/health', null, 5000); return r.status === 200 ? JSON.parse(r.body) : null; } catch { return null; }
}

const cacheFile = input => path.join(stateDir(), 'cache', `${crypto.createHash('sha256').update(input).digest('hex')}.wav`);

/**
 * Enhance one WAV (the trimmed phrase) to outputPath (44.1 kHz WAV, as the model writes it).
 * Returns { wallMs, settings }. Throws if the enhancer is missing or fails — the caller decides whether a
 * failed enhance falls back to the plain chain. Background results are kept until dropCached(), so the
 * version that was checked is byte-for-byte the version that is linked.
 */
async function enhanceWav(inputPath, outputPath, { env = process.env, background = false } = {}) {
  const input = fs.readFileSync(inputPath);
  const kept = background ? cacheFile(input) : null;
  const t0 = Date.now();
  if (kept && fs.existsSync(kept)) {
    fs.copyFileSync(kept, outputPath);
    return { wallMs: 0, settings: { ...ENHANCE_SETTINGS }, background, cacheFile: path.basename(kept) };
  }
  let reply = null;
  try { reply = await callService('POST', '/enhance', input); } catch (e) {
    if (e.code !== 'ECONNREFUSED') throw e;
  }
  if (reply) {
    if (reply.status !== 200) throw new Error(`resemble service ${reply.status}: ${reply.body.toString().slice(0, 300)}`);
    fs.writeFileSync(outputPath, reply.body);
    if (kept) {
      fs.mkdirSync(path.dirname(kept), { recursive: true });
      fs.writeFileSync(`${kept}.tmp`, reply.body); fs.renameSync(`${kept}.tmp`, kept);
    }
    return { wallMs: Date.now() - t0, settings: { ...ENHANCE_SETTINGS }, background, ...(kept ? { cacheFile: path.basename(kept) } : {}) };
  }
  const bin = enhancerBin(env);
  if (!fs.existsSync(bin)) throw new Error(`resemble service not running and resemble-enhance not installed at ${bin}`);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'post-trim-enhance-'));
  try {
    const inDir = path.join(work, 'in');
    const outDir = path.join(work, 'out');
    fs.mkdirSync(inDir);
    fs.copyFileSync(inputPath, path.join(inDir, 'take.wav'));
    const threads = String(background ? 2 : ENHANCE_SETTINGS.threads);
    const command = background ? '/usr/bin/nice' : bin;
    const args = background ? ['-n', '19', '/usr/bin/ionice', '-c', '3', bin, ...enhanceArgs(inDir, outDir)] : enhanceArgs(inDir, outDir);
    await run(command, args, {
      env: { ...env, MPLCONFIGDIR: path.join(work, 'matplotlib'),
        OMP_NUM_THREADS: threads, MKL_NUM_THREADS: threads, TORCH_NUM_THREADS: threads },
      maxBuffer: 1 << 24,
      timeout: 15 * 60 * 1000,
    });
    const produced = path.join(outDir, 'take.wav');
    if (!fs.existsSync(produced)) throw new Error('resemble-enhance produced no output');
    fs.copyFileSync(produced, outputPath);
    return { wallMs: Date.now() - t0, settings: { ...ENHANCE_SETTINGS, threads: Number(threads) }, background };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

function dropCached(name) {
  if (/^[0-9a-f]{64}\.wav$/.test(name || '')) fs.rmSync(path.join(stateDir(), 'cache', name), { force: true });
}

module.exports = { ENHANCE_SETTINGS, enhancerBin, shouldEnhance, enhancerForTake, selectEnhancedMaster, enhanceArgs, enhanceWav, serviceHealth, dropCached };
