'use strict'
// Dan and Eleri only (Tom, 2026-12-23): "they used phones to record. All other voices sound decent already".
// DEFAULTS is the whole scope: voices.json can switch one of these off, never another voice on.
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
const inScope = voiceId => Object.hasOwn(DEFAULTS, voiceId || '')
function options() {
  const saved = readJson(path.join(stateDir(), 'voices.json'), {})
  return Object.fromEntries(Object.entries({ ...DEFAULTS, ...saved }).filter(([voiceId]) => inScope(voiceId)))
}
function isEnabled(voiceId) { return inScope(voiceId) && options()[voiceId] === true }
function setOption(voiceId, enabled) {
  if (!inScope(voiceId) || typeof enabled !== 'boolean') throw new Error('Resemble is for Dan and Eleri only: one of their voices and boolean enabled are required')
  const next = { ...options(), [voiceId]: enabled }
  writeJson(path.join(stateDir(), 'voices.json'), next)
  return next
}
module.exports = { DEFAULTS, stateDir, readJson, writeJson, options, inScope, isEnabled, setOption }
