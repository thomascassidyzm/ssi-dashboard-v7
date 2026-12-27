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

const MARKER = ' <break time="1ms"/>'
const MAX = 100
const SLOT_TABLES = [
  { table: 'course_seeds', cols: 'id, seed_number', link: (r) => ({ seedNumber: r.seed_number }) },
  { table: 'course_legos', cols: 'id, lego_id', link: (r) => ({ legoId: r.lego_id }) },
  { table: 'course_practice_phrases', cols: 'id', link: (r) => ({ phraseId: r.id }) },
]
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data }

/** Classify and repair one clip's bytes. { verdict, bytes? }: bytes only when the repaired file itself reads clean. */
function mend (source, text, encode) {
  const x = L.decode(source), c = L.classify(x, text)
  if (c.verdict !== 'click') return { verdict: c.verdict }
  const bytes = encode(L.wav(L.repair(x, c.burst.cutSample)))
  const after = L.classify(L.decode(bytes), text).verdict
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
/** A library index entry that named the old object names the new one, so reuse never hands the click back. */
const reindex = async (db, fromKey, toKey) => must(await db.from('clip_index').update({ s3_key: toKey }).eq('s3_key', fromKey).select('s3_key'))

async function move (db, courseCode, links, recordEdit) {
  let linked = 0
  const refused = []
  for (let i = 0; i < links.length; i += 500) {
    const res = await linkClips({ db, courseCode, links: links.slice(i, i + 500), recordEdit })
    if (!res.results) throw new Error(`${res.code}: ${res.error}`)
    linked += res.linked
    refused.push(...res.results.filter((r) => !r.ok))
  }
  return { linked, refused }
}

/**
 * @param deps db (supabase-js), put(key, bytes), encode(wav) → mp3, fetchServed(clip) → Buffer, recordEdit?
 * @returns { verdicts:{id:verdict}, swaps:[{oldId,newId,text,veracity,role,oldKey,key,cutMs,peakDb}], linked, refused }
 */
async function repairClickTails ({ courseCode, audioIds, dryRun = true }, deps) {
  const { db } = deps
  const ids = [...new Set(audioIds)]
  if (!ids.length || ids.length > MAX) throw new Error(`send 1 to ${MAX} audioIds`)
  const rows = must(await db.from('course_audio').select('*').in('id', ids).eq('course_code', courseCode))
  const slots = await slotsOf(db, courseCode, ids)
  const verdicts = {}, swaps = [], links = []
  for (let i = 0; i < ids.length; i += 8) {
    const fetched = await Promise.all(ids.slice(i, i + 8).map(async (id) => {
      const src = rows.find((r) => r.id === id)
      if (!src || src.origin === 'human' || !/^target[12]$/.test(src.role) || !slots.get(id).length) { verdicts[id] = 'not-eligible'; return null }
      try { return { src, bytes: await deps.fetchServed(src) } } catch (e) { verdicts[id] = `not-fetched: ${e.message}`; return null }
    }))
    for (const f of fetched) {
      if (!f) continue
      const { src } = f
      const m = mend(f.bytes, src.text, deps.encode)
      verdicts[src.id] = m.verdict
      if (!m.bytes || dryRun) continue
      const newId = crypto.randomUUID(), key = `mastered/${newId.toUpperCase()}.mp3`
      await deps.put(key, m.bytes)
      await relabel(db, src.id, src.text + MARKER, false)
      const { id, text_normalized, text_stripped, created_at, updated_at, ...copy } = src
      const { error } = await db.from('course_audio').insert({ ...copy, id: newId, clip_id: null, s3_key: key, file_size_bytes: m.bytes.length, audio_revision: 1, veracity_pass: null,
        spliced_from: { source_id: src.id, op: 'click-tail-fade-8ms', cut_ms: m.cutMs, job: '#673' } })
      if (error) { await relabel(db, src.id, src.text, src.veracity_pass); verdicts[src.id] = `not-stored: ${error.message}`; continue }
      await reindex(db, src.s3_key, key)
      swaps.push({ oldId: src.id, newId, text: src.text, veracity: src.veracity_pass, role: src.role, oldKey: src.s3_key, key, cutMs: m.cutMs, peakDb: m.peakDb })
      for (const k of slots.get(src.id)) links.push({ ...k, audioId: newId, replace: true, expectCurrent: src.id })
    }
  }
  const moved = links.length ? await move(db, courseCode, links, deps.recordEdit) : { linked: 0, refused: [] }
  return { dryRun, verdicts, swaps, ...moved }
}

/** Put the originals back: their words, their slots. The repaired rows stay, relabelled. */
async function undoClickTails ({ courseCode, swaps }, deps) {
  const { db } = deps
  if (!swaps.length || swaps.length > MAX) throw new Error(`send 1 to ${MAX} swaps`)
  const slots = await slotsOf(db, courseCode, swaps.map((s) => s.newId))
  const links = []
  for (const s of swaps) {
    await relabel(db, s.newId, s.text + MARKER, false)
    await relabel(db, s.oldId, s.text, s.veracity)
    await reindex(db, s.key, s.oldKey)
    for (const k of slots.get(s.newId)) links.push({ ...k, audioId: s.oldId, replace: true, expectCurrent: s.newId })
  }
  return links.length ? move(db, courseCode, links, deps.recordEdit) : { linked: 0, refused: [] }
}

module.exports = { repairClickTails, undoClickTails, mend, MARKER, MAX }
