/*
 * work-stamp.cjs — the drain gate's eyes (cs #285).
 *
 * On 2026-12-01 the auto-deploy tick restarted Popty three times in 33 minutes
 * (14:15, 14:17, 14:48 UTC), each on an ordinary merge to main, and each cut
 * Kai's cs #198 Sinhala render mid-band. Nothing on the restart side could see
 * that a render was running. This module is what it sees:
 *
 *   - the WRITER is express middleware in a served unit. For every request on a
 *     render/apply route (WORK_ROUTE) it bumps an in-flight count and writes a
 *     tiny JSON stamp {pid, inFlight, lastStart, lastEnd, lastRoute} to
 *     STAMP_DIR/<unit>.json — on start, and on finish. Nothing else is touched.
 *   - the READER (drainState) is called by tools/deploy/auto-deploy-prod.cjs
 *     before it fast-forwards or restarts anything. Popty is BUSY while any
 *     live unit has a request in flight, or finished one within QUIET_MS: a
 *     batch tool (render-band, apply-changeset) calls sequentially, so a gap
 *     shorter than the quiet window is the middle of a job, not its end.
 *   - HOLDS: STAMP_DIR/holds/<name>.json {reason, until, unit?} written by
 *     tools/deploy/restart-hold.cjs, for work no route can see (a recordist in
 *     the booth). A hold ends at `until`, or as soon as its named systemd unit is
 *     no longer active.
 *
 * A stamp whose pid is gone counts for its quiet window only (the process that
 * held the in-flight count is dead, so the count means nothing). Every failure
 * to write is swallowed: the stamp must never break a render.
 */
const fs = require('fs');
const path = require('path');

const STAMP_DIR = process.env.POPTY_WORK_STAMP_DIR || '/home/tomcassidy/.local/state/popty-work';
const QUIET_MS = Number(process.env.POPTY_DRAIN_QUIET_MS) || 5 * 60 * 1000;

// Routes whose interruption loses work: the one audio door, regenerations, and the content edit/apply doors.
const WORK_ROUTE = [
  /^\/api\/audio\/(render|render-batch|regenerate-[a-z-]+|reuse-apply)(\/|$)/,
  /^\/api\/production\/[^/]+\/(edit|edit-batch|regeneration\/trigger(-all)?)$/,
  /^\/api\/admin\/course-edit\/[^/]+\/edit-batch$/,
];

function isWorkRequest (method, urlPath) {
  return method === 'POST' && WORK_ROUTE.some((re) => re.test(urlPath));
}

function writeJson (file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj));
  fs.renameSync(tmp, file);
}

/** Express middleware for unit `unit`. */
function middleware (unit, { dir = STAMP_DIR } = {}) {
  const file = path.join(dir, `${unit}.json`);
  const state = { pid: process.pid, inFlight: 0, lastStart: null, lastEnd: null, lastRoute: null };
  const save = () => { try { writeJson(file, state); } catch { /* never break a request over a stamp */ } };
  return (req, res, next) => {
    const p = (req.originalUrl || req.url || '').split('?')[0];
    if (!isWorkRequest(req.method, p)) return next();
    state.inFlight++; state.lastStart = new Date().toISOString(); state.lastRoute = p; save();
    let done = false;
    const end = () => { if (done) return; done = true; state.inFlight = Math.max(0, state.inFlight - 1); state.lastEnd = new Date().toISOString(); save(); };
    res.on('finish', end); res.on('close', end);
    next();
  };
}

function pidAlive (pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

/**
 * {busy, reasons[]} — pure given its injected readers, so a test can hold it still.
 * stamps: [{unit, pid, inFlight, lastStart, lastEnd, lastRoute}]; holds: [{name, reason, until, unit}].
 */
function judge ({ stamps, holds, now = Date.now(), quietMs = QUIET_MS, alive = pidAlive, unitActive = () => false }) {
  const reasons = [];
  for (const s of stamps) {
    const live = s.pid && alive(s.pid);
    if (live && s.inFlight > 0) { reasons.push(`${s.unit}: ${s.inFlight} render/apply request(s) in flight (${s.lastRoute})`); continue; }
    const ts = (v) => (v ? Date.parse(v) || 0 : 0);
    const last = Math.max(ts(s.lastEnd), ts(s.lastStart));
    if (last && now - last < quietMs) reasons.push(`${s.unit}: render/apply call ${Math.round((now - last) / 1000)} s ago (${s.lastRoute}); quiet after ${Math.round(quietMs / 60000)} min`);
  }
  for (const h of holds) {
    const until = h.until ? Date.parse(h.until) || 0 : 0;
    if (until && until <= now) continue;
    if (h.unit && !unitActive(h.unit)) continue;
    reasons.push(`hold "${h.name}": ${h.reason || 'no reason given'}${h.unit ? ` (while ${h.unit} runs)` : ''}${until ? ` until ${new Date(until).toISOString()}` : ''}`);
  }
  return { busy: reasons.length > 0, reasons };
}

function readDirJson (dir) {
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch { return []; }
  const out = [];
  for (const n of names) { try { out.push({ name: n.replace(/\.json$/, ''), ...JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')) }); } catch { /* half-written: next tick */ } }
  return out;
}

/** Live read of the stamp dir. `unitActive(unit)` is supplied by the caller (it knows systemctl scope). */
function drainState ({ dir = STAMP_DIR, now = Date.now(), quietMs = QUIET_MS, unitActive } = {}) {
  const stamps = readDirJson(dir).map((s) => ({ unit: s.name, ...s }));
  const holds = readDirJson(path.join(dir, 'holds'));
  return judge({ stamps, holds, now, quietMs, unitActive });
}

module.exports = { middleware, drainState, judge, isWorkRequest, writeJson, STAMP_DIR, QUIET_MS, WORK_ROUTE };
