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
 *
 * THE GATE CLOSES AT DRAIN START (cs #433, 2026-12-01: a restart was held 65 min
 * because /api/audio/render calls every 2-4 min never left a 5-min gap). The
 * moment the deploy tick holds a restart it writes STAMP_DIR/draining.json and
 * re-touches it every holding tick. While that file is fresh (DRAIN_FRESH_MS)
 * the middleware refuses NEW work with 503 POPTY_RESTARTING + Retry-After —
 * nothing rendered, nothing spent, so the same call is safe to repeat — and the
 * reader stops waiting for a quiet window: only requests already in flight hold
 * the restart. The tick clears the file after the restart, so work resumes on
 * the new code; a tick that stops holding for any reason stops touching it and
 * the gate reopens by itself. Holds and active booth uploads defer the deploy
 * with the gate OPEN: they can last hours. Dry runs never count as work and are
 * never refused.
 *
 * ONLY CALLS THAT RUN COUNT (2026-12-01, after 525e008): a dry run is read by each route's OWN default (some
 * routes are dry unless dryRun:false or apply:true), and the quiet window opens only on a call that answered
 * < 400 — a refused call (POPTY_RESTARTING, a cap, no identity) rendered and spent nothing.
 */
const fs = require('fs');
const path = require('path');

const STAMP_DIR = process.env.POPTY_WORK_STAMP_DIR || '/home/tomcassidy/.local/state/popty-work';
const QUIET_MS = Number(process.env.POPTY_DRAIN_QUIET_MS) || 5 * 60 * 1000;
const DRAIN_FILE = 'draining.json';
const DRAIN_FRESH_MS = 5 * 60 * 1000;   // > two 2-min ticks: a tick that stops holding reopens the gate within this
const DRAIN_SETTLE_MS = 30 * 1000;      // gate shut this long before the quiet window is waived
const RETRY_AFTER_S = 120;

// Routes whose interruption loses work: the one audio door, regenerations, and the content edit/apply doors.
const WORK_ROUTE = [
  /^\/api\/audio\/(render|render-batch|regenerate-[a-z-]+|reuse-apply)(\/|$)/,
  /^\/api\/production\/[^/]+\/(edit|edit-batch|regeneration\/trigger(-all)?)$/,
  /^\/api\/admin\/course-edit\/[^/]+\/edit-batch$/,
  /^\/api\/recording\/enhancement\/batch\/next$/,
  TAKE_ROUTE_RE(),
];

// A BOOTH TAKE UPLOAD (cs #459·AO; Aran's standing rule: never restart while someone may be uploading takes).
// Counted in flight like a render, so a drained restart waits for it — but NEVER refused by the drain gate: a
// reader mid-session would watch their takes fail for minutes. Defer the DEPLOY, with the render/apply gate
// open, while a take is in flight or a successful take finished within TAKE_QUIET_MS. On 2026-12-08 (#304 AS),
// Dan's successive 20-25 s takes held a closed drain for 40 min: every 2-min tick found another upload in
// flight. A 10-min cap on the BETWEEN-takes quiet window could never bound that wait. Never expire a real
// upload to force a restart: preserve its partial work, and let unrelated applies run while it finishes.
function TAKE_ROUTE_RE () { return /^\/api\/recording\/voice\/[^/]+\/take$/; }
const TAKE_ROUTE = TAKE_ROUTE_RE();
const TAKE_QUIET_MS = 90 * 1000;

// Routes that are a DRY RUN unless the caller opts in (their own defaults, production-api.cjs): the stamp must read
// a call exactly as the route will, or a default dry run holds a restart (cs #433 follow-up, 2026-12-01).
const DRY_UNLESS_FALSE = [/^\/api\/audio\/(regenerate-role|regenerate-presentations|reuse-apply)(\/|$)/];   // dryRun defaults true
const DRY_UNLESS_APPLY = [/\/edit-batch$/];                                                                    // runs only with apply: true
const DRY_ONLY_IF_TRUE = [/^\/api\/production\/[^/]+\/edit$/];                                                // apply: dryRun !== true

/** True when the route itself will treat this call as a dry run (renders, writes and spends nothing). */
function isDryRun (urlPath, body) {
  const b = body || {};
  if (DRY_UNLESS_FALSE.some((re) => re.test(urlPath))) return b.dryRun !== false;
  if (DRY_UNLESS_APPLY.some((re) => re.test(urlPath))) return b.apply !== true;
  if (DRY_ONLY_IF_TRUE.some((re) => re.test(urlPath))) return b.dryRun === true;
  return !!b.dryRun;   // /api/audio/render and the rest read !!req.body.dryRun
}

function isWorkRequest (method, urlPath, body) {
  if (method !== 'POST' || !WORK_ROUTE.some((re) => re.test(urlPath))) return false;
  return !isDryRun(urlPath, body);   // a dry run renders and spends nothing: cutting it loses nothing
}

/** {since, sha} while the deploy tick is holding a restart and keeping the file fresh; else null. */
function readDraining ({ dir = STAMP_DIR, now = Date.now() } = {}) {
  const file = path.join(dir, DRAIN_FILE);
  try {
    if (now - fs.statSync(file).mtimeMs > DRAIN_FRESH_MS) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch { return null; }
}
function markDraining ({ dir = STAMP_DIR, sha = null, now = Date.now() } = {}) {
  const cur = readDraining({ dir, now });
  writeJson(path.join(dir, DRAIN_FILE), { since: (cur && cur.since) || new Date(now).toISOString(), sha });
}
function clearDraining ({ dir = STAMP_DIR } = {}) {
  try { fs.unlinkSync(path.join(dir, DRAIN_FILE)); } catch { /* not draining */ }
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
  // lastWorkEnd: the end of the last call that RAN (answered < 400). Only it opens the quiet window: a call the
  // route refused (rate cap, spend cap, no identity, bad body) did nothing, so it must not hold a restart.
  const state = { pid: process.pid, inFlight: 0, takesInFlight: 0, oldestTakeStart: null, lastStart: null, lastEnd: null, lastWorkEnd: null, lastForegroundEnd: null, lastTakeEnd: null, lastRoute: null, lastWho: null };
  const takes = new Map();
  const save = () => { try { writeJson(file, state); } catch { /* never break a request over a stamp */ } };
  return (req, res, next) => {
    const p = (req.originalUrl || req.url || '').split('?')[0];
    if (!isWorkRequest(req.method, p, req.body)) return next();
    const isTake = TAKE_ROUTE.test(p);
    const draining = isTake ? null : readDraining({ dir });
    if (draining) {
      res.set('Retry-After', String(RETRY_AFTER_S));
      return res.status(503).json({ ok: false, code: 'POPTY_RESTARTING', retryAfterS: RETRY_AFTER_S, error: `Popty is restarting for a deploy (draining since ${draining.since}). Nothing was rendered, applied or spent: send this same call again in about ${Math.round(RETRY_AFTER_S / 60)} min.` });
    }
    const who = req.headers && (req.headers['x-agent-id'] || req.headers['x-service-name']);
    state.inFlight++; state.lastStart = new Date().toISOString(); state.lastRoute = p; state.lastWho = who ? String(who).slice(0, 80) : null;
    if (isTake) {
      takes.set(req, state.lastStart);
      state.takesInFlight = takes.size;
      state.oldestTakeStart = takes.values().next().value;
    }
    save();
    let done = false;
    const end = (finished = false) => {
      if (done) return; done = true;
      state.inFlight = Math.max(0, state.inFlight - 1); state.lastEnd = new Date().toISOString();
      if (res.statusCode < 400) {
        state.lastWorkEnd = state.lastEnd;
        if (p !== '/api/recording/enhancement/batch/next') state.lastForegroundEnd = state.lastEnd;
      }
      if (isTake) {
        takes.delete(req);
        state.takesInFlight = takes.size;
        state.oldestTakeStart = takes.values().next().value || null;
        if (finished && res.statusCode < 400) state.lastTakeEnd = state.lastEnd;
      }
      save();
    };
    res.on('finish', () => end(true)); res.on('close', () => end(false));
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
function judge ({ stamps, holds, now = Date.now(), quietMs = QUIET_MS, alive = pidAlive, unitActive = () => false, draining = null, foregroundOnly = false }) {
  const reasons = [];
  let holdActive = false;
  let boothActive = false;
  // Gate shut long enough that nothing admitted before it can still be on its way in: only in-flight work counts.
  const gateShut = !!(draining && draining.since && now - (Date.parse(draining.since) || now) >= DRAIN_SETTLE_MS);
  for (const s of stamps) {
    const live = s.pid && alive(s.pid);
    const by = s.lastWho ? ` by ${s.lastWho}` : '';
    const ts = (v) => (v ? Date.parse(v) || 0 : 0);
    // Old running processes have no per-kind count. Their last route is only a conservative fallback;
    // new stamps keep takes distinct even when a render/apply starts after the upload.
    const takesInFlight = 'takesInFlight' in s ? s.takesInFlight : (TAKE_ROUTE.test(s.lastRoute || '') ? s.inFlight : 0);
    const recentTake = s.lastTakeEnd && now - ts(s.lastTakeEnd) < TAKE_QUIET_MS;
    if (live && (takesInFlight > 0 || recentTake)) {
      boothActive = true;
      reasons.push(`${s.unit}: booth active (${takesInFlight > 0 ? `${takesInFlight} take(s) in flight${s.oldestTakeStart ? `; oldest started ${s.oldestTakeStart}` : ''}` : `take uploaded ${Math.round((now - ts(s.lastTakeEnd)) / 1000)} s ago`}); deploy deferred, render/apply gate stays open`);
    }
    if (live && s.inFlight > 0) { reasons.push(`${s.unit}: ${s.inFlight} render/apply/take request(s) in flight (${s.lastRoute}${by})`); continue; }
    if (gateShut) continue;
    // A stamp written by this code carries lastWorkEnd (null until a call has run); an older process's stamp does not.
    const last = foregroundOnly && 'lastForegroundEnd' in s ? ts(s.lastForegroundEnd) :
      'lastWorkEnd' in s ? ts(s.lastWorkEnd) : Math.max(ts(s.lastEnd), ts(s.lastStart));
    if (last && now - last < quietMs) reasons.push(`${s.unit}: render/apply call ${Math.round((now - last) / 1000)} s ago (${s.lastRoute}${by}); quiet after ${Math.round(quietMs / 60000)} min`);
  }
  for (const h of holds) {
    const until = h.until ? Date.parse(h.until) || 0 : 0;
    if (until && until <= now) continue;
    if (h.unit && !unitActive(h.unit)) continue;
    holdActive = true;
    reasons.push(`hold "${h.name}": ${h.reason || 'no reason given'}${h.unit ? ` (while ${h.unit} runs)` : ''}${until ? ` until ${new Date(until).toISOString()}` : ''}`);
  }
  // auto-deploy already clears draining.json for a hold. Reuse that same deferral path for the booth.
  return { busy: reasons.length > 0, reasons, holdActive: holdActive || boothActive, boothActive, gateShut };
}

function readDirJson (dir) {
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch { return []; }
  const out = [];
  for (const n of names) { try { out.push({ name: n.replace(/\.json$/, ''), ...JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')) }); } catch { /* half-written: next tick */ } }
  return out;
}

/** Live read of the stamp dir. `unitActive(unit)` is supplied by the caller (it knows systemctl scope). */
function drainState ({ dir = STAMP_DIR, now = Date.now(), quietMs = QUIET_MS, unitActive, foregroundOnly = false } = {}) {
  const stamps = readDirJson(dir).filter((s) => s.name !== 'draining').map((s) => ({ unit: s.name, ...s }));
  const holds = readDirJson(path.join(dir, 'holds'));
  return judge({ stamps, holds, now, quietMs, unitActive, foregroundOnly, draining: readDraining({ dir, now }) });
}

module.exports = { middleware, drainState, judge, isWorkRequest, isDryRun, writeJson, readDraining, markDraining, clearDraining, STAMP_DIR, QUIET_MS, WORK_ROUTE, TAKE_ROUTE, TAKE_QUIET_MS, RETRY_AFTER_S };
