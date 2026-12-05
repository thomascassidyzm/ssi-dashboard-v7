'use strict';
// Prepared replacements live apart from course pointers. Only /api/audio/render
// can accept one, through the existing revision swap and its expected-key CAS.
const fs = require('fs/promises');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const ROOT = path.join(process.env.SSI_EVIDENCE_ROOT || path.join(os.homedir(), 'ssi-evidence', 'ssi-dashboard-v7'), 'render-candidates');
const inFlight = new Map();
async function serialise(req, run) {
  if (!req || (!req.prepareReplacement && !req.acceptReplacement)) return run();
  const key = String(req.replaceAudioId);
  const previous = inFlight.get(key) || Promise.resolve();
  const current = previous.catch(() => {}).then(run);
  inFlight.set(key, current);
  try { return await current; } finally { if (inFlight.get(key) === current) inFlight.delete(key); }
}
function idFor(req, previousS3Key) {
  return crypto.createHash('sha256').update(JSON.stringify([req.requestedBy, req.courseCode, req.role, req.replaceAudioId, req.text, req.spokenText || null, req.purpose, previousS3Key])).digest('hex');
}
function file(id) {
  if (!/^[a-f0-9]{64}$/.test(String(id))) throw Object.assign(new Error('invalid replacement candidate id'), { status: 400, code: 'BAD_CANDIDATE' });
  return path.join(ROOT, id + '.json');
}
async function read(id) {
  try { return JSON.parse(await fs.readFile(file(id), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
async function save(candidate, bytes) {
  if (!candidate.endEnergy || candidate.endEnergy.flagged !== false) throw new Error('prepared replacement must pass the end-energy measurement');
  await fs.mkdir(ROOT, { recursive: true });
  await fs.writeFile(path.join(ROOT, candidate.id + '.mp3'), bytes);
  const target = file(candidate.id), temp = target + '.tmp';
  await fs.writeFile(temp, JSON.stringify(candidate, null, 2)); await fs.rename(temp, target);
}
async function bytes(id) { file(id); return fs.readFile(path.join(ROOT, id + '.mp3')); }
function assertMatches(candidate, req) {
  if (!candidate) throw Object.assign(new Error('replacement candidate not found'), { status: 404, code: 'NO_CANDIDATE' });
  for (const key of ['requestedBy', 'courseCode', 'role', 'replaceAudioId', 'text', 'purpose']) {
    if (candidate[key] !== req[key]) throw Object.assign(new Error(`replacement candidate ${key} differs`), { status: 409, code: 'CANDIDATE_MISMATCH' });
  }
  if (!candidate.endEnergy || candidate.endEnergy.flagged !== false) throw Object.assign(new Error('candidate has no passing end-energy measurement'), { status: 422, code: 'CANDIDATE_UNMEASURED' });
}
function receipt(c) {
  return { candidateId: c.id, audioId: c.replaceAudioId, s3Key: c.s3Key, previousS3Key: c.previousS3Key, durationMs: c.durationMs,
    endEnergy: c.endEnergy, playPath: `/api/audio/render-candidate/${c.id}`, source: 'replacement-prepared', pointerMoved: false };
}
module.exports = { idFor, read, save, bytes, assertMatches, receipt, serialise };
