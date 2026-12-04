import { describe, it, expect, vi, afterEach } from 'vitest'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { planTakes, uploadBody, clipsFor, captureFor, exclusionFor, validateManifest, listeningFor, runBatch } = require('./enhance-dan-batch.cjs')
const { captureRecords } = require('./take-capture-record.cjs')
const DAN = 'human_dan_cym_s'
const ELERI = 'human_eleri_cym_s'
const uuid = '75E43610-70AE-4488-8E43-D5294CC0CED3'
const source = { audioId: 'clip-row', courseCode: 'cym_sv2_for_eng', role: 'target2', text: 'cwpla',
  recordedAt: '2026-11-19T15:25:37Z', url: `https://bucket.s3.amazonaws.com/mastered/${uuid}.mp3?signature=secret` }
const rawKey = `raw/${uuid}.webm`
const device = 'Default · capture:phone · got:ec1ns0agc0@48k · Mozilla/5.0 (Linux; Android 14) Chrome/131'
const rows = [{ audio_uuid: uuid, recorded_at: source.recordedAt, recording_device: device,
  quality_notes: JSON.stringify({ voice_id: ELERI, course_code: source.courseCode,
    s3_key: `mastered/${uuid}.mp3`, raw_s3_key: rawKey, cadence: 'natural' }) }]
const dirs = []
afterEach(() => { for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true }) })
function fixture(voiceId = ELERI, count = 1) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'enhance-batch-test-')); dirs.push(out)
  const takes = Array.from({ length: count }, (_, i) => ({ ...source, audioId: `clip-${i}` }))
  const io = {
    settings: { fixed: true }, allowed: vi.fn(() => true),
    latest: vi.fn(async () => ({ voiceId, takes })),
    download: vi.fn(async () => ({ buffer: Buffer.from('previous master'), meta: { voiceid: voiceId,
      cadence: 'natural', recordingdevice: device, rawkey: rawKey } })),
    resolveRaw: vi.fn(async () => ({ rawKey })),
    getRaw: vi.fn(async () => ({ buffer: Buffer.from('untouched raw'), mimeType: 'audio/webm' })),
    measure: vi.fn(async () => ({ measured: true, lufs: -16 })),
    process: vi.fn(async () => ({ buffer: Buffer.from('enhanced preview'), metadata: {
      processed: true, enhance: { applied: true, reason: 'level-preserved' }, loudnessOutLufs: -16 } })),
    upload: vi.fn(async () => ({ ok: true, status: 200, body: { success: true, s3Key: 'mastered/live.mp3',
      audioProcessing: { enhance: { applied: true } } } }))
  }
  return { out, voiceId, io }
}
const manifestAt = out => JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'))

describe('voice-pinned protected batch', () => {
  it('pins speaker, cohort and take identity without retaining signed URL credentials', () => {
    const plan = planTakes([source, { ...source, audioId: 'second' }], 1, ELERI)
    expect(plan).toHaveLength(1)
    expect(plan[0]).toMatchObject({ sourceUuid: uuid, voiceId: ELERI })
    expect(JSON.stringify(plan)).not.toContain('secret')
    expect(planTakes([source], 1)[0].voiceId).toBe(DAN)
    expect(() => planTakes([source], 0)).toThrow()
    expect(() => planTakes([{ ...source, url: 'https://x/elsewhere.mp3' }], 1)).toThrow()
    expect(() => planTakes([source, source], 2)).toThrow('duplicate')
    expect(() => planTakes([{ ...source, voiceId: DAN }], 1, ELERI)).toThrow('voice')
  })
  it('uploads unchanged raw with the explicit speaker, natural cadence and guarded revision request', () => {
    const t = { ...planTakes([source], 1, ELERI)[0], recordingDevice: device, readStyle: 'natural', mimeType: 'audio/webm' }
    const raw = Buffer.from('original raw')
    const body = uploadBody(t, raw, ELERI)
    expect(body.uuid).toBe('clip-row')
    expect(Buffer.from(body.audioData, 'base64')).toEqual(raw)
    expect(body.metadata).toMatchObject({ voiceId: ELERI, cadence: 'natural' })
    expect(body.provenance).toMatchObject({ reclean_of: uuid, enhance_rebuild: true, recording_device: device })
    expect(() => uploadBody(t, raw, DAN)).toThrow('voice mismatch')
    expect(() => uploadBody({ ...t, sourceUuid: null }, raw, ELERI)).toThrow()
    expect(() => uploadBody({ ...t, readStyle: 'gapped' }, raw, ELERI)).toThrow()
  })
  it('exports exact capture records without inventing missing identity or cadence', () => {
    const records = captureRecords(rows)
    expect(records[0]).toMatchObject({ recordingDevice: device, audioUuid: uuid, voiceId: ELERI, cadence: 'natural' })
    expect(captureRecords([{ audio_uuid: uuid, quality_notes: 'broken' }])[0]).toMatchObject({
      recordingDevice: null, voiceId: null, rawKey: null, cadence: null })
  })
  it('requires per-take capture matches; a phone processing profile alone is not phone evidence', () => {
    const t = planTakes([source], 1, ELERI)[0]
    const meta = { voiceid: ELERI, cadence: 'natural', rawkey: rawKey }
    const records = captureRecords(rows)
    expect(exclusionFor(captureFor(t, meta, records))).toBe(null)
    expect(captureFor(t, meta, records).captureEvidence.record).toEqual(records[0])
    expect(exclusionFor(captureFor(t, meta))).toBe('unknown-device')
    expect(exclusionFor(captureFor(t, { ...meta, recordingdevice: 'Default · capture:phone' }))).toBe('not-phone-capture')
    expect(() => captureFor(t, meta, [], 'iPhone')).toThrow('Dan-only')
    for (const bad of [{ voiceId: DAN }, { rawKey: 'raw/another.webm' }, { masteredKey: 'mastered/another.mp3' }, { courseCode: 'other' }]) {
      expect(() => captureFor(t, meta, [{ ...records[0], ...bad }])).toThrow('identity mismatch')
    }
    expect(() => captureFor(t, { ...meta, cadence: 'gapped' }, records)).toThrow('cadence conflict')
    expect(() => captureFor(t, { ...meta, recordingdevice: 'iPhone' }, records)).toThrow('device conflict')
    expect(() => captureFor(t, { ...meta, voiceid: DAN }, records)).toThrow('voice mismatch')
    expect(exclusionFor(captureFor(t, { ...meta, cadence: 'gapped', recordingdevice: device }))).toBe('gapped-take')
    expect(exclusionFor(captureFor(t, { recordingdevice: device }))).toBe('unknown-read-style')
  })
  it('refuses another speaker, altered cohort and unsafe legacy manifests on resume', async () => {
    const f = fixture()
    const m = await runBatch(f, f.io)
    await expect(runBatch({ ...f, voiceId: DAN, apply: true }, f.io)).rejects.toThrow('manifest voice mismatch')
    expect(f.io.upload).not.toHaveBeenCalled()
    expect(() => validateManifest({ ...m, samples: [{ ...m.samples[0], voiceId: DAN }] }, ELERI)).toThrow('voice')
    expect(() => validateManifest({ ...m, samples: [{ ...m.samples[0], sourceUuid: 'changed' }] }, ELERI)).toThrow('sample changed')
    expect(() => validateManifest({ voiceId: DAN, plan: [], samples: [] }, DAN)).toThrow('legacy preview')
  })
  it('keeps Dan as the CLI/helper default and supports fresh Dan preview/apply', async () => {
    const f = fixture(DAN)
    delete f.voiceId
    const m = await runBatch(f, f.io)
    expect(m.voiceId).toBe(DAN)
    await runBatch({ ...f, apply: true }, f.io)
    expect(f.io.upload.mock.calls[0][1].metadata.voiceId).toBe(DAN)
  })
  it('stops before any I/O when the voice is not enabled in the installed code', async () => {
    const f = fixture(); f.io.allowed.mockReturnValue(false)
    await expect(runBatch(f, f.io)).rejects.toThrow('land the allow-list first')
    expect(f.io.latest).not.toHaveBeenCalled()
    expect(f.io.download).not.toHaveBeenCalled()
  })
  it('pins before/raw bytes before upload, supplies the previous level and downloads the actual live result once', async () => {
    const f = fixture()
    await runBatch(f, f.io)
    expect(f.io.upload).not.toHaveBeenCalled()
    expect(f.io.process.mock.calls[0][1]).toMatchObject({ readStyle: 'natural', recordingDevice: device, enhanceReferenceLufs: -16 })
    f.io.upload.mockImplementation(async (t, body) => {
      expect(fs.readFileSync(path.join(f.out, '1-before.mp3'), 'utf8')).toBe('previous master')
      expect(Buffer.from(body.audioData, 'base64').toString()).toBe('untouched raw')
      return { ok: true, status: 200, body: { success: true, s3Key: 'mastered/live.mp3', audioProcessing: { enhance: { applied: true } } } }
    })
    f.io.download.mockResolvedValue({ buffer: Buffer.from('actual live bytes'), meta: {} })
    const m = await runBatch({ ...f, apply: true }, f.io)
    expect(m.summary).toMatchObject({ applied: 1, retained: 0, refused: 0 })
    expect(fs.readFileSync(path.join(f.out, '1-live.mp3'), 'utf8')).toBe('actual live bytes')
    await runBatch({ ...f, apply: true }, f.io)
    expect(f.io.latest).toHaveBeenCalledTimes(1)
    expect(f.io.upload).toHaveBeenCalledTimes(1)
    expect(f.io.download).toHaveBeenCalledTimes(2)
  })
  it.each(['gapped', 'unknown-style', 'unknown-device', 'non-phone'])('excludes %s without processing or upload, retaining the old audio', async kind => {
    const f = fixture()
    f.io.download.mockResolvedValue({ buffer: Buffer.from('old'), meta: {
      cadence: kind === 'gapped' ? 'gapped' : kind === 'unknown-style' ? undefined : 'natural',
      recordingdevice: kind === 'unknown-device' ? undefined : kind === 'non-phone' ? 'USB microphone' : device } })
    await runBatch(f, f.io)
    const m = await runBatch({ ...f, apply: true }, f.io)
    expect(m.summary).toMatchObject({ excluded: 1, retained: 1, applied: 0 })
    expect(f.io.process).not.toHaveBeenCalled()
    expect(f.io.upload).not.toHaveBeenCalled()
    expect(clipsFor(m, f.out)).toHaveLength(1)
  })
  it('uses the exact exported device when S3 has none and pins that export on resume', async () => {
    const f = fixture()
    f.io.download.mockResolvedValue({ buffer: Buffer.from('old'), meta: { voiceid: ELERI, cadence: 'natural', rawkey: rawKey } })
    await runBatch({ ...f, captureRecords: captureRecords(rows) }, f.io)
    await expect(runBatch({ ...f, apply: true, captureRecords: [] }, f.io)).rejects.toThrow('capture records changed')
    await runBatch({ ...f, apply: true }, f.io)
    expect(f.io.upload.mock.calls[0][1].provenance.recording_device).toBe(device)
  })
  it.each(['1-before.mp3', '1-raw.webm', '1-selected.mp3'])('refuses changed evidence %s before upload', async filename => {
    const f = fixture(); await runBatch(f, f.io)
    fs.writeFileSync(path.join(f.out, filename), 'changed')
    await expect(runBatch({ ...f, apply: true }, f.io)).rejects.toThrow('evidence changed')
    expect(f.io.upload).not.toHaveBeenCalled()
  })
  it('retains a preview rejected by volume protection and describes the real date and reason', async () => {
    const f = fixture()
    f.io.process.mockResolvedValue({ buffer: Buffer.from('plain'), metadata: { processed: true,
      enhance: { applied: false, reason: 'quieter-at-safe-peak-cap' } } })
    await runBatch(f, f.io)
    const m = await runBatch({ ...f, apply: true }, f.io)
    expect(f.io.upload).not.toHaveBeenCalled()
    const page = listeningFor(m, f.out)
    expect(page.title).toContain('Eleri')
    expect(page.intro).toContain('2026-11-19')
    expect(page.clips).toHaveLength(1)
    expect(page.clips[0].label).toContain('quieter-at-safe-peak-cap')
  })
  it('records a stale revision refusal without claiming a live rebuilt pair', async () => {
    const f = fixture(); await runBatch(f, f.io)
    f.io.upload.mockResolvedValue({ ok: false, status: 409, body: { reason: 'source-superseded' } })
    const m = await runBatch({ ...f, apply: true }, f.io)
    expect(m.summary).toMatchObject({ refused: 1, retained: 1, applied: 0 })
    expect(clipsFor(m, f.out)[0].label).toContain('source-superseded')
    expect(clipsFor(m, f.out)).toHaveLength(1)
  })
  it('stops the batch at runtime refusal and never tries the remaining takes on resume', async () => {
    const f = fixture(ELERI, 2); await runBatch(f, f.io)
    f.io.upload.mockResolvedValue({ ok: false, status: 409, body: { reason: 'enhancement_not_enabled' } })
    await expect(runBatch({ ...f, apply: true }, f.io)).rejects.toThrow('live rebuild stopped')
    await expect(runBatch({ ...f, apply: true }, f.io)).rejects.toThrow('previously stopped')
    expect(f.io.upload).toHaveBeenCalledTimes(1)
    expect(manifestAt(f.out).summary).toMatchObject({ refused: 1, applied: 0 })
    expect(fs.existsSync(path.join(f.out, 'listening.json'))).toBe(false)
  })
  it('does not claim retention or retry after an ambiguous server failure', async () => {
    const f = fixture(ELERI, 2); await runBatch(f, f.io)
    f.io.upload.mockResolvedValue({ ok: false, status: 500, body: { error: 'failed after write' } })
    await expect(runBatch({ ...f, apply: true }, f.io)).rejects.toThrow('server error')
    expect(manifestAt(f.out).samples[0].apply.action).toBe('pending')
    expect(manifestAt(f.out).summary.refused).toBe(0)
    expect(fs.existsSync(path.join(f.out, 'listening.json'))).toBe(false)
    await expect(runBatch({ ...f, apply: true }, f.io)).rejects.toThrow('uncertain upload')
    expect(f.io.upload).toHaveBeenCalledTimes(1)
  })
  it('honours a live volume rejection even when the preview passed', async () => {
    const f = fixture(); await runBatch(f, f.io)
    f.io.upload.mockResolvedValue({ ok: true, status: 200, body: { success: true, skipped: true, reason: 'quieter-at-safe-peak-cap' } })
    const m = await runBatch({ ...f, apply: true }, f.io)
    expect(m.summary).toMatchObject({ applied: 0, retained: 1, refused: 0 })
    expect(clipsFor(m, f.out)).toHaveLength(1)
    expect(clipsFor(m, f.out)[0].label).toContain('quieter-at-safe-peak-cap')
  })
  it('does not replay an uncertain upload or proceed to the next take after a lost response', async () => {
    const f = fixture(ELERI, 2); await runBatch(f, f.io)
    f.io.upload.mockRejectedValue(new Error('connection lost'))
    await expect(runBatch({ ...f, apply: true }, f.io)).rejects.toThrow('connection lost')
    expect(manifestAt(f.out).samples[0].apply.action).toBe('pending')
    await expect(runBatch({ ...f, apply: true }, f.io)).rejects.toThrow('uncertain upload')
    expect(f.io.upload).toHaveBeenCalledTimes(1)
  })
  it('recovers the live download without repeating an already-confirmed upload', async () => {
    const f = fixture(); await runBatch(f, f.io)
    f.io.download.mockRejectedValueOnce(new Error('download interrupted'))
    await expect(runBatch({ ...f, apply: true }, f.io)).rejects.toThrow('download interrupted')
    expect(manifestAt(f.out).samples[0].apply.action).toBe('applied')
    await runBatch({ ...f, apply: true }, f.io)
    expect(f.io.upload).toHaveBeenCalledTimes(1)
    expect(fs.existsSync(path.join(f.out, '1-live.mp3'))).toBe(true)
  })
})
