// services/voice-engine/seed-text-grant.cjs
//
// A RE-RECORD GRANT THAT ALSO CHANGES THE WORDS (cs #461, Kai 2026-11-30 10:28Z: "Yes, go ahead").
//
// The seed/LEGO re-queue grant (cs #896·AK, recordist-queue.cjs requeueGrant) puts a recorded line
// back on one reader's booth list with the SAME words. A seed wording fix (Deborah's proofreading:
// cym_sv2_for_eng S0117 "na ddylen i gwneud" -> "na ddylen i wneud") cannot use it: editing the text
// first fires null_seed_audio_on_text_change and the seed goes silent until somebody reads it, and
// granting first shows the reader the OLD words and links his take by those old words.
//
// So the grant may carry the new words. On course_audio.rerecord_wanted of the clip the slot holds:
//   { requeue_for: '<voice>', requeue_by: '<who granted it>',
//     new_text: '<the whole new target sentence>', expect_text: '<the target sentence it replaces>',
//     seed_id: '<course_seeds.id it is for>' }
// and the rule is:
//   - it is a SEED-ONLY grant, for the one seed row it names (the same clip may serve other seeds and
//     LEGOs of the old words; they are not touched and keep playing it);
//   - it is LIVE only while that seed's target_text still equals expect_text and its slot still holds
//     the granted clip. A stale grant (somebody edited the seed since) shows nothing and writes nothing;
//   - while live, the named reader's booth shows new_text on that seed line and his take is filed under
//     new_text; the old take keeps serving until then;
//   - his take lands through the course-edit engine (shared/course-edit-ops.cjs runPlans) in ONE
//     transaction: seed.update target_text (expect: old text + old clip in the slot), audio.link the new
//     clip into the slot (checkLink proves it speaks the new words), and, where the old clip is the same
//     course's, the grant cleared on it (archived if nothing else plays it). Any drift aborts the lot:
//     the take is kept, filed and unlinked, and the reason is logged.
//   - it is DRY-RUN FIRST: the text edit fires the trigger on EVERY target slot, so a second slot whose
//     clip says the old words (the other reader's) would be nulled. That would make the seed half-silent,
//     so the apply is refused unless every other target slot of the seed survives the edit.
//   - the new sentence must still tile from the seed's LEGOs (course-builder checkTiling, as the course
//     editor checks a seed edit); otherwise it is refused, never forced.
// A grant without new_text is the plain cs #896·AK grant and none of this applies.

const { checkTiling } = require('../course-builder/lib/validation.cjs')
const courseEditOps = require('../shared/course-edit-ops.cjs')
const { recordContentEdit } = require('../shared/content-edit-log.cjs')
const { serviceIdentity } = require('../shared/editor-identity.cjs')

const TARGET_ROLES = ['target1', 'target2']

/** The text grant on a clip's want, or null. Malformed (any field missing) is null: never half-applied. */
function seedTextGrant(want) {
  if (!want || typeof want !== 'object') return null
  const s = (v) => (typeof v === 'string' ? v.trim() : '')
  const voiceId = s(want.requeue_for), by = s(want.requeue_by)
  const newText = s(want.new_text), expectText = s(want.expect_text), seedId = s(want.seed_id)
  if (!voiceId || !by || !newText || !expectText || !seedId || newText === expectText) return null
  return { voiceId, by, newText, expectText, seedId }
}

/** Does this text grant apply to this seed's `role` slot right now? (pure) */
function seedTextGrantApplies(grant, seed, role, clipId) {
  if (!grant || !seed || !TARGET_ROLES.includes(role)) return false
  if (String(seed.id) !== grant.seedId) return false
  if (!clipId || seed[`${role}_audio_id`] !== clipId) return false
  return String(seed.target_text || '').trim() === grant.expectText
}

async function defaultConnect() {
  const { Client } = require('pg')
  const client = new Client({ connectionString: require('../shared/round-index-refresh.cjs').databaseUrl(), application_name: 'popty:seed-text-grant' })
  await client.connect()
  return client
}

/**
 * Land the named reader's take on a text-granted seed slot. Never throws: returns
 * { applied, reason?, code?, readback? }. The take itself is already stored and filed by the caller.
 */
async function applySeedTextGrant({ db, recordist, seedId, role, grant, oldClipId, audioId, connect = defaultConnect, logger = console }) {
  const tag = `[SeedTextGrant] ${recordist.voiceId} seed ${seedId} ${role}`
  const refuse = (code, reason) => {
    logger.error(`${tag}: NOT applied (${code}) — ${reason}. Take ${audioId} is kept, filed and unlinked; seed unchanged.`)
    return { applied: false, code, reason }
  }
  try {
    const col = `${role}_audio_id`
    const { data: seed, error } = await db.from('course_seeds')
      .select('id, course_code, seed_number, target_text, target1_audio_id, target2_audio_id').eq('id', seedId).maybeSingle()
    if (error) throw new Error(`seed read: ${error.message}`)
    if (!seed) return refuse('NO_SEED', 'the seed is gone')
    if (!seedTextGrantApplies(grant, seed, role, oldClipId)) return refuse('STALE', `seed text or ${col} moved since the grant (expected ${JSON.stringify(grant.expectText)} on ${oldClipId})`)
    const courseCode = seed.course_code
    const n = seed.seed_number

    // THE NEW SENTENCE MUST TILE (methodology rail): its own LEGOs plus every earlier seed's.
    const { data: own, error: oErr } = await db.from('course_legos').select('lego_id, target_text, type, components')
      .eq('course_code', courseCode).eq('seed_number', n).order('lego_index')
    if (oErr) throw new Error(`LEGO read: ${oErr.message}`)
    const { data: earlier, error: eErr } = await db.from('course_legos').select('target_text')
      .eq('course_code', courseCode).lt('seed_number', n).range(0, 9999)
    if (eErr) throw new Error(`earlier LEGO read: ${eErr.message}`)
    const legos = (own || []).map((l) => ({ target: l.target_text, type: l.type,
      components: (Array.isArray(l.components) ? l.components : []).map((c) => ({ target: c && (c.target ?? c.target_text) })).filter((c) => c.target) }))
    const tiling = checkTiling(grant.newText, legos, courseCode, (earlier || []).map((l) => l.target_text), { seedNumber: n })
    if (!tiling.valid) return refuse('TILING', tiling.message)

    const { data: clips, error: cErr } = await db.from('course_audio').select('id, course_code, voice_id, text, rerecord_wanted').in('id', [oldClipId, audioId])
    if (cErr) throw new Error(`clip read: ${cErr.message}`)
    const oldClip = (clips || []).find((c) => c.id === oldClipId)
    const newClip = (clips || []).find((c) => c.id === audioId)
    if (!newClip) return refuse('NO_TAKE', 'the filed take has no course_audio row')

    // Archive the old clip only where NO other seed/LEGO slot still plays it (as retireRequeueGrants).
    let stillHeld = false
    for (const table of ['course_seeds', 'course_legos']) {
      for (const c of TARGET_ROLES.map((r) => `${r}_audio_id`)) {
        const { data, error: hErr } = await db.from(table).select('id').eq(c, oldClipId).limit(3)
        if (hErr) throw new Error(`${table}.${c} read: ${hErr.message}`)
        if ((data || []).some((r) => !(table === 'course_seeds' && r.id === seed.id && c === col))) stillHeld = true
      }
    }

    const ops = [
      // Text FIRST (its trigger re-derives the links from OLD.*), guarded by the old words and the old clip.
      { op: 'seed.update', seed_number: n, set: { target_text: grant.newText }, expect: { target_text: seed.target_text, [col]: oldClipId } },
      // Then the new take into the slot. checkLink refuses it unless the clip speaks the new words.
      { op: 'audio.link', target: 'seed', seed_number: n, slot: role, audio_id: audioId },
    ]
    if (newClip.course_code === courseCode && String(newClip.text || '').trim() !== grant.newText) {
      ops.push({ op: 'audio.update', audio_id: audioId, set: { text: grant.newText } })
    }
    const retireInTx = !!oldClip && oldClip.course_code === courseCode
    if (retireInTx) {
      ops.push({ op: 'audio.update', audio_id: oldClipId, expect: { voice_id: oldClip.voice_id },
        set: { rerecord_wanted: null, ...(stillHeld ? {} : { voice_id: `human_archived-${String(oldClipId).slice(0, 8)}-${oldClip.voice_id}` }) } })
    }
    const plans = () => courseEditOps.planOps(ops, courseCode)
    const identity = serviceIdentity(`booth:${recordist.voiceId}:seed-text-grant`)

    // DRY RUN: the trigger fires on every target slot. Another slot that would lose its clip = refuse.
    const dry = await courseEditOps.runPlans({ connect, courseCode, plans: plans(), apply: false })
    const after = (dry.results.find((r) => r.op === 'seed.update') || {}).after || {}
    const lost = TARGET_ROLES.filter((r) => r !== role && seed[`${r}_audio_id`] && !after[`${r}_audio_id`])
    if (lost.length) return refuse('OTHER_SLOT_SILENCED', `the new words would null ${lost.join(', ')} (its clip says the old words); that reader must record it too`)

    const out = await courseEditOps.runPlans({
      connect, courseCode, plans: plans(), apply: true,
      eventId: () => recordContentEdit(db, {
        identity, courseCode, operation: 'update',
        surface: 'recordist booth take -> seed text grant (cs #461: words and take change together)',
        scope: { seed_numbers: [n], rows: ops.length },
        detail: { grant_by: grant.by, role, old_text: seed.target_text, new_text: grant.newText, old_clip: oldClipId, new_clip: audioId, archived_old: retireInTx && !stillHeld },
      }),
    })
    if (!out.applied) return refuse('NOT_COMMITTED', 'the transaction did not commit')

    if (!retireInTx && oldClip) {
      // The old clip is another course's row: the course-scoped edit engine cannot reach it. Clear the
      // grant here (it was for this seed only, now moved); never archive a clip filed under another course.
      const { error: rErr } = await db.from('course_audio').update({ rerecord_wanted: null }).eq('id', oldClipId)
      if (rErr) logger.error(`${tag}: grant on ${oldClipId} not cleared (${rErr.message}); harmless — it no longer matches the seed`)
    }
    try { await require('../shared/course-version.cjs').bumpCourseVersion(db, courseCode, 'patch') } catch (e) { logger.warn(`${tag}: content_version bump failed: ${e.message}`) }
    try { require('./recordist-queue.cjs').afterCourseContentEdit() } catch (e) { logger.warn(`${tag}: queue cache not dropped: ${e.message}`) }

    const { data: rb } = await db.from('course_seeds').select('target_text, target1_audio_id, target2_audio_id').eq('id', seed.id).maybeSingle()
    const ok = !!rb && String(rb.target_text).trim() === grant.newText && rb[col] === audioId
    logger[ok ? 'log' : 'error'](`${tag}: ${ok ? 'applied' : 'APPLIED BUT READBACK DIFFERS'} — "${seed.target_text}" -> "${grant.newText}", ${col} ${oldClipId} -> ${audioId}, old clip ${retireInTx && !stillHeld ? 'archived' : 'kept'} (grant by ${grant.by})`)
    return { applied: true, readback: rb, readbackOk: ok }
  } catch (err) {
    return refuse(err.code || 'ERROR', err.message)
  }
}

module.exports = { seedTextGrant, seedTextGrantApplies, applySeedTextGrant }
