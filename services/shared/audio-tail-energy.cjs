'use strict';
const { execFile } = require('child_process');
const { promisify } = require('util');
const { measureEndEnergy, END_ENERGY } = require('../audio-intelligence/tiers/tier2-edge-shape.cjs');
const run = promisify(execFile);
const TOM006 = 'd293d509-eb96-4df4-8cfd-80a693aa49a9';
const isTom006 = voice => String(voice || '').replace(/^cartesia_/, '') === TOM006;
class TailEnergyError extends Error {
  constructor(code, message, evidence) { super(message); this.name = 'TailEnergyError'; this.code = code; this.status = 422; this.evidence = evidence; }
}
async function measureFile(file) {
  const { stdout } = await run('ffmpeg', ['-v', 'error', '-threads', '1', '-i', file, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'],
    { encoding: 'buffer', timeout: 60000, maxBuffer: 32 * 1024 * 1024 });
  const samples = new Int16Array(stdout.length / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = stdout.readInt16LE(i * 2);
  return measureEndEnergy(samples);
}
async function checkMaster({ rawPath, masteredPath, text, voiceId, eosTail, leadIn, loudness, measure = measureFile, evidenceRoot }) {
  if (!isTom006(voiceId)) return null;
  const fs = require('fs/promises'), path = require('path'), os = require('os');
  let measurement;
  try { measurement = await measure(masteredPath); }
  catch (e) { measurement = { flagged: null, error: e.message }; }
  if (measurement.flagged === false) return measurement;
  const root = evidenceRoot || path.join(process.env.SSI_EVIDENCE_ROOT || path.join(os.homedir(), 'ssi-evidence', 'ssi-dashboard-v7'), '214-tail', 'failed');
  await fs.mkdir(root, { recursive: true });
  const evidence = await fs.mkdtemp(path.join(root, new Date().toISOString().replace(/[:.]/g, '-') + '-'));
  // This finishes before masterAudio's finally removes its scratch directory.
  await fs.copyFile(rawPath, path.join(evidence, 'provider.bin'));
  await fs.copyFile(masteredPath, path.join(evidence, 'mastered.mp3'));
  if (eosTail && eosTail.trimmed) await fs.copyFile(eosTail.path, path.join(evidence, 'trimmed.wav'));
  await fs.writeFile(path.join(evidence, 'decision.json'), JSON.stringify({ at: new Date().toISOString(), text, voiceId,
    measurement, eosTail, leadIn, loudness, rawFormat: 'provider bytes, unchanged; ffmpeg probes the container' }, null, 2));
  const code = measurement.flagged ? 'TAIL_ENERGY_TRUNCATED' : 'TAIL_ENERGY_UNMEASURED';
  throw new TailEnergyError(code, `${code}: Tom-006 post-master ending ${measurement.flagged ? 'remains at speech level' : 'could not be measured'}; evidence ${evidence}`, evidence);
}

// Retry only this measured post-master failure. A provider/permission/spend refusal
// is propagated untouched. The second attempt still goes through the ordinary door.
async function retryTailOnce(render, onRetry = () => {}) {
  try { return await render(0); }
  catch (e) {
    if (!(e instanceof TailEnergyError) || e.code !== 'TAIL_ENERGY_TRUNCATED') throw e;
    onRetry(e);
    try { return await render(1); }
    catch (second) {
      if (second instanceof TailEnergyError) second.message += `; first failed take: ${e.evidence}; no further retry`;
      throw second;
    }
  }
}
module.exports = { measureFile, END_ENERGY, isTom006, checkMaster, TailEnergyError, retryTailOnce };
