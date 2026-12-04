/**
 * THE "HEALTH" CARD — every health recording of a voice on ONE booth card, in sections (Aran, 2026-12-02, cs #851):
 * "Yes, put health scene 1 - but I think we should make all the health recordings a single card, with the separate
 * scenes inside it, otherwise it will get overwhelming for our recording artists."
 *
 * ONE CARD PER VOICE, called `Health` (booth-home trackKeyOf 'health'). Its SECTIONS are the card's batches, in this order:
 *   1. 'Health pod'  — the health listening pod's lines this voice already had, whatever kind they are: Aran's and Catrin's
 *                      English (`podknown`, pod-english-lines.cjs, #330·AN / #365·AN), the North Welsh pod lines
 *                      (`pod`, cast by the course), the South pod lines on Dan's and Eleri's booths (`pod`, #348·AN).
 *                      The lines, their ids, their take routes and their recorded test are exactly what they were; only
 *                      the card they are drawn on changed, so no take comes off its line and nothing is asked for again.
 *   2. 'Scene 1'     — the health second helix's first scene (HEALTH_SCENES below), and later scenes after it in number
 *                      order. A later scene is one more entry in HEALTH_SCENES, never a new card.
 * A voice is shown only the sections it has lines in (South has no scene yet, so its card is the pod alone).
 *
 * A SCENE'S LINES (kind 'healthscene'), read from the approved scene file (tools/recording/health-scene-schedule):
 *   - INTRODUCTIONS — each piece's `intro`, EXACTLY as the file has it (Aran's plain intros and his seven EXACT_INTROS,
 *     plain-intros.cjs), read whole by HEALTH_INTRO_VOICE on his English booth, like the Introductions card (#587): the
 *     take is a 'presentation' clip of his voice carrying the intro's words. A piece introduced twice is introduced once
 *     (the schedule never re-introduces a piece, Aran 2026-12-02), and identical intro words fold to one line.
 *   - THE WELSH — every piece, every chain and every whole build the schedule plays (schedule.cjs buildLines: piece k,
 *     the chains C(2)…C(k), the whole build C(n)), read by the voice that reads the MATCHING POD LINE's speaker: whoever's
 *     queue holds that pod line (recordist-queue linesForVoice — the course's own pod cast). There is no casting rule for
 *     speaking pieces of their own; this is the default the brief set, and it is said so here. A build the schedule does
 *     not play again (duplicateOf) asks for nothing. Identical Welsh words fold to one line.
 *   The scene's lines are filed under the pod's course (cym_n_for_eng) and link to NO learner slot: like a voiceover
 *   (video-voiceover-lines.cjs) the take is found later by voice and words.
 *
 * ONE RECORDING PER SPOKEN WORDS ("LEGO = sentence", Aran's standing rule; shared/spoken-words.cjs): a scene line is
 * recorded the moment this voice holds ANY take of its words (take-selection isLineRecorded, by text) — a pod line
 * of the same words, a seed, a LEGO, a phrase. So a piece Catrin has already said anywhere shows as recorded and is
 * never asked for again; capitals and punctuation are not words.
 *
 *   healthscene:<scene>:<i|w>-<n>    (i = an introduction, w = Welsh; n = its place on the card, 1-based)
 *
 * Pure: no I/O. The queue is recordist-queue buildQueue; the take is recordist-router recordHealthSceneTake.
 */
'use strict'

const path = require('path')
const { spokenWordsKey } = require('../shared/spoken-words.cjs')
// A piece said ON ITS OWN is said unmutated (Aran, cs #973: "Mutations should only happen when the previous word causing
// the mutation is present"): 'Gofyn', never 'Ofyn'. The in-sentence form stays in the chains and builds.
const { standaloneCy } = require('../../tools/recording/health-scene-schedule/mutation-guard.cjs')

const HEALTH_TRACK = 'health'
const HEALTH_CARD_TITLE = 'Health'
const HEALTH_SCENE_KIND = 'healthscene'
const HEALTH_SCENE_PREFIX = 'healthscene:'
const HEALTH_POD_SECTION = Object.freeze({ key: 'pod', title: 'Health pod' })

/** Whose voice reads a scene's introductions: Aran's English (Aran, 2026-12-02: "Aran's intros go on his English card"). */
const HEALTH_INTRO_VOICE = 'human_aran_eng'

const SCHEDULE_DIR = path.join(__dirname, '..', '..', 'tools', 'recording', 'health-scene-schedule')

/**
 * The scenes on the booth, in number order (tools/recording/health-scene-schedule/scene<N>-approved.json).
 * Scene 2 (Aran approved 2026-12-02, recast Nyrs Rhys / Gwen) joined as its own entry, cs #399.
 */
const HEALTH_SCENES = Object.freeze([
  { scene: 1, title: 'Scene 1', file: 'scene1-approved.json' },
  { scene: 2, title: 'Scene 2', file: 'scene2-approved.json' },
])

const loaded = new Map()
function sceneFile(entry, dir = SCHEDULE_DIR) {
  const p = path.join(dir, entry.file)
  if (!loaded.has(p)) loaded.set(p, JSON.parse(require('fs').readFileSync(p, 'utf8')))
  return loaded.get(p)
}

/** The health pod's slug: any course's 'health' pod is the card's first section. */
const isHealthPodLine = (line) => !!line && line.podSlug === 'health' && ['pod', 'takeg', 'podswap', 'podknown'].includes(line.kind || 'pod')

/**
 * Which section of the Health card a line belongs to — {n, key, title} with n its place in the card's order — or null
 * when the line is not health work. The ONE answer booth-home and the booth page both use.
 */
function healthSectionOf(line, scenes = HEALTH_SCENES) {
  if (!line) return null
  if (isHealthPodLine(line)) return { n: 0, ...HEALTH_POD_SECTION }
  if (line.kind === HEALTH_SCENE_KIND && line.healthScene) {
    const at = scenes.findIndex((s) => s.scene === line.healthScene.scene)
    const s = scenes[at]
    return s ? { n: 1 + at, key: `scene-${s.scene}`, title: s.title } : { n: 1 + scenes.length, key: `scene-${line.healthScene.scene}`, title: `Scene ${line.healthScene.scene}` }
  }
  return null
}

const cap = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase())

/**
 * Every line one scene asks for, in schedule order, folded by spoken words. Pure over the approved file.
 * @returns {{intros: object[], welsh: object[]}}  intro {key, text, en, build}; welsh {key, text, en, part, build, podLine}
 */
function sceneLinesOf(approved) {
  const intros = []
  const welsh = []
  const introSeen = new Set()
  const welshSeen = new Map()
  for (const s of approved.sentences || []) {
    for (const b of s.builds || []) {
      if (b.duplicateOf) continue // the schedule replays its first build instead (PLAY_DUPLICATE_BUILDS false)
      const p = b.pieces || []
      const n = p.length
      const chainEn = (k) => (k === n ? b.en : (b.chains || [])[k - 2])
      const chainCy = (k) => (k === n ? b.cy : p.slice(0, k).map((x) => x.cy).join(' '))
      const addWelsh = (cy, en, part) => {
        const key = spokenWordsKey(cy)
        if (!key) return
        if (welshSeen.has(key)) { welshSeen.get(key).alsoIn.push(b.id); return }
        const row = { key, text: cap(String(cy).trim()), en: en ? cap(String(en).trim()) : null, part, build: b.id, podLine: s.line, alsoIn: [] }
        welshSeen.set(key, row)
        welsh.push(row)
      }
      for (let k = 1; k <= n; k++) {
        const pk = p[k - 1]
        const intro = String(pk.intro || '').trim()
        const ik = spokenWordsKey(intro)
        if (ik && !introSeen.has(ik)) { introSeen.add(ik); intros.push({ key: ik, text: intro, en: pk.en || null, build: b.id }) }
        addWelsh(n === 1 ? pk.cy : standaloneCy(pk), pk.en, n === 1 ? 'build' : 'piece')
        for (let j = 2; j <= k; j++) addWelsh(chainCy(j), chainEn(j), j === n ? 'build' : 'chain')
      }
    }
  }
  return { intros, welsh }
}

function healthSceneLineId(scene, side, n) { return `${HEALTH_SCENE_PREFIX}${scene}:${side}-${n}` }

/** `healthscene:<scene>:<i|w>-<n>` → {scene, side, n}; null for anything else. */
function parseHealthSceneLineId(lineId) {
  const raw = String(lineId || '')
  if (!raw.startsWith(HEALTH_SCENE_PREFIX)) return null
  const m = /^(\d+):([iw])-(\d+)$/.exec(raw.slice(HEALTH_SCENE_PREFIX.length))
  return m ? { scene: Number(m[1]), side: m[2], n: Number(m[3]) } : null
}

const spellingsOf = (recordist) => (recordist && (recordist.spellings || [recordist.voiceId])) || []

/**
 * Does this voice read the pod line a scene sentence is built from? It does when that pod line (or a sentence it
 * stands for) is in the voice's own pod lines — the course's cast, unchanged.
 */
function readsPodLine(podLines, podId, line) {
  const id = `${podId}:${line}`
  return (podLines || []).some((l) => (l.kind || 'pod') === 'pod' && (l.id === id || (l.duplicateOf || []).some((d) => d && d.sentenceId === id)))
}

/**
 * This voice's scene lines, queue-shaped, every scene in HEALTH_SCENES order.
 * @param {object} recordist {voiceId, spellings}
 * @param {object} input
 * @param {object[]} input.podLines this voice's pod lines (recordist-queue linesForVoice), recorded ones included
 */
function healthSceneLinesFor(recordist, { podLines = [] } = {}, { scenes = HEALTH_SCENES, dir = SCHEDULE_DIR } = {}) {
  const out = []
  const mine = spellingsOf(recordist)
  for (const entry of scenes) {
    const approved = sceneFile(entry, dir)
    // Aran approved the scene's text ("approved", 2026-12-02); anything else is not put in front of a reader.
    if (approved.status !== 'approved') continue
    const podId = approved.podId
    const courseCode = String(podId).split(':')[0]
    const { intros, welsh } = sceneLinesOf(approved)
    const base = { podId: null, podSlug: null, podTitle: null, speaker: null, courseCode, voiceId: recordist.voiceId, duplicateOf: [], readStyle: 'natural', rerecordWanted: false, kind: HEALTH_SCENE_KIND }
    if (mine.includes(HEALTH_INTRO_VOICE)) {
      intros.forEach((r, i) => out.push({ ...base, id: healthSceneLineId(entry.scene, 'i', i + 1), order: i, text: r.text, knownText: null, role: 'presentation',
        healthScene: { scene: entry.scene, part: 'intro', build: r.build, en: r.en } }))
    }
    welsh.forEach((r, i) => {
      if (!readsPodLine(podLines, podId, r.podLine)) return
      out.push({ ...base, id: healthSceneLineId(entry.scene, 'w', i + 1), order: 10000 + i, text: r.text, knownText: r.en, role: 'target1',
        healthScene: { scene: entry.scene, part: r.part, build: r.build, en: r.en } })
    })
  }
  return out
}

/**
 * The words and filing a parsed scene line stands for — {courseCode, text, role} — or null when there is no such line.
 * Whether it is THIS reader's is the caller's check (the line must be on the reader's own queue).
 */
function resolveHealthSceneLine(parsed, { scenes = HEALTH_SCENES, dir = SCHEDULE_DIR } = {}) {
  if (!parsed) return null
  const entry = scenes.find((s) => s.scene === parsed.scene)
  if (!entry) return null
  const approved = sceneFile(entry, dir)
  if (approved.status !== 'approved') return null
  const { intros, welsh } = sceneLinesOf(approved)
  const row = (parsed.side === 'i' ? intros : welsh)[parsed.n - 1]
  if (!row) return null
  return { courseCode: String(approved.podId).split(':')[0], text: row.text, role: parsed.side === 'i' ? 'presentation' : 'target1' }
}

module.exports = {
  HEALTH_TRACK, HEALTH_CARD_TITLE, HEALTH_SCENE_KIND, HEALTH_SCENE_PREFIX, HEALTH_POD_SECTION, HEALTH_INTRO_VOICE, HEALTH_SCENES,
  isHealthPodLine, healthSectionOf, sceneLinesOf, healthSceneLineId, parseHealthSceneLineId, healthSceneLinesFor, resolveHealthSceneLine, readsPodLine,
}
