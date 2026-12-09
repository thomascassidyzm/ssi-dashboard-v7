'use strict'
/**
 * KAI LOOP STATE — the switch, warn-before-bite, and Kai's one Y/N queue (cs #619·AR).
 *
 * One JSON file, out of the repo: $POPTY_KAI_LOOP_STATE_DIR/state.json (default ~/.local/state/popty-kai-loop).
 *
 * THE SWITCH is OFF until Kai turns it on (Tom's commission, 2026-12-08). Only the Kai-only key may flip it
 * (router.cjs, agentAdminIdentity.kaiGoFromRequest).
 *
 * WARN BEFORE BITE — ported from command-surface warn-before-bite.js (#475·AR/#484·AR): the rule's DEFINITION is
 * hashed (same stable-JSON sha256/16); a definition the ledger has not enforced is PENDING, and while pending the loop
 * only REPORTS what it would write. One deliberate difference: the command-surface helper promotes a pending rule by
 * itself after 24 h; here it is promoted only when Kai says he has seen the warning (POST /api/kai-loop/warning-seen),
 * because the commission says the first pass writes nothing "until the warning has been seen". A copy rather than a
 * cross-repo require because Popty's prod checkout must not load a file from another repo's working tree.
 *
 * THE QUEUE holds exactly six classes, one Y/N each, answerable cold (question, evidence inline, Popty's
 * recommendation). Items dedupe by `key`; an answered item is never re-asked for the same key.
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const crypto = require('crypto')

const CLASSES = Object.freeze({
  1: 'audio spend / re-record',
  2: 'non-derivable delete',
  3: 'both-glosses clash',
  4: 'unruled fix class / new threshold',
  5: 'native register',
  6: 'weekly sequencing',
})

const dir = () => process.env.POPTY_KAI_LOOP_STATE_DIR || path.join(os.homedir(), '.local', 'state', 'popty-kai-loop')
const FILE = () => path.join(dir(), 'state.json')

function stable(x) {
  if (Array.isArray(x)) return `[${x.map(stable).join(',')}]`
  if (x && typeof x === 'object') return `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${stable(x[k])}`).join(',')}}`
  return JSON.stringify(x === undefined ? null : x)
}
const hashOf = (def) => crypto.createHash('sha256').update(stable(def)).digest('hex').slice(0, 16)

const fresh = () => ({ switch: { on: false, by: null, at: null }, bite: {}, queue: [], courses: [], checked: {} })

function load() {
  try { const v = JSON.parse(fs.readFileSync(FILE(), 'utf8')); return { ...fresh(), ...v } } catch { return fresh() }
}
function save(st) {
  fs.mkdirSync(dir(), { recursive: true })
  const tmp = FILE() + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(st, null, 1))
  fs.renameSync(tmp, FILE())
  return st
}

// ── the switch ──
function setSwitch(st, on, by, now = new Date()) {
  st.switch = { on: !!on, by, at: now.toISOString() }
  return st
}

// ── warn before bite ──
/**
 * Bring the ledger up to date with the rule definition the loop holds now. → 'bite' (enforced: may write) or 'warn'
 * (pending: report only). Unlike the command-surface ledger, a first-ever definition is NOT grandfathered: the very
 * first pass after the switch goes on is itself the warning.
 */
function biteState(st, def, now = new Date()) {
  const h = hashOf(def), e = st.bite || (st.bite = {})
  if (def && def.enforceNow) { st.bite = { enforced: { hash: h, at: now.toISOString() } }; return 'bite' }
  if (e.enforced && e.enforced.hash === h) { delete e.pending; delete e.warned; return 'bite' }
  if (!e.pending || e.pending.hash !== h) { e.pending = { hash: h, at: now.toISOString() }; delete e.warned }
  return 'warn'
}
/** The warn pass has run: name the report Kai must see. */
function markWarned(st, report, now = new Date()) {
  if (st.bite && st.bite.pending) st.bite.warned = { at: now.toISOString(), report }
  return st
}
/** Kai has seen the warning for the pending definition: it now bites. Refused if no warning has been shown. */
function warningSeen(st, by, now = new Date()) {
  const e = st.bite || {}
  if (!e.pending) return { ok: false, why: 'nothing is pending' }
  if (!e.warned) return { ok: false, why: 'the warn-only pass has not run yet, so there is no warning to have seen' }
  st.bite = { enforced: { hash: e.pending.hash, at: now.toISOString(), seen_by: by, report: e.warned.report } }
  return { ok: true }
}

// ── the queue ──
/** Add a card unless one with the same key exists (open or answered). → the card, or null if deduped. */
function enqueue(st, card, now = new Date()) {
  if (!CLASSES[card.class]) throw new Error(`class ${card.class} is not one of Kai's six`)
  for (const k of ['key', 'course', 'question', 'recommendation']) if (!card[k]) throw new Error(`a card needs ${k}`)
  if (st.queue.some((q) => q.key === card.key)) return null
  const c = { id: crypto.randomBytes(4).toString('hex'), class: card.class, class_name: CLASSES[card.class], key: card.key,
    course: card.course, question: card.question, evidence: card.evidence || [], recommendation: card.recommendation,
    ops: card.ops || null, action: card.action || null, created_at: now.toISOString(), answer: null, answered_at: null, done: null }
  st.queue.push(c)
  return c
}
function answer(st, id, yn, by, now = new Date()) {
  const c = st.queue.find((q) => q.id === id)
  if (!c) return { ok: false, why: 'no such card' }
  if (c.answer) return { ok: false, why: `already answered ${c.answer}` }
  if (yn !== 'Y' && yn !== 'N') return { ok: false, why: 'answer is Y or N' }
  Object.assign(c, { answer: yn, answered_by: by, answered_at: now.toISOString() })
  return { ok: true, card: c }
}

/** Kai's rule: no questions Friday to Sunday (study d/b462e0bd). London time. */
function askingDay(now = new Date()) {
  const d = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short' }).format(now)
  return !['Fri', 'Sat', 'Sun'].includes(d)
}

/** What Kai's room shows: open cards, oldest first; nothing Friday-Sunday unless `all`. */
function openCards(st, { all = false, now = new Date() } = {}) {
  if (!all && !askingDay(now)) return []
  return st.queue.filter((q) => !q.answer).sort((a, b) => a.created_at.localeCompare(b.created_at))
}

module.exports = { CLASSES, FILE, dir, load, save, hashOf, setSwitch, biteState, markWarned, warningSeen, enqueue, answer, askingDay, openCards }
