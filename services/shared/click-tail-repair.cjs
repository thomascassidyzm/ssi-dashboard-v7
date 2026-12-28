/**
 * Repair the click at the end of target clips (cs #673). Served by POST /api/production/:courseCode/click-tail-repair,
 * because course_audio is written by Popty only; tools/audio/click-tail-fix.cjs is the client.
 *
 * A repaired clip is a NEW course_audio row and a NEW object; the original object is never touched. The unique key is
 * (course, text, language, role, voice), so the ORIGINAL ROW is relabelled with MARKER (and veracity_pass=false, so the
 * library never hands the clicking take back) and the new row takes its words. Each swap returned is what undo needs.
 */
'use strict'
const crypto = require('crypto')
const L = require('../../tools/audio/click-tail-lib.cjs')
const { linkClips } = require('./link-clip.cjs')
const { clipLanguageKey, clipTextKey, COURSE_LANGUAGE_FIELDS } = require('./clip-index.cjs')
const { tryCanonicalVoiceId } = require('./clip-identity.cjs')

const MARKER = ' <break time="1ms"/>'
const MAX = 100
const SLOT_TABLES = [
  { table: 'course_seeds', cols: 'id, seed_number', link: (r) => ({ seedNumber: r.seed_number }) },
  { table: 'course_legos', cols: 'id, lego_id', link: (r) => ({ legoId: r.lego_id }) },
  { table: 'course_practice_phrases', cols: 'id', link: (r) => ({ phraseId: r.id }) },
]
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data }

/** Classify and repair one clip's bytes. { verdict, bytes? }: bytes only when the repaired file itself reads clean. */
function mend (source, text, encode, lang, includeHeld, heard) {
  const x = L.decode(source), c = L.classify(x, text, lang)
  // includeHeld: clips a listener has approved although the word ends in a sound that bursts (Tom, 27 Dec, German).
  // heard: a listener heard a click the rule misses, so the last burst is faded anyway.
  if (c.verdict !== 'click' && !(includeHeld && c.verdict === 'held') && !(heard && c.burst)) return { verdict: c.verdict }
  const bytes = encode(L.wav(L.repair(x, c.burst.cutSample)))
  const after = L.classify(L.decode(bytes), text, lang).verdict
  return after === 'clean' ? { verdict: 'click', bytes, cutMs: Math.round(c.burst.cutSample / 48), peakDb: Math.round(c.burst.peakDb) } : { verdict: 'still-clicks' }
}

/** Every slot of the course holding one of these target clips, as linkClips links keyed by the clip id. */
async function slotsOf (db, course, ids) {
  const out = new Map(ids.map((id) => [id, []]))
  for (const t of SLOT_TABLES) for (const role of ['target1', 'target2']) {
    const col = `${role}_audio_id`
    for (let from = 0; ; from += 1000) { // PostgREST answers at most 1000 rows
      const rows = must(await db.from(t.table).select(`${t.cols}, ${col}`).eq('course_code', course).in(col, ids).order('id').range(from, from + 999))
      for (const row of rows) out.get(row[col]).push({ ...t.link(row), role })
      if (rows.length < 1000) break
    }
  }
  return out
}

const relabel = async (db, id, text, veracity) => must(await db.from('course_audio').update({ text, veracity_pass: veracity }).eq('id', id).select('id'))
/** A library index entry that named the old row names the new one, so reuse never hands the click back. */
const reindex = async (db, fromId, toId) => must(await db.from('clip_index').update({ audio_id: toId }).eq('audio_id', fromId).select('audio_id'))

/**
 * The slot keeps the voice it already plays: these links swap a clip for a faded copy of itself (or put it back), and a course
 * whose cast has since moved to another voice would otherwise refuse every one. `voices` holds the replaced clips' voices.
 */
// Old rows say 'leo' and the database stores a new copy of them as 'xai_leo' (the one-clip proof, 27 Dec). Only the pairs
// named here are one voice; every other name is compared as written.
const VOICE_ALIASES = { leo: 'xai_leo', ara: 'xai_ara', eve: 'xai_eve', gfzdpspr5fdp: 'xai_gfzdpspr5fdp', bedd6226: 'xai_bedd6226' }
const canon = (v) => (Object.hasOwn(VOICE_ALIASES, v) ? VOICE_ALIASES[v] : v)
const sameVoice = (voices) => {
  const held = new Set([...voices].map(canon))
  return async (_db, _course, _role, clip) => (held.has(canon(clip.voice_id)) ? { ok: true } : { ok: false, message: 'not the voice of the clip it replaces' })
}

/** Clips a listener judged clean although the rule flags them. Never repaired, whatever list names them. */
const EXCLUDED = new Set(['d68ecd85-59ed-478d-81b1-b5e2a788de66']) // Tom, 27 Dec, German page 1b232327 clip 15

/** Clips a listener heard click although the rule passes them. */
const HEARD = new Set(['0b9b1c66-3d54-4ec8-8b8b-3cd87d59a00f']) // Tom, 27 Dec, repeat page b4e4e855 clip 16 (attack alone failed)

/** What is stored for each clip asked for, as it stands after the call: its row, its slots, and the clip the library index
 *  names for its words (looked up without any repair marker, which the index never carries). */
async function detailsOf (db, courseCode, ids) {
  const rows = must(await db.from('course_audio').select('id, text, language, voice_id, veracity_pass, audio_revision, duration_ms, s3_key').in('id', ids).eq('course_code', courseCode))
  const course = must(await db.from('courses').select(COURSE_LANGUAGE_FIELDS).eq('course_code', courseCode))[0]
  const slots = await slotsOf(db, courseCode, ids)
  const out = []
  for (const { language, ...row } of rows) {
    const named = must(await db.from('clip_index').select('audio_id').eq('language', clipLanguageKey(language, course))
      .eq('text_key', clipTextKey(row.text.replace(/ <break time="1ms"[^>]*>/g, ''))).eq('voice_id', tryCanonicalVoiceId(row.voice_id)))
    out.push({ ...row, indexNames: named[0]?.audio_id ?? null, slots: slots.get(row.id) })
  }
  return out
}

async function move (db, courseCode, links, recordEdit, voices) {
  let linked = 0
  const refused = []
  for (let i = 0; i < links.length; i += 500) {
    const res = await linkClips({ db, courseCode, links: links.slice(i, i + 500), recordEdit, checkVoice: sameVoice(voices) })
    if (!res.results) throw new Error(`${res.code}: ${res.error}`)
    linked += res.linked
    refused.push(...res.results.filter((r) => !r.ok))
  }
  return { linked, refused }
}

/** Give a swap's original its words and verification back. The repaired row stays, under its own label: the plain MARKER
 *  must stay free, or this clip could never be repaired again. */
async function putBack (db, s) {
  await relabel(db, s.newId, `${s.text} <break time="1ms" undone="${s.newId}"/>`, false)
  await relabel(db, s.oldId, s.text, s.veracity)
  await reindex(db, s.newId, s.oldId)
}

/**
 * @param deps db (supabase-js), put(key, bytes), encode(wav) → mp3, fetchServed(clip) → Buffer, recordEdit?
 * @returns { verdicts:{id:verdict}, swaps:[{oldId,newId,text,veracity,role,key,cutMs,peakDb}], linked, refused }
 */
async function repairClickTails ({ courseCode, audioIds, dryRun = true, includeHeld = false }, deps) {
  const { db } = deps
  const ids = [...new Set(audioIds)]
  if (!ids.length || ids.length > MAX) throw new Error(`send 1 to ${MAX} audioIds`)
  const rows = must(await db.from('course_audio').select('*').in('id', ids).eq('course_code', courseCode))
  const slots = await slotsOf(db, courseCode, ids)
  const verdicts = {}, swaps = [], links = []
  const stored = (src, row, extra) => {
    swaps.push({ oldId: src.id, newId: row.id, text: row.text, veracity: row.spliced_from.source_veracity ?? null, role: src.role, ...extra })
    for (const k of slots.get(src.id)) links.push({ ...k, audioId: row.id, replace: true, expectCurrent: src.id })
    verdicts[src.id] = 'click'
  }
  // A call that stopped part-way left a repaired row holding the words and no slot moved: finish it, never make a second.
  const half = new Set()
  if (!dryRun) {
    const prior = must(await db.from('course_audio').select('id, text, spliced_from').eq('course_code', courseCode).in('spliced_from->>source_id', ids))
    for (const row of prior) {
      const src = rows.find((r) => r.id === row.spliced_from.source_id)
      if (!src || EXCLUDED.has(src.id) || row.spliced_from.job !== '#673' || row.text.includes('<break time="1ms"')) continue
      await reindex(db, src.id, row.id)
      stored(src, row, { resumed: true })
      half.add(src.id)
    }
  }
  // A slot still on a clip whose words carry the marker: a call stopped between relabelling it and storing the repaired row.
  // Repairing it again would store the marker inside the new clip's words, so it is refused.
  const marked = []
  for (let i = 0; i < ids.length; i += 8) {
    const fetched = await Promise.all(ids.slice(i, i + 8).map(async (id) => {
      if (half.has(id)) return null
      if (EXCLUDED.has(id)) { verdicts[id] = 'excluded'; return null }
      const src = rows.find((r) => r.id === id)
      if (!src || src.origin === 'human' || !/^target[12]$/.test(src.role) || !slots.get(id).length) { verdicts[id] = 'not-eligible'; return null }
      if (src.text.includes('<break time="1ms"')) {
        const k = slots.get(id)[0]
        verdicts[id] = 'marked'
        marked.push({ ok: false, audioId: id, slot: k.phraseId || k.legoId || k.seedNumber, role: k.role, code: 'MARKED_TEXT',
          error: 'its words still carry the repair marker: an earlier repair stopped part-way. If a row with spliced_from.source_id = this id exists, a real (not dry) run finishes it; if none does, restore this row\'s words and verification first' })
        return null
      }
      try { return { src, bytes: await deps.fetchServed(src) } } catch (e) { verdicts[id] = `not-fetched: ${e.message}`; return null }
    }))
    for (const f of fetched) {
      if (!f) continue
      const { src } = f
      const m = mend(f.bytes, src.text, deps.encode, src.language, includeHeld, HEARD.has(src.id))
      verdicts[src.id] = m.verdict
      if (!m.bytes || dryRun) continue
      const newId = crypto.randomUUID(), key = `mastered/${newId.toUpperCase()}.mp3`
      await deps.put(key, m.bytes)
      await relabel(db, src.id, src.text + MARKER, false)
      const { id, text_normalized, text_stripped, created_at, updated_at, ...copy } = src
      const { error } = await db.from('course_audio').insert({ ...copy, id: newId, clip_id: null, s3_key: key, file_size_bytes: m.bytes.length, audio_revision: 1, veracity_pass: null,
        spliced_from: { source_id: src.id, op: 'click-tail-fade-8ms', cut_ms: m.cutMs, job: '#673', source_veracity: src.veracity_pass } })
      if (error) { await relabel(db, src.id, src.text, src.veracity_pass); verdicts[src.id] = `not-stored: ${error.message}`; continue }
      await reindex(db, src.id, newId)
      stored(src, { id: newId, text: src.text, spliced_from: { source_veracity: src.veracity_pass } }, { cutMs: m.cutMs, peakDb: m.peakDb, key })
    }
  }
  let moved = { linked: 0, refused: [] }
  if (links.length) {
    // A link call that dies may have moved some slots: count every one as refused, so each clip is put back below.
    try { moved = await move(db, courseCode, links, deps.recordEdit, new Set(rows.map((r) => r.voice_id))) } catch (e) { moved.refused = links.map((l) => ({ ...l, code: `LINK_FAILED ${e.message}` })) }
  }
  // A clip any of whose slots refused is put back whole, in this call, by the undo path, and is not reported as a swap.
  let linked = moved.linked
  const kept = [], refused = [...marked]
  for (const s of swaps) {
    const no = moved.refused.filter((r) => r.audioId === s.newId)
    if (!no.length) { kept.push(s); continue }
    refused.push(...no.map((r) => ({ ...r, oldId: s.oldId })))
    let failed = null
    try {
      const undone = await undoClickTails({ courseCode, swaps: [s] }, deps)
      linked = Math.max(0, linked - undone.linked)
      if (undone.refused.length) failed = undone.refused.map((r) => `${r.slot} ${r.role} ${r.code}`).join(', ')
    } catch (e) { failed = e.message }
    if (!failed) { verdicts[s.oldId] = 'put-back'; continue }
    // The swap line stays, so --undo can still reach it.
    kept.push(s)
    verdicts[s.oldId] = 'put-back-failed'
    refused.push({ ok: false, audioId: s.newId, oldId: s.oldId, slot: no[0].slot, role: no[0].role, code: 'PUT_BACK_FAILED', error: `old ${s.oldId}, new ${s.newId}: ${failed}` })
  }
  let tail
  try { tail = { stored: await detailsOf(db, courseCode, ids) } } catch (e) { tail = { storedError: e.message } }
  return { dryRun, verdicts, swaps: kept, linked, refused, ...tail }
}

/** Put the originals back: their words, their slots. The repaired rows stay, relabelled. */
async function undoClickTails ({ courseCode, swaps }, deps) {
  const { db } = deps
  if (!swaps.length || swaps.length > MAX) throw new Error(`send 1 to ${MAX} swaps`)
  const slots = await slotsOf(db, courseCode, swaps.map((s) => s.newId))
  const originals = must(await db.from('course_audio').select('voice_id').in('id', swaps.map((s) => s.oldId)).eq('course_code', courseCode))
  const links = []
  for (const s of swaps) {
    await putBack(db, s)
    for (const k of slots.get(s.newId)) links.push({ ...k, audioId: s.oldId, replace: true, expectCurrent: s.newId })
  }
  return links.length ? move(db, courseCode, links, deps.recordEdit, new Set(originals.map((r) => r.voice_id))) : { linked: 0, refused: [] }
}

/** Put slots back on the clips a re-record took them off (tools/audio/click-tail-rerecord.cjs --undo): the old voice is allowed. */
async function restoreLinks ({ courseCode, links }, deps) {
  const { db } = deps
  if (!links.length || links.length > MAX) throw new Error(`send 1 to ${MAX} links`)
  const originals = must(await db.from('course_audio').select('voice_id').in('id', links.map((l) => l.audioId)).eq('course_code', courseCode))
  return move(db, courseCode, links, deps.recordEdit, new Set(originals.map((r) => r.voice_id)))
}

module.exports = { repairClickTails, undoClickTails, restoreLinks, mend, MARKER, MAX }
