/**
 * booth-settings.js — the booth remembers how you left it, PER ARTIST AND PER
 * MICROPHONE.
 *
 * Tom, 2026-09-03, after a session on a MacBook Air built-in mic: the settings
 * did not survive, so he had to set them again every time he opened the room.
 *
 * WHY THIS IS BACK, HAVING BEEN DELIBERATELY REMOVED THE DAY BEFORE. A single
 * flat `recordist.captureProfile` key used to pin a whole browser to whatever
 * had last been ticked — including one tick of a diagnostic — silently, for
 * every session afterwards, on every microphone. Measured 2026-09-02: the
 * desktop carrying a stale 'dry' arrived at -18.9 dBFS peak needing +19.5 dB of
 * lift; the phone, with no stored key, arrived at -2.5 dBFS. Same person, same
 * room, four minutes apart. The fix at the time was to stop remembering.
 *
 * THE REAL FAULT WAS NOT MEMORY, IT WAS THAT THE MEMORY WAS DEVICE-BLIND. A
 * capture profile is a fact about a MICROPHONE — Aran's Blue Snowball wants the
 * raw tap, a MacBook's built-in wants the device's own voice chain — so one
 * remembered value spanning both is wrong by construction. Remembering per mic
 * makes the memory mean what a person means when they set it, and the room
 * still draws its "not the usual setting" warning whenever a restored profile
 * differs from the recommendation, so a stale choice can never be invisible.
 *
 * This is also what carries Aran's Snowball case now that the recommendation is
 * the voice chain everywhere (Tom, 2026-09-04): one tick on that microphone is
 * permanent for that microphone and reaches no other artist and no other mic.
 *
 * A MIC THIS ARTIST HAS NEVER USED HERE INHERITS NOTHING. It starts from the
 * recommended default (resolveCaptureProfile), which is the honest answer:
 * we have no evidence about a microphone we have never recorded through.
 *
 * Everything here is pure and synchronous. localStorage throws in private mode
 * and inside some in-app browsers, so every access is wrapped: a booth that
 * cannot remember must still record.
 */

const KEY = 'recordist.booth.v1'

/** The stable name of a microphone, as a person would mean it. */
export function micKeyFor(device) {
  if (!device) return 'unknown-mic'
  // The LABEL first, deliberately. deviceId is rotated by the browser whenever
  // permissions are reset or storage is cleared, and a rotated id would silently
  // present a mic the artist has used for weeks as one we have never seen.
  const label = String(device.label || '').trim()
  if (label) return `label:${label}`
  const id = String(device.deviceId || '').trim()
  if (id && id !== 'default') return `id:${id}`
  return 'unknown-mic'
}

function readAll() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return (parsed && typeof parsed === 'object') ? parsed : {}
  } catch { return {} }
}

function writeAll(all) {
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* private mode */ }
}

/**
 * What this artist last used on this microphone, or — when `micKey` is omitted
 * or unknown to us — what they last used anywhere. Null when we have nothing.
 *
 * The fallback is what makes the common case feel like nothing was forgotten:
 * one person, one machine, one mic, opening the room again. It is only ever
 * reached when the mic has no record of its OWN, so a mic with its own settings
 * always wins over the artist's last session on a different one.
 */
export function loadBoothSettings(voiceId, micKey = null) {
  const forVoice = readAll()[voiceId]
  if (!forVoice) return null
  const byDevice = forVoice.byDevice || {}
  if (micKey && byDevice[micKey]) return { ...byDevice[micKey], micKey, source: 'device' }
  const last = forVoice.lastMicKey
  if (last && byDevice[last]) return { ...byDevice[last], micKey: last, source: 'last-session' }
  return null
}

/** Which mic this artist last recorded through here, or null. */
export function lastMicKey(voiceId) {
  const forVoice = readAll()[voiceId]
  return (forVoice && forVoice.lastMicKey) || null
}

/**
 * Remember. Called on every change rather than on leave: the booth is closed by
 * shutting a laptop lid at least as often as by navigating away.
 */
export function saveBoothSettings(voiceId, micKey, settings) {
  if (!voiceId) return
  const key = micKey || 'unknown-mic'
  const all = readAll()
  const forVoice = all[voiceId] || { byDevice: {} }
  forVoice.byDevice = forVoice.byDevice || {}
  forVoice.byDevice[key] = {
    captureProfile: settings.captureProfile,
    autoAdvance: !!settings.autoAdvance,
    includeRecorded: !!settings.includeRecorded,
    // Whether the already-recorded list is open. Its own field because it is its
    // own switch — see RecordistRoom's `showRecorded`.
    showRecorded: !!settings.showRecorded,
    maxSeed: settings.maxSeed || null,
    savedAt: new Date().toISOString(),
  }
  forVoice.lastMicKey = key
  all[voiceId] = forVoice
  writeAll(all)
}

/** Forget everything for one artist. Nothing calls this yet; a person might. */
export function clearBoothSettings(voiceId) {
  const all = readAll()
  delete all[voiceId]
  writeAll(all)
}

/**
 * A mic's name as a person would say it, from its settings key: no "label:"
 * prefix, no "Default - " the OS puts on whichever input is current, and no
 * ALSA card numbers. The card number is NOT the mic: Aran's and Catrin's Blue
 * Snowball read "USB Audio:1,0" through October and "USB Audio:0,0" from
 * 6 Nov on the same machine, so comparing raw keys would cry "changed" over
 * the same microphone.
 */
export function micName(key) {
  if (!key || key === 'unknown-mic' || !String(key).startsWith('label:')) return null
  return String(key).slice('label:'.length)
    .replace(/^Default\s*-\s*/i, '')
    .replace(/:\s*USB Audio:\d+,\d+:/i, ': USB Audio:')
    .trim() || null
}

/**
 * THE MIC THAT WENT MISSING (cs #969, 2 Dec 2026). Aran's 1 Dec takes and all
 * 1,754 of Catrin's 24 Nov takes were recorded on "Default - Internal Mic" —
 * the laptop's own mic — after every earlier session on the Blue Snowball
 * (recording_provenance.recording_device; tools/audio/take-capture-record.cjs).
 * The Snowball was not plugged in, the OS default fell to the internal mic,
 * the booth's mic picker hides itself when there is only one mic, and the
 * takes came out ~20 dB noisier with nothing on screen saying why. #916 read
 * it from the audio as "the room".
 *
 * So: when this artist last recorded here on a different mic, say so before
 * Start. A notice, never a block: a built-in mic is an accepted setup
 * (r-2026-10-31), only an UNNOTICED change of mic is the fault.
 * Returns { was, now } or null.
 */
export function micChangeNotice(previousKey, currentKey) {
  const was = micName(previousKey)
  const now = micName(currentKey)
  if (!was || !now || was === now) return null
  return { was, now }
}

// THE MIC THIS BROWSER LAST RECORDED ON, by deviceId (cs #463·AO, Aran 3 Dec 2026: "it also still
// seems not to be using the snowball"). The label key above survives a rotated id; this survives a
// changed label (the Snowball's ALSA label moved twice under him, cs #415·AN). One per browser, not
// per voice: the mic on the desk is the same whichever voice's link is open. It is only a preference —
// mic-guard chooseBoothMic honours it only inside the best class present, so a remembered built-in
// never beats a plugged-in mic.
const MIC_ID_KEY = 'recordist.micDeviceId'

export function rememberedMicDeviceId() {
  try { return localStorage.getItem(MIC_ID_KEY) || null } catch { return null }
}

export function rememberMicDeviceId(deviceId) {
  if (!deviceId || deviceId === 'default' || deviceId === 'communications') return
  try { localStorage.setItem(MIC_ID_KEY, deviceId) } catch { /* private mode: the guard still picks */ }
}

// A deliberate menu choice, separate from the last automatically opened mic. Local to this
// browser/device, shared by its voice links. Never migrate the old automatic memory into an override.
const MIC_CHOICE_KEY = 'recordist.micChoice'
export function rememberedMicChoice() {
  try {
    const choice = JSON.parse(localStorage.getItem(MIC_CHOICE_KEY))
    return choice && typeof choice.deviceId === 'string' && choice.deviceId
      ? { deviceId: choice.deviceId, label: typeof choice.label === 'string' ? choice.label : '' } : null
  } catch { return null }
}
export function rememberMicChoice(device) {
  if (!device?.deviceId || ['default', 'communications'].includes(device.deviceId)) return
  try { localStorage.setItem(MIC_CHOICE_KEY, JSON.stringify({ deviceId: device.deviceId, label: device.label || '' })) } catch { /* private mode */ }
}
