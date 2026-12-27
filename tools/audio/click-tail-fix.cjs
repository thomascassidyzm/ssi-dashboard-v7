#!/usr/bin/env node
/**
 * Repair the click at the end of target clips (cs #673). @db-live-write: Tom asked for the French LEGO, phrase and seed clips that click to be repaired.
 *
 * A repaired clip is a NEW course_audio row and a NEW object; the original object is never touched. The unique key is
 * (course, text, language, role, voice), so the ORIGINAL ROW is relabelled with MARKER (and veracity_pass=false, so the
 * library never hands the clicking take back) and the new row takes its words. The ledger holds what undo needs.
 *
 *   node tools/audio/click-tail-fix.cjs --course C --in list.jsonl --ledger L.jsonl [--role target2] [--limit N] [--dry-run]
 *   node tools/audio/click-tail-fix.cjs --course C --ledger L.jsonl --undo [--dry-run]
 * list.jsonl is click-tail-list.cjs's output. Verdict 'held' is written to the ledger for a person and left alone.
 */
'use strict'
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const L = require('./click-tail-lib.cjs')

const MARKER = ' <break time="1ms"/>'
const BATCH = 100
const SLOT_TABLES = [
  { table: 'course_seeds', cols: 'id, seed_number', link: (r) => ({ seedNumber: r.seed_number }) },
  { table: 'course_legos', cols: 'id, lego_id', link: (r) => ({ legoId: r.lego_id }) },
  { table: 'course_practice_phrases', cols: 'id', link: (r) => ({ phraseId: r.id }) },
]
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n))
const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : [])

/** The listed clips still to do: one per audio id, this role, not already swapped in the ledger. */
function pending(list, ledger, role) {
  const done = new Set()
  for (const l of ledger) { if (l.kind === 'swap' || l.kind === 'held') done.add(l.oldId); if (l.kind === 'undo') done.delete(l.oldId) }
  const seen = new Map()
  for (const r of list) if ((!role || r.role === role) && !done.has(r.audio_id) && !seen.has(r.audio_id)) seen.set(r.audio_id, r)
  return [...seen.values()]
}

/** Classify and repair one clip's bytes. { verdict, bytes? } — bytes only when the repaired file itself reads clean. */
function mend(source, text, encode) {
  const x = L.decode(source), c = L.classify(x, text)
  if (c.verdict !== 'click') return { verdict: c.verdict }
  const bytes = encode(L.wav(L.repair(x, c.burst.cutSample)))
  const after = L.classify(L.decode(bytes), text).verdict
  return after === 'clean' ? { verdict: 'click', bytes, cutMs: Math.round(c.burst.cutSample / 48), peakDb: Math.round(c.burst.peakDb) } : { verdict: 'still-clicks' }
}

async function main (argv) {
  const opt = (f, d) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : d }, has = (f) => argv.includes(f)
  const course = opt('--course'), ledgerFile = opt('--ledger'), dryRun = has('--dry-run'), role = opt('--role')
  if (!course || !ledgerFile || (!has('--undo') && !opt('--in'))) throw new Error('use --course C --ledger L.jsonl (--in list.jsonl | --undo)')
  if (!process.env.SUPABASE_URL) for (const p of ['/home/tomcassidy/ssi-dashboard-v7-clean/.env', '/home/tomcassidy/SSi/ssi-dashboard-v7-clean-prod/.env']) require('dotenv').config({ path: p, quiet: true })
  const { createClient } = require('@supabase/supabase-js')
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const { linkClips } = require('../../services/shared/link-clip.cjs')
  const { serviceIdentity } = require('../../services/shared/editor-identity.cjs')
  const { recordContentEdit } = require('../../services/shared/content-edit-log.cjs')
  const identity = serviceIdentity('click-tail-fix-673')
  const recordEdit = (e) => recordContentEdit(db, { identity, courseCode: course, surface: 'tools:audio/click-tail-fix', operation: 'update', scope: e.scope, detail: { ...e.detail, job: '#673' } })
  const log = (line) => { if (!dryRun) fs.appendFileSync(ledgerFile, JSON.stringify(line) + '\n') }
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data }

  /** Every slot of the course holding one of these target clips, as linkClips links keyed by the old id. */
  async function slotsOf (ids) {
    const out = new Map(ids.map((id) => [id, []]))
    for (const t of SLOT_TABLES) for (const r of ['target1', 'target2']) {
      const col = `${r}_audio_id`
      for (let from = 0; ; from += 1000) { // PostgREST answers at most 1000 rows
        const rows = must(await db.from(t.table).select(`${t.cols}, ${col}`).eq('course_code', course).in(col, ids).order('id').range(from, from + 999))
        for (const row of rows) out.get(row[col]).push({ ...t.link(row), role: r })
        if (rows.length < 1000) break
      }
    }
    return out
  }
  const relabel = async (id, text, veracity) => must(await db.from('course_audio').update({ text, veracity_pass: veracity }).eq('id', id).select('id'))
  async function move (links) {
    for (const some of chunk(links, 500)) {
      const res = await linkClips({ db, courseCode: course, links: some, dryRun, recordEdit })
      const bad = (res.results || []).filter((r) => !r.ok)
      for (const r of bad) { console.log('REFUSED', r.slot, r.role, r.code, r.error); log({ kind: 'refused', slot: r.slot, role: r.role, code: r.code, audioId: r.audioId }) }
      if (!res.results) throw new Error(`${res.code}: ${res.error}`)
      console.log(`linked ${res.linked}, refused ${bad.length}, content_version ${res.contentVersion}`)
    }
  }

  if (has('--undo')) {
    const lines = readJsonl(ledgerFile), undone = new Set(lines.filter((l) => l.kind === 'undo').map((l) => l.newId))
    const swaps = lines.filter((l) => l.kind === 'swap' && !undone.has(l.newId))
    console.log(`${dryRun ? 'would undo' : 'undoing'} ${swaps.length} clips`)
    if (dryRun) return
    for (const some of chunk(swaps, BATCH)) {
      const slots = await slotsOf(some.map((s) => s.newId)), links = []
      for (const s of some) {
        await relabel(s.newId, s.text + MARKER, false); await relabel(s.oldId, s.text, s.veracity)
        for (const k of slots.get(s.newId)) links.push({ ...k, audioId: s.oldId, replace: true, expectCurrent: s.newId })
      }
      await move(links)
      for (const s of some) log({ kind: 'undo', oldId: s.oldId, newId: s.newId })
    }
    return
  }

  const { PutObjectCommand, S3Client } = require('@aws-sdk/client-s3')
  const { wrapAudioClient } = require('../../services/shared/audio-store.cjs')
  const { AUDIO_CACHE_CONTROL } = require('../../services/shared/audio-cache-control.cjs')
  const clipIndex = require('../../services/shared/clip-index.cjs')
  const { lameMp3 } = require('../../services/shared/ingest-cut.cjs')
  const s3 = wrapAudioClient(new S3Client({ region: process.env.AWS_REGION || 'eu-west-1' }))
  const todo = pending(readJsonl(opt('--in')), readJsonl(ledgerFile), role).slice(0, Number(opt('--limit', 1e9)))
  const tally = {}
  console.log(`${todo.length} clips to check`)
  for (const some of chunk(todo, BATCH)) {
    const rows = new Map(must(await db.from('course_audio').select('*').in('id', some.map((s) => s.audio_id))).map((r) => [r.id, r]))
    const slots = await slotsOf(some.map((s) => s.audio_id)), links = []
    for (const group of chunk(some, 8)) {
      const fetched = await Promise.all(group.map(async (item) => {
        const src = rows.get(item.audio_id)
        if (!src || src.origin === 'human' || !slots.get(item.audio_id).length) return null
        const ref = Number(src.audio_revision) > 1 ? `${src.id}.v${src.audio_revision}` : src.id
        try {
          const res = await fetch(`https://saysomethingin.app/api/audio/${ref}`, { headers: { 'User-Agent': 'popty click-tail-fix' }, signal: AbortSignal.timeout(30000) })
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          return { src, item, bytes: Buffer.from(await res.arrayBuffer()) }
        } catch (e) { console.log('NOT FETCHED', ref, e.message); tally.unfetched = (tally.unfetched || 0) + 1; return null }
      }))
      for (const f of fetched) {
        if (!f) continue
        const { src, item } = f
        const m = mend(f.bytes, item.target_text, (wav) => lameMp3(wav, { bitrate: 96, channels: 1 }))
        tally[m.verdict] = (tally[m.verdict] || 0) + 1
        if (m.verdict === 'held') log({ kind: 'held', oldId: src.id, text: src.text, role: src.role })
        if (!m.bytes || dryRun) continue
        const newId = crypto.randomUUID(), key = `mastered/${newId.toUpperCase()}.mp3`
        await s3.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET || 'ssi-audio-stage', Key: key, Body: m.bytes, ContentType: 'audio/mpeg', CacheControl: AUDIO_CACHE_CONTROL }))
        log({ kind: 'render', oldId: src.id, newId, key, text: src.text, veracity: src.veracity_pass, role: src.role, cutMs: m.cutMs, peakDb: m.peakDb })
        await relabel(src.id, src.text + MARKER, false)
        const { id, text_normalized, created_at, updated_at, ...copy } = src
        const { error } = await db.from('course_audio').insert({ ...copy, id: newId, s3_key: key, file_size_bytes: m.bytes.length, audio_revision: 1, veracity_pass: null,
          spliced_from: { source_id: src.id, op: 'click-tail-fade-8ms', cut_ms: m.cutMs, job: '#673' } })
        if (error) { await relabel(src.id, src.text, src.veracity_pass); console.log('NOT STORED', src.id, error.message); tally.unstored = (tally.unstored || 0) + 1; continue }
        await clipIndex.writeThrough(db, [{ id: newId, course_code: course, text: src.text, language: src.language, voice_id: src.voice_id, s3_key: key, origin: src.origin }], 'click-tail-fix', console)
        log({ kind: 'swap', oldId: src.id, newId, text: src.text, veracity: src.veracity_pass, role: src.role, slots: slots.get(src.id) })
        for (const k of slots.get(src.id)) links.push({ ...k, audioId: newId, replace: true, expectCurrent: src.id })
      }
    }
    if (links.length) await move(links)
    console.log(JSON.stringify(tally))
  }
  console.log(`${dryRun ? 'dry run: ' : ''}done`, JSON.stringify(tally))
}
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e); process.exit(1) })
module.exports = { pending, mend, MARKER }
