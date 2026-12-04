#!/usr/bin/env node
'use strict';
// Offline only: GET the existing Popty pod/clip APIs; download originals; write local derivatives.
// No database client, upload, recorder change or live audio replacement.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const COURSE = 'zzz_test2_for_eng';
const VOICE = 'human_tom_zzz';
const BASE = 'http://localhost:3470';
const ff = args => execFileSync('ffmpeg', ['-nostdin', '-hide_banner', ...args], { maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const write = (file, obj) => fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n');
async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(45000) });
  if (!res.ok) throw new Error(`${url.split('?')[0]}: HTTP ${res.status}`);
  return res;
}
function pcm(file) {
  const b = ff(['-v', 'error', '-i', file, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-']);
  return Float32Array.from({ length: b.length / 4 }, (_, i) => b.readFloatLE(i * 4));
}
function frameMetrics(a) {
  const frames = [];
  for (let i = 0; i + 2400 <= a.length; i += 2400) {
    let s = 0;
    for (let j = i; j < i + 2400; j++) s += a[j] ** 2;
    frames.push(Math.sqrt(s / 2400));
  }
  frames.sort((a, b) => a - b);
  if (!frames.length) throw new Error('Audio shorter than one 50 ms frame');
  const dbMean = xs => 20 * Math.log10(xs.reduce((a, b) => a + b, 0) / xs.length + 1e-9);
  const quietDb = dbMean(frames.slice(0, Math.max(1, Math.floor(frames.length * .1))));
  const speechDb = dbMean(frames.slice(-Math.max(1, Math.floor(frames.length * .3))));
  return { quietDb, speechDb, contrastDb: speechDb - quietDb };
}
// Reuses #5/#12's 50 ms lead-in guard: never learn a noise profile from a loud lead-in.
function leadInPeakDb(a) {
  if (a.length < 16800) return 0; // insufficient evidence: decline profiling
  let peak = 0;
  for (let i = 960; i + 2400 <= 16800; i += 2400) {
    let s = 0;
    for (let j = i; j < i + 2400; j++) s += a[j] ** 2;
    peak = Math.max(peak, Math.sqrt(s / 2400));
  }
  return 20 * Math.log10(peak + 1e-9);
}
function chain(lead, workingGain = 0) {
  return ['highpass=f=80',
    ...(lead <= -45 ? ["asendcmd=c='0.02 afftdn sn start; 0.35 afftdn sn stop'"] : []),
    // Same FFT denoiser/profile guard as Catrin's rescue, deliberately less reduction (8 vs 24 dB).
    'afftdn=nr=8:nf=-60:tn=1', `volume=${workingGain}dB`, 'lowshelf=f=180:g=1.5',
    'equalizer=f=3800:t=o:w=1:g=1.5', 'deesser=i=0.15:m=0.25:f=0.5',
    'acompressor=threshold=0.0630957:ratio=1.6:attack=15:release=120:makeup=1:knee=2.828'].join(',');
}
function measure(file) {
  const { spawnSync } = require('node:child_process');
  const r = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-i', file, '-af', 'loudnorm=I=-20:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  const j = JSON.parse(r.stderr.slice(r.stderr.lastIndexOf('{'), r.stderr.lastIndexOf('}') + 1));
  const a = pcm(file);
  const m = { lufs: +j.input_i, truePeakDb: +j.input_tp, lra: +j.input_lra, seconds: a.length / 48000, ...frameMetrics(a) };
  if (!Number.isFinite(m.lufs) || !Number.isFinite(m.truePeakDb)) throw new Error('Unmeasurable audio');
  return m;
}
// One target across every clip. Leave encoding headroom; reduce the target if any raw would clip.
function commonTarget(metrics) {
  return Math.min(-20, ...metrics.map(m => m.lufs - 2 - m.truePeakDb));
}
async function main() {
  const out = process.argv[2];
  if (!out || !path.isAbsolute(out)) throw new Error('usage: audition.cjs /absolute/evidence-directory');
  fs.mkdirSync(out, { recursive: true });
  const report = { checkedAt: new Date().toISOString(), source: 'Live Popty GET pod and line/clip APIs',
    captureGap: 'Microphone label and browser-applied EC/NS/AGC unavailable through these APIs. take-capture-record reads the 03:30 UTC nightly copy, before these takes. NEOM and Mac are intended microphones, not verified provenance.',
    rounds: [], clips: [] };
  for (const round of [2, 3]) {
    const slug = `tom-english-mic-20261204-r${round}`;
    const pod = await (await get(`${BASE}/api/pods/${COURSE}/${slug}`)).json();
    const rr = { round, slug, sentences: pod.sentences.map(s => ({ id: s.id, text: s.target_text, audioId: s.target_audio_id })) };
    report.rounds.push(rr);
    for (const s of rr.sentences) {
      if (!s.audioId) continue;
      const label = `r${round}-${s.id.split(':').at(-1)}`;
      const dir = path.join(out, label); fs.mkdirSync(dir, { recursive: true });
      const row = { ...s, round, label, variants: {} };
      for (const variant of ['raw', 'processed']) {
        const info = await (await get(`${BASE}/api/recording/voice/${VOICE}/line/${encodeURIComponent(s.id)}/clip?variant=${variant}&json=1`)).json();
        if (info.audioId !== s.audioId) throw new Error(`Take changed during snapshot: ${s.id}`);
        const file = path.join(dir, path.basename(info.s3Key));
        if (!fs.existsSync(file)) {
          const res = await get(info.url);
          fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()), { flag: 'wx' });
          write(file + '.headers.json', Object.fromEntries([...res.headers].filter(([k]) => k.startsWith('x-amz-meta-') || k === 'content-type')));
        }
        row.variants[variant] = { file, key: info.s3Key, sha256: hash(file), original: measure(file) };
      }
      const raw = row.variants.raw;
      row.leadInPeakDb = leadInPeakDb(pcm(raw.file));
      // Consistent compressor drive even when one microphone's raw level is much lower.
      row.workingGainDb = Math.min(-23 - raw.original.lufs, -6 - raw.original.truePeakDb);
      row.chain = chain(row.leadInPeakDb, row.workingGainDb);
      const shaped = path.join(dir, 'enhanced.wav');
      const enhanced = path.join(dir, 'enhanced.mp3');
      const recipeFile = path.join(dir, 'recipe.json');
      const recipe = { rawSha256: raw.sha256, chain: row.chain, processorSha256: hash(path.join(__dirname, '../../services/audio-processor.cjs')) };
      const cachedRecipe = fs.existsSync(recipeFile) ? JSON.parse(fs.readFileSync(recipeFile, 'utf8')) : null;
      if (!fs.existsSync(enhanced) || JSON.stringify(cachedRecipe) !== JSON.stringify(recipe)) {
        ff(['-v', 'error', '-y', '-i', raw.file, '-af', row.chain, '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s24le', shaped]);
        // Same local, DB-free mastering helper used by #5. No production service call.
        const p = require('../../services/audio-processor.cjs');
        const master = await p.processRecordingBuffer(fs.readFileSync(shaped), { inputFormat: 'wav' });
        if (!master.metadata.processed) throw new Error('Offline mastering did not process audio');
        fs.writeFileSync(enhanced, master.buffer);
        write(path.join(dir, 'enhanced-master.json'), master.metadata);
        write(recipeFile, recipe);
      }
      if (hash(raw.file) !== raw.sha256) throw new Error('Original changed');
      row.variants.enhanced = { file: enhanced, sha256: hash(enhanced), original: measure(enhanced) };
      report.clips.push(row);
      console.log(`Prepared ${label}`);
    }
  }
  if (!report.clips.length) throw new Error('No confirmed takes available');
  report.targetLufs = commonTarget(report.clips.flatMap(r => Object.values(r.variants).map(v => v.original)));
  for (const row of report.clips) for (const [variant, v] of Object.entries(row.variants)) {
    v.listenFile = path.join(path.dirname(v.file), `${variant}-matched.mp3`);
    let gain = report.targetLufs - v.original.lufs;
    for (let attempt = 0; attempt < 3; attempt++) {
      ff(['-v', 'error', '-y', '-i', v.file, '-af', `volume=${gain}dB`, '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', v.listenFile]);
      v.listen = measure(v.listenFile);
      if (Math.abs(v.listen.lufs - report.targetLufs) <= .15) break;
      gain += report.targetLufs - v.listen.lufs;
    }
    v.gainDb = gain;
    if (Math.abs(v.listen.lufs - report.targetLufs) > .2 || v.listen.truePeakDb > -1.5) throw new Error(`Listening level/peak failed: ${row.label} ${variant}`);
    v.listenSha256 = hash(v.listenFile);
  }
  write(path.join(out, 'manifest.json'), report);
  console.log(`Measured ${report.clips.length * 3} clips; common target ${report.targetLufs.toFixed(2)} LUFS`);
}
module.exports = { frameMetrics, leadInPeakDb, chain, commonTarget };
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
