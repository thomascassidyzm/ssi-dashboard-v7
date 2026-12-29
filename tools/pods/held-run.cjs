'use strict'
/**
 * held-run.cjs — how the pod re-recording tools write to a HELD copy when Popty's routes run them (cs #149, #528's
 * conditions of 2026-12-29). The routes pass --held-only; the tools then:
 *   - pace every statement through the load governor, refuse to start under START_MB of free database memory, and stop
 *     before the next batch under STOP_MB, or when that cannot be read, or when the route's time limit asks them to;
 *   - check the pod is still held, and each row still as planned, in the same transaction as the write;
 *   - stop at the first difference and say exactly which rows were done, already done, and not done.
 * A row already in its after-state counts as done, so running the same plan again finishes it, and a rollback file
 * (the plan inverted) undoes a part-finished run as well as a whole one.
 */
const { dbFreeMemory } = require('../../services/shared/db-memory-floor.cjs')

const START_MB = 1200
const STOP_MB = 1000
const BATCH = 20

/** Key-order-free JSON: jsonb comes back with its own key order. */
const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`
  : JSON.stringify(v ?? null))
const same = (a, b) => canon(a) === canon(b)

/** Pure: 'done' | 'todo', or a sentence saying what differs. `expect` = fields that must match but are not written. */
function rowState (current, r) {
  if (!current) return `row ${r.id}: not in this pod`
  for (const k of Object.keys(r.expect || {})) if (!same(current[k], r.expect[k])) return `row ${r.id}: ${k} is not what the plan was made from`
  const keys = Object.keys(r.after)
  if (keys.every((k) => same(current[k], r.after[k]))) return 'done'
  const off = keys.find((k) => !same(current[k], r.before[k]))
  return off ? `row ${r.id}: ${off} is not what the plan was made from` : 'todo'
}

/**
 * Write rows in small batches, each its own transaction. Never throws for a stop: returns what happened.
 * store.transaction(fn) runs fn({ held(), read(ids) -> Map, write(row), readCast(), writeCast(cast) }) and rolls back if it throws.
 */
async function runBatches ({ rows, speakers = null, store, between = async () => {}, batch = BATCH }) {
  const out = { done: [], alreadyDone: [], notDone: rows.map((r) => r.id), stopped: null, cast: speakers ? 'not done' : null }
  const settle = (ids, into) => { into.push(...ids); const s = new Set(ids); out.notDone = out.notDone.filter((id) => !s.has(id)) }
  try {
    for (let i = 0; i < rows.length; i += batch) {
      const part = rows.slice(i, i + batch)
      await between(part.length)
      const wrote = [], already = []
      await store.transaction(async (tx) => {
        if (!await tx.held()) throw new Error('the pod is no longer held')
        const now = await tx.read(part.map((r) => r.id))
        for (const r of part) {
          const state = rowState(now.get(r.id), r)
          if (state === 'done') { already.push(r.id); continue }
          if (state !== 'todo') throw new Error(state)
          await tx.write(r)
          wrote.push(r.id)
        }
      })
      settle(wrote, out.done); settle(already, out.alreadyDone)
    }
    if (speakers) {
      await between(1)
      await store.transaction(async (tx) => {
        if (!await tx.held()) throw new Error('the pod is no longer held')
        const now = await tx.readCast()
        if (same(now, speakers.after)) { out.cast = 'already done'; return }
        if (!same(now, speakers.before)) throw new Error('the speakers cast is not what the plan was made from')
        await tx.writeCast(speakers.after)
      })
      if (out.cast !== 'already done') out.cast = 'done'
    }
  } catch (e) { out.stopped = e.message }
  return out
}

/** Say exactly what was and was not done. */
function report (label, r) {
  console.log(`${label}: ${r.stopped ? `STOPPED: ${r.stopped}` : 'finished'}`)
  console.log(`  done ${r.done.length}, already done ${r.alreadyDone.length}, not done ${r.notDone.length}${r.cast ? `; speakers cast ${r.cast}` : ''}`)
  if (r.stopped && r.done.length) console.log(`  done: ${r.done.join(' ')}`)
  if (r.notDone.length) console.log(`  not done: ${r.notDone.join(' ')}\n  Running the same thing again finishes these and repeats nothing.`)
}

/** The live store: one pg transaction per batch, with the pod row locked so it cannot be put live under the write. */
function pgStore (pg, podId, { fields, castOf }) {
  return {
    async transaction (fn) {
      await pg.query('begin')
      try {
        await fn({
          held: async () => (await pg.query('select visibility from listening_pods where id = $1 for update', [podId])).rows[0]?.visibility === 'held',
          read: async (ids) => new Map((await pg.query(`select id, ${fields.join(', ')} from listening_pod_sentences where pod_id = $1 and id = any($2::text[]) for update`, [podId, ids])).rows.map((c) => [c.id, c])),
          write: async (r) => {
            const keys = Object.keys(r.after)
            const res = await pg.query(`update listening_pod_sentences set ${keys.map((k, i) => `${k} = $${i + 2}${castOf(k)}`).join(', ')}, updated_at = now() where id = $1`,
              [r.id, ...keys.map((k) => (castOf(k) === '::jsonb' && r.after[k] != null ? JSON.stringify(r.after[k]) : r.after[k]))])
            if (res.rowCount !== 1) throw new Error(`row ${r.id}: the write did not land`)
          },
          readCast: async () => (await pg.query('select speakers from listening_pods where id = $1', [podId])).rows[0]?.speakers,
          writeCast: async (cast) => { await pg.query('update listening_pods set speakers = $2::jsonb, updated_at = now() where id = $1', [podId, JSON.stringify(cast)]) },
        })
        await pg.query('commit')
      } catch (e) { await pg.query('rollback').catch(() => {}); throw e }
    },
  }
}

let stopAsked = false
/** Call first, before any client is built. Throws under START_MB. Returns between(n), which throws when the run must stop. */
function startGuard (tool, { read = dbFreeMemory } = {}) {
  const gate = require('../../services/shared/db-load-gate.cjs')
  gate.install(tool)
  const mb = read().freeMB
  if (mb == null) throw new Error('REFUSED TO START: the database memory log is missing or stale')
  if (mb < START_MB) throw new Error(`REFUSED TO START: database free memory ${mb} MB, under ${START_MB}. Nothing was written.`)
  // The route's time limit sends SIGTERM: finish the item in hand, report, exit. A hung item gets a minute.
  process.on('SIGTERM', () => { stopAsked = true; setTimeout(() => { console.error('STOPPED: the item in hand did not finish within a minute of the time limit'); process.exit(3) }, 60000).unref() })
  return async function between (n = 1) {
    if (stopAsked) throw new Error('the time limit was reached')
    const now = read().freeMB
    if (now == null) throw new Error('the database memory log is missing or stale')
    if (now < STOP_MB) throw new Error(`database free memory ${now} MB, under ${STOP_MB}`)
    await gate.admitBatch(tool, n)
  }
}

/** Who and which pod, written before anything else: this write landing also proves the login may write, so no file is uploaded first. */
async function recordRun (sb, { tool, operation, podId, scope = {}, detail = {} }) {
  const { serviceIdentity } = require('../../services/shared/editor-identity.cjs')
  const { recordContentEdit } = require('../../services/shared/content-edit-log.cjs')
  await recordContentEdit(sb, {
    identity: serviceIdentity(tool, { role: 'content-sweep' }), courseCode: podId.split(':')[0], surface: `tools/pods/${tool}.cjs`, operation,
    scope: { pod_id: podId, ...scope }, detail: { by: process.env.CS_JOB_LABEL || null, ...detail },
  })
}

module.exports = { START_MB, STOP_MB, BATCH, same, rowState, runBatches, report, pgStore, startGuard, recordRun }
