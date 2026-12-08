'use strict'
/**
 * The works queue's one durable record (cs #794·AR): a JSON file outside the tracked tree, written atomically
 * (tmp + rename), read by the tick (tools/works/works.cjs, the popty-works timer) and by the page's API
 * (/api/works in production-api). Survives every Popty restart by construction; the courses themselves keep
 * their seeds in the database, so a resumed item carries on from its last submitted seed.
 */
const fs = require('fs')
const os = require('os')
const path = require('path')

const FILE = process.env.POPTY_WORKS_STATE || path.join(os.homedir(), '.local', 'state', 'popty-works', 'state.json')
const COURSE_RE = /^[a-z]{3}(_[a-z0-9]+)*_for_[a-z]{3}(_[a-z0-9]+)*$/
const LOG_KEEP = 200

function empty() { return { items: [], log: [], lastTickAt: null, lastTickOkAt: null, lastTickError: null } }

function load(file = FILE) {
  try { return { ...empty(), ...JSON.parse(fs.readFileSync(file, 'utf8')) } } catch (e) {
    if (e.code === 'ENOENT') return empty()
    throw e // a corrupt file is a fault to see, never silently an empty queue
  }
}

function save(st, file = FILE) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o775 })
  st.log = (st.log || []).slice(-LOG_KEEP)
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(st, null, 2), { mode: 0o664 })
  fs.renameSync(tmp, file)
}

function note(st, now, course, text) { if (text) (st.log = st.log || []).push({ at: new Date(now).toISOString(), course, text }) }

function add(st, course, by, now = Date.now()) {
  if (!COURSE_RE.test(course)) return { ok: false, why: `not a course code: ${course}` }
  const had = st.items.find((i) => i.course === course)
  if (had) return { ok: true, already: true, item: had }
  const item = { course, state: 'waiting', seeds: null, total: null, addedAt: now, addedBy: by || null, restarts: 0 }
  st.items.push(item); note(st, now, course, `queued by ${by || 'unknown'}`)
  return { ok: true, item }
}

function remove(st, course, by, now = Date.now()) {
  const n = st.items.length
  st.items = st.items.filter((i) => i.course !== course)
  if (st.items.length !== n) note(st, now, course, `taken off the queue by ${by || 'unknown'}`)
  return { ok: st.items.length !== n }
}

function tryAgain(st, course, by, now = Date.now()) {
  const it = st.items.find((i) => i.course === course)
  if (!it || it.state !== 'parked') return { ok: false, why: 'not parked' }
  Object.assign(it, { state: 'running', parkedOn: null, cause: null, restarts: 0, nextTryAt: null, lastProgressAt: now, holdCheckedAt: null })
  note(st, now, course, `try again pressed by ${by || 'unknown'}`)
  return { ok: true, item: it }
}

/**
 * ONE WRITER. Only the tick writes state.json; the page's API drops a request in the inbox (one JSON line each,
 * O_APPEND) and the next tick applies it. So a tick and a button press can never overwrite each other.
 */
const INBOX = path.join(path.dirname(FILE), 'inbox.jsonl')
function request(op, course, by, file = INBOX) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o775 })
  fs.appendFileSync(file, JSON.stringify({ op, course, by: by || null, at: Date.now() }) + '\n', { mode: 0o664 })
}
function pending(file = INBOX) {
  try { return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean) } catch { return [] }
}
/** Apply and clear the inbox (rename first, so a press arriving mid-apply lands in a fresh inbox). */
function drainInbox(st, now = Date.now(), file = INBOX) {
  const taking = `${file}.${process.pid}.taking`
  try { fs.renameSync(file, taking) } catch { return [] }
  const reqs = pending(taking)
  const done = reqs.map((r) => {
    const fn = r.op === 'add' ? add : r.op === 'remove' ? remove : r.op === 'try-again' ? tryAgain : null
    return { ...r, result: fn ? fn(st, r.course, r.by, now) : { ok: false, why: `unknown op ${r.op}` } }
  })
  fs.unlinkSync(taking)
  return done
}

module.exports = { INBOX, request, pending, drainInbox, FILE, COURSE_RE, load, save, add, remove, tryAgain, note, empty }
