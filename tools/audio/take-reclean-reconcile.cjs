#!/usr/bin/env node
/**
 * take-reclean-reconcile.cjs — bring the take records of an ALREADY-APPLIED re-clean into the shape
 * the upload route now files them in (cs #74·AO). DRY BY DEFAULT.
 *
 * WHY. #12·AO swapped 1,723 of Catrin's 24 Nov clips to gentle-cleaned versions before the upload
 * route knew what a re-clean was. Each swap left two take records behind:
 *   - the ORIGINAL take row, unsuperseded, still naming the uncleaned mastered key; and
 *   - a THIN new row for the cleaned bytes (mode 'regeneration', no cadence/seed/chunk map,
 *     recorded_by the agent, recorded_at the re-clean time).
 * The engine and the booth read take rows, not clips, so the uncleaned take was one re-file away.
 *
 * WHAT IT DOES, per swapped slot in the run's applied.jsonl:
 *   - rewrites the cleaned row as a REVISION of the original — recleanTakeContext (the same pure
 *     helper the upload route uses), plus the original's who/when/consent row fields;
 *   - marks the original superseded by it (reason 'reclean'). If the original was ALREADY superseded
 *     by a later real take, that decision stands and the revision is marked superseded by the same
 *     take, so a re-clean never outranks a later take.
 * Nothing is deleted: the original row and its bytes stay, so rollback is clearing superseded_by.
 *
 * GUARDS (abort that slot, log why): the original's s3_key must still equal the run's oldS3Key; the
 * cleaned row's s3_key must equal the run's new key; a cleaned row that already has recleaned_from is
 * skipped as done (idempotent, resumable).
 *
 * USAGE (Popty checkout, Supabase env loaded)
 *   node tools/audio/take-reclean-reconcile.cjs --applied=ops/builtin-mic-cleanup/run-2026-12-02/applied.jsonl
 *   ... --apply --log=<file.jsonl>
 */
// @db-live-write: reconciles recording_provenance rows of an applied re-clean (cs #74·AO); dry by default
'use strict'

const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') })
const fs = require('fs')
const { recleanTakeContext, RECLEAN_ROW_FIELDS } = require('../../services/recording-upload-helpers.cjs')

const uuidOfKey = (k) => { const m = String(k || '').match(/([0-9a-f-]{36})\.[a-z0-9]+$/i); return m ? m[1] : null }
const ctxOf = (row) => { try { return row && typeof row.quality_notes === 'string' && row.quality_notes[0] === '{' ? JSON.parse(row.quality_notes) : null } catch { return null } }

/** The swapped slots of a take-reclean applied log: [{ source, oldS3Key, revision, newS3Key, clip }]. Pure. */
function swappedPairs (text) {
  const out = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    let r; try { r = JSON.parse(line) } catch { continue }
    if (!Array.isArray(r.slots)) continue
    for (const s of r.slots) {
      if (s && s.action === 'swapped' && s.s3Key) out.push({ source: r.uuid, oldS3Key: r.oldS3Key, revision: uuidOfKey(s.s3Key), newS3Key: s.s3Key, clip: s.id })
    }
  }
  return out
}

/**
 * Decide the writes for one pair. Pure: given both rows, returns { action, why?, revisionUpdate?, sourceUpdate? }.
 */
function planPair (pair, sourceRow, revisionRow) {
  const src = ctxOf(sourceRow)
  const rev = ctxOf(revisionRow)
  if (!src) return { action: 'abort', why: 'source take row missing or has no context' }
  if (!rev) return { action: 'abort', why: 'cleaned row missing or has no context' }
  if (rev.recleaned_from) return { action: 'skip', why: 'already a revision' }
  if (src.s3_key !== pair.oldS3Key) return { action: 'abort', why: `source s3_key drifted: ${src.s3_key}` }
  if (rev.s3_key !== pair.newS3Key) return { action: 'abort', why: `cleaned row s3_key drifted: ${rev.s3_key}` }
  const ctx = recleanTakeContext({
    sourceCtx: src,
    sourceUuid: sourceRow.audio_uuid,
    s3Key: rev.s3_key,
    uploadRawKey: rev.raw_s3_key || null,
    courseAudioId: rev.course_audio_id || pair.clip,
    replacedS3Key: rev.replaced_s3_key || pair.oldS3Key,
    voiceId: rev.voice_id || null,
    recleanedBy: revisionRow.recorded_by || null,
    note: revisionRow.recording_device || null,
    at: revisionRow.created_at || revisionRow.recorded_at || new Date().toISOString(),
  })
  const at = new Date().toISOString()
  let sourceUpdate = null
  // Source first, revision second (see main): a rerun after a half-write finds the source already
  // superseded by THIS revision, which is the finished state for the source.
  if (String(src.superseded_by || '').toLowerCase() === String(revisionRow.audio_uuid).toLowerCase()) {
    sourceUpdate = null
  } else if (src.superseded_by) {
    // A later real take already retired the original: the revision is retired by the same take.
    Object.assign(ctx, { superseded_by: src.superseded_by, superseded_at: at, superseded_reason: 'source already superseded' })
  } else {
    sourceUpdate = { quality_notes: JSON.stringify({ ...src, superseded_by: revisionRow.audio_uuid, superseded_at: at, superseded_reason: 'reclean' }) }
  }
  const row = Object.fromEntries(RECLEAN_ROW_FIELDS.map((k) => [k, sourceRow[k]]))
  return { action: 'reconcile', revisionUpdate: { ...row, quality_notes: JSON.stringify(ctx) }, sourceUpdate }
}

async function main () {
  const arg = (n, d) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=').slice(1).join('=') : d }
  const apply = process.argv.includes('--apply')
  const appliedFile = arg('applied')
  const logFile = arg('log')
  if (!appliedFile) { console.error('FAILED: --applied=<applied.jsonl> is required'); process.exit(1) }
  const { createClient } = require('@supabase/supabase-js')
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY)
  const append = (o) => { if (logFile) fs.appendFileSync(logFile, JSON.stringify(o) + '\n') }

  const pairs = swappedPairs(fs.readFileSync(appliedFile, 'utf8'))
  const stats = { pairs: pairs.length, reconciled: 0, wouldReconcile: 0, sourceAlreadySuperseded: 0, skipped: 0, aborted: 0, failed: 0 }
  const read = async (uuid) => {
    const ids = [...new Set([uuid, uuid.toUpperCase(), uuid.toLowerCase()])]
    const { data, error } = await db.from('recording_provenance').select('*').in('audio_uuid', ids)
    if (error) throw new Error(`read ${uuid}: ${error.message}`)
    return (data || [])[0] || null
  }
  for (const p of pairs) {
    try {
      const [sourceRow, revisionRow] = [await read(p.source), p.revision ? await read(p.revision) : null]
      const plan = planPair(p, sourceRow, revisionRow)
      if (plan.action !== 'reconcile') { stats[plan.action === 'skip' ? 'skipped' : 'aborted']++; append({ ...p, ...plan }); continue }
      if (!plan.sourceUpdate) stats.sourceAlreadySuperseded++
      if (!apply) { stats.wouldReconcile++; append({ ...p, action: 'would-reconcile', sourceSuperseded: !!plan.sourceUpdate }); continue }
      if (plan.sourceUpdate) {
        const { error: e2 } = await db.from('recording_provenance').update(plan.sourceUpdate).eq('audio_uuid', sourceRow.audio_uuid)
        if (e2) throw new Error(`source supersede: ${e2.message}`)
      }
      const { error: e1 } = await db.from('recording_provenance').update(plan.revisionUpdate).eq('audio_uuid', revisionRow.audio_uuid)
      if (e1) throw new Error(`revision write: ${e1.message}`)
      stats.reconciled++
      append({ ...p, action: 'reconciled', sourceSuperseded: !!plan.sourceUpdate })
    } catch (e) {
      stats.failed++; append({ ...p, action: 'failed', error: e.message }); console.error(`[reconcile] FAILED ${p.source}: ${e.message}`)
    }
  }
  console.log(`${apply ? 'APPLIED' : 'DRY RUN'} ${JSON.stringify(stats)}`)
}

module.exports = { swappedPairs, planPair }
if (require.main === module) main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1) })
