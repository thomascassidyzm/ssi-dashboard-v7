'use strict'
// A voice option, not an eligibility list. Any registered human voice can opt in.
// Defaults are Tom's approved voices; a saved false always wins over a default.
const fs = require('fs')
const os = require('os')
const path = require('path')
const DEFAULTS = Object.freeze({ human_dan_cym_s: true, human_eleri_cym_s: true })
const stateDir = () => process.env.POPTY_ENHANCEMENT_STATE_DIR || path.join(os.homedir(), '.local/state/popty-enhancement')
// An enhancement setting must never block a take (incident 15 Dec: EACCES on voices.json
// 500'd every recorder upload). ANY read or parse error falls back; warn once per path+code.
const warned = new Set()
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) {
    const code = e.code || e.name || 'ERROR'
    if (code !== 'ENOENT' && !warned.has(file + code)) {
      warned.add(file + code)
      console.warn(`[human-enhancement-options] cannot read ${file} (${code}); using defaults`)
    }
    return fallback
  }
}
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o2770 })
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o660 })
  fs.renameSync(tmp, file)
}
function options() { return { ...DEFAULTS, ...readJson(path.join(stateDir(), 'voices.json'), {}) } }
function isEnabled(voiceId) { return /^human_[a-z0-9_]+$/.test(voiceId || '') && options()[voiceId] === true }
function setOption(voiceId, enabled) {
  if (!/^human_[a-z0-9_]+$/.test(voiceId || '') || typeof enabled !== 'boolean') throw new Error('a human voice and boolean enabled are required')
  const next = { ...options(), [voiceId]: enabled }
  writeJson(path.join(stateDir(), 'voices.json'), next)
  return next
}
module.exports = { DEFAULTS, stateDir, readJson, writeJson, options, isEnabled, setOption }
