/**
 * VOICELAB — the lab's HTTP surface. Mounted from production-api.cjs in one line.
 *
 * Tom asked for "an actual LAB with parameters, running tests, and process and all
 * sorts" (2026-08-07). Three layers, and each one is an endpoint group here:
 *
 *   PARAMETERS  /params        every knob, per provider, with an honest supports[] flag
 *                              so the UI greys out what the provider does not honour —
 *                              and the gate thresholds, which really do reach the gates.
 *   TESTS       /estimate      what it will cost, BEFORE the run button is armed
 *               /runs          single clip, blind A/B, or a small batch
 *   PROCESS     /runs, /runs/:id, /runs/:id/rerun, /runs/:id/export
 *                              every run is an experiment: listed, re-runnable,
 *                              comparable side by side, exportable once approved
 *
 * ── WHAT THIS SURFACE WILL NEVER DO ────────────────────────────────────────────────
 * It does not write course_audio. It does not bind a slot. It does not write
 * `algorithm_config` — /export hands back JSON for a human to apply, which is Pod Lab's
 * rule and Pod Lab's reason: a config write is global to every learner within about five
 * minutes and has no draft/live split. A lab that could deploy from a slider is a lab
 * that can break every course from a slider.
 *
 * ── WHO MAY DO WHAT ────────────────────────────────────────────────────────────────
 * Reads and /estimate: any dashboard user — they spend nothing. POST /runs and
 * /runs/:id/rerun: admin only, because those are the two calls that spend money. Same
 * posture as services/api/audio-repair-routes.cjs, and the same mount signature.
 */

const fs = require('fs')

const lab = require('./lab.cjs')
const store = require('./store.cjs')
const params = require('./params.cjs')
// A cast slot is keyed on the DIALECT entity ('deu_at'); a PROVIDER only ever
// knows the base language ('deu'). Everything that steers a render, registers a
// voice's spoken languages or asks Cartesia a question uses the base.
const { baseLanguageOfCastKey } = require('../shared/cast-language-key.cjs')
const { kaiGoFromRequest } = require('../shared/agent-admin-identity.cjs')
const { castAssignedBy } = require('../shared/voice-cast-gate.cjs')
const content = require('./content.cjs')
const registry = require('./registry.cjs')
const cartesia = require('./cartesia.cjs')
const surfaceClones = require('./surface-clones.cjs')
const samples = require('./samples.cjs')
const podVoices = require('./pod-voices.cjs')
const picksStore = require('../pod-voice-picks.cjs')
const humanRecorded = require('../shared/human-recorded-roles.cjs')
const speakers = require('./speakers.cjs')
const consent = require('./consent.cjs')
const consentGate = require('../shared/voice-consent-gate.cjs')
const declaration = require('./declaration.cjs')
const consentCapture = require('./consent-capture.cjs')
const selfConsent = require('./self-consent.cjs')
const cloneConfirmation = require('./clone-confirmation.cjs')
const { isHumanVoiceLang } = require('../shared/human-voice-courses.cjs')

/**
 * @param {object} app        express app
 * @param {object} deps
 * @param {function} deps.requireAdmin          (req,res) -> user|null (responds on failure)
 * @param {function} deps.requireDashboardUser  (req,res) -> user|null (responds on failure)
 * @param {object}   [deps.logger]
 */
/** registry.SLOTS are the phrase-bearing slots; 'presentation' is cast and cleared too, gender-agnostic like guide (cast_voice_role v3). The guard used to reject it, so clearing a presentation slot was unreachable (#273). */
const AGENT_SLOT_PATH = /^\/languages\/[^/]+\/slot$/
/** The one lab read a same-host agent may make without a session (job #748): the voice catalogue. */
const AGENT_READ_PATH = /^\/params$/
const isCastableSlot = (slot) => slot === 'presentation' || registry.SLOTS.includes(slot)

/**
 * A gate that remembers who a token belonged to for a few seconds. Each lab
 * call used to cost ~1 s of auth (Supabase JWT check, dashboard row, learner
 * row, every course's casting) and paid it TWICE — once at the router's edge,
 * once in the route — so a warm visit's three reads spent ~6 s on identity
 * (Tom, 2026-10-12). Only a success is remembered, so a refusal is always
 * re-asked; the window is short so a changed dashboard_users row bites within
 * it.
 */
const GATE_MEMO_MS = Number(process.env.VOICELAB_GATE_MEMO_MS || 30000)
// An agent-signed request is admitted on its signature, before any token is
// looked at, so whatever Authorization header rode along with it proves
// nothing: it is neither served from the memo nor stored in it. Storing it
// turned one signed call into a 30-second reusable password for a made-up
// bearer token (lanes review of 3fb3cbf, 2026-10-15).
const isAgentCall = (req, user) => !!(req && req.agentAdmin) || !!(user && user.viaAgentKey)
function memoGate (gate) {
  const seen = new Map()
  return async (req, res) => {
    if (isAgentCall(req)) return gate(req, res)
    const token = req.headers && req.headers.authorization
    const now = Date.now()
    const hit = token && seen.get(token)
    if (hit && hit.exp > now) return hit.user
    const user = await gate(req, res)
    if (user && token && GATE_MEMO_MS > 0 && !isAgentCall(req, user)) {
      if (seen.size > 200) for (const [k, v] of seen) if (v.exp <= now) seen.delete(k)
      seen.set(token, { user, exp: now + GATE_MEMO_MS })
    }
    return user
  }
}

function mount (app, deps) {
  const requireAdmin = memoGate(deps.requireAdmin)
  const requireDashboardUser = memoGate(deps.requireDashboardUser)
  const {
    logger = console,
    // Defaulted rather than required, so mounting this router does not change
    // production-api.cjs's one-line mount call. Lazy for the same reason the
    // runner is lazy: requiring the client at mount time would make one missing
    // env var take the whole production API down at boot.
    supabase = () => require('../supabase-client.cjs').getClient(),
    // Injectable for the same reason `supabase` is: the sample routes' wire
    // contract — the NDJSON framing a progress bar reads — is testable without
    // spending a penny on TTS, but only if the renderer can be stood in for.
    samples: samplesModule = samples,
  } = deps

  // Lazy: mounting must not pull in phase8 or a TTS client, or one missing env var takes
  // the whole production API down at boot rather than failing one lab request.
  const runner = () => require('./runner.cjs')

  const who = (user) => user?.email || user?.username || user?.id || 'unknown'

  // THE VOICE CATALOGUE IS READABLE BY A SAME-HOST AGENT (job #748): GET /params spends nothing,
  // writes nothing and carries no personal data (Cartesia's catalogue incl. this estate's clones, and
  // the voice ids course_audio uses), so an agent naming itself with x-agent-id may read it — #739
  // could render audio on that header but not list the voices. /languages and /pod-voices stay
  // admin: they carry the emails of the people behind human voices (#183).
  // GET only, loopback only, attributed — services/shared/agent-read-identity.cjs.
  const agentReader = deps.agentReader || ((req) => require('../shared/agent-read-identity.cjs').agentReader(req, { logger }))
  const requireCatalogueReader = async (req, res) => req.agentRead || requireDashboardUser(req, res)

  /**
   * Read one multipart upload: a single audio clip plus text fields.
   *
   * Capped at 25 MB. A clone sample is seconds of speech, so anything larger is
   * a mistake or an abuse, and streaming it to a vendor unbounded is how a
   * "small" endpoint becomes a bill.
   */
  const MAX_UPLOAD_BYTES = 25 * 1024 * 1024
  function readUpload (req) {
    return new Promise((resolve, reject) => {
      let bus
      try {
        bus = require('busboy')({ headers: req.headers, limits: { files: 1, fileSize: MAX_UPLOAD_BYTES } })
      } catch (e) {
        return reject(Object.assign(new Error(`Expected a multipart upload: ${e.message}`), { status: 400 }))
      }
      const fields = {}
      const chunks = []
      let filename = 'sample.wav'
      let tooBig = false
      bus.on('field', (name, value) => { fields[name] = value })
      bus.on('file', (_name, stream, info) => {
        filename = info.filename || filename
        stream.on('data', (c) => chunks.push(c))
        stream.on('limit', () => { tooBig = true })
      })
      bus.on('error', (e) => reject(Object.assign(new Error(String(e.message)), { status: 400 })))
      bus.on('close', () => {
        if (tooBig) return reject(Object.assign(new Error(`Sample is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`), { status: 413 }))
        if (!chunks.length) return reject(Object.assign(new Error('No sample clip was uploaded.'), { status: 400 }))
        resolve({ clip: Buffer.concat(chunks), filename, fields })
      })
      req.pipe(bus)
    })
  }

  /**
   * Up to `n` items spread evenly across a list, in order and never repeated.
   * Three from a list of twenty-four is items 0, 11 and 23 — the ends and the
   * middle, which for a list sorted by length is short, medium and long.
   */
  function spread (rows, n) {
    if (rows.length <= n) return rows
    const out = []
    for (let i = 0; i < n; i++) {
      const at = Math.round((i * (rows.length - 1)) / (n - 1))
      if (!out.includes(rows[at])) out.push(rows[at])
    }
    return out
  }

  /**
   * The clips the estate already holds of ONE voice, longest first, one row per
   * FILE. SPENDS NOTHING — one indexed SELECT, and the URLs point at the
   * estate's own public bucket, so the browser plays the original.
   *
   * Deliberately not filtered to origin='human' the way speakers.listClips is:
   * the question here is "what does this voice sound like", and an ElevenLabs
   * guide voice that has been talking to learners for months answers it just as
   * well as a recordist's take does.
   */
  async function ownClips (voiceId, limit = 24) {
    const bucket = process.env.S3_BUCKET || 'ssi-audio-stage'
    const region = process.env.AWS_REGION || 'eu-west-1'
    const { data, error } = await supabase()
      .from('course_audio')
      .select('s3_key, duration_ms, text, role, course_code')
      .in('voice_id', require('../shared/clip-identity-lookup.cjs').voiceSpellings(voiceId))
      .not('s3_key', 'is', null)
      .order('duration_ms', { ascending: false })
      .limit(limit * 4)
    if (error) return []
    const byKey = new Map()
    for (const r of data || []) {
      if (!r.s3_key || r.s3_key.startsWith('pending/') || byKey.has(r.s3_key)) continue
      byKey.set(r.s3_key, {
        url: `https://${bucket}.s3.${region}.amazonaws.com/${r.s3_key}`,
        durationMs: Number(r.duration_ms || 0),
        text: r.text || '',
        role: r.role || null,
        course: r.course_code || null,
      })
    }
    return [...byKey.values()].slice(0, limit)
  }

  function fail (res, err, context) {
    const status = err && err.status ? err.status : 500
    if (status >= 500) logger.error?.(`[voicelab] ${context}:`, err)
    else logger.log?.(`[voicelab] ${context}: ${err.message}`)
    // `err.detail` rides alongside the sentence for the callers that have to
    // BRANCH on a refusal rather than merely show it. The consent gate is the
    // case that forced it (2026-09-01): the browser needs to know whether to
    // offer the attestation instead or to ask for the line to be read again,
    // and making a screen string-match English prose to find that out means the
    // day the sentence is redlined the screen silently takes the wrong branch.
    // The sentence stays the thing a human reads; the flag is the thing code reads.
    res.status(status).json({ error: err.message, code: err.code || 'voicelab_failed', ...(err.detail || {}) })
  }

  /**
   * An <audio src> cannot set an Authorization header, so the clip route also accepts the
   * same bearer token as `?access_token=`. It is the identical token through the identical
   * check — the transport changes, the gate does not.
   */
  function allowQueryToken (req) {
    if (!req.headers.authorization && req.query && req.query.access_token) {
      req.headers.authorization = `Bearer ${req.query.access_token}`
    }
  }

  // ── THE LAB IS AN ADMIN ROOM; THE CONSENT DOORS ARE NOT ───────────────────
  // Tom, 2026-09-25 ("fix both", job #183): a community builder's token used to
  // read /languages and /pod-voices whole — every voice on the estate and the
  // email addresses of the people behind them. Every route here is admin-only
  // EXCEPT the doors a builder's own screens open: the consent wording and
  // declaration (ConsentStep, from the cast panel and the course voice page),
  // self-consent to one's own clone, and hearing/confirming a clone
  // (CloneConfirm, from the team page). Those keep their own gates below.
  // One rule at the router's edge, so a route added tomorrow is locked by
  // default instead of open by default. router.admin-lock.test.cjs holds it.
  const COMMUNITY_DOORS = [
    ['GET', /^\/consent-wording$/],
    ['POST', /^\/voices\/[^/]+\/consent-declaration$/],
    ['POST', /^\/voices\/[^/]+\/consent-self$/],
    ['GET', /^\/voices\/[^/]+\/confirmation$/],
    ['POST', /^\/voices\/[^/]+\/confirmation$/],
  ]
  app.use('/api/voicelab', async (req, res, next) => {
    if (req.method === 'OPTIONS') return next()
    if (COMMUNITY_DOORS.some(([m, re]) => m === req.method && re.test(req.path))) return next()
    allowQueryToken(req)
    // THE SANCTIONED AGENT DOOR, ONE ROUTE WIDE (job #445, Tom 2026-10-14):
    // a signed same-host call (tools/agent-admin/call.cjs) holding scope
    // voice-slot:write may PUT a cast slot and nothing else in the lab. The
    // signature is single-use, so it is judged here once and the route reads
    // req.agentAdmin rather than asking again.
    if (deps.requireAdminOrAgent && req.headers['x-agent-admin'] && req.method === 'PUT' && AGENT_SLOT_PATH.test(req.path)) {
      if (!(await deps.requireAdminOrAgent(req, res, 'voice-slot:write'))) return
      return next()
    }
    if (req.method === 'GET' && AGENT_READ_PATH.test(req.path) && (req.agentRead = agentReader(req))) return next()
    if (!(await requireAdmin(req, res))) return
    next()
  })

  // ── PARAMETERS ────────────────────────────────────────────────────────────
  // ── EVERY LAB WRITE FORGETS THE HELD LANGUAGES VIEW ──────────────────────
  // Casting a slot, clearing one, cloning, registering, recording consent,
  // nudging a pace — all of them change what /languages answers, and all of
  // them come through this router. One hook on the method beats remembering to
  // call invalidate() at eleven call sites and forgetting it at the twelfth.
  // Fires on the way OUT and only on success: a rejected cast changed nothing.
  // The one exception is a POD pick: /languages never reads the picks (cs #283).
  app.use('/api/voicelab', (req, res, next) => {
    const podPick = /^\/pod-voices\/[^/]+\/pick\/?$/.test(req.path)
    if (req.method !== 'GET' && req.method !== 'OPTIONS' && !podPick) {
      res.on('finish', () => { if (res.statusCode < 400) registry.invalidate() })
    }
    next()
  })

  // ── WARM AT BOOT, SO THE FIRST VISIT IS NOT THE COLD ONE ──────────────────
  // Only on the real client (a test injects its own `supabase` and must see
  // exactly the reads it counts). Never allowed to throw into startup.
  if (!deps.supabase && process.env.VOICELAB_PREWARM !== '0') {
    setTimeout(async () => {
      try {
        await params.cartesiaCatalogue()
        await Promise.all([
          registry.cachedBuild(supabase(), { cartesiaCatalogue: params._state().CARTESIA_CATALOGUE }),
          podVoices.cachedBuild(supabase()),
        ])
        logger.log?.('[voicelab] registry and pod voices warmed')
      } catch (e) { logger.log?.(`[voicelab] warm-up skipped: ${e.message}`) }
    }, 5000).unref?.()
  }

  app.get('/api/voicelab/params', async (req, res) => {
    if (!await requireCatalogueReader(req, res)) return
    try {
      res.json(await params.payload({ charsSpentToday: store.charsSpentToday() }))
    } catch (err) { fail(res, err, 'params') }
  })

  // ── THE PER-LANGUAGE REGISTRY — the lab's front door ─────────────────────
  //
  // Tom, 2026-08-28: "a single place to check configured voices per language".
  // Read-only and spends nothing, so it is open to any dashboard user; the two
  // writes below are admin, because casting a voice is an estate decision.

  // A held view carries the instant it was built as its ETag, so a screen that
  // already holds it is answered 304 with no body (the 1.4 MB registry never
  // crosses the wire twice) and any rebuild changes the tag.
  function sendHeld (req, res, payload) {
    res.set('ETag', payload.etag)
    res.set('Cache-Control', 'private, no-cache')
    if (req.headers['if-none-match'] === payload.etag) return res.status(304).end()
    res.json(payload)
  }

  app.get('/api/voicelab/languages', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      // The catalogue load is cached in params.cjs and never allowed to throw
      // into a request: a Cartesia outage must degrade this screen to
      // "registered voices only", not break it.
      await params.cartesiaCatalogue()
      const { CARTESIA_CATALOGUE } = params._state()
      // Held between loads — see registry.cjs. ?refresh=1 is the Refresh button.
      const refresh = req.query.refresh === '1' || req.query.refresh === 'true'
      sendHeld(req, res, await registry.cachedBuild(supabase(), { cartesiaCatalogue: CARTESIA_CATALOGUE, refresh }))
    } catch (err) { fail(res, err, 'languages') }
  })

  /**
   * The samples for one language: the real course line, and a playable URL for every
   * voice that already has a sample of it — cached here, or free from the estate's own
   * clips. Voices with neither come back in `missing`, with what preparing them costs.
   *
   * SPENDS NOTHING. Three SELECTs and a disk read. This is the call the page makes on
   * open, which is why it must never render: "open a language and it plays" is the
   * whole ask, and a page that renders on open is a page that spins.
   */
  /**
   * AN AUTHORED LINE, ONLY WHERE THE ESTATE HAS NONE (cs #716·AI, Kai 18 Nov:
   * "Kai wants every voice hearable"). Czech, Hungarian, Russian and Indonesian
   * had a course row but no seed text, no instruction clip, no known-side course
   * and no pod, so pickLine returned null and their native Cartesia voices could
   * never be sampled. The caller may then supply ONE line (`line`, ≤ HARD_CAP
   * chars). A language that has a real course line ignores it: the fair
   * comparison on the course's own words always wins. Returns null when unused.
   */
  async function authoredLine (language, text) {
    const t = String(text || '').trim()
    if (!t) return null
    if (await samplesModule.pickLine(language)) return null
    return {
      language,
      text: t.slice(0, samplesModule.HARD_CAP || 200),
      knownText: '',
      course: null,
      courseName: null,
      source: 'authored audition line (this language has no course line)',
      kind: 'authored',
    }
  }

  app.get('/api/voicelab/languages/:language/samples', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      const language = String(req.params.language || '').trim()
      if (!language) throw Object.assign(new Error('language is required'), { status: 400 })
      const voiceIds = String(req.query.voices || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 200)
      const line = await authoredLine(language, req.query.line)
      res.json(await samplesModule.read({ language, voiceIds, ...(line ? { line } : {}) }))
    } catch (err) { fail(res, err, `samples ${req.params.language}`) }
  })

  /**
   * Prepare the missing samples for one language.
   *
   * SPENDS MONEY — one Cartesia clip per voice, on the line above, capped at
   * SAMPLE_PREPARE_MAX voices per press and refused on top of that by the lab's daily
   * character ceiling. Ledgered per clip the moment the money is spent, so the ceiling
   * and the spend report both count a sample exactly as they count an audition.
   * Nothing here writes course_audio.
   */
  /**
   * ONE PRESS COVERS THE WHOLE ROW (Tom, 2026-08-31). The cap was 12, which on
   * a 21-voice Chinese row or an 80-voice French one left most of the list as
   * dots after a press — and a press that half-works is why the row looked
   * unpreviewable in the first place. 80 is the registry's own candidate cap,
   * so the ceiling here is now the row, not an arbitrary slice of it. The daily
   * character ceiling still governs underneath, per clip.
   */
  const SAMPLE_PREPARE_MAX = 80
  app.post('/api/voicelab/languages/:language/samples/prepare', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const language = String(req.params.language || '').trim()
      if (!language) throw Object.assign(new Error('language is required'), { status: 400 })
      const voiceIds = ((req.body || {}).voiceIds || []).map((s) => String(s).trim()).filter(Boolean)
      if (!voiceIds.length) throw Object.assign(new Error('voiceIds is required'), { status: 400 })
      const max = Math.min(Number((req.body || {}).max) || SAMPLE_PREPARE_MAX, SAMPLE_PREPARE_MAX)
      const line = await authoredLine(language, (req.body || {}).line)
      const out = await samplesModule.prepare({
        language, voiceIds, maxVoices: max, force: Boolean((req.body || {}).force),
        renderOne: (a) => runner().renderOne(a),
        ...(line ? { line } : {}),
      })
      logger.log?.(`[voicelab] prepared ${out.rendered.length} sample(s) for ${language} (${out.chars} chars) for ${who(user)}`)
      res.json({ ok: true, maxPerPress: SAMPLE_PREPARE_MAX, ...out })
    } catch (err) { fail(res, err, `prepare-samples ${req.params.language}`) }
  })

  /**
   * The same press, reported CLIP BY CLIP as it happens.
   *
   * A twenty-voice row takes a couple of minutes to render, and a button that
   * goes quiet for two minutes is a button nobody trusts. So this writes one
   * NDJSON line per clip the moment that clip exists — the screen plays voice
   * one while voice fourteen is still rendering — and a final line carrying the
   * whole refreshed state, which is exactly what the plain endpoint returns.
   *
   * NDJSON rather than SSE because every lab endpoint is behind a bearer token
   * and EventSource cannot carry a header; a streamed fetch can.
   *
   * Once the first byte is written the status code is spent, so an error after
   * that point is a `{ "error": … }` LINE, never a 500 the client cannot see.
   */
  app.post('/api/voicelab/languages/:language/samples/prepare/stream', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    const language = String(req.params.language || '').trim()
    const write = (o) => { res.write(`${JSON.stringify(o)}\n`) }
    try {
      if (!language) throw Object.assign(new Error('language is required'), { status: 400 })
      const voiceIds = ((req.body || {}).voiceIds || []).map((s) => String(s).trim()).filter(Boolean)
      if (!voiceIds.length) throw Object.assign(new Error('voiceIds is required'), { status: 400 })
      const max = Math.min(Number((req.body || {}).max) || SAMPLE_PREPARE_MAX, SAMPLE_PREPARE_MAX)
      res.set('Content-Type', 'application/x-ndjson; charset=utf-8')
      res.set('Cache-Control', 'no-cache, no-transform')
      res.set('X-Accel-Buffering', 'no')
      res.flushHeaders?.()
      const out = await samplesModule.prepare({
        language, voiceIds, maxVoices: max, force: Boolean((req.body || {}).force),
        renderOne: (a) => runner().renderOne(a),
        onClip: (ev) => write({ clip: ev }),
      })
      logger.log?.(`[voicelab] prepared ${out.rendered.length} sample(s) for ${language} (${out.chars} chars) for ${who(user)}`)
      write({ done: true, ok: true, maxPerPress: SAMPLE_PREPARE_MAX, ...out })
      res.end()
    } catch (err) {
      logger.error?.(`[voicelab] prepare-samples-stream ${language}: ${err.message}`)
      if (res.headersSent) { write({ done: true, error: err.message }); res.end() }
      else fail(res, err, `prepare-samples-stream ${language}`)
    }
  })

  // ── POD VOICES — one row per LANGUAGE, and Tom's pick ────────────────────
  //
  // Tom, 2026-09-19: "I listened to the Italian one on the plane yesterday and
  // the female Italian voice was a shocker. So I am going to choose all the
  // voices carefully myself. We CAN do all the translations and leave the pod
  // TTS as pending."
  //
  // A sibling lane to the per-language registry above, asked about the
  // listening pod instead of the course material. The read spends nothing; the
  // audition spends through the SAME governed path a course-line audition does
  // (lab.refuse, the daily ceiling, the ledger, the on-disk cache); the pick
  // writes one app_config row and renders nothing at all.
  //
  // NOTHING ON THIS PATH RENDERS POD AUDIO. An audition clip lives in the lab's
  // own sample store, never in course_audio and never on a pod sentence.

  app.get('/api/voicelab/pod-voices', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      const refresh = req.query.refresh === '1' || req.query.refresh === 'true'
      sendHeld(req, res, await podVoices.cachedBuild(supabase(), { refresh }))
    } catch (err) { fail(res, err, 'pod-voices') }
  })

  /**
   * Candidate samples for one language, ON ITS OWN POD LINE. SPENDS NOTHING —
   * what is already cached here or already owned by the estate, plus the plain
   * list of voices that have neither.
   */
  app.get('/api/voicelab/pod-voices/:language/samples', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      const language = String(req.params.language || '').trim()
      if (!language) throw Object.assign(new Error('language is required'), { status: 400 })
      const line = await podVoices.lineFor(supabase(), language)
      if (!line) throw Object.assign(new Error(`${language} has no listening pod to audition on`), { status: 404 })
      const voiceIds = String(req.query.voices || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 200)
      res.json(await samplesModule.read({ language, voiceIds, line }))
    } catch (err) { fail(res, err, `pod-samples ${req.params.language}`) }
  })

  /**
   * Render the missing candidate clips for one language, on the SAME pod line
   * every other candidate for that language was judged on — "must be the same
   * phrases for a fair test" (Tom, 2026-08-31), which is why the line is read
   * from the row rather than taken from the caller.
   *
   * SPENDS MONEY, through lab.refuse() and the ledger exactly as a course-line
   * audition does. Capped harder than the course lane: picking a pod voice is
   * a shortlist of a handful, not a sweep of eighty.
   */
  const POD_SAMPLE_PREPARE_MAX = 12
  app.post('/api/voicelab/pod-voices/:language/samples/prepare', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const language = String(req.params.language || '').trim()
      const line = await podVoices.lineFor(supabase(), language)
      if (!line) throw Object.assign(new Error(`${language} has no listening pod to audition on`), { status: 404 })
      const voiceIds = ((req.body || {}).voiceIds || []).map((s) => String(s).trim()).filter(Boolean)
      if (!voiceIds.length) throw Object.assign(new Error('voiceIds is required'), { status: 400 })
      const max = Math.min(Number((req.body || {}).max) || POD_SAMPLE_PREPARE_MAX, POD_SAMPLE_PREPARE_MAX)
      const out = await samplesModule.prepare({
        language, voiceIds, line, maxVoices: max, force: Boolean((req.body || {}).force),
        renderOne: (a) => runner().renderOne(a),
      })
      logger.log?.(`[voicelab] pod audition: ${out.rendered.length} clip(s) for ${language} (${out.chars} chars) for ${who(user)}`)
      res.json({ ok: true, maxPerPress: POD_SAMPLE_PREPARE_MAX, ...out })
    } catch (err) { fail(res, err, `pod-prepare ${req.params.language}`) }
  })

  /**
   * PICK — this voice is what this LANGUAGE's pod speaks in.
   *
   * Writes one app_config row (pod_voice_picks) and nothing else: no render, no
   * queue, no course_audio, no listening_pods write. The pick is what
   * tools/pod-sync.cjs casts through and what phase8 refuses to render without.
   *
   * `expect` is the stale-tab guard: pass the pick the screen was showing and a
   * pick that has moved underneath is refused rather than overwritten.
   */
  app.put('/api/voicelab/pod-voices/:language/pick', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const language = String(req.params.language || '').trim()
      const { gender, voice, expect } = req.body || {}
      await picksStore.savePick(supabase(), { language, gender, voice, by: who(user), expect })
      logger.log?.(`[voicelab] pod voice picked: ${language} ${gender} -> ${voice && voice.voice_id} by ${who(user)}`)
      res.json({ ok: true, language, gender, pick: picksStore.pickFor(await picksStore.loadPicks(supabase()), language, gender) })
    } catch (err) { fail(res, err, `pod-pick ${req.params.language}`) }
  })

  app.delete('/api/voicelab/pod-voices/:language/pick', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const language = String(req.params.language || '').trim()
      const gender = String(req.query.gender || '')
      await picksStore.clearPick(supabase(), { language, gender })
      logger.log?.(`[voicelab] pod voice pick cleared: ${language} ${gender} by ${who(user)}`)
      res.json({ ok: true, language, gender })
    } catch (err) { fail(res, err, `pod-pick-clear ${req.params.language}`) }
  })

  /**
   * Cast a voice into a slot: (slot, language, gender, rank).
   *
   * `slot` is 'phrase' (the male/female course-material voices — the default,
   * and what every existing caller means) or 'guide' (the instruction and
   * encouragement voice, one per KNOWN language, no gender axis).
   *
   * SPENDS NOTHING. This writes one row of voice_language_roles and nothing
   * else — no render is triggered, no course_audio row is touched, no
   * voice_config is written. Casting and rendering are deliberately separate:
   * the lab exports a config for a human to apply, and that rule survives.
   */
  /**
   * ── THE HUMAN-VOICE GUARD, AT THE FRONT DOOR (Tom, 2026-08-31) ───────────
   *
   * "A visible refusal beats a quiet one." A cast on a language whose courses
   * are human-recorded must not be written and then quietly ignored by the
   * reader: the operator has to be told, on screen, before they walk away.
   *
   * Two outcomes, and which one applies is arithmetic, not taste:
   *   EVERY course this cast could reach is human-recorded → 409, no write.
   *   SOME are → the cast is written for the synthetic courses and the response
   *   names the ones it will not speak over, so the screen can show them.
   *
   * Read live rather than from registry.build(): this is one small SELECT and
   * the answer must be the state at the moment of the tap, not the state when
   * the page was opened.
   */
  async function humanGuardFor (language, slot) {
    const db = supabase()
    const [{ data: courses }, humanRows] = await Promise.all([
      db.from('courses').select('course_code, target_lang, known_lang, voice_config'),
      humanRecorded.loadHumanRecordedRoles(db),
    ])
    const list = courses || []
    const affected = humanRecorded.humanRecordedForLanguage({
      language, slot, courses: list, humanRows,
    })
    // How many courses this cast could reach AT ALL, so "all of them are human"
    // is a fact rather than an impression.
    const reach = (slot === 'guide' || slot === 'known')
      ? list.filter((c) => c.known_lang === language).length
      : list.filter((c) => c.target_lang === language || c.known_lang === language).length
    return { ...affected, reach, blocked: reach > 0 && affected.total >= reach }
  }

  app.put('/api/voicelab/languages/:language/slot', async (req, res) => {
    const user = req.agentAdmin ? req.agentAdmin.user : await requireAdmin(req, res)
    if (!user) return
    try {
      const language = String(req.params.language || '').trim()
      const { rank, voiceId, notes = null } = req.body || {}
      // THE GUIDE SLOT IS NOT A GENDERED SLOT (Tom, 2026-08-29). It is one
      // voice per known language — the instruction and encouragement voice —
      // so a guide cast carries no gender from the caller. `gender` is still
      // written, because it is in the primary key, but it records the VOICE's
      // own gender as a fact and nothing reads it to decide anything. A partial
      // unique index keeps one guide per (language, rank) regardless.
      const slot = String((req.body || {}).slot || 'phrase')
      if (!isCastableSlot(slot)) {
        throw Object.assign(new Error(`slot must be one of ${[...registry.SLOTS, 'presentation'].join(', ')}`), { status: 400 })
      }
      const genderAgnostic = slot === 'guide' || slot === 'presentation'
      const gender = genderAgnostic ? null : (req.body || {}).gender
      if (!language) throw Object.assign(new Error('language is required'), { status: 400 })

      // 'known' is gendered exactly like 'phrase' (services/shared/language-voice-cast.cjs KNOWN_SLOT).
      if (!genderAgnostic && !registry.GENDERS.includes(gender)) {
        throw Object.assign(new Error(`gender must be one of ${registry.GENDERS.join(', ')}`), { status: 400 })
      }
      const r = Number(rank)
      if (!Number.isInteger(r) || r < 0 || r >= registry.REQUIRED_RANKS) {
        throw Object.assign(new Error(`rank must be an integer 0..${registry.REQUIRED_RANKS - 1}`), { status: 400 })
      }
      if (!voiceId) throw Object.assign(new Error('voiceId is required — to empty a slot use DELETE'), { status: 400 })

      // THE HUMAN-VOICE GUARD. Checked BEFORE the voice is registered, so a
      // refused cast leaves no trace anywhere — not even a stray `voices` row.
      const guard = await humanGuardFor(language, slot)
      if (guard.blocked) {
        const names = guard.courses.map((c) => `${c.course} (${c.roles.join(', ')})`).join(', ')
        return res.status(409).json({
          error: `Every ${slot === 'guide' ? 'course taught from' : 'course that uses'} ${language} is human-recorded, so this cast would speak over real recordings and has NOT been saved: ${names}. Their gaps are a recording worklist, not a casting gap (Tom 2026-08-31; services/shared/human-voice-courses.cjs).`,
          code: 'HUMAN_RECORDED',
          language,
          slot,
          humanRecorded: guard,
        })
      }

      // ── THE RULING-LEVEL BACKSTOP: cym, bre and pdc, ALWAYS ─────────────
      // The guard above is computed from DATA — it refuses when every course
      // the cast reaches is already human-recorded. That is the right general
      // rule and it catches Welsh today. It would stop catching Welsh the
      // moment somebody added a cym course with no recordings in it yet, and
      // "there are no recordings yet" is precisely a Welsh RECORDING WORKLIST,
      // never a licence to synthesise.
      //
      // So this is the ruling stated as a rule rather than derived from a
      // count. Tom, 2026-08-13, as a hard rule: "Aran's and Catrin's
      // recordings are never overwritten by synthesis", and cym/bre/pdc are
      // permanently excluded from every TTS render queue with deliberately no
      // env var and no --force flag. A HUMAN voice may still be cast into
      // them — that is what the slot is FOR on those languages.
      if (isHumanVoiceLang(language)) {
        const { data: pv } = await supabase()
          .from('voices').select('type').eq('voice_id', String(voiceId)).maybeSingle()
        const isHumanVoice = pv ? pv.type === 'human' : /^human/i.test(String(voiceId))
        if (!isHumanVoice) {
          return res.status(409).json({
            error: `${language} is human-voiced only — Aran's and Catrin's recordings are never replaced by synthesis (Tom's ruling, 2026-08-13). A synthetic voice cannot be cast into it, and its gaps are a recording worklist rather than a render backlog.`,
            code: 'HUMAN_VOICE_LANGUAGE',
            language,
            slot,
          })
        }
      }

      // ── THE CONSENT BLOCK (Tom's ruling, 2026-08-31) ────────────────────
      //
      //   "we are never going to use a voice without consent"
      //
      // A hard refusal, not a warning. The 2026-08-31 consent flow shipped a
      // castWarning() and said in its own comments that "a hard block is Tom's
      // call and he has not made it"; he has now made it, and this is it.
      //
      // Checked HERE — before the voice is registered, before the upsert — for
      // the same reason the human-voice guard is: a refused cast must leave no
      // trace anywhere, not even a stray `voices` row for a person nobody has
      // asked. It applies only where the consent question is real (a clone, a
      // human recordist, or any voice with a consent state already recorded);
      // a vendor's stock catalogue voice has nobody to ask and is untouched.
      //
      // THE CLIENT CANNOT GET ROUND IT. The screen hides and disables the
      // control, but this is the endpoint that writes the row, so a hand-rolled
      // curl, a stale tab or a future screen that forgets all get the same 409.
      // A surface My-Voice clone is refused even if a `voices` row for it already exists (#587).
      surfaceClones.assertNotSurfaceClone(String(voiceId))

      await consentGate.assertConsented(String(voiceId), {
        db: supabase(),
        context: `cast ${slot} ${language}`,
      })

      // A voice can only hold a slot if it has a `voices` row — the slot table
      // carries a foreign key to it. The Languages screen offers Cartesia
      // catalogue voices that may not be registered yet, so registering is done
      // here rather than making the operator do it as a separate step. It is
      // still only a catalogue lookup and an upsert; nothing renders.
      let slotVoiceId = String(voiceId)
      const { data: existing } = await supabase()
        .from('voices').select('voice_id, gender').eq('voice_id', slotVoiceId).maybeSingle()
      let voiceGender = existing ? existing.gender : null
      if (!existing && /^cartesia_/.test(slotVoiceId)) {
        const meta = await cartesia.fetchVoice(slotVoiceId)
        const voice = await cartesia.registerVoice(supabase(), {
          voiceId: slotVoiceId,
          name: meta.name,
          language: meta.language,
          gender: meta.gender === 'feminine' ? 'f' : meta.gender === 'masculine' ? 'm' : gender,
          registeredBy: who(user),
        })
        slotVoiceId = voice.voice_id
        voiceGender = voice.gender || null
      }

      // ── THE VOICE ALREADY SPEAKING THIS LANGUAGE ────────────────────────
      // Eleven of the twelve known languages read their instructions in a voice
      // that has no `voices` row — the estate has been rendering them from
      // per-course voice_config blocks for a long time. The slot table carries
      // a foreign key, so without this the Languages screen would show "eng is
      // currently Aran" beside a slot that could not be cast. Registering is a
      // single upsert of what the voice id already tells us; NOTHING renders,
      // and `human_recording` is refused because it is a marker on a clip
      // rather than a voice anything can speak with.
      if (!existing && !/^cartesia_/.test(slotVoiceId)) {
        if (slotVoiceId === 'human_recording') {
          throw Object.assign(new Error('human_recording is a marker on a clip, not a voice that can be cast into a slot.'), { status: 400 })
        }
        const engine = String(slotVoiceId).split('_')[0].toLowerCase()
        const { error: regErr } = await supabase().from('voices').upsert({
          voice_id: slotVoiceId,
          type: 'tts',
          tts_engine: engine,
          display_name: slotVoiceId,
          // The BASE language: this records what the voice can SPEAK, and a
          // provider has no notion of 'deu_at'. Which dialect it is cast for
          // is the slot's business, not the voice row's.
          languages: [baseLanguageOfCastKey(language) || language],
          gender: registry.GENDERS.includes(gender) ? gender : null,
          is_active: true,
          notes: `Registered by the Voice Lab on ${new Date().toISOString().slice(0, 10)} when cast into the ${slot} slot for ${language}: it was already speaking this language's clips but had no voices row.`,
        }, { onConflict: 'voice_id' })
        if (regErr) throw Object.assign(new Error(`could not register voice ${slotVoiceId}: ${regErr.message}`), { status: 400 })
        voiceGender = registry.GENDERS.includes(gender) ? gender : null
      }

      // A guide or presentation row's gender (both gender-agnostic; #677) is the VOICE's own, recorded as a fact and read by
      // nothing. Where the voice row carries none — Aran's does not — 'm' is
      // written to satisfy the key's NOT NULL, and the one-guide-per-rank index
      // is what actually keeps the slot single.
      const rowGender = genderAgnostic ? (registry.GENDERS.includes(voiceGender) ? voiceGender : 'm') : gender

      // ATOMIC: a voice holds one rank per (slot, language, gender) (the no_self_backup
      // index), so promoting a backup to primary — or any move to the other rank — must
      // leave the old rank and fill the new one in ONE transaction, the displaced voice
      // taking the vacated rank. A plain upsert of the target rank trips the index (#263).
      const { data: castOut, error } = await supabase().rpc('cast_voice_role', {
        p_slot: slot, p_language: language, p_gender: rowGender, p_rank: r,
        p_voice_id: slotVoiceId, p_notes: notes, p_assigned_by: castAssignedBy(kaiGoFromRequest(req), who(user)),
      })
      if (error) throw Object.assign(new Error(error.message), { status: 400 })

      logger.log?.(`[voicelab] cast ${slot} ${language}/${rowGender}/rank${r} = ${slotVoiceId} by ${who(user)}`)
      if (guard.total) {
        logger.log?.(`[voicelab] cast ${slot} ${language} SKIPS ${guard.total} human-recorded course(s): ${guard.courses.map((c) => c.course).join(', ')}`)
      }
      // `skipped` is the visible half of the refusal: the cast is saved, and the
      // response says out loud which courses it will not reach and why, so the
      // screen can show it rather than the operator discovering it at render.
      res.json({
        ok: true, language, slot, gender: rowGender, rank: r, voiceId: slotVoiceId,
        swapped: !!(castOut && castOut.swapped), displaced: (castOut && castOut.displaced) || null,
        skipped: guard.courses,
        skippedTotal: guard.total,
        reach: guard.reach,
      })
    } catch (err) { fail(res, err, 'cast') }
  })

  /**
   * Register a Cartesia catalogue voice into `voices` so it becomes castable.
   *
   * SPENDS NOTHING: a catalogue lookup and one database upsert. No speech is
   * rendered. This is the lever tts-provider-policy.cjs names for turning
   * Cartesia on for a language.
   */
  app.post('/api/voicelab/voices/cartesia/register', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const { voiceId, language, gender = null, name = null } = req.body || {}
      if (!voiceId) throw Object.assign(new Error('voiceId is required'), { status: 400 })
      // Ask Cartesia rather than trusting the caller: registering a voice id
      // that does not exist would create a row that fails at render time, which
      // is the false-green this whole screen exists to prevent.
      const meta = await cartesia.fetchVoice(voiceId)
      surfaceClones.assertNotSurfaceClone(voiceId, meta.name) // Cartesia's own name, whatever the caller renames it to (#587)
      const voice = await cartesia.registerVoice(supabase(), {
        voiceId,
        name: name || meta.name,
        language: language || meta.language,
        gender: gender || (meta.gender === 'feminine' ? 'f' : meta.gender === 'masculine' ? 'm' : null),
        registeredBy: who(user),
      })
      // The catalogue is memoised for the life of the process, so a voice
      // registered a second ago would otherwise be invisible in the lab's own
      // menu until the next restart.
      params.invalidateCartesiaCatalogue()
      logger.log?.(`[voicelab] registered cartesia voice ${voiceId} by ${who(user)}`)
      res.json({ ok: true, voice })
    } catch (err) { fail(res, err, 'register-cartesia-voice') }
  })

  /**
   * Clone a voice on Cartesia from one uploaded sample.
   *
   * RENDERS NOTHING and CANNOT trigger a bulk run: it uploads a sample and
   * returns a voice id. Hearing the result is a separate, capped audition
   * through the ordinary render path, which the daily character ceiling still
   * governs. Admin only, because it creates a resource on a metered vendor
   * account.
   */
  app.post('/api/voicelab/voices/cartesia/clone', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const parsed = await readUpload(req)
      const { clip, filename, fields } = parsed

      // ── THE CONSENT GATE (2026-09-01) ─────────────────────────────────────
      //
      // Tom: "A clone must not be creatable from a browser recording where the
      // phrase was not read." So this route will not reach Cartesia at all
      // until it can say, in a column, what this person consented to.
      //
      // The three ways through live in declaration.captureDeclaration, not
      // here, because recordist onboarding needs the identical three and a rule
      // that lives in two routes is one redline away from meaning two things.
      const person = fields.person || null
      const declarationRecord = await declaration.captureDeclaration({
        clip,
        sampleFrom: fields.sampleFrom,
        agreed: String(fields.declarationAgreed || '').trim().toLowerCase() === 'true',
        attestedBy: fields.attestedBy,
        person,
        language: fields.language,
      })

      const out = await cartesia.createClone(supabase(), {
        clip,
        filename,
        name: fields.name,
        language: fields.language,
        gender: fields.gender || null,
        description: fields.description || null,
        registeredBy: who(user),
        // WHOSE VOICE IT IS. Required — see cartesia.createClone. Still
        // required even with a declaration attached: a yes that cannot be
        // matched to a person is a record nobody can ever act on.
        person,
        personContact: fields.personContact || null,
        consentNote: fields.consentNote || null,
        source: fields.source || (filename ? `uploaded or recorded sample (${filename})` : 'uploaded sample'),
        // Merged over the birth record inside createClone, so the consent fact
        // is part of the voice's FIRST write — never a follow-up update.
        declaration: declarationRecord,
      })
      // Same reason as register, and it matters more here: this voice did not
      // exist a second ago, so without this the operator gets a green tick for
      // a voice they cannot then find or hear.
      params.invalidateCartesiaCatalogue()
      logger.log?.(`[voicelab] cloned cartesia voice ${out.cartesia.id} by ${who(user)} — consent ${declarationRecord.consent_declaration_kind}`)
      res.json({ ok: true, ...out })
    } catch (err) { fail(res, err, 'clone-cartesia-voice') }
  })

  /**
   * Hear a Cartesia voice — the audition, and the one place cloning touches money.
   *
   * WHY IT EXISTS (2026-08-30): cloning returned an id and nothing to listen to.
   * A clone you cannot hear is a clone you cannot judge, and the operator's next
   * move was to cast an unheard voice into a course, which is exactly the
   * false-green the Languages screen exists to prevent.
   *
   * THE CEILINGS, both of them:
   *  - CLONE_AUDITION_MAX_CLIPS (3 by default) caps one press. This is the
   *    ceiling cartesia.cjs already declared and nothing enforced.
   *  - lab.refuse() applies the lab's ordinary daily CHARACTER ceiling on top,
   *    so a finger stuck on the button stops at the same wall a batch run does.
   * Nothing here writes course_audio, casts a slot, or starts a run.
   */
  app.post('/api/voicelab/voices/cartesia/audition', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const { voiceId, language } = req.body || {}
      if (!voiceId) throw Object.assign(new Error('voiceId is required'), { status: 400 })

      const lang = params.findLanguage(baseLanguageOfCastKey(language) || language)
      if (!lang) {
        throw Object.assign(
          new Error(`The lab cannot steer "${language}". Auditioning is limited to the languages params.cjs knows how to steer; the voice is created and castable regardless.`),
          { status: 400 },
        )
      }

      // ── A REAL COURSE LINE, FROM A NAMED COURSE, BY DEFAULT ─────────────
      // Tom's commission, 2026-08-31: "hear it back saying a real course line".
      // Until now this route said whatever it was handed, and the page handed
      // it "This is what the new voice sounds like, on a full sentence." —
      // which tells you the voice can talk and nothing about whether it can
      // carry the course. The picker that answers this properly already exists
      // (samples.pickLine), it already NAMES the course it took the line from,
      // and it is already deterministic so two voices are compared on identical
      // text. So the audition uses it, and an explicit `sentences` array still
      // wins for anyone who wants to hear a specific line.
      let sentences = (req.body?.sentences || [])
        .map((t) => String(t || '').trim())
        .filter(Boolean)
        .slice(0, cartesia.CLONE_AUDITION_MAX_CLIPS)
      let line = null
      if (!sentences.length) {
        line = await samples.pickLine(lang.code) || await samples.pickLine(language)
        if (!line) {
          throw Object.assign(new Error(
            `No course line was found in ${language} to audition on, and no sentence was given. Type one to hear this voice.`,
          ), { status: 404 })
        }
        sentences = [line.text]
      }
      if (!sentences.length) throw Object.assign(new Error('Give the audition at least one sentence to say.'), { status: 400 })

      const cfg = {
        ...lab.normaliseConfig({ provider: 'cartesia', voiceId: String(voiceId).replace(/^cartesia_/, ''), language: lang.code }),
        key: 'A',
        // HEARING IT IS HOW IT GETS CONSENTED (Tom, 2026-08-31). A clone is born
        // one stamp short of castable and the block refuses to render it, which
        // would leave the person unable to hear the very thing they are being
        // asked to confirm. This flag opens exactly that door and no other: the
        // gate still refuses a refused, a withdrawn and a never-declared voice,
        // and an already-confirmed one comes through the ordinary way.
        consentAudition: true,
      }
      const refusal = lab.refuse({ kind: 'batch', sentences, configs: [cfg], charsSpentToday: store.charsSpentToday() })
      if (refusal) return res.status(refusal.status).json({ error: refusal.error, code: refusal.status === 429 ? 'ceiling_reached' : 'refused' })

      const clips = []
      for (const text of sentences) {
        const id = store.newId()
        const { mastered, durationMs } = await runner().renderOne({ text, cfg })
        store.writeClip(id, mastered)
        // Recorded the moment the money is spent, so the daily ceiling counts an
        // audition exactly as it counts a run.
        store.appendLedger({ audition: id, chars: text.length, provider: 'cartesia', voiceId: cfg.voiceId, language: cfg.language })
        clips.push({ id, text, durationMs, url: `/api/voicelab/clip/${id}.mp3` })
      }
      logger.log?.(`[voicelab] auditioned cartesia ${cfg.voiceId} on ${clips.length} clip(s) for ${who(user)}`)
      // `line` travels back so the screen can print the course beside the
      // audio. A line with no named course is the thing Tom corrected on
      // 2026-08-31: what is SAID belongs to the course, not the language.
      res.json({ ok: true, clips, line, maxClips: cartesia.CLONE_AUDITION_MAX_CLIPS })
    } catch (err) { fail(res, err, 'audition-cartesia-voice') }
  })

  // ── HEARD IT, AND SAID SO ─────────────────────────────────────────────────
  //
  // Tom, 2026-08-31: "automatic consent is better and then a click to confirm
  // or something, once voice clone has been generated."
  //
  // The second of the two stamps. Sign-up captures the yes in the abstract;
  // this is the yes to the actual object, made after the person has heard it.
  // Until it exists the voice is `awaiting_authorisation` and the standing
  // block refuses it everywhere — there is no half-consented state and nothing
  // new for any other gate to learn. The rules are
  // services/voicelab/clone-confirmation.cjs; these two routes only read and
  // write them.
  //
  // BOTH ANSWERS ARE ONE TAP. `reject` is not a cancel and not a "not yet": it
  // writes `refused`, which the block treats as final, because "that doesn't
  // sound like me" is a real answer and the only moment it can be given before
  // a learner hears the voice.
  //
  // AND SOMETIMES THE THING THEY HEAR IS NOT A CLONE (Tom, 2026-08-31):
  // "play back their OWN RECORDED TAKE as the confirmation instead of a
  // generated clone." Welsh, Breton and Cornish recordists are human-voiced by
  // design and Cartesia cannot clone those languages at all — so the object
  // they consent to is their own take, which is literally the audio a learner
  // will hear. Same stages, same block, same two answers; the only thing that
  // varies is where the audio comes from, and these routes are the only place
  // in the estate that has to know.

  // A DASHBOARD SESSION, NOT ADMIN — the same reasoning, and the same precedent,
  // as POST …/consent-declaration below (read its note). These two used to be
  // admin-only because the second stamp was born inside the Voice Lab, which is
  // an admin screen. It is not only there any more: from 2026-08-31 the cast
  // screens' own consent step holds a gated voice one stamp short, so an editor
  // who records a declaration and cannot then play the voice and confirm it
  // would be left holding a voice nobody can finish consenting — the lock with
  // no key, one step further along. What makes it safe is what these routes
  // CANNOT do: `confirmation` only ever writes an answer onto a voice that is
  // already `awaiting_hearing` with a declaration on it, it refuses outright to
  // touch any other stage (ALREADY_DECIDED below), and it can create nothing.
  // Overturning a decision stays on the admin PUT …/consent.

  /** What to show the person, and whether they can decide right now. */
  app.get('/api/voicelab/voices/:voiceId/confirmation', async (req, res) => {
    const user = await requireDashboardUser(req, res)
    if (!user) return
    try {
      const { voice, voiceId } = await readVoiceRow(req.params.voiceId)
      const own = await ownRecordingsToHear(voice, voiceId)
      res.json({
        ok: true,
        voiceId,
        ...cloneConfirmation.describe(voice, { voiceId, recordings: own ? own.count : null }),
        // The clips themselves, when the thing to hear is their own take. The
        // URLs point straight at the estate's own bucket, so the browser plays
        // the ORIGINAL file: nothing is rendered, nothing is copied, nothing is
        // spent, and the consent block's deliberate render hole is not touched.
        clips: own ? own.clips : [],
        // THE ID, EVEN WHEN THERE IS NO ROW. `{}` said nothing about which
        // voice this is, so a row-less recordist — `human_sasha_wanasky_deu_at`,
        // Aran's and Catrin's Welsh ids — came back `kind: 'stock'`, "a stock
        // voice licensed from the provider, no person to ask", which is the
        // opposite of true. personhood reads the id first (a `human_*` id is a
        // person by construction), so handing it the id is the whole fix.
        consent: consent.describe(voice || { voice_id: voiceId }),
      })
    } catch (err) { fail(res, err, 'clone-confirmation-read') }
  })

  /**
   * THIS PERSON'S OWN TAKES, or null when the thing to hear is a clone.
   *
   * The count is the load-bearing half — a recordist who has agreed at sign-up
   * but recorded nothing yet has nothing to play back, and offering them a
   * confirm button above silence would be exactly the blind signing the second
   * stamp exists to abolish. So the count travels into describe(), which
   * withholds both answers, and the POST below refuses on the same fact.
   *
   * Longest first (speakers.listClips already sorts that way) and capped small:
   * this is a listen-and-decide strip, not the clone-source picker.
   */
  async function ownRecordingsToHear (voice, voiceId) {
    if (cloneConfirmation.hearingSourceOf(voice, voiceId) !== cloneConfirmation.HEARING_SOURCES.OWN_RECORDING) {
      return null
    }
    try {
      const out = await speakers.listClips(supabase(), { voiceId, limit: CONFIRMATION_CLIPS })
      return { count: out.clips.length, clips: out.clips.slice(0, CONFIRMATION_CLIPS) }
    } catch (err) {
      // FAIL CLOSED, exactly as the consent gate does: if we cannot tell
      // whether this person has anything to hear, we do not offer them a button
      // that says they heard it.
      logger.warn?.(`[voicelab] could not read ${voiceId}'s own recordings: ${err.message}`)
      return { count: 0, clips: [], unreadable: err.message }
    }
  }

  /** Enough to pick a good one from, few enough to be a decision and not a list. */
  const CONFIRMATION_CLIPS = 5

  /** The click. `confirm` casts nothing but makes casting possible; `reject` closes it. */
  app.post('/api/voicelab/voices/:voiceId/confirmation', async (req, res) => {
    const user = await requireDashboardUser(req, res)
    if (!user) return
    try {
      const decision = String(req.body?.decision || '').trim().toLowerCase()
      if (decision !== 'confirm' && decision !== 'reject') {
        throw Object.assign(new Error('Say which answer this is: confirm or reject.'), { status: 400 })
      }
      const { voice, voiceId } = await readVoiceRow(req.params.voiceId)
      if (!voice) throw Object.assign(new Error(`There is no voice recorded as ${voiceId}, so there is nothing to confirm.`), { status: 404 })

      // SERVER-SIDE, LIKE EVERY OTHER PART OF THIS. A person confirming their
      // own recording must actually have one; the screen hides the buttons when
      // they do not, and hiding is not enforcing. Only the YES is refused — a
      // NO from somebody who has recorded nothing is still a real answer, and
      // "I do not want my voice used" must never need a recording first.
      const own = await ownRecordingsToHear(voice, voiceId)
      if (decision === 'confirm' && own && own.count === 0) {
        throw Object.assign(
          new Error(cloneConfirmation.NOTHING_RECORDED(voice.consent_person || voiceId)),
          { status: 409, code: 'NOTHING_TO_HEAR', detail: { voiceId, recordings: 0 } },
        )
      }

      const stage = cloneConfirmation.stageOf(voice)
      if (stage !== 'awaiting_hearing') {
        // Not an error to re-ask an already-decided voice, but it must not
        // overwrite an answer: a second confirm on a refused voice is exactly
        // how a no gets turned into a yes by somebody who was not there.
        throw Object.assign(
          new Error(cloneConfirmation.describe(voice, { voiceId }).heading),
          { status: 409, code: 'ALREADY_DECIDED', detail: { stage } },
        )
      }

      const patch = decision === 'confirm'
        ? cloneConfirmation.confirmedRecord({ voice, note: req.body?.note, recordedBy: who(user) })
        : cloneConfirmation.rejectedRecord({ voice, note: req.body?.note, recordedBy: who(user) })

      const { data, error } = await supabase()
        .from('voices')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('voice_id', voiceId)
        .select()
        .single()
      if (error) throw Object.assign(new Error(`voices update failed: ${error.message}`), { status: 502 })

      // The block caches verdicts for 30 seconds, and the whole point of a
      // confirm is that the next thing the operator does is cast.
      consentGate.clearCache()
      logger.log?.(`[voicelab] ${who(user)} recorded ${data.consent_person}'s ${decision} after hearing ${voiceId}`)
      res.json({
        ok: true,
        voiceId,
        decision,
        ...cloneConfirmation.describe(data, { voiceId, recordings: own ? own.count : null }),
        consent: consent.describe(data),
      })
    } catch (err) { fail(res, err, 'clone-confirmation-write') }
  })

  /**
   * The `voices` row behind an id, under EVERY spelling it may be stored as.
   * The same lookup the block uses, so the confirm screen and the refusal can
   * never be talking about different rows — the registry stores a Cartesia
   * clone as `cartesia_<uuid>` while the clone route hands back the bare uuid.
   */
  async function readVoiceRow (raw) {
    const asked = String(raw || '').trim()
    if (!asked) throw Object.assign(new Error('Which voice?'), { status: 400 })
    // A FRESH READ, never the block's 30-second cache: a confirm decides
    // whether a real person's voice may be used, and deciding it against a row
    // that was true half a minute ago is how a refusal gets overwritten.
    const read = await consentGate.readVoice(asked, { db: supabase(), cache: new Map() })
    if (read.unreadable) throw Object.assign(new Error(read.unreadable.message), { status: 502 })
    return { voice: read.voice, voiceId: (read.voice && read.voice.voice_id) || asked }
  }

  // ── CLONING FROM RECORDINGS THE ESTATE ALREADY HOLDS ──────────────────────
  //
  // Tom, 2026-08-31: "We do NOT need to ask anyone to record a fresh sample
  // first. We already hold clean studio audio of the people we want to clone,
  // and cloning FROM OUR OWN EXISTING RECORDINGS is the main route, not a
  // fallback." These three routes are that route: list the speakers, list one
  // speaker's clips, clone from a chosen subset. Uploading and recording on the
  // page both survive underneath as the secondary path, for people the estate
  // holds no audio of.
  //
  // The first two SPEND NOTHING. The third spends nothing at Cartesia either —
  // a clone is an upload and an id, and hearing it is a separate capped press.

  /**
   * Every speaker the estate holds recordings of, with BOTH numbers: how many
   * clips, and how much total audio. Tom: "'we have some Aran' is not an answer
   * an operator can act on."
   */
  app.get('/api/voicelab/speakers', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      const language = String(req.query.language || '').trim() || null
      res.json({ ...(await speakers.listSpeakers(supabase(), { language })), guidance: speakers.SAMPLE_GUIDANCE })
    } catch (err) { fail(res, err, 'speakers') }
  })

  /**
   * One speaker's clips, longest first, each with a URL that plays the ORIGINAL
   * file straight from the estate's bucket. Nothing is copied to audition it,
   * and no original is ever written, moved or re-encoded.
   */
  app.get('/api/voicelab/speakers/:voiceId/clips', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      const out = await speakers.listClips(supabase(), {
        voiceId: String(req.params.voiceId || ''),
        language: String(req.query.language || '').trim() || null,
        limit: Number(req.query.limit) || 60,
      })
      res.json({
        ...out,
        maxSourceClips: speakers.MAX_SOURCE_CLIPS,
        maxSourceSeconds: speakers.MAX_SOURCE_SECONDS,
        minSourceSeconds: speakers.MIN_SOURCE_SECONDS,
        guidance: speakers.SAMPLE_GUIDANCE,
        // Printed on the screen beside the list, every time. The 2026-08-27
        // failure was believing this column; the fix is a listening step, not a
        // better heuristic.
        identityWarning: 'origin=human is a label somebody wrote, not proof of a human. Two clone attempts in this estate were built from TTS wearing that label. Listen to every clip you tick.',
      })
    } catch (err) { fail(res, err, `speaker-clips ${req.params.voiceId}`) }
  })

  /**
   * Clone from clips the estate already holds.
   *
   * Downloads the chosen originals, joins them into one source file on this
   * box, and posts that to Cartesia. RENDERS NOTHING and touches no original.
   *
   * IT STILL CREATES A CLONE OF A REAL PERSON AT A VENDOR, and that is why it
   * now needs a declaration like every other clone route (Tom, 2026-08-31:
   * "we are never going to use a voice without consent", carried forward to
   * everything that CREATES a voice ahead of consent existing). It used to be
   * born `awaiting_authorisation` on the reasoning that no live speaker is
   * present to declare anything — true, and the same is true of the upload
   * route, which asks for the next honest thing instead: a named human states
   * that they hold the right to use this recording. Cloning from our own
   * archive of somebody's takes is exactly the case where somebody ought to
   * have to say that out loud. It cannot block anyone: the attestation is one
   * tick and a name, and this route is admin-only.
   */
  app.post('/api/voicelab/voices/cartesia/clone-from-estate', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const { name, language, gender = null, person = null, personContact = null, consentNote = null, speaker = null } = req.body || {}
      const keys = ((req.body || {}).s3Keys || []).map((k) => String(k || '').trim()).filter(Boolean)
      if (!keys.length) throw Object.assign(new Error('Tick at least one clip to clone from.'), { status: 400 })
      if (!name) throw Object.assign(new Error('A name is required for the new voice.'), { status: 400 })

      // No `sampleFrom`, deliberately: there is no live speaker here, so this
      // falls to the attestation — the branch that cannot be faked — and gets
      // the identical wording and columns every other declaration gets.
      const declarationRecord = await declaration.captureDeclaration({
        agreed: String(req.body?.declarationAgreed ?? '').toString().trim().toLowerCase() === 'true',
        attestedBy: req.body?.attestedBy,
        person,
      })

      // Re-read the clips from the database rather than trusting the durations
      // and keys the browser sent back: the source that goes to a vendor must
      // be built from what the estate actually holds.
      //
      // SCOPED BY SPEAKER AND ORIGIN, and that is not decoration. `s3_key` has
      // no index on a 2.5-million-row table, so an `in (s3_key)` on its own is
      // a sequential scan and times out — measured live 2026-08-31, the first
      // clone-from-estate attempt died on "canceling statement due to statement
      // timeout". Adding origin and voice_id puts this read on the same index
      // path the clip list already uses (idx_course_audio_origin). It is also
      // the stricter check: a key can only be cloned from as part of the
      // speaker it was listed under.
      if (!speaker) throw Object.assign(new Error('Say which speaker these clips belong to.'), { status: 400 })
      const { data: rows, error } = await supabase()
        .from('course_audio')
        .select('s3_key, duration_ms, text, role, language, course_code')
        .eq('origin', 'human')
        .eq('voice_id', speaker)
        .in('s3_key', keys.slice(0, speakers.MAX_SOURCE_CLIPS * 2))
      if (error) throw Object.assign(new Error(`course_audio read failed: ${error.message}`), { status: 502 })
      const byKey = new Map()
      for (const r of rows || []) {
        if (byKey.has(r.s3_key)) continue
        byKey.set(r.s3_key, {
          s3Key: r.s3_key,
          url: speakers.clipUrl(r.s3_key),
          durationMs: Number(r.duration_ms || 0),
          seconds: Math.round(Number(r.duration_ms || 0) / 100) / 10,
          text: r.text || '', role: r.role || null,
        })
      }
      // The caller's order is the operator's order — it is the order the
      // passage will be spoken in, so it is not re-sorted here.
      const chosen = keys.map((k) => byKey.get(k)).filter(Boolean)
      if (!chosen.length) throw Object.assign(new Error(`None of those clips are in the estate under "${speaker}".`), { status: 404 })

      const built = await speakers.buildSource(chosen, { tmpRoot: process.env.CS_SCRATCH || undefined })
      const out = await cartesia.createClone(supabase(), {
        clip: built.buffer,
        filename: built.filename,
        name,
        language,
        gender,
        registeredBy: who(user),
        person,
        personContact,
        consentNote,
        source: speaker ? `${built.provenance} — filed under voice id "${speaker}"` : built.provenance,
        declaration: declarationRecord,
      })
      params.invalidateCartesiaCatalogue()
      logger.log?.(`[voicelab] cloned cartesia voice ${out.cartesia.id} from ${built.used.length} estate clip(s) (${built.seconds}s) by ${who(user)}`)
      res.json({
        ok: true,
        ...out,
        source: {
          seconds: built.seconds,
          used: built.used,
          skipped: built.skipped,
          short: built.short,
          stitched: built.stitched,
          // True when the chosen clip went to Cartesia byte-for-byte, with no
          // decode and no re-encode. Worth saying on screen: it is the highest
          // fidelity path and it is what was done to the clone judged good.
          passthrough: Boolean(built.passthrough),
        },
      })
    } catch (err) { fail(res, err, 'clone-from-estate') }
  })

  /**
   * RECORD A CONSENT DECISION against a voice.
   *
   * Tom, 2026-08-31: consent "is Tom to obtain, not you… There must be a plain
   * way for Tom to authorise a voice once he has actually asked the person."
   * This is that way. It writes only the consent columns; nothing else about
   * the voice moves, nothing renders, and no clip is touched.
   *
   * It cannot be used to invent a yes: `authorised` without a named human, a
   * means and a date is refused here in plain English and refused again by the
   * database's own CHECK constraint.
   */
  app.put('/api/voicelab/voices/:voiceId/consent', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const voiceId = String(req.params.voiceId || '').trim()
      if (!voiceId) throw Object.assign(new Error('voiceId is required'), { status: 400 })
      const record = consent.decisionRecord({ ...(req.body || {}), recordedBy: who(user) })
      const { data, error } = await supabase()
        .from('voices').update(record).eq('voice_id', voiceId).select().maybeSingle()
      if (error) throw Object.assign(new Error(error.message), { status: 400 })
      if (!data) throw Object.assign(new Error(`No voice called ${voiceId}.`), { status: 404 })
      // Same 30-second verdict cache as the declaration route above: a consent
      // recorded here and a cast attempted immediately after must not be
      // refused by an answer formed before it.
      consentGate.clearCache()
      logger.log?.(`[voicelab] consent ${record.consent_status} recorded on ${voiceId} by ${who(user)}`)
      res.json({ ok: true, voiceId, consent: consent.describe(data) })
    } catch (err) { fail(res, err, `consent ${req.params.voiceId}`) }
  })

  /**
   * THE CONSENT WORDING, on its own, for a screen that only needs the words.
   *
   * /api/voicelab/params carries the same block, but it also reads the estate's
   * voices and Cartesia's catalogue on every call — far too much to make a
   * screen pay for when all it wants is the sentence somebody is about to read
   * aloud. Same single source (declaration.cjs), so the words on screen and the
   * words written into the database can never drift apart.
   */
  app.get('/api/voicelab/consent-wording', async (req, res) => {
    const user = await requireDashboardUser(req, res)
    if (!user) return
    let canListen = false
    try { canListen = require('../audio-veracity.cjs').availability().available === true } catch { canListen = false }
    res.json({ spokenPhrase: declaration.SPOKEN_PHRASE, attestation: declaration.ATTESTATION, canListen })
  })

  /**
   * RECORD A CONSENT DECLARATION against a voice THAT ALREADY EXISTS.
   *
   * Tom, 2026-08-31: "we are never going to use a voice without consent." The
   * block that ruling produced is real and it refuses, correctly, at every cast
   * and every render. What it exposed is that consent could only ever be
   * CAPTURED at the moment a voice was born — in the clone routes above, or in
   * recordist onboarding. A voice that already exists and is refused at the
   * moment somebody tries to cast it had no key at all: PodLab's cast screen
   * could not cast a new pod speaker, by anybody, because the only way through
   * the lock was to have gone through it before the voice was made.
   *
   * So this is the same declaration, offered where the refusal happens.
   *
   * TWO SHAPES, ONE ROUTE — identical to POST /team/:course/consent, on purpose:
   *   multipart, sampleFrom=record   they read the line at a microphone, and
   *                                  whisper checks it against these very bytes
   *   JSON, declarationAgreed=true   they are not at a microphone, so a named
   *                                  human states it instead: 'attested'
   *
   * The PUT route above stays exactly what it was — Tom typing in a yes he
   * obtained off-system. This is the yes obtained ON the system, with evidence.
   * Neither is a second opinion about consent: both write the columns that
   * services/voicelab/consent.cjs and declaration.cjs produce, and nothing else.
   */
  /**
   * THIS IS MY VOICE — the owner, signed in, consenting to their own clone.
   *
   * Tom, 2026-09-04, refused by the block on his own Italian clone: "it is
   * telling Tom to go and ask Tom." The rule, structurally: when the
   * AUTHENTICATED USER IS THE OWNER OF THE VOICE, consent is self-evident.
   *
   * The rules, every one of them, are services/voicelab/self-consent.cjs — this
   * route supplies two things it will not take from the browser: the database
   * and WHO IS ASKING. The claim is always recorded against the session's own
   * verified address, so there is no body field through which somebody could
   * claim a voice as somebody else.
   *
   * Dashboard tier, the same as the two consent routes below it and for the
   * same reason: the person whose voice it is need not be an admin, and an
   * admin-only key leaves the lock shut for exactly the people who hit it.
   */
  app.post('/api/voicelab/voices/:voiceId/consent-self', async (req, res) => {
    const user = await requireDashboardUser(req, res)
    if (!user) return
    try {
      const voiceId = String(req.params.voiceId || '').trim()
      const out = await selfConsent.claimOwnVoice(supabase(), { voiceId, user })
      // The same 30-second verdict cache every other consent write drops: a
      // consent recorded here and an audition pressed immediately after must
      // not be refused by an answer formed before it.
      consentGate.clearCache()
      logger.log?.(`[voicelab] ${out.alreadyAuthorised ? 'self-consent no-op (already authorised)' : 'self-consent recorded'} on ${voiceId} by ${who(user)}`)
      res.json({
        ok: true,
        voiceId,
        alreadyAuthorised: out.alreadyAuthorised,
        consent: consent.describe(out.voice),
      })
    } catch (err) { fail(res, err, `consent-self ${req.params.voiceId}`) }
  })

  app.post('/api/voicelab/voices/:voiceId/consent-declaration', async (req, res) => {
    // A DASHBOARD SESSION, not admin — deliberately, and here is the reasoning.
    // The screens that get refused are course screens: a course leader casting
    // a pod, a producer casting a speaker. Admin-only here would mean the lock
    // still has no key for the people who actually hit it, which is the whole
    // defect. The estate already has this precedent: an editor may record
    // consent for a member of their course's team (team-router POST /consent).
    // What makes it safe is what this route CANNOT do — it can only ever write
    // a fresh, evidenced yes with a named person and a named operator, and
    // consent-capture refuses outright to overturn a recorded no. Changing a
    // decision, rather than recording one, stays on the admin PUT above.
    const user = await requireDashboardUser(req, res)
    if (!user) return
    try {
      const voiceId = String(req.params.voiceId || '').trim()
      if (!voiceId) throw Object.assign(new Error('voiceId is required'), { status: 400 })

      const multipart = /multipart\/form-data/i.test(req.headers['content-type'] || '')
      const { clip, fields } = multipart
        ? await readUpload(req)
        : { clip: null, fields: req.body || {} }

      // Whose voice it is. Never defaulted to the operator: a consent record
      // that names the person who typed it is the one failure mode the two
      // separate columns exist to prevent.
      const person = String(fields.person || '').trim()
      if (!person) {
        throw Object.assign(
          new Error('Name whose voice this is before recording their consent — without a name there is nobody the record can ever be matched to.'),
          { status: 400, detail: { needsPerson: true } },
        )
      }

      const declarationRecord = await declaration.captureDeclaration({
        clip,
        sampleFrom: fields.sampleFrom,
        agreed: String(fields.declarationAgreed ?? '').toString().trim().toLowerCase() === 'true',
        attestedBy: fields.attestedBy,
        person,
        language: fields.language || null,
      })

      const { voice, created, held } = await consentCapture.recordConsentOnVoice(supabase(), {
        voiceId,
        declarationRecord,
        person,
        personContact: fields.personContact || null,
        recordedBy: who(user),
        source: fields.source || 'consent recorded at the cast screen',
        note: fields.consentNote || null,
        language: fields.language || null,
      })

      // The gate caches verdicts for 30 seconds. Without this drop, somebody
      // who consents and casts in the same breath — which is exactly what the
      // screen does — is refused by a verdict taken before they said yes.
      consentGate.clearCache()

      logger.log?.(`[voicelab] ${declarationRecord.consent_declaration_kind} consent recorded on ${voiceId} by ${who(user)}${created ? ' (voices row created)' : ''}${held ? ' — held for hearing' : ''}`)
      // `held` is the honest answer to "did that cast it?", and the screen needs
      // it: for a gated voice this route now records the FIRST of two stamps and
      // the cast does not complete until somebody has heard the voice and
      // confirmed it. `stage` is the same fact in the confirmation flow's own
      // vocabulary, so ConsentStep can hand straight over to CloneConfirm
      // without re-deriving anything from the status string.
      res.json({
        ok: true,
        voiceId,
        created,
        held: Boolean(held),
        stage: cloneConfirmation.stageOf(voice),
        consent: consent.describe(voice),
      })
    } catch (err) { fail(res, err, `consent-declaration ${req.params.voiceId}`) }
  })

  /**
   * WHAT THIS ONE VOICE HAS, AND COULD HAVE. SPENDS NOTHING.
   *
   * Tom, 2026-08-31: "there is no way to hear a voice that does not currently
   * have a clip" and "there is only one clip per voice". This answers both: a
   * slot per line of the judging set, filled or empty, and an empty one is
   * tappable because the POST below renders exactly that one line.
   *
   * A VOICE THIS BOX CANNOT SYNTHESISE IS AUDITIONED ON ITS OWN CLIPS.
   *
   * Tom, 2026-08-31, from the English row: some voices you are invited to CAST
   * cannot be HEARD at all. Three different reasons hid behind one dash, and
   * they are not the same problem:
   *
   *   a human recording   nothing synthesises a person, and faking a preview
   *                       would be a lie about whose voice you are hearing.
   *   ElevenLabs          the lab has no render path to it, and the estate's
   *                       policy is explicit-cast-only because it is expensive.
   *   a Cartesia voice    Cartesia's API needs a locale and the lab has no
   *   in an unsteered     steer for that language, so there is no honest
   *   language            request to send.
   *
   * All three are answered the same way, and it costs NOTHING: every one of
   * these voices is a voice that already SPEAKS somewhere in the estate, so the
   * audition is its own clips, played from the estate's own bucket. Ten of the
   * twelve ElevenLabs candidates are guide voices talking to learners today;
   * building an ElevenLabs render path to hear them would be paying a vendor
   * for audio we already own. What remains genuinely unhearable is a voice that
   * can neither be rendered nor is anywhere on record — and that says so in
   * place rather than being drawn as a clip that never arrives.
   */
  app.get('/api/voicelab/languages/:language/voices/:voiceId/clips', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      const language = String(req.params.language || '').trim()
      const voiceId = String(req.params.voiceId || '').trim()
      if (!language || !voiceId) throw Object.assign(new Error('language and voiceId are required'), { status: 400 })

      const plan = samplesModule.renderPlan(voiceId, language)
      if (!plan.provider) {
        // Longest first is what the query returns, and three long welcomes are
        // three of the same clip for judging purposes. So the set is SPREAD
        // across what the estate holds — longest, middling, shortest — the same
        // variety-of-length reasoning the synthetic judging set is built on
        // (services/voicelab/samples.cjs chooseSet).
        const held = await ownClips(voiceId)
        const clips = spread(held, samplesModule.JUDGING_SET)
        return res.json({
          language,
          voiceId,
          own: true,
          // The reason is carried even when there ARE clips, because "this is
          // what it sounds like elsewhere" and "this is what it will sound like
          // here" are different claims and the screen should not merge them.
          why: clips.length ? null : `${plan.why} — and the estate holds no clip of it either`,
          reason: plan.why,
          lines: clips.map((c) => ({ language, text: c.text, knownText: '', course: c.course || null, courseName: c.course || null, source: c.role || 'recording', kind: 'recording' })),
          clips: clips.map((c, i) => ({ lineIndex: i, url: c.url, durationMs: c.durationMs, free: true })),
        })
      }

      res.json(await samplesModule.readVoice({ language, voiceId }))
    } catch (err) { fail(res, err, `voice-clips ${req.params.voiceId}`) }
  })

  /**
   * Render ONE line for ONE voice. SPENDS MONEY — one clip, ledgered as it is
   * spent, and refused by the same daily character ceiling as everything else.
   *
   * Admin, like every other call that spends. The row press renders one line
   * for every voice; this renders every line for one voice, and the spend
   * follows the attention rather than the catalogue.
   */
  app.post('/api/voicelab/languages/:language/voices/:voiceId/clips', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const language = String(req.params.language || '').trim()
      const voiceId = String(req.params.voiceId || '').trim()
      if (!language || !voiceId) throw Object.assign(new Error('language and voiceId are required'), { status: 400 })
      const lineIndex = Math.max(0, Math.min(Number((req.body || {}).lineIndex) || 0, samplesModule.JUDGING_SET - 1))
      const out = await samplesModule.renderClip({
        language, voiceId, lineIndex, renderOne: (a) => runner().renderOne(a),
      })
      logger.log?.(`[voicelab] rendered clip ${lineIndex} of ${voiceId} in ${language} (${out.chars} chars) for ${who(user)}`)
      res.json({ ok: true, ...out })
    } catch (err) { fail(res, err, `voice-clip ${req.params.voiceId}`) }
  })

  /**
   * REMOVE A VOICE — the un-create the page has never had.
   *
   * The case this is for is the one a live demo produces: a clone made by
   * accident with somebody watching, which until now stayed in the estate's
   * voice list until a human went to the database. SPENDS NOTHING.
   *
   * Order is deliberate and it is make-before-break's mirror image: the
   * `voices` row is deleted only AFTER Cartesia has confirmed the voice is gone
   * there, so a half-delete leaves the estate knowing about a voice that still
   * exists rather than not knowing about one that does.
   *
   * A voice that is CAST is refused outright. Removing it would silently empty
   * a slot the render path reads, and "never touch a voice that is currently
   * cast without saying so plainly first" is the whole of the safety here.
   */
  /**
   * WHAT DELETING THIS VOICE WOULD DO, BEFORE ANYTHING IS DONE. SPENDS NOTHING.
   *
   * Tom, 2026-09-20: "can I delete clones - I have 3 of my voice and I only
   * want to keep one". Two SELECTs, no writes: which slots hold it, how many
   * rendered clips already speak with it, and therefore WHICH OF THE TWO
   * DELETIONS it qualifies for. The screen puts that sentence in front of him
   * before the button, because "this voice speaks 790 clips that already exist"
   * is the fact that decides which button it should be.
   */
  app.get('/api/voicelab/voices/:voiceId/removal', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      res.json(await removalFacts(String(req.params.voiceId || '').trim()))
    } catch (err) { fail(res, err, `removal-facts ${req.params.voiceId}`) }
  })

  /**
   * The shared read behind the preflight and the delete itself, so the sentence
   * shown to a human and the rule the route enforces cannot come apart.
   *
   * `mode` is the ONLY deletion this voice may have:
   *   'remove' — nothing has ever been rendered with it and no slot holds it:
   *              the clone goes at Cartesia and the `voices` row goes.
   *   'retire' — clips exist. The row is DEACTIVATED and nothing else happens:
   *              no clip is deleted, none is re-pointed, and nothing is ever
   *              re-rendered (Tom's hard rule, 2026-09-20 — "we also must NOT
   *              re-render any old audio"). The voice leaves every picker and
   *              cannot be cast again; its 790 clips play tomorrow exactly as
   *              they play today.
   *   'blocked' — a slot still holds it. Clear the slot first.
   */
  async function removalFacts (voiceId) {
    if (!voiceId) throw Object.assign(new Error('voiceId is required'), { status: 400 })
    const { data: voice } = await supabase()
      .from('voices').select('voice_id, display_name, human_name, is_active').eq('voice_id', voiceId).maybeSingle()
    const { data: cast } = await supabase()
      .from('voice_language_roles').select('language, slot, gender, rank').eq('voice_id', voiceId)
    const { count: clips } = await supabase()
      .from('course_audio').select('id', { count: 'exact', head: true }).eq('voice_id', voiceId)
    const castInto = (cast || []).map((c) => `${c.slot} ${c.language}/${c.gender}/rank${c.rank}`)
    const clipCount = clips || 0
    const mode = castInto.length ? 'blocked' : (clipCount > 0 ? 'retire' : 'remove')
    return {
      voiceId,
      name: voice ? (voice.display_name || voice.human_name || voice.voice_id) : voiceId,
      known: Boolean(voice),
      active: voice ? voice.is_active !== false : null,
      castInto,
      clips: clipCount,
      mode,
      // The words the screen says. Written here so the API and the button agree.
      sentence: castInto.length
        ? `Still cast into ${castInto.length} slot(s) — ${castInto.join(', ')}. Clear those first.`
        : (clipCount > 0
          ? `This voice speaks ${clipCount.toLocaleString('en-GB')} clips that already exist — they will not change. Retiring it takes it out of every picker and nothing is re-rendered.`
          : 'Nothing has been rendered with this voice. It can be deleted outright, here and at Cartesia.'),
    }
  }

  app.delete('/api/voicelab/voices/:voiceId', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const voiceId = String(req.params.voiceId || '').trim()
      const asked = String(req.query.mode || '').trim() || null
      const facts = await removalFacts(voiceId)

      if (facts.mode === 'blocked') {
        throw Object.assign(new Error(
          `${voiceId} is cast into ${facts.castInto.length} slot(s) — ${facts.castInto.join(', ')}. Clear those slots first; removing a cast voice would empty them without saying so.`,
        ), { status: 409 })
      }
      // A HARD DELETE IS REFUSED THE MOMENT A CLIP EXISTS. Not because the
      // clips would break — they are S3 objects and a `voices` row is not on
      // their read path — but because the row is the only record of WHO is
      // speaking in 790 places, and deleting it turns that into an unknown.
      if (asked === 'remove' && facts.mode === 'retire') {
        throw Object.assign(new Error(
          `${voiceId} already speaks ${facts.clips} rendered clips, so it is retired rather than deleted: the clips stay exactly as they are and the voice leaves every picker. Ask for mode=retire.`,
        ), { status: 409 })
      }
      const mode = asked === 'retire' ? 'retire' : facts.mode

      if (mode === 'retire') {
        const { error } = await supabase().from('voices').update({ is_active: false, updated_at: new Date().toISOString() }).eq('voice_id', voiceId)
        if (error) throw Object.assign(new Error(error.message), { status: 400 })
        registry.invalidate()
        logger.log?.(`[voicelab] retired voice ${voiceId} by ${who(user)} — ${facts.clips} existing clips untouched`)
        return res.json({ ok: true, voiceId, mode: 'retire', atCartesia: null, existingClips: facts.clips })
      }

      let atCartesia = null
      if (/^cartesia_/.test(voiceId)) {
        atCartesia = await cartesia.deleteClone(voiceId)
      }
      const { error } = await supabase().from('voices').delete().eq('voice_id', voiceId)
      if (error) throw Object.assign(new Error(error.message), { status: 400 })
      params.invalidateCartesiaCatalogue()
      logger.log?.(`[voicelab] removed voice ${voiceId} by ${who(user)}${atCartesia ? ' (and at Cartesia)' : ''}`)
      res.json({ ok: true, voiceId, mode: 'remove', atCartesia, existingClips: facts.clips })
    } catch (err) { fail(res, err, `remove-voice ${req.params.voiceId}`) }
  })

  /** Empty a slot. The language then reads as incomplete, which is the point. */
  app.delete('/api/voicelab/languages/:language/slot', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const language = String(req.params.language || '').trim()
      const slot = String(req.query.slot || 'phrase')
      const gender = String(req.query.gender || '')
      const rank = Number(req.query.rank)
      if (!isCastableSlot(slot)) {
        throw Object.assign(new Error(`slot must be one of ${[...registry.SLOTS, 'presentation'].join(', ')}`), { status: 400 })
      }
      // A guide slot is keyed by (language, rank) alone, so clearing one does
      // not need — and must not require — a gender the caller has no business
      // knowing.
      if (!language || !Number.isInteger(rank) || (slot !== 'guide' && slot !== 'presentation' && !registry.GENDERS.includes(gender))) {
        throw Object.assign(new Error('language and rank are required, plus gender for a phrase slot'), { status: 400 })
      }
      let q = supabase()
        .from('voice_language_roles')
        .delete()
        .eq('slot', slot).eq('language', language).eq('rank', rank)
      if (slot !== 'guide' && slot !== 'presentation') q = q.eq('gender', gender)
      const { error } = await q
      if (error) throw Object.assign(new Error(error.message), { status: 400 })
      logger.log?.(`[voicelab] cleared ${slot} ${language}/${gender || '-'}/rank${rank} by ${who(user)}`)
      res.json({ ok: true, language, slot, gender, rank })
    } catch (err) { fail(res, err, 'clear') }
  })

  // ── PER-VOICE NATURAL PACE ────────────────────────────────────────────────
  //
  // Tom, 2026-08-29: "we should ALSO probably have a look at setting learning
  // app player speeds per voice from here … the speeds are a little different
  // between voices … maybe we have settings in the voice lab that should/could
  // be then read by the player?"
  //
  // These are that. Read-only measurement plus one human dial, and NOTHING
  // here renders, spends or touches audio. The measurement itself comes from
  // tools/voice/measure-provider-pace.cjs — one controlled sentence per
  // language rendered straight from each provider API at 1.0x, because Tom's
  // ruling of 2026-08-29 is that "we can only use the providers APIs for the
  // voice as the truth - not the recordings we have in the estate".

  /**
   * GET /api/voicelab/pace — every measured voice, fastest first, plus the
   * per-language reference each ratio is measured against.
   *
   * THIS IS THE READING SURFACE the learner app will consume. `effective` is
   * the only number a consumer should divide by; it is the measurement times
   * the human's nudge, and it is null — never 1.0 — for a voice nobody has
   * measured, because a consumer must be able to tell "typical for its
   * language" from "we have not looked". `easy` and `fast` are the resulting
   * TARGET-LANGUAGE playback speeds under the role+mode rule; known and
   * listening are 1.0 flat and carry no per-voice correction at all.
   *
   * `languages` is the reference block: the sentence every voice in that
   * language spoke, how long the reference read took, and how many voices are
   * behind it. Read from tools/voice/provider-pace-reference.json, the artifact
   * the measurement tool writes — a ratio with no visible reference is a number
   * nobody can check.
   */
  /**
   * The committed reference artifact. Read fresh on each request (it is a few
   * kB and changes only when someone re-measures) and NEVER fatal: a missing
   * file means the screen shows no reference, not a broken endpoint.
   */
  function paceReference () {
    try {
      const file = require('path').join(__dirname, '..', '..', 'tools', 'voice', 'provider-pace-reference.json')
      const ref = JSON.parse(require('fs').readFileSync(file, 'utf8'))
      return { languages: ref.languages || {}, referenceMethod: ref.method || null, referenceMeasuredAt: ref.measured_at || null }
    } catch {
      return { languages: {}, referenceMethod: null, referenceMeasuredAt: null }
    }
  }

  app.get('/api/voicelab/pace', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      const { data, error } = await supabase()
        .from('voices')
        .select('voice_id, display_name, human_name, tts_engine, gender, languages, is_active, natural_pace_ratio, natural_pace_cps, natural_pace_samples, natural_pace_measured_at, natural_pace_method, natural_pace_nudge, natural_pace_nudge_note')
        .not('natural_pace_ratio', 'is', null)
      if (error) throw Object.assign(new Error(error.message), { status: 400 })
      const voices = (data || []).map((v) => ({
        voiceId: v.voice_id,
        name: v.display_name || v.human_name || v.voice_id,
        engine: v.tts_engine || null,
        gender: v.gender || null,
        languages: v.languages || [],
        active: v.is_active !== false,
        method: v.natural_pace_method || null,
        ...registry.paceOf(v),
      })).sort((a, b) => (b.effective || 0) - (a.effective || 0))
      res.json({ voices, count: voices.length, ...paceReference() })
    } catch (err) { fail(res, err, 'pace') }
  })

  /**
   * PUT /api/voicelab/voices/:voiceId/pace — the human's nudge, and ONLY that.
   *
   * The measurement is never writable from a screen (Tom's ruling: pace is
   * measured from rendered audio, not asked of a human), and this route
   * deliberately cannot write it. What an ear IS allowed to say is "the number
   * is close but that one still drags", and that is a separate column so a
   * re-measurement can never delete it.
   *
   * Body: { nudge: number|null, note?: string }. null clears it.
   */
  app.put('/api/voicelab/voices/:voiceId/pace', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const voiceId = String(req.params.voiceId || '').trim()
      if (!voiceId) throw Object.assign(new Error('voiceId is required'), { status: 400 })
      const raw = (req.body || {}).nudge
      let nudge = null
      if (raw !== null && raw !== undefined && raw !== '') {
        nudge = Number(raw)
        // The same bounds the migration's CHECK holds, refused here with a
        // sentence rather than a constraint violation.
        if (!Number.isFinite(nudge) || nudge < 0.5 || nudge > 2.0) {
          throw Object.assign(new Error('nudge must be a number between 0.5 and 2.0, or null to clear it'), { status: 400 })
        }
      }
      const note = (req.body || {}).note ? String((req.body || {}).note).slice(0, 500) : null
      const { data, error } = await supabase()
        .from('voices')
        .update({ natural_pace_nudge: nudge, natural_pace_nudge_note: note })
        .eq('voice_id', voiceId)
        .select('voice_id, natural_pace_ratio, natural_pace_nudge, natural_pace_nudge_note')
      if (error) throw Object.assign(new Error(error.message), { status: 400 })
      if (!data || !data.length) throw Object.assign(new Error(`no voice ${voiceId} in the registry`), { status: 404 })
      logger.log?.(`[voicelab] pace nudge ${voiceId} -> ${nudge === null ? 'cleared' : nudge} by ${who(user)}`)
      res.json({ ok: true, voiceId, ...registry.paceOf(data[0]) })
    } catch (err) { fail(res, err, 'pace-nudge') }
  })

  // ── The sentence picker: real course text, read-only, spends nothing ──────
  app.get('/api/voicelab/courses', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      res.json({ courses: await content.courses() })
    } catch (err) { fail(res, err, 'courses') }
  })

  app.get('/api/voicelab/sentences', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      const out = await content.sentences({
        course: req.query.course,
        role: req.query.role || 'seed',
        q: req.query.q || '',
        limit: req.query.limit,
      })
      res.json(out)
    } catch (err) { fail(res, err, 'sentences') }
  })

  // ── ESTIMATE — what it costs, before anything is armed ────────────────────
  app.post('/api/voicelab/estimate', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      const { sentences = [], configs = [] } = req.body || {}
      const cfgs = configs.map((c, i) => ({ key: String.fromCharCode(65 + i), ...lab.normaliseConfig(c) }))
      res.json(lab.estimate({
        sentences: sentences.map((s) => (typeof s === 'string' ? s : s?.text)),
        configs: cfgs,
        charsSpentToday: store.charsSpentToday(),
      }))
    } catch (err) { fail(res, err, 'estimate') }
  })

  // ── RUN — the one call that spends money ──────────────────────────────────
  app.post('/api/voicelab/runs', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const body = req.body || {}
      const kind = ['single', 'ab', 'batch'].includes(body.kind) ? body.kind : 'single'
      const sentences = (body.sentences || []).map((s) => (typeof s === 'string' ? s : s?.text)).filter(Boolean)
      const configs = (body.configs || []).map((c, i) => ({ key: String.fromCharCode(65 + i), ...lab.normaliseConfig(c) }))

      const refusal = lab.refuse({ kind, sentences, configs, charsSpentToday: store.charsSpentToday() })
      if (refusal) return res.status(refusal.status).json({ error: refusal.error, code: refusal.status === 429 ? 'ceiling_reached' : 'refused' })

      const missingVoice = configs.find((c) => !c.voiceId || !params.findLanguage(c.language))
      if (missingVoice) {
        return res.status(400).json({ error: 'Every config needs a voiceId and a language this lab can steer.', code: 'bad_config' })
      }

      const exp = runner().buildExperiment({
        id: store.newId(),
        kind,
        title: body.title,
        sentences: body.sentences,
        configs,
        blind: body.blind,
        notes: body.notes,
        createdBy: who(user),
      })
      store.writeExperiment(exp)
      logger.log?.(`[voicelab] ${who(user)} started ${exp.id} (${kind}, ${exp.clips.length} clips, ${exp.totals.chars} chars)`)

      // Deliberately not awaited: the clip is playable long before the whisper passes
      // finish, and the UI polls GET /runs/:id.
      runner().execute(exp.id, { logger }).catch((e) => logger.error?.(`[voicelab] run ${exp.id} died: ${e.message}`))

      res.json({ experiment: exp })
    } catch (err) { fail(res, err, 'run') }
  })

  // ── PROCESS — the experiment log ──────────────────────────────────────────
  app.get('/api/voicelab/runs', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      const limit = Math.min(Number(req.query.limit) || 50, 200)
      res.json({ experiments: store.listExperiments(limit).map(lab.summarise) })
    } catch (err) { fail(res, err, 'runs') }
  })

  app.get('/api/voicelab/runs/:id', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      const exp = store.readExperiment(req.params.id)
      if (!exp) return res.status(404).json({ error: 'unknown experiment', code: 'not_found' })
      res.json({ experiment: exp })
    } catch (err) { fail(res, err, `run ${req.params.id}`) }
  })

  app.post('/api/voicelab/runs/:id/rerun', async (req, res) => {
    const user = await requireAdmin(req, res)
    if (!user) return
    try {
      const prev = store.readExperiment(req.params.id)
      if (!prev) return res.status(404).json({ error: 'unknown experiment', code: 'not_found' })

      const sentences = prev.sentences.map((s) => s.text)
      const refusal = lab.refuse({ kind: prev.kind, sentences, configs: prev.configs, charsSpentToday: store.charsSpentToday() })
      if (refusal) return res.status(refusal.status).json({ error: refusal.error, code: refusal.status === 429 ? 'ceiling_reached' : 'refused' })

      const exp = runner().buildExperiment({
        id: store.newId(),
        kind: prev.kind,
        title: `${prev.title} · rerun`,
        sentences: prev.sentences,
        configs: prev.configs,
        blind: prev.blind,
        notes: prev.notes,
        createdBy: who(user),
        rerunOf: prev.id,
      })
      store.writeExperiment(exp)
      logger.log?.(`[voicelab] ${who(user)} rerun ${prev.id} -> ${exp.id}`)
      runner().execute(exp.id, { logger }).catch((e) => logger.error?.(`[voicelab] rerun ${exp.id} died: ${e.message}`))
      res.json({ experiment: exp })
    } catch (err) { fail(res, err, `rerun ${req.params.id}`) }
  })

  // ── EXPORT — a parameter set for a human to apply. Writes nothing ─────────
  app.post('/api/voicelab/runs/:id/export', async (req, res) => {
    if (!await requireDashboardUser(req, res)) return
    try {
      const exp = store.readExperiment(req.params.id)
      if (!exp) return res.status(404).json({ error: 'unknown experiment', code: 'not_found' })
      res.json(lab.exportConfig(exp, (req.body || {}).configKey))
    } catch (err) { fail(res, err, `export ${req.params.id}`) }
  })

  // ── The bytes ─────────────────────────────────────────────────────────────
  // A literal regex route, not a path pattern: the id is 16 hex characters and nothing
  // else, so `..` never reaches the filesystem in the first place.
  app.get(/^\/api\/voicelab\/clip\/([a-f0-9]{16})\.mp3$/, async (req, res) => {
    allowQueryToken(req)
    if (!await requireDashboardUser(req, res)) return
    try {
      const id = req.params[0]
      const file = store.readClip(id)
      if (!file) return res.status(404).json({ error: 'clip not found', code: 'not_found' })
      const stat = fs.statSync(file)
      res.setHeader('Content-Type', 'audio/mpeg')
      res.setHeader('Content-Length', stat.size)
      // A lab clip is immutable once written — the id is content's, not a slot's — so it
      // is safe to cache, and a blind A/B that re-fetches on every play is a slow A/B.
      res.setHeader('Cache-Control', 'private, max-age=86400')
      fs.createReadStream(file).pipe(res)
    } catch (err) { fail(res, err, 'clip') }
  })

  logger.log?.(`[voicelab] routes mounted: /api/voicelab/* (lab dir ${store.LAB_DIR})`)
}

module.exports = { mount, memoGate }
