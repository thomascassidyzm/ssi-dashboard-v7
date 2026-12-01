// services/pod-create-authored.cjs
//
// CREATE A HELD TOPIC POD FROM TEXT A HUMAN HAS ALREADY WRITTEN AND APPROVED (job #387·AN, 2026-12-01).
// The door behind POST /api/admin/pods/:courseCode/:slug/create-authored.
//
// WHY. Pod 2 on cym_n_for_eng (Aran's English source, North Welsh by #373·AN, approved by Aran 2026-12-01
// 17:30Z: "Apart from awelog, I was happy with all of that") is a NEW pod: no mirror pod exists to copy a
// shape from, so stage-draft (pod-stage-draft.cjs) cannot make it, and /api/admin/pods/generate re-writes
// the text through the Claude CLI, which would replace the words Aran approved. The health pod was made
// by a direct-SQL tool before Tom's 2026-10-14 rule; this is the Popty door for the same act.
//
// WHAT IT GUARANTEES:
//   - the pod is created HELD (visibility 'held') and as a topic pod (pod_type 'choice'), so main flow never
//     reads it and Listening Mode lists it only when a human releases it (visibility → live);
//   - never a serving slug, never pod-0, never over an existing pod (no overwrite);
//   - NO AUDIO: every audio pointer is null;
//   - every line's speaker is declared in `speakers` with a sex ('f' | 'm'); each speaker is its OWN cast key
//     even when two share one voice (Aran's casting, #373·AN: Beth shares Catrin with Anna for now), so a
//     speaker can move to another voice later without touching any line;
//   - the text is APPROVED, not draft: target_text_draft false, target_text_approved_by / _at stamped with the
//     named approver. A body without `approvedBy` is refused — an unread text must go through stage-draft;
//   - ids are `<course>:<slug>:<line id>`, global_order follows the supplied order, (scene, sentence) unique;
//   - APPEND (append: true) adds further lines to a pod THIS door created (metadata.created_authored), never to any
//     other pod, never over an existing line id or scene/line, global_order continuing after the last line — so a
//     pod is written one scene first, read back, then the rest (job #387·AN). The speakers must match the pod's;
//   - the response carries an UNDO: the ids to remove. No route deletes a pod today; the undo is the record.
//
// PURE. The route supplies the facts it read; this decides and builds.

'use strict'

const { NEVER_STAGE } = require('./pod-stage-draft.cjs')

const SLUG = /^[a-z0-9][a-z0-9-]{1,63}$/
const LINE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/
const SEX = new Set(['f', 'm'])

/**
 * body: { title, podOrder?, sceneNames?: {n: name}, approvedBy, speakers: {name: {sex, voiceId}},
 *         lines: [{ id, scene, line, speaker, target_text, known_text, beat_label? }], apply? }
 * voiceId is the human voice who reads that speaker's Welsh (and whose English take replaces the stand-in).
 */
function parseCreateAuthoredRequest(courseCode, slug, body) {
  const b = body || {}
  if (!courseCode || typeof courseCode !== 'string') return { error: 'courseCode required' }
  if (!SLUG.test(String(slug || ''))) return { error: `slug must match ${SLUG}` }
  if (NEVER_STAGE.has(slug)) return { error: `refusing to create "${slug}": the learner app serves that slug` }
  const title = typeof b.title === 'string' ? b.title.trim() : ''
  if (!title) return { error: 'title required' }
  const approvedBy = typeof b.approvedBy === 'string' ? b.approvedBy.trim() : ''
  if (!approvedBy) return { error: 'approvedBy required (who approved this text, and when); unapproved text goes through stage-draft' }
  if (b.podOrder != null && !(Number.isInteger(b.podOrder) && b.podOrder > 0)) return { error: 'podOrder must be a positive integer' }
  if (!b.speakers || typeof b.speakers !== 'object') return { error: 'speakers required: { name: { sex, voiceId } }' }
  const speakers = {}
  for (const [name, s] of Object.entries(b.speakers)) {
    if (!name.trim()) return { error: 'empty speaker name' }
    if (!s || !SEX.has(s.sex)) return { error: `speaker "${name}": sex must be f or m` }
    if (!s.voiceId || !/^human_[a-z0-9_]+$/.test(s.voiceId)) return { error: `speaker "${name}": voiceId must be a human voice id` }
    speakers[name] = { sex: s.sex, voiceId: s.voiceId, voiceName: typeof s.voiceName === 'string' ? s.voiceName : null }
  }
  if (!Array.isArray(b.lines) || !b.lines.length) return { error: 'lines required' }
  const lines = []
  for (const [i, l] of b.lines.entries()) {
    const id = l && typeof l.id === 'string' ? l.id.trim() : ''
    if (!LINE_ID.test(id)) return { error: `line ${i}: id must match ${LINE_ID}` }
    if (!Number.isInteger(l.scene) || l.scene < 1) return { error: `line ${id}: scene must be a positive integer` }
    if (!Number.isInteger(l.line) || l.line < 1) return { error: `line ${id}: line must be a positive integer` }
    const target = typeof l.target_text === 'string' ? l.target_text.trim() : ''
    const known = typeof l.known_text === 'string' ? l.known_text.trim() : ''
    if (!target) return { error: `line ${id}: target_text is empty` }
    if (!known) return { error: `line ${id}: known_text is empty` }
    if (!speakers[l.speaker]) return { error: `line ${id}: speaker "${l.speaker}" is not declared in speakers` }
    lines.push({ id, scene: l.scene, line: l.line, speaker: l.speaker, target_text: target, known_text: known, beat_label: typeof l.beat_label === 'string' && l.beat_label.trim() ? l.beat_label.trim() : null })
  }
  const sceneNames = {}
  if (b.sceneNames && typeof b.sceneNames === 'object') {
    for (const [k, v] of Object.entries(b.sceneNames)) if (/^\d+$/.test(k) && typeof v === 'string' && v.trim()) sceneNames[k] = v.trim()
  }
  if (b.apply !== undefined && typeof b.apply !== 'boolean') return { error: 'apply must be true or false' }
  if (b.firstPart !== undefined && typeof b.firstPart !== 'boolean') return { error: 'firstPart must be true or false' }
  if (b.append !== undefined && typeof b.append !== 'boolean') return { error: 'append must be true or false' }
  return { courseCode, slug, title, approvedBy, podOrder: b.podOrder ?? null, speakers, lines, sceneNames, apply: b.apply === true, append: b.append === true, firstPart: b.firstPart === true }
}

/**
 * @param {object} req parseCreateAuthoredRequest output
 * @param {object} facts { existingPod, existingSentences: [{id, scene_number, sentence_number, global_order}], otherPodOrders: number[], by, now }
 * @returns {{error}|{pod, sentences, summary, undo}}  (append: pod is null — only sentences are written)
 */
function planCreateAuthored(req, { existingPod = null, existingSentences = [], otherPodOrders = [], by = null, now = new Date().toISOString() } = {}) {
  const { courseCode, slug, lines, speakers } = req
  const podId = `${courseCode}:${slug}`
  let orderBase = 0
  const seenId = new Set(), seenPos = new Set(), dupes = []
  if (req.append) {
    if (!existingPod) return { error: `${podId} does not exist — append adds to a pod this door created` }
    if (!(existingPod.metadata && existingPod.metadata.created_authored)) return { error: `${podId} was not created by create-authored — append refused` }
    const have = existingPod.speakers || {}
    const differ = Object.entries(speakers).filter(([n, s]) => !have[n] || have[n].gender !== s.sex || (have[n].target || {}).voice_id !== s.voiceId).map(([n]) => n)
    if (differ.length) return { error: `speakers differ from ${podId}'s own: ${differ.join(', ')}` }
    for (const e of existingSentences) {
      seenId.add(e.id.slice(podId.length + 1)); seenPos.add(`${e.scene_number}/${e.sentence_number}`)
      orderBase = Math.max(orderBase, e.global_order || 0)
    }
  } else {
    if (existingPod) return { error: `${podId} already exists — create-authored never overwrites a pod (append: true adds lines)` }
    if (req.podOrder != null && otherPodOrders.includes(req.podOrder)) return { error: `pod_order ${req.podOrder} is already taken on ${courseCode}` }
  }
  for (const l of lines) {
    const pos = `${l.scene}/${l.line}`
    if (seenId.has(l.id) || seenPos.has(pos)) dupes.push(l.id)
    seenId.add(l.id); seenPos.add(pos)
  }
  if (dupes.length) return { error: `duplicate line id or scene/line: ${dupes.slice(0, 5).join(', ')}` }
  const used = new Set(lines.map((l) => l.speaker))
  const unused = Object.keys(speakers).filter((s) => !used.has(s))
  // A pod's cast is declared whole at creation, so the first scene written may not use every speaker; append checks the match.
  if (unused.length && !req.append && !req.firstPart) return { error: `declared speakers with no line: ${unused.join(', ')}` }

  // listening_pods.speakers in the shape the health pod carries (pod-line-voice castFor / phase8 loadPodCharacter):
  // { name: { gender, target: {name, provider:'human', voice_id}, known: {…} } }. One key per character.
  const podSpeakers = {}
  for (const [name, s] of Object.entries(speakers)) {
    const v = { name: s.voiceName || s.voiceId, provider: 'human', voice_id: s.voiceId }
    podSpeakers[name] = { gender: s.sex, target: v, known: { ...v } }
  }
  const pod = {
    id: podId,
    course_code: courseCode,
    pod_type: 'choice',
    slug,
    pod_order: req.podOrder,
    title: req.title,
    speakers: podSpeakers,
    source_file: 'services/pod-create-authored.cjs',
    visibility: 'held',
    required_role: null,
    metadata: {
      created_authored: { by, at: now, approvedBy: req.approvedBy, lines: lines.length },
      ...(Object.keys(req.sceneNames).length ? { scene_names: req.sceneNames } : {}),
    },
  }
  const sentences = lines.map((l, i) => ({
    id: `${podId}:${l.id}`,
    pod_id: podId,
    scene_number: l.scene,
    sentence_number: l.line,
    global_order: orderBase + i + 1,
    beat_label: l.beat_label,
    speaker: l.speaker,
    target_text: l.target_text,
    known_text: l.known_text,
    target_text_draft: false,
    target_text_approved_by: req.approvedBy,
    target_text_approved_at: now,
    target_audio_id: null,
    known_audio_id: null,
  }))
  const bySex = { f: [], m: [] }
  for (const [n, s] of Object.entries(speakers)) bySex[s.sex].push(n)
  return {
    pod: req.append ? null : pod,
    sentences,
    summary: { podId, append: req.append, title: req.title, podOrder: req.podOrder, lines: sentences.length, scenes: new Set(lines.map((l) => l.scene)).size, speakers: bySex, audio: 0, visibility: 'held' },
    undo: { what: `delete ${sentences.length} listening_pod_sentences where pod_id='${podId}', then the listening_pods row '${podId}'`, podId, sentenceIds: sentences.map((s) => s.id) },
  }
}

module.exports = { parseCreateAuthoredRequest, planCreateAuthored }
