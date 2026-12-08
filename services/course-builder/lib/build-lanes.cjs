/**
 * Build lanes — at most MAX_CONCURRENT_BUILDS course builds run at once, across every course (cs #110·AR).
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
 * WHAT HOLDS A LANE. A running/stalled build-team row whose builder process is recorded (metadata.pid,
 * written by every headless spawn since #482) and is alive — or recorded on another machine, which we
 * cannot see, so it counts. A row with NO recorded process does not hold a lane: live 8 Dec there were
 * build-team rows "running" since July and September (afr_for_eng, ita_for_cym, nan_for_eng) from before
 * process tracking; counting them would leave no lane free for ever.
 *
 * The decisions are pure and tested in build-lanes.test.cjs; build.cjs applies them.
 */

const DEFAULT_MAX_CONCURRENT_BUILDS = 2;

function maxConcurrentBuilds(env = process.env) {
  const n = parseInt(env.MAX_CONCURRENT_BUILDS, 10);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_MAX_CONCURRENT_BUILDS;
}

/**
 * Does this running/stalled row hold a lane? `isAlive(pid)` and `machine` come from the caller.
 */
function holdsLane(job, { machine = null, isAlive = () => true } = {}) {
  if (!job || !['running', 'stalled'].includes(job.status)) return false;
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

module.exports = { DEFAULT_MAX_CONCURRENT_BUILDS, maxConcurrentBuilds, holdsLane, queueOrder, laneDecision, toPromote, describeQueued };
