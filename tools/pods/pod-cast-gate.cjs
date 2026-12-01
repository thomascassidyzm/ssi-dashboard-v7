/**
 * pod-cast-gate.cjs — is this pod CAST CORRECTLY? (2026-08-23, extended 2026-08-24)
 *
 * ACCEPTANCE CRITERION (as of 2026-09-12):
 *
 *     every speaking character has a voice, ZERO same-voice exchange pairs,
 *     and the cast is ANY NUMBER of named voices — one or more.
 *
 * History. Tom's ruling of 2026-08-23, verbatim: "there's always male talking
 * to female, so that two voices can actually do the whole thing, rather than
 * per character, which was the problem previously." That installed a second
 * number beside the pairs rule — EXACTLY TWO voices in the cast, one male, one
 * female. On 2026-09-12 Tom retired that number: asked "Retire the
 * one-man-one-woman casting rule so a cast is any number of named voices? Yes
 * or no", he answered "Yes. Retire". The audible half of the old rule stands —
 * two characters talking to each other never share a voice — and the count is
 * gone. `voicesInUse` is still reported, as information, never as a verdict.
 * A monologue pod cast to one voice passes; a five-voice pod with no
 * same-voice exchange passes. Casting is still per SPEAKER (Tom, 2026-08-08:
 * "of course cast by speaker"): a character keeps one voice across all lines.
 *
 * This module is the ONE place that measures it, so the flip path and the
 * recast path cannot drift apart on what "cast" means.
 *
 * IT IS A MEASUREMENT, NOT A SOLVER. The solver is
 * tools/pods/pod1-percall-recast.cjs; this file re-uses its exchange-edge
 * definition (buildExchangeWeights, which drops the enumerated NON_EXCHANGE
 * pairs where two customers order in turn at a shared hub rather than talk to
 * each other) so a pod judged cast-correct here is cast-correct by exactly the
 * rule the recast solved to.
 *
 * The known track is deliberately NOT gated for the cast: the eng_for_* shape
 * is one narrator reading every character's known line, which is a single
 * voice on both sides of every exchange by design. The learner hears the
 * CONVERSATION on the target track, so callers gate `track: 'target'`.
 * Known-side CLIPS are gated — see below.
 *
 * ---------------------------------------------------------------------------
 * 2026-08-24 — THE FIVE COLUMNS (ita_for_eng pod-1 scene 15)
 *
 * A listening_pod_sentences row has FIVE audio slots this gate checks:
 *
 *   target_audio_id  known_audio_id                    (whole turn)
 *   sentence_audio_ids  sentence_known_audio_ids  takeg_audio_ids   (split arrays)
 *
 * (A sixth slot, explainer_audio_id, existed until the pod-sentence explainer
 * narration track was deprecated 2026-08-24 — Tom: "Explainers do not exist
 * anymore. We don't do them." The column still exists in the DB and old rows
 * still point at real clips, but nothing produces, checks or reports on it
 * anymore.)
 *
 * Until 2026-08-24 this module measured the STORED CAST MAP plus the two
 * whole-turn columns — two of the five. ita_for_eng pod-1 was staged with its
 * split arrays copied POSITIONALLY from the retired pod, whose scene order
 * was different: the whole-turn clips were recast to Ara, the split clips
 * were still the retired pod's Eve, and they spoke — and, because podSentenceSplit
 * reads targetText from the split clip's own course_audio.text, PRINTED — a
 * different conversation. The gate counted two voices and went green. Tom:
 * "the gate was looking at the wrong columns." 113 ita rows shipped like
 * that. Root cause:
 * docs/pods/ita-pod1-scene15-two-female-voices-rootcause-2026-08-24.md
 *
 * So when the caller supplies `clips` (id → {text, voice_id}), EVERY id in
 * ALL FIVE slots on EVERY row is checked for three things:
 *
 *   (a) ON CAST      — the clip's real voice_id is in the pod's cast for its
 *                      track. Off-cast = FAIL, named by scene/sentence/slot/voice.
 *   (b) OWN ROW      — the clip's real text belongs to THIS row's own text: a
 *                      whole-turn clip must match it, a split clip must be a
 *                      contiguous piece of it.
 *   (c) COHERENT     — a split array's pieces appear IN ORDER and tile enough of
 *                      the row to be that row's split, not another row's.
 *
 * SCRIPT SAFETY IS LOAD-BEARING. The first blast-radius table in the root-cause
 * doc used a Latin-only strip and so reported a false 0% for jpn_for_eng and
 * zho_for_eng — every Japanese and Chinese character fell out of the comparison
 * and everything "matched". `normText` below is Unicode-aware: it folds Latin
 * combining marks only, keeps every other script's letters, marks and numbers
 * intact, and compares on a SPACE-FREE form so scripts that do not put spaces
 * between words compare exactly as well as the ones that do.
 *
 * Legitimate sharing is NOT a failure: two rows (or a seed and a use phrase)
 * pointing at the SAME clip is normal — clips are matched to the row by TEXT,
 * never by exclusive ownership, so sharing passes on both rows.
 *
 * All five ROW-TEXT slots — both whole-turn columns and all three split
 * arrays — are BLOCKING: what they hold is what the learner hears and, for a
 * split row, reads.
 *
 * BACKWARD COMPATIBLE: a caller that passes only {rows, speakers} gets exactly
 * the old behaviour, and `clipCheck: 'skipped'` in the result says so out loud.
 * loadPodForCastCheck now returns `clips` as well, so any caller already going
 * through it gets the five-column check for free.
 *
 * Pure: no DB, no env, no I/O. Callers hand it rows + the pod's stored cast.
 */

'use strict'

const { canonicalSpeakerName } = require('../pod-voice-colour-n.cjs')
const { buildExchangeWeights, norm, isTwoVoiceAccepted, NAMED_CHARACTERS } = require('./pod-exchange-graph.cjs') // the same definition pod1-percall-recast.cjs re-exports

/**
 * A voice id appears both bare and provider-prefixed, in the SAME course and
 * sometimes on the same track (`ara`/`xai_ara`, `es-ES-ElviraNeural`/
 * `azure_es-ES-ElviraNeural`). The cast map stores one form, course_audio often
 * the other, so both prefixes come off before any comparison — stripping only
 * `xai_` made the repair tool's gate call 155 correct Spanish clips off-cast.
 */
// Every provider prefix (job #799): clips store "cartesia_<uuid>" while pod casts often hold the bare uuid, and stripping only
// xai_/azure_ made every Cartesia clip read as off-cast ("cartesia_0e21… is not in the pod's target cast [0e21…]").
const bareVoice = (v) => norm(String(v || '')).replace(/^(xai_|azure_|cartesia_|elevenlabs_|google_)/, '')

/**
 * A composite clip stores its voice as `comp:<chunk voice>+<gloss voice>`.
 * Judging that string against a cast set would call every composite
 * off-cast, so it is split into its real component voices and each is
 * judged on its own. (This format was minted by the now-deprecated pod-
 * sentence explainer track; kept here as a defensive no-op for any composite
 * clip still on record among the five checked columns.)
 */
function voicesOf (voiceId) {
  const raw = String(voiceId || '')
  const body = raw.startsWith('comp:') ? raw.slice(5) : raw
  return body.split('+').map(bareVoice).filter(Boolean)
}

/**
 * Script-safe text normalisation.
 *
 * NFKC first (so half-width kana, presentation forms and compatibility digits
 * compare equal to their canonical selves), then Latin combining marks are
 * folded via NFD — and ONLY the Latin range U+0300–U+036F, because stripping
 * every combining mark would destroy Devanagari, Hebrew and Arabic words. All
 * remaining letters/numbers/marks survive; everything else becomes a space.
 */
function normText (s) {
  return String(s == null ? '' : s)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\[pause\]/gi, ' ')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * The comparison form. Japanese, Chinese, Thai and friends do not put spaces
 * between words, and a TTS clip's text and a pod row's text disagree about
 * spacing far more often than they disagree about content, so membership is
 * decided on the space-free string. A contiguous piece of a sentence is still a
 * contiguous substring once the spaces are gone, in every script.
 */
const dense = (s) => normText(s).replace(/ /g, '')

/** The five audio slots on a listening_pod_sentences row this gate checks. */
const SLOTS = [
  { field: 'target_audio_id', side: 'target', kind: 'whole', textField: 'target_text' },
  { field: 'known_audio_id', side: 'known', kind: 'whole', textField: 'known_text' },
  { field: 'sentence_audio_ids', side: 'target', kind: 'split', textField: 'target_text' },
  { field: 'sentence_known_audio_ids', side: 'known', kind: 'split', textField: 'known_text' },
  // takeg_audio_ids are the glued-group takes rendered by tools/render-take-g.cjs:
  // target-side, aligned to glued groups, and legitimately sparse — single-unit
  // groups keep null, so the array does not have to tile the sentence.
  { field: 'takeg_audio_ids', side: 'target', kind: 'split', textField: 'target_text', sparse: true },
]

/**
 * A split array must tile enough of its own row to be that row's split. Below
 * this fraction the array is reporting on a different sentence even if each
 * piece happens to appear somewhere in this one.
 */
const COVERAGE_FLOOR = 0.6

/**
 * Walk the pieces of a split array through the row's own text, in order.
 * Returns membership + ordering + coverage evidence. Cursor-based, so a piece
 * that only appears EARLIER than a previous piece is an ordering failure rather
 * than a silent pass — that is what an inherited array looks like when the two
 * conversations happen to share a word.
 */
function walkSplit (pieceTexts, rowText) {
  const want = dense(rowText)
  const missing = []
  const outOfOrder = []
  let cursor = 0
  let covered = 0
  for (let i = 0; i < pieceTexts.length; i++) {
    const piece = dense(pieceTexts[i])
    if (!piece) continue // nothing to prove against; counted as unverifiable by the caller
    const at = want.indexOf(piece, cursor)
    if (at >= 0) {
      cursor = at + piece.length
      covered += piece.length
      continue
    }
    // Present, but not after the cursor: the pieces are not in this row's order.
    if (want.includes(piece)) { outOfOrder.push({ index: i, text: pieceTexts[i] }); covered += piece.length; continue }
    missing.push({ index: i, text: pieceTexts[i] })
  }
  return { missing, outOfOrder, coverage: want.length ? covered / want.length : 0, wantLength: want.length }
}

/**
 * The exchange graph's EDGES, positioned — the same adjacencies
 * `buildExchangeWeights` counts, but returned one by one with the row indices
 * they join and the two voices they land on.
 *
 * Added 2026-08-24 for the pod script viewer, which has to draw a violation
 * against a LINE on screen and so needs to know *where* a same-voice exchange
 * is, not just that the pod has one. It deliberately re-uses
 * `buildExchangeWeights` rather than re-walking the rows with its own rule:
 * the NON_EXCHANGE list (two customers ordering in turn at a shared hub, who
 * are not talking to each other) is not exported, so the dropped adjacencies
 * are read back out of that function's own `dropped` report and marked
 * `nonExchange: true` here. One definition of "an exchange", one place.
 *
 * NOTE what this does NOT cover, because the rule does not: a run of
 * consecutive lines by the SAME character is not an exchange edge at all
 * (`a === b` is skipped), so a drill scene where one character speaks ten
 * times in a row on one voice produces zero edges and passes the gate. That
 * is by design for drama — a character may take two turns — but it is exactly
 * the shape Tom heard in ita_for_eng scene 18. The viewer flags same-voice
 * RUNS separately, on top of this; it is a display finding, not a gate rule.
 *
 * @returns {Array<{fromIndex:number,toIndex:number,scene:number|null,a:string,b:string,
 *                  voiceA:string|null,voiceB:string|null,sameVoice:boolean,nonExchange:boolean}>}
 */
function exchangeEdges ({ rows, speakers, track = 'target' }) {
  const cast = speakers || {}
  const cRows = rows || []
  const nameOf = (r) => canonicalSpeakerName(r.speaker)
  const voiceOf = (name) => {
    const e = cast[name] || cast._default
    const t = e && (track === 'target' ? e.target : e.known)
    return t && t.voice_id ? norm(t.voice_id) : null
  }

  const { dropped } = buildExchangeWeights(cRows, nameOf)
  const droppedTags = new Set(dropped.map(d => d.tag))

  const edges = []
  for (let i = 1; i < cRows.length; i++) {
    const prev = cRows[i - 1], cur = cRows[i]
    if (prev.scene_number !== cur.scene_number) continue
    const a = nameOf(prev), b = nameOf(cur)
    if (!a || !b || a === b) continue
    const tag = `${prev.scene_number}:${prev.sentence_number}->${cur.scene_number}:${cur.sentence_number}`
    const voiceA = voiceOf(a), voiceB = voiceOf(b)
    edges.push({
      fromIndex: i - 1,
      toIndex: i,
      scene: cur.scene_number,
      a,
      b,
      voiceA,
      voiceB,
      sameVoice: Boolean(voiceA && voiceB && voiceA === voiceB),
      nonExchange: droppedTags.has(tag),
    })
  }
  return edges
}

/** "s15/1 Diner 1 sentence_audio_ids" — where an issue is, in one readable string. */
const whereIssue = (i) => `s${i.scene}/${i.sentence}${i.speaker ? ` ${canonicalSpeakerName(i.speaker) || i.speaker}` : ''} ${i.slot}`

/**
 * THE ADDRESSING RULE (Tom, 2026-08-24). A same-voice collision is a property of
 * (script × CAST), not of the script. Report one as a bare scene number and it
 * reads as a property of the script alone, so it travels to a course with a
 * different cast and fires on scenes that are perfectly alternated.
 *
 * That is not hypothetical. The 2026-08-23 cym_n Aran self-dialogue audit
 * published its findings as a list of scene numbers. Scenes 13 and 14 were on
 * that list, truthfully, because Welsh pod-1 was read by ONE human who voiced
 * both Tourist and Local. Carried to Italian — where Tourist is Ara and Local is
 * Enzo — the same "finding" pointed at two scenes that alternate perfectly.
 * Tom's verdict on those scenes: "this is completely fine - not a problem", and
 * on the tool: "the model that flagged these is clearly not very smart".
 *
 * The rule, verbatim: **any same-voice finding must be reported as
 * (course, scene, speaker-pair, voice), never as a bare scene number.**
 *
 * This is a rule about REPORTING, not about which findings fire. Nothing here
 * changes a verdict; it changes what a verdict says about itself, so that a
 * finding cannot be re-used against a pod it was never measured on.
 *
 * @param {{course:string|null, a:string, b:string, voice:string, turns:number, scenes:number[]}} p
 */
function sameVoiceAddress (p) {
  const where = p.scenes && p.scenes.length
    ? `scene${p.scenes.length === 1 ? '' : 's'} ${p.scenes.join(', ')}`
    : 'scene unknown'
  return `${p.course || 'course unknown'} ${where}: ${p.a}↔${p.b} both on ${p.voice} ` +
    `(${p.turns} turn${p.turns === 1 ? '' : 's'})`
}

/**
 * @param {object} o
 * @param {Array<object>} o.rows the pod's sentence rows, in turn order (global_order).
 *        Needs speaker/scene_number/sentence_number always; for the clip checks
 *        also target_text/known_text and the five audio columns.
 * @param {object|null} o.speakers  listening_pods.speakers — the stored cast.
 * @param {'target'|'known'} [o.track] which track the same-voice-pair rule judges.
 * @param {Object<string,{text:string,voice_id:string}>|null} [o.clips]
 *        every course_audio row referenced by any of the five slots. Omit it and
 *        the clip checks are SKIPPED (old behaviour, reported as such).
 * @param {string|null} [o.course] the course this pod belongs to. REPORTING ONLY —
 *        it changes no verdict. See the addressing rule above; pass it.
 * @returns {{ok:boolean, failures:string[], ...evidence}}
 */
function checkPodCast ({ rows, speakers, track = 'target', clips = null, course = null }) {
  const cast = speakers || {}
  const nameOf = (r) => canonicalSpeakerName(r.speaker)
  const voiceOf = (name) => {
    const e = cast[name] || cast._default
    const t = e && (track === 'target' ? e.target : e.known)
    return t && t.voice_id ? norm(t.voice_id) : null
  }

  const cRows = rows || []
  const speakersInScript = [...new Set(cRows.map(nameOf).filter(Boolean))].sort()
  const uncast = speakersInScript.filter(n => !voiceOf(n))
  const voicesInUse = [...new Set(speakersInScript.map(voiceOf).filter(Boolean))].sort()

  const { weights } = buildExchangeWeights(cRows, nameOf)

  // Which scenes each exchange pair actually occurs in. Walked separately from
  // buildExchangeWeights, whose return shape belongs to the solver and is left
  // alone — this adds ADDRESSING to a finding, it does not change which pairs
  // fire. Same adjacency rule, so the scene list can never disagree with the
  // pair list.
  const scenesByPair = new Map()
  for (let i = 1; i < cRows.length; i++) {
    const prev = cRows[i - 1], cur = cRows[i]
    if (prev.scene_number !== cur.scene_number) continue
    const a = nameOf(prev), b = nameOf(cur)
    if (!a || !b || a === b) continue
    const key = a < b ? `${a}|${b}` : `${b}|${a}`
    if (!weights.has(key)) continue // a NON_EXCHANGE-dropped adjacency
    if (!scenesByPair.has(key)) scenesByPair.set(key, new Set())
    scenesByPair.get(key).add(cur.scene_number)
  }

  // THE GATE IS NO STRICTER THAN THE RULE (Tom, 2026-12-01 17:39Z, via his Watson): Pod 1 stays TWO voices, and every
  // pod shares one script that already shipped on two voices, so the same-voice exchanges that script forces on a
  // two-voice cast are accepted — the enumerated TWO_VOICE_ACCEPTED list in pod-exchange-graph.cjs, each one an
  // exchange live Pod 1 pods already serve (census tools/pods/pod-language-share-census.cjs, 1 Dec). Accepted ONLY
  // when this track uses at most two voices; any other same-voice exchange still fails.
  const twoVoiceCast = voicesInUse.length <= 2
  const sameVoicePairs = []
  const acceptedSameVoicePairs = []
  for (const [key, turns] of weights) {
    const [a, b] = key.split('|')
    const va = voiceOf(a), vb = voiceOf(b)
    if (va && vb && va === vb) {
      const p = { course, a, b, voice: va, turns, scenes: [...(scenesByPair.get(key) || [])].sort((x, y) => x - y) }
      if (twoVoiceCast && p.scenes.length && p.scenes.every(s => isTwoVoiceAccepted(s, a, b))) acceptedSameVoicePairs.push(p)
      else sameVoicePairs.push(p)
    }
  }

  const failures = []
  if (!cRows.length) failures.push('pod has no sentence rows — nothing to cast')
  if (uncast.length) {
    failures.push(`${uncast.length} speaking character(s) have no ${track} voice in the pod cast: ${uncast.join(', ')}`)
  }
  // KAI'S POD VOICE RULE (1 Dec): a named character keeps one voice for the whole pod; the learner and unnamed
  // characters may change voice BETWEEN scenes, never within one. The cast is keyed by label, so a voice can only
  // vary through a scene-unique label "Scene N <label>" — which must never name a named character, and must only
  // speak in scene N.
  const sceneLabel = /^Scene (\d+) (.+)$/
  const sceneLabelFaults = []
  for (const r of cRows) {
    const m = sceneLabel.exec(nameOf(r) || '')
    if (!m) continue
    if (NAMED_CHARACTERS.has(m[2])) sceneLabelFaults.push(`${nameOf(r)} (a named character changes voice by scene)`)
    else if (Number(m[1]) !== Number(r.scene_number)) sceneLabelFaults.push(`${nameOf(r)} speaks in scene ${r.scene_number}`)
  }
  if (sceneLabelFaults.length) failures.push(`Kai's pod voice rule broken: ${[...new Set(sceneLabelFaults)].join('; ')}`)
  // No voice-count failure: the "exactly two voices, one male one female" rule
  // was retired by Tom on 2026-09-12 ("Yes. Retire"). A cast is any number of
  // named voices; `voicesInUse` below is reporting only.
  if (sameVoicePairs.length) {
    // ADDRESSED, per the 2026-08-24 rule: course, scene, speaker-pair, voice.
    failures.push(`${sameVoicePairs.length} same-voice exchange pair(s) — a character answering themselves: ` +
      sameVoicePairs.map(sameVoiceAddress).join('; '))
  }

  const { failures: clipFailures, ...clipReport } =
    checkPodClips({ rows: cRows, speakers: cast, clips })
  for (const f of clipFailures) failures.push(f)

  return {
    ok: failures.length === 0,
    failures,
    track,
    speakers: speakersInScript,
    voicesInUse,
    uncast,
    sameVoicePairs,
    acceptedSameVoicePairs,
    exchangePairs: weights.size,
    castKeys: Object.keys(cast).sort(),
    ...clipReport,
    // The clip check's own failure lines, kept separate so a caller can report
    // "cast is fine, the clips are not" without re-parsing strings. `failures`
    // above is the merged list `ok` is computed from.
    clipFailures,
  }
}

/**
 * The five-column clip check, on its own so a caller can run (and report) it
 * without the two-voice rule. Same purity contract: rows + cast + clips in,
 * verdict out.
 *
 * @returns {{clipCheck:'skipped'|'ran', failures:string[], clipIssues:Array, clipsSeen:number, slotsSeen:number, unverifiableClips:number, offCastClips:number, wrongRowClips:number, danglingClips:number}}
 */
function checkPodClips ({ rows, speakers, clips }) {
  const empty = {
    clipCheck: 'skipped',
    failures: [],
    clipWarnings: [],
    clipIssues: [],
    clipsSeen: 0,
    slotsSeen: 0,
    unverifiableClips: 0,
    offCastClips: 0,
    wrongRowClips: 0,
    incoherentSplits: 0,
    danglingClips: 0,
  }
  if (!clips) return empty

  const cast = { target: new Set(), known: new Set() }
  for (const entry of Object.values(speakers || {})) {
    for (const side of ['target', 'known']) {
      const v = entry && entry[side] && entry[side].voice_id
      if (v) cast[side].add(bareVoice(v))
    }
  }

  const issues = []
  let clipsSeen = 0, slotsSeen = 0, unverifiable = 0
  const push = (row, field, kind, detail, extra = {}) =>
    issues.push({
      kind,
      scene: row.scene_number,
      sentence: row.sentence_number,
      speaker: row.speaker,
      slot: field,
      detail,
      ...extra,
    })

  for (const row of rows || []) {
    for (const slot of SLOTS) {
      if (!(slot.field in row)) continue // caller did not select this column
      const raw = row[slot.field]
      const ids = slot.kind === 'split'
        ? (Array.isArray(raw) ? raw : []).filter(Boolean)
        : (raw ? [raw] : [])
      if (!ids.length) continue
      slotsSeen++

      const dangling = ids.filter(id => !clips[id])
      for (const id of dangling) {
        push(row, slot.field, 'dangling', `clip ${id} has no course_audio row`, { audio_id: id })
      }
      const present = ids.filter(id => clips[id])
      clipsSeen += present.length

      // ---- (a) on cast -----------------------------------------------------
      const castSet = cast[slot.side]
      if (castSet.size) {
        for (const id of present) {
          const vs = voicesOf(clips[id].voice_id)
          if (!vs.length) { unverifiable++; continue }
          const off = vs.filter(v => !castSet.has(v))
          if (off.length) {
            push(row, slot.field, 'off-cast',
              `voice ${off.join('+')} is not in the pod's ${slot.side} cast [${[...castSet].join(', ')}]`,
              { audio_id: id, voice: off.join('+') })
          }
        }
      }

      // ---- (b)/(c) belongs to its own row ----------------------------------
      const rowText = row[slot.textField]
      if (rowText == null) continue // column not selected — cannot judge, do not guess
      const want = dense(rowText)
      if (!want) { unverifiable += present.length; continue }

      if (slot.kind === 'whole') {
        for (const id of present) {
          const got = dense(clips[id].text)
          if (!got) { unverifiable++; continue }
          // Equality is the rule; containment is allowed because a whole-turn
          // clip is sometimes rendered without a trailing vocative or with the
          // punctuation folded differently, and a clip that IS this row's
          // sentence, entire, cannot be another row's conversation.
          if (got !== want && !want.includes(got) && !got.includes(want)) {
            push(row, slot.field, 'wrong-row',
              `clip says ${JSON.stringify(String(clips[id].text).slice(0, 80))} but the row says ${JSON.stringify(String(rowText).slice(0, 80))}`,
              { audio_id: id })
          }
        }
      } else if (slot.kind === 'split') {
        const texts = present.map(id => clips[id].text)
        if (texts.every(t => !dense(t))) { unverifiable += present.length; continue }
        const walk = walkSplit(texts, rowText)
        for (const m of walk.missing) {
          push(row, slot.field, 'wrong-row',
            `piece ${m.index + 1}/${texts.length} ${JSON.stringify(String(m.text).slice(0, 80))} is not part of this row's text ${JSON.stringify(String(rowText).slice(0, 80))}`,
            { audio_id: present[m.index] })
        }
        for (const o of walk.outOfOrder) {
          push(row, slot.field, 'incoherent',
            `piece ${o.index + 1}/${texts.length} ${JSON.stringify(String(o.text).slice(0, 80))} appears out of order in this row`,
            { audio_id: present[o.index] })
        }
        // Coverage only judges the dense split tracks. takeg is legitimately
        // sparse (single-unit groups keep null), so it is exempt.
        if (!slot.sparse && !walk.missing.length && !walk.outOfOrder.length &&
            walk.coverage < COVERAGE_FLOOR) {
          push(row, slot.field, 'incoherent',
            `${texts.length} piece(s) tile only ${Math.round(walk.coverage * 100)}% of this row — ` +
            'a split array that does not cover its own sentence is another row\'s split',
            { coverage: walk.coverage })
        }
      }
    }
  }

  const count = (k) => issues.filter(i => i.kind === k).length

  const lines = (pool) => {
    const out = []
    const summarise = (kind, label) => {
      const hits = pool.filter(i => i.kind === kind)
      if (!hits.length) return
      out.push(`${hits.length} ${label}: ` +
        hits.slice(0, 5).map(h => `${whereIssue(h)} — ${h.detail}`).join('; ') +
        (hits.length > 5 ? `; …and ${hits.length - 5} more` : ''))
    }
    summarise('off-cast', 'clip(s) voiced off the pod cast')
    summarise('wrong-row', 'clip(s) whose text does not belong to their own row')
    summarise('incoherent', 'split array piece(s) incoherent with their own row')
    summarise('dangling', 'audio id(s) with no course_audio row')
    return out
  }

  return {
    clipCheck: 'ran',
    failures: lines(issues),
    clipWarnings: [],
    clipIssues: issues,
    clipsSeen,
    slotsSeen,
    unverifiableClips: unverifiable,
    offCastClips: count('off-cast'),
    wrongRowClips: count('wrong-row'),
    incoherentSplits: count('incoherent'),
    danglingClips: count('dangling'),
  }
}

/**
 * Fetch every course_audio row referenced by any of the five slots on `rows`.
 *
 * Chunked `where id = any($1)` with NO ORDER BY, deliberately: ordered
 * course_audio reads have been observed to time out at 8s on this estate, and
 * offset paging would need an ORDER BY to be stable. The result is a map, so
 * the read order is irrelevant.
 */
async function loadClipsForRows (db, rows, chunkSize = 500) {
  const ids = new Set()
  for (const row of rows || []) {
    for (const slot of SLOTS) {
      const raw = row[slot.field]
      if (!raw) continue
      if (Array.isArray(raw)) { for (const id of raw) if (id) ids.add(id) } else ids.add(raw)
    }
  }
  const clips = {}
  const all = [...ids]
  for (let i = 0; i < all.length; i += chunkSize) {
    const chunk = all.slice(i, i + chunkSize)
    const q = await db.query('select id, text, voice_id from course_audio where id = any($1)', [chunk])
    for (const c of q.rows) clips[c.id] = { text: c.text, voice_id: c.voice_id }
  }
  return clips
}

/**
 * Load the rows + cast + clips a check needs, for callers that have a pg client.
 * Callers that already do `checkPodCast(await loadPodForCastCheck(db, id))` get
 * the five-column clip check for free — the extra key rides through the spread.
 */
async function loadPodForCastCheck (db, podId, { withClips = true } = {}) {
  // course_code is selected so that callers doing the idiomatic
  // `checkPodCast(await loadPodForCastCheck(db, id))` get the addressing rule
  // satisfied for free — every same-voice finding names its own course.
  const pod = (await db.query(
    'select id, course_code, speakers from listening_pods where id = $1', [podId])).rows[0]
  if (!pod) return null
  const rows = (await db.query(
    `select id, scene_number, sentence_number, global_order, speaker, known_text, target_text,
            target_audio_id, known_audio_id, sentence_audio_ids, sentence_known_audio_ids,
            takeg_audio_ids
       from listening_pod_sentences where pod_id = $1
      order by global_order, scene_number, sentence_number`, [podId])).rows
  const clips = withClips ? await loadClipsForRows(db, rows) : null
  return { rows, speakers: pod.speakers, clips, course: pod.course_code }
}

module.exports = {
  checkPodCast,
  checkPodClips,
  exchangeEdges,
  sameVoiceAddress,
  loadPodForCastCheck,
  loadClipsForRows,
  normText,
  dense,
  SLOTS,
}
