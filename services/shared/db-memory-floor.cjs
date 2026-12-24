/**
 * IS THERE ROOM TO WRITE TO THE LIVE DATABASE? (cs #639; Tom 24 Dec 2026: "write in small batches ... and pause if free
 * memory drops below 1,000 MB".) Reads the last line of the once-a-minute memory log the box keeps outside this repo;
 * it never asks the database. freeMB is null when the log is missing or over MAX_AGE_MS old: unknown, never "fine".
 */
const fs = require('fs')
const path = require('path')

const FLOOR_MB = 1000 // pause under this
const STOP_MB = 700 // give up under this (cs #528, who watches the database's memory)
const MAX_AGE_MS = 3 * 60 * 1000
const DIR = process.env.SSI_DB_MEMORY_DIR || '/home/tomcassidy/.local/state/ssi-db-memory'

function dbFreeMemory({ dir = DIR, now = Date.now() } = {}) {
  try {
    const last = fs.readdirSync(dir).filter((f) => /^\d{4}-\d\d-\d\d\.jsonl$/.test(f)).sort().pop()
    const row = JSON.parse(fs.readFileSync(path.join(dir, last), 'utf8').trim().split('\n').pop())
    const freeMB = now - Date.parse(row.at) <= MAX_AGE_MS && Number.isFinite(row.freeMB) ? row.freeMB : null
    return { freeMB, low: freeMB != null && freeMB < FLOOR_MB }
  } catch { return { freeMB: null, low: false } }
}

/** For a bulk run: hold while memory is low, until two different readings are above the floor. Throws when it cannot tell or it is far too low. */
async function waitForRoom({ read = dbFreeMemory, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.log } = {}) {
  let paused = false
  const good = new Set()
  for (;;) {
    const { freeMB, low } = read()
    if (freeMB == null) throw new Error('STOP: the database memory log is missing or stale, so this cannot tell whether it is safe to write')
    if (freeMB < STOP_MB) throw new Error(`STOP: database free memory ${freeMB} MB, under ${STOP_MB}`)
    if (!low && !paused) return
    if (low) { if (!paused) log(`paused ${new Date().toISOString()}: database free memory ${freeMB} MB, floor ${FLOOR_MB}`); paused = true; good.clear() }
    else { good.add(freeMB); if (good.size >= 2) { log(`resumed ${new Date().toISOString()}: ${freeMB} MB`); return } }
    await sleep(30000)
  }
}

module.exports = { dbFreeMemory, waitForRoom, FLOOR_MB, STOP_MB }
