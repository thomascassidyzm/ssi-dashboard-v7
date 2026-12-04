'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { createTakenLines, KEEP_MS } = require('./booth-taken-lines.cjs')
const { createSavedQueues } = require('./booth-queue-saved.cjs')
const { createBoothQueueCache } = require('./booth-queue-cache.cjs')

const VOICE = 'human_catrinlliar_cym_n'
const LINE = 'health:already-saved'
const value = (readStartedAt) => ({ readStartedAt, recordist: { voiceId: VOICE, spellings: ['catrin_alias'] },
  queue: { lines: [{ id: LINE, recorded: false }] } })

test('a take saved during a three-minute build is remembered even after its one-minute margin', async () => {
  let t = 100_000
  const receipts = createTakenLines({ now: () => t })
  const cache = createBoothQueueCache({ now: () => t })
  let finish
  const pending = cache.get(VOICE, () => {
    const snapshot = value(t)
    return new Promise((resolve) => { finish = () => resolve(snapshot) })
  })
  await new Promise(setImmediate)
  t += 10_000
  receipts.note(VOICE, LINE)
  cache.invalidateVoice(VOICE)
  t += 170_000
  finish()
  const got = await pending
  assert.equal(got.fresh, false, 'a build overtaken by a take tells the browser to reconcile')
  assert.deepEqual([...receipts.sinceBuild(got)], [LINE])
  t += 5 * 60_000
  assert.deepEqual([...receipts.sinceBuild({ ...got, ageMs: 300_000 })], [LINE], 'time spent serving the same build cannot lose the take')
})

test('restart restores receipts even when the stale queue copy predates the take', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'booth-taken-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  let clock = 100_000
  const queues = createSavedQueues({ dir: path.join(dir, 'queues'), now: () => clock })
  queues.save(VOICE, value(clock), clock)
  await queues.flush()
  clock += 5_000
  const receiptsDir = path.join(dir, 'receipts')
  createTakenLines({ dir: receiptsDir, now: () => clock }).note(VOICE, LINE)

  // New instances: no process memory or shutdown flush survived.
  const [saved] = await createSavedQueues({ dir: path.join(dir, 'queues'), now: () => clock }).loadAll()
  const receipts = createTakenLines({ dir: receiptsDir, now: () => clock })
  assert.equal(saved.value.readStartedAt, 100_000)
  assert.equal(saved.value.queue.lines[0].recorded, false)
  assert.deepEqual([...receipts.sinceBuild({ value: saved.value, ageMs: 5_000 })], [LINE])
})

test('voice aliases share receipts, another voice does not, and legacy disk queues remain protected', () => {
  const receipts = createTakenLines({ now: () => 100_000 })
  receipts.note('catrin_alias', LINE)
  receipts.note('another_voice', 'not-hers')
  assert.deepEqual([...receipts.sinceBuild({ value: value(undefined), ageMs: 0 })], [LINE])
  assert.deepEqual([...receipts.sinceBuild({ value: { recordist: { voiceId: 'nobody' } } })], [])
})

test('a later build takes over and receipts expire beyond the saved-queue lifetime', () => {
  let t = 100_000
  const receipts = createTakenLines({ now: () => t })
  receipts.note(VOICE, LINE)
  assert.deepEqual([...receipts.sinceBuild({ value: value(t + 61_000) })], [])
  t += KEEP_MS
  assert.deepEqual([...receipts.sinceBuild({ value: value(undefined) })], [])
})

test('a disk write failure keeps the accepted take protected in this process and reports the failure', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'booth-taken-fail-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const blocked = path.join(dir, 'file')
  fs.writeFileSync(blocked, 'not a directory')
  const warnings = []
  const receipts = createTakenLines({ dir: blocked, now: () => 100_000, logger: { warn: (s) => warnings.push(s) } })
  receipts.note(VOICE, LINE)
  assert.deepEqual([...receipts.sinceBuild({ value: value(100_000) })], [LINE])
  assert.ok(warnings.some((s) => s.includes('receipt not saved')))
})
