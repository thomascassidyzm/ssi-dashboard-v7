import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTapRecorder } from './useTapRecorder.js'
import { chooseBoothMic, forcedProfileFor, openedMicMatches } from '../views/recordist/mic-guard.js'

const builtin = { kind: 'audioinput', deviceId: 'internal', label: 'Internal Mic' }
const usb = { kind: 'audioinput', deviceId: 'snowball', label: 'Blue Snowball: USB Audio:0,0: Mic' }
const other = { kind: 'audioinput', deviceId: 'yeti', label: 'Blue Yeti USB' }
let devices, gum, captures, streams, recorder, change
function streamFor(device, settings = {}) {
  const track = {
    label: device.label,
    getSettings: () => ({ deviceId: device.deviceId, sampleRate: 48000, ...settings }),
    applyConstraints: vi.fn(async () => {}),
    stop: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), readyState: 'live',
  }
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] }
  streams.push(stream)
  return stream
}
class MediaRecorder {
  static isTypeSupported() { return true }
  constructor(stream) { captures.push(stream); this.state = 'inactive' }
  start() { this.state = 'recording' }
  stop() { this.state = 'inactive'; this.onstop?.() }
}
const start = (id = null, opts = {}) => recorder.start(id, 'phone', {
  profileForMic: kind => forcedProfileFor('plugged_in', kind),
  ...opts,
})
beforeEach(() => {
  devices = [builtin, usb]; streams = []; captures = []
  gum = vi.fn(async c => streamFor(devices.find(d => d.deviceId === c.audio.deviceId?.exact) || builtin))
  vi.stubGlobal('navigator', { mediaDevices: {
    getUserMedia: gum, enumerateDevices: vi.fn(async () => devices),
    addEventListener: (name, fn) => { if (name === 'devicechange') change = fn },
    removeEventListener: vi.fn(),
  } })
  vi.stubGlobal('MediaRecorder', MediaRecorder)
  vi.stubGlobal('window', {})
  vi.stubGlobal('requestAnimationFrame', () => 0)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  recorder = useTapRecorder()
})
afterEach(async () => { await recorder.stop(); vi.unstubAllGlobals() })

describe('the booth records only the chosen physical microphone', () => {
  it('prefers USB over an automatic remembered built-in and opens it exact with the USB profile', async () => {
    await start('internal')
    expect(gum).toHaveBeenCalledTimes(1)
    expect(gum.mock.calls[0][0].audio).toMatchObject({ deviceId: { exact: 'snowball' }, echoCancellation: false, noiseSuppression: true, autoGainControl: false })
    expect(recorder.openedMic.value).toMatchObject({ deviceId: 'snowball', label: usb.label, kind: 'wired' })
  })
  it('honours the chosen USB ID among multiple USB microphones', async () => {
    devices = [builtin, other, usb]
    await start('snowball')
    expect(gum.mock.calls[0][0].audio.deviceId).toEqual({ exact: 'snowball' })
  })
  it('reopens the preferred USB exact after permission reveals the labels', async () => {
    devices = []
    gum.mockImplementationOnce(async () => { devices = [builtin, other, usb]; return streamFor(other) })
    await start('snowball')
    expect(gum.mock.calls[1][0].audio.deviceId).toEqual({ exact: 'snowball' })
    expect(streams[0].getTracks()[0].stop).toHaveBeenCalled()
    expect(captures).not.toContain(streams[0])
    expect(recorder.openedMic.value.deviceId).toBe('snowball')
  })
  it('pins even a correct default to its physical ID after permission', async () => {
    devices = []
    gum.mockImplementationOnce(async () => { devices = [builtin, usb]; return streamFor(usb) })
    await start()
    expect(gum.mock.calls[0][0].audio.deviceId).toBeUndefined()
    expect(gum.mock.calls[1][0].audio.deviceId).toEqual({ exact: 'snowball' })
    expect(captures).not.toContain(streams[0])
  })
  it('refuses another wired mic even though it is in the same class', async () => {
    devices = [builtin, other, usb]
    gum.mockImplementation(async () => streamFor(other))
    await expect(start('snowball')).rejects.toMatchObject({ name: 'SelectedMicRefused' })
    expect(captures).toHaveLength(0)
    for (const s of streams) expect(s.getTracks()[0].stop).toHaveBeenCalled()
    expect(recorder.openedMic.value).toBeNull()
  })
  it('checks the raw-profile reopen and refuses a built-in fallback', async () => {
    devices = []
    gum.mockImplementationOnce(async () => { devices = [builtin, usb]; return streamFor(usb) })
      .mockImplementationOnce(async () => streamFor(builtin))
    await expect(start()).rejects.toMatchObject({ name: 'SelectedMicRefused' })
    expect(captures).toHaveLength(0)
    for (const s of streams) expect(s.getTracks()[0].stop).toHaveBeenCalled()
  })
  it('rejects a built-in track label even if its reported ID is the USB ID', async () => {
    gum.mockImplementation(async () => streamFor({ ...builtin, deviceId: usb.deviceId }))
    await expect(start()).rejects.toMatchObject({ name: 'SelectedMicRefused' })
    expect(captures).toHaveLength(0)
  })
  it('does not open the default after a known selected mic fails', async () => {
    gum.mockRejectedValueOnce(Object.assign(new Error('unplugged'), { name: 'NotFoundError' }))
    await expect(start()).rejects.toMatchObject({ name: 'NotFoundError' })
    expect(gum).toHaveBeenCalledTimes(1)
    expect(captures).toHaveLength(0)
  })
  it('recovers a stale remembered ID before permission, then pins the USB', async () => {
    devices = []
    gum.mockRejectedValueOnce(Object.assign(new Error('rotated'), { name: 'OverconstrainedError' }))
      .mockImplementationOnce(async () => { devices = [builtin, usb]; return streamFor(builtin) })
    await start('old-id')
    expect(gum.mock.calls.map(([c]) => c.audio.deviceId?.exact)).toEqual(['old-id', undefined, 'snowball'])
    expect(recorder.openedMic.value.deviceId).toBe('snowball')
  })
  it('stops a USB session for an unplug instead of switching to the built-in', async () => {
    await start()
    devices = [builtin]
    await change()
    expect(recorder.micTrip.value.kind).toBe('lost')
    expect(gum).toHaveBeenCalledTimes(1)
  })
  it('signals USB arrival during a built-in session', async () => {
    devices = [builtin]
    await start()
    devices = [builtin, usb]
    await change()
    expect(recorder.micTrip.value).toMatchObject({ kind: 'arrived', label: usb.label })
  })
  it('never chooses the OS default alias as a physical device', () => {
    expect(chooseBoothMic([{ ...builtin, deviceId: 'default' }, builtin, usb]).deviceId).toBe('snowball')
  })
  it('requires matching labels when track settings omit the ID', () => {
    expect(openedMicMatches({ label: usb.label }, usb)).toBe(true)
    expect(openedMicMatches({ label: other.label }, usb)).toBe(false)
    expect(openedMicMatches({ label: '' }, usb)).toBe(false)
  })
})


describe('explicit booth choices override USB-first defaults (#953)', () => {
  it('opens the deliberately selected built-in with processing while USB remains connected', async () => {
    await start('internal', { explicitSelection: true })
    expect(gum).toHaveBeenCalledTimes(1)
    expect(gum.mock.calls[0][0].audio).toMatchObject({ deviceId: { exact: 'internal' }, echoCancellation: true })
    expect(recorder.openedMic.value.label).toBe(builtin.label)
    expect(recorder.profile.value).toBe('phone')
    await change()
    expect(recorder.micTrip.value).toBeNull()
  })
  it('restores a deliberate choice by label when browser IDs rotate', async () => {
    await start('old-internal', { explicitSelection: true, preferredLabel: builtin.label })
    expect(recorder.openedMic.value.deviceId).toBe('internal')
  })
  it('honours a wireless input while USB remains connected', async () => {
    devices.push({ deviceId: 'airpods', kind: 'audioinput', label: 'AirPods' })
    await start('airpods', { explicitSelection: true })
    expect(recorder.openedMic.value.deviceId).toBe('airpods')
  })
  it('does not silently use USB when the browser ignores the explicit built-in choice', async () => {
    gum.mockImplementation(async () => streamFor(usb))
    await expect(start('internal', { explicitSelection: true })).rejects.toMatchObject({ name: 'SelectedMicRefused' })
    expect(captures).toHaveLength(0)
  })
  it('still stops when the deliberately chosen input disappears', async () => {
    await start('internal', { explicitSelection: true })
    devices = [usb]
    await change()
    expect(recorder.micTrip.value.kind).toBe('lost')
  })
  it('returns to USB-first when the saved choice is unavailable', async () => {
    await start('unplugged', { explicitSelection: true, preferredLabel: 'Missing Mic' })
    expect(recorder.openedMic.value.deviceId).toBe('snowball')
  })
  it('snapshots all applied settings, including browser overrides, without inventing missing values', async () => {
    gum.mockImplementation(async () => streamFor(usb, { echoCancellation: true, channelCount: 2, latency: 0.02, groupId: 'group' }))
    await start()
    const capture = recorder.captureDetails()
    expect(capture).toEqual({ label: usb.label, settings: {
      deviceId: 'snowball', sampleRate: 48000, echoCancellation: true, channelCount: 2, latency: 0.02, groupId: 'group',
    } })
    await recorder.stop()
    gum.mockImplementation(async () => streamFor(builtin))
    await start('internal', { explicitSelection: true })
    expect(capture.label).toBe(usb.label)
    expect(capture.settings).not.toHaveProperty('noiseSuppression')
  })
})
