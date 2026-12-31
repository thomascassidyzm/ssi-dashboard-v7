// services/shared/pod-tool-routes.cjs
//
// THE POD TOOLS, AS POPTY ROUTES (job #809, Tom 2026-11-03,
// r-2026-11-03-agents-act-on-popty-only-thr: "it's still just triggering the
// tools that exist in popty, rather than making up its own scripts").
//
// Three steps of a pod change used to be CLI tools an agent ran with a database
// login of its own: clone pod-1 to a held slug, move a staged line into the
// language's pod text, and switch over with learner progress migrated. These
// routes run THE SAME COMMITTED TOOLS, unchanged, as child processes of Popty,
// with Popty's own database login — so the agent needs no DB access at all, and
// every run is logged under the agent id the signed key proved.
//
// Why a child process and not require(): all three tools parse process.argv at
// load and call process.exit() on a refusal (pod-switchover at module scope).
// Run in-process, a refused switchover would take the Production API down with
// it. A child keeps each tool's own refusals, transaction and output exactly as
// the CLI has them — nothing re-implemented, nothing to drift.
//
// DRY RUN unless the body says "apply": true — the tools' own default, kept.
// Flags are an ALLOW-LIST per tool: a body key that is not listed is refused,
// and every human-only escape hatch is deliberately absent — clone's
// --serve-now (a copy onto a slug learners are served), switchover's
// --accept-miscredit / --accept-uncast-pod / --accept-inherited-split-audio /
// --rehearsal. Those stay a person at a terminal, never a standing agent key.
//
// THE RE-RECORDING STEPS (cs #149, 2026-12-29): rerecord (snapshot | publish),
// switch-clips and splice. A worker's own database connection reads last night's
// copy and its writes are refused (command-surface ops/db-worker-guard.cjs), so
// run by a worker the snapshot is stale, a "clean" switch dry run says nothing
// about live, and publish/splice upload a file and then fail to file it. Here
// they run on Popty's live login. Three extra rules, for these tools only:
//   1. the pod must be HELD, and not one the learning app serves by name
//      (pod-1, method-pod): a pod learners have is never edited in place;
//   2. switch-clips takes no path. It reads the one plan pod-rerecord's plan
//      stage wrote for that pod, and an apply must quote the sha256 the dry run
//      returned, so what is applied is exactly what was read back;
//   3. one run at a time per course, shared with an applying clone, language-text
//      or switchover: a retry after a client timeout must not start a second one.
// The render, cut and plan stages are not here: render already goes through
// Popty, cut reads only finished takes, plan reads only files.

'use strict'

const path = require('path')
const fs = require('fs')
const crypto = require('crypto')
const { execFile } = require('child_process')
const { evidencePath } = require('../../tools/lib/evidence-path.cjs')
const { SERVING_POD_SLUGS, LISTENING_EXTRA_POD_SLUGS } = require('../../tools/pods/serving-slug.cjs')

const REPO_ROOT = path.join(__dirname, '..', '..')
const SLUG = /^[a-z0-9][a-z0-9_.-]{0,63}$/
const COURSE = /^[a-z0-9_]{3,40}$/
const TEXT = /^[^\n\r\0]{0,200}$/
const ROLE = /^[a-z0-9_.-]{1,64}$/

// body key -> { flag, re }  (value flags render as --flag=value)
// bool body key -> flag     (true renders as --flag)
const POD_TOOLS = Object.freeze({
  clone: {
    script: 'tools/pods/clone-pod.cjs',
    operation: 'pod-clone',
    values: {
      from: { flag: 'from', re: SLUG },
      to: { flag: 'to', re: SLUG },
      toCourse: { flag: 'to-course', re: COURSE },
      titleSuffix: { flag: 'title-suffix', re: TEXT },
      visibility: { flag: 'visibility', re: /^(held|draft)$/ }, // never 'live': going live is a human act
      requiredRole: { flag: 'required-role', re: ROLE },
    },
    required: ['to'],
    bools: {},
  },
  'language-text': {
    script: 'tools/pods/language-text-for-staged-pod.cjs',
    operation: 'pod-language-text',
    values: {
      staged: { flag: 'staged', re: SLUG },
      lines: { flag: 'lines', re: /^\d{1,4}(,\d{1,4}){0,199}$/ },
      bind: { flag: 'bind', re: SLUG },
    },
    required: [],
    bools: {},
  },
  switchover: {
    script: 'tools/pods/pod-switchover.cjs',
    operation: 'pod-switchover',
    values: {
      live: { flag: 'live', re: SLUG },
      staged: { flag: 'staged', re: SLUG },
      stamp: { flag: 'stamp', re: /^[0-9a-z-]{4,32}$/ },
      promoteTo: { flag: 'promote-to', re: SLUG },
      title: { flag: 'title', re: TEXT },
    },
    required: ['staged'],
    bools: { rollback: 'rollback' },
  },
  rerecord: {
    script: 'tools/pods/pod-rerecord.cjs',
    operation: 'pod-rerecord-publish',
    values: {
      stage: { re: /^(snapshot|publish)$/ },
      pod: { flag: 'pod', re: SLUG },
      job: { flag: 'job', re: /^#\d{1,4}$/ },
    },
    required: ['stage', 'pod', 'job'],
    bools: {},
    heldOnly: true,
    applyFlag: '--go',
    positional: (course, b) => [course, b.stage],
    timeoutMs: 60 * 60 * 1000, // publish files a couple of hundred clips; a stopped run resumes from published.json
  },
  'switch-clips': {
    script: 'tools/pods/switch-pod-clip-pointers.cjs',
    operation: 'pod-clip-switch',
    values: {
      pod: { re: SLUG },
      planSha256: { re: /^[0-9a-f]{64}$/ },
    },
    required: ['pod'],
    bools: {},
    heldOnly: true,
    positional: (course, b) => [switchPlanPath(course, b.pod)],
  },
  // Puts lines back from a rollback file switch-clips or splice wrote: the same tool, checks and sha rule.
  'undo-clips': {
    script: 'tools/pods/switch-pod-clip-pointers.cjs',
    operation: 'pod-clip-undo',
    values: {
      pod: { re: SLUG },
      file: { re: /^(switch-plan|splice)(\.rollback-[0-9TZ-]{20,30}){1,4}\.json$/ }, // a bare name in this pod's own folder
      planSha256: { re: /^[0-9a-f]{64}$/ },
    },
    required: ['pod', 'file'],
    bools: {},
    heldOnly: true,
    positional: (course, b) => [path.join(path.dirname(switchPlanPath(course, b.pod)), b.file)],
  },
  splice: {
    script: 'tools/pods/splice-sentence-clips.cjs',
    operation: 'pod-splice',
    values: {
      pod: { flag: 'pod', re: SLUG },
      orders: { flag: 'orders', re: /^\d{1,4}(,\d{1,4}){0,199}$/ }, // required: without it the tool walks the whole pod
    },
    required: ['pod', 'orders'],
    bools: { recutEnglish: 'recut-english' }, // English pieces only: recut-english.cjs
    heldOnly: true,
    positional: (course) => [course],
  },
})

/** Where pod-rerecord's plan stage writes its plan: the same expression as DIR in that tool. */
function switchPlanPath (courseCode, slug) {
  return evidencePath(`tools/pods/rerecord/${courseCode}_${slug}/switch-plan.json`)
}

/** The plan on disk must be for this pod, and an apply must quote the hash its dry run returned. */
function checkSwitchPlan (file, podId, { apply, planSha256 }) {
  let raw, plan
  try { raw = fs.readFileSync(file); plan = JSON.parse(raw.toString('utf8')) } catch (e) {
    return { error: `no readable plan at ${file} (${e.code || e.message}): run pod-rerecord's plan stage first` }
  }
  if (!plan || plan.podId !== podId) return { error: `the plan at ${file} is for ${plan && plan.podId}, not ${podId}` }
  if (!Array.isArray(plan.rows)) return { error: `the plan at ${file} has no rows` }
  if (plan.rows.some((r) => !r || [r.before, r.after].some((f) => f && typeof f === 'object' && 'target_text' in f))) {
    return { error: 'the plan changes target_text: this route moves clips only, because changed words would reach live pods that share them' }
  }
  const sha = crypto.createHash('sha256').update(raw).digest('hex')
  if (planSha256 && planSha256 !== sha) return { error: `the plan has changed since that dry run (now ${sha}): dry run again and read it back` }
  if (apply && !planSha256) return { error: 'apply needs planSha256, the value the dry run returned' }
  return { sha }
}

/**
 * PURE. Body -> argv for the tool, or a refusal. `apply` is the only write switch.
 * @returns {{ argv: string[], apply: boolean } | { error: string }}
 */
function buildPodToolArgv (toolName, courseCode, body) {
  const tool = POD_TOOLS[toolName]
  if (!tool) return { error: `unknown pod tool ${toolName}` }
  if (!COURSE.test(String(courseCode || ''))) return { error: 'bad course code' }
  const b = body && typeof body === 'object' ? body : {}
  const argv = tool.positional ? [] : [`--course=${courseCode}`]
  for (const key of Object.keys(b)) {
    if (key === 'apply') continue
    if (tool.values[key]) {
      const v = b[key]
      if (typeof v !== 'string' || !tool.values[key].re.test(v)) return { error: `${key}: not an accepted value` }
      if (tool.values[key].flag) argv.push(`--${tool.values[key].flag}=${v}`)
    } else if (tool.bools[key]) {
      if (typeof b[key] !== 'boolean') return { error: `${key} must be true or false` }
      if (b[key]) argv.push(`--${tool.bools[key]}`)
    } else {
      return { error: `${key} is not a flag this route passes to ${tool.script} (allowed: ${[...Object.keys(tool.values), ...Object.keys(tool.bools), 'apply'].join(', ')})` }
    }
  }
  for (const r of tool.required) if (!b[r]) return { error: `${r} is required` }
  // clone-pod itself now defaults a clone to 'held' (2026-11-13); the route still
  // names it explicitly so a clone through here is held unless the caller names
  // draft, whatever the tool's default ever becomes.
  if (toolName === 'clone' && !b.visibility) argv.push('--visibility=held')
  const apply = b.apply === true
  if (apply && b.stage === 'snapshot') return { error: 'snapshot changes nothing in the database: send it without apply' }
  if (tool.positional) argv.unshift(...tool.positional(courseCode, b))
  if (tool.heldOnly) argv.push('--held-only') // held is checked again at each write, small paced batches, stops on low memory: held-run.cjs
  if (apply) argv.push(tool.applyFlag || '--apply')
  return { argv, apply }
}

const tail = (s, n = 20000) => (s.length > n ? '…' + s.slice(-n) : s)

/** Run one committed pod tool as a child, with Popty's database login. Never throws. */
function runPodTool ({ script, argv, databaseUrl, agentId, timeoutMs = 15 * 60 * 1000, exec = execFile }) {
  return new Promise((resolve) => {
    const env = { ...process.env, DATABASE_URL: databaseUrl, CS_JOB_LABEL: agentId || 'popty-pod-route' }
    exec(process.execPath, [path.join(REPO_ROOT, script), ...argv], { cwd: REPO_ROOT, env, timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
      const exitCode = err ? (typeof err.code === 'number' ? err.code : null) : 0
      resolve({ exitCode, killed: !!(err && err.killed), stdout: tail(String(stdout || '')), stderr: tail(String(stderr || '')) })
    })
  })
}

const LEARNER_SLUGS = [...SERVING_POD_SLUGS, ...LISTENING_EXTRA_POD_SLUGS] // pod-1, method-pod
const running = new Map() // course code -> what is running on it

/**
 * The express handler for POST /api/admin/pods/:courseCode/<tool>.
 * deps: { gate(req,res) -> user|null, databaseUrl() -> string, podVisibility(podId) -> string|null, logger }
 */
function podToolRoute (toolName, { gate, databaseUrl, podVisibility, logger = console, run = runPodTool }) {
  const tool = POD_TOOLS[toolName]
  return async function handler (req, res) {
    // work-stamp.cjs: a restart waits for this even if the caller hangs up, from the first line to the last.
    let ended
    req.workDone = new Promise((resolve) => { ended = resolve })
    try { return await handle(req, res) } finally { ended() }
  }
  async function handle (req, res) {
    const who = await gate(req, res)
    if (!who) return
    const built = buildPodToolArgv(toolName, req.params.courseCode, req.body)
    if (built.error) { req.contentEdit?.wroteNothing(); return res.status(400).json({ error: built.error }) }
    const agentId = (req.agentAdmin && req.agentAdmin.agent) || who.email || who.id || 'unknown'
    let url
    try { url = databaseUrl() } catch (e) { req.contentEdit?.wroteNothing(); return res.status(503).json({ error: `Popty has no database login for pod tools: ${e.message}` }) }
    const course = req.params.courseCode
    const refuse = (code, error) => { req.contentEdit?.wroteNothing(); return res.status(code).json({ ok: false, error }) }
    const locks = built.apply || !!tool.heldOnly
    if (locks && running.has(course)) return refuse(409, `${running.get(course)} is still running on ${course}: wait for it, then read the state before trying again`)
    if (locks) running.set(course, `${toolName} (by ${agentId}, since ${new Date().toISOString()})`)
    let out, plan
    try {
      if (tool.heldOnly) {
        const podId = `${course}:${req.body.pod}`
        // By name as well as by "held": the learning app serves these slugs without reading visibility.
        if (LEARNER_SLUGS.includes(req.body.pod)) return refuse(409, `${podId} is a pod learners are given by name, whatever its visibility says: these steps run only on a held copy`)
        const visibility = await podVisibility(podId)
        if (visibility !== 'held') return refuse(409, `${podId} is ${visibility || 'not in the database'}, not held: these steps run only on a held copy`)
        if (tool.values.planSha256) {
          plan = checkSwitchPlan(built.argv[0], podId, { apply: built.apply, planSha256: req.body.planSha256 })
          if (plan.error) return refuse(409, plan.error)
        }
        // Who, and which pod, before anything runs: a run stopped part-way is on the record too.
        if (built.apply && req.contentEdit) {
          try {
            await req.contentEdit.record({ operation: tool.operation, scope: { course_code: course, pod_id: podId, tool: tool.script }, detail: { argv: built.argv, by: agentId, phase: 'starting' } })
          } catch (e) { return refuse(503, `could not record who is running this, so it did not run: ${e.message}`) }
        }
      }
      logger.info?.(`[PodTool] ${agentId} ${toolName} ${built.apply ? 'APPLY' : 'dry-run'} ${tool.script} ${built.argv.join(' ')}`)
      out = await run({ script: tool.script, argv: built.argv, databaseUrl: url, agentId, ...(tool.timeoutMs ? { timeoutMs: tool.timeoutMs } : {}) })
    } catch (e) {
      return refuse(500, `could not run ${tool.script}: ${e.message}`)
    } finally {
      if (locks) running.delete(course)
    }
    logger.info?.(`[PodTool] ${agentId} ${toolName} -> exit ${out.exitCode}${out.killed ? ' (timed out)' : ''}`)
    const ok = out.exitCode === 0
    if (tool.heldOnly && built.apply) { /* recorded before it ran */ } else if (!ok || !built.apply) req.contentEdit?.wroteNothing()
    else if (req.contentEdit) await req.contentEdit.record({ operation: tool.operation, scope: { course_code: req.params.courseCode, tool: tool.script }, detail: { argv: built.argv, by: agentId } }).catch(() => {})
    // exit 2 = the tool's own reasoned refusal (language-text); 1 = refused/failed.
    res.status(ok ? 200 : 409).json({ ok, tool: tool.script, apply: built.apply, by: agentId, argv: built.argv, ...(plan ? { planSha256: plan.sha } : {}), ...out })
  }
}

module.exports = { POD_TOOLS, buildPodToolArgv, switchPlanPath, checkSwitchPlan, runPodTool, podToolRoute }
