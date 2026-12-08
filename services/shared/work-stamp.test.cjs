'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { middleware, judge, drainState, markDraining, clearDraining, readDraining, TAKE_QUIET_MS } = require('./work-stamp.cjs');
const { gateDecision } = require('../../tools/deploy/auto-deploy-prod.cjs');

const unit = 'popty-production-api';
const take = '/api/recording/voice/human_dan_cym_s/take';
const apply = '/api/production/fra_for_zho/edit-batch';
const now = Date.parse('2026-12-08T22:47:00Z');
const oldDrain = { since: '2026-12-08T22:07:21Z' };
const stamp = { unit, pid: 123, inFlight: 1, takesInFlight: 1, lastRoute: take };
const inspect = (s, extra = {}) => judge({ stamps: [s], holds: [], now, alive: () => true, draining: oldDrain, ...extra });

test('successive live takes defer deployment and reopen applies, even after 40 minutes', () => {
  const d = inspect({ ...stamp, lastTakeEnd: new Date(now - 1000).toISOString() });
  assert.equal(d.busy, true);
  assert.equal(d.holdActive, true); // the deploy tick clears its drain marker for holds
  assert.equal(d.boothActive, true);
  assert.equal(gateDecision([unit], { [unit]: true }, d).hold, true);
  assert.match(d.reasons.join('; '), /deploy deferred/);
});

test('a take with no completion yet is deferred, never expired or declared safe to cut', () => {
  const d = inspect({ ...stamp, oldestTakeStart: '2026-12-08T21:00:00Z' });
  assert.equal(d.busy, true);
  assert.equal(d.holdActive, true);
  assert.match(d.reasons.join('; '), /oldest started 2026-12-08T21:00:00Z/);
});

test('a later apply does not hide an upload; a later completed upload does not disguise an apply', () => {
  assert.equal(inspect({ ...stamp, inFlight: 2, lastRoute: apply }).boothActive, true);
  const d = inspect({ ...stamp, takesInFlight: 0 });
  assert.equal(d.busy, true);
  assert.equal(d.holdActive, false);
});

test('old running process stamps can defer safely before the new middleware boots', () => {
  const { takesInFlight, ...legacy } = stamp;
  assert.equal(inspect(legacy).holdActive, true);
  assert.equal(inspect({ ...legacy, lastRoute: apply }).holdActive, false);
  assert.equal(inspect({ ...legacy, lastRoute: apply, lastTakeEnd: new Date(now - 1000).toISOString() }).holdActive, true);
});

test('the between-takes grace ends; an ordinary render still drains afterwards', () => {
  const ended = { ...stamp, inFlight: 0, takesInFlight: 0, lastTakeEnd: new Date(now - TAKE_QUIET_MS + 1).toISOString() };
  assert.equal(inspect(ended).holdActive, true);
  ended.lastTakeEnd = new Date(now - TAKE_QUIET_MS).toISOString();
  assert.equal(inspect(ended).busy, false);
  const d = inspect({ ...ended, inFlight: 1, lastRoute: '/api/audio/render' });
  assert.equal(d.busy, true);
  assert.equal(d.holdActive, false);
});

test('dead processes never retain booth deferrals, and explicit holds remain honoured', () => {
  const recent = { ...stamp, lastTakeEnd: new Date(now - 1000).toISOString() };
  assert.equal(inspect(recent, { alive: () => false }).busy, false);
  assert.equal(inspect({ ...stamp, inFlight: 0, takesInFlight: 0 }, {
    holds: [{ name: 'operator', until: new Date(now + 60000).toISOString() }],
  }).holdActive, true);
});

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'work-stamp-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const run = middleware(unit, { dir });
  const start = (url, body = {}, status = 200) => {
    const req = { method: 'POST', originalUrl: url, body, headers: {} };
    const res = new EventEmitter();
    res.statusCode = status;
    res.set = () => res;
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (value) => { res.body = value; return res; };
    let admitted = false;
    run(req, res, () => { admitted = true; });
    return { res, admitted };
  };
  const read = () => JSON.parse(fs.readFileSync(path.join(dir, `${unit}.json`), 'utf8'));
  return { dir, start, read };
}

test('middleware counts concurrent takes independently, releases exactly once and records the oldest', (t) => {
  const f = fixture(t);
  const a = f.start(take), b = f.start(take), c = f.start(apply, { apply: true });
  assert.equal(f.read().inFlight, 3);
  assert.equal(f.read().takesInFlight, 2);
  assert.ok(f.read().oldestTakeStart);
  a.res.emit('finish'); a.res.emit('close');
  assert.equal(f.read().inFlight, 2);
  assert.equal(f.read().takesInFlight, 1);
  b.res.emit('finish');
  assert.equal(f.read().takesInFlight, 0);
  assert.equal(f.read().oldestTakeStart, null);
  assert.equal(f.read().inFlight, 1);
  c.res.emit('finish');
  assert.equal(f.read().inFlight, 0);
});

test('failed and disconnected takes do not count as a successful booth arrival', (t) => {
  const f = fixture(t);
  f.start(take, {}, 500).res.emit('finish');
  f.start(take).res.emit('close');
  assert.equal(f.read().lastTakeEnd, null);
  assert.equal(f.read().takesInFlight, 0);
  f.start(take).res.emit('finish');
  assert.ok(f.read().lastTakeEnd);
});

test('the actual hold path admits parked applies without aborting or refusing takes', (t) => {
  const f = fixture(t);
  markDraining({ dir: f.dir });
  const upload = f.start(take);
  assert.equal(upload.admitted, true);
  const refused = f.start(apply, { apply: true });
  assert.equal(refused.admitted, false);
  assert.equal(refused.res.body.code, 'POPTY_RESTARTING');
  const d = drainState({ dir: f.dir });
  assert.equal(d.holdActive, true);
  // The existing deploy tick's hold branch: keep the deploy pending and clear the refusal gate.
  if (d.holdActive) clearDraining({ dir: f.dir });
  assert.equal(readDraining({ dir: f.dir }), null);
  assert.equal(f.start(apply, { apply: true }).admitted, true);
  assert.equal(f.read().takesInFlight, 1);
  upload.res.emit('finish');
  assert.equal(f.read().takesInFlight, 0);
});
