'use strict'
/**
 * GET /api/mission-control/builds-now — the light build list (cs #557·BG).
 *
 * The full list (/api/mission-control/jobs) sends 1 + 2 statements PER BUILD (chat messages, then an exact
 * seed count, one build after another) and reads whole rows including the activity log. With Popty's
 * limiter spacing statements out, that passed 6 s on 31 Dec 2026. This one always sends at most TWO, both to
 * build_jobs, both read-only, both filtered on status and row-limited, however many builds there are.
 *
 * A failed read answers 503, never an empty list: "nothing queued" must be something the database said.
 */

const ACTIVE_COLUMNS = 'id, course_code, pass, status, started_at, last_progress_at'
const RESTART_COLUMNS = 'id, course_code, state:metadata->auto_resume->>state, at:metadata->auto_resume->>at'
const ACTIVE_LIMIT = 100
const RESTART_LIMIT = 50

async function readBuildsNow(supabase) {
  // status descending = stalled, running, pending: a cut-off list loses queued rows before running ones.
  const active = await supabase
    .from('build_jobs')
    .select(ACTIVE_COLUMNS)
    .in('status', ['pending', 'running', 'stalled'])
    .order('status', { ascending: false })
    .limit(ACTIVE_LIMIT)
  if (active.error) throw new Error(active.error.message)

  // The restart plan lives on the stopped row. 'starting' counts too, as it does for Stop (build-manager.cjs).
  const restarts = await supabase
    .from('build_jobs')
    .select(RESTART_COLUMNS)
    .eq('status', 'stopped')
    .eq('pass', 'build-team')
    .in('metadata->auto_resume->>state', ['scheduled', 'starting'])
    .limit(RESTART_LIMIT)
  if (restarts.error) throw new Error(restarts.error.message)

  const rows = active.data || []
  const planned = restarts.data || []
  return {
    // Only build-team rows wait in the build queue (build-lanes.cjs).
    queued: rows.filter((r) => r.status === 'pending' && r.pass === 'build-team').length,
    scheduled_restarts: planned.map((r) => ({ course_code: r.course_code, job_id: r.id, state: r.state, at: r.at })),
    // Stop closes 'stalled' rows as well as 'running' ones, so both are listed, each with its status.
    running: rows.filter((r) => r.status !== 'pending').map((r) => ({
      course_code: r.course_code,
      job_id: r.id,
      status: r.status,
      started_at: r.started_at,
      // last_progress_at moves only when seed progress is recorded; last_heartbeat is refreshed even for a dead builder.
      last_save_at: r.last_progress_at,
    })),
    truncated: rows.length >= ACTIVE_LIMIT || planned.length >= RESTART_LIMIT,
  }
}

function buildsNowHandler({ supabaseClient, logger }) {
  return async (req, res) => {
    try {
      if (!supabaseClient.isInitialized()) throw new Error('database client not ready')
      const now = await readBuildsNow(supabaseClient.getClient())
      res.json({ ok: true, ...now, timestamp: new Date().toISOString() })
    } catch (err) {
      logger.error('[Mission Control] builds-now read failed:', err.message)
      res.status(503).json({ ok: false, error: 'Could not read the builds' })
    }
  }
}

module.exports = { readBuildsNow, buildsNowHandler, ACTIVE_LIMIT }
