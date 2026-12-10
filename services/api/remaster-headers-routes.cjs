'use strict'
/**
 * Re-encode stored clips whose MP3 container breaks iOS playback (ID3v2 + ffmpeg Lavf encoder), at source,
 * by running the committed tools/remaster-mp3-headers.cjs unchanged as Popty itself (it holds the S3 keys).
 * Mounted under /api/admin so a signed agent key (Kai's admin:all, tools/agent-admin/call.cjs) reaches it —
 * before this, only an account that could read /etc/popty/popty.env could fix the legacy-export
 * format failures (cs #746·AT, continuing #593·AT). The tool backs each original up to mastered_backup_lavf/
 * before writing, so this is make-before-break. Dry-run unless "execute": true.
 */
const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')

const ROOT = path.join(__dirname, '../..')
const RUN_DIR = path.join(ROOT, 'temp/remaster-runs')
const KEY_RE = /^mastered\/[A-Za-z0-9-]{8,64}\.mp3$/

function normaliseKeys(keys) {
  if (!Array.isArray(keys) || keys.length === 0 || keys.length > 500) return null
  const out = []
  for (const k of keys) {
    const key = typeof k === 'string' && !k.includes('/') ? `mastered/${k}.mp3` : k
    if (typeof key !== 'string' || !KEY_RE.test(key)) return null
    if (!out.includes(key)) out.push(key)
  }
  return out
}

function mount(app, { requireAdmin, logger }) {
  app.post('/api/admin/audio/remaster-headers', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    const keys = normaliseKeys(req.body?.keys)
    if (!keys) return res.status(400).json({ error: 'keys: 1-500 UUIDs or "mastered/<uuid>.mp3" keys' })
    const execute = req.body?.execute === true
    fs.mkdirSync(RUN_DIR, { recursive: true })
    const runId = `${Date.now()}-${execute ? 'exec' : 'dry'}`
    const keysFile = path.join(RUN_DIR, `${runId}.keys`)
    const logFile = path.join(RUN_DIR, `${runId}.log`)
    fs.writeFileSync(keysFile, keys.join('\n') + '\n')
    const args = [path.join(ROOT, 'tools/remaster-mp3-headers.cjs'), execute ? '--execute' : '--dry-run', '--keys-file', keysFile, '--no-update-duration']
    const out = fs.openSync(logFile, 'a')
    const child = spawn(process.execPath, args, { detached: true, stdio: ['ignore', out, out], env: process.env, cwd: ROOT })
    fs.closeSync(out)
    child.on('exit', (code) => fs.appendFileSync(logFile, `\n[remaster-route] exit ${code}\n`))
    child.unref()
    logger.info(`[remaster-headers] ${runId} by ${req.agentAdmin?.agent || user.email || 'admin'}: ${keys.length} keys, execute=${execute}`)
    res.status(202).json({ runId, keys: keys.length, execute })
  })

  app.get('/api/admin/audio/remaster-headers/:runId', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    if (!/^\d+-(exec|dry)$/.test(req.params.runId)) return res.status(400).json({ error: 'bad runId' })
    const logFile = path.join(RUN_DIR, `${req.params.runId}.log`)
    if (!fs.existsSync(logFile)) return res.status(404).json({ error: 'no such run' })
    const log = fs.readFileSync(logFile, 'utf8')
    const m = log.match(/\[remaster-route\] exit (\S+)/)
    res.json({ runId: req.params.runId, done: !!m, exitCode: m ? Number(m[1]) : null, log: log.slice(-8000) })
  })
}

module.exports = { mount, normaliseKeys }
