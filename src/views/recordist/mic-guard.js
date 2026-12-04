// A PLUGGED-IN MIC ALWAYS WINS (Tom, 2 Dec 2026, cs #13·AO: "we can NEVER allow a built in mic to
// overrule a plugged in mic - that's a complete disaster - that cannot be something we allow to sneak
// through").
//
// What happened: Catrin's 1,754 takes of 24 Nov and Aran's of 1 Dec were recorded on "Default -
// Internal Mic" with the Blue Snowball they had used for every earlier session still on the desk
// (cs #969, tools/audio/take-capture-record.cjs). The booth asked getUserMedia for no device at all, so
// the browser opened its DEFAULT, and on ChromeOS the default is the lid's mic. #969 only added a
// notice before Start. This file decides the mic instead, and useTapRecorder enforces it on the track
// the browser actually opened, at Start and whenever a mic is plugged in or pulled out.
//
// THE ORDER, best first:
//   1. wired   — anything plugged in: USB, a jack, an interface. ALWAYS chosen when present.
//   2. builtin — the device's own mic. Fine on its own (r-2026-10-31: the booth must work on a plain
//                phone or laptop mic, no pro mic required), never while a wired mic is connected.
//   3. wireless — AirPods, Bluetooth headsets, an iPhone lent to a Mac by Continuity. Last, below even
//                the built-in: a Bluetooth mic in use drops to the headset profile (narrowband, ~16 kHz),
//                and the house review of #7·AO caught that "anything not built-in" let AirPods beat a
//                USB mic. Still selectable by hand when no wired mic is present.
//
// Pure: no browser objects are touched here, so the rules can be read in one place.

const BUILT_IN = /\b(internal|built-?in|macbook|imac|front mic|rear mic|back mic|bottom mic|top mic|microphone array|speakerphone|earpiece)\b/i
const WIRELESS = /\b(airpods|bluetooth|hands-?free|buds|beats|bose|jabra|plantronics|wh-|wf-|bt)\b/i
// An iPhone or iPad named in a mic label is its OWN mic on iOS and a Continuity mic anywhere else.
const APPLE_HANDSET = /\b(iphone|ipad)\b/i
// Chrome lists the OS default and the comms device again under these pseudo-ids, labelled
// "Default - <real name>". They are never opened: the real device behind them is.
const PSEUDO_IDS = new Set(['default', 'communications'])
// Among several wired-looking inputs, the ones that are unmistakably a plug-in mic go first, so a
// generic "Microphone (Realtek Audio)" never edges out the Snowball by enumeration order.
const SURELY_PLUGGED = /\b(usb|snowball|yeti|blue|rode|shure|focusrite|scarlett|audio-technica|at20\d\d|zoom|behringer|samson|fifine|hyperx|elgato|interface|external)\b/i

/** Strip Chrome's "Default - " / "Communications - " prefix, so the label names the real mic. */
export function realMicLabel(label) {
  return String(label || '').replace(/^\s*(default|communications)\s*-\s*/i, '').trim()
}

/** 'wired' | 'builtin' | 'wireless' | 'unknown' for one mic label. `isIOS` = running on an iPhone/iPad. */
export function classifyMic(label, { isIOS = false } = {}) {
  const l = realMicLabel(label)
  if (!l) return 'unknown'
  if (WIRELESS.test(l)) return 'wireless'
  if (APPLE_HANDSET.test(l)) return isIOS ? 'builtin' : 'wireless'
  if (BUILT_IN.test(l)) return 'builtin'
  return 'wired'
}

const RANK = { wired: 0, builtin: 1, wireless: 2, unknown: 3 }

/** The audio inputs worth choosing between: real devices, each with its class. */
export function realMics(devices, opts = {}) {
  return (devices || [])
    .filter(d => d && d.deviceId && !PSEUDO_IDS.has(d.deviceId))
    .map(d => ({ deviceId: d.deviceId, label: d.label || '', kind: classifyMic(d.label, opts) }))
}

/**
 * Which mic the booth records on. `preferredId` is the artist's own pick (the Microphone menu) and
 * `preferredLabel` the mic they used last time; either is honoured only when it is in the best class
 * present, so a hand-picked built-in never wins while a wired mic is connected.
 * Returns { deviceId, label, kind, wiredPresent } or null when no mic is labelled yet (no permission).
 */
export function chooseBoothMic(devices, { preferredId = null, preferredLabel = null, isIOS = false } = {}) {
  const mics = realMics(devices, { isIOS })
  if (!mics.length || mics.every(m => m.kind === 'unknown')) return null
  const best = Math.min(...mics.map(m => RANK[m.kind]))
  const top = mics.filter(m => RANK[m.kind] === best)
  const wantLabel = realMicLabel(preferredLabel)
  const pick = top.find(m => preferredId && m.deviceId === preferredId)
    || top.find(m => wantLabel && realMicLabel(m.label) === wantLabel)
    || top.find(m => m.kind === 'wired' && SURELY_PLUGGED.test(m.label))
    || top[0]
  return { ...pick, wiredPresent: mics.some(m => m.kind === 'wired') }
}

/**
 * Is the mic the browser actually opened (its track label / deviceId) the one the guard would choose?
 * The guard's question is narrow on purpose: a WIRED mic is present and the open track is not wired.
 * Anything else (several wired mics, built-in alone) is the artist's business.
 */
export function openedMicViolates(opened, devices, opts = {}) {
  const mics = realMics(devices, opts)
  if (!mics.some(m => m.kind === 'wired')) return false
  const byId = opened && opened.deviceId ? mics.find(m => m.deviceId === opened.deviceId) : null
  // The track's own label wins over enumeration: a stale device list must not
  // disguise a built-in track as the USB device we asked for.
  const kind = opened && opened.label ? classifyMic(opened.label, opts) : byId ? byId.kind : 'unknown'
  return kind !== 'wired'
}

/** Verify the chosen physical input, not merely another mic in the same class. */
export function openedMicMatches(opened, chosen) {
  if (!opened) return false
  if (!chosen) return true // no labelled device available yet
  if (opened.deviceId) return opened.deviceId === chosen.deviceId
  // Some browsers omit deviceId in settings. Require the exact real label then.
  return !!realMicLabel(opened.label) && realMicLabel(opened.label) === realMicLabel(chosen.label)
}

/**
 * After a device change, what must happen to a session that is open on `opened`:
 *   'lost'    — the mic it was recording on has gone (unplugged), or its track ended
 *   'arrived' — a wired mic is now present and the session is not on one
 *   null      — carry on
 */
export function micChangeVerdict(opened, devices, { trackEnded = false, ...opts } = {}) {
  if (!opened) return null
  if (trackEnded) return 'lost'
  const mics = realMics(devices, opts)
  if (opened.deviceId && mics.length && !mics.some(m => m.deviceId === opened.deviceId)) return 'lost'
  if (openedMicViolates(opened, devices, opts)) return 'arrived'
  return null
}

export function isIOSDevice() {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && (navigator.maxTouchPoints || 0) > 1)
}

// THE KIND OF DEVICE (cs #21·AO, Tom 2 Dec: "some people are recording on iPhones, which do need the
// voice processing to be reasonable"). A phone (iPhone, iPad, Android) records with the voice chain on,
// always, and is judged against its speaker's own phone takes; anything else is a laptop or desktop,
// judged against the speaker's own plug-in-mic takes (services/voice-engine/take-quality-drift.cjs).
/** 'phone' | 'plugged_in' from a user agent and touch-point count. Pure. */
export function deviceClassOf({ userAgent = '', maxTouchPoints = 0 } = {}) {
  const ua = String(userAgent || '')
  if (/iPhone|iPad|iPod|Android|Mobile/.test(ua)) return 'phone'
  if (ua.includes('Macintosh') && Number(maxTouchPoints) > 1) return 'phone' // iPadOS asks for the desktop site
  return 'plugged_in'
}

export function currentDeviceClass() {
  if (typeof navigator === 'undefined') return 'plugged_in'
  return deviceClassOf({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints })
}

// A PLUGGED-IN MIC ON A LAPTOP OR DESKTOP RECORDS RAW (cs #415·AN, 3 Dec 2026). Aran's North Welsh
// takes of 3 Dec came off his Blue Snowball on the Chromebook with capture:phone, i.e. Chrome's echo
// canceller ON (got:ec1), and the take-quality monitor flagged them ~14 dB under his usual clean SNR.
// His good sessions (22-28 Oct) were capture:pro, ec0. The 'pro' choice had been remembered per mic
// LABEL (booth-settings.js), and the Snowball's label changed twice under him (ALSA card 1,0 -> 0,0 on
// 6 Nov; "Default - " dropped once #13·AO opened the exact device on 2 Dec), so each change met a
// "mic never seen" and fell back to the voice chain. Tom, 2 Dec: "anytime we're recording on a laptop
// with a plugged-in mic, we should have no problems at all" — so this is decided by WHAT the mic is,
// not by a remembered tick: on a laptop or desktop a wired mic is always 'pro'.
/**
 * The capture profile a device class must use with a mic of `micKind` ('wired' | 'builtin' | ...), or
 * null when the artist's choice stands. Pure.
 *   phone                    -> 'phone' (always, whatever mic)
 *   plugged_in + wired mic   -> 'pro'   (raw: no echo cancel, no noise suppression, no auto gain)
 *   plugged_in + anything else -> null  (the artist's choice; the default is the voice chain)
 */
export function forcedProfileFor(deviceClass, micKind = null) {
  if (deviceClass === 'phone') return 'phone'
  if (micKind === 'wired') return 'pro'
  return null
}

// WHAT THE MIC IS DOING, IN WORDS (cs #463·AO): the recording screen names the mic and says whether
// the browser is processing it, from the track's own getSettings() answer (the same facts the take's
// provenance "got:" part records). Null when nothing has been opened yet. Pure.
export function micProcessingWords(applied) {
  if (!applied) return null
  const on = []
  if (applied.echoCancellation) on.push('echo cancelling')
  if (applied.noiseSuppression) on.push('noise suppression')
  if (applied.autoGainControl) on.push('auto gain')
  return on.length ? `${on.join(', ')} on` : 'raw'
}
