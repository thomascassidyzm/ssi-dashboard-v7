/**
 * WHAT A COMPUTER VOICE MAY SAY ON THE KNOWN SIDE OF A WELSH COURSE THAT IS NOT FOR ENGLISH SPEAKERS (cs #855).
 *
 * human-voice-courses.cjs opens the SLOT (isWelshKnownLanguageSlot); this looks at the LINE. Three refusals:
 *   - Welsh words. "The Welsh stays human-recorded" (Tom, r-2026-11-08-welsh-courses-the-welsh-stays-human), so an
 *     introduction that quotes the Welsh is not a computer voice's line, however its language is labelled.
 *   - Tom's clone, on any Welsh course (r-2026-10-13). The voicing policy says so too, but a trial skips that policy.
 *   - Aran's clone: it speaks English only.
 *
 * HOW WELSH IS RECOGNISED. Where the known language is not written in Latin letters (Korean, Japanese), any Latin-letter
 * word is taken for Welsh, except the brand name and capitals-only abbreviations (TV). Where it is (Yoruba, Spanish),
 * letters cannot tell, so the line is compared with the course's own Welsh: an introduction with its LEGO's and seed's
 * Welsh, so it must name its LEGO; a prompt with the course's stored Welsh lines, whole. NOT caught: Welsh respelt in the
 * known language's script (Hangul), and, in a Latin-letter language, Welsh from some other LEGO.
 *
 * THE COURSE ROW HAS THE LAST WORD on which language is the learner's: if courses.known_lang is missing, Welsh, or not the
 * language the course code names, the line is refused (Kai, 2026-12-31: anything unclear is treated as Welsh).
 *
 * Courses for English speakers and non-Welsh courses are never judged here. A line stated to be ENGLISH on one of these
 * courses was already allowed by the English rule; only the Tom-clone bar applies to it.
 */
const { welshCourseOtherKnownLang, sameLanguage } = require('./human-voice-courses.cjs')
const { isTomCloneVoice, WELSH_TOM_MESSAGE } = require('./welsh-no-tom-clone.cjs')
const { ARAN_ENGLISH_CLONE, ARAN_ENGLISH_PRO_CLONE } = require('./aran-clone-standin.cjs')

const bare = (v) => String(v || '').trim().toLowerCase().replace(/^(cartesia|xai|elevenlabs|azure)_/, '')
const isAranClone = (v) => [ARAN_ENGLISH_CLONE, ARAN_ENGLISH_PRO_CLONE].some((a) => bare(a) === bare(v))

const isEnglish = (l) => ['eng', 'en'].includes(String(l || '').trim().toLowerCase().split(/[-_]/)[0])

const words = (t) => String(t || '').normalize('NFC').toLowerCase().replace(/[’ʼ]/g, "'").match(/[\p{L}\p{M}\p{N}]+(?:'[\p{L}\p{M}\p{N}]+)*/gu) || []
const holdsRun = (hay, run) => run.length > 0 && ` ${hay.join(' ')} `.includes(` ${run.join(' ')} `)

/** An unknown script counts as Latin: that is the path that asks for more proof. */
function writtenInLatin(lang) {
  try { return (new Intl.Locale(lang).maximize().script || 'Latn') === 'Latn' } catch { return true }
}

/** Latin-letter words in a line whose language is not written in Latin letters. */
function latinWords(text) {
  const runs = String(text || '').normalize('NFC').match(/[\p{Script=Latin}\p{M}]+/gu) || []
  return runs.filter((w) => /\p{Script=Latin}/u.test(w) && !/^saysomethingin$/i.test(w) && !/^[A-Z]{2,4}$/.test(w))
}

/** The Welsh this line quotes from the pairs given (its LEGO, its seed): a whole pair, or two Welsh words together. Null if none. */
function quotedWelsh(text, pairs) {
  const said = words(text)
  const known = pairs.map((p) => words(p.known_text))
  const quoted = (run) => holdsRun(said, run) && !known.some((k) => holdsRun(k, run)) // a name spelt the same in both is not Welsh speech
  for (const p of pairs) {
    const w = words(p.target_text)
    if (quoted(w)) return w.join(' ')
    for (let i = 0; i + 1 < w.length; i++) if (quoted(w.slice(i, i + 2))) return w.slice(i, i + 2).join(' ')
  }
  return null
}

const refuse = (code, message) => ({ code, message })
const welsh = (courseCode, found) => refuse('WELSH_IN_KNOWN_LINE',
  `${courseCode}: this line has the computer voice saying Welsh ("${found}"). The Welsh stays human-recorded (Tom 2026-11-08); keep it out of the known-language line and play the human clip`)

/** What the voice and the letters alone decide, with no lookup. Null = nothing refused. */
function pureRefusal({ courseCode, text, spokenText = null, voiceId, language = null }) {
  const known = welshCourseOtherKnownLang(courseCode)
  if (!known) return null
  if (isTomCloneVoice(voiceId)) return refuse('VOICE_POLICY', WELSH_TOM_MESSAGE(courseCode, voiceId))
  if (isEnglish(language)) return null
  if (isAranClone(voiceId)) return refuse('VOICE_POLICY', `${courseCode}: ${voiceId} is Aran's clone, which speaks English only`)
  if (writtenInLatin(known)) return null
  const found = [text, spokenText].flatMap(latinWords)
  return found.length ? welsh(courseCode, found.join(' ')) : null
}

/** The whole check, for the one-clip route: the course row's known language (`knownLang`) agrees, pureRefusal, then a Latin-letter language's line against the course's own Welsh. */
async function refusalFor({ courseCode, knownLang, role, text, spokenText = null, voiceId, language = null, legoId = null }, { supabase }) {
  const early = pureRefusal({ courseCode, text, spokenText, voiceId, language })
  const known = welshCourseOtherKnownLang(courseCode)
  if (early || !known || isEnglish(language)) return early
  if (!knownLang || !sameLanguage(knownLang, known)) return refuse('KNOWN_LANGUAGE_UNCLEAR', `${courseCode}: the course's own record gives its known language as "${knownLang || 'nothing'}", not ${known}. Unclear counts as Welsh, so no computer voice may speak it until the record is right`)
  if (!writtenInLatin(known)) return null
  const pairs = async (table, col, value) => {
    const { data, error } = await supabase.from(table).select('known_text, target_text').eq('course_code', courseCode).eq(col, value).limit(1)
    if (error) throw new Error(`${table} unreadable: ${error.message}`)
    return data || []
  }
  const lines = [text, spokenText].filter(Boolean)
  if (role !== 'presentation') {
    for (const line of lines) {
      for (const table of ['course_legos', 'course_practice_phrases', 'course_seeds']) {
        const [row] = await pairs(table, 'target_text', line)
        if (row && words(row.known_text).join(' ') !== words(line).join(' ')) return welsh(courseCode, line)
      }
    }
    return null
  }
  const id = /^S(\d+)L\d+$/.exec(String(legoId || ''))
  const lego = id ? await pairs('course_legos', 'lego_id', legoId) : []
  if (!lego.length) {
    return refuse('WELSH_UNCHECKED', `${courseCode}: name the LEGO this introduction belongs to (legoId). Its language shares the Latin alphabet with Welsh, so it is checked against that LEGO's Welsh before a computer voice may say it`)
  }
  const seed = await pairs('course_seeds', 'seed_number', Number(id[1]))
  for (const line of lines) {
    const found = quotedWelsh(line, [...lego, ...seed])
    if (found) return welsh(courseCode, found)
  }
  return null
}

/** The chokepoint form (tts-service.speak). "(403)" keeps it non-retriable. */
function assertWelshKnownLine(line) {
  const r = pureRefusal(line)
  if (r) throw Object.assign(new Error(`Human-voice content (403): ${r.message}`), { code: r.code })
}

module.exports = { pureRefusal, refusalFor, assertWelshKnownLine, quotedWelsh, latinWords }
