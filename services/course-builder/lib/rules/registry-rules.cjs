'use strict'
/**
 * The rule families the registry ADDS (popty-only chain link 1) on top of the #447 families (families-447.cjs) and
 * the nightly families (detectors.cjs). Same input shape as both: a copy-read dump D
 *   { course, seeds: [{ n, known, target, legos: [{ id, idx, type, is_new, known, target,
 *       phrases: [{ id, pos, type: 'lego_debut'|'build'|'use'|'component', known, target }] }] }] }
 * so one function serves the write gate (a one-seed D built from the submission) and the nightly scan (the course).
 * Pure: no database, no network. Output { hits: { family: [hit] } }.
 *
 * Tom's grammar bar (2026-12-08): "there can be no grammar errors in either language… CAN be a little forced, or a
 * little formal… must NOT BE WRONG… must be understandable". The en_grammar family is the part of that bar a rule
 * can check without judgement; everything else is the jury's (rule-registry.cjs JURY slot, filled by link 4).
 */
const path = require('path')
const R = path.resolve(__dirname, '../../../..')
const { normalizeForZUT, normalizeForContainment, checkWordContainment } = require(R + '/services/course-builder/lib/text-normalization.cjs')
const { isChinese, getTargetLang, getKnownLang } = require(R + '/services/course-builder/lib/language-config.cjs')

// The law (Tom 2026-06-16, canon floor): every debut LEGO gets >= 4 BUILD + >= 5 USE, ALWAYS. S1L1 and S1-S3 keep the
// builder's early ramp (phraseFloor in phrase-structure.cjs, which stays 3/5 from S4 for the kai-loop's clash pass).
function lawFloor(seedNumber, legoIndex) {
  if (seedNumber === 1 && legoIndex === 1) return { minBuild: 0, minUse: 0 }
  if (seedNumber <= 3) return { minBuild: 1, minUse: 1 }
  return { minBuild: 4, minUse: 5 }
}

const toks = (t) => (String(t || '').toLowerCase().replace(/[’‘]/g, "'").match(/[\p{L}\p{M}\p{N}]+(?:'[\p{L}\p{M}]+)*/gu) || [])

// A construction-feature debut (ralph "Intention-units vs construction-features"): auxiliaries, copula, negated
// auxiliaries and articles never debut alone; they live inside an M-LEGO carrier. Pronouns are bare_function_lego's.
const FEATURE_WORDS = new Set(['do', 'does', 'did', "don't", "doesn't", "didn't", 'am', 'is', 'are', 'was', 'were', 'be', 'been', "isn't", "aren't", "wasn't", "weren't", 'the', 'a', 'an'])

// Filler templates: a time/place word bolted onto a frame that cannot carry it. Each carries its known positive
// (eng_for_zho / eng_for_kor live rows, #447 scan) and is calibrated at load.
const FILLER = [
  { id: 'time_bolt', re: /\bnext (month|week|year) (now|soon|here|today)\b|\b(last|this) (week|month|night) (tomorrow|next)\b/i, kp: 'Would you like to come with us next month now?' },
  { id: 'frame_bolt', re: /^(have you (seen|heard)|can you tell me|can i ask( you)?|could you( say| explain)?|do you mind if)( (now|here|today|anywhere))?\?$/i, kp: 'Have you seen here?' },
  { id: 'statement_order_question', re: /^what (your|his|her|their|our) (name|job|address) (is|are)\??$/i, kp: 'What your name is?' },
]
for (const f of FILLER) if (!f.re.test(f.kp)) throw new Error(`registry-rules: filler ${f.id} misses its known positive`)

// Deterministic English grammar (Tom's bar, the checkable part). Each rule names a form that is WRONG, never merely
// unidiomatic; each carries its known positive and is calibrated at load.
const MODALS = 'can|could|must|should|would|might|may|shall|will'
const BAD_AFTER_AUX = 'went|said|saw|came|made|took|got|gave|knew|thought|wrote|spoke|ate|drank|was|were|is|has|goes|does|wants|likes|speaks|knows|needs|lives|works|says|comes|makes|takes|gets'
const EN_GRAMMAR = [
  { id: 'pronoun_be', re: /\bi (is|are)\b|\b(he|she|it) (are|am)\b|\b(you|we|they) (is|am)\b/i, kp: 'he are happy' },
  { id: 'modal_to', re: new RegExp(`(?<!\\b(the|a|free|own|good|ill) )\\b(${MODALS})( not|n't)? to\\b`, 'i'), kp: 'I can to speak' },
  { id: 'aux_inflected', re: new RegExp(`\\b(${MODALS}|do|does|did|don't|doesn't|didn't|can't|won't|couldn't|wouldn't|shouldn't)( not)? (${BAD_AFTER_AUX})\\b`, 'i'), kp: "I didn't went" },
  { id: 'third_dont', re: /\b(he|she|it) don'?t\b/i, kp: "she don't know" },
  { id: 'a_before_vowel', re: /\ba (?!one\b|once\b|eu|uni|use|usu|ur|ut)[aeio][a-z]*/i, kp: 'a apple' },
  { id: 'an_before_consonant', re: /\ban (?!hour|honest|hon|heir|herb)[bcdfgjklmnpqrstvwxz][a-z]*/i, kp: 'an book' },
  { id: 'doubled_word', re: /\b(?!(that|had|is|very|no|bye|so|really|ha|now|go|knock|well|many|more|again|far|long|bit|day|year|step|little|over|round|on|out|tut|chop|night|there|yes)\b)([a-z]+) \2\b/i, kp: 'I want want to go' },
]
for (const g of EN_GRAMMAR) if (!g.re.test(g.kp)) throw new Error(`registry-rules: en_grammar ${g.id} misses its known positive`)

function englishSides(course) {
  const t = getTargetLang(course), k = getKnownLang(course)
  return [...(k === 'eng' || k.startsWith('eng') ? ['known'] : []), ...(t === 'eng' ? ['target'] : [])]
}

function enGrammar(text) {
  const s = String(text || '').replace(/[’‘]/g, "'")
  return EN_GRAMMAR.filter((g) => g.re.test(s)).map((g) => g.id)
}

function run(D) {
  const course = D.course
  const spaceless = isChinese(course)
  const zk = (t) => normalizeForZUT(String(t || ''), false)
  const zt = (t) => normalizeForZUT(String(t || ''), spaceless)
  const short = (id) => String(id).replace(course + ':', '')
  const contains = (lt, pt) => spaceless ? normalizeForContainment(pt).replace(/\s/g, '').includes(normalizeForContainment(lt).replace(/\s/g, '')) : checkWordContainment(lt, pt)
  const en = englishSides(course)
  const H = {}; const add = (k, o) => (H[k] ||= []).push(o)

  for (const s of D.seeds) {
    const newLegos = s.legos.filter((l) => l.is_new)
    // seed_is_use — the seed sentence is played as a USE row (canon P26; the builder now appends it by construction).
    if (newLegos.length) {
      const key = zk(s.known) + ' | ' + zt(s.target)
      const hasUse = newLegos.some((l) => l.phrases.some((p) => p.type === 'use' && zk(p.known) + ' | ' + zt(p.target) === key))
      if (!hasUse) add('seed_is_use', { seed: s.n, known: s.known, target: s.target })
    }
    for (const l of newLegos) {
      const played = l.phrases.filter((p) => p.type === 'build' || p.type === 'use')
      // law_floor — 4 BUILD + 5 USE from S4, counting only rows that carry the LEGO and are not the bare LEGO.
      const fl = lawFloor(s.n, l.idx)
      const counts = (type) => played.filter((p) => p.type === type && contains(l.target, p.target) && zt(p.target) !== zt(l.target)).length
      const b = counts('build'), u = counts('use')
      if (b < fl.minBuild || u < fl.minUse) add('law_floor', { id: l.id, builds: b, uses: u, floor: fl, known: l.known, target: l.target })
      // bare_feature_debut — a single-word NEW LEGO that is a construction feature (English side).
      for (const side of en) { const w = toks(l[side]); if (w.length === 1 && FEATURE_WORDS.has(w[0])) add('bare_feature_debut', { id: l.id, side, known: l.known, target: l.target }) }
      for (const p of played) for (const side of en) {
        const text = String(p[side] || '').trim()
        const f = FILLER.filter((x) => x.re.test(text)).map((x) => x.id)
        if (f.length) add('filler_template', { id: short(p.id), type: p.type, side, templates: f, known: p.known, target: p.target })
        const g = enGrammar(text)
        if (g.length) add('en_grammar', { id: short(p.id), type: p.type, side, rules: g, known: p.known, target: p.target })
      }
    }
    for (const side of en) { const g = enGrammar(s[side]); if (g.length) add('en_grammar', { id: 'S' + String(s.n).padStart(4, '0'), type: 'seed', side, rules: g, known: s.known, target: s.target }) }
  }
  return { hits: H }
}

module.exports = { run, lawFloor, enGrammar, englishSides, FEATURE_WORDS, FILLER, EN_GRAMMAR }
