/**
 * Gender Haiku Service
 *
 * Uses Claude Haiku to produce gender-appropriate text for TTS audio generation.
 * Replaces the regex-based gender-analyzer + gender-expansion-service pipeline
 * which fails fundamentally for French (avoir bug, irregular forms, syntax-blind).
 *
 * Cost: ~$0.03 per 300-seed course. Latency: ~5 seconds as pre-processing before TTS.
 *
 * @module gender-haiku-service
 */

const { claudeChat } = require('./shared/claude-cli.cjs')
const { guardSpeakerForm } = require('./shared/speaker-agreement-guard.cjs')

// Languages with grammatical gender that affects 1st-person predicate forms.
// (i.e. female speaker says different forms than male speaker for "I am tired",
// "I have gone", etc.) Per-course override coming in a later pass; this is the
// fallback list for courses without a stored `needs_gender_prep` flag.
const GENDERED_LANGUAGES = [
  // Romance
  'spa', 'ita', 'por', 'fra', 'cat', 'ron',
  // Slavic (past tense + adjectives gendered)
  'pol', 'ces', 'slk', 'hrv', 'rus', 'ukr', 'bul', 'mkd',
  // Hellenic
  'ell',
  // Baltic
  'lav', 'lit',
  // Other Indo-European
  'isl', 'hin', 'nep', 'ben', 'guj', 'pan', 'urd', 'mar',
  // Semitic
  'ara', 'heb',
]

const LANG_NAMES = {
  spa: 'Spanish', ita: 'Italian', por: 'Portuguese', fra: 'French',
  cat: 'Catalan', ron: 'Romanian',
  pol: 'Polish', ces: 'Czech', slk: 'Slovak', hrv: 'Croatian',
  rus: 'Russian', ukr: 'Ukrainian', bul: 'Bulgarian', mkd: 'Macedonian',
  ell: 'Greek',
  lav: 'Latvian', lit: 'Lithuanian',
  isl: 'Icelandic', hin: 'Hindi', nep: 'Nepali', ben: 'Bengali',
  guj: 'Gujarati', pan: 'Punjabi', urd: 'Urdu', mar: 'Marathi',
  ara: 'Arabic', heb: 'Hebrew',
}

const BATCH_SIZE = 50
const MAX_CONCURRENCY = 5

/**
 * Build the prompt for a batch of phrases
 */
function buildPrompt(items, language, role) {
  const langName = LANG_NAMES[language]
  const gender = role === 'target1' ? 'female' : 'male'

  // The known-side meaning travels with each phrase (cs #974): a bare "pronto" or "divertito" cannot say whether it is
  // about "I" or "you"; "did you have a good time" can.
  const numberedPhrases = items.map((item, i) => {
    const k = (item.known || []).filter(Boolean)
    return `${i + 1}. ${item.text}${k.length ? `   [meaning: ${k.slice(0, 3).join(' | ')}]` : ''}`
  }).join('\n')

  if (language === 'ara') {
    return buildArabicPrompt(numberedPhrases, gender)
  }

  return buildRomancePrompt(numberedPhrases, langName, gender)
}

function buildRomancePrompt(numberedPhrases, langName, gender) {
  return `You adjust ${langName} text so it sounds natural when spoken by a ${gender} speaker.

The ONLY thing you may change is grammatical agreement with the first-person speaker (je/I). Kai's rule: a female form only applies where the word refers back to the speaker.

- Adjectives describing the speaker: je suis content→contente, sono pronto→pronta, estoy cansado→cansada
- Past participles with être/essere/estar where the subject is "I": je suis allé→je suis allée, sono andato→sono andata
- A fragment with no subject ("fatigué", "tranquillo") ONLY when its [meaning] shows it is about "I" ("I'm tired"). No meaning, or a meaning about anyone else ("brave to say it", "calm"): leave it.

You must NOT change:
- 2nd person — the person spoken TO (tu/Lei/voi, tú/usted, tu/vous, você): "sei pronto?", "ti sei divertito?", "sarai pronto", "¿estás seguro?", "tu es prêt ?" stay exactly as written
- "We" (noi/nous/nosotros/nós): "non siamo perfetti", "ci siamo trasferiti", "nous sommes prêts" stay masculine plural — a mixed or unknown group
- Third-person references: "mon ami", "elle est contente", "il est parti", "è troppo stanco", "non sono perfetti" (they), "era sicuro" — leave exactly as-is
- Adverbs that look like adjectives: "solo quiero" (just), "lo rápido que" (how quickly)
- Grammar errors — do NOT fix conjugations, spelling, or agreement with non-speaker nouns
- Words like "monsieur"/"madame", "homme"/"femme" — these refer to other people
- Meaning, word order, or word count — the output must have identical words except for speaker-agreement morphology
- Past participles with avoir — these do NOT agree with the speaker (French rule)
- Adjectives or participles on anyone or anything else: "I am tired" takes the female form, "the tired man" stays masculine. Only a word that agrees with / refers back to the speaker changes.

If no speaker-agreement change is needed, or you cannot tell who the word is about, return the original text EXACTLY as given, character for character. The [meaning] is context only: never copy it into the answer.

Phrases:
${numberedPhrases}

Respond with JSON only, no markdown: {"results": [{"i": 1, "t": "adjusted or original"}, ...]}`
}

function buildArabicPrompt(numberedPhrases, gender) {
  return `You adjust Arabic text so it sounds natural when spoken by a ${gender} speaker.

The ONLY things you may change are grammatical forms that must agree with the first-person speaker (أنا). Kai's rule: a female form only applies where the word refers back to the speaker.

- Predicate adjectives describing the speaker: أنا سعيد→أنا سعيدة, أنا مستعد→أنا مستعدة (for female)
- Active/passive participles used as predicates about the speaker: أنا مسافر→أنا مسافرة, أنا متأكد→أنا متأكدة (for female)
- Standalone adjective fragments whose [meaning] is about "I": "متعب" [meaning: I'm tired] → "متعبة" (for female)

You must NOT change:
- Verb conjugations — Arabic 1st person past (ـتُ) and present (أ) do NOT change for gender
- Third-person references — هو سعيد, هي جميلة, صديقي — leave exactly as-is
- 2nd person forms — do NOT change أنتَ/أنتِ or verb forms addressing someone else ("are you ready?" stays masculine)
- "We" (نحن) forms — a mixed or unknown group stays masculine
- A fragment with no subject ONLY changes when its [meaning] shows it is about "I"
- Adjectives or participles on anyone or anything else: "I am tired" takes the female form, "the tired man" (الرجل المتعب) stays masculine. Only a word that agrees with / refers back to the speaker changes.
- Grammar errors — do NOT fix anything unrelated to speaker-agreement
- Meaning, word order, or word count — output must have identical words except for speaker-agreement morphology

If no speaker-agreement change is needed, or you cannot tell who the word is about, return the original text EXACTLY as given, character for character. The [meaning] is context only: never copy it into the answer.

Phrases:
${numberedPhrases}

Respond with JSON only, no markdown: {"results": [{"i": 1, "t": "adjusted or original"}, ...]}`
}

/**
 * Parse Haiku's JSON response, with regex fallback
 */
function parseResponse(content) {
  // Try direct JSON parse first
  try {
    return JSON.parse(content)
  } catch {
    // Fallback: extract JSON object from response (handles markdown code blocks)
    const match = content.match(/\{[\s\S]*\}/)
    if (match) {
      try {
        return JSON.parse(match[0])
      } catch {
        return null
      }
    }
    return null
  }
}

/**
 * Call Haiku for a single batch of items (all same language + role)
 *
 * @param {Array<{text: string}>} items - Phrases to process
 * @param {string} language - Language code
 * @param {string} role - 'target1' (female) or 'target2' (male)
 * @returns {Array<{text: string, expandedText: string, wasModified: boolean}>}
 */
async function callHaikuBatch(items, language, role, opts = {}) {
  try {
    const prompt = buildPrompt(items, language, role)

    const content = await claudeChat(prompt, { model: 'sonnet', overspill: !!opts.overspill })
    const parsed = parseResponse(content)

    if (!parsed?.results || !Array.isArray(parsed.results)) {
      // A reply that is not the JSON asked for used to fail with NO reason, so the refusal read a bare "expansion
      // model failed" (cs #530: still the case after the picker fix). The reply's head now travels to the refusal.
      const head = String(content || '').replace(/\s+/g, ' ').trim().slice(0, 160)
      console.warn(`[GenderHaiku] Failed to parse response, returning originals: ${head || '(empty reply)'}`)
      return items.map(item => ({
        text: item.text,
        expandedText: item.text,
        wasModified: false,
        failed: true,
        error: `model reply was not the JSON asked for: ${head || '(empty reply)'}`
      }))
    }

    // Map results back by index
    const resultMap = new Map()
    for (const r of parsed.results) {
      resultMap.set(r.i, r.t)
    }

    return items.map((item, idx) => {
      const expanded = resultMap.get(idx + 1) // 1-indexed in prompt
      if (expanded && expanded !== item.text) {
        // THE SPEAKER-ONLY CHECK (cs #974, shared/speaker-agreement-guard.cjs): the model's reading keeps only the
        // changes that agree with "I"; you / he / she / we / avere-participles go back to the text as written, and a
        // change it cannot place is reverted and flagged — never guessed.
        const g = guardSpeakerForm({ language, original: item.text, variant: expanded, knownTexts: item.known || [] })
        if (g.reverted.length || g.flags.length) {
          console.log(`[GenderHaiku] guard ${language}/${role} "${item.text}": model "${expanded}" -> ${g.form ? `"${g.form}"` : 'as written'}; ` +
            g.reverted.map(r => `${r.change} (${r.why})`).join('; '))
        }
        const guard = { kept: g.kept, reverted: g.reverted, flags: g.flags }
        if (g.form) return { text: item.text, expandedText: g.form, wasModified: true, guard }
        return { text: item.text, expandedText: item.text, wasModified: false, guard }
      }
      return { text: item.text, expandedText: item.text, wasModified: false }
    })
  } catch (apiError) {
    console.error('[GenderHaiku] API error:', apiError.message)
    return items.map(item => ({
      text: item.text,
      expandedText: item.text,
      wasModified: false,
      failed: true,
      // WHY it failed travels to the refusal (cs #513·AW, 14 Dec): ALL_ACCOUNTS_OFF read as "expansion model failed".
      error: String(apiError.message || apiError).slice(0, 200)
    }))
  }
}

/**
 * Batch gender expand for all items. Pre-processes before TTS generation.
 *
 * @param {Array<{text: string, language: string, role: string}>} items
 * @returns {Promise<Map<string, {expandedText: string, wasModified: boolean}>>}
 *   Map keyed by `${text}|${language}|${role}`
 */
async function batchGenderExpand(items, opts = {}) {
  const resultMap = new Map()

  if (!items || items.length === 0) return resultMap

  // Filter to gendered languages only
  const gendered = items.filter(item =>
    GENDERED_LANGUAGES.includes(item.language) &&
    (item.role === 'target1' || item.role === 'target2')
  )

  if (gendered.length === 0) return resultMap

  // Deduplicate by text|language|role
  const uniqueMap = new Map()
  for (const item of gendered) {
    const key = `${item.text}|${item.language}|${item.role}`
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, item)
    }
  }
  const uniqueItems = [...uniqueMap.values()]

  // Group by language + role (each batch must be same language + role for prompt)
  const groups = new Map()
  for (const item of uniqueItems) {
    const groupKey = `${item.language}|${item.role}`
    if (!groups.has(groupKey)) {
      groups.set(groupKey, [])
    }
    groups.get(groupKey).push(item)
  }

  // Build all batch calls
  const batchCalls = []
  for (const [groupKey, groupItems] of groups) {
    const [language, role] = groupKey.split('|')
    // Split into batches of BATCH_SIZE
    for (let i = 0; i < groupItems.length; i += BATCH_SIZE) {
      const batch = groupItems.slice(i, i + BATCH_SIZE)
      batchCalls.push({ batch, language, role })
    }
  }

  // Execute with concurrency limit
  const results = []
  console.log(`[GenderHaiku] ${batchCalls.length} batches to process (${uniqueItems.length} unique items, concurrency=${MAX_CONCURRENCY})`)
  for (let i = 0; i < batchCalls.length; i += MAX_CONCURRENCY) {
    const concurrent = batchCalls.slice(i, i + MAX_CONCURRENCY)
    const batchResults = await Promise.all(
      concurrent.map(({ batch, language, role }) =>
        callHaikuBatch(batch, language, role, opts).then(res =>
          res.map((r, idx) => ({ ...r, language, role, key: `${batch[idx].text}|${language}|${role}` }))
        )
      )
    )
    results.push(...batchResults.flat())
    if ((i / MAX_CONCURRENCY) % 10 === 0) {
      console.log(`[GenderHaiku] Progress: ${Math.min(i + MAX_CONCURRENCY, batchCalls.length)}/${batchCalls.length} batches`)
    }
  }

  // Build the result map
  for (const r of results) {
    resultMap.set(r.key, {
      expandedText: r.expandedText,
      wasModified: r.wasModified,
      // The reason rides with the failure (cs #551): dropping it here is why the refusal read a bare
      // "the expansion model failed" after #513 and #530 had already made callHaikuBatch carry it.
      ...(r.failed ? { failed: true, error: r.error || null } : {}),
      ...(r.guard ? { guard: r.guard } : {})
    })
  }

  return resultMap
}

/**
 * Single-item wrapper for backwards compatibility
 *
 * @param {string} text
 * @param {string} language
 * @param {string} role
 * @returns {Promise<{originalText: string, expandedText: string, wasModified: boolean}>}
 */
async function analyzeAndExpand(text, language, role) {
  if (!text || !GENDERED_LANGUAGES.includes(language) || (role !== 'target1' && role !== 'target2')) {
    return { originalText: text || '', expandedText: text || '', wasModified: false }
  }

  const map = await batchGenderExpand([{ text, language, role }])
  const key = `${text}|${language}|${role}`
  const result = map.get(key)

  return {
    originalText: text,
    expandedText: result?.expandedText || text,
    wasModified: result?.wasModified || false
  }
}

/**
 * Process all unique target texts for a course and store gender expansions in DB.
 * Idempotent: clears existing rows for the course and reprocesses.
 *
 * @param {string} courseCode
 * @param {object} supabase - Supabase client
 * @returns {Promise<{total: number, modified: number, elapsed: number}>}
 */
async function processAndStore(courseCode, supabase) {
  const start = Date.now()

  // Get course info
  const { data: course, error: courseErr } = await supabase
    .from('courses')
    .select('target_lang')
    .eq('course_code', courseCode)
    .single()

  if (courseErr || !course) {
    throw new Error(`Course not found: ${courseCode}`)
  }

  const language = course.target_lang
  if (!GENDERED_LANGUAGES.includes(language)) {
    throw new Error(`Language ${language} is not gendered (supported: ${GENDERED_LANGUAGES.join(', ')})`)
  }

  // Collect all unique target texts from phrases, LEGOs, and seeds
  const textSet = new Set()

  const knownOf = new Map() // target text -> known texts it is paired with (context for the model and the guard)
  for (const table of ['course_practice_phrases', 'course_legos', 'course_seeds']) {
    const { data } = await supabase.from(table).select('target_text, known_text').eq('course_code', courseCode)
    for (const r of data || []) {
      if (!r.target_text) continue
      textSet.add(r.target_text)
      if (r.known_text) { const k = knownOf.get(r.target_text) || new Set(); k.add(r.known_text); knownOf.set(r.target_text, k) }
    }
  }

  const uniqueTexts = [...textSet]
  console.log(`[GenderHaiku] Processing ${uniqueTexts.length} unique texts for ${courseCode}`)

  // Build items for both roles
  const allItems = []
  for (const text of uniqueTexts) {
    const known = [...(knownOf.get(text) || [])].slice(0, 10)
    allItems.push({ text, language, role: 'target1', known }) // female
    allItems.push({ text, language, role: 'target2', known }) // male
  }

  // Call Haiku for all items
  const resultMap = await batchGenderExpand(allItems)

  // Build rows: only store texts where at least one gender form differs
  const rows = []
  for (const text of uniqueTexts) {
    const fKey = `${text}|${language}|target1`
    const mKey = `${text}|${language}|target2`
    const fResult = resultMap.get(fKey)
    const mResult = resultMap.get(mKey)

    const fChanged = fResult?.wasModified ? fResult.expandedText : null
    const mChanged = mResult?.wasModified ? mResult.expandedText : null

    if (fChanged || mChanged) {
      rows.push({
        course_code: courseCode,
        original_text: text,
        language,
        expanded_f: fChanged,
        expanded_m: mChanged
      })
    }
  }

  // Clear existing and insert fresh (idempotent)
  await supabase
    .from('course_gender_expansions')
    .delete()
    .eq('course_code', courseCode)

  if (rows.length > 0) {
    // Insert in batches of 500 to avoid payload limits
    for (let i = 0; i < rows.length; i += 500) {
      const batch = rows.slice(i, i + 500)
      const { error: insertErr } = await supabase
        .from('course_gender_expansions')
        .insert(batch)

      if (insertErr) {
        throw new Error(`Failed to insert gender expansions: ${insertErr.message}`)
      }
    }
  }

  const elapsed = Date.now() - start
  console.log(`[GenderHaiku] Stored ${rows.length}/${uniqueTexts.length} modified texts in ${elapsed}ms`)

  return { total: uniqueTexts.length, modified: rows.length, elapsed }
}

/**
 * The known texts a target text is paired with in this course (phrases, LEGOs, seeds; at most 10): context for the
 * model and for the speaker-agreement guard's bare-fragment rule. A read failure means "no context", never a refusal.
 */
async function knownTextsFor(courseCode, text, supabase) {
  const out = new Set()
  for (const table of ['course_practice_phrases', 'course_legos', 'course_seeds']) {
    try {
      const { data } = await supabase.from(table).select('known_text').eq('course_code', courseCode).eq('target_text', text).limit(10)
      for (const r of data || []) if (r.known_text) out.add(r.known_text)
    } catch { /* context only */ }
    if (out.size >= 10) break
  }
  return [...out].slice(0, 10)
}

// In-flight refreshes, so an edit's fire-and-forget and the regenerate that follows it
// share ONE model call instead of racing two.
const _refreshing = new Map()

/**
 * Make sure ONE target text has the expansion row it needs — the edit-time and
 * new-phrase-time counterpart of processAndStore (which rebuilds a whole course).
 *
 * course_gender_expansions is keyed by the text itself (course, original_text,
 * text_side), so a phrase whose target text changes has NO row for its new text
 * until something writes one: the row made on 15 Jul described the old wording and
 * the new wording was spoken with no female form. This writes that row, in the
 * shape gender-prep-coordinator writes (expanded_f / expanded_m only where they
 * differ from the text; text_side 'target').
 *
 * HAND FIXES ARE NEVER OVERWRITTEN. A row already present for this exact text is
 * in sync with its source by construction (the source text IS the key), whoever
 * wrote it, so it is left alone whatever it says: status 'exists'. The insert is
 * ignoreDuplicates for the same reason — a row that appears between the check and
 * the write (Kai's room, a concurrent edit) wins. The row for the OLD text is
 * left where it is; nothing here deletes anything.
 *
 * A model failure writes nothing and says so ('llm-failed'), so a later call
 * tries again rather than filing "no variants" for a text nobody analysed.
 *
 * opts.knownTexts (cs #199·AO): the English the CALLER already knows for this text (string or array) — merged with
 * the rows' own known_text, for a caller that renders before its phrase/LEGO rows are written (the ops/ apply tools).
 * opts.holdWithoutKnown (the render route only): when the guard reverted a word only the English could place
 * (flag needsKnown) and there was NO English at all, write nothing and answer 'needs-known' — the stored row is
 * never overwritten, so writing the masculine here pinned it for good (#988·AN "come se fossi pronto a", re-recorded
 * by hand in #56·AO). Other callers (edit-time ensure, the sync) run after their rows exist and keep today's answer.
 *
 * @returns {Promise<{status: 'written'|'exists'|'no-variants'|'not-gendered'|'skipped'|'llm-failed'|'needs-known', row?: object}>}
 */
async function ensureExpansionForText(courseCode, text, supabase, opts = {}) {
  if (!courseCode || typeof text !== 'string' || !text.trim()) return { status: 'skipped' }
  const given = [].concat(opts.knownTexts || []).map(t => (t == null ? '' : String(t).trim())).filter(Boolean)
  // The caller's English and the hold change the answer, so they are part of the shared-call key.
  const k = `${courseCode}|${text}|${opts.holdWithoutKnown ? 'hold' : ''}|${given.join('\u0001')}`
  if (_refreshing.has(k)) return _refreshing.get(k)
  const p = (async () => {
    const { data: course } = await supabase.from('courses')
      .select('target_lang, needs_gender_prep').eq('course_code', courseCode).maybeSingle()
    if (!course) return { status: 'skipped' }
    // Same test as the gender-prep endpoint: an explicit flag wins, else the language decides.
    const gendered = course.needs_gender_prep === true ||
      (course.needs_gender_prep == null && GENDERED_LANGUAGES.includes(course.target_lang))
    if (!gendered || !LANG_NAMES[course.target_lang]) return { status: 'not-gendered' }
    const language = course.target_lang

    const { data: existing, error: readErr } = await supabase.from('course_gender_expansions')
      .select('id').eq('course_code', courseCode).eq('original_text', text).eq('text_side', 'target').limit(1)
    if (readErr) throw new Error(`gender expansions unreadable: ${readErr.message}`)
    if (existing && existing.length) return { status: 'exists' }

    // ONE text per call, and it ALWAYS opts into overspill past the spent SSi pair (claude-config overspill, cs 2026-11-20).
    // That includes the background sync (gender-expansion-sync.cjs, up to 150 texts a pass), which calls this per text,
    // so the sync CAN spill onto the overspill account once both SSi accounts are spent. Tom accepted this (cs #788·AJ:
    // "It's ok to be sharing the account loading a bit more"). Only whole-course batch rebuilds never pass overspill.
    const known = [...new Set([...given, ...await knownTextsFor(courseCode, text, supabase)])].slice(0, 10)
    const map = await batchGenderExpand([{ text, language, role: 'target1', known }, { text, language, role: 'target2', known }], { overspill: true })
    const f = map.get(`${text}|${language}|target1`), m = map.get(`${text}|${language}|target2`)
    if (f?.failed || m?.failed) return { status: 'llm-failed', error: (f?.failed ? f.error : m?.error) || null }
    const row = {
      course_code: courseCode, original_text: text, language, text_side: 'target',
      expanded_f: f?.wasModified ? f.expandedText : null,
      expanded_m: m?.wasModified ? m.expandedText : null,
    }
    // A male answer identical to the female one is the model's error, never a reading (maleReading, cs #989·AI).
    row.expanded_m = maleReading(row)
    // What the speaker-agreement guard reverted without being able to place it: logged above, returned here so a
    // caller (the sync tally, a tool) can list it. No column stores it (no schema change in cs #974).
    const flagged = [...(f?.guard?.flags || []), ...(m?.guard?.flags || [])]
    const extra = flagged.length ? { flagged } : {}
    if (opts.holdWithoutKnown && !known.length && flagged.some(fl => fl.needsKnown)) return { status: 'needs-known', ...extra }
    if (!row.expanded_f && !row.expanded_m) return { status: 'no-variants', ...extra }
    const { error } = await supabase.from('course_gender_expansions')
      .upsert(row, { onConflict: 'course_code,original_text,text_side', ignoreDuplicates: true })
    if (error) throw new Error(`gender expansion write failed: ${error.message}`)
    return { status: 'written', row, ...extra }
  })().finally(() => _refreshing.delete(k))
  _refreshing.set(k, p)
  return p
}

/**
 * Load pre-computed gender expansions from DB for use at TTS time.
 * Returns a Map keyed by `${text}|${language}|${role}` for O(1) lookups.
 *
 * @param {string} courseCode
 * @param {object} supabase - Supabase client
 * @returns {Promise<Map<string, {expandedText: string, wasModified: boolean}>>}
 */
async function loadGenderMap(courseCode, supabase) {
  const map = new Map()

  const { data: rows, error } = await supabase
    .from('course_gender_expansions')
    .select('original_text, language, expanded_f, expanded_m')
    .eq('course_code', courseCode)

  if (error) {
    console.error(`[GenderHaiku] Failed to load gender map: ${error.message}`)
    return map
  }

  if (!rows || rows.length === 0) return map

  for (const row of rows) {
    if (row.expanded_f) {
      map.set(genderMapKey(row.original_text, row.language, 'target1'), {
        expandedText: row.expanded_f,
        wasModified: true
      })
    }
    if (maleReading(row)) {
      map.set(genderMapKey(row.original_text, row.language, 'target2'), {
        expandedText: maleReading(row),
        wasModified: true
      })
    }
  }

  return map
}

/**
 * The male seat's reading of one row, or null. ONE TEXT CANNOT NEED THE SAME CHANGE FOR BOTH SPEAKERS (cs #989·AI,
 * 2026-11-19): an expanded_m identical to expanded_f is a model error, not a reading. Measured live that day — the
 * "male speaker" call in ensureExpansionForText answered "no estoy lista" / "مبسوطة" (the female forms) for male-form
 * rows, and target2 would have spoken them. A real expanded_m (a female-form row text, an English his/her referent)
 * always differs from expanded_f, which is then null or another reading.
 */
function maleReading(row) {
  if (!row || !row.expanded_m || !String(row.expanded_m).trim()) return null
  if (row.expanded_f && String(row.expanded_f).trim() === String(row.expanded_m).trim()) return null
  return row.expanded_m
}

// The ONE key shape shared by the loader above and every render route in phase8.
// expanded_f is target1's reading and expanded_m is target2's, so the voice cast
// on each slot decides which reading is spoken.
function genderMapKey(text, language, role) {
  return `${text}|${language}|${role}`
}

/**
 * The text a voice should actually SPEAK for a stored clip text, or null when the
 * course has no expansion row for it. Every phase8 render route resolves through
 * this, whatever the language: GENDERED_LANGUAGES gates only the Haiku EXPANDER,
 * never the render-time substitution of hand-added rows.
 *
 * NOTE for anyone auditing audio (job #884, 2026-09-23): course_audio.text keeps
 * the ORIGINAL text — it is the lookup key — never the expanded one. A Charlotte
 * (target1) clip whose text column says "his name" was SPOKEN as "her name" when
 * an expansion row exists; the phase8 log's `Gender: "…" → "…"` line is the record
 * of what went to TTS. Counting "his name" in course_audio.text measures nothing.
 */
function storedGenderReading(genderMap, text, language, role) {
  const hit = genderMap && genderMap.get(genderMapKey(text, language, role))
  return hit?.wasModified ? hit.expandedText : null
}

module.exports = {
  genderMapKey,
  maleReading,
  storedGenderReading,
  batchGenderExpand,
  analyzeAndExpand,
  processAndStore,
  ensureExpansionForText,
  knownTextsFor,
  loadGenderMap,
  GENDERED_LANGUAGES,
  // Exported for testing
  buildPrompt,
  parseResponse,
  callHaikuBatch
}
