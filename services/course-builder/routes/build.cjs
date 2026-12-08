/**
 * Build routes — translate, decompose, stop, status, seed-grid, rebuild (wipe only).
 * No auto-spawning. No checkpoints. No old pipeline stages.
 */

const { Router } = require('express');
const fs = require('fs');
const path = require('path');
const { getBuildProgress, stopBuild, getBuildStatus } = require('../lib/build-manager.cjs');
const { loadGenderVariantLicence, isLicensedGenderVariant } = require('../lib/validation.cjs');
const { spawnInTerminal } = require('../lib/agent-spawner.cjs');
const { bumpCourseVersion } = require('../../shared/course-version.cjs');
const { snapshotSeeds, listSnapshots, restoreSnapshot, withSeedLocks } = require('../lib/redo-snapshot.cjs');
const { findStuckRedoSeeds } = require('../lib/redo-watchdog.cjs');
const { liveBlocker, setHold, currentHold, loadOpenEntries, overlapping, enqueueRedo, queueStatus, cancelQueuedRedo, performRedo, drainNow } = require('../lib/redo-queue.cjs');
const { emitProgress } = require('../../shared/emit-progress.cjs');
const { wipeSeedTeaching } = require('../../shared/wipe-seed-teaching.cjs');
const { finalizeJob, isProcessAlive, ownsPid, liveBuildersByJobId, builderGone, killProcessTree } = require('../lib/build-job-runtime.cjs');
const { cancelScheduledResumes } = require('../lib/build-manager.cjs');
const { alternativeAccount } = require('../../shared/claude-config.cjs');
const { currentMaxBuilds, lanesFor, lastBoxGate, readAllowance, holdsLane, laneDecision, toPromote, describeQueued } = require('../lib/build-lanes.cjs');
const { phraseHolds } = require('../lib/phrase-holds.cjs');
const supervisor = require('../lib/build-supervisor.cjs');

/**
 * Names the first seed-grid read that cannot be trusted (errored or no data
 * array), or null. Shared intent with src/services/seed-grid-state.js.
 */
function seedGridReadFailure(reads) {
  for (const [name, res] of Object.entries(reads)) {
    if (!res || res.error || !Array.isArray(res.data)) {
      return { read: name, error: res?.error || new Error(`${name} read returned no data`) };
    }
  }
  return null;
}

module.exports = function (ctx) {
  const router = Router();

  // Helper: fetch a brief, throw with actual error message on failure.
  async function fetchBrief(url) {
    const resp = await fetch(url);
    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}));
      throw new Error(body.error || `Brief generation failed (${resp.status})`);
    }
    return resp.text();
  }

  // Helper: append a shell-level job completion curl to any claude command.
  // Uses `;` so it fires regardless of how the Claude process exits, and passes the exit
  // code so /build/job-done can tell a crash from a clean exit (job #482).
  function withJobDone(cmd, jobId) {
    if (!jobId) return cmd;
    return `${cmd} ; __cb_rc=$? ; curl -s -X POST "http://localhost:${ctx.config.PORT || 3471}/api/build/job-done/${jobId}?exit=$__cb_rc" > /dev/null 2>&1`;
  }

  /**
   * AUTO-RESUME DECISION for a usage-limit stop (job #482, Kai's brief: resume at the reset
   * time from where it stopped; switch account only WITHIN the SSi pool). Returns the
   * auto_resume block stored on the stopped job:
   *   - another SSi account (claude@ / kai-gmail, from the course builder's tokens dir) has
   *     room → restart in a minute on it, excluding the spent one;
   *   - otherwise → restart at the printed reset time (+1 min slack), any account;
   *   - reset time not printed → nothing scheduled; the page says "Press Start".
   * A restart that itself made no progress before hitting the limit does not fast-switch
   * again — it waits for the reset — so two spent accounts cannot ping-pong.
   */
  function decideBuildResume(job, outcome, now = new Date()) {
    if (job.pass !== 'build-team') return null;
    if (outcome.stop_reason === 'weekly_pace') return decidePaceResume(outcome, now);
    if (MID_COURSE_EXITS.has(outcome.stop_reason)) return decideMidCourseResume(job, outcome, now);
    const meta = job.metadata || {};
    const spent = meta.account || null;
    const madeProgress = (meta.seeds_at_stop ?? 0) > (meta.seeds_at_start ?? -1);
    const mayFastSwitch = meta.resumed_via !== 'account_switch' || madeProgress;
    const alt = mayFastSwitch && spent ? alternativeAccount({ exclude: [spent] }) : null;
    if (alt) {
      return { state: 'scheduled', at: new Date(now.getTime() + 60e3).toISOString(), switch_account: true, exclude: [spent], to_account: alt, decided_at: now.toISOString() };
    }
    if (outcome.reset_at) {
      return { state: 'scheduled', at: new Date(new Date(outcome.reset_at).getTime() + 60e3).toISOString(), switch_account: false, exclude: [], decided_at: now.toISOString() };
    }
    return null;
  }
  /**
   * WEEKLY_PACE stop: a run whose log still says WEEKLY_PACE (a builder briefed before #477·AR, or a
   * row stopped before it). The door no longer pauses on pace (r-2026-11-19: pace only steers which
   * account), so there is nothing to wait for: restart a minute from now, from where it stopped.
   */
  function decidePaceResume(outcome, now) {
    return { state: 'scheduled', at: new Date(now.getTime() + 60e3).toISOString(), switch_account: false, exclude: [], reason: 'weekly_pace', at_source: 'no_pace_hold', decided_at: now.toISOString() };
  }
  /**
   * MID-COURSE EXIT (cs #558). A builder that meets a HELD_FOR_REVIEW LEGO is told to skip it and
   * move on; in practice it often ends the run there instead (slk_for_eng 30 Nov: stopped at 7,
   * then at 8 of 668, booked ended_early with nothing to restart it, and never a WEEKLY_PACE in
   * the log). Same for the CLI's background reaper and a builder whose process vanished. So:
   * if THIS run built at least one seed, restart a minute later from where it stopped, same
   * account rules as any Start.
   *
   * cs #794·AR: a run that built NOTHING is no longer left at "Press Start" — Kai never saw the message and
   * the course simply stopped. It is restarted on a backoff (2, 10, 30 min) and parked, in words, when those
   * are spent or when every seed left is waiting on a held phrase set. The policy is lib/build-supervisor.cjs;
   * autoResumeTick below asks the holds question, which needs reads this decision cannot make.
   */
  const MID_COURSE_EXITS = new Set(['ended_early', 'background_kill', 'process_gone', 'stuck']);
  const decideMidCourseResume = (job, outcome, now) => supervisor.restartDecision(job, outcome, now);
  ctx.decideBuildResume = decideBuildResume;

  // POST /build/job-done/:jobId — Shell wrapper calls this when Claude process exits
  router.post('/build/job-done/:jobId', async (req, res) => {
    try {
      const { jobId } = req.params;
      const { data: job } = await ctx.supabase
        .from('build_jobs')
        .select('*')
        .eq('id', jobId)
        .single();

      if (!job) return res.json({ ok: false, error: 'Job not found' });
      if (job.status !== 'running' && job.status !== 'stalled') return res.json({ ok: true, already: job.status });

      // NEVER complete on exit alone (job #482): the fry_for_eng build exited at 294/300 on a
      // usage limit and was marked complete. finalizeJob classifies from this run's log, the
      // exit code and the seed count.
      const exitCode = req.query.exit !== undefined && req.query.exit !== '' && Number.isFinite(Number(req.query.exit)) ? Number(req.query.exit) : null;
      const result = await finalizeJob(ctx, job, { exitCode, decideResume: decideBuildResume });
      const outcome = result.outcome || {};
      if (job.pass === 'build-team') drainSoon(); // a lane just freed

      if (outcome.stop_reason && outcome.stop_reason !== 'done') {
        console.log(`[BUILD] JOB ENDED (shell wrapper): ${jobId} ${outcome.stop_reason} — ${result.message}`);
        try {
          await ctx.supabase.from('orchestrator_messages').insert({
            course_code: job.course_code, direction: 'agent_to_human', status: 'pending',
            message: result.message,
            metadata: { action: 'build_stopped', stop_reason: outcome.stop_reason, jobId },
          });
        } catch (e) { /* non-critical */ }
        emitProgress(ctx.supabase, job.course_code, result.message, { phase: 'build', action: 'job-stopped', pass: job.pass, jobId, stop_reason: outcome.stop_reason });
        ctx.emitPipelineEvent?.(job.course_code, 'build:status', { active: false, stop_reason: outcome.stop_reason });
        return res.json({ ok: true, stop_reason: outcome.stop_reason, message: result.message });
      }

      // If this was a final-pass job, set the flag so wizard knows review is done
      if (job.pass === 'final-pass' && job.course_code) {
        const { data: fpCourse } = await ctx.supabase.from('courses').select('quality_rules').eq('course_code', job.course_code).single();
        await ctx.supabase.from('courses').update({
          quality_rules: { ...(fpCourse?.quality_rules || {}), final_pass_completed: true }
        }).eq('course_code', job.course_code);
      }

      console.log(`[BUILD] JOB DONE (shell wrapper): ${jobId}`);
      const passLabel = job.pass === 'final-pass' ? 'Final pass' : job.pass === 'pass_1' ? 'Translation' : 'Build';
      emitProgress(ctx.supabase, job.course_code, `${passLabel} job complete`, { phase: 'build', action: 'job-done', pass: job.pass, jobId });
      res.json({ ok: true });
    } catch (err) {
      console.error(`[BUILD] job-done error:`, err.message);
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // POST /build/stop/:courseCode
  router.post('/build/stop/:courseCode', async (req, res) => {
    // Who pressed Stop: production-api's proxy forwards the signed-in dashboard user as
    // x-stopped-by; an agent names itself with x-agent-id. Unknown stays null, never guessed.
    const by = req.get('x-stopped-by') || req.get('x-dashboard-user') || req.get('x-agent-id') || req.body?.by || null;
    const result = await stopBuild(ctx, req.params.courseCode, { by });
    ctx.emitPipelineEvent(req.params.courseCode, 'build:status', { active: false });
    res.json(result);
    if (result.ok) drainSoon(); // a lane may have freed
  });

  // GET /build/status/:courseCode
  router.get('/build/status/:courseCode', async (req, res) => {
    try {
      res.json(await getBuildStatus(ctx, req.params.courseCode));
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // GET /build/supervisor — read-only, for the Activity page's Held stage and allowance line (cs #794·AR link C).
  // build_jobs has RLS on and no anon policy, so the page cannot read it with the anon key; this route reads it
  // with the service key and returns only what the page shows: recent build-team rows (newest first) and the
  // allowance pacing reading that currentMaxBuilds() applies.
  router.get('/build/supervisor', async (req, res) => {
    try {
      const { data, error } = await ctx.supabase
        .from('build_jobs')
        .select('course_code, status, seeds_completed, total_seeds, completed_at, created_at, metadata')
        .eq('pass', 'build-team')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      const rows = (data || []).map((r) => ({ ...r, metadata: { auto_resume: r.metadata?.auto_resume || null, seeds_at_stop: r.metadata?.seeds_at_stop ?? null } }));
      res.json({ ok: true, rows, allowance: readAllowance(lanesFor(lastBoxGate())) });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // POST /build/rebuild/:courseCode — Wipe seeds (no spawn)
  // Safety: requires explicit from_seed/to_seed, confirms large ranges,
  //         supports dry_run to preview impact before deleting.
  router.post('/build/rebuild/:courseCode', async (req, res) => {
    const { courseCode } = req.params;
    const { from_seed, to_seed, confirm, dry_run } = req.body || {};

    try {
      // SAFETY: require explicit range — no defaults that wipe everything
      if (from_seed == null || to_seed == null) {
        return res.status(400).json({
          ok: false,
          error: 'from_seed and to_seed are required (no defaults — prevents accidental full-course wipe)'
        });
      }

      if (from_seed < 1 || to_seed < from_seed) {
        return res.status(400).json({ ok: false, error: `Invalid range: ${from_seed}-${to_seed}` });
      }

      // Count what would be affected BEFORE deleting
      const { count: phraseCount } = await ctx.supabase
        .from('course_practice_phrases').select('*', { count: 'exact', head: true })
        .eq('course_code', courseCode)
        .gte('seed_number', from_seed).lte('seed_number', to_seed);

      const { count: legoCount } = await ctx.supabase
        .from('course_legos').select('*', { count: 'exact', head: true })
        .eq('course_code', courseCode)
        .gte('seed_number', from_seed).lte('seed_number', to_seed);

      const seedSpan = to_seed - from_seed + 1;
      const totalItems = (phraseCount || 0) + (legoCount || 0);

      // SAFETY: large-range guard — require explicit confirm for ranges > 10 seeds
      if (seedSpan > 10 && !confirm) {
        return res.status(400).json({
          ok: false,
          error: `Large range (${seedSpan} seeds) requires confirm: true`,
          preview: {
            seeds: seedSpan,
            phrases_to_delete: phraseCount || 0,
            legos_to_delete: legoCount || 0,
            total_items: totalItems,
            hint: 'Add "confirm": true to the request body to proceed'
          }
        });
      }

      // Dry run — return counts without deleting
      if (dry_run) {
        return res.json({
          ok: true,
          dry_run: true,
          seeds: seedSpan,
          phrases_to_delete: phraseCount || 0,
          legos_to_delete: legoCount || 0,
          total_items: totalItems
        });
      }

      // SNAPSHOT BEFORE DELETE — same contract as /build/redo: one before-image
      // row per seed, written first; if it throws, nothing is deleted.
      const rangeSeeds = [];
      for (let n = Number(from_seed); n <= Number(to_seed); n++) rangeSeeds.push(n);
      // Snapshot→wipe under the same seed locks as performRedo and the watchdog's guarded restore (cs #984): without
      // them a restore that has just passed its newest-snapshot check could wipe and refill a seed in the middle of
      // this rebuild, putting an older snapshot over the range being rebuilt.
      let rebuildBatchId, phrasesDeleted, legosDeleted, seedsReset;
      await withSeedLocks(courseCode, rangeSeeds, async () => {
        ({ batchId: rebuildBatchId } = await snapshotSeeds(ctx.supabase, courseCode, rangeSeeds, {
          reason: 'rebuild-range',
          notes: `rebuild ${from_seed}-${to_seed}`,
        }));
        console.log(`[REBUILD] ${courseCode} snapshot batch ${rebuildBatchId}: ${rangeSeeds.length} seed(s) captured before delete`);

        // One event for the wipe — the deleted rows leave nothing to stamp, so this is the record.
        const eventId = req.contentEdit
          ? await req.contentEdit.record({
              scope: { seed_numbers: rangeSeeds, rows: totalItems },
            })
          : null;

        // Execute the wipe — phrases and LEGOs in one transaction (wipe-seed-teaching.cjs, job #912)
        ({ phrases_deleted: phrasesDeleted, legos_deleted: legosDeleted } =
          await wipeSeedTeaching(ctx.supabase, courseCode, rangeSeeds));

        ({ count: seedsReset } = await ctx.supabase
          .from('course_seeds').update({ decomposed_at: null, approved_at: null, last_edit_event_id: eventId }, { count: 'exact' })
          .eq('course_code', courseCode)
          .gte('seed_number', from_seed).lte('seed_number', to_seed));
      });

      ctx.courseVocabCache.delete(courseCode);

      await bumpCourseVersion(ctx.supabase, courseCode, 'minor');

      console.log(`[REBUILD] ${courseCode} seeds ${from_seed}-${to_seed}: deleted ${phrasesDeleted} phrases, ${legosDeleted} LEGOs, reset ${seedsReset} seeds`);

      res.json({
        ok: true,
        seeds_to_build: seedSpan,
        phrases_deleted: phrasesDeleted || 0,
        legos_deleted: legosDeleted || 0,
        seeds_reset: seedsReset || 0,
        snapshot_batch_id: rebuildBatchId
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // POST /build/redo/:courseCode — Wipe specific seeds + spawn redo agent
  router.post('/build/redo/:courseCode', async (req, res) => {
    const { courseCode } = req.params;
    const { seeds = [], notes = '' } = req.body || {};

    try {
      if (!Array.isArray(seeds) || seeds.length === 0) {
        return res.status(400).json({ ok: false, error: 'seeds array required (e.g. [1, 4, 17])' });
      }

      const seedNumbers = seeds.map(Number).filter(n => n > 0).sort((a, b) => a - b);
      if (seedNumbers.length === 0) {
        return res.status(400).json({ ok: false, error: 'No valid seed numbers provided' });
      }

      // PREFLIGHT BEFORE ANYTHING IS DELETED (job #429), and QUEUE rather than refuse (job #457, Kai 9 Nov:
      // "refusing is bad UX"). If no agent can run right now (agent cap full, or every SSi account at its
      // weekly limit) — or other redos are already waiting, first come first served — the request is queued:
      // nothing snapshotted, nothing deleted. lib/redo-queue.cjs runs it when capacity frees.
      const open = await loadOpenEntries(ctx);
      const dup = overlapping(open, courseCode, seedNumbers);
      if (dup.length) {
        req.contentEdit?.wroteNothing();
        return res.status(409).json({ ok: false, code: 'REDO_ALREADY_QUEUED', error: `Seed${dup.length > 1 ? 's' : ''} ${dup.join(', ')} already ha${dup.length > 1 ? 've' : 's'} a redo queued — cancel it first to change it.` });
      }
      const blocker = liveBlocker();
      if (blocker || open.length) {
        req.contentEdit?.wroteNothing();
        const q = await enqueueRedo(ctx, { courseCode, seeds: seedNumbers, notes, identity: req.contentEdit?.identity || req.editorIdentity || null, blocker });
        const status = await queueStatus(ctx, { courseCode, blocker });
        const mine = status.entries.find((e) => e.queue_id === q.queue_id) || {};
        setImmediate(() => drainNow(ctx));
        return res.status(202).json({
          ok: true, queued: true, queue_id: q.queue_id, seeds: seedNumbers,
          reason: mine.reason || q.reason, position: mine.position || null, of: mine.of || null, eta: mine.eta || null, eta_text: mine.eta_text || null,
          message: `Redo queued — ${mine.reason || q.reason}. Nothing has been changed yet; it starts by itself${mine.eta_text ? ` ${mine.eta_text}` : ' when an agent can run'}.`,
        });
      }

      try {
        return res.json(await performRedo(ctx, { courseCode, seedNumbers, notes, recordEdit: req.contentEdit ? (o) => req.contentEdit.record(o) : null }));
      } catch (e) {
        if (e.restored) return res.status(500).json({ ok: false, error: e.message, restored: e.restored });
        throw e;
      }
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // GET /build/redo-watchdog — READ-ONLY: seeds left empty by a redo that never submitted, every course
  // (job #429). Lists; never fixes. ?days=N widens the look-back (default 120).
  router.get('/build/redo-watchdog', async (req, res) => {
    try {
      const stuck = await findStuckRedoSeeds(ctx, { sinceDays: Math.min(Number(req.query.days) || 120, 400) });
      res.json({ ok: true, count: stuck.length, stuck });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // GET /build/redo-queue[/:courseCode] — queued redos (job #457): place, plain-English reason, ETA if knowable.
  router.get(['/build/redo-queue', '/build/redo-queue/:courseCode'], async (req, res) => {
    try {
      const s = await queueStatus(ctx, { courseCode: req.params.courseCode || null });
      res.json({ ok: true, total: s.total, blocked: s.blocker ? s.blocker.reason : null, entries: s.entries });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // POST /build/redo-queue-hold {minutes (0-60, 0 lifts it), reason} — same-host only. Holds every redo in the
  // queue (new presses queue too). In memory: a restart lifts it.
  router.post('/build/redo-queue-hold', (req, res) => {
    const { isTrustedLoopback } = require('../../shared/editor-identity.cjs');
    if (!isTrustedLoopback(req)) return res.status(403).json({ ok: false, error: 'same-host callers only' });
    const h = setHold({ minutes: req.body?.minutes, reason: req.body?.reason, by: req.headers['x-agent-id'] || null });
    console.log(`[REDO-QUEUE] hold ${h ? `until ${new Date(h.until).toISOString()} (${h.reason}) by ${h.by}` : 'lifted'}`);
    if (!h) setImmediate(() => drainNow(ctx));
    res.json({ ok: true, hold: currentHold() });
  });

  // POST /build/redo-queue/:courseCode/:queueId/cancel — drop a queued redo before it starts. Nothing was deleted.
  router.post('/build/redo-queue/:courseCode/:queueId/cancel', async (req, res) => {
    try {
      const by = req.editorIdentity?.label || req.headers['x-agent-id'] || (req.body && req.body.by) || null;
      const r = await cancelQueuedRedo(ctx, { courseCode: req.params.courseCode, queueId: req.params.queueId, by });
      res.status(r.ok ? 200 : 404).json(r);
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // GET /build/redo-snapshots/:courseCode — what can be undone.
  //   ?seed=42 to scope to one seed, ?limit=N (default 50). Newest first.
  router.get('/build/redo-snapshots/:courseCode', async (req, res) => {
    const { courseCode } = req.params;
    try {
      const snapshots = await listSnapshots(ctx.supabase, courseCode, {
        seed: req.query.seed || null,
        limit: Math.min(Number(req.query.limit) || 50, 200),
      });
      res.json({ ok: true, course_code: courseCode, count: snapshots.length, snapshots });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // POST /build/redo-undo/:courseCode — restore a seed's pre-redo decomposition.
  // Body: { seed: 42 }            → newest snapshot for that seed
  //       { snapshot_id: "uuid" } → that exact snapshot
  //       { dry_run: true }       → report only, change nothing
  //
  // Deletes whatever the redo produced for the seed and re-inserts the
  // snapshotted LEGOs/phrases verbatim (same ids, same audio pointers), then
  // restores the seed's decomposed/approved/flagged stamps.
  router.post('/build/redo-undo/:courseCode', async (req, res) => {
    const { courseCode } = req.params;
    // require_newest / require_empty: sent by the redo watchdog (review 9dbf075d #1) so an automatic restore
    // refuses when a later Redo owns the seed or content arrived. A human undo sends neither.
    const { seed, snapshot_id, dry_run = false, require_newest = false, require_empty = false } = req.body || {};

    try {
      if (!seed && !snapshot_id) {
        return res.status(400).json({ ok: false, error: 'seed or snapshot_id required' });
      }

      const result = await restoreSnapshot(ctx.supabase, {
        courseCode,
        seedNumber: seed,
        snapshotId: snapshot_id,
        dryRun: !!dry_run,
        requireNewest: !!require_newest,
        requireEmpty: !!require_empty,
        restoredBy: req.get('x-agent-role') || 'dashboard',
      });

      if (dry_run) return res.json({ ok: true, ...result });

      ctx.courseVocabCache.delete(courseCode);
      await bumpCourseVersion(ctx.supabase, courseCode, 'minor');

      console.log(`[REDO-UNDO] ${courseCode} seed ${result.seed_number}: restored ${result.restored.legos} LEGOs / ${result.restored.phrases} phrases from snapshot ${result.snapshot_id}`);

      await ctx.supabase.from('orchestrator_messages').insert({
        course_code: courseCode,
        direction: 'agent_to_human',
        message: `Undo applied to seed ${result.seed_number} — restored the pre-redo decomposition (${result.restored.legos} LEGOs, ${result.restored.phrases} phrases), replacing ${result.deleted.legos} LEGOs / ${result.deleted.phrases} phrases.`,
        status: 'pending',
        metadata: { action: 'redo_undo', seed_number: result.seed_number, snapshot_id: result.snapshot_id }
      });

      res.json({ ok: true, ...result });
    } catch (err) {
      // A guarded restore that stood down (a later Redo owns the seed, content arrived, or it could not count) is a refusal, not a fault:
      // 409 with the code, so a caller can tell it from a failed restore (cs #984). The message keeps its prefix,
      // which is what the watchdog matches on.
      const refused = /^(SUPERSEDED|NOT_EMPTY|COUNT_FAILED):/.exec(err.message || '');
      res.status(refused ? 409 : 500).json({ ok: false, error: err.message, code: refused ? refused[1] : null });
    }
  });

  // GET /build/seed-grid/:courseCode
  router.get('/build/seed-grid/:courseCode', async (req, res) => {
    const { courseCode } = req.params;
    try {
      const { data: courseData } = await ctx.supabase
        .from('courses').select('seed_count').eq('course_code', courseCode).single();
      const maxSeed = courseData?.seed_count || 300;

      // A FAILED READ MEANS "COULD NOT LOOK", NOT "FOUND NOTHING" (job #693,
      // diagnosed in #686): before this, a failed/cancelled phrases read was
      // treated as an empty list and every seed came back 'under-threshold'.
      // Now any failed read answers 503 with no grid at all.
      const seedsRes = await ctx.supabase
        .from('course_seeds').select('seed_number, decomposed_at, approved_at, flagged_at')
        .eq('course_code', courseCode).lte('seed_number', maxSeed).order('seed_number');
      const legosRes = await ctx.supabase
        .from('course_legos').select('seed_number')
        .eq('course_code', courseCode).lte('seed_number', maxSeed);
      const phrasesRes = await ctx.supabase
        .from('course_practice_phrases').select('seed_number')
        .eq('course_code', courseCode).lte('seed_number', maxSeed);
      // Count USE phrases per seed:lego to detect under-threshold LEGOs
      const useRes = await ctx.supabase
        .from('course_practice_phrases').select('seed_number, lego_index')
        .eq('course_code', courseCode).eq('phrase_role', 'use').lte('seed_number', maxSeed);
      const newLegosRes = await ctx.supabase
        .from('course_legos').select('seed_number, lego_index')
        .eq('course_code', courseCode).eq('is_new', true).lte('seed_number', maxSeed);

      const failed = seedGridReadFailure({ seeds: seedsRes, legos: legosRes, phrases: phrasesRes, usePhrases: useRes, newLegos: newLegosRes });
      if (failed) {
        console.warn(`[build] seed-grid ${courseCode}: ${failed.read} read failed, refusing to compute state:`, failed.error?.message || failed.error);
        return res.status(503).json({ ok: false, unavailable: true, error: `seed grid unavailable: ${failed.read} read failed` });
      }
      const seeds = seedsRes.data, legoCounts = legosRes.data, phraseCounts = phrasesRes.data;
      const usePhrasesRaw = useRes.data, newLegosDetailed = newLegosRes.data;

      const usePerLego = {};
      for (const p of usePhrasesRaw || []) {
        const key = `${p.seed_number}:${p.lego_index}`;
        usePerLego[key] = (usePerLego[key] || 0) + 1;
      }

      // Find seeds with any new LEGO below 4 USE phrases
      const underThresholdSeeds = new Set();
      for (const l of newLegosDetailed || []) {
        if (l.seed_number <= 3) continue; // seeds 1-3 excluded from backfill
        const key = `${l.seed_number}:${l.lego_index}`;
        if ((usePerLego[key] || 0) < 4) underThresholdSeeds.add(l.seed_number);
      }

      const legosBySeed = {};
      for (const l of legoCounts || []) legosBySeed[l.seed_number] = (legosBySeed[l.seed_number] || 0) + 1;

      const phrasesBySeed = {};
      for (const p of phraseCounts || []) phrasesBySeed[p.seed_number] = (phrasesBySeed[p.seed_number] || 0) + 1;

      let complete = 0, drafted = 0, building = 0, empty = 0, flagged = 0, underThreshold = 0;
      const grid = (seeds || []).map(s => {
        const legos = legosBySeed[s.seed_number] || 0;
        const phrases = phrasesBySeed[s.seed_number] || 0;
        let status;
        if (underThresholdSeeds.has(s.seed_number)) { status = 'under-threshold'; underThreshold++; }
        else if (s.flagged_at) { status = 'flagged'; flagged++; }
        else if (s.approved_at) { status = 'complete'; complete++; }
        else if (s.decomposed_at) { status = 'drafted'; drafted++; }
        else if (legos > 0) { status = 'building'; building++; }
        else { status = 'empty'; empty++; }
        return { seed: s.seed_number, status, legos, phrases };
      });

      res.json({ seeds: grid, total: grid.length, complete, drafted, building, empty, flagged, underThreshold });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // POST /build/mass-approve/:courseCode — approve all decomposed, non-flagged seeds
  router.post('/build/mass-approve/:courseCode', async (req, res) => {
    const { courseCode } = req.params;
    try {
      const now = new Date().toISOString();
      // The set is a selector, not a list — the seeds are only known after the update.
      const eventId = req.contentEdit
        ? await req.contentEdit.record({ scope: { selector: 'decomposed, unflagged, unapproved' } })
        : null;

      const { data, error } = await ctx.supabase
        .from('course_seeds')
        .update({ approved_at: now, last_edit_event_id: eventId })
        .eq('course_code', courseCode)
        .not('decomposed_at', 'is', null)
        .is('approved_at', null)
        .is('flagged_at', null)
        .select('seed_number');

      if (error) throw error;
      const count = data?.length || 0;

      // Mark final pass as completed in quality_rules (backward compat)
      const { data: course } = await ctx.supabase
        .from('courses').select('quality_rules').eq('course_code', courseCode).single();
      await ctx.supabase.from('courses').update({
        quality_rules: { ...(course?.quality_rules || {}), final_pass_completed: true }
      }).eq('course_code', courseCode);

      // Mark final-pass build_jobs row as complete
      const { data: existingJob } = await ctx.supabase
        .from('build_jobs')
        .select('id')
        .eq('course_code', courseCode)
        .eq('pass', 'final-pass')
        .order('created_at', { ascending: false })
        .limit(1);

      if (existingJob && existingJob.length > 0) {
        await ctx.supabase
          .from('build_jobs')
          .update({ status: 'complete', completed_at: new Date().toISOString() })
          .eq('id', existingJob[0].id);
      } else {
        // Pre-migration course — insert a complete row
        await ctx.supabase
          .from('build_jobs')
          .insert({
            course_code: courseCode,
            pass: 'final-pass',
            status: 'complete',
            total_seeds: count,
            completed_at: new Date().toISOString()
          });
      }

      res.json({ ok: true, approved: count, message: `Approved ${count} seeds` });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // POST /build/set-flags/:courseCode — flag specific seeds (e.g., after final pass deletions)
  router.post('/build/set-flags/:courseCode', async (req, res) => {
    const { courseCode } = req.params;
    const { seeds } = req.body; // array of seed numbers
    if (!Array.isArray(seeds) || seeds.length === 0) {
      return res.status(400).json({ error: 'seeds array required' });
    }
    try {
      const now = new Date().toISOString();
      const eventId = req.contentEdit
        ? await req.contentEdit.record({ scope: { seed_numbers: seeds, rows: seeds.length } })
        : null;

      const { data, error } = await ctx.supabase
        .from('course_seeds')
        .update({ flagged_at: now, last_edit_event_id: eventId })
        .eq('course_code', courseCode)
        .in('seed_number', seeds)
        .select('seed_number');
      if (error) throw error;
      res.json({ ok: true, flagged: data?.length || 0, seeds: (data || []).map(s => s.seed_number) });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // POST /build/clear-flags/:courseCode — unflag seeds (e.g., after backfill completes)
  router.post('/build/clear-flags/:courseCode', async (req, res) => {
    const { courseCode } = req.params;
    const { seeds } = req.body; // array of seed numbers, or omit to clear all flags
    try {
      // Seeds may be omitted, in which case every flagged seed clears — a selector, not a list.
      const eventId = req.contentEdit
        ? await req.contentEdit.record({
            scope: Array.isArray(seeds) && seeds.length > 0
              ? { seed_numbers: seeds, rows: seeds.length }
              : { selector: 'all flagged' },
          })
        : null;

      let query = ctx.supabase
        .from('course_seeds')
        .update({ flagged_at: null, last_edit_event_id: eventId })
        .eq('course_code', courseCode)
        .not('flagged_at', 'is', null);
      if (Array.isArray(seeds) && seeds.length > 0) {
        query = query.in('seed_number', seeds);
      }
      const { data, error } = await query.select('seed_number');
      if (error) throw error;
      res.json({ ok: true, cleared: data?.length || 0, seeds: (data || []).map(s => s.seed_number) });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // POST /build/translate/:courseCode
  router.post('/build/translate/:courseCode', async (req, res) => {
    try {
      const { courseCode } = req.params;
      const terminal = req.query.terminal || 'iTerm2';
      // Optional model override (default opus). Whitelist to safe values.
      const model = ['opus', 'sonnet', 'haiku', 'fable'].includes(String(req.query.model)) ? req.query.model : 'opus';

      // Initialize course seeds from canonical before spawning agent
      // (GET translate endpoint calls initializeCourseSeeds as side effect)
      const initResp = await fetch(`http://localhost:${ctx.config.PORT || 3471}/api/course/${courseCode}/translate?limit=1`);
      if (!initResp.ok) console.warn(`[Translate] Seed init returned ${initResp.status} — agent will retry`);

      // The page's Target switch (MVP 300 / Full 668) must reach the translator too, not only
      // Build Team. The translate brief reads courses.seed_count, so a course created as MVP
      // stayed at 300 for ever: slk_for_eng (cs #666, 2026-11-26) had 668 seed rows, seed_count
      // 300, and every Translate click re-briefed "translate 300" and found nothing left to do.
      // Persist an explicit choice BEFORE the brief is built, exactly as team-start does.
      const requestedTarget = parseInt(req.body?.targetSeeds, 10);
      let totalSeeds = 668;
      try {
        const { data: courseRow } = await ctx.supabase
          .from('courses').select('seed_count').eq('course_code', courseCode).single();
        totalSeeds = courseRow?.seed_count || 668;
        if (Number.isFinite(requestedTarget) && requestedTarget > 0 && requestedTarget !== courseRow?.seed_count) {
          const { error: updateErr } = await ctx.supabase
            .from('courses').update({ seed_count: requestedTarget }).eq('course_code', courseCode);
          if (updateErr) console.warn(`[Translate] Failed to update courses.seed_count for ${courseCode}: ${updateErr.message}`);
          else {
            console.log(`[Translate] ${courseCode} seed_count ${courseRow?.seed_count} -> ${requestedTarget} (page Target)`);
            totalSeeds = requestedTarget;
          }
        }
      } catch (e) {
        console.warn(`[Translate] seed_count read/update failed for ${courseCode}: ${e.message}`);
      }

      const brief = await fetchBrief(`http://localhost:${ctx.config.PORT || 3471}/api/brief/${courseCode}/translate`);

      const tmpFile = `/tmp/translate_${courseCode}_${Date.now()}.md`;
      fs.writeFileSync(tmpFile, brief);

      const projectDir = path.resolve(__dirname, '..', '..', '..');
      const effectiveTerminal = ctx.SPAWN_MODE === 'headless' ? 'headless' : terminal;

      let jobId;
      try {
        const { data: jobData } = await ctx.supabase
          .from('build_jobs')
          .insert({
            course_code: courseCode, pass: 'translate', status: 'running',
            current_seed: 0, seeds_completed: 0, total_seeds: totalSeeds,
            started_at: new Date().toISOString(), last_heartbeat: new Date().toISOString(),
            requested_by: 'dashboard', terminal: effectiveTerminal,
            agent_count: 1, respawn_count: 0, machine_name: ctx.MACHINE_NAME, build_mode: 'translate'
          })
          .select('id').single();
        jobId = jobData?.id;
      } catch (e) {
        console.warn('[Translate] build_jobs insert failed (Supabase unreachable?) — spawning anyway:', e.message);
      }

      const claudeCmd = withJobDone(`cd "${projectDir}" && unset ANTHROPIC_API_KEY && unset CLAUDECODE && CLAUDE_CODE_MAX_OUTPUT_TOKENS=128000 claude --model ${model} --dangerously-skip-permissions "$(cat ${tmpFile})"`, jobId);
      spawnInTerminal(ctx, claudeCmd, 'Translate', courseCode, effectiveTerminal);

      try {
        await ctx.supabase.from('orchestrator_messages').insert({
          course_code: courseCode,
          direction: 'agent_to_human',
          message: `Translation agent spawned — translating seeds`,
          status: 'pending',
          metadata: { action: 'translate_spawned' }
        });
      } catch (e) { /* non-critical */ }

      res.json({ ok: true, course_code: courseCode, job_id: jobId, message: `Translation agent spawned` });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // POST /build/decompose/:courseCode
  router.post('/build/decompose/:courseCode', async (req, res) => {
    try {
      const { courseCode } = req.params;
      const terminal = req.query.terminal || 'iTerm2';



      const brief = await fetchBrief(`http://localhost:${ctx.config.PORT || 3471}/api/brief/${courseCode}/decompose`);

      const tmpFile = `/tmp/decompose_${courseCode}_${Date.now()}.md`;
      fs.writeFileSync(tmpFile, brief);

      const projectDir = path.resolve(__dirname, '..', '..', '..');
      const effectiveTerminal = ctx.SPAWN_MODE === 'headless' ? 'headless' : terminal;

      let jobId;
      try {
        const { data: jobData } = await ctx.supabase
          .from('build_jobs')
          .insert({
            course_code: courseCode, pass: 'decompose', status: 'running',
            current_seed: 0, seeds_completed: 0, total_seeds: 300,
            started_at: new Date().toISOString(), last_heartbeat: new Date().toISOString(),
            requested_by: 'dashboard', terminal: effectiveTerminal,
            agent_count: 1, respawn_count: 0, machine_name: ctx.MACHINE_NAME, build_mode: 'decompose'
          })
          .select('id').single();
        jobId = jobData?.id;
      } catch (e) {
        console.warn('[Decompose] build_jobs insert failed:', e.message);
      }

      const claudeCmd = withJobDone(`cd "${projectDir}" && unset ANTHROPIC_API_KEY && unset CLAUDECODE && CLAUDE_CODE_MAX_OUTPUT_TOKENS=128000 claude --model opus --dangerously-skip-permissions "$(cat ${tmpFile})"`, jobId);
      spawnInTerminal(ctx, claudeCmd, 'Decompose', courseCode, effectiveTerminal);

      res.json({ ok: true, course_code: courseCode, job_id: jobId, message: `Decompose agent spawned` });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  /**
   * Start a build-team run (the page's Start button, and the usage-limit auto-resume).
   *
   * ONE BUILD PER COURSE (job #482): before #482 a second press — easy, because the page
   * showed "Start Course Builder" until its first status poll landed — inserted a second
   * running row and spawned a second orchestrator on the same seeds. Now a running/stalled
   * row refuses the start with 409, unless its recorded process is gone (then it is settled
   * as process_gone first). An in-process lock covers two presses inside the same second.
   *
   * Resuming needs nothing special: the orchestrator brief recomputes the undecomposed
   * seeds every time, so a fresh start continues from where the last run stopped.
   *
   * Returns { status, body } — the route sends it, the scheduler logs it.
   */
  const teamStartLocks = new Set();

  // TWO BUILD LANES (cs #110·AR, lib/build-lanes.cjs): every start — page, route, auto-resume, queue
  // drain — passes the lane gate inside startBuildTeam, one at a time under this process-wide lock, so
  // two starts in the same second cannot both see a free lane.
  let laneLock = Promise.resolve();
  function withLaneLock(fn) {
    const run = laneLock.then(fn, fn);
    laneLock = run.catch(() => {});
    return run;
  }
  /** Build-team rows holding a lane, and the queue (pending rows). */
  async function readLanes() {
    const { data, error } = await ctx.supabase
      .from('build_jobs')
      .select('*')
      .eq('pass', 'build-team')
      .in('status', ['running', 'stalled', 'pending']);
    if (error) return { error };
    const live = liveBuildersByJobId();
    const held = [], queued = [];
    for (const j of data || []) {
      if (j.status === 'pending') queued.push(j);
      else if (holdsLane(j, { machine: ctx.MACHINE_NAME, isAlive: isProcessAlive, liveJobIds: live })) {
        held.push(j);
        await recordBuilderPid(j, live);
      }
    }
    return { held, queued };
  }
  /**
   * cs #522·AR: a running row whose builder is found live by job id but whose metadata.pid is missing or
   * different gets that pid written, so Stop (which kills by pid) and the liveness sweep see it too.
   * Conditional on the row still running; never touches the process.
   */
  async function recordBuilderPid(job, live) {
    const pid = live.get(job.id);
    if (!Number.isInteger(pid) || job.metadata?.pid === pid) return;
    if (job.machine_name && ctx.MACHINE_NAME && job.machine_name !== ctx.MACHINE_NAME) return;
    try {
      const { error } = await ctx.supabase.from('build_jobs')
        .update({ metadata: { ...(job.metadata || {}), pid, pid_recorded_by: 'lane-gate' } })
        .eq('id', job.id).in('status', ['running', 'stalled']);
      if (error) throw error;
      job.metadata = { ...(job.metadata || {}), pid };
      console.log(`[BUILD] recorded builder pid ${pid} for ${job.course_code} (${job.id}), found by job id`);
    } catch (e) { console.warn(`[BUILD] could not record builder pid for ${job.id}:`, e.message); }
  }

  async function startBuildTeam(courseCode, opts = {}) {
    if (teamStartLocks.has(courseCode)) {
      return { status: 409, body: { ok: false, code: 'BUILD_STARTING', error: `A build for ${courseCode} is already being started. Wait a moment for the page to refresh.` } };
    }
    teamStartLocks.add(courseCode);
    try {
      return await withLaneLock(() => startBuildTeamGated(courseCode, opts));
    } finally {
      teamStartLocks.delete(courseCode);
    }
  }

  async function startBuildTeamGated(courseCode, { terminal = 'iTerm2', targetSeeds = null, dryRun = false, resumedFrom = null, resumedVia = null, excludeAccounts = [], requestedBy = 'dashboard', fruitless = 0 } = {}) {
    {
      // Guard: one running build per course.
      const { data: existing, error: existingErr } = await ctx.supabase
        .from('build_jobs')
        .select('*')
        .eq('course_code', courseCode)
        .in('status', ['running', 'stalled'])
        .order('started_at', { ascending: false });
      if (existingErr) {
        return { status: 503, body: { ok: false, code: 'STATUS_UNKNOWN', error: `Could not check whether a build is already running for ${courseCode} (${existingErr.message}). Nothing was started.` } };
      }
      const live = [];
      const builders = liveBuildersByJobId();
      for (const job of existing || []) {
        if (builderGone(ctx, job, builders)) {
          await finalizeJob(ctx, job, { reasonIfSilent: 'process_gone', decideResume: decideBuildResume });
        } else live.push(job);
      }
      if (live.length) {
        const j = live[0];
        const since = j.started_at ? ` since ${new Date(j.started_at).toISOString().slice(11, 16)} UTC` : '';
        return { status: 409, body: {
          ok: false, code: 'BUILD_ALREADY_RUNNING', job_id: j.id, started_at: j.started_at,
          error: `A build is already running for ${courseCode}${since} (${j.pass}). Stop it before starting another.`,
        } };
      }

      // Starting by hand supersedes a paused build's scheduled restart.
      if (!resumedFrom) await cancelScheduledResumes(ctx, courseCode, { by: requestedBy, reason: 'superseded' });

      // The lane gate. A dry run spawns nothing, so it takes no lane and joins no queue.
      let queuedRow = null;
      if (!dryRun) {
        const lanes = await readLanes();
        if (lanes.error) {
          return { status: 503, body: { ok: false, code: 'STATUS_UNKNOWN', error: `Could not check how many builds are running (${lanes.error.message}). Nothing was started.` } };
        }
        const max = await currentMaxBuilds();
        queuedRow = lanes.queued.find((j) => j.course_code === courseCode) || null;
        const d = laneDecision({ courseCode, lanesHeld: lanes.held.length, queued: lanes.queued, max });
        if (!d.run) {
          const running = lanes.held.map((j) => j.course_code);
          const message = describeQueued({ courseCode, position: d.position, lanesHeld: d.lanesHeld, max });
          let jobId = queuedRow?.id || null;
          if (!queuedRow) {
            const { data: qRow, error: qErr } = await ctx.supabase
              .from('build_jobs')
              .insert({
                course_code: courseCode, pass: 'build-team', status: 'pending',
                current_seed: 0, seeds_completed: 0, total_seeds: targetSeeds ?? null,
                requested_by: requestedBy, terminal, agent_count: 1, respawn_count: 0,
                machine_name: ctx.MACHINE_NAME, build_mode: 'build-team',
                metadata: { queued_at: new Date().toISOString(), queued_by: requestedBy, queued_start: { terminal, targetSeeds, resumedFrom, resumedVia, excludeAccounts, requestedBy, fruitless } },
              })
              .select('id').single();
            if (qErr) {
              return { status: 503, body: { ok: false, code: 'QUEUE_FAILED', error: `All ${max} build lanes are in use and ${courseCode} could not be queued (${qErr.message}). Nothing was started.` } };
            }
            jobId = qRow?.id || null;
            try {
              await ctx.supabase.from('orchestrator_messages').insert({
                course_code: courseCode, direction: 'agent_to_human', status: 'pending', message,
                metadata: { action: 'build_team_queued', job_id: jobId, position: d.position, running, resumed_from: resumedFrom },
              });
            } catch (e) { /* non-critical */ }
            console.log(`[BUILD] queued ${courseCode} (place ${d.position}; running: ${running.join(', ')})`);
          }
          return { status: 202, body: {
            ok: true, queued: true, code: 'BUILD_QUEUED', course_code: courseCode, job_id: jobId,
            position: d.position, lanes_in_use: d.lanesHeld, max_lanes: max, running, message,
          } };
        }
      }

      // Resolve the build target.
      // Priority: targetSeeds (the user's selection on the page) →
      // current courses.seed_count → 300.
      // If the caller explicitly asked for a new size, persist it to courses.seed_count
      // so every downstream consumer (stats, briefs, phase8) stays in sync.
      const requestedTarget = Number.isFinite(Number(targetSeeds)) && targetSeeds !== null
        ? parseInt(targetSeeds, 10)
        : null;

      const { data: courseRow } = await ctx.supabase
        .from('courses')
        .select('seed_count')
        .eq('course_code', courseCode)
        .single();
      const currentSeedCount = courseRow?.seed_count || 300;

      const effectiveTargetSeeds = requestedTarget || currentSeedCount;

      if (requestedTarget && requestedTarget !== currentSeedCount) {
        const { error: updateErr } = await ctx.supabase
          .from('courses')
          .update({ seed_count: requestedTarget })
          .eq('course_code', courseCode);
        if (updateErr) {
          console.warn(`[BuildTeam] Failed to update courses.seed_count for ${courseCode}: ${updateErr.message}`);
        }
      }

      const projectDir = path.resolve(__dirname, '..', '..', '..');
      const effectiveTerminal = ctx.SPAWN_MODE === 'headless' ? 'headless' : terminal;

      const briefUrl = `http://localhost:${ctx.config.PORT || 3471}/api/brief/${courseCode}/build-team-orchestrator?terminal=${effectiveTerminal}&target=${effectiveTargetSeeds}`;
      const brief = await fetchBrief(briefUrl);

      const tmpFile = `/tmp/build-team_${courseCode}_${Date.now()}.md`;
      fs.writeFileSync(tmpFile, brief);

      let seedsAtStart = null;
      try { seedsAtStart = (await getBuildProgress(ctx, courseCode)).completed; } catch { /* unknown */ }

      let jobId;
      // fruitless carries the supervisor's count of consecutive runs that added no seed; a start by hand passes 0.
      const baseMeta = { seeds_at_start: seedsAtStart, resumed_from: resumedFrom, resumed_via: resumedVia, fruitless };
      if (queuedRow) Object.assign(baseMeta, { queued_at: queuedRow.metadata?.queued_at || null, queued_by: queuedRow.metadata?.queued_by || null });
      // A dry run starts nothing, so it records no 'running' row (one would now block Start).
      if (!dryRun) try {
        const row = {
          course_code: courseCode, pass: 'build-team', status: 'running',
          current_seed: 0, seeds_completed: 0, total_seeds: effectiveTargetSeeds,
          started_at: new Date().toISOString(), last_heartbeat: new Date().toISOString(),
          requested_by: requestedBy, terminal: effectiveTerminal,
          agent_count: 1, respawn_count: 0, machine_name: ctx.MACHINE_NAME, build_mode: 'build-team',
          metadata: baseMeta,
        };
        // A queued start becomes its own queue row: the unique index allows one pending-or-running
        // build-team row per course, so inserting beside it would fail.
        const { data: jobData } = queuedRow
          ? await ctx.supabase.from('build_jobs').update(row).eq('id', queuedRow.id).eq('status', 'pending').select('id').single()
          : await ctx.supabase.from('build_jobs').insert(row).select('id').single();
        jobId = jobData?.id;
      } catch (e) {
        console.warn('[BuildTeam] build_jobs insert failed:', e.message);
      }

      if (!dryRun) {
        const claudeCmd = withJobDone(`cd "${projectDir}" && unset ANTHROPIC_API_KEY && unset CLAUDECODE && CLAUDE_CODE_MAX_OUTPUT_TOKENS=128000 claude --model opus --dangerously-skip-permissions "$(cat ${tmpFile})"`, jobId);
        let agent;
        try {
          agent = spawnInTerminal(ctx, claudeCmd, 'Build Team', courseCode, effectiveTerminal, { excludeAccounts });
        } catch (spawnErr) {
          if (jobId) {
            await ctx.supabase.from('build_jobs').update({
              status: 'failed', completed_at: new Date().toISOString(), error_message: spawnErr.message,
              metadata: { ...baseMeta, stop_reason: 'crashed', detail: spawnErr.message },
            }).eq('id', jobId);
          }
          throw spawnErr;
        }
        if (jobId && agent) {
          // What the stop/status/sweep code needs to supervise this run (see build-job-runtime.cjs).
          // A failed write is logged, not swallowed; the lane gate still finds the builder by job id and
          // re-records the pid on its next read (cs #522·AR).
          const { error: pidErr } = await ctx.supabase.from('build_jobs').update({
            metadata: { ...baseMeta, pid: agent.cbPid || null, log_file: agent.cbLogFile || null, log_offset: agent.cbLogOffset ?? null, account: agent.cbAccount || null },
          }).eq('id', jobId);
          if (pidErr) console.warn(`[BuildTeam] could not record builder pid ${agent.cbPid} for ${courseCode} (${jobId}): ${pidErr.message}`);
        }

        try {
          await ctx.supabase.from('orchestrator_messages').insert({
            course_code: courseCode,
            direction: 'agent_to_human',
            message: resumedFrom ? `Build team restarted automatically (${resumedVia || 'auto-resume'}) — continuing from seed ${(seedsAtStart || 0) + 1}` : `Build team spawned — building seeds`,
            status: 'pending',
            metadata: { action: resumedFrom ? 'build_team_auto_resumed' : 'build_team_spawned', resumed_from: resumedFrom }
          });
        } catch (e) { /* non-critical */ }
      }

      return { status: 200, body: {
        ok: true,
        course_code: courseCode,
        job_id: jobId,
        message: dryRun ? `Build Team dry-run — agent NOT spawned` : `Build Team agent spawned`,
        target_seeds: effectiveTargetSeeds,
        brief_file: tmpFile,
        dry_run: dryRun
      } };
    }
  }

  /**
   * Start queued builds into free lanes, oldest first (cs #110·AR). Runs on the per-minute tick and right
   * after a build ends or is stopped. Each promotion goes through startBuildTeam — the same gate — so a
   * lane taken meanwhile simply leaves the row queued. A queued row that cannot start (its course is
   * building by another route, or the start itself failed) leaves the queue with the reason, so it never
   * blocks the courses behind it.
   */
  async function drainBuildQueue() {
    const lanes = await readLanes();
    if (lanes.error) return [];
    const results = [];
    const max = await currentMaxBuilds();
    for (const j of toPromote({ lanesHeld: lanes.held.length, queued: lanes.queued, max })) {
      const s = j.metadata?.queued_start || {};
      let r;
      try {
        r = await startBuildTeam(j.course_code, {
          terminal: s.terminal || 'headless', targetSeeds: s.targetSeeds ?? j.total_seeds ?? null,
          resumedFrom: s.resumedFrom || null, resumedVia: s.resumedVia || null,
          excludeAccounts: s.excludeAccounts || [], requestedBy: s.requestedBy || 'build-queue',
          fruitless: s.fruitless || 0,
        });
      } catch (e) {
        r = { status: 500, body: { ok: false, error: e.message } };
      }
      if (r.status !== 200 && r.status !== 202 && r.body?.code !== 'BUILD_STARTING') {
        const superseded = r.body?.code === 'BUILD_ALREADY_RUNNING';
        await ctx.supabase.from('build_jobs').update({
          status: superseded ? 'stopped' : 'failed', completed_at: new Date().toISOString(),
          error_message: r.body?.error || null,
          metadata: { ...(j.metadata || {}), stop_reason: superseded ? 'superseded' : 'crashed', detail: r.body?.error || null },
        }).eq('id', j.id).eq('status', 'pending');
      }
      const state = r.status === 200 ? 'started' : r.status === 202 ? 'still_queued' : 'left_queue';
      console.log(`[BUILD] queue ${j.course_code} (${j.id}): ${state}${r.status === 200 ? '' : ` — ${r.body?.message || r.body?.error || r.status}`}`);
      results.push({ job_id: j.id, course_code: j.course_code, state });
    }
    return results;
  }
  ctx.drainBuildQueue = drainBuildQueue;
  const drainSoon = () => { drainBuildQueue().catch((e) => console.error('[BUILD] queue drain failed:', e.message)); };

  // POST /build/team-start/:courseCode
  router.post('/build/team-start/:courseCode', async (req, res) => {
    try {
      const r = await startBuildTeam(req.params.courseCode, {
        terminal: req.body?.terminal || req.query.terminal || 'iTerm2',
        targetSeeds: req.body?.targetSeeds ?? null,
        dryRun: req.body?.dryRun === true,
        requestedBy: req.get('x-dashboard-user') || req.get('x-agent-id') || 'dashboard',
      });
      res.status(r.status).json(r.body);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  /** When this process started watching builds: no stall is judged against time it did not observe. */
  const observingSince = Date.now();

  /**
   * What is left to build for a course and which of those seeds are waiting on a person (cs #794·AR).
   * One read plus the in-process hold record (phrases-v4 shares this process, so no HTTP). `unwritten` counts
   * seeds the course has no row for yet: while any remain, the builder has work no hold can block.
   */
  async function remainingAndHeld(courseCode) {
    const { data: courseRow } = await ctx.supabase.from('courses').select('seed_count').eq('course_code', courseCode).single();
    const maxSeed = courseRow?.seed_count || 300;
    const { data, error } = await ctx.supabase.from('course_seeds')
      .select('seed_number, decomposed_at').eq('course_code', courseCode).lte('seed_number', maxSeed).order('seed_number');
    if (error || !Array.isArray(data)) return { error: error || new Error('seed read returned no data') };
    const remaining = data.filter((r) => !r.decomposed_at).map((r) => r.seed_number);
    let held = [];
    try { held = [...new Set(phraseHolds().list(courseCode).map((h) => Number(h.seed)))]; } catch (e) { return { error: e }; }
    return { remaining, held, unwritten: Math.max(0, maxSeed - data.length) };
  }

  /** Write a park onto the stopped row, so describeStop, /build/status and /jobs all say the same thing. */
  async function parkJob(job, { on, cause, now }) {
    const ar = { ...(job.metadata?.auto_resume || {}), state: 'parked', parked_on: on, cause, parked_at: now.toISOString(), hold_checked_at: on === 'holds' ? now.toISOString() : null };
    await ctx.supabase.from('build_jobs').update({ metadata: { ...(job.metadata || {}), auto_resume: ar } }).eq('id', job.id);
    try { require('../lib/build-manager.cjs').invalidateBuildStatus(job.course_code); } catch { /* cache optional */ }
    console.log(`[BUILD] parked ${job.course_code} (${job.id}) on ${on}: ${cause}`);
    return { job_id: job.id, course_code: job.course_code, state: 'parked', via: 'supervisor' };
  }

  /**
   * THE SUPERVISOR TICK (job #482, extended cs #794·AR). Once a minute:
   *   - restart any usage-limit, weekly-pace or mid-course stop whose auto_resume time has come, parking it
   *     instead when a restart cannot pass what is left (every seed held for review);
   *   - look again at a course parked on holds, and un-park it the moment a seed is freed;
   *   - stop a builder that is alive but has built no new seed for two hours of OBSERVED time, so the restart
   *     rules above pick it up;
   *   - settle running rows whose process has vanished, then fill the lanes they freed.
   * State lives in build_jobs.metadata.auto_resume, so a service restart loses nothing: the next tick picks it
   * up. Policy: lib/build-supervisor.cjs. Off in tests (no timer under vitest) and when BUILD_AUTO_RESUME=0.
   */
  async function autoResumeTick(now = new Date()) {
    const { data: stoppedJobs } = await ctx.supabase
      .from('build_jobs')
      .select('*')
      .eq('pass', 'build-team')
      .eq('status', 'stopped')
      .order('completed_at', { ascending: false })
      .limit(50);
    const due = (stoppedJobs || []).filter((j) => j.metadata?.auto_resume?.state === 'scheduled' && Date.parse(j.metadata.auto_resume.at) <= now.getTime());
    const results = [];
    for (const job of due) {
      const ar = job.metadata.auto_resume;
      // A builder CAN pass a held seed by re-designing its LEGO (glg and hin did, 8 Dec), so holds never block
      // a first try; once a restart has added nothing, ask whether anything is left that a restart could move.
      if ((ar.fruitless || 0) >= 1) {
        const left = await remainingAndHeld(job.course_code);
        if (left.error) {
          console.warn(`[BUILD] supervisor could not read what is left for ${job.course_code}: ${left.error.message}`);
        } else if (!left.unwritten) {
          const v = supervisor.holdsVerdict(left);
          if (v.park) { results.push(await parkJob(job, { on: 'holds', cause: v.cause, now })); continue; }
        }
      }
      await ctx.supabase.from('build_jobs').update({ metadata: { ...job.metadata, auto_resume: { ...ar, state: 'starting' } } }).eq('id', job.id);
      let r;
      try {
        r = await startBuildTeam(job.course_code, {
          terminal: 'headless', targetSeeds: job.total_seeds, resumedFrom: job.id,
          resumedVia: ar.switch_account ? 'account_switch' : (ar.reason || 'reset_time'),
          excludeAccounts: ar.exclude || [], requestedBy: 'auto-resume', fruitless: ar.fruitless || 0,
        });
      } catch (e) {
        r = { status: 500, body: { ok: false, error: e.message } };
      }
      const ok = r.status === 200;
      // 202 = no free build lane: the restart waits in the build queue (cs #110·AR) and the drain starts it.
      // 409 = someone already restarted it by hand: that IS the resume.
      const state = ok ? 'resumed' : r.status === 202 ? 'queued' : (r.status === 409 ? 'superseded' : 'failed');
      await ctx.supabase.from('build_jobs').update({
        metadata: { ...job.metadata, auto_resume: { ...ar, state, resumed_at: now.toISOString(), resumed_job_id: r.body?.job_id || null, error: (ok || r.status === 202) ? null : (r.body?.error || null) } },
      }).eq('id', job.id);
      console.log(`[BUILD] auto-resume ${job.course_code} (${job.id}): ${state}${ok ? '' : ` — ${r.body?.error}`}`);
      results.push({ job_id: job.id, course_code: job.course_code, state });
    }

    // A course parked on held phrase sets un-parks itself: every half hour, look again, and the moment a seed
    // it needs is no longer held, schedule the restart (Slovak sat at 665/668 for a day, 7 Dec).
    for (const job of (stoppedJobs || []).filter((j) => supervisor.dueForHoldRecheck(j.metadata?.auto_resume, now.getTime()))) {
      const ar = job.metadata.auto_resume;
      const left = await remainingAndHeld(job.course_code);
      if (left.error) { console.warn(`[BUILD] supervisor could not re-check holds for ${job.course_code}: ${left.error.message}`); continue; }
      const v = supervisor.holdsVerdict(left);
      const freed = !v.park || !!left.unwritten;
      const next = freed
        ? { ...ar, state: 'scheduled', at: now.toISOString(), fruitless: 0, reason: 'holds_freed', parked_on: null, cause: null, hold_checked_at: now.toISOString() }
        : { ...ar, cause: v.cause, hold_checked_at: now.toISOString() };
      await ctx.supabase.from('build_jobs').update({ metadata: { ...job.metadata, auto_resume: next } }).eq('id', job.id);
      if (freed) {
        try { require('../lib/build-manager.cjs').invalidateBuildStatus(job.course_code); } catch { /* cache optional */ }
        console.log(`[BUILD] un-parked ${job.course_code} (${job.id}): ${left.unwritten || v.free.length} seed(s) a builder can take`);
        results.push({ job_id: job.id, course_code: job.course_code, state: 'unparked', via: 'supervisor' });
      }
    }

    // Liveness: running build-team rows whose process is gone, and builders that are alive but stuck.
    const { data: runningJobs } = await ctx.supabase
      .from('build_jobs')
      .select('*')
      .eq('pass', 'build-team')
      .in('status', ['running', 'stalled']);
    const builders = liveBuildersByJobId();
    for (const job of runningJobs || []) {
      if (builderGone(ctx, job, builders)) {
        // Give the shell wrapper's own job-done call a moment to land first.
        if (Date.now() - Date.parse(job.started_at || 0) < 60e3) continue;
        await finalizeJob(ctx, job, { reasonIfSilent: 'process_gone', decideResume: decideBuildResume });
        continue;
      }
      // Alive, but has it moved? Stop it ourselves and book a resumable 'stuck', so the restart rules above
      // take it. NOT through stopBuild, which books stop_reason 'human' and nothing restarts that.
      const v = supervisor.stallVerdict(job, { now: now.getTime(), observingSince });
      if (!v.stalled) continue;
      const pid = builders.get(job.id) ?? (ownsPid(ctx, job) ? job.metadata.pid : null);
      let kill = { wasAlive: false, survivors: [] };
      if (pid) kill = await killProcessTree(pid);
      const stalledMeta = { ...(job.metadata || {}), stall_cause: v.cause, process_killed: kill.wasAlive, kill_survivors: kill.survivors };
      await ctx.supabase.from('build_jobs').update({ metadata: stalledMeta }).eq('id', job.id).in('status', ['running', 'stalled']);
      const fin = await finalizeJob(ctx, { ...job, metadata: stalledMeta }, { reasonIfSilent: 'stuck', decideResume: decideBuildResume });
      console.log(`[BUILD] stuck ${job.course_code} (${job.id}): ${v.cause}; stopped to restart`);
      results.push({ job_id: job.id, course_code: job.course_code, state: 'stuck', cause: v.cause, stop_reason: fin.outcome?.stop_reason || null, via: 'supervisor' });
    }
    // Lanes freed by the settles above (or by builds that ended) go to the queue, oldest first.
    results.push(...(await drainBuildQueue()).map((q) => ({ ...q, via: 'queue' })));
    return results;
  }
  ctx.autoResumeTick = autoResumeTick;
  if (!process.env.VITEST && process.env.BUILD_AUTO_RESUME !== '0') {
    const t = setInterval(() => autoResumeTick().catch((e) => console.error('[BUILD] auto-resume tick failed:', e.message)), 60e3);
    t.unref?.();
  }

  // POST /build/final-pass/:courseCode
  router.post('/build/final-pass/:courseCode', async (req, res) => {
    try {
      const { courseCode } = req.params;
      const terminal = req.query.terminal || 'iTerm2';



      const seeds = req.query.seeds || null; // comma-separated seed numbers, or null for all
      const seedList = seeds ? seeds.split(',').map(Number).filter(n => n > 0) : null;
      const agents = req.query.agents || (seedList && seedList.length <= 20 ? Math.min(seedList.length, 3) : 6);

      // Build query params for brief
      const briefParams = new URLSearchParams({ agents: String(agents) });
      if (seedList) briefParams.set('seeds', seeds);

      const brief = await fetchBrief(`http://localhost:${ctx.config.PORT || 3471}/api/brief/${courseCode}/final-pass-orchestrator?${briefParams}`);

      const tmpFile = `/tmp/final-pass_${courseCode}_${Date.now()}.md`;
      fs.writeFileSync(tmpFile, brief);

      const projectDir = path.resolve(__dirname, '..', '..', '..');
      const effectiveTerminal = ctx.SPAWN_MODE === 'headless' ? 'headless' : terminal;
      const totalSeeds = seedList ? seedList.length : 300;

      let jobId;
      try {
        const { data: jobData } = await ctx.supabase
          .from('build_jobs')
          .insert({
            course_code: courseCode, pass: 'final-pass', status: 'running',
            current_seed: 0, seeds_completed: 0, total_seeds: totalSeeds,
            started_at: new Date().toISOString(), last_heartbeat: new Date().toISOString(),
            requested_by: 'dashboard', terminal: effectiveTerminal,
            agent_count: parseInt(agents), respawn_count: 0, machine_name: ctx.MACHINE_NAME, build_mode: 'final-pass'
          })
          .select('id').single();
        jobId = jobData?.id;
      } catch (e) {
        console.warn('[FinalPass] build_jobs insert failed:', e.message);
      }

      const claudeCmd = withJobDone(`cd "${projectDir}" && unset ANTHROPIC_API_KEY && unset CLAUDECODE && CLAUDE_CODE_MAX_OUTPUT_TOKENS=128000 claude --model opus --dangerously-skip-permissions "$(cat ${tmpFile})"`, jobId);
      spawnInTerminal(ctx, claudeCmd, 'Final Pass', courseCode, effectiveTerminal);

      try {
        await ctx.supabase.from('orchestrator_messages').insert({
          course_code: courseCode,
          direction: 'agent_to_human',
          message: `Final pass agent spawned — reviewing ${totalSeeds} seed${totalSeeds !== 1 ? 's' : ''}`,
          status: 'pending',
          metadata: { action: 'final_pass_spawned' }
        });
      } catch (e) { /* non-critical */ }

      res.json({ ok: true, course_code: courseCode, job_id: jobId, message: `Final Pass agent spawned` });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // POST /build/category-llm/:courseCode
  // Spawn an Opus orchestrator that dispatches N Opus reviewers across seed batches.
  // Reviewers flag awkward / wrong-order / gender / translation-mismatch /
  // presentation-weird findings. Orchestrator verifies and decides action.
  // Default scope: seeds 1-150 (not full course).
  //   query: ?agents=N (default 6), ?seed_max=N (default 150), ?seeds=... , ?terminal=...
  router.post('/build/category-llm/:courseCode', async (req, res) => {
    try {
      const { courseCode } = req.params;
      const terminal = req.query.terminal || 'iTerm2';
      const seeds = req.query.seeds || null;
      const seedList = seeds ? seeds.split(',').map(Number).filter(n => n > 0) : null;
      const seedMax = parseInt(req.query.seed_max) || 150;
      const agents = req.query.agents || (seedList && seedList.length <= 20 ? Math.min(seedList.length, 3) : 6);

      const mode = req.query.mode === 'lite' ? 'lite' : 'heavy';
      const briefParams = new URLSearchParams({ agents: String(agents) });
      if (seedList) briefParams.set('seeds', seeds);
      else briefParams.set('seed_max', String(seedMax));
      if (mode === 'lite') briefParams.set('mode', 'lite');

      const brief = await fetchBrief(`http://localhost:${ctx.config.PORT || 3471}/api/brief/${courseCode}/category-llm-orchestrator?${briefParams}`);

      const tmpFile = `/tmp/category-llm_${courseCode}_${Date.now()}.md`;
      fs.writeFileSync(tmpFile, brief);

      const projectDir = path.resolve(__dirname, '..', '..', '..');
      const effectiveTerminal = ctx.SPAWN_MODE === 'headless' ? 'headless' : terminal;
      const totalSeeds = seedList ? seedList.length : seedMax;

      let jobId;
      try {
        const { data: jobData } = await ctx.supabase
          .from('build_jobs')
          .insert({
            course_code: courseCode, pass: 'category-llm', status: 'running',
            current_seed: 0, seeds_completed: 0, total_seeds: totalSeeds,
            started_at: new Date().toISOString(), last_heartbeat: new Date().toISOString(),
            requested_by: 'dashboard', terminal: effectiveTerminal,
            agent_count: parseInt(agents), respawn_count: 0, machine_name: ctx.MACHINE_NAME, build_mode: 'category-llm'
          })
          .select('id').single();
        jobId = jobData?.id;
      } catch (e) {
        console.warn('[CategoryLLM] build_jobs insert failed:', e.message);
      }

      const claudeCmd = withJobDone(`cd "${projectDir}" && unset ANTHROPIC_API_KEY && unset CLAUDECODE && CLAUDE_CODE_MAX_OUTPUT_TOKENS=128000 claude --model opus --dangerously-skip-permissions "$(cat ${tmpFile})"`, jobId);
      spawnInTerminal(ctx, claudeCmd, 'Category LLM', courseCode, effectiveTerminal);

      try {
        await ctx.supabase.from('orchestrator_messages').insert({
          course_code: courseCode,
          direction: 'agent_to_human',
          message: `Category LLM pre-check spawned — Opus orchestrator + ${agents} Opus reviewers across ${totalSeeds} seeds`,
          status: 'pending',
          metadata: { action: 'category_llm_spawned' }
        });
      } catch (e) { /* non-critical */ }

      res.json({ ok: true, course_code: courseCode, job_id: jobId, message: `Category LLM orchestrator spawned (seeds 1-${totalSeeds}, ${agents} reviewers)` });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // POST /build/learner-simulation/:courseCode
  // Spawn a single Opus agent that reads the course as a total beginner
  // and produces a final-final-pass report (no mutations). Runs after all
  // mechanical scans and specific-category LLM checks.
  //   query: ?max_seed=N   (default 150)
  //          ?terminal=iTerm2 | Terminal | headless   (default iTerm2)
  router.post('/build/learner-simulation/:courseCode', async (req, res) => {
    try {
      const { courseCode } = req.params;
      const terminal = req.query.terminal || 'iTerm2';
      const maxSeed = parseInt(req.query.max_seed) || 150;

      const mode = req.query.mode === 'lite' ? 'lite' : 'heavy';
      const briefParams = new URLSearchParams({ max_seed: String(maxSeed) });
      if (mode === 'lite') briefParams.set('mode', 'lite');
      const brief = await fetchBrief(`http://localhost:${ctx.config.PORT || 3471}/api/brief/${courseCode}/learner-simulation?${briefParams}`);

      const tmpFile = `/tmp/learner-simulation_${courseCode}_${Date.now()}.md`;
      fs.writeFileSync(tmpFile, brief);

      const projectDir = path.resolve(__dirname, '..', '..', '..');
      const effectiveTerminal = ctx.SPAWN_MODE === 'headless' ? 'headless' : terminal;

      let jobId;
      try {
        const { data: jobData } = await ctx.supabase
          .from('build_jobs')
          .insert({
            course_code: courseCode, pass: 'learner-simulation', status: 'running',
            current_seed: 0, seeds_completed: 0, total_seeds: maxSeed,
            started_at: new Date().toISOString(), last_heartbeat: new Date().toISOString(),
            requested_by: 'dashboard', terminal: effectiveTerminal,
            agent_count: 1, respawn_count: 0, machine_name: ctx.MACHINE_NAME, build_mode: 'learner-simulation'
          })
          .select('id').single();
        jobId = jobData?.id;
      } catch (e) {
        console.warn('[LearnerSim] build_jobs insert failed:', e.message);
      }

      // Opus agent — single thread, reads course sequentially, produces report.
      const claudeCmd = withJobDone(`cd "${projectDir}" && unset ANTHROPIC_API_KEY && unset CLAUDECODE && CLAUDE_CODE_MAX_OUTPUT_TOKENS=128000 claude --model opus --dangerously-skip-permissions "$(cat ${tmpFile})"`, jobId);
      spawnInTerminal(ctx, claudeCmd, 'Learner Simulation', courseCode, effectiveTerminal);

      try {
        await ctx.supabase.from('orchestrator_messages').insert({
          course_code: courseCode,
          direction: 'agent_to_human',
          message: `Learner simulation spawned — reading seeds 1-${maxSeed} as a total beginner`,
          status: 'pending',
          metadata: { action: 'learner_simulation_spawned' }
        });
      } catch (e) { /* non-critical */ }

      res.json({ ok: true, course_code: courseCode, job_id: jobId, message: `Learner simulation spawned (seeds 1-${maxSeed})` });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // POST /build/component-backfill/:courseCode — Spawn Opus orchestrator for M-LEGO component backfill
  router.post('/build/component-backfill/:courseCode', async (req, res) => {
    try {
      const { courseCode } = req.params;
      const terminal = req.query.terminal || 'iTerm2';



      const brief = await fetchBrief(`http://localhost:${ctx.config.PORT || 3471}/api/brief/${courseCode}/component-backfill`);

      const tmpFile = `/tmp/component-backfill_${courseCode}_${Date.now()}.md`;
      fs.writeFileSync(tmpFile, brief);

      const projectDir = path.resolve(__dirname, '..', '..', '..');
      const effectiveTerminal = ctx.SPAWN_MODE === 'headless' ? 'headless' : terminal;

      let jobId;
      try {
        const { data: jobData } = await ctx.supabase
          .from('build_jobs')
          .insert({
            course_code: courseCode, pass: 'component-backfill', status: 'running',
            current_seed: 0, seeds_completed: 0, total_seeds: 0,
            started_at: new Date().toISOString(), last_heartbeat: new Date().toISOString(),
            requested_by: 'dashboard', terminal: effectiveTerminal,
            agent_count: 1, respawn_count: 0, machine_name: ctx.MACHINE_NAME, build_mode: 'component-backfill'
          })
          .select('id').single();
        jobId = jobData?.id;
      } catch (e) {
        console.warn('[ComponentBackfill] build_jobs insert failed:', e.message);
      }

      const claudeCmd = withJobDone(`cd "${projectDir}" && CLAUDE_CODE_MAX_OUTPUT_TOKENS=128000 claude --model sonnet --dangerously-skip-permissions "$(cat ${tmpFile})"`, jobId);
      spawnInTerminal(ctx, claudeCmd, 'Component Backfill', courseCode);

      try {
        await ctx.supabase.from('orchestrator_messages').insert({
          course_code: courseCode,
          direction: 'agent_to_human',
          message: `Component backfill agent spawned — fixing M-LEGO components`,
          status: 'pending',
          metadata: { action: 'component_backfill_spawned' }
        });
      } catch (e) { /* non-critical */ }

      res.json({ ok: true, course_code: courseCode, job_id: jobId, message: 'Component backfill agent spawned' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // GET /build/zut-collisions/:courseCode — Detect production-direction ZUT collisions
  // (one English prompt → multiple distinct Chinese answers, across the course's phrases).
  router.get('/build/zut-collisions/:courseCode', async (req, res) => {
    try {
      const { courseCode } = req.params;
      const maxSeed = req.query.maxSeed ? parseInt(req.query.maxSeed, 10) : null;
      const nk = s => (s || '').toLowerCase().trim().replace(/[.?!,，。？！、]+$/, '');
      const nt = s => (s || '').replace(/[\s。，？！、.?!,]/g, '');
      let phrases = [], from = 0;
      while (true) {
        let q = ctx.supabase.from('course_practice_phrases')
          .select('known_text, target_text, seed_number')
          .eq('course_code', courseCode).neq('phrase_role', 'component');
        if (maxSeed) q = q.lte('seed_number', maxSeed);
        const { data, error } = await q.range(from, from + 999);
        if (error) throw error;
        if (!data || !data.length) break;
        phrases.push(...data);
        if (data.length < 1000) break;
        from += 1000;
      }
      const byK = new Map();
      for (const p of phrases) {
        const k = nk(p.known_text);
        if (!k || k.length < 2) continue;
        if (!byK.has(k)) byK.set(k, new Map());
        byK.get(k).set(nt(p.target_text), p.target_text);
      }
      // A stored female/male reading pair is the two-voice answer to a known side
      // that leaves the referent's gender open — it is licensed, not a collision.
      // Collapse each licensed pair to one representative before counting, so the
      // resolver agent is never briefed to "eliminate" the mechanism.
      const genderLicence = await loadGenderVariantLicence(ctx.supabase, courseCode);
      const collisions = [];
      for (const [k, m] of byK) {
        let targets = [...m.values()];
        if (genderLicence.size) {
          targets = targets.filter((t, i) =>
            !targets.some((o, j) => j < i && isLicensedGenderVariant(genderLicence, t, o)));
        }
        if (targets.length >= 2) collisions.push({ known: k, n: targets.length, targets: targets.slice(0, 4) });
      }
      collisions.sort((a, b) => b.n - a.n);
      res.json({
        ok: true, course_code: courseCode, total_phrases: phrases.length,
        collisions: { total: collisions.length, items: collisions.slice(0, 60) },
        complete: collisions.length === 0,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // POST /build/zut-resolve/:courseCode — Spawn agent to resolve ZUT collisions
  // (the native-speaker+methodologist at scale: consolidate / differentiate / standardise).
  router.post('/build/zut-resolve/:courseCode', async (req, res) => {
    try {
      const { courseCode } = req.params;
      const terminal = req.query.terminal || 'iTerm2';
      const port = ctx.config.PORT || 3471;
      const brief = `# ZUT Collision Resolution — ${courseCode}

You are the native-speaker + methodologist that humans cannot be at 58-language scale. Resolve every production-direction collision so that ONE English prompt → exactly ONE target answer (Zero Uncertainty Test). The learner must never doubt which to say.

## 1. Detect
GET http://localhost:${port}/api/build/zut-collisions/${courseCode} — returns collisions (one English → ≥2 distinct target answers, with seed-level detail available in course_practice_phrases).

## 2. Resolve each (apply the methodology — see ralph-methodology.md + synonym-choice-architecture.md)
- **CONSOLIDATE** — variants are true synonyms → pick the canonical target (most beginner-confident / simplest / most-frequent). Rewrite the losing variants' target_text to it. ⚠ FIRST check the losing variant is not a *taught LEGO of its own seed* — if it is, you'd orphan that seed's lesson; differentiate by seed-context or escalate instead of silently consolidating.
- **DIFFERENTIATE** — genuinely different senses English conflates (know-fact 知道 vs know-person 认识) → keep both targets, rewrite each ENGLISH known_text to be specific so each maps uniquely. The disambiguator MUST be in the learner-facing English prompt, not a note.
- **STANDARDISE** — same words, structural variant (了/在/吗 optional) → pick the full natural form, rewrite the others.
- **Content-safety**: flag archaic/pejorative targets (don't teach them as neutral).
- **Cross-methodology**: never drop a deliberately-taught particle to "fix" a collision (re-gloss instead).

## 3. Verify before applying
For each resolution, confirm it actually achieves ZUT (especially DIFFERENTIATE: are the new English prompts distinct enough that a learner reliably produces the right target? If not, it FAILS — consolidate instead).

## 4. Apply
- DIFFERENTIATE = update course_practice_phrases.known_text (cheap, NO audio regen).
- CONSOLIDATE / STANDARDISE = update course_practice_phrases.target_text, then the changed Chinese needs audio regen (note which seeds for a follow-up scoped /generate).
Apply gloss-edits (DIFFERENTIATE) first. Re-run the detector to confirm the count drops. Report what you changed + any high-risk items you escalated.`;
      const tmpFile = `/tmp/zut-resolve_${courseCode}_${Date.now()}.md`;
      fs.writeFileSync(tmpFile, brief);
      const projectDir = path.resolve(__dirname, '..', '..', '..');
      const effectiveTerminal = ctx.SPAWN_MODE === 'headless' ? 'headless' : terminal;
      let jobId;
      try {
        const { data: jobData } = await ctx.supabase.from('build_jobs').insert({
          course_code: courseCode, pass: 'zut-resolve', status: 'running',
          current_seed: 0, seeds_completed: 0, total_seeds: 0,
          started_at: new Date().toISOString(), last_heartbeat: new Date().toISOString(),
          requested_by: 'dashboard', terminal: effectiveTerminal,
          agent_count: 1, respawn_count: 0, machine_name: ctx.MACHINE_NAME, build_mode: 'zut-resolve'
        }).select('id').single();
        jobId = jobData?.id;
      } catch (e) { console.warn('[ZutResolve] build_jobs insert failed:', e.message); }
      const claudeCmd = withJobDone(`cd "${projectDir}" && unset CLAUDECODE && CLAUDE_CODE_MAX_OUTPUT_TOKENS=128000 claude --model opus --dangerously-skip-permissions "$(cat ${tmpFile})"`, jobId);
      spawnInTerminal(ctx, claudeCmd, 'ZUT Resolve', courseCode);
      try {
        await ctx.supabase.from('orchestrator_messages').insert({
          course_code: courseCode, direction: 'agent_to_human',
          message: 'ZUT resolution agent spawned — resolving collisions', status: 'pending',
          metadata: { action: 'zut_resolve_spawned' }
        });
      } catch (e) { /* non-critical */ }
      res.json({ ok: true, course_code: courseCode, job_id: jobId, message: 'ZUT resolution agent spawned' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // GET /build/component-gaps/:courseCode — Quick count of M-LEGOs needing components
  router.get('/build/component-gaps/:courseCode', async (req, res) => {
    try {
      const { courseCode } = req.params;
      const cjk = /^(zho|jpn|kor|cmn|tha|mya|lao|khm)/.test(courseCode);

      // Single query, filter in JS (PostgREST can't match JSONB empty arrays)
      const { data: allMLegos, error } = await ctx.supabase
        .from('course_legos')
        .select('known_text, target_text, components')
        .eq('course_code', courseCode)
        .eq('type', 'M')
        .eq('is_new', true);

      if (error) throw error;

      let nullCount = 0, emptyCount = 0, partialCount = 0;

      for (const l of (allMLegos || [])) {
        const comps = l.components;
        const kw = (l.known_text || '').trim().split(/\s+/).length;
        const tw = (l.target_text || '').trim().split(/\s+/).length;

        // Skip single-word targets (can't split further) unless CJK
        if (kw < 2) continue;
        if (!cjk && tw < 2) continue;

        if (comps === null || comps === undefined) {
          nullCount++;
        } else if (Array.isArray(comps) && comps.length === 0) {
          emptyCount++;
        } else if (Array.isArray(comps) && comps.length === 1 && kw >= 2) {
          // Single component: if its target is a substring of the LEGO target,
          // the residual is structural (e.g. Greek να, Spanish se) — not a gap.
          const compTarget = (comps[0].target || '').trim();
          const legoTarget = (l.target_text || '').trim();
          if (compTarget !== legoTarget && !legoTarget.includes(compTarget)) partialCount++;
        }
      }

      const totalGaps = nullCount + emptyCount + partialCount;

      res.json({
        course_code: courseCode,
        total_m_legos: (allMLegos || []).length,
        gaps: {
          null_components: nullCount,
          empty_components: emptyCount,
          partial_components: partialCount,
          total: totalGaps
        },
        complete: totalGaps === 0
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ── Phrase Backfill ──────────────────────────────────────────────────────
  //
  // POST /build/backfill-submit/:courseCode — Add USE phrases to existing LEGOs.
  // Unlike /v2/phrases which enforces minimums, this appends to existing phrases
  // and continues numbering from where existing phrases left off.
  //
  // POST /build/backfill-phrases/:courseCode — Spawn a backfill agent.
  // Finds under-threshold LEGOs and spawns a Sonnet agent to write missing USE phrases.

  const { makePhraseId, computeLegoPosition, partitionBareLegoPhrases } = require('../lib/phrase-structure.cjs');
  const { normalizeForContainment } = require('../lib/text-normalization.cjs');

  router.post('/build/backfill-submit/:courseCode', async (req, res) => {
    try {
      const courseCode = req.params.courseCode;
      const { phrases } = req.body;

      if (!phrases || !Array.isArray(phrases) || phrases.length === 0) {
        return res.status(400).json({ error: 'phrases must be a non-empty array' });
      }

      const errors = [];
      let totalInserted = 0;

      // One event for the whole backfill batch; every USE row it writes carries its id.
      const eventId = req.contentEdit
        ? await req.contentEdit.record({
            scope: {
              lego_ids: phrases.map(e => `S${String(e.seed_number).padStart(4, '0')}L${String(e.lego_index).padStart(2, '0')}`),
              rows: phrases.length,
            },
          })
        : null;

      for (const entry of phrases) {
        const { seed_number, lego_index, use = [] } = entry;
        const label = `S${String(seed_number).padStart(4, '0')}L${String(lego_index).padStart(2, '0')}`;

        if (seed_number <= 3) {
          errors.push({ entry: label, error: 'Seeds 1-3 excluded from backfill (insufficient prior vocab)' });
          continue;
        }

        if (!use.length) {
          errors.push({ entry: label, error: 'No USE phrases provided' });
          continue;
        }

        // Verify LEGO exists and is new
        const { data: lego, error: legoErr } = await ctx.supabase
          .from('course_legos')
          .select('known_text, target_text, type, is_new')
          .eq('course_code', courseCode)
          .eq('seed_number', seed_number)
          .eq('lego_index', lego_index)
          .single();

        if (legoErr || !lego) {
          errors.push({ entry: label, error: 'LEGO not found' });
          continue;
        }
        if (!lego.is_new) {
          errors.push({ entry: label, error: 'LEGO is duplicate (is_new: false)' });
          continue;
        }

        // A backfill exists to raise a LEGO above the phrase floor — the one
        // thing it must never do is top the count up with the LEGO itself.
        const bareBackfill = partitionBareLegoPhrases(use, lego.target_text).bare;
        if (bareBackfill.length > 0) {
          errors.push({ entry: label, error: `${bareBackfill.length} phrase(s) are the bare LEGO "${lego.target_text}" — backfill must add real practice, not a copy of the LEGO` });
          continue;
        }

        // Check containment — each phrase must contain the LEGO target
        const legoTargetNorm = normalizeForContainment(lego.target_text);
        const containmentFails = use.filter(p => {
          const target = p.target_text || p.target || '';
          return !normalizeForContainment(target).includes(legoTargetNorm);
        });
        if (containmentFails.length > 0) {
          errors.push({ entry: label, error: `${containmentFails.length} phrase(s) don't contain LEGO target "${lego.target_text}"` });
          continue;
        }

        // Get max existing USE phrase number from IDs (not count — IDs may have gaps)
        const { data: existingUse } = await ctx.supabase
          .from('course_practice_phrases')
          .select('id')
          .eq('course_code', courseCode)
          .eq('seed_number', seed_number)
          .eq('lego_index', lego_index)
          .eq('phrase_role', 'use');

        let maxUseNum = 0;
        for (const row of existingUse || []) {
          // ID format: {course_code}:S{NNNN}L{NN}U{NN}
          const match = row.id.match(/U(\d+)$/);
          if (match) maxUseNum = Math.max(maxUseNum, parseInt(match[1], 10));
        }

        // Get max position for this LEGO to continue from
        const { data: maxPosRow } = await ctx.supabase
          .from('course_practice_phrases')
          .select('position')
          .eq('course_code', courseCode)
          .eq('seed_number', seed_number)
          .eq('lego_index', lego_index)
          .order('position', { ascending: false })
          .limit(1);

        const startUseNum = maxUseNum + 1;
        const startPosition = (maxPosRow?.[0]?.position || 0) + 1;

        // Build phrase rows
        const rows = use.map((p, i) => ({
          id: makePhraseId(courseCode, seed_number, lego_index, 'use', startUseNum + i),
          course_code: courseCode,
          seed_number,
          lego_index,
          position: startPosition + i,
          known_text: p.known_text || p.known,
          target_text: p.target_text || p.target,
          word_count: (p.target_text || p.target).length,
          lego_count: ((p.known_text || p.known).match(/\s+/g) || []).length + 1,
          phrase_role: 'use',
          connected_lego_ids: [],
          lego_position: computeLegoPosition(p.target_text || p.target, lego.target_text),
          metadata: {
            format: 'build_use',
            pipeline: 'backfill',
            score: p.score || p.target_score,
            target_score: p.target_score,
            scored_at: new Date().toISOString()
          },
          status: 'draft',
          version: 1,
          last_edit_event_id: eventId
        }));

        const { error: insertErr } = await ctx.supabase
          .from('course_practice_phrases')
          .upsert(rows, { onConflict: 'id' });

        if (insertErr) {
          errors.push({ entry: label, error: `Insert failed: ${insertErr.message}` });
          continue;
        }
        totalInserted += rows.length;
      }

      console.log(`[BACKFILL] ${courseCode}: ${totalInserted} phrases inserted, ${errors.length} errors`);

      // Clear flagged_at on backfilled seeds — the reason for flagging (under-threshold) is resolved
      if (totalInserted > 0) {
        const backfilledSeeds = [...new Set(phrases.map(p => p.seed_number))];
        ctx.supabase.from('course_seeds')
          .update({ flagged_at: null, last_edit_event_id: eventId })
          .eq('course_code', courseCode)
          .in('seed_number', backfilledSeeds)
          .not('flagged_at', 'is', null)
          .then(({ error: flagErr }) => {
            if (flagErr) console.error('[BACKFILL] Failed to clear flags:', flagErr.message);
            else console.log(`[BACKFILL] Cleared flags on seeds: ${backfilledSeeds.join(', ')}`);
          });
      }

      // Update build_jobs with progress + activity log (fire-and-forget)
      if (totalInserted > 0) {
        const progressTimestamp = new Date().toISOString();
        const seedNums = [...new Set(phrases.map(p => p.seed_number))];
        const activityEntry = {
          at: progressTimestamp,
          seed: seedNums.length === 1 ? seedNums[0] : null,
          phrases: totalInserted,
          msg: seedNums.length === 1
            ? `Seed ${seedNums[0]}: backfilled ${totalInserted} phrases`
            : `Backfilled ${totalInserted} phrases across ${seedNums.length} seeds`
        };
        ctx.supabase.from('build_jobs')
          .select('id, metadata, seeds_completed')
          .eq('course_code', courseCode)
          .eq('status', 'running')
          .single()
          .then(({ data: jobRow }) => {
            if (!jobRow) return;
            const meta = jobRow.metadata || {};
            const log = Array.isArray(meta.activity_log) ? meta.activity_log : [];
            log.push(activityEntry);
            while (log.length > 20) log.shift();
            meta.activity_log = log;
            return ctx.supabase.from('build_jobs')
              .update({
                seeds_completed: (jobRow.seeds_completed || 0) + seedNums.length,
                last_heartbeat: progressTimestamp,
                last_progress_at: progressTimestamp,
                metadata: meta
              })
              .eq('id', jobRow.id);
          })
          .catch(err => console.error('[BACKFILL] build_jobs update failed:', err.message));
      }

      res.json({
        ok: true,
        course_code: courseCode,
        phrases_inserted: totalInserted,
        entries_processed: phrases.length,
        errors: errors.length > 0 ? errors : undefined
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // POST /build/backfill-phrases/:courseCode — Spawn backfill agent
  router.post('/build/backfill-phrases/:courseCode', async (req, res) => {
    const { courseCode } = req.params;
    const terminal = req.query.terminal || 'iTerm2';

    try {
      // Fetch brief (forward query params like min_use / seeds to the brief generator)
      const briefQuery = new URLSearchParams(req.query).toString();
      const briefUrl = `http://localhost:${ctx.config.PORT || 3471}/api/brief/${courseCode}/backfill-phrases${briefQuery ? '?' + briefQuery : ''}`;
      const brief = await fetchBrief(briefUrl);

      // Parse seed count from brief text ("in **N seeds**")
      const seedMatch = brief.match(/in\s+\*\*(\d+)\s+seed/);
      const underThresholdCount = seedMatch ? parseInt(seedMatch[1]) : 1;

      const tmpFile = `/tmp/backfill_phrases_${courseCode}_${Date.now()}.md`;
      fs.writeFileSync(tmpFile, brief);

      // Create build_jobs row (clear any stale running backfill-phrases first)
      await ctx.supabase
        .from('build_jobs')
        .update({ status: 'stopped', completed_at: new Date().toISOString() })
        .eq('course_code', courseCode)
        .eq('pass', 'backfill-phrases')
        .in('status', ['pending', 'running', 'stalled']);

      const { data: jobRow, error: jobErr } = await ctx.supabase
        .from('build_jobs')
        .insert({
          course_code: courseCode,
          pass: 'backfill-phrases',
          status: 'running',
          current_seed: 0,
          seeds_completed: 0,
          total_seeds: underThresholdCount || 1,
          started_at: new Date().toISOString(),
          last_heartbeat: new Date().toISOString(),
          requested_by: 'dashboard',
          machine_name: ctx.MACHINE_NAME || 'unknown'
        })
        .select('id')
        .single();

      if (jobErr) console.error('[BACKFILL] build_jobs insert failed:', jobErr.message);
      const jobId = jobRow?.id;

      const projectDir = path.resolve(__dirname, '..', '..', '..');
      const effectiveTerminal = ctx.SPAWN_MODE === 'headless' ? 'headless' : terminal;

      const bfModel = ['opus', 'sonnet', 'fable', 'haiku'].includes(req.query.model) ? req.query.model : 'sonnet';
      let claudeCmd = `cd "${projectDir}" && CLAUDE_CODE_MAX_OUTPUT_TOKENS=128000 claude --model ${bfModel} --dangerously-skip-permissions "$(cat ${tmpFile})"`;
      claudeCmd = withJobDone(claudeCmd, jobId);
      spawnInTerminal(ctx, claudeCmd, 'Backfill', courseCode);

      await ctx.supabase.from('orchestrator_messages').insert({
        course_code: courseCode,
        direction: 'agent_to_human',
        message: `Backfill agent spawned — adding USE phrases to under-threshold LEGOs`,
        status: 'pending',
        metadata: { action: 'backfill_phrases_spawned' }
      });

      res.json({ ok: true, course_code: courseCode, job_id: jobId, message: 'Backfill agent spawned' });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  return router;
};
module.exports.seedGridReadFailure = seedGridReadFailure;
