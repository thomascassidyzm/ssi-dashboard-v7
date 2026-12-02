/**
 * A re-clean is a new REVISION of the same take, not a new take (cs #74·AO).
 * The engine groups takes by their provenance rows, so the cleaned bytes must carry the source
 * take's whole identity, and the source must be retired — while its row and bytes stay for rollback.
 */
import { describe, it, expect } from 'vitest'
const { recleanTakeContext, recleanSourceRefusal } = require('./recording-upload-helpers.cjs')
const { groupTakesByPhrase, fromProvenanceRow } = require('./voice-engine/provenance-adapter.cjs')
const { planPair } = require('../tools/audio/take-reclean-reconcile.cjs')

const SRC = {
  course_code: 'cym_n_for_eng', mode: 'script', role: 'target1', voice_id: 'catrin', cadence: 'natural',
  text: 'dw i isio siarad', seed_number: 12, chunks_string: 'dw i | isio siarad',
  s3_key: 'mastered/AAAA0000-0000-0000-0000-000000000001.mp3', raw_s3_key: 'raw/AAAA0000-0000-0000-0000-000000000001.webm',
}

describe('recleanTakeContext', () => {
  const ctx = recleanTakeContext({ sourceCtx: SRC, sourceUuid: 'AAAA', s3Key: 'mastered/NEW.mp3', uploadRawKey: 'raw/NEW.wav', courseAudioId: 'clip-1', replacedS3Key: SRC.s3_key, at: 't' })
  it('inherits identity and points at the cleaned bytes', () => {
    expect(ctx).toMatchObject({ cadence: 'natural', seed_number: 12, chunks_string: SRC.chunks_string, voice_id: 'catrin', s3_key: 'mastered/NEW.mp3', recleaned_from: 'AAAA', method: 'take' })
  })
  it('keeps the untouched raw as the raw, so a later re-clean starts from the speaker', () => {
    expect(ctx.raw_s3_key).toBe(SRC.raw_s3_key)
    expect(ctx.cleaned_raw_s3_key).toBe('raw/NEW.wav')
  })
  it('never inherits the source supersede marks', () => {
    const c = recleanTakeContext({ sourceCtx: { ...SRC, superseded_by: 'X' }, sourceUuid: 'AAAA', s3Key: 'k', at: 't' })
    expect(c.superseded_by).toBeUndefined()
  })
  it('the engine then files from the cleaned revision', () => {
    const takes = [
      fromProvenanceRow({ audio_uuid: 'AAAA', recorded_at: '2026-11-24', quality_notes: JSON.stringify({ ...SRC, superseded_by: 'BBBB' }) }),
      fromProvenanceRow({ audio_uuid: 'BBBB', recorded_at: '2026-11-24', quality_notes: JSON.stringify(ctx) }),
    ]
    expect([...groupTakesByPhrase(takes).values()][0].natural.s3Key).toBe('mastered/NEW.mp3')
  })
})

describe('recleanSourceRefusal', () => {
  it('refuses when the clip no longer holds the source take (a later take is never overruled)', () => {
    expect(recleanSourceRefusal({ sourceCtx: SRC, clipS3Key: 'mastered/LATER.mp3' }).reason).toBe('reclean_source_not_on_clip')
  })
  it('allows a clip still on the source take', () => {
    expect(recleanSourceRefusal({ sourceCtx: SRC, clipS3Key: SRC.s3_key })).toBeNull()
  })
})

describe('take-reclean-reconcile planPair', () => {
  const pair = { source: 'AAAA', oldS3Key: SRC.s3_key, revision: 'BBBB', newS3Key: 'mastered/BBBB.mp3', clip: 'clip-1' }
  const thin = { audio_uuid: 'BBBB', recorded_by: 'agent', quality_notes: JSON.stringify({ mode: 'regeneration', s3_key: 'mastered/BBBB.mp3', cadence: null }) }
  it('supersedes the source and gives the revision its identity', () => {
    const p = planPair(pair, { audio_uuid: 'AAAA', recorded_by: 'Catrin', quality_notes: JSON.stringify(SRC) }, thin)
    expect(JSON.parse(p.sourceUpdate.quality_notes).superseded_by).toBe('BBBB')
    expect(JSON.parse(p.revisionUpdate.quality_notes)).toMatchObject({ cadence: 'natural', recleaned_from: 'AAAA' })
    expect(p.revisionUpdate.recorded_by).toBe('Catrin')
  })
  it('a source already retired by a later take retires the revision too', () => {
    const p = planPair(pair, { audio_uuid: 'AAAA', quality_notes: JSON.stringify({ ...SRC, superseded_by: 'LATER' }) }, thin)
    expect(p.sourceUpdate).toBeNull()
    expect(JSON.parse(p.revisionUpdate.quality_notes).superseded_by).toBe('LATER')
  })
})
