/** Made-up rows only: no database. Run: npx vitest run services/mission-control-builds-now */
import { describe, it, expect } from 'vitest'

const { readBuildsNow, buildsNowHandler, ACTIVE_LIMIT } = require('./mission-control-builds-now.cjs')

const row = (id, course_code, status, extra = {}) => ({
  id, course_code, status, pass: 'build-team', started_at: null, last_progress_at: null, metadata: {}, ...extra,
})
const value = (r, col) => col === 'metadata->auto_resume->>state' ? r.metadata?.auto_resume?.state : r[col]

/** Applies the real filters to the rows and records every statement, so a dropped filter fails here. */
function fakeDb(rows, { failOn = 0 } = {}) {
  const statements = []
  const from = (table) => {
    const s = { table, filters: [], limit: null }
    statements.push(s)
    const n = statements.length
    const q = {
      select(columns) { s.columns = columns; return q },
      eq(col, v) { s.filters.push([col, [v]]); return q },
      in(col, vs) { s.filters.push([col, vs]); return q },
      order(col, { ascending }) { s.order = [col, ascending]; return q },
      limit(l) { s.limit = l; return q },
      then(ok, bad) {
        if (n === failOn) return Promise.resolve({ data: null, error: { message: 'timed out' } }).then(ok, bad)
        let out = rows.filter((r) => s.filters.every(([c, vs]) => vs.includes(value(r, c))))
        if (s.order) {
          const [c, asc] = s.order
          out = [...out].sort((a, b) => String(a[c]).localeCompare(String(b[c])) * (asc ? 1 : -1))
        }
        out = out.slice(0, s.limit ?? undefined)
          .map((r) => ({ ...r, state: r.metadata?.auto_resume?.state, at: r.metadata?.auto_resume?.at }))
        return Promise.resolve({ data: out, error: null }).then(ok, bad)
      },
    }
    return q
  }
  return { from, statements }
}

const ROWS = [
  row('j1', 'aaa_for_eng', 'running', { started_at: '2026-09-01T10:00:00Z', last_progress_at: '2026-09-01T11:00:00Z' }),
  row('j2', 'bbb_for_eng', 'stalled', { started_at: '2026-09-02T10:00:00Z' }),
  row('j3', 'ccc_for_eng', 'pending'),
  row('j4', 'ddd_for_eng', 'pending', { pass: 'translate' }),
  row('j5', 'eee_for_eng', 'stopped', { metadata: { auto_resume: { state: 'scheduled', at: '2026-12-31T18:00:00Z' } } }),
  row('j6', 'fff_for_eng', 'stopped', { metadata: { auto_resume: { state: 'cancelled', at: '2026-12-01T18:00:00Z' } } }),
  row('j7', 'ggg_for_eng', 'stopped'),
  row('j8', 'hhh_for_eng', 'complete'),
]

async function call(db, initialized = true) {
  const out = { status: 200 }
  const res = { status(c) { out.status = c; return res }, json(b) { out.body = b; return res } }
  await buildsNowHandler({
    supabaseClient: { isInitialized: () => initialized, getClient: () => db }, logger: { error() {} },
  })({}, res)
  return out
}

describe('builds-now', () => {
  it('answers the queue, the scheduled restarts and the running builds', async () => {
    const { status, body } = await call(fakeDb(ROWS))
    expect(status).toBe(200)
    expect(body.queued).toBe(1)
    expect(body.scheduled_restarts).toEqual([
      { course_code: 'eee_for_eng', job_id: 'j5', state: 'scheduled', at: '2026-12-31T18:00:00Z' },
    ])
    expect(body.running).toEqual([
      { course_code: 'bbb_for_eng', job_id: 'j2', status: 'stalled', started_at: '2026-09-02T10:00:00Z', last_save_at: null },
      { course_code: 'aaa_for_eng', job_id: 'j1', status: 'running', started_at: '2026-09-01T10:00:00Z', last_save_at: '2026-09-01T11:00:00Z' },
    ])
    expect(body.truncated).toBe(false)
  })

  it('sends two limited, status-filtered build_jobs statements however many builds there are', async () => {
    const db = fakeDb(Array.from({ length: 40 }, (_, i) => row(`r${i}`, `c${i}_for_eng`, 'running')))
    expect((await readBuildsNow(db)).running).toHaveLength(40)
    expect(db.statements).toHaveLength(2)
    for (const s of db.statements) {
      expect(s.table).toBe('build_jobs')
      expect(s.columns).not.toContain('*')
      expect(s.filters.some(([c]) => c === 'status')).toBe(true)
      expect(s.limit).toBeGreaterThan(0)
    }
  })

  it('says when the row limit cut the list, and keeps running builds ahead of queued ones', async () => {
    const pending = Array.from({ length: ACTIVE_LIMIT }, (_, i) => row(`p${i}`, `c${i}_for_eng`, 'pending'))
    const now = await readBuildsNow(fakeDb([...pending, ROWS[0]]))
    expect(now.truncated).toBe(true)
    expect(now.running.map((r) => r.job_id)).toEqual(['j1'])
  })

  it.each([1, 2])('answers 503, not an empty list, when statement %i fails, and does not retry', async (failOn) => {
    const db = fakeDb(ROWS, { failOn })
    const r = await call(db)
    expect(r.status).toBe(503)
    expect(r.body.running).toBeUndefined()
    expect(db.statements).toHaveLength(failOn)
  })

  it('answers 503 without a statement when the database client is not ready', async () => {
    const db = fakeDb(ROWS)
    expect((await call(db, false)).status).toBe(503)
    expect(db.statements).toHaveLength(0)
  })
})
