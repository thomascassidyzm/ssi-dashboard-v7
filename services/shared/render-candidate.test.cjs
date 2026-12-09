const { test } = require('node:test');
const assert = require('node:assert/strict');
const { idFor, assertMatches, receipt } = require('./render-candidate.cjs');
const { validate } = require('./audio-render-entry.cjs');
const { renderWroteCourse } = require('./audio-write-log.cjs');
const req = { requestedBy: 'test', courseCode: 'por_for_eng', role: 'known', replaceAudioId: 'clip', text: 'café', purpose: 'repair' };
test('candidate identity changes when the source object moves', () => {
  assert.equal(idFor(req, 'old'), idFor({ ...req }, 'old'));
  assert.notEqual(idFor(req, 'old'), idFor(req, 'new'));
});
test('only the original request can accept a measured candidate', () => {
  const candidate = { ...req, endEnergy: { flagged: false } };
  assert.doesNotThrow(() => assertMatches(candidate, req));
  for (const key of ['requestedBy', 'courseCode', 'replaceAudioId', 'text']) assert.throws(() => assertMatches(candidate, { ...req, [key]: 'changed' }));
  assert.throws(() => assertMatches({ ...candidate, endEnergy: { flagged: null } }, req));
});
test('preparation is not logged as a course write; acceptance is', () => {
  assert.equal(renderWroteCourse(req, receipt({ ...req, id: 'candidate' })), false);
  assert.equal(renderWroteCourse(req, { source: 'replacement-accepted', audioId: 'clip' }), true);
});
test('invalid mixed requests are rejected before work', () => {
  assert.throws(() => validate({ ...req, prepareReplacement: true, acceptReplacement: 'a'.repeat(64) }));
  assert.throws(() => validate({ ...req, prepareReplacement: true, spokenText: 'other words' }));
});
