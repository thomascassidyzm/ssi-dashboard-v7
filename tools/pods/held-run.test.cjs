// The held-copy writer on made-up rows (cs #149): stop part-way, finish, undo. In memory, no database.
import { describe, it, expect } from 'vitest'

const { runBatches } = require('./held-run.cjs')
const { invert } = require('./switch-pod-clip-pointers.cjs')

const clone = (v) => JSON.parse(JSON.stringify(v))
function memoryStore (db) {
  return {
    async transaction (fn) {
      const kept = clone(db)
      try {
        await fn({
          held: async () => db.visibility === 'held',
          read: async (ids) => new Map(ids.filter((id) => db.rows[id]).map((id) => [id, db.rows[id]])),
          write: async (r) => { db.writes++; Object.assign(db.rows[r.id], clone(r.after)) },
          readCast: async () => db.speakers,
          writeCast: async (c) => { db.speakers = clone(c) },
        })
      } catch (e) { Object.assign(db, { rows: kept.rows, speakers: kept.speakers, writes: kept.writes }); throw e }
    },
  }
}
const made = () => ({ visibility: 'held', writes: 0, speakers: { Anna: { voice_id: 'old' } },
  rows: Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`r${n}`, { target_audio_id: `old${n}`, sentence_audio_ids: n % 2 ? [`a${n}`, `b${n}`] : null }])) })
const planFor = (db) => ({ podId: 'made:up', jobLabel: '#149',
  speakers: { before: clone(db.speakers), after: { Anna: { voice_id: 'new' } } },
  rows: Object.keys(db.rows).map((id) => ({ id, before: clone(db.rows[id]), after: { target_audio_id: `new-${id}`, sentence_audio_ids: [`x-${id}`, `y-${id}`] } })) })
const go = (db, plan, between) => runBatches({ rows: plan.rows, speakers: plan.speakers, store: memoryStore(db), between, batch: 2 })
const stopAfter = (n) => { let calls = 0; return async () => { if (++calls > n) throw new Error('memory low') } }

it('a caller hanging up does not release the restart while the run goes on', async () => {
  const fs = require('fs'), os = require('os'), path = require('path')
  const { middleware } = require('../../services/shared/work-stamp.cjs')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stamp-'))
  const inFlight = () => JSON.parse(fs.readFileSync(path.join(dir, 'u.json'), 'utf8')).inFlight
  const on = {}
  const req = { method: 'POST', originalUrl: '/api/admin/pods/nld_for_eng/rerecord', body: { apply: true }, headers: {} }
  middleware('u', { dir })(req, { on: (e, f) => { on[e] = f }, statusCode: 200 }, () => {})
  let finish
  req.workDone = new Promise((resolve) => { finish = resolve })
  on.close()
  expect(inFlight()).toBe(1)
  finish()
  await req.workDone
  await new Promise((resolve) => setImmediate(resolve))
  expect(inFlight()).toBe(0)
})

describe('held-run on made-up rows', () => {
  it('stops part-way saying what was done, finishes on a second run without repeating, and undoes to the start', async () => {
    const db = made(), start = clone(db), plan = planFor(db)
    const first = await go(db, plan, stopAfter(1))
    expect(first).toMatchObject({ done: ['r1', 'r2'], notDone: ['r3', 'r4', 'r5'], stopped: 'memory low', cast: 'not done' })
    const second = await go(db, plan)
    expect(second).toMatchObject({ done: ['r3', 'r4', 'r5'], alreadyDone: ['r1', 'r2'], notDone: [], stopped: null, cast: 'done' })
    expect(db.writes).toBe(5)
    expect(await go(db, invert(plan))).toMatchObject({ notDone: [], stopped: null, cast: 'done' })
    expect({ ...db, writes: 0 }).toEqual(start)
  })
  it('undoes a part-finished run', async () => {
    const db = made(), start = clone(db), plan = planFor(db)
    await go(db, plan, stopAfter(2))
    expect(await go(db, invert(plan))).toMatchObject({ done: ['r1', 'r2', 'r3', 'r4'], alreadyDone: ['r5'], stopped: null, cast: 'already done' })
    expect({ ...db, writes: 0 }).toEqual(start)
  })
  it('stops at the first line that differs, and keeps nothing from that batch', async () => {
    const db = made(), plan = planFor(db)
    db.rows.r4.target_audio_id = 'someone else'
    const r = await go(db, plan)
    expect(r.done).toEqual(['r1', 'r2'])
    expect(r.stopped).toMatch(/row r4: target_audio_id/)
    expect(db.rows.r3.target_audio_id).toBe('old3')
  })
  it('checks held at the write', async () => {
    const db = made(), plan = planFor(db)
    db.visibility = 'live'
    expect(await go(db, plan)).toMatchObject({ done: [], stopped: 'the pod is no longer held' })
    expect(db.writes).toBe(0)
  })
})

it('changed words are refused on the route, forwards and as an undo', () => {
  const { planProblems } = require('./switch-pod-clip-pointers.cjs')
  const plan = { podId: 'made:up', rows: [{ id: 'r1', before: { target_text: 'a.' }, after: { target_text: 'b.' } }] }
  for (const p of [plan, invert(plan)]) expect(planProblems(p, null, { held: true, heldOnly: true }).join()).toMatch(/target_text/)
})
