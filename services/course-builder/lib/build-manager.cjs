/**
 * Build manager — tracks running build jobs (translate + decompose).
 * No auto-advancing, no auto-spawning. Human controls everything.
 */

let buildManagerInterval = null;

/**
 * Per-job backoff for the PROGRESS COUNT query (Step 1 below).
 *
 * The tick stays at BUILD_CHECK_INTERVAL_MS because `last_heartbeat` is a
 * liveness signal downstream (production-api's stall check + the detective
 * brief both call a job stalled at >5 min without a heartbeat) — widening the
 * tick would fake stalls. What gets widened is the expensive part: the
 * count-seeds query. A job whose count is unchanged is re-counted at
 * 2x the previous delay, capped; any change resets it to the base delay.
 *
 * Why: jobs are never auto-killed here (see Step 3), so `running` rows
 * accumulate and get counted forever — live 2026-08-04 there were 10 running
 * jobs, the oldest started 2026-05-18 and 3 of them `final-pass`, so the
 * approved-seed count ran every 30s for weeks against an answer that had not
 * moved in a month. That poll is ~988k calls of the measured DB load.
 */
const progressBackoff = new Map(); // job.id -> { nextCheckAt, delayMs }

/** Passes whose progress comes from a DB count (i.e. the ones worth backing off). */
const COUNTING_PASSES = new Set(['translate', 'build-team', 'decompose', 'final-pass']);

/**
 * Check if a claude agent process is still running for a given course.
 * Looks for 'claude --model' processes whose command line includes the course code.
 */
function isAgentRunningForCourse(courseCode) {
  try {
    const { execSync } = require('child_process');
    const output = execSync(`pgrep -af "claude --model" 2>/dev/null || true`, { encoding: 'utf8' });
    return output.includes(courseCode);
  } catch (e) {
    return false;
  }
}

/**
 * Get current progress for a course (seeds with decomposed_at).
 */
async function getBuildProgress(ctx, courseCode) {
  // The two reads are independent: run them together (cs #794·AR, status under build load).
  const [{ data: courseData }, { count: completedSeeds }] = await Promise.all([
    ctx.supabase.from('courses').select('seed_count').eq('course_code', courseCode).single(),
    ctx.supabase.from('course_seeds').select('*', { count: 'exact', head: true })
      .eq('course_code', courseCode).not('decomposed_at', 'is', null),
  ]);

  const totalSeeds = courseData?.seed_count || 300;

  return {
    completed: completedSeeds || 0,
    total: totalSeeds,
    isComplete: (completedSeeds || 0) >= totalSeeds,
  };
}

/**
 * Helper to update build_jobs table (fire-and-forget).
 */
async function updateBuildJobDb(ctx, buildJobId, updates) {
  if (!buildJobId) return;
  try {
    const { error } = await ctx.supabase
      .from('build_jobs')
      .update(updates)
      .eq('id', buildJobId);
    if (error) {
      console.error(`[BUILD] DB update failed for job ${buildJobId}:`, error.message);
    }
  } catch (err) {
    console.error(`[BUILD] Unexpected DB error for job ${buildJobId}:`, err.message);
  }
}

/**
 * Check build progress and update DB. No auto-advance — just track progress.
 */
async function checkBuilds(ctx) {
  let runningJobs = [];
  try {
    const { data, error } = await ctx.supabase
      .from('build_jobs')
      .select('*')
      .eq('status', 'running');

    if (error) {
      console.error('[BUILD] DB query failed:', error.message);
      return;
    }
    runningJobs = data || [];
  } catch (err) {
    console.error('[BUILD] DB error:', err.message);
    return;
  }

  // Drop backoff state for jobs that are no longer running.
  const runningIds = new Set(runningJobs.map((j) => j.id));
  for (const id of progressBackoff.keys()) {
    if (!runningIds.has(id)) progressBackoff.delete(id);
  }

  if (runningJobs.length === 0) return;

  for (const job of runningJobs) {
    const courseCode = job.course_code;
    const now = new Date();
    const minutesSinceStart = (now - new Date(job.started_at)) / 60000;

    try {
      // --- Step 1: Get current DB progress for this course ---
      let currentProgress = 0;
      let target = job.total_seeds || 300;

      // Backed-off jobs skip the count entirely: heartbeat only, no
      // progress/completion write (writing a stale count would be a lie).
      const backoff = progressBackoff.get(job.id);
      if (COUNTING_PASSES.has(job.pass) && backoff && now.getTime() < backoff.nextCheckAt) {
        await ctx.supabase
          .from('build_jobs')
          .update({ last_heartbeat: now.toISOString() })
          .eq('id', job.id);
        continue;
      }

      if (job.pass === 'translate') {
        const { count } = await ctx.supabase
          .from('course_seeds')
          .select('*', { count: 'exact', head: true })
          .eq('course_code', courseCode)
          .not('target_text', 'is', null)
          .neq('target_text', '');
        currentProgress = count || 0;
        target = job.total_seeds || 668;
      } else if (job.pass === 'build-team' || job.pass === 'decompose') {
        const p = await getBuildProgress(ctx, courseCode);
        currentProgress = p.completed;
      } else if (job.pass === 'final-pass') {
        // Count approved seeds as progress
        const { count } = await ctx.supabase
          .from('course_seeds')
          .select('*', { count: 'exact', head: true })
          .eq('course_code', courseCode)
          .not('approved_at', 'is', null);
        currentProgress = count || 0;
      } else if (job.pass === 'backfill-phrases') {
        // Progress tracked via activity log in metadata — use seeds_completed
        currentProgress = job.seeds_completed || 0;
      }

      // --- Step 2: Update heartbeat + progress in DB ---
      const progressChanged = currentProgress !== (job.seeds_completed || 0);

      if (COUNTING_PASSES.has(job.pass)) {
        const baseMs = ctx.config.BUILD_PROGRESS_MIN_INTERVAL_MS || 60000;
        const maxMs = ctx.config.BUILD_PROGRESS_MAX_INTERVAL_MS || 900000;
        const prevDelay = progressBackoff.get(job.id)?.delayMs || 0;
        const delayMs = progressChanged ? baseMs : Math.min(Math.max(prevDelay * 2, baseMs), maxMs);
        progressBackoff.set(job.id, { delayMs, nextCheckAt: now.getTime() + delayMs });
      }
      const updates = {
        current_seed: currentProgress,
        seeds_completed: currentProgress,
        last_heartbeat: now.toISOString(),
      };
      if (progressChanged) {
        updates.last_progress_at = now.toISOString();
      }
      await ctx.supabase.from('build_jobs').update(updates).eq('id', job.id);

      // --- Step 3: Check completion ---
      // Only mark complete when target is reached. Never kill jobs —
      // the job-done curl handles agent exit, dashboard shows stall warnings,
      // user clicks Stop manually if needed.
      if (currentProgress >= target && target > 0) {
        console.log(`[BUILD] ${job.pass.toUpperCase()} COMPLETE: ${courseCode} (${currentProgress}/${target})`);
        await ctx.supabase.from('build_jobs').update({
          status: 'complete',
          current_seed: currentProgress,
          seeds_completed: currentProgress,
          completed_at: now.toISOString(),
        }).eq('id', job.id);
      }

    } catch (err) {
      console.error(`[BUILD] Error checking ${courseCode}:`, err.message);
    }
  }
}

function startBuildManager(ctx) {
  if (buildManagerInterval) return;
  console.log('[BUILD] Starting build manager loop...');
  buildManagerInterval = setInterval(() => checkBuilds(ctx), ctx.config.BUILD_CHECK_INTERVAL_MS || 30000);
}

function stopBuildManager() {
  if (buildManagerInterval) {
    clearInterval(buildManagerInterval);
    buildManagerInterval = null;
    progressBackoff.clear();
    console.log('[BUILD] Build manager stopped');
  }
}

/**
 * Stop every running/stalled job for a course — and actually end it (job #482).
 * Before #482 this only flipped build_jobs.status: the orchestrator kept building, and a
 * course with two running rows (a double Start) made `.single()` fail, so Stop said "No
 * active build" while two orchestrators ran. Now each row's recorded process tree is killed,
 * the row records stop_reason 'human' and who stopped it, and a usage-limit pause waiting
 * to auto-resume is cancelled (Stop on a paused build means "don't restart it").
 */
async function stopBuild(ctx, courseCode, { by = null } = {}) {
  const { killProcessTree, ownsPid, liveBuildersByJobId } = require('./build-job-runtime.cjs');
  const now = new Date().toISOString();
  try {
    const { data: jobs, error } = await ctx.supabase
      .from('build_jobs')
      .select('id, status, metadata, machine_name')
      .eq('course_code', courseCode)
      .in('status', ['running', 'stalled']);
    if (error) return { ok: false, error: error.message };

    const stopped = [];
    const builders = liveBuildersByJobId(); // cs #522·AR: a row with no (or a stale) pid is still found by job id
    for (const job of jobs || []) {
      let kill = { wasAlive: false, killed: [], survivors: [] };
      const pid = builders.get(job.id) ?? (ownsPid(ctx, job) ? job.metadata.pid : null);
      if (pid) kill = await killProcessTree(pid);
      await ctx.supabase.from('build_jobs').update({
        status: 'stopped',
        completed_at: now,
        stop_requested: true,
        metadata: { ...(job.metadata || {}), stop_reason: 'human', stopped_by: by, process_killed: kill.wasAlive, kill_survivors: kill.survivors },
      }).eq('id', job.id);
      stopped.push({ job_id: job.id, process_killed: kill.wasAlive, survivors: kill.survivors, pid_known: !!pid });
    }

    // A build waiting for a free lane (cs #110·AR, lib/build-lanes.cjs): Stop takes it out of the queue.
    const { data: queuedRows } = await ctx.supabase
      .from('build_jobs')
      .select('id, metadata')
      .eq('course_code', courseCode)
      .eq('pass', 'build-team')
      .eq('status', 'pending');
    const dequeued = [];
    for (const q of queuedRows || []) {
      await ctx.supabase.from('build_jobs').update({
        status: 'stopped', completed_at: now, stop_requested: true,
        metadata: { ...(q.metadata || {}), stop_reason: 'human', stopped_by: by, dequeued: true },
      }).eq('id', q.id).eq('status', 'pending');
      dequeued.push(q.id);
    }

    // A paused build waiting on its usage-limit reset: Stop cancels the automatic restart.
    const cancelled = await cancelScheduledResumes(ctx, courseCode, { by });

    invalidateBuildStatus(courseCode);
    ctx.activeBuilds.delete(courseCode);
    ctx.courseActivity.delete(courseCode);
    ctx.agentHeartbeats.delete(courseCode);
    // Never stop the manager loop here (cs #311·AQ): nothing populates ctx.activeBuilds any more
    // (team-start tracks builds in build_jobs), so "size === 0" was always true and one Stop on any
    // course switched off the 30s progress/completion loop for EVERY running build until Popty
    // restarted. checkBuilds already returns early when no build_jobs row is running.

    if (!stopped.length && !cancelled.length && !dequeued.length) return { ok: false, error: 'No active build for this course' };
    const legacy = stopped.filter((s) => !s.pid_known).length;
    const message = [
      stopped.length ? `Build stopped${stopped.some((s) => s.process_killed) ? ' and its builder process ended' : ''}` : null,
      dequeued.length ? 'taken out of the build queue' : null,
      cancelled.length ? 'automatic resume cancelled' : null,
      legacy ? `${legacy} job(s) started before process tracking: marked stopped, but no process was recorded to end` : null,
    ].filter(Boolean).join('; ');
    return { ok: true, success: true, course_code: courseCode, job_id: stopped[0]?.job_id || dequeued[0] || null, stopped, dequeued, cancelled_resumes: cancelled, message };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/** Usage-limit stops for this course still waiting to restart. */
async function scheduledResumes(ctx, courseCode) {
  const { data } = await ctx.supabase
    .from('build_jobs')
    .select('id, status, metadata, total_seeds, completed_at, course_code, pass')
    .eq('course_code', courseCode)
    .eq('status', 'stopped')
    .order('completed_at', { ascending: false })
    .limit(10);
  return (data || []).filter((j) => j.metadata?.auto_resume?.state === 'scheduled');
}

async function cancelScheduledResumes(ctx, courseCode, { by = null, reason = 'cancelled' } = {}) {
  const pending = await scheduledResumes(ctx, courseCode);
  for (const j of pending) {
    await ctx.supabase.from('build_jobs').update({
      metadata: { ...j.metadata, auto_resume: { ...j.metadata.auto_resume, state: reason, cancelled_by: by, cancelled_at: new Date().toISOString() } },
    }).eq('id', j.id);
  }
  return pending.map((j) => j.id);
}

/**
 * Status for the Course Manager page. Besides the running job (as before), `last_stop`
 * says how the most recent finished job ended, in plain English (job #482) — so a paused,
 * crashed or limit-stopped build is visible instead of looking like "never started".
 * A running row whose recorded process has vanished is finalized here (process_gone), so a
 * builder that died without calling /build/job-done does not show as running forever.
 */
async function readBuildStatus(ctx, courseCode) {
  const { describeStop } = require('./build-stop-reason.cjs');
  const { finalizeJob, liveBuildersByJobId, builderGone } = require('./build-job-runtime.cjs');
  // Every read this answer needs, at once (cs #794·AR): they were six round trips in a row — 1.3-3.7 s idle,
  // 5-60 s with four builders submitting. The queue and last-stop reads are wasted while a build runs, but a
  // parallel read costs less than a sequential wait.
  const settle = (q) => q.then((r) => r, () => ({ data: null }));
  const [progress, runningRes, pendingRes, lastRes] = await Promise.all([
    getBuildProgress(ctx, courseCode),
    settle(ctx.supabase.from('build_jobs').select('*').eq('course_code', courseCode)
      .in('status', ['running', 'stalled']).order('started_at', { ascending: false })),
    settle(ctx.supabase.from('build_jobs').select('*').eq('pass', 'build-team').eq('status', 'pending')),
    settle(ctx.supabase.from('build_jobs').select('*').eq('course_code', courseCode)
      .in('status', ['stopped', 'complete', 'failed']).order('completed_at', { ascending: false, nullsFirst: false }).limit(1)),
  ]);
  const running = runningRes?.data || [];

  // Lazily settle rows whose process is gone.
  const alive = [];
  const builders = liveBuildersByJobId();
  for (const job of running) {
    if (builderGone(ctx, job, builders)) {
      await finalizeJob(ctx, job, { reasonIfSilent: 'process_gone', decideResume: ctx.decideBuildResume });
    } else alive.push(job);
  }
  const dbJob = alive[0] || null;

  // Waiting for a free build lane (cs #110·AR): place in the queue, oldest first.
  let queued = null;
  if (!dbJob) {
    try {
      const { queueOrder, lastMaxBuilds: maxConcurrentBuilds } = require('./build-lanes.cjs');
      const order = queueOrder(pendingRes?.data || []);
      const idx = order.findIndex((j) => j.course_code === courseCode);
      if (idx !== -1) {
        const q = order[idx];
        queued = {
          job_id: q.id, position: idx + 1, queued_at: q.metadata?.queued_at || q.created_at || null,
          queued_by: q.metadata?.queued_by || null, max_lanes: maxConcurrentBuilds(),
          message: `Queued (place ${idx + 1}): waiting for one of the ${maxConcurrentBuilds()} build lanes. It starts by itself.`,
        };
      }
    } catch (e) { /* queue unknown */ }
  }

  let lastStop = null;
  if (!dbJob) {
    try {
      // A row settled just above (builder gone) is newer than the parallel read: re-read only then.
      let data = lastRes?.data;
      if (alive.length < running.length) {
        ({ data } = await ctx.supabase.from('build_jobs').select('*').eq('course_code', courseCode)
          .in('status', ['stopped', 'complete', 'failed']).order('completed_at', { ascending: false, nullsFirst: false }).limit(1));
      }
      const j = data && data[0];
      if (j) {
        const completed = j.metadata?.seeds_at_stop ?? null;
        lastStop = {
          job_id: j.id,
          pass: j.pass,
          status: j.status,
          stop_reason: j.metadata?.stop_reason || (j.status === 'complete' ? 'done' : null),
          stopped_at: j.completed_at,
          seeds_at_stop: completed,
          total_seeds: j.total_seeds,
          reset_at: j.metadata?.reset_at || null,
          auto_resume: j.metadata?.auto_resume || null,
          message: describeStop(j, { completed }),
        };
      }
    } catch (e) { /* no history */ }
  }

  return {
    course_code: courseCode,
    active: !!dbJob,
    running_jobs: alive.length,
    progress,
    build: dbJob ? {
      status: dbJob.status,
      pass: dbJob.pass,
      job_id: dbJob.id,
      started_at: dbJob.started_at,
      total_seeds: dbJob.total_seeds || progress.total,
      account: dbJob.metadata?.account || null,
      pid: dbJob.metadata?.pid ?? null,
      builder_live_pid: builders.get(dbJob.id) ?? null,
    } : null,
    last_stop: lastStop,
    queued,
    paused: !!(lastStop && lastStop.auto_resume && ['scheduled', 'starting'].includes(lastStop.auto_resume.state)),
    // Parked (cs #794·AR): the supervisor has stopped restarting this course and lastStop.message says why.
    parked: lastStop && lastStop.auto_resume?.state === 'parked'
      ? { on: lastStop.auto_resume.parked_on || null, cause: lastStop.auto_resume.cause || null, at: lastStop.auto_resume.parked_at || null }
      : null,
  };
}

/**
 * GET /build/status is polled by every open Course Manager tab and by the build supervisor. One answer per
 * course is shared for STATUS_TTL_MS and concurrent asks wait on the same read (single flight), so ten tabs
 * cost one set of reads, not ten (cs #794·AR). Anything that changes a build's state calls
 * invalidateBuildStatus(course), so a Start or Stop is seen on the next ask.
 */
const STATUS_TTL_MS = 5000;
const statusCache = new Map(); // course -> { at, promise }
function getBuildStatus(ctx, courseCode, { fresh = false } = {}) {
  const hit = statusCache.get(courseCode);
  if (!fresh && hit && Date.now() - hit.at < STATUS_TTL_MS) return hit.promise;
  const entry = { at: Date.now(), promise: null };
  entry.promise = readBuildStatus(ctx, courseCode).catch((e) => {
    if (statusCache.get(courseCode) === entry) statusCache.delete(courseCode);
    throw e;
  });
  statusCache.set(courseCode, entry);
  return entry.promise;
}
function invalidateBuildStatus(courseCode) { if (courseCode) statusCache.delete(courseCode); else statusCache.clear(); }

module.exports = {
  invalidateBuildStatus,
  getBuildProgress,
  updateBuildJobDb,
  checkBuilds,
  startBuildManager,
  stopBuildManager,
  stopBuild,
  getBuildStatus,
  scheduledResumes,
  cancelScheduledResumes,
};
