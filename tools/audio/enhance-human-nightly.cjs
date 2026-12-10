#!/usr/bin/env node
'use strict'
// API only: no database credentials or audio files. Inference runs on the server at nice 19,
// idle I/O, two threads. The server independently checks clock, RAM, pressure, disk and load per take.
// --once: initialise/read the cohort and attempt one take (night window still applies).
// --interactive: one admin smoke take now, with all resource/volume guards intact.
// --report [--publish]: the 07:00 London counts; --publish sends the one requested line to Tom.
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const run = require('util').promisify(execFile)
const { offPeak } = require('../../services/shared/enhancement-headroom.cjs')
const { readJson, writeJson } = require('../../services/shared/human-enhancement-options.cjs')
const { readDraining, drainState } = require('../../services/shared/work-stamp.cjs')
const CALL = path.join(__dirname, '../agent-admin/call.cjs')
const reportFile = () => path.join(os.homedir(), '.local/state/popty-enhancement-report.json')
function foregroundBusy() {
  const state = drainState({ foregroundOnly: true })
  const remote = readJson(path.join(os.homedir(), '.local/share/popty/resemble-enhance/0.0.1-cpu-v1/remote.json'), {})
  return placementBusy(remote.host, state, readDraining())
}
function placementBusy(host, state, draining) {
  if (draining) return true
  // Remote inference does not compete with Watson's foreground model work.
  // Explicit holds, deploy draining and the API's per-take resource checks remain.
  return ['holmes', 'camberley'].includes(host) ? state.holdActive : state.busy
}
async function call(method, route, body) {
  const args = [CALL, '--key', 'kai', '--agent', 'kai-popty-125ap-nightly', method, `/api/recording/enhancement${route}`]
  if (body) args.push(JSON.stringify(body))
  try {
    const { stdout } = await run(process.execPath, args, { timeout: 20 * 60 * 1000, maxBuffer: 8 * 1024 * 1024 })
    return JSON.parse(stdout)
  } catch (error) {
    let answer
    try { answer = JSON.parse(error.stdout) } catch {}
    throw new Error(answer?.error || answer?.paused || error.message)
  }
}
function morningLine(status) {
  if (!status?.createdAt) return 'Popty human enhancement: GAP — no cohort has been saved.'
  return `Popty human enhancement: ${status.done} done / ${status.held} held / ${status.left} left` +
    (status.lastTopUp?.added ? ` (+${status.lastTopUp.added} new last top-up)` : '') +
    (status.paused ? ` — paused: ${status.paused}` : '') +
    (status.held ? `; held: ${Object.entries(status.heldReasons || {}).map(([why, n]) => `${n} ${why}`).join(', ')}` : '') + '.'
}
async function report(publish) {
  const status = await call('GET', '/batch')
  const line = morningLine(status)
  console.log(line)
  if (!publish) return
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date())
  const previous = readJson(reportFile(), {})
  if (previous.date === date) return
  const base = process.env.CS_SURFACE || 'http://localhost:4317'
  const headers = require(path.join(os.homedir(), 'command-surface/ops/cs-cron-identity.js')).identityHeaders(base)
  const response = await fetch(`${base}/api/surface-notice`, { method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ toPerson: 'Tom', text: line, relay: 'popty-human-enhancement' }) })
  const body = await response.json()
  if (!response.ok || body.ok === false) throw new Error(`morning line delivery failed: ${response.status}`)
  writeJson(reportFile(), { date, line })
  // Timers stay on: every night tops up takes for enabled human voices (cs #952). Held originals stay listed.
}
async function main(args = process.argv.slice(2), {
  request = call, inWindow = offPeak,
  foregroundBusy: isBusy = foregroundBusy,
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
  if (args.includes('--report')) return report(args.includes('--publish'))
  const interactive = args.includes('--interactive'), once = interactive || args.includes('--once')
  const planned = await request('POST', '/batch/plan', {})
  console.log(morningLine(planned))
  if (!planned.left) return
  do {
    if (!interactive && !inWindow()) return
    // Foreground work and pending deploys take precedence, including the booth's quiet window.
    // Our own completed take must not impose a five-minute wait on the next batch take.
    let waitMs = 60_000
    if (isBusy()) {
      console.log('Yielding to foreground work or deployment')
    } else {
      const status = await request('POST', '/batch/next', interactive ? { interactive: true } : {})
      console.log(morningLine(status))
      if (!status.left || status.paused === 'voice-option-disabled') return
      if (!status.deferred) waitMs = 1000
    }
    if (once) return
    await wait(waitMs)
  } while (inWindow())
}
module.exports = { morningLine, call, main, placementBusy }
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1 })
