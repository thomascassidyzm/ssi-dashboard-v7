'use strict'
// A voice option, not an eligibility list. Any registered human voice can opt in.
// Defaults are Tom's approved voices; a saved false always wins over a default.
const fs = require('fs')
const os = require('os')
const path = require('path')
const DEFAULTS = Object.freeze({ human_dan_cym_s: true, human_eleri_cym_s: true })
const stateDir = () => process.env.POPTY_ENHANCEMENT_STATE_DIR || path.join(os.homedir(), '.local/state/popty-enhancement')
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { if (e.code === 'ENOENT') return fallback; throw e }
}
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o2770 })
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o660 })
  fs.renameSync(tmp, file)
}
function devices() { return { human_dan_cym_s: 'phone', human_eleri_cym_s: 'phone', ...readJson(path.join(stateDir(), 'devices.json'), {}) } }
function options() {
  return { ...DEFAULTS, ...Object.fromEntries(Object.entries(devices()).map(([id, device]) => [id, device === 'phone'])),
    ...readJson(path.join(stateDir(), 'voices.json'), {}) }
}
function setDevice(voiceId, device) {
  if (!/^human_[a-z0-9_]+$/.test(voiceId || '') || !['phone', 'other'].includes(device)) throw new Error('a human voice and phone or other device are required')
  writeJson(path.join(stateDir(), 'devices.json'), { ...devices(), [voiceId]: device })
  return options()
}
function isEnabled(voiceId, recordingDevice) {
  if (!/^human_[a-z0-9_]+$/.test(voiceId || '')) return false
  const saved = options()
  return Object.hasOwn(saved, voiceId) ? saved[voiceId] === true : require('./phone-mastering.cjs').isPhoneCapture(recordingDevice)
}
// Learn a phone default from the same capture evidence used by phone mastering. Never overwrite
// a recordist's declared device or an explicit enhancement choice; capture:phone alone proves neither.
function observeDevice(voiceId, recordingDevice) {
  if (/^human_[a-z0-9_]+$/.test(voiceId || '') && !Object.hasOwn(devices(), voiceId)
      && require('./phone-mastering.cjs').isPhoneCapture(recordingDevice)) setDevice(voiceId, 'phone')
}
function setOption(voiceId, enabled) {
  if (!/^human_[a-z0-9_]+$/.test(voiceId || '') || typeof enabled !== 'boolean') throw new Error('a human voice and boolean enabled are required')
  const next = { ...readJson(path.join(stateDir(), 'voices.json'), {}), [voiceId]: enabled }
  writeJson(path.join(stateDir(), 'voices.json'), next)
  return options()
}
module.exports = { DEFAULTS, stateDir, readJson, writeJson, options, isEnabled, setOption, devices, setDevice, observeDevice }
