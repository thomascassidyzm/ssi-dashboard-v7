#!/usr/bin/env node
/**
 * verify-pod-text.cjs — ask an INDEPENDENT agent whether each machine-drafted
 * pod line is a reasonable translation, and approve the clean ones for audio.
 *
 * Tom's ruling, 2026-08-16 (A-109), verbatim:
 *   "we're not going to manually read all text for all courses - that's lunacy -
 *    we state an acceptable risk policy: maybe we ask a verifier agent to check
 *    all translations for reasonableness - as distinct from the agent that did
 *    the translating - and then we mark text as approved to generate audio"
 *
 * So: a human proofread of every line is REJECTED as the policy. The trade is
 * that a verifier reads everything and a human reads only the flagged tail.
 *
 * WHAT "REASONABLE" MEANS HERE. Not a QA pass, not a ZUT audit, not a
 * methodology review, and emphatically not a naturalness contest. One question:
 * is this a reasonable rendering of this English line, such that we are content
 * to spend money turning it into audio a learner will hear? A line is flagged
 * when it is WRONG — not when the verifier would have phrased it differently.
 *
 * INDEPENDENCE. The verifier is a fresh CLI session given ONLY the English and
 * the drafted target — no drafting rationale, no sibling verdicts, no contact
 * with whatever produced the draft. Judged blind.
 *
 *   PROVENANCE GAP, stated plainly: we do NOT record which model wrote these
 *   drafts. write-pod-drafts.cjs applies a JSON file authored elsewhere with no
 *   model stamped per row. So independence is guaranteed by SESSION and by
 *   CONSTRUCTION, and only PROBABLY by model. Closing that gap means stamping
 *   the drafting model at draft time; recommended, not done here.
 *
 * NEVER the Anthropic SDK — all LLM calls go through the Claude CLI
 * (`claude --print`). A past SDK module silently billed ~$38/day. Pattern copied
 * from services/gender-prep-coordinator.cjs: unsetting CLAUDECODE is required
 * for a nested CLI call, not optional.
 *
 * DRY RUN BY DEFAULT. Pass --apply to write. The write shape is the one from
 * write-pod-drafts.cjs and is the point of the file: per-row
 * `UPDATE … WHERE id=$1 AND target_text=$2 AND target_text_draft`, so a row
 * whose words changed under us matches zero rows and takes its batch back.
 *
 * Idempotent and resumable: only ever selects drafts that are not yet approved,
 * and commits per batch, so a crash keeps the verdicts already earned.
 *
 *   node tools/pods/verify-pod-text.cjs --pod=spa_for_eng:unrecorded
 *   … --apply
 *
 * WHICH SIDE IS THE DRAFT (2026-09-19). On a `*_for_eng` course the English is the
 * KNOWN side and the machine draft is the TARGET, which is what this tool assumed from
 * the day it was written. On an `eng_for_*` course the direction reverses: the English
 * is the settled TARGET and the learner's own language — the machine draft — is the
 * KNOWN side. Read the wrong way round, the verifier is handed a Bengali line as "the
 * English" and an English line as "the draft", and it judges nothing. So the sides are
 * arguments:
 *
 *   --draft-side=known   … --reference-lang=English --draft-lang=Bengali
 *
 * The approval columns do not reverse: there is no `known_text_approved_at`, so
 * `target_text_draft` / `_approved_at` / `_review` remain the row's single verdict,
 * and the review records which side it was actually about.
 *
 * @db-live-write: --apply stamps the verifier's own verdict (target_text_approved_* and
 *   target_text_review) on live pod lines, guarded per row on the words verified; it never
 *   writes text or audio. cs #382·AN (Pod 1 231 prep, Kai YES 1 Dec 17:19Z): the drafts must
 *   clear on LIVE rows for the switchover to see them, and only an independent verifier may
 *   clear them (A-109). A dry run reads live too: a few hundred rows of one pod.
 *   Every applied batch is attributed: serviceIdentity + one content_edit_events row.
 */
'use strict'

require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env.psql') })
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawn } = require('child_process')
const { Client } = require('pg')
const { claudeEnv, claudeConfigExport } = require('../../services/shared/claude-config.cjs')
const { serviceIdentity } = require('../../services/shared/editor-identity.cjs')
const SURFACE = 'tools/pods/verify-pod-text.cjs'

const REPO = path.join(__dirname, '..', '..')
const APPLY = process.argv.includes('--apply')
const arg = (n) => {
  const a = process.argv.find(x => x.startsWith(`--${n}=`))
  return a ? a.split('=').slice(1).join('=') : null
}

// Scoped by pod slug, REQUIRED, no default — there is no shape of this command
// that should be able to run estate-wide by accident.
const POD = arg('pod')
if (!POD) {
  console.error('FAILED: --pod=<course:slug> is required (e.g. --pod=spa_for_eng:unrecorded)')
  process.exit(1)
}
const MODEL = arg('model') || 'opus'
// The stamp names the model that ACTUALLY answered each batch, read from the CLI's own result
// metadata (#675) — never a prediction from a catalogue. When a run's output carries no usage the
// stamp says so ("<family>?unconfirmed") rather than inventing an id.
const { parseCliJson } = require('../../services/shared/claude-cli.cjs')
const BATCH_SIZE = Number(arg('batch') || 16)
const LIMIT = Number(arg('limit') || 0)   // 0 = no limit; for a small smoke run
const approvedBy = (served) => `verifier:${served}`
// Which column holds the machine draft. `target` is the *_for_eng shape this tool was
// born with; `known` is the eng_for_* shape, where English is the settled side.
const DRAFT_SIDE = (arg('draft-side') || 'target').toLowerCase()
if (!['known', 'target'].includes(DRAFT_SIDE)) {
  console.error(`FAILED: --draft-side=${DRAFT_SIDE} unknown; known or target`)
  process.exit(1)
}
const { sidesFor, langsFor } = require('./pod-draft-sides.cjs')
const { draftCol: DRAFT_COL, referenceCol: REFERENCE_COL } = sidesFor(DRAFT_SIDE)
const DRAFT_LANG_ARG = arg('draft-lang')
const REFERENCE_LANG_ARG = arg('reference-lang')

const { evidencePath } = require('../lib/evidence-path.cjs')
const slugSafe = POD.replace(/[^a-z0-9]+/gi, '-')

// ---------------------------------------------------------------------------
// The brief. Says what reasonable means, and — just as loudly — what it is not.
// A verifier not told this flags half a competent corpus on taste.
// ---------------------------------------------------------------------------
function buildBrief(lines, targetLang, referenceLang) {
  return `You are a translation VERIFIER. You did not write these translations and you are seeing them for the first time. Judge them blind.

Each item below is one line of a listening pod: a settled ${referenceLang} line, and a machine-drafted ${targetLang} rendering of it. Your one question for each:

  Is this a REASONABLE ${targetLang} rendering of this ${referenceLang} line — reasonable enough that we are content to spend money turning it into audio a learner will hear?

FLAG a line only when it is WRONG. Wrong means:
  - a mistranslation, or a meaning added or dropped
  - a register so wrong it would embarrass a learner who said it
  - the wrong language entirely, or a ${referenceLang} passthrough
  - corrupted, mojibake or missing characters
  - leftover annotation, editorial notes, or PARENTHESES (this estate bans parentheses in learner-facing text outright)
  - obviously broken grammar

DO NOT flag a line because you would have phrased it differently. A slightly different but correct phrasing is FINE and must be marked ok. This is not a naturalness contest, not a style preference, not a methodology audit. Regional variation is fine. A more formal or more casual choice that still fits the scene is fine. If you find yourself flagging more than a small minority of these, you have set your bar wrong — reset it to "is this WRONG?" and go again.

Return STRICT JSON and nothing else — no prose before or after, no markdown fence. Exactly this shape, one entry per line id given to you:

{"verdicts":[{"id":"<the id exactly as given>","verdict":"ok"},{"id":"<id>","verdict":"flagged","reason":"<one plain-English sentence saying what is wrong>"}]}

Lines to judge:

${lines.map(l => JSON.stringify({ id: l.id, source: l.reference_text, draft: l.draft_text })).join('\n')}
`
}

// ---------------------------------------------------------------------------
// One CLI call per batch. No SDK, ever.
// ---------------------------------------------------------------------------
function runClaude(brief, tag) {
  return new Promise((resolve, reject) => {
    // Scratch off /tmp: /tmp on this box is tmpfs, so files there spend RAM.
    const dir = fs.mkdtempSync(path.join(os.homedir(), '.verify-pod-text-'))
    const briefFile = path.join(dir, `${tag}-brief.txt`)
    const outFile = path.join(dir, `${tag}-out.json`)
    fs.writeFileSync(briefFile, brief, 'utf8')

    // Auth and account pinning come from services/shared/claude-config.cjs —
    // the repo's one answer to "which account does a nested CLI bill?". Without
    // it this box answers "Not logged in": there is no keychain here, and the
    // working credential is the OAuth token that helper injects.
    // PATH: `bash -c` is not a login shell, so ~/.local/bin is off PATH and a
    // bare `claude` is "command not found" — the CLI is installed there.
    const cmd = `export PATH="$HOME/.local/bin:$PATH" && ${claudeConfigExport()} && cat '${briefFile}' | claude --print --model ${MODEL} --output-format json > '${outFile}' 2> '${outFile}.err'`
    const env = claudeEnv({ ...process.env })

    const proc = spawn('bash', ['-c', cmd], { stdio: 'pipe', env, cwd: REPO })
    let stderr = ''
    proc.stderr.on('data', d => { stderr += d.toString() })
    proc.on('close', (code) => {
      let raw = '', errText = ''
      try { raw = fs.readFileSync(outFile, 'utf8') } catch { /* nothing written */ }
      try { errText = fs.readFileSync(`${outFile}.err`, 'utf8') } catch { /* none */ }
      try { fs.rmSync(dir, { recursive: true, force: true }) } catch { /* best effort */ }
      const r = parseCliJson(raw)
      if (r.isError || !r.text) return reject(new Error(`claude exited ${code}: ${(r.text || raw || errText || stderr).slice(0, 300)}`))
      resolve({ text: r.text, served: r.model || `${MODEL}?unconfirmed` })
    })
  })
}

// The CLI sometimes wraps JSON in a fence or a sentence despite instruction.
// Pull the outermost object rather than failing a whole batch on decoration.
function parseVerdicts(raw) {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end <= start) throw new Error(`no JSON object in verifier output: ${raw.slice(0, 200)}`)
  const obj = JSON.parse(raw.slice(start, end + 1))
  if (!Array.isArray(obj.verdicts)) throw new Error('verifier output has no verdicts array')
  return obj.verdicts
}

const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n))

;(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL })
  await db.connect()

  const { rows: podRows } = await db.query(
    `SELECT p.id, p.course_code, c.target_lang, c.known_lang
       FROM listening_pods p JOIN courses c ON c.course_code = p.course_code
      WHERE p.id = $1`, [POD])
  if (!podRows.length) { console.error(`FAILED: pod not found: ${POD}`); process.exit(1) }
  const { draftLang: targetLang, referenceLang } = langsFor(DRAFT_SIDE, podRows[0],
    { draftLang: DRAFT_LANG_ARG, referenceLang: REFERENCE_LANG_ARG })

  // Only unapproved drafts. This is what makes a re-run cheap and idempotent:
  // an approved line is never re-verified — UNLESS its approval was given to other
  // words (cs #382·AN): Popty's pod-line edit (PATCH /api/admin/pod-sentences/:id)
  // changes the text and leaves the old approval behind, and pod-switchover.cjs
  // (isUnapprovedDraft) rightly counts such a line as unapproved. Without this a
  // fixed line could never be read again and would block its pod for good.
  const { rows: lines } = await db.query(
    `SELECT id, known_text, target_text, ${REFERENCE_COL} AS reference_text, ${DRAFT_COL} AS draft_text
       FROM listening_pod_sentences
      WHERE pod_id = $1 AND target_text_draft
        AND (target_text_approved_at IS NULL
             OR btrim(coalesce(target_text_review->>'${DRAFT_COL}_at_check', '')) IS DISTINCT FROM btrim(coalesce(${DRAFT_COL}, '')))
      ORDER BY global_order` + (LIMIT ? ` LIMIT ${LIMIT}` : ''), [POD])

  if (!lines.length) {
    console.log(JSON.stringify({ mode: APPLY ? 'APPLIED' : 'DRY_RUN', pod: POD, message: 'no unapproved drafts — nothing to verify', summary: { total: 0 } }, null, 2))
    await db.end(); return
  }

  const batches = chunk(lines, BATCH_SIZE)
  console.error(`[verify-pod-text] ${POD}: ${lines.length} unapproved draft(s) in ${batches.length} batch(es), model ${MODEL} (each batch stamped with the id that answered)${APPLY ? '' : ' — DRY RUN'}`)

  const byId = new Map(lines.map(l => [l.id, l]))
  const log = []
  let ok = 0, flagged = 0, unjudged = 0, written = 0
  const servedSeen = new Set()

  for (const [i, batch] of batches.entries()) {
    const checkedAt = new Date().toISOString()
    let verdicts, served
    try {
      const out = await runClaude(buildBrief(batch, targetLang, referenceLang), `batch-${i + 1}`)
      served = out.served
      servedSeen.add(served)
      verdicts = parseVerdicts(out.text)
    } catch (e) {
      console.error(`[verify-pod-text] batch ${i + 1}/${batches.length} FAILED: ${e.message} — its lines stay unapproved`)
      for (const l of batch) { unjudged++; log.push({ id: l.id, verdict: 'unjudged', reason: e.message }) }
      continue
    }

    const seen = new Set()
    const writes = []
    for (const v of verdicts) {
      const line = byId.get(v.id)
      if (!line || seen.has(v.id)) continue   // hallucinated or duplicated id
      seen.add(v.id)
      const isOk = v.verdict === 'ok'
      const review = {
        verdict: isOk ? 'ok' : 'flagged',
        reason: isOk ? null : String(v.reason || 'flagged without a reason'),
        model: served,
        checked_at: checkedAt,
        known_text_at_check: line.known_text,
        target_text_at_check: line.target_text,
        draft_side: DRAFT_SIDE,
      }
      if (isOk) ok++; else flagged++
      log.push({ id: line.id, source: line.reference_text, draft: line.draft_text, verdict: review.verdict, reason: review.reason })
      writes.push({ line, review, approve: isOk })
    }
    for (const l of batch) {
      if (!seen.has(l.id)) { unjudged++; log.push({ id: l.id, verdict: 'unjudged', reason: 'verifier returned no verdict for this id' }) }
    }

    if (!APPLY) continue

    // One transaction per batch: resumable, and a drifted row takes back only
    // its own batch rather than the whole run.
    try {
      await db.query('BEGIN')
      for (const w of writes) {
        const r = await db.query(
          `UPDATE listening_pod_sentences
              SET target_text_approved_at = CASE WHEN $3 THEN now() ELSE NULL END,
                  target_text_approved_by = CASE WHEN $3 THEN $4::text ELSE NULL END,
                  target_text_review      = $5::jsonb,
                  updated_at              = now()
            WHERE id = $1 AND ${DRAFT_COL} = $2 AND target_text_draft`,
          [w.line.id, w.line.draft_text, w.approve, approvedBy(served), JSON.stringify(w.review)])
        if (r.rowCount !== 1) {
          throw new Error(`DRIFT ${w.line.id}: expected one draft row carrying the words verified, matched ${r.rowCount}; batch rolled back`)
        }
        written++

        // A VERDICT IS ABOUT THE LANGUAGE, NOT THE COURSE (Tom, 2026-09-20: "all
        // pods will be exactly the same for the language"). Every bound pod of this
        // target language holds these exact words at this exact line — the database
        // guarantees it — so a verifier that read them once has read them for all of
        // them. Approving only this course's row would leave the identical French
        // sentence sitting as unread draft in every other French course, and the next
        // pass would pay an LLM to read it again and could reach a different verdict.
        // Matched on the WORDS as well as the line, so a row whose text moved under us
        // is left alone rather than credited with a reading of something else.
        //
        // TARGET SIDE ONLY. known_text is legitimately per course — it is the
        // learner's own language — so a known-side verdict stays where it was made.
        if (DRAFT_SIDE === 'target') await db.query(
          `UPDATE listening_pod_sentences sib
              SET target_text_approved_at = CASE WHEN $3 THEN now() ELSE NULL END,
                  target_text_approved_by = CASE WHEN $3 THEN $4::text ELSE NULL END,
                  target_text_review      = $5::jsonb,
                  updated_at              = now()
             FROM listening_pods sp, listening_pods mine
            WHERE sib.pod_id = sp.id
              AND mine.id = $6
              AND sp.canonical_lang_text AND mine.canonical_lang_text
              AND split_part(sp.course_code, '_for_', 1) = split_part(mine.course_code, '_for_', 1)
              AND sib.global_order = (select global_order from listening_pod_sentences where id = $1)
              AND sib.target_text = $2
              AND sib.id <> $1
              AND sib.target_text_draft
              AND sib.target_text_approved_at IS NULL`,
          [w.line.id, w.line.draft_text, w.approve, approvedBy(served), JSON.stringify(w.review), POD])
      }
      // Name the writer (tools/pods/CLAUDE.md rule 5): the batch's verdicts as one event.
      const identity = serviceIdentity(SURFACE, { role: 'verifier' })
      await db.query(
        `INSERT INTO content_edit_events (course_code, surface, operation, actor_kind, actor_id, actor_label, actor_verified, actor_role, scope, detail)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [podRows[0].course_code, SURFACE, 'pod-text-verify', identity.kind, String(identity.id), String(identity.label), identity.verified, identity.role,
          { pod_id: POD, line_ids: writes.map(w => w.line.id) },
          { served, ok: writes.filter(w => w.approve).length, flagged: writes.filter(w => !w.approve).length, draft_side: DRAFT_SIDE, job: process.env.CS_JOB_LABEL || null }])
      await db.query('COMMIT')
    } catch (e) {
      await db.query('ROLLBACK')
      console.error(`[verify-pod-text] batch ${i + 1} write FAILED: ${e.message}`)
      written -= writes.length
    }
    console.error(`[verify-pod-text] batch ${i + 1}/${batches.length}: ${writes.filter(w => w.approve).length} ok, ${writes.filter(w => !w.approve).length} flagged`)
  }

  await db.end()

  const summary = { pod: POD, model: MODEL, served: [...servedSeen], draft_side: DRAFT_SIDE, draft_lang: targetLang, reference_lang: referenceLang, total: lines.length, ok, flagged, unjudged, rows_written: APPLY ? written : 0 }
  const outFile = evidencePath(`docs/pods/verify-pod-text-${slugSafe}-${APPLY ? 'applied' : 'dryrun'}-log.json`)
  fs.writeFileSync(outFile, JSON.stringify({ mode: APPLY ? 'APPLIED' : 'DRY_RUN', summary, log }, null, 2))
  console.log(JSON.stringify({ mode: APPLY ? 'APPLIED' : 'DRY_RUN', summary, log_file: outFile }, null, 2))
})().catch(e => { console.error('FAILED:', e.message); process.exit(1) })
