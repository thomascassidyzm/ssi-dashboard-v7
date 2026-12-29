#!/usr/bin/env node
/**
 * breakdown-fine.cjs — author the DRAFT fine-granularity unit map for a pod
 * course, into listening_pod_sentences.atom_map_fine. NO TTS, NO writes to the
 * live atom_map: this is the text-only first step of the Stage-0 fusion-ladder
 * pilot (Aran's model, 2026-07-01/02), so the CUTS can be judged by eye in the
 * Pod Lab before any audio money is spent.
 *
 * THE MODEL — INDEPENDENT MEANING (Tom + Aran, 2026-07-14, supersedes the
 * original breath-group model): units are S-LEGOs — natural, COMPLETE
 * COMMUNICATIVE UNITS (the standalone cognitive-audio unit of meaning; full
 * definition in `docs/pods/pod-ladder-proposal.md` §9b) — never a syntactic
 * fragment that only makes sense glued to its neighbour ("good morning,
 * Sarah" is ONE S-LEGO, never "good"/"morning"/"Sarah"; "are you going to
 * work?" is ONE S-LEGO, never "are you going"/"to work"). The within-sentence
 * grammar-teaching job (showing how a sentence is BUILT from its parts) now
 * belongs to the app's own always-visible tiled breakdown — this audio's only
 * job is to carry the language's correct, natural PROSODIC shape, so a seam
 * exists only where a careful speaker would genuinely pause AND both
 * resulting S-LEGOs are independently meaningful.
 * Canonical statement + rationale: `docs/pods/pod-ladder-proposal.md` §9/§9b.
 * Syllable ceiling (pod-1: C=8) is enforced separately, via '…' inserted
 * into `target_text` itself — see §9a and `tools/insert-ellipsis-seams.cjs`.
 * These seams are where the future Take G (slow gapped take) will breathe.
 * S-LEGOs tile each sentence; punctuation seams are mandatory. The mechanical
 * enforcement/repair gate for this rule is `tools/audit-fine-seams.cjs`,
 * intended to run right after this script on every course it touches.
 *
 *   node tools/breakdown-fine.cjs <course> [lines] --dry [--pod=<slug>]              # preview; no lines = whole pod
 *   node tools/breakdown-fine.cjs <course> <lines> --pod=<slug>                       # save
 *   node tools/breakdown-fine.cjs <course> <lines> --pod=<slug> --restore=<backup>    # put old maps back (add --dry to preview)
 *   e.g. node tools/breakdown-fine.cjs zho_for_eng 25,1,3 --pod=pod-1-new-voices
 *
 * @db-live-write: updates listening_pod_sentences.atom_map_fine on the named lines of the named pod, nothing else (cs #315)
 *
 * SAVING refuses without line numbers and an explicit --pod (the default, pod-1,
 * is the pod learners have). The old maps go to a backup file outside the repo
 * before anything else happens; its path is printed. A line is written only while
 * its words are still the ones the map was made from. Every saved line is read
 * back at the end. Any line not done is listed and the run exits 1.
 *
 * Same skeleton as breakdown-flat.cjs (claude CLI, tiling verification, worker
 * pool, two lines at a time unless BD_CONC says otherwise) minus every render step.
 */
const fs = require('fs')
const { isDeepStrictEqual } = require('util')
const { execFile } = require('child_process')
// The agent login over pg, not supabase-js: the live-database guard refuses supabase-js in a tool marked as a live writer.
const agentDb = require('../services/shared/agent-db.cjs')

const COURSE = process.argv[2]
const ORDERS = (process.argv[3] || '').split(',').map(Number).filter(Boolean)
const dry = process.argv.includes('--dry')
const MODEL = process.env.BD_MODEL || 'opus'
const POD = require('./lib/pod-arg.cjs').parsePod(process.argv)
const restoreArg = process.argv.find((a) => a === '--restore' || a.startsWith('--restore='))
const RESTORE = restoreArg ? restoreArg.slice('--restore='.length) : null
const refuse = (why) => { console.error(`REFUSED, nothing saved: ${why}`); process.exit(1) }
if (!COURSE) { console.error('usage: breakdown-fine.cjs <course> <lines> --pod=<slug> [--dry] [--restore=<backup file>]'); process.exit(1) }
if (restoreArg && !RESTORE) refuse('--restore needs a file: --restore=<backup file>')
if (!dry) {
  if (!/^[1-9]\d*(,[1-9]\d*)*$/.test(process.argv[3] || '')) refuse(`name the lines to save as numbers straight after the course, e.g. 22,24 (got "${process.argv[3] || ''}")`)
  if (!process.argv.some((a) => /^--pod=./.test(a))) refuse('name the pod with --pod=<slug>; the default, pod-1, is the pod learners have')
  const unknown = process.argv.slice(4).filter((a) => !/^--(pod|restore)=./.test(a))
  if (unknown.length) refuse(`not understood: ${unknown.join(' ')}`) // a mistyped --dry must not become a save
}

/** One short connection per read or save: none is left idle while the model thinks. */
async function withDb(fn) {
  const db = await agentDb.connect()
  try { return await fn(db) } finally { await db.end().catch(() => {}) }
}

/** Every row, 1,000 at a time, until an empty page. A failed page throws, so a partial list is never used. */
const readAll = (sql, params) => withDb(async (db) => {
  const rows = []
  for (;;) {
    const page = (await db.query(`${sql} limit 1000 offset ${rows.length}`, params)).rows
    if (!page.length) return rows
    rows.push(...page)
  }
})
const bare = (s) => (s || '').toLowerCase().replace(/[.,!?;:¿¡"'’，。？！、]/g, '').replace(/\s+/g, ' ').trim()
const alnum = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '')
const slug = (s) => bare(s).replace(/\s+/g, '-').replace(/[^\p{L}\p{N}-]/gu, '').slice(0, 64)
const cleanSurface = (s) => String(s || '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').trim()

function claude(prompt) {
  return new Promise((res, rej) => {
    const e = { ...process.env }; delete e.CLAUDECODE
    execFile(process.env.HOME + '/.local/bin/claude', ['--print', '--model', MODEL, prompt], { env: e, maxBuffer: 1 << 22 },
      (err, o) => err ? rej(err) : res(o.trim()))
  })
}

// The learner's KNOWN language from the course code (X_for_KNOWN) — glosses are
// authored in it (wave 3: eng_for_X / X_for_jpn have non-English knowns).
const KNOWN_NAMES = { eng: 'English', jpn: 'Japanese', zho: 'Chinese', spa: 'Spanish', fra: 'French', deu: 'German', ita: 'Italian', por: 'Portuguese', ara: 'Arabic', gle: 'Irish', cym: 'Welsh', rus: 'Russian', nld: 'Dutch', kor: 'Korean', hin: 'Hindi' }
const KNOWN = KNOWN_NAMES[(COURSE.split('_for_')[1] || 'eng').split('_')[0]] || 'the learner\'s language'

const RULES = `You author the phrase breakdown for ONE dialogue TURN — the seams where this pod's audio will pause for a learner. A pause WILL BE SYNTHESIZED at every seam you place (the gapped TTS take inserts one), and each phrase becomes an audio slice paired with its translation — so every seam is a real, audible commitment.
THE MODEL — INDEPENDENT MEANING (Tom + Aran, 2026-07-14): every phrase must be a COMPLETE COMMUNICATIVE UNIT, understandable entirely on its own — never a fragment that only makes sense glued to its neighbour. "good morning, Sarah" is ONE phrase, never "good" / "morning" / "Sarah". "are you going to work?" is ONE phrase, never "are you going" / "to work". The job of showing how a sentence is BUILT from its parts now belongs to the app's own always-visible tiled breakdown (a separate visual feature) — this audio's only job is to carry the language's correct, natural PROSODIC shape.
THE TEST for every seam: could EACH side, heard alone with no other context, be understood as a complete thought a learner might actually say or hear? If either side needs its neighbour to make sense, do NOT split there.
- Most short-to-medium sentences (pod turns run 1–4 sentences of roughly 3–12 words) are ONE phrase, whole — do not split a single clause into its beats.
- The only legitimate split points: (a) a sentence boundary (always a seam); (b) between two INDEPENDENT clauses joined by a coordinator ("and", "but", "so") where each clause would stand alone as a complete statement; (c) a turn-initial interjection/vocative that is itself a complete utterance ("Morning!" / "Right,") ahead of the clause that follows.
- Phrases should also be reasonably SHORT where the sentence genuinely allows it — but never invent a split just to shorten a phrase if neither resulting side would stand alone unaided.
- Never split inside anything spoken as one breath (a fused expression, a verb and its bound particle, a measure word and its noun, a subordinate clause and the verb it depends on). A conjunction or subordinator ALWAYS attaches to the clause it introduces ("mais je ne peux pas parler" is ONE phrase, never "… mais | je ne peux pas").
CROSS-LANGUAGE 1:1 — each phrase's gloss must translate EXACTLY that phrase, no more and no less: no word of meaning may sit in the neighbouring phrase's gloss (if "but" is in this phrase's target, "but" belongs in THIS gloss). A learner will hear the phrase audio against exactly this gloss; any drift between them is a defect.
- Punctuation breaks are MANDATORY seams; a phrase NEVER spans any punctuation mark and NEVER crosses a sentence boundary (. ! ? 。 ！ ？ ؟).
- Phrases must TILE each sentence IN ORDER — their surfaces, concatenated, reconstruct it exactly.
- Snap to the speaking-course LEGO seams below where they fit — they mark units this course's learners already own.
- Each phrase is glossed with its LITERAL/contextual meaning in natural ${KNOWN} a learner instantly understands (the ACTUAL contextual sense, not a dictionary lump) — the learner's own language is ${KNOWN}; never gloss in any other language. Word-order of the gloss follows the TARGET's construction where that helps show how the target builds the idea.
- Proper nouns / NAMES → source "name", gloss null.
Output ONLY JSON: {"atoms":[{"target":"...","gloss":"... or null","source":"lego|llm|name"}]}`

// Tiling + boundary check: units must exactly tile EACH sentence in order.
// Comparison is MARK-INSENSITIVE (NFC, then letters/digits only): models habitually strip
// Arabic/Farsi combining diacritics (tanween etc.) from returned chunks — a normalisation
// artefact, not a bad seam; base letters must still tile exactly. On success each unit's
// surface is SNAPPED back to the verbatim source span, so dropped diacritics come back and
// nothing the model invented is ever stored. Returns snapped units, or null on mismatch.
const cmp = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
function tileAndSnap(units, targetText) {
  const sents = String(targetText).split(/(?<=[.!?。！？…؟])/).map((raw) => {
    const nfc = raw.normalize('NFC')
    let keep = ''; const map = []
    for (let i = 0; i < nfc.length; i++) {
      const c = cmp(nfc[i])
      for (let k = 0; k < c.length; k++) { keep += c[k]; map.push(i) }
    }
    return { raw: nfc, keep, map }
  }).filter((x) => x.keep)
  let si = 0, pos = 0
  const out = []
  for (const u of units) {
    const ua = cmp(u.target)
    if (!ua) continue
    if (si >= sents.length) return null
    const s = sents[si]
    if (s.keep.slice(pos, pos + ua.length) !== ua) return null
    let end = s.map[pos + ua.length - 1] + 1
    while (end < s.raw.length && /\p{M}/u.test(s.raw[end])) end++ // chunk-final combining marks ride along
    out.push({ ...u, target: s.raw.slice(s.map[pos], end).trim() })
    pos += ua.length
    if (pos === s.keep.length) { si++; pos = 0 }
  }
  return si === sents.length && pos === 0 ? out : null
}

const readLines = () => readAll(
  `select id, global_order, target_text, known_text, atom_map_fine from listening_pod_sentences
   where pod_id = $1 ${ORDERS.length ? 'and global_order = any($2::int[])' : ''} order by global_order, id`,
  ORDERS.length ? [`${COURSE}:${POD}`, ORDERS] : [`${COURSE}:${POD}`])

/** The lines' maps as they stand, on disk outside the repo and checked, before any save. Throws if it cannot. */
function backup(rows) {
  const { evidencePath } = require('./lib/evidence-path.cjs')
  const file = evidencePath(`tools/breakdown-fine/${COURSE}_${POD}/before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  const body = { podId: `${COURSE}:${POD}`, rows: rows.map(({ id, global_order, target_text, atom_map_fine }) => ({ id, global_order, target_text, atom_map_fine: atom_map_fine ?? null })) }
  fs.writeFileSync(file, JSON.stringify(body, null, 1), { flag: 'wx' })
  if (!isDeepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')), body)) throw new Error(`backup ${file} does not read back as written`)
  console.log(`BACKUP of ${rows.length} old map(s): ${file}`)
}

/** One line's map, only while the line still has the words the map belongs to. */
async function save(s, map) {
  const { rowCount } = await withDb((db) => db.query(
    'update listening_pod_sentences set atom_map_fine = $1::jsonb where id = $2 and target_text = $3',
    [map === null ? null : JSON.stringify(map), s.id, s.target_text]))
  if (rowCount !== 1) throw new Error('nothing written: the line is gone or its words changed during the run')
}

/** Read the saved lines again, list everything not done, and exit: 0 only when every line asked for is done. */
async function finish(sents, saved, notDone) {
  if (saved.size) {
    let now = null
    try { now = new Map((await readLines()).map((r) => [r.id, r])) } catch (e) { console.log(`READ BACK FAILED: ${e.message}`) }
    let same = 0
    for (const s of sents.filter((x) => saved.has(x.id))) {
      const row = now && now.get(s.id)
      if (row && isDeepStrictEqual(row.atom_map_fine ?? null, saved.get(s.id))) same++
      else notDone.set(s.global_order, 'saved, but not confirmed by reading it back')
    }
    console.log(`READ BACK: ${same} of ${saved.size} saved line(s) hold the map just written`)
  }
  const found = new Set(sents.map((s) => s.global_order))
  for (const o of ORDERS) if (!found.has(o)) notDone.set(o, 'no such line in this pod')
  if (!sents.length && !ORDERS.length) console.log(`${COURSE}:${POD} has no lines`)
  if (notDone.size) console.log(`NOT DONE (${notDone.size}):\n${[...notDone].sort((a, b) => a[0] - b[0]).map(([o, why]) => `  S${o}: ${why}`).join('\n')}`)
  process.exit(notDone.size || !sents.length ? 1 : 0)
}

async function restore() {
  const old = JSON.parse(fs.readFileSync(RESTORE, 'utf8'))
  if (old.podId !== `${COURSE}:${POD}`) refuse(`${RESTORE} is a backup of ${old.podId}, not ${COURSE}:${POD}`)
  const byId = new Map(old.rows.map((r) => [r.id, r]))
  const sents = await readLines()
  const saved = new Map(), notDone = new Map()
  if (!dry && sents.length) backup(sents)
  let stopped = false
  for (const s of sents) {
    const o = byId.get(s.id)
    if (stopped) notDone.set(s.global_order, 'not reached')
    else if (!o || o.atom_map_fine === undefined) notDone.set(s.global_order, 'not in the backup file')
    else if (o.target_text !== s.target_text) notDone.set(s.global_order, 'its words have changed since the backup')
    else if (dry) console.log(`S${s.global_order}: ${isDeepStrictEqual(s.atom_map_fine ?? null, o.atom_map_fine) ? 'already holds the old map' : 'would be put back'}`)
    else {
      try { await save(s, o.atom_map_fine); saved.set(s.id, o.atom_map_fine); console.log(`S${s.global_order}: ✓ old map put back`) } catch (e) { stopped = true; notDone.set(s.global_order, e.message) }
    }
  }
  await finish(sents, saved, notDone)
}

;(async () => {
  if (RESTORE) return restore()
  const legos = await readAll('select id, target_text, known_text from course_legos where course_code = $1 order by id', [COURSE])
  const inv = legos.filter(l => l.target_text && l.known_text).map(l => ({ t: l.target_text, k: l.known_text, b: bare(l.target_text) }))
  const sents = await readLines()
  const saved = new Map(), notDone = new Map()
  if (!dry && sents.length) backup(sents)

  // "flag over-long phrases" (Aran, 2026-07-14): short phrases self-combine
  // naturally by the final double-repeat, so a phrase this script authors
  // wordier than a natural independent clause is worth a human glance, even
  // though it isn't rejected outright (a genuinely long independent clause is
  // still valid — this is a flag, not a gate).
  // FOUNDER CEILING (docs/pods/pod-ladder-proposal.md §9a, 2026-07-16): a unit
  // over its pod's syllable ceiling (pod-1, the core pod: C=8; topic pods: C=12) is where
  // the '…' ellipsis-authoring pass (tools/insert-ellipsis-seams.cjs) forces a
  // breathing mark in target_text — this word-count flag is a cheap proxy,
  // not the ceiling gate itself (no general-purpose cross-language syllable
  // counter exists here).
  // Copies of the core pod count as core: pod-1-new-voices, pod-1-231, and the parked slug 'unrecorded'. pod-10 does not.
  const CEILING_WORDS = /^(pod-1|unrecorded)(-|$)/.test(POD) ? 6 : 9 // C=8 syllables → ~6 words for the core pod-1, C=12 → ~9 words for topic pods (rough proxy)
  const CJK_RE = /[぀-ヿ㐀-䶿一-鿿가-힯]/
  const isOverlong = (t) => CJK_RE.test(t) ? [...t].filter(c => /\p{L}/u.test(c)).length > CEILING_WORDS * 1.6 : t.trim().split(/\s+/).filter(Boolean).length > CEILING_WORDS

  let ok = 0, tilefail = 0, overlong = 0, stopped = false
  async function processTurn(s) {
    const sb = ' ' + bare(s.target_text) + ' '
    const matches = inv.filter(l => l.b.length >= 2 && sb.includes(l.b)).sort((a, c) => c.b.length - a.b.length).slice(0, 24).map(l => `  "${l.t}" = ${l.k}`)
    const prompt = `${RULES}\n\nSPEAKING-COURSE LEGO UNITS present:\n${matches.join('\n') || '  (none)'}\n\nTURN (${COURSE}):\ntarget: ${s.target_text}\nknown:  ${s.known_text}\n\nJSON only:`
    let plan
    try { const o = await claude(prompt); plan = JSON.parse(o.slice(o.indexOf('{'), o.lastIndexOf('}') + 1)) } catch (e) { console.log(`S${s.global_order}: PARSE FAIL`); notDone.set(s.global_order, 'PARSE FAIL (no usable answer from the model)'); return }
    let units = (plan.atoms || []).map(a => ({ ...a, target: cleanSurface(a.target) })).filter(a => alnum(a.target))
    units = tileAndSnap(units, s.target_text)
    if (!units || !units.length) {
      console.log(`S${s.global_order}: ✗ TILING/BOUNDARY MISMATCH — skipped`)
      notDone.set(s.global_order, 'TILING/BOUNDARY MISMATCH')
      tilefail++; return
    }
    const map = units.map(a => {
      const t = String(a.target).trim()
      const isName = a.source === 'name' || !a.gloss
      return {
        kind: isName ? 'passthrough' : 'atom',
        gloss: isName ? null : String(a.gloss).trim(),
        lego_key: isName ? null : `s${s.global_order}-${slug(t)}`,
        target_surface: t,
        target_start_ms: null,
        target_end_ms: null,
      }
    })
    if (!dry) {
      if (stopped) { notDone.set(s.global_order, 'not saved: an earlier line failed'); return }
      await save(s, map)
      saved.set(s.id, map)
    }
    const longFlags = units.filter(a => isOverlong(a.target))
    if (longFlags.length) overlong++
    console.log(`S${s.global_order}: ✓ ${map.length} units — ${units.map(a => a.gloss ? a.target : a.target + '(name)').join(' | ')}${longFlags.length ? `  ⚠ OVERLONG: ${longFlags.map(a => `"${a.target}"`).join(', ')}` : ''}`)
    ok++
  }
  const CONC = Math.max(1, Math.floor(Number(process.env.BD_CONC)) || 2)
  let next = 0
  // A failed save stops new lines; the other one in flight ends cleanly, so the final list is the whole truth.
  const worker = async () => {
    while (next < sents.length) {
      const s = sents[next++]
      if (stopped) { notDone.set(s.global_order, 'not reached: an earlier line failed'); continue }
      try { await processTurn(s) } catch (e) { stopped = true; notDone.set(s.global_order, e.message) }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONC, sents.length) }, worker))
  console.log(`\n${dry ? '[DRY] ' : ''}${COURSE}:${POD}: ${ok} authored → atom_map_fine, ${tilefail} tiling-fail, ${overlong} turn(s) with an overlong phrase (flagged, not rejected).`)
  await finish(sents, saved, notDone)
})().catch(e => { console.error('ERR:', e.message); process.exit(1) })
