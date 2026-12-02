#!/usr/bin/env node

/**
 * Gender Prep Coordinator
 *
 * Single process that spawns `claude --print --model <HAIKU_MODEL>` child processes
 * with controlled concurrency to analyse gender agreement in course texts.
 *
 * Each Haiku call is pure linguistics — outputs JSON. This coordinator
 * handles all DB work (reading texts, inserting results).
 *
 * Usage:
 *   node gender-prep-coordinator.cjs <course_code> [--concurrency 5] [--batch-size 200]
 *
 * Spawned from production-api via a single iTerm window.
 */

const { spawn } = require('child_process')
const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')
const { HAIKU_MODEL } = require('./shared/claude-cli.cjs')
const { claudeEnv, claudeConfigExport } = require('./shared/claude-config.cjs')
const { guardSpeakerForm } = require('./shared/speaker-agreement-guard.cjs')
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') })

// Terminal spawning mode - set via env or default to headless
// Headless is better for batch processing (coordinator itself provides visibility)
// Use TERMINAL_MODE=iTerm2 to debug individual batches in separate windows
const TERMINAL_MODE = process.env.TERMINAL_MODE || 'headless' // 'iTerm2', 'Terminal', or 'headless'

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

// ─── Parse args ───────────────────────────────────────────────────────

const args = process.argv.slice(2)
const courseCode = args[0]
if (!courseCode) {
  console.error('Usage: node gender-prep-coordinator.cjs <course_code> [--concurrency N] [--batch-size N]')
  process.exit(1)
}

let CONCURRENCY = 5
let BATCH_SIZE = 200
let JOB_ID = null

for (let i = 1; i < args.length; i++) {
  if (args[i] === '--concurrency' && args[i + 1]) CONCURRENCY = parseInt(args[++i], 10)
  if (args[i] === '--batch-size' && args[i + 1]) BATCH_SIZE = parseInt(args[++i], 10)
  if (args[i] === '--job-id' && args[i + 1]) JOB_ID = args[++i]
}

// Helper: update build_jobs row
async function updateJob(fields) {
  if (!JOB_ID) return
  const { error } = await supabase
    .from('build_jobs')
    .update(fields)
    .eq('id', JOB_ID)
  if (error) console.warn('[JOB] Failed to update build_jobs:', error.message)
}

// ─── Supabase ─────────────────────────────────────────────────────────

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)

// ─── Build the Haiku brief ───────────────────────────────────────────

function buildBrief(langName, langCode, texts, knownFor = () => []) {
  // Language-specific gender-agreement rules. Default ("Romance") covers
  // adjective/participle agreement with the 1st-person speaker. Add a
  // tailored block when a language's gender system differs significantly.
  let genderRules
  if (langCode === 'ara') {
    genderRules = `- Predicate adjectives about the speaker: أنا سعيد→أنا سعيدة (female)
- Active/passive participles as predicates about the speaker
- Standalone adjective fragments where speaker is implied
- Do NOT change verb conjugations (Arabic 1st person past/present don't change for gender)
- Do NOT change 3rd person references or 2nd person forms`
  } else if (langCode === 'heb') {
    genderRules = `- Hebrew verbs ARE gendered for the speaker: אני מדבר (male) → אני מדברת (female), אני עייף → אני עייפה
- Predicate adjectives describing the speaker also vary
- Participles used as present-tense verbs (the most common pattern): vary by gender
- Do NOT change 2nd person forms unless the addressee is the speaker (rare)
- Do NOT change past tense or future tense verb conjugations beyond the standard masc/fem pairs
- Do NOT change nouns, prepositions, particles`
  } else if (['pol','ces','slk','hrv','rus','ukr','bul','mkd'].includes(langCode)) {
    genderRules = `- Past tense verbs vary by speaker gender: byłem→byłam (Polish), byl jsem→byla jsem (Czech), bio sam→bila sam (Croatian)
- Predicate adjectives/participles describing the speaker: zmęczony→zmęczona, готов→готова
- L-participle past tenses are the main pattern in Slavic — feminine ends in -a where masculine has consonant or -ø
- Do NOT change present-tense verbs (they don't gender)
- Do NOT change 3rd-person references, 2nd-person forms, nouns, prepositions`
  } else if (langCode === 'ell') {
    genderRules = `- Predicate adjectives describing the speaker: είμαι κουρασμένος (m) → είμαι κουρασμένη (f), έτοιμος → έτοιμη
- Active participles describing the speaker: ευχαριστημένος → ευχαριστημένη
- Do NOT change verbs themselves (Greek verbs don't gender)
- Do NOT change articles, nouns, prepositions, 3rd-person references`
  } else if (['lav','lit'].includes(langCode)) {
    genderRules = `- Predicate adjectives describing the speaker MUST agree: esmu gatavs (m) → esmu gatava (f) [Latvian], esu pasiruošęs → esu pasiruošusi [Lithuanian]
- Past participles used predicatively also vary
- Adjective fragments where speaker is implied
- Do NOT change verbs themselves, articles (none in Baltic), nouns
- Do NOT change 2nd or 3rd person forms`
  } else if (['hin','urd','ben','guj','pan','mar','nep'].includes(langCode)) {
    genderRules = `- Indo-Aryan languages gender both verbs AND adjectives for the speaker
- Verb endings: मैं जाता हूँ (m) → मैं जाती हूँ (f) [Hindi]; main jaata huun → main jaati huun
- Predicate adjectives: मैं थका हूँ → मैं थकी हूँ
- Past participles: किया → की, गया → गयी
- Do NOT change 2nd/3rd person forms, nouns, postpositions
- The honorific plural may be relevant — use ordinary singular forms unless the original is honorific`
  } else if (langCode === 'isl') {
    genderRules = `- Icelandic predicate adjectives strongly agree with the speaker: ég er þreyttur (m) → ég er þreytt (f)
- Past participles describing the speaker: farinn → farin
- Do NOT change verbs themselves, articles, 3rd-person references`
  } else {
    // Default: Romance + general
    genderRules = `- Adjectives/participles describing "I" (the speaker): sono stanco→stanca, je suis content→contente, estoy listo→lista
- Past participles where subject is "I" (être/essere/estar verbs): je suis allé→allée, sono andato→andata
- A fragment with no subject ("stanco") ONLY when its [meaning] says it is about "I" ("I'm tired"); otherwise leave it
- Do NOT change 2nd person (the person spoken TO): "sei pronto?", "ti sei divertito", "sarai pronto", "¿estás seguro?", "tu es prêt" stay as written
- Do NOT change "we": "non siamo perfetti", "ci siamo trasferiti", "nous sommes prêts" stay masculine plural (mixed/unknown group)
- Do NOT change 3rd person: "è troppo stanco", "non sono perfetti" (= they), "era sicuro", "il est parti"
- Do NOT change: verbs, nouns, prepositions, articles, adverbs that look like adjectives ("solo quiero" = I just want)
- Do NOT change past participles with avoir/avere (they don't agree with speaker)
- Do NOT change meaning, word order, or "fix" anything — only adjust gender agreement`
  }

  // Every language (cs #974, Kai's rule): only the speaker. The Romance block spells it out; the others get it here.
  genderRules += `
- ONLY words about "I" change. Words about "you" (the addressee), about "we" (mixed/unknown group: masculine plural), or about anyone or anything else stay exactly as written
- A fragment with no subject changes ONLY when its [meaning] says it is about "I". If you cannot tell who a word is about, leave the text unchanged`

  // Inline the texts directly in the brief (no file reading needed)
  // Each text carries its known-side meaning (cs #974): a bare "pronto" cannot say whether it is about "I" or "you".
  const textList = texts.map((t, i) => {
    const k = knownFor(t)
    return `${i + 1}. ${t}${k.length ? `   [meaning: ${k.slice(0, 3).join(' | ')}]` : ''}`
  }).join('\n')

  return `You are a ${langName} linguistics expert.

## Task

Analyse each text below for first-person speaker gender agreement. Two TTS voices read every phrase:
- target1 = female voice → adjectives/participles must agree feminine
- target2 = male voice → adjectives/participles must agree masculine

The original text is usually the masculine default.

## ${langName} Gender Rules

${genderRules}

## Texts to analyse

${textList}

## Output

Output ONLY a JSON array. No explanation, no markdown fences, ONLY the raw JSON array.

Format: [{"original":"original text","expanded_f":"feminine form","expanded_m":"masculine form"}]

If NO texts need variants, output: []

Rules:
- CRITICAL: Output ONLY valid JSON - no explanations, no questions, no commentary
- Only include texts where expanded_f OR expanded_m differs from original
- If a text cannot be analyzed (single word, no speaker context), skip it - do NOT explain why
- Most texts will NOT need changes. Be selective.
- For items that need changes, provide both feminine and masculine forms
- Output raw JSON only — not even markdown code fences`
}

// ─── Run a single Haiku batch ─────────────────────────────────────────

function runHaikuBatch(brief, batchNum, totalBatches) {
  return new Promise((resolve) => {
    const startTime = Date.now()
    const tempDir = path.resolve(__dirname, '..', 'temp', 'gender-batches')
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true })

    const batchId = `batch-${batchNum}-${Date.now()}`
    const briefFile = path.join(tempDir, `${batchId}-brief.txt`)
    const outputFile = path.join(tempDir, `${batchId}-output.json`)
    const doneFile = path.join(tempDir, `${batchId}-done.flag`)

    // Write brief to file
    fs.writeFileSync(briefFile, brief, 'utf8')

    // Build the command that Claude will run
    // Use stdin instead of command-line args to avoid length limits
    // Explicitly unset CLAUDECODE to allow nested Claude CLI calls
    // Pin the claude@ account (osascript/iTerm path runs in a fresh login
    // shell, so the export must live inside the command string, not just env).
    const claudeCmd = `${claudeConfigExport()} && unset CLAUDECODE ANTHROPIC_API_KEY && cat '${briefFile}' | claude --print --model ${HAIKU_MODEL} > '${outputFile}' 2>&1 && touch '${doneFile}'`

    if (TERMINAL_MODE === 'headless') {
      // Headless mode: direct spawn (original behavior)
      // Unset CLAUDECODE to allow nested Claude CLI calls
      const env = claudeEnv({ ...process.env, HOME: process.env.HOME })
      delete env.CLAUDECODE
      delete env.ANTHROPIC_API_KEY

      const proc = spawn('bash', ['-c', claudeCmd], {
        cwd: path.resolve(__dirname, '..'),
        stdio: 'pipe',
        env
      })

      let stderr = ''
      proc.stderr.on('data', (d) => { stderr += d.toString() })

      proc.on('close', (code) => {
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1)
        if (code !== 0 || !fs.existsSync(outputFile)) {
          console.error(`  [${batchNum}/${totalBatches}] FAILED (exit ${code}, ${elapsed}s)`)
          if (stderr) console.error(`  stderr: ${stderr.substring(0, 500)}`)
          if (fs.existsSync(outputFile)) {
            const output = fs.readFileSync(outputFile, 'utf8')
            if (output) console.error(`  output: ${output.substring(0, 500)}`)
          }
          cleanup()
          return resolve([])
        }

        const results = parseOutputFile(outputFile, batchNum, totalBatches, elapsed)
        cleanup()
        resolve(results)
      })

      proc.on('error', (e) => {
        console.error(`  [${batchNum}/${totalBatches}] spawn error: ${e.message}`)
        cleanup()
        resolve([])
      })
    } else {
      // iTerm2/Terminal mode: spawn in visible window
      const label = `Gender Batch ${batchNum}/${totalBatches}`
      const escapedCmd = claudeCmd.replace(/"/g, '\\"')

      const osascript = TERMINAL_MODE === 'iTerm2'
        ? `tell application "iTerm"
  activate
  set newWindow to (create window with default profile)
  tell current session of newWindow
    set name to "${label}"
    write text "${escapedCmd}"
  end tell
end tell`
        : `tell application "Terminal"
  activate
  do script "${escapedCmd}"
end tell`

      spawn('osascript', ['-e', osascript], { stdio: 'pipe', detached: true })

      // Poll for completion (file-based communication)
      pollForCompletion(doneFile, outputFile, batchNum, totalBatches, startTime, resolve, cleanup)
    }

    function cleanup() {
      try {
        if (fs.existsSync(briefFile)) fs.unlinkSync(briefFile)
        if (fs.existsSync(outputFile)) fs.unlinkSync(outputFile)
        if (fs.existsSync(doneFile)) fs.unlinkSync(doneFile)
      } catch (e) {
        // Ignore cleanup errors
      }
    }
  })
}

// ─── Parse output file ────────────────────────────────────────────────

function parseOutputFile(outputFile, batchNum, totalBatches, elapsed) {
  try {
    const content = fs.readFileSync(outputFile, 'utf8').trim()

    // Remove markdown code fences
    let cleaned = content.replace(/^```json?\s*/i, '').replace(/\s*```\s*$/i, '')

    // Find the JSON array
    const arrayMatch = cleaned.match(/\[[\s\S]*\]/)
    if (!arrayMatch) {
      if (cleaned === '[]' || cleaned === '') {
        console.log(`  [${batchNum}/${totalBatches}] 0 variants (${elapsed}s)`)
        return []
      }
      console.error(`  [${batchNum}/${totalBatches}] No JSON array found (${elapsed}s)`)
      console.error(`  Output: ${cleaned.substring(0, 300)}`)
      return []
    }

    const results = JSON.parse(arrayMatch[0])
    console.log(`  [${batchNum}/${totalBatches}] ${results.length} variants (${elapsed}s)`)
    return results
  } catch (e) {
    console.error(`  [${batchNum}/${totalBatches}] Parse error: ${e.message}`)
    return []
  }
}

// ─── Poll for completion ──────────────────────────────────────────────

function pollForCompletion(doneFile, outputFile, batchNum, totalBatches, startTime, resolve, cleanup) {
  const maxWait = 300000 // 5 minutes max
  const pollInterval = 1000 // Check every second

  const checkDone = () => {
    const elapsed = Date.now() - startTime

    if (fs.existsSync(doneFile)) {
      const elapsedSeconds = (elapsed / 1000).toFixed(1)
      const results = parseOutputFile(outputFile, batchNum, totalBatches, elapsedSeconds)
      cleanup()
      resolve(results)
    } else if (elapsed > maxWait) {
      console.error(`  [${batchNum}/${totalBatches}] TIMEOUT after ${(elapsed/1000).toFixed(0)}s`)
      cleanup()
      resolve([])
    } else {
      setTimeout(checkDone, pollInterval)
    }
  }

  setTimeout(checkDone, pollInterval)
}

// ─── Concurrency-limited batch runner ─────────────────────────────────

async function runWithConcurrency(tasks, concurrency) {
  const results = []
  let idx = 0

  async function worker() {
    while (idx < tasks.length) {
      const i = idx++
      results[i] = await tasks[i]()
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker()))
  return results
}

// ─── Main ─────────────────────────────────────────────────────────────

async function main() {
  console.log(`\n╔══════════════════════════════════════════════╗`)
  console.log(`║  Gender Prep Coordinator                     ║`)
  console.log(`║  Course: ${courseCode.padEnd(36)}║`)
  console.log(`║  Concurrency: ${String(CONCURRENCY).padEnd(31)}║`)
  console.log(`║  Batch size: ${String(BATCH_SIZE).padEnd(32)}║`)
  console.log(`╚══════════════════════════════════════════════╝\n`)

  // 1. Get course info
  const { data: course, error: courseErr } = await supabase
    .from('courses')
    .select('target_lang, display_name')
    .eq('course_code', courseCode)
    .single()

  if (courseErr || !course) {
    console.error('Course not found:', courseCode)
    process.exit(1)
  }

  const langName = LANG_NAMES[course.target_lang] || course.target_lang
  console.log(`Language: ${langName} (${course.target_lang})`)

  // Signal actual startup — job was 'pending' until now
  await updateJob({ status: 'running', last_heartbeat: new Date().toISOString() })

  // 2. Collect all unique target texts
  const textSet = new Set()
  const knownOf = new Map() // target text -> known texts (context for the model and the speaker-agreement guard, cs #974)
  for (const table of ['course_practice_phrases', 'course_legos', 'course_seeds']) {
    const { data } = await supabase.from(table).select('target_text, known_text').eq('course_code', courseCode)
    for (const r of data || []) {
      if (!r.target_text) continue
      textSet.add(r.target_text)
      if (r.known_text) { const k = knownOf.get(r.target_text) || new Set(); k.add(r.known_text); knownOf.set(r.target_text, k) }
    }
  }
  const knownFor = (t) => [...(knownOf.get(t) || [])].slice(0, 10)

  // Filter out invalid texts before gender analysis
  const allTexts = [...textSet]
    .filter(text => {
      if (!text || text.trim().length === 0) return false
      // Skip standalone punctuation
      if (/^[.,;:!?،؛؟\s]+$/.test(text)) return false
      // Skip single characters
      if (text.trim().length < 2) return false
      // Skip metadata artifacts
      if (text.includes('(perfect tense)') || text.includes('(imperfect)')) return false
      return true
    })
    .sort()

  console.log(`Total unique texts: ${allTexts.length} (filtered from ${textSet.size})`)

  if (allTexts.length === 0) {
    console.error('No valid target texts found')
    process.exit(1)
  }

  // 3. Clear existing expansions
  const { error: delErr } = await supabase.from('course_gender_expansions').delete().eq('course_code', courseCode)
  if (delErr) console.warn('Warning: could not clear existing expansions:', delErr.message)
  console.log('Cleared existing expansions')

  // 4. Split into batches
  const batches = []
  for (let i = 0; i < allTexts.length; i += BATCH_SIZE) {
    batches.push(allTexts.slice(i, i + BATCH_SIZE))
  }
  console.log(`Batches: ${batches.length} (${BATCH_SIZE} texts each, concurrency ${CONCURRENCY})\n`)

  // 5. Build tasks
  let batchesCompleted = 0
  const tasks = batches.map((batchTexts, b) => async () => {
    const brief = buildBrief(langName, course.target_lang, batchTexts, knownFor)
    const result = await runHaikuBatch(brief, b + 1, batches.length)
    batchesCompleted++
    await updateJob({ last_heartbeat: new Date().toISOString(), seeds_completed: batchesCompleted })
    return result
  })

  // 6. Run with concurrency limit
  const startTime = Date.now()
  const batchResults = await runWithConcurrency(tasks, CONCURRENCY)

  // 7. Collect all results
  // THE SPEAKER-ONLY CHECK (cs #974, shared/speaker-agreement-guard.cjs), the same one ensureExpansionForText runs:
  // each reading keeps only changes that agree with "I"; you / he / she / we revert to the text, and what cannot be
  // placed is reverted and listed below — never guessed. A text left with no reading gets no row.
  const guardFlags = []
  const allResults = batchResults.flat().filter(r => r && r.original).map(r => {
    const out = { ...r }
    for (const side of ['expanded_f', 'expanded_m']) {
      const g = guardSpeakerForm({ language: course.target_lang, original: r.original, variant: r[side], knownTexts: knownFor(r.original) })
      out[side] = g.form
      if (g.flags.length) guardFlags.push({ original: r.original, side, model: r[side], flags: g.flags })
    }
    // a male reading identical to the female one is the model's error, never a reading (gender-haiku-service.maleReading)
    if (out.expanded_m && out.expanded_m === out.expanded_f) out.expanded_m = null
    return out
  }).filter(r => r.expanded_f || r.expanded_m)
  console.log(`\nTotal variants found: ${allResults.length}`)
  if (guardFlags.length) {
    console.log(`Speaker-agreement guard could not place ${guardFlags.length} change(s); left as written:`)
    for (const f of guardFlags) console.log(`  [flag] ${f.side} "${f.original}" (model: "${f.model}") — ${f.flags.map(x => x.change ? `${x.change}: ${x.why}` : x.why).join('; ')}`)
  }

  // 8. Insert into DB
  // Dedupe by (original_text, text_side) BEFORE upsert. Multiple Haiku batches
  // can return the same original text — Postgres ON CONFLICT can only touch each
  // row once per upsert, so duplicates kill the whole batch ("ON CONFLICT DO
  // UPDATE command cannot affect row a second time").
  // Keep the first occurrence; ties on the same original effectively pick the
  // first Haiku verdict, which is fine for our purpose.
  if (allResults.length > 0) {
    const seen = new Map()
    for (const r of allResults) {
      const key = r.original  // text_side is always 'target' here
      if (!seen.has(key)) seen.set(key, r)
    }
    const dedupedResults = [...seen.values()]
    if (dedupedResults.length !== allResults.length) {
      console.log(`Deduped ${allResults.length} → ${dedupedResults.length} (removed ${allResults.length - dedupedResults.length} duplicate originals)`)
    }
    const rows = dedupedResults.map(r => ({
      course_code: courseCode,
      original_text: r.original,
      language: course.target_lang,
      expanded_f: r.expanded_f,
      expanded_m: r.expanded_m,
      text_side: 'target'  // unique constraint is on (course_code, original_text, text_side)
    }))

    let inserted = 0
    for (let i = 0; i < rows.length; i += 500) {
      const batch = rows.slice(i, i + 500)
      const { error } = await supabase
        .from('course_gender_expansions')
        .upsert(batch, { onConflict: 'course_code,original_text,text_side' })
      if (error) {
        console.error(`Insert error (batch ${Math.floor(i / 500) + 1}):`, error.message)
      } else {
        inserted += batch.length
      }
    }
    console.log(`Inserted ${inserted} gender expansions into DB`)

    // 9. Flag affected audio for regeneration
    //    Find target1 + target2 audio matching the expanded texts and flag them
    console.log(`\nFlagging affected audio for regeneration...`)
    const expandedOriginals = allResults.map(r => r.original)
    let flagged = 0

    for (const text of expandedOriginals) {
      for (const role of ['target1', 'target2']) {
        const { data: audio } = await supabase
          .from('course_audio')
          .select('id')
          .eq('course_code', courseCode)
          .eq('text', text)
          .eq('role', role)
          .limit(1)

        if (audio && audio.length > 0) {
          const { error: flagErr } = await supabase
            .from('audio_flags')
            .upsert({
              audio_uuid: audio[0].id,
              course_code: courseCode,
              status: 'flagged',
              reason: 'gender-expansion',
              flagged_by: 'gender-prep',
              created_at: new Date().toISOString()
            }, { onConflict: 'audio_uuid,course_code' })
          if (!flagErr) flagged++
        }
      }
    }
    console.log(`Flagged ${flagged} audio records (${expandedOriginals.length} texts × 2 roles)`)
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(0)
  console.log(`\n✓ Done in ${elapsed}s — ${allResults.length} gender expansions for ${courseCode}`)
  if (allResults.length > 0) {
    console.log(`→ Use "Regenerate All Flagged" on the Audio page to regenerate affected audio`)
  }

  // Mark job complete
  await updateJob({ status: 'complete', completed_at: new Date().toISOString() })
}

main().catch(async (e) => {
  console.error('Fatal error:', e)
  await updateJob({ status: 'failed', error_message: e.message || String(e) })
  process.exit(1)
})
