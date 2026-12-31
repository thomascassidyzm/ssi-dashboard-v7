#!/usr/bin/env node
/**
 * refile-set-aside.cjs: put a fixed list of set-aside booth takes back through the booth's ordinary route, one at a
 * time (cs #948; POST /api/recording/voice/:voiceId/parked/refile, whose rules are in voice-engine/booth-refile.cjs).
 * It writes nothing itself. DRY BY DEFAULT: a dry run has Popty check a copy of each take and files nothing.
 *
 *   node tools/audio/refile-set-aside.cjs --voice human_aran_eng --list ops/booth-refile/fred-words-2026-12-31.tsv \
 *     --agent <id> [--key <name>] --ok-by "<who listened>" --ok-basis "<where they said yes>" \
 *     [--except "egg,tree"] [--only "egg"] [--apply]
 *
 * --except: the words the listener rejected; --only: just these. A word that is not on the list stops the run, so a
 * misspelt rejection can never let the rejected word through. Safe to run twice: a filed word is refused.
 * The list: word <tab> line id <tab> set-aside take id.
 */
'use strict'
const fs = require('fs')
const path = require('path')
const { execFile } = require('child_process')
const { parseArgs, promisify } = require('util')
const run = promisify(execFile)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const BUSY_TRIES = 6
const BUSY_WAIT_MS = 10_000

const words = (s) => String(s || '').split(',').map((w) => w.trim()).filter(Boolean)

/** The takes to send, in list order. Throws on a word the list does not have. Pure. */
function pickTakes(tsv, { except = '', only = '' } = {}) {
  const rows = String(tsv).split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => {
    const [word, lineId, parkedId] = l.split('\t').map((c) => c.trim())
    if (!word || !lineId || !parkedId) throw new Error(`bad row in the list: ${l}`)
    return { word, lineId, parkedId }
  })
  const known = new Set(rows.map((r) => r.word))
  const unknown = [...words(except), ...words(only)].filter((w) => !known.has(w))
  if (unknown.length) throw new Error(`not on the list, so nothing was sent: ${unknown.join(', ')}`)
  const out = new Set(words(except))
  const just = new Set(words(only))
  return rows.filter((r) => !out.has(r.word) && (!just.size || just.has(r.word)))
}

async function send({ voice, agent, key, body }) {
  const args = [path.join(__dirname, '..', 'agent-admin', 'call.cjs'), '--agent', agent, ...(key ? ['--key', key] : []),
    'POST', `/api/recording/voice/${encodeURIComponent(voice)}/parked/refile`, JSON.stringify(body)]
  const out = await run(process.execPath, args).catch((e) => e) // a refusal exits 1 with the answer on stdout
  try { return JSON.parse(out.stdout) } catch { throw new Error(`no answer from Popty: ${String(out.stderr || out.stdout || out.message).trim().slice(0, 300)}`) }
}

async function main() {
  const { values: v } = parseArgs({ options: {
    voice: { type: 'string' }, list: { type: 'string' }, agent: { type: 'string' }, key: { type: 'string' },
    'ok-by': { type: 'string' }, 'ok-basis': { type: 'string' }, except: { type: 'string' }, only: { type: 'string' }, apply: { type: 'boolean', default: false },
  } })
  for (const need of ['voice', 'list', 'agent', 'ok-by', 'ok-basis']) if (!v[need]) throw new Error(`--${need} is required`)
  const takes = pickTakes(fs.readFileSync(v.list, 'utf8'), v)
  console.log(`${takes.length} take(s), ${v.apply ? 'FILING' : 'dry run: nothing is filed'}`)
  const count = { ok: 0, no: 0 }
  for (const t of takes) {
    let a
    for (let i = 0; i < BUSY_TRIES; i++) {
      a = await send({ voice: v.voice, agent: v.agent, key: v.key, body: { parkedId: t.parkedId, okBy: v['ok-by'], okBasis: v['ok-basis'], dryRun: !v.apply } })
      if (a.reason !== 'booth_busy') break
      await wait(BUSY_WAIT_MS)
    }
    if (a.reason === 'booth_busy') throw new Error('somebody is recording; stopped here. Run it again later: filed words are skipped')
    if (a.code === 'AGENT_IDENTITY_REFUSED' || (!a.ok && !a.reason)) throw new Error(`stopped at ${t.word}: ${a.error || JSON.stringify(a)}`)
    if (a.ok && (a.text !== t.word || a.lineId !== t.lineId)) throw new Error(`stopped: the list says ${t.word} (${t.lineId}), Popty has ${a.text} (${a.lineId})`)
    const good = a.ok && (!a.check || a.check.pass)
    count[good ? 'ok' : 'no'] += 1
    console.log(`${t.word}\t${good ? (a.dryRun ? `would file, ${a.check.durationMs} ms` : `filed ${a.audioId}`) : `NOT filed: ${a.reason || a.check.reason}`}\trecorded ${a.recordedAt || '-'}`)
  }
  console.log(`${count.ok} ${v.apply ? 'filed' : 'would file'}, ${count.no} left as they are`)
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1) })
module.exports = { pickTakes }
