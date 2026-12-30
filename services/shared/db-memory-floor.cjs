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

const SENDING_URL = 'https://saysomethingin.app/api/email/sending'
const ASK_AGAIN_MS = 15 * 60 * 1000 // a "no" is remembered this long, so a long run rarely asks
const EMAIL_WAIT_MS = 5 * 60 * 1000
const EMAIL_WAIT_MAX = 120 // ten hours: a stuck email never holds a job for good
let known = { sending: false, until: 0 }
let gaveUp = false // waited ten hours once: the rest of this run does not wait for the same email again

/** Is a marketing email going out? One yes/no from the app, remembered here. No answer counts as no: this never fails a job. */
async function emailSending() {
  if (Date.now() < known.until) return known.sending
  let sending = false
  try {
    const r = await fetch(SENDING_URL, { signal: AbortSignal.timeout(10000) })
    sending = r.ok && (await r.json()).sending === true
  } catch { /* no answer: no */ }
  known = { sending, until: Date.now() + (sending ? EMAIL_WAIT_MS - 1000 : ASK_AGAIN_MS) }
  return sending
}

/**
 * Heavy jobs give way to every marketing email (Aran, 30 Dec 2026). Every bulk writer calls this just before a batch:
 * the changeset applier, the Arabic fill, and anything using waitForRoom. A person's own edit never comes through here.
 */
async function waitForEmail({ sending = emailSending, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.log } = {}) {
  for (let i = 0; ; i++) {
    if (!await sending()) { gaveUp = false; return }
    if (gaveUp) return
    if (i === EMAIL_WAIT_MAX) { gaveUp = true; log(`carrying on ${new Date().toISOString()}: a marketing email still shows as sending after ten hours`); return }
    if (i === 0) log(`waiting ${new Date().toISOString()}: a marketing email is sending`)
    await sleep(EMAIL_WAIT_MS)
  }
}

/** For a bulk run: wait out any marketing email, then hold while memory is low, until two different readings are above the floor. Throws when it cannot tell or it is far too low. */
async function waitForRoom({ read = dbFreeMemory, sending = emailSending, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.log } = {}) {
  await waitForEmail({ sending, sleep, log })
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

module.exports = { dbFreeMemory, emailSending, waitForEmail, waitForRoom, FLOOR_MB, STOP_MB }
