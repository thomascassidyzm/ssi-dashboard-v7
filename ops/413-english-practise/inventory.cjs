'use strict'
// Offline analysis of saved GET /api/production/:courseCode/seeds responses.
// No network, database, rendering or selection. Matching rows are NOT faulty clips.
const fs = require('node:fs')
const FORMS = ['practise', 'practises', 'practised', 'practising', 'practice', 'practices', 'practiced', 'practicing']
const words = text => String(text || '').match(/(?<![\p{L}\p{N}])practi(?:se[sd]?|sing|ce[sd]?|cing)(?![\p{L}\p{N}])/giu) || []

function inventory(course, body) {
  if (body.courseCode !== course || !Array.isArray(body.seeds) || body.count !== body.seeds.length) {
    throw Error(`${course}: incomplete or unexpected seeds response`)
  }
  const slots = [], seen = new Set()
  const scanned = { seed: 0, lego: 0, phrase: 0 }
  function add(kind, row, ref) {
    if (!row.id) throw Error(`${course}: ${kind} without row ID`)
    const key = `${kind}:${row.id}`
    if (seen.has(key)) throw Error(`${course}: duplicate slot ${key}`)
    seen.add(key)
    scanned[kind]++
    const hits = words(row.known_text).map(w => w.toLowerCase())
    if (!hits.length) return
    slots.push({ kind, rowId: row.id, ref, text: row.known_text, audioId: row.known_audio_id || null,
      presentationAudioId: row.presentation_audio_id || null, forms: hits,
      version: row.version ?? null, updatedAt: row.updated_at || null, status: row.status || null })
  }
  for (const seed of body.seeds) {
    add('seed', seed, seed.seed_id || `S${String(seed.seed_number).padStart(4, '0')}`)
    if (!Array.isArray(seed.legos)) throw Error(`${course}: missing LEGO collection`)
    for (const lego of seed.legos) {
      add('lego', lego, lego.lego_id)
      if (!Array.isArray(lego.basket_phrases)) throw Error(`${course}: missing phrase collection`)
      for (const phrase of lego.basket_phrases) add('phrase', phrase, phrase.id)
    }
  }
  function summary(rows) {
    return { slots: rows.length, linkedIds: new Set(rows.map(s => s.audioId).filter(Boolean)).size,
      silentSlots: rows.filter(s => !s.audioId).length }
  }
  return { course, scanned, allSpellings: summary(slots),
    britishVerbSpellings: summary(slots.filter(s => s.forms.some(w => /^practis/.test(w)))),
    forms: Object.fromEntries(FORMS.map(form => [form, {
      ...summary(slots.filter(s => s.forms.includes(form))),
      occurrences: slots.reduce((n, s) => n + s.forms.filter(w => w === form).length, 0),
    }])), slots }
}

function aggregate(courses) {
  const clips = new Map()
  for (const c of courses) for (const s of c.slots) {
    if (!s.audioId || !s.forms.some(w => /^practis/.test(w))) continue
    if (!clips.has(s.audioId)) clips.set(s.audioId, [])
    clips.get(s.audioId).push({ course: c.course, kind: s.kind, rowId: s.rowId, text: s.text })
  }
  return {
    britishVerbSlots: courses.reduce((n, c) => n + c.britishVerbSpellings.slots, 0),
    distinctLinkedIds: clips.size,
    silentSlots: courses.reduce((n, c) => n + c.britishVerbSpellings.silentSlots, 0),
    sharedIds: [...clips].filter(([, slots]) => slots.length > 1).map(([audioId, slots]) => ({ audioId, slots,
      exactTextConflict: new Set(slots.map(s => s.text)).size > 1 })),
  }
}

if (require.main === module) {
  // Arguments: course=/path/to/saved-response.json. Failed HTTP reads must not be passed as successful responses.
  const courses = process.argv.slice(2).map(arg => {
    const i = arg.indexOf('=')
    if (i < 1) throw Error('Expected course=/path/to/response.json')
    return inventory(arg.slice(0, i), JSON.parse(fs.readFileSync(arg.slice(i + 1), 'utf8')))
  })
  if (!courses.length) throw Error('Supply at least one saved response')
  console.log(JSON.stringify({ scope: 'Known text in seed/LEGO/phrase rows; no pronunciation, speaker or provider verdict',
    courses, totals: aggregate(courses) }, null, 2))
}
module.exports = { words, inventory, aggregate }
