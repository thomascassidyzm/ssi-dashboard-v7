/**
 * Build job runtime — the I/O half of job #482's stop-reason work: is the builder process
 * alive, kill it, read this run's slice of its log, and write how the job ended.
 * The decisions are in build-stop-reason.cjs (pure, tested); this file applies them.
 *
 * Every headless spawn records, in build_jobs.metadata:
 *   pid         the detached `bash -c` that runs claude; detached ⇒ it leads its own
 *               process group, so -pid reaches claude, its subagents and their tools
 *   log_file    the appended per-course log (logs/<Label>-<course>.log)
 *   log_offset  the log's size before this run, so a finished run is judged on ITS
 *               output only — the fry log holds three runs, and run 1's background-kill
 *               line would otherwise colour every later run
 *   account     the SSi Claude account the spawn billed (claude@ or kai-gmail)
 */

const fs = require('fs');
const { execFileSync } = require('child_process');
const { classifyBuildExit, describeStop } = require('./build-stop-reason.cjs');

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 1) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

/** Every descendant pid of `root` (from `ps`), deepest last. */
function descendants(root) {
  let out = '';
  try { out = execFileSync('ps', ['-e', '-o', 'pid=,ppid='], { encoding: 'utf8' }); } catch { return []; }
  const kids = new Map();
  for (const line of out.split('\n')) {
    const [p, pp] = line.trim().split(/\s+/).map(Number);
    if (!p) continue;
    if (!kids.has(pp)) kids.set(pp, []);
    kids.get(pp).push(p);
  }
  const found = [];
  const stack = [root];
  while (stack.length) {
    for (const k of kids.get(stack.pop()) || []) { found.push(k); stack.push(k); }
  }
  return found;
}

/**
 * Kill the orchestrator and everything under it. SIGTERM to the process group and to every
 * descendant (a tool may have started its own group), then SIGKILL whatever is left after
 * `graceMs`. Resolves to { killed: [pids], survivors: [pids] }.
 */
async function killProcessTree(pid, { graceMs = 5000 } = {}) {
  if (!isProcessAlive(pid)) return { killed: [], survivors: [], wasAlive: false };
  const tree = [pid, ...descendants(pid)];
  const signal = (sig) => {
    try { process.kill(-pid, sig); } catch { /* not a group leader, or already gone */ }
    for (const p of tree) { try { process.kill(p, sig); } catch { /* gone */ } }
  };
  signal('SIGTERM');
  const deadline = Date.now() + graceMs;
  while (Date.now() < deadline && tree.some(isProcessAlive)) await new Promise((r) => setTimeout(r, 200));
  if (tree.some(isProcessAlive)) signal('SIGKILL');
  await new Promise((r) => setTimeout(r, 200));
  return { killed: tree, survivors: tree.filter(isProcessAlive), wasAlive: true };
}

/** This run's output: the log from `offset` on, capped to the last `maxBytes`. */
function readLogSince(file, offset = 0, maxBytes = 256 * 1024) {
  if (!file) return '';
  try {
    const size = fs.statSync(file).size;
    const start = Math.max(Number(offset) || 0, size - maxBytes, 0);
    if (start >= size) return '';
    const fd = fs.openSync(file, 'r');
    try {
      const buf = Buffer.alloc(size - start);
      fs.readSync(fd, buf, 0, buf.length, start);
      return buf.toString('utf8');
    } finally { fs.closeSync(fd); }
  } catch { return ''; }
}

/**
 * FIND A BUILDER BY ITS JOB ID (cs #522·AR). Every build spawn wraps its command in withJobDone()
 * (routes/build.cjs), so the detached `bash -c` that runs claude carries `/api/build/job-done/<job id>`
 * in its own command line. That makes the job id a second handle on the builder, independent of
 * metadata.pid: a row whose pid write was lost, or a start path that never wrote one, is still found.
 * Linux /proc only; elsewhere (or unreadable) it returns an empty map and callers fall back to the pid.
 */
const JOB_DONE_RE = /\/api\/build\/job-done\/([0-9a-fA-F-]{8,})/;

/** The build job id a process command line belongs to, or null. */
function jobIdInCmdline(cmdline) {
  const m = JOB_DONE_RE.exec(String(cmdline || ''));
  return m ? m[1] : null;
}

/**
 * Pure half: [{ pid, ppid, cmdline }] → Map(jobId → pid of the topmost matching process). The bash
 * wrapper and the curl it runs at the very end both carry the id; the topmost one (whose parent does not
 * carry the same id) is the wrapper — the process metadata.pid records.
 */
function buildersFromProcs(procs = []) {
  const byJob = new Map();
  for (const p of procs) {
    const id = jobIdInCmdline(p.cmdline);
    if (!id) continue;
    if (!byJob.has(id)) byJob.set(id, []);
    byJob.get(id).push(p);
  }
  const out = new Map();
  for (const [id, list] of byJob) {
    const pids = new Set(list.map((p) => p.pid));
    const top = list.filter((p) => !pids.has(p.ppid)).sort((a, b) => a.pid - b.pid)[0] || list[0];
    out.set(id, top.pid);
  }
  return out;
}

/** Live builders on this machine, by job id. Never throws. */
function liveBuildersByJobId({ procDir = '/proc' } = {}) {
  let names;
  try { names = fs.readdirSync(procDir); } catch { return new Map(); }
  const procs = [];
  for (const n of names) {
    if (!/^\d+$/.test(n)) continue;
    try {
      const cmdline = fs.readFileSync(`${procDir}/${n}/cmdline`, 'utf8').replace(/\0/g, ' ');
      if (!cmdline.includes('/api/build/job-done/')) continue;
      const stat = fs.readFileSync(`${procDir}/${n}/stat`, 'utf8');
      const ppid = parseInt(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1], 10);
      procs.push({ pid: Number(n), ppid, cmdline });
    } catch { /* gone, or not ours to read */ }
  }
  return buildersFromProcs(procs);
}

/**
 * Has this job's builder gone? Only when its recorded pid is ours and dead AND no live process carries
 * its job id — a stale or wrong pid must never settle (and so re-start) a build that is still running.
 */
function builderGone(ctx, job, live = liveBuildersByJobId(), now = Date.now()) {
  if (live.has(job.id)) return false;
  if (ownsPid(ctx, job)) return !isProcessAlive(job.metadata.pid);
  return pidlessZombie(ctx, job, now);
}

/**
 * A ROW WITH NO PID IS NOT RUNNING FOR EVER (cs #794·AR). kor_for_eng has said "running" since July: its row
 * predates process tracking, so it has no pid, and "pid unknown" used to mean "never gone" — the row showed
 * as a live build on every status read for five months. Every builder started since #482 records its pid and
 * carries its job id on its command line, so a row on THIS machine (or with no machine) that no live process
 * claims by job id, with no pid and nothing heard for PIDLESS_GRACE_MS, has no builder: settle it like any
 * vanished one. The grace covers the seconds between a start's row insert and its pid write many times over.
 */
const PIDLESS_GRACE_MS = 6 * 3600e3;
function pidlessZombie(ctx, job, now = Date.now()) {
  if (Number.isInteger(job?.metadata?.pid)) return false;
  if (job.machine_name && ctx.MACHINE_NAME && job.machine_name !== ctx.MACHINE_NAME) return false;
  // Not last_heartbeat: build-manager's checkBuilds stamps that on EVERY running row every 30 s, dead or alive.
  // last_progress_at moves only when the course's seed count moves.
  const last = Math.max(Date.parse(job.last_progress_at || 0) || 0, Date.parse(job.started_at || 0) || 0);
  return now - last > PIDLESS_GRACE_MS;
}

/** Is this job's recorded process ours to check (same machine, pid known)? */
function ownsPid(ctx, job) {
  const pid = job?.metadata?.pid;
  return Number.isInteger(pid) && (!job.machine_name || !ctx.MACHINE_NAME || job.machine_name === ctx.MACHINE_NAME);
}

/**
 * Write how a job ended. Called by /build/job-done (the shell wrapper, with the exit code)
 * and by the liveness sweep (process vanished, exit code unknown). Only acts on a job that
 * is still running/stalled, so a human Stop already recorded is never overwritten.
 * `decideResume(job, outcome)` (optional) returns an auto_resume block for usage-limit stops.
 */
// Stops the service may restart by itself. usage_limit / weekly_pace wait for their reset; the
// mid-course exits (a builder that ended on held seeds, was reaped, or vanished) restart only
// when the run itself built seeds — decideBuildResume (routes/build.cjs) holds that rule (cs #558).
const RESUMABLE_STOPS = new Set(['usage_limit', 'weekly_pace', 'ended_early', 'background_kill', 'process_gone', 'stuck']);

async function finalizeJob(ctx, job, { exitCode = null, now = new Date(), reasonIfSilent = null, decideResume = null } = {}) {
  if (!job || !['running', 'stalled'].includes(job.status)) return { ok: true, already: job?.status };
  const meta = job.metadata || {};
  const logText = readLogSince(meta.log_file, meta.log_offset);
  let completed = 0, total = job.total_seeds || 0;
  try {
    const p = await require('./build-manager.cjs').getBuildProgress(ctx, job.course_code);
    completed = p.completed || 0;
    total = job.total_seeds || p.total || 0;
  } catch { /* progress unknown → classify as not finished */ }

  let outcome = classifyBuildExit({ logText, exitCode, completed, total, pass: job.pass, now });
  if (reasonIfSilent && outcome.stop_reason === 'ended_early') outcome = { ...outcome, stop_reason: reasonIfSilent };

  const newMeta = {
    ...meta,
    stop_reason: outcome.stop_reason,
    exit_code: exitCode,
    seeds_at_stop: completed,
    detail: outcome.detail || null,
    reset_at: outcome.reset_at || null,
    usage_limit: outcome.limit || null,
  };
  if (RESUMABLE_STOPS.has(outcome.stop_reason) && typeof decideResume === 'function') {
    newMeta.auto_resume = decideResume({ ...job, metadata: newMeta }, outcome, now);
  }
  const update = {
    status: outcome.status,
    completed_at: now.toISOString(),
    seeds_completed: completed,
    metadata: newMeta,
    error_message: outcome.status === 'complete' ? null : (outcome.detail || outcome.stop_reason),
  };
  // Conditional on status so a Stop that lands between our read and this write wins.
  await ctx.supabase.from('build_jobs').update(update).eq('id', job.id).in('status', ['running', 'stalled']);
  try { require('./build-manager.cjs').invalidateBuildStatus(job.course_code); } catch { /* status cache optional */ }
  const finished = { ...job, ...update };
  return { ok: true, outcome, job: finished, message: describeStop(finished, { completed, now }) };
}

module.exports = { RESUMABLE_STOPS, PIDLESS_GRACE_MS, isProcessAlive, killProcessTree, readLogSince, finalizeJob, ownsPid, descendants, jobIdInCmdline, buildersFromProcs, liveBuildersByJobId, builderGone, pidlessZombie };
