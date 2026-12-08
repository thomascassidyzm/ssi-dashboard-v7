/**
 * Build lanes — at most N course builds run at once (N follows the box load gate: 4 green, 2 amber), across every course (cs #110·AR).
 *
 * WHY. 8 Dec 2026 06:51Z the auto-resume tick restarted glg, hin, pol and hrv inside three seconds
 * (#694·AQ): every start path asked only "is THIS course already building?", never "how many builds are
 * running?". The two-lane limit lived in an outside watcher that could not see Popty's own resumes.
 *
 * THE ONE GATE. startBuildTeam() in routes/build.cjs is the only function that spawns a build-team
 * builder — the page's Start, POST /build/team-start (watchers and agents), the auto-resume tick and the
 * queue drain all go through it — and it asks laneDecision() under one process-wide lock, so two starts
 * in the same second cannot both see a free lane.
 *
 * QUEUE, DON'T REFUSE. A start with no free lane is parked as a build_jobs row with status 'pending'
 * (the table's own "not yet running" state; its unique index allows one pending-or-running build-team
 * row per course, so a second press is the same queue place, not a second one). The per-minute tick
 * promotes the oldest pending rows as lanes free; promotion turns that same row into the running one.
 * Stop on a queued course takes it out of the queue. No schema change; survives a restart by construction.
 *
 * WHAT HOLDS A LANE. A running/stalled build-team row whose builder is alive on this machine FOUND BY
 * ITS JOB ID (the wrapper's command line carries /api/build/job-done/<id>, cs #522·AR) — or whose
 * recorded process (metadata.pid, written by every headless spawn since #482) is alive — or recorded on
 * another machine, which we cannot see, so it counts. The job-id handle means a lost pid write can no
 * longer hide a running build from the gate. A row with NO live builder does not hold a lane: live 8 Dec there were
 * build-team rows "running" since July and September (afr_for_eng, ita_for_cym, nan_for_eng) from before
 * process tracking; counting them would leave no lane free for ever.
 *
 * THE LANE COUNT FOLLOWS THE LOAD GATE (cs #483, r-2026-10-14 "server limits must adapt to actual load").
 * The box's one "can it take another heavy start?" gate is command-surface ops/box-room.cjs verdict() —
 * the same gauge landings, regenerations and Zenjin builds are admitted by (memory/swap PSI, MemAvailable
 * less the reserve, disk stall, CPU budget). Green → MAX_CONCURRENT_BUILDS_GREEN lanes (default 4);
 * amber, or the gauge unreadable → MAX_CONCURRENT_BUILDS (default 2, the old fixed count). It governs
 * STARTS only: going amber with 4 builds running kills nothing, it just queues the next start until the
 * running ones finish below the amber count. The gauge runs in a child process (its CPU sample sleeps
 * ~1.5 s and would block Popty's event loop) and is cached for BOX_GATE_TTL_MS.
 *
 * The decisions are pure and tested in build-lanes.test.cjs; build.cjs applies them.
 */

const { execFile } = require('child_process');
const os = require('os');
const path = require('path');

const DEFAULT_MAX_CONCURRENT_BUILDS = 2;
const DEFAULT_MAX_CONCURRENT_BUILDS_GREEN = 4;
const BOX_GATE_TTL_MS = 30 * 1000;

const posInt = (v, d) => { const n = parseInt(v, 10); return Number.isInteger(n) && n > 0 ? n : d; };

/** The amber (floor) lane count — the old fixed MAX_CONCURRENT_BUILDS. */
function maxConcurrentBuilds(env = process.env) {
  return posInt(env.MAX_CONCURRENT_BUILDS, DEFAULT_MAX_CONCURRENT_BUILDS);
}

/** Lanes for a load-gate reading: green → the green count (never below the floor), else the floor. */
function lanesFor(gate, env = process.env) {
  const floor = maxConcurrentBuilds(env);
  if (!gate || gate.green !== true) return floor;
  return Math.max(floor, posInt(env.MAX_CONCURRENT_BUILDS_GREEN, DEFAULT_MAX_CONCURRENT_BUILDS_GREEN));
}

let _gate = null, _gateAt = 0, _gateInflight = null;

/** Read the box's load gate (cached). Never throws; unreadable → { green: false }. */
function readBoxGate({ now = Date.now(), env = process.env } = {}) {
  if (_gate && now - _gateAt < BOX_GATE_TTL_MS) return Promise.resolve(_gate);
  if (_gateInflight) return _gateInflight;
  const boxRoom = env.CS_BOX_ROOM_PATH || path.join(env.CS_SURFACE_DIR || path.join(os.homedir(), 'command-surface'), 'ops', 'box-room.cjs');
  const code = `const v=require(${JSON.stringify(boxRoom)}).verdict({memGiB:2.5,cpu:3});process.stdout.write(JSON.stringify(v))`;
  _gateInflight = new Promise((resolve) => {
    execFile(process.execPath, ['-e', code], { timeout: 15000 }, (err, stdout) => {
      let g;
      try { const v = JSON.parse(stdout); g = { green: v.ok === true, why: v.why || '' }; }
      catch { g = { green: false, why: `load gate unreadable (${err ? err.message.split('\n')[0] : 'no answer'})` }; }
      g.at = new Date().toISOString();
      _gate = g; _gateAt = Date.now(); _gateInflight = null;
      resolve(g);
    });
  });
  return _gateInflight;
}

/**
 * ALLOWANCE PACING (cs #794·AR link C, Tom's brief: "it paces itself to kai-gmail's weekly allowance").
 * Builds bill the first account (claude-config FIRST_EMAIL, Kai's). Compare its weekly percent used with its
 * pro-rata share of the week (weeklyShare), with PACE_SLACK_PCT points either side:
 *   behind (used < share − slack) → the box gate's number, unchanged
 *   on pace (within ± slack)      → min(box, 2)
 *   ahead (used > share + slack)  → 1
 *   unreadable                    → the box number
 * Never 0: pace alone never pauses the builds, it only thins them. Pure; build-lanes applies it.
 */
function allowanceCap(box, usage, { now = Date.now() } = {}) {
  const cc = require('../../shared/claude-config.cjs');
  const g = usage ? usage[cc.FIRST_EMAIL] : null;
  const pct = cc.weeklyPct(g);
  const share = cc.weeklyShare(g, now);
  const reset = g && g.weekly_all_resets_at ? g.weekly_all_resets_at : null;
  const base = { account: cc.FIRST_EMAIL, used_pct: pct, share_pct: share === null ? null : Math.round(share * 10) / 10, left_pct: pct === null ? null : Math.max(0, 100 - pct), resets_at: reset, slack: cc.PACE_SLACK_PCT, box };
  if (pct === null || share === null) return { ...base, pace: 'unknown', lanes: box };
  if (pct < share - cc.PACE_SLACK_PCT) return { ...base, pace: 'behind', lanes: box };
  if (pct <= share + cc.PACE_SLACK_PCT) return { ...base, pace: 'on pace', lanes: Math.max(1, Math.min(box, 2)) };
  return { ...base, pace: 'ahead', lanes: 1 };
}

let _allowance = null;

/** The allowance reading, read fresh each call (a small local file). Never throws. */
function readAllowance(box, now = Date.now()) {
  let usage = null;
  try { usage = require('../../shared/claude-config.cjs').readUsage(); } catch { usage = null; }
  _allowance = { ...allowanceCap(box, usage, { now }), at: new Date(now).toISOString() };
  return _allowance;
}

function lastAllowance() { return _allowance; }

/** Live lane count: follows the load gate, capped by Kai's weekly allowance pace. Never below 1. */
async function currentMaxBuilds(env = process.env) {
  const box = lanesFor(await readBoxGate({ env }), env);
  if (env.BUILD_ALLOWANCE_PACING === '0') return box;
  return readAllowance(box).lanes;
}

/** Last known lane count without waiting (status displays); floor until the gate has been read once. */
function lastMaxBuilds(env = process.env) {
  const box = lanesFor(_gate, env);
  return _allowance && env.BUILD_ALLOWANCE_PACING !== '0' ? Math.min(box, _allowance.lanes) : box;
}

function lastBoxGate() { return _gate; }

/**
 * Does this running/stalled row hold a lane? `isAlive(pid)`, `machine` and `liveJobIds` (job ids with a
 * live builder on this machine, from liveBuildersByJobId) come from the caller.
 */
function holdsLane(job, { machine = null, isAlive = () => true, liveJobIds = null } = {}) {
  if (!job || !['running', 'stalled'].includes(job.status)) return false;
  if (liveJobIds && liveJobIds.has(job.id)) return true;
  const pid = job.metadata?.pid;
  if (!Number.isInteger(pid)) return false;
  if (job.machine_name && machine && job.machine_name !== machine) return true;
  return isAlive(pid);
}

/** Pending build-team rows, oldest first (queued_at, then created_at). */
function queueOrder(pending = []) {
  const key = (j) => j.metadata?.queued_at || j.created_at || '';
  return [...pending].sort((a, b) => String(key(a)).localeCompare(String(key(b))));
}

/**
 * May `courseCode` start now?
 *   { run: true }                              — a lane is free and nobody is ahead in the queue
 *   { run: false, position, ahead, running }   — queue it (position is 1-based, counting itself)
 * First come, first served: a fresh start does not jump courses already waiting; a queued course
 * starts when a lane is free and every course ahead of it has started.
 */
function laneDecision({ courseCode, lanesHeld = 0, queued = [], max = DEFAULT_MAX_CONCURRENT_BUILDS }) {
  const order = queueOrder(queued).map((j) => j.course_code);
  const idx = order.indexOf(courseCode);
  const ahead = idx === -1 ? order.length : idx;
  const free = max - lanesHeld;
  if (free > ahead) return { run: true, lanesHeld, max };
  return { run: false, position: ahead + 1, ahead, lanesHeld, max };
}

/** Which queued rows to promote now, oldest first. */
function toPromote({ lanesHeld = 0, queued = [], max = DEFAULT_MAX_CONCURRENT_BUILDS }) {
  return queueOrder(queued).slice(0, Math.max(0, max - lanesHeld));
}

function describeQueued({ courseCode, position, lanesHeld, max }) {
  return `${courseCode} is queued (place ${position}): ${lanesHeld} of ${max} build lanes are in use. It starts by itself when a lane frees.`;
}

module.exports = { DEFAULT_MAX_CONCURRENT_BUILDS, DEFAULT_MAX_CONCURRENT_BUILDS_GREEN, maxConcurrentBuilds, lanesFor, readBoxGate, currentMaxBuilds, lastMaxBuilds, lastBoxGate, allowanceCap, readAllowance, lastAllowance, holdsLane, queueOrder, laneDecision, toPromote, describeQueued };
