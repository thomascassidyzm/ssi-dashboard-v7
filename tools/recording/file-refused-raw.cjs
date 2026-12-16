#!/usr/bin/env node
/**
 * FILE REFUSED RAW TAKES (cs #448). Every take now leaves a raw copy and a sidecar under
 * raw-intake/<voice>/<YYYY-MM-DD>/<uuid>.json before any check (services/voice-engine/raw-take-intake.cjs).
 * This lists, for ONE voice and a time window, the raw copies whose take was NOT stored (outcome refused,
 * failed, parked or still pending), and with --execute refiles each through the NORMAL take route
 * (POST /api/recording/voice/<voice>/take, signed as a named agent with takes:write) — the same checks,
 * which pass now that whatever refused them is fixed. DRY RUN BY DEFAULT. Never deletes anything.
 *
 *   node tools/recording/file-refused-raw.cjs --voice <voiceId> --from 2026-12-09T00:00Z [--to <iso>]
 *        [--outcomes refused,failed,parked,pending] [--agent kai-<job>] [--key kai] [--execute]
 *
 * One JSON line per candidate on stdout, then a summary line.
 */
'use strict'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')
const { INTAKE_PREFIX } = require('../../services/voice-engine/raw-take-intake.cjs')

function arg(name, dflt) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt }

/** Day folders the window touches (UTC). Pure, exported for the test. */
function daysBetween(from, to) {
  const out = []
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()))
  while (d <= to) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1) }
  return out
}

/** Is this sidecar a raw copy with no stored take, inside the window? Pure. */
function isCandidate(rec, { from, to, outcomes }) {
  if (!rec || !rec.rawKey || !rec.lineId) return false
  const at = new Date(rec.receivedAt)
  if (!(at >= from && at <= to)) return false
  if (rec.refiled && rec.refiled.ok) return false
  return outcomes.includes(rec.outcome || 'pending')
}

async function main() {
  const voice = arg('--voice')
  const fromS = arg('--from')
  if (!voice || !fromS) { console.error('usage: --voice <id> --from <iso> [--to <iso>] [--execute]'); process.exit(64) }
  const from = new Date(fromS)
  const to = new Date(arg('--to', new Date().toISOString()))
  const outcomes = arg('--outcomes', 'refused,failed,parked,pending').split(',')
  const execute = process.argv.includes('--execute')
  const agent = arg('--agent', 'file-refused-raw')
  const key = arg('--key')
  const s3 = require('../../services/s3-production-service.cjs')
  const safeVoice = String(voice).replace(/[^A-Za-z0-9_.-]+/g, '_')

  const counts = { candidates: 0, filed: 0, failed: 0 }
  for (const day of daysBetween(from, to)) {
    const objs = (await s3.listObjects(`${INTAKE_PREFIX}/${safeVoice}/${day}/`)).filter((o) => o.key.endsWith('.json'))
    for (const o of objs) {
      const rec = await s3.getJsonObject(o.key)
      if (!isCandidate(rec, { from, to, outcomes })) continue
      counts.candidates++
      const line = { sidecar: o.key, rawKey: rec.rawKey, lineId: rec.lineId, outcome: rec.outcome, status: rec.status || null, reason: rec.reason || null }
      if (!execute) { console.log(JSON.stringify({ ...line, action: 'would_file' })); continue }
      const raw = await s3.getRawTakeBuffer(rec.rawKey)
      if (!raw) { counts.failed++; console.log(JSON.stringify({ ...line, action: 'raw_missing' })); continue }
      const bodyFile = path.join(fs.mkdtempSync(path.join(process.env.CS_SCRATCH || os.tmpdir(), 'refile-')), 'b.json')
      fs.writeFileSync(bodyFile, JSON.stringify({ lineId: rec.lineId, text: rec.text, mimeType: rec.mimeType || raw.mimeType, device: `refiled from ${rec.rawKey} (cs#448)`, audioData: raw.buffer.toString('base64') }))
      const urlPath = `/api/recording/voice/${encodeURIComponent(voice)}/take${rec.course ? `?course=${encodeURIComponent(rec.course)}` : ''}`
      let answer
      try {
        const outText = execFileSync('node', [path.join(__dirname, '../agent-admin/call.cjs'), ...(key ? ['--key', key] : []), '--agent', agent, 'POST', urlPath, '--body-file', bodyFile], { encoding: 'utf8', maxBuffer: 1 << 24 })
        answer = JSON.parse(outText.slice(outText.indexOf('{')))
      } catch (e) { answer = { ok: false, error: String(e.stdout || e.message).slice(0, 300) } }
      fs.rmSync(path.dirname(bodyFile), { recursive: true, force: true })
      const ok = !!(answer && answer.ok && !answer.parked && answer.audioId)
      ok ? counts.filed++ : counts.failed++
      await s3.putJsonObject(o.key, { ...rec, refiled: { ok, at: new Date().toISOString(), audioId: answer.audioId || null, error: ok ? null : (answer.error || 'not stored') } })
      console.log(JSON.stringify({ ...line, action: ok ? 'filed' : 'refile_failed', audioId: answer.audioId || null, error: ok ? null : answer.error || null }))
    }
  }
  console.log(JSON.stringify({ summary: true, voice, from: from.toISOString(), to: to.toISOString(), execute, ...counts }))
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1) })
module.exports = { daysBetween, isCandidate }
