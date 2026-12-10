/**
 * Accepted takes newer than a queue's read (cs #995, following #988).
 * Queues survive a restart, so their saved-take receipts must survive it too. A
 * receipt is written immediately, not on the queue's debounce. This is local
 * cache bookkeeping only: it never reads or changes a recording or the database.
 */
'use strict'
const fs = require('fs')
const path = require('path')

const KEEP_MS = 13 * 60 * 60_000 // longer than the 12-hour saved queue window
const MARGIN_MS = 60_000

function defaultDir() {
  return path.join(process.env.POPTY_WORK_STAMP_DIR || '/home/tomcassidy/.local/state/popty-work',
    `booth-taken-lines-${process.env.PRODUCTION_API_PORT || process.env.PORT || 'default'}`)
}

function createTakenLines({ dir = null, now = () => Date.now(), logger = console } = {}) {
  const voices = new Map()
  const fileOf = (voice) => path.join(dir, `${encodeURIComponent(voice)}.json`)

  function entries(voice) {
    if (!voices.has(voice)) {
      let rows = []
      if (dir) {
        try { rows = JSON.parse(fs.readFileSync(fileOf(voice), 'utf8')) } catch (e) {
          if (e.code !== 'ENOENT') logger.warn(`[Recordist] saved-take receipts not read: ${e.message}`)
        }
      }
      const valid = Array.isArray(rows) ? rows.filter((r) => Array.isArray(r) &&
        typeof r[0] === 'string' && Number.isFinite(r[1]) && now() - r[1] < KEEP_MS) : []
      voices.set(voice, new Map(valid))
    }
    const m = voices.get(voice)
    for (const [id, at] of m) if (now() - at >= KEEP_MS) m.delete(id)
    return m
  }

  function note(voice, lineId) {
    if (!voice || !lineId) return
    const m = entries(voice)
    m.set(lineId, now())
    if (dir) {
      const file = fileOf(voice)
      const tmp = `${file}.${process.pid}.tmp`
      try {
        fs.mkdirSync(dir, { recursive: true })
        fs.writeFileSync(tmp, JSON.stringify([...m]))
        fs.renameSync(tmp, file)
      } catch (e) {
        logger.warn(`[Recordist] saved-take receipt not saved: ${e.message}`)
        try { fs.unlinkSync(tmp) } catch {}
      }
    }
  }

  function sinceBuild(got, ...voiceIds) {
    const out = new Set()
    if (!got || !got.value) return out
    // Completion time is too late: under load a build can take minutes and
    // miss a take saved while it was reading. Old disk copies have no start
    // time, so conservatively apply every retained receipt to those copies.
    const since = Number.isFinite(got.value.readStartedAt) ? got.value.readStartedAt - MARGIN_MS : 0
    const r = got.value.recordist || {}
    for (const voice of new Set([...voiceIds, r.voiceId, ...(r.spellings || [])].filter(Boolean))) {
      for (const [id, at] of entries(voice)) if (at >= since) out.add(id)
    }
    return out
  }

  return { note, sinceBuild }
}

module.exports = { createTakenLines, defaultDir, KEEP_MS }
