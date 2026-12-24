/**
 * THE DATABASE'S FREE MEMORY, before writing a batch to it (cs #639; Tom 24 Dec 2026: "write in small batches ... and
 * pause if free memory drops below 1,000 MB"). Reads the last line of the once-a-minute log the box keeps outside this
 * repo; it never asks the database. freeMB is null when the log is missing or older than MAX_AGE_MS: unknown, never "fine".
 */
const fs = require('fs')
const path = require('path')

const FLOOR_MB = 1000
const MAX_AGE_MS = 5 * 60 * 1000
const DIR = process.env.SSI_DB_MEMORY_DIR || '/home/tomcassidy/.local/state/ssi-db-memory'

function dbFreeMemory({ dir = DIR, now = Date.now() } = {}) {
  try {
    const last = fs.readdirSync(dir).filter((f) => /^\d{4}-\d\d-\d\d\.jsonl$/.test(f)).sort().pop()
    const row = JSON.parse(fs.readFileSync(path.join(dir, last), 'utf8').trim().split('\n').pop())
    const fresh = now - Date.parse(row.at) <= MAX_AGE_MS
    const freeMB = fresh && Number.isFinite(row.freeMB) ? row.freeMB : null
    return { freeMB, low: freeMB != null && freeMB < FLOOR_MB }
  } catch { return { freeMB: null, low: false } }
}

module.exports = { dbFreeMemory, FLOOR_MB }
