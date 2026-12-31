// services/production-api.cjs
require('dotenv').config()
// Every live DB call from this process goes through the adaptive load governor (cs #835; Tom's ruling
// r-2026-11-18-no-watson-or-worker-any-owner). Must stay above anything that builds a Supabase or pg client.
require('./shared/db-load-gate.cjs').install('popty-production-api')
const express = require('express')
const { buildCourseConfigsId } = require('./shared/legacy-manifest-id.cjs')
const { isStageEventLine, parseStageEventLine } = require('./shared/stage-event-line.cjs')
const compression = require('compression')
const cors = require('cors')
const path = require('path')
const fs = require('fs-extra')
const { createServer } = require('http')
const { Server } = require('socket.io')
const createLogger = require('./shared/logger.cjs')
const { readAllPages } = require('./shared/paged-read.cjs')
const speakabilityGrid = require('./shared/speakability-grid.cjs')
const { normalizeForAudio } = require('./shared/text-normalize.cjs')
// Every key lookup below is a free-text .in(); this makes supabase-js quote it correctly process-wide (cs #460).
require('./shared/postgrest-in-quote.cjs')
const { isPunctuationOnly } = require('./shared/text-classification.cjs')
const { identity: buildIdentity } = require('./shared/build-identity.cjs')
const { fetchAuditStats } = require('./shared/audit-stats.cjs')
const { releaseGate, describeBlocking } = require('./shared/debut-practice.cjs')

const logger = createLogger('ProductionAPI')
const serverError = require('./shared/server-error.cjs').serverErrorResponder(logger)

const s3Service = require('./s3-production-service.cjs')
const { sharedTakeQualityDrift } = require('./voice-engine/take-quality-drift.cjs')
const supabaseClient = require('./supabase-client.cjs')
const { swapClipInPlace } = require('./shared/audio-revision-swap.cjs')
const manifestGenerator = require('./manifest-generator.cjs')
const podVisibility = require('./pod-visibility.cjs')
const courseDataService = require('./course-data-service.cjs')
const { SchemaValidator } = require('./schema-validator.cjs')
const learningScriptGenerator = require('./learning-script-generator.cjs')
const audioProcessor = require('./audio-processor.cjs')
const ttsService = require('./tts-service.cjs')
const voiceConfigService = require('./voice-config-service.cjs')
const voiceDiscoveryService = require('./voice-discovery-service.cjs')
const publishManifestService = require('./publish-manifest-service.cjs')
const manifestDiffService = require('./manifest-diff-service.cjs')
const languageCodeService = require('./language-code-service.cjs')
const { decomposeText } = require('./phrase-decomposer.cjs')
const { isScriptModeUpload, normalizeProvenance, buildProvenanceContext, resolveTakeVoiceId, retainAndProcessTake, MIN_TAKE_MS, DEFAULT_UPLOAD_MIME, readStyleForTake, takeGateText, refuseProcessedTake, recleanSourceRefusal, recleanTakeContext, RECLEAN_ROW_FIELDS } = require('./recording-upload-helpers.cjs')
const speechGate = require('./recording-speech-gate.cjs')
const { speechGateForLine } = require('./voice-engine/video-voiceover-lines.cjs')
const { planScriptTakeFiling, fileScriptTake } = require('./script-take-filing.cjs')
const { createLastGoodCache, rowOrThrow } = require('./shared/last-good-cache.cjs')
// Course rows read by the upload seam, kept as last-good for a read blip (job #917).
const recordingCourseRows = createLastGoodCache({ logger, label: 'Recording' })
const { planAttach, attachScriptTake } = require('./script-take-attach.cjs')
const takeSupersede = require('./take-supersede.cjs')
const podsRegistration = require('./voice-engine/pods-registration.cjs')
const podVoiceApprovals = require('./pod-voice-approvals.cjs')
const { resolvePoptyIdentity, hasAdminRole } = require('./shared/popty-identity.cjs')
const { coursesVisibleTo } = require('./shared/library-courses.cjs')
const castingRights = require('./voice-engine/casting-rights.cjs')
const presentationAuthor = require('./phases/presentation-author.cjs')
const humanAuthoredPresentations = require('./shared/human-authored-presentations.cjs')
const introAuthorship = require('./shared/intro-authorship.cjs')  // soft guard on hand-written intros (job #247·AH)

// =============================================================================
// MANIFEST CACHING
// =============================================================================
// Cache generated manifests - DISABLED during development
// Re-enable once testing is complete
const manifestCache = new Map()
const MANIFEST_CACHE_TTL_MS = 0 // DISABLED - caching causes issues during testing

// Track running S3 verifications to prevent duplicate jobs
// Maps courseCode -> { startedAt }
const runningVerifications = new Map()

// Track running deploy plans to prevent duplicate jobs
const runningDeployPlans = new Map()

// Track running deploy executions to prevent concurrent S3 copy operations
// Maps courseCode -> { startedAt, type, progress: { phase, deployed, total, ... } }
const runningDeploys = new Map()

// Track active apidev stage deploys (one per course at a time).
// Maps courseCode -> { jobId, courseConfigsId, sshProc, startedAt, state, sawChecksPassed, ... }
const stageDeployJobs = new Map()

// Track active stage-server restart jobs (one per course at a time).
// Restarts run independently of deploys — they're triggered by the user
// after a successful deploy via a separate button.
const stageRestartJobs = new Map()

async function getCachedManifest(courseCode) {
  const cached = manifestCache.get(courseCode)
  if (cached && (Date.now() - cached.timestamp) < MANIFEST_CACHE_TTL_MS) {
    logger.info(`[Cache HIT] Manifest for ${courseCode} (age: ${Math.round((Date.now() - cached.timestamp) / 1000)}s)`)
    return cached.manifest
  }

  // Generate fresh manifest
  const startTime = Date.now()
  const manifest = await manifestGenerator.generateManifest(courseCode)
  const elapsed = Date.now() - startTime

  logger.info(`[Cache MISS] Generated manifest for ${courseCode} in ${elapsed}ms`)

  // Cache it
  manifestCache.set(courseCode, { manifest, timestamp: Date.now() })

  return manifest
}

// Clear cache for a specific course (call after data updates)
function invalidateManifestCache(courseCode) {
  if (manifestCache.has(courseCode)) {
    manifestCache.delete(courseCode)
    logger.info(`[Cache] Invalidated manifest cache for ${courseCode}`)
  }
}

// VFS root for local file checks
const VFS_ROOT = process.env.VFS_ROOT?.endsWith('/courses')
  ? process.env.VFS_ROOT
  : path.join(process.env.VFS_ROOT || path.join(__dirname, '../public/vfs'), 'courses')

const app = express()
const httpServer = createServer(app)

// WebSocket setup
const io = new Server(httpServer, {
  path: '/api/production/websocket',
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST']
  }
})

// ── GZIP, BECAUSE THE BYTES WERE THE BOTTLENECK (2026-08-31) ────────────────
// Tom, on the Voice Lab Languages tab: "why is the page load so slow… are we
// making a bastard shed load of DB queries?" Measured answer: five queries and
// ~0.5s of them, against 657 KB of uncompressed JSON crossing the Tailscale
// funnel — 4.1s on a bad hop. That payload gzips to 54 KB, a 12x cut, and the
// same is true of every other big read this API serves (/api/voicelab/params
// is 291 KB raw, 55 KB gzipped). One middleware, whole surface, no per-route
// thought required. Ordered before every route so it wraps them all.
app.use(compression())

// A PREVIEW BACKEND IS SERVED OVER THE TAILNET (a 100.x address), and Chrome
// refuses a public page (the Vercel preview) calling a private address unless
// the preflight says so. Only a preview unit sets POPTY_PREVIEW; production,
// on the public funnel, never needs it and never sends it.
if (process.env.POPTY_PREVIEW === '1') {
  app.use((req, res, next) => {
    if (req.method === 'OPTIONS' && req.headers['access-control-request-private-network']) {
      res.set('Access-Control-Allow-Private-Network', 'true')
    }
    next()
  })
}

app.use(cors({
  origin: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'ngrok-skip-browser-warning', 'x-booth-key', 'x-booth-keys'],
  // The booth's take ceiling (job #221, voice-engine/booth-upload-concurrency.cjs): readable by a
  // booth served from another origin; same-origin (popty.app's proxy) reads it regardless.
  exposedHeaders: ['X-Booth-Upload-Concurrency'],
  credentials: true
}))
// ── THE BASKET LAB, mounted BEFORE the body parser ──────────────────────────
// The lab reads its own POST bodies off the request stream, so express.json()
// draining them first would leave it waiting for an 'end' that never comes.
// This is the same code the standalone process on port 8461 runs — one lab,
// two roots — mounted READ-AND-JUDGE ONLY: it never generates candidates here,
// because a generation pass is real spend and belongs to a deliberate local act.
// Reached from the dashboard at /admin/labs/basket.
// ADMIN-ONLY (Tom, 2026-09-25: "Lock it, shouldn't be public"): the funnel puts
// this mount on the internet, so the gate runs first — requireAdmin, or the
// short-lived cookie a requireAdmin-minted ticket buys the dashboard's iframe
// (services/shared/basket-lab-gate.cjs). Same-host callers pass, as elsewhere.
const basketLabGate = require('./shared/basket-lab-gate.cjs').createBasketLabGate({
  isLoopbackDirect: isLoopbackDirectRequest, requireAdmin,
})
app.post('/api/basket-lab-ticket', basketLabGate.mintTicket)
app.use('/api/basket-lab', basketLabGate.gate, require('../labs/basket-lab/server.cjs').mount('/api/basket-lab', { readOnly: true }))

app.use(express.json({ limit: '50mb' }))  // Large limit for manifests with 20k+ audio entries
app.use(require('./shared/chain-context.cjs').middleware)   // every Popty request is inside the one audio chain (job #702)
app.use(require('./shared/work-stamp.cjs').middleware('popty-production-api'))   // render/apply in flight → the deploy tick holds its restart (cs #285)

// AGENT FRONT DOOR (Tom 2026-10-14, r-2026-10-14-kai-is-team-his-agents-get): a
// signed same-host agent holding scope admin:all may call EVERY route under these
// prefixes, read and write, as an attributed admin. Verified once here (the
// signature is single-use), stamped on req.agentAdmin, logged with its identity.
// Routes keep their own dry-run/undo; an agent gets no way round those.
const AGENT_PREFIXES = ['/api/admin', '/api/voicelab']
app.use(require('./shared/agent-admin-identity.cjs').agentFrontDoor(
  require('./shared/agent-admin-identity.cjs').createAgentAdminVerifier({ logger }),
  { prefixes: AGENT_PREFIXES, logger },
))

// Disable ALL caching on API responses during development
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
  res.set('Pragma', 'no-cache')
  res.set('Expires', '0')
  res.set('Surrogate-Control', 'no-store')
  next()
})

// ─── Editor identity on save (Tom's ruling, 2026-09-01) ───────────────────────
// production-api writes course content directly on a handful of routes (phrase
// edit, phrase delete, batch delete, decomposition backfill). Those routes are
// listed in services/shared/content-write-surfaces.cjs; this gate resolves an
// editor identity for each and refuses the request when it cannot, before the
// handler touches Supabase. Every other route on this service is untouched.
const { contentEditGate } = require('./shared/content-edit-gate.cjs')
const { recordContentEdit } = require('./shared/content-edit-log.cjs')
app.use(contentEditGate({ supabase: supabaseClient.getClient(), service: 'production-api', logger }))

// =============================================================================
// AUTH ROUTES
// =============================================================================
// Supabase-backed authentication with login codes

const crypto = require('crypto')

const LOGIN_CODE_TTL = 30 * 24 * 60 * 60 * 1000 // 30 days
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000 // 7 days

async function authGetUser(email) {
  const { data, error } = await supabaseClient.getClient()
    .from('dashboard_users').select('*').eq('email', email).single()
  if (error && error.code === 'PGRST116') return null
  if (error) throw error
  return data ? { name: data.name, email: data.email, role: data.role, courses: data.courses, voice_id: data.voice_id } : null
}

async function authGenerateLoginCode(email) {
  const user = await authGetUser(email)
  if (!user) return { error: 'User not found' }
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  const bytes = crypto.randomBytes(6)
  for (let i = 0; i < 6; i++) { code += chars[bytes[i] % chars.length] }
  const expires = new Date(Date.now() + LOGIN_CODE_TTL)
  const { error } = await supabaseClient.getClient()
    .from('dashboard_login_codes').insert({ code, email, expires_at: expires.toISOString() })
  if (error) throw error
  return { code, expires: expires.getTime() }
}

async function authVerifyLoginCode(email, code) {
  if (!code) return { error: 'Code required' }
  const normalizedCode = code.toUpperCase().trim()
  const { data, error } = await supabaseClient.getClient()
    .from('dashboard_login_codes')
    .select('*')
    .eq('code', normalizedCode)
    .gt('expires_at', new Date().toISOString())
    .single()
  if (error && error.code === 'PGRST116') return { error: 'Invalid code' }
  if (error) throw error
  if (!data) return { error: 'Invalid code' }
  if (data.email.toLowerCase() !== email.toLowerCase()) return { error: 'Invalid code' }
  return { email: data.email }
}

async function authCreateSession(email) {
  const sessionId = crypto.randomBytes(32).toString('hex')
  const expires = new Date(Date.now() + SESSION_TTL)
  const user = await authGetUser(email)
  const { error } = await supabaseClient.getClient()
    .from('dashboard_sessions').insert({ session_id: sessionId, email, expires_at: expires.toISOString() })
  if (error) throw error
  return { sessionId, expires: expires.getTime(), user }
}

async function authValidateSession(sessionId) {
  const { data, error } = await supabaseClient.getClient()
    .from('dashboard_sessions')
    .select('email, expires_at, dashboard_users(*)')
    .eq('session_id', sessionId)
    .gt('expires_at', new Date().toISOString())
    .single()
  if (error && error.code === 'PGRST116') return null
  if (error) return null
  if (!data) return null
  const u = data.dashboard_users
  return u ? { name: u.name, email: u.email, role: u.role, courses: u.courses, voice_id: u.voice_id } : null
}

async function authDeleteSession(sessionId) {
  await supabaseClient.getClient()
    .from('dashboard_sessions').delete().eq('session_id', sessionId)
}

// Helper: verify Supabase JWT and check dashboard access
async function verifySupabaseJWT(token) {
  try {
    const { data: { user }, error } = await supabaseClient.getClient().auth.getUser(token)
    if (error || !user) return null

    // AUTHORITY ORDER (services/shared/popty-identity.cjs): the
    // dashboard_users row governs Popty authorization when one exists —
    // editing that table must always change effective access. The learners
    // ssi_admin/god check is the no-row fallback that keeps the
    // single-account convenience (one Supabase login → learning app AND
    // Popty) working for SSi staff.
    const [dashboardRow, learnerRow] = await Promise.all([
      authGetUser(user.email).catch(() => null),
      supabaseClient.getClient()
        .from('learners')
        .select('id, user_id, display_name, platform_role, educational_role, dashboard_courses')
        .eq('user_id', user.id)
        .maybeSingle()
        .then(({ data }) => data)
        .catch(() => null),
    ])

    // ARTIST RIGHTS DERIVE FROM CASTING (Tom, 2026-09-12): the live casting
    // rides every identity, and a login with NO row at all is still somebody
    // when the casting names their email. services/voice-engine/casting-rights.cjs.
    return await attachCasting(resolvePoptyIdentity({ email: user.email, dashboardRow, learnerRow }), user.email)
  } catch (err) {
    logger.error('[Auth] Supabase JWT verification error:', err)
    return null
  }
}

// The casting this email holds, read live (policy row + every course cast) and
// attached to the identity so the course gate can read casting FIRST, then
// grants. No row → the casting alone is the identity (role 'recorder' is the
// existing booth-side confinement, not a new role). A read failure attaches
// nothing rather than locking anyone out.
async function attachCasting(user, email) {
  try {
    const casting = await castingRights.castingForEmail(supabaseClient.getClient(), email)
    if (user) return castingRights.withCasting(user, casting)
    return castingRights.castingIdentity(String(email || '').toLowerCase(), casting)
  } catch (err) {
    logger.warn(`[Auth] casting lookup failed for ${email}: ${err.message}`)
    return user
  }
}

// Helper: check if user has access to a specific course
function userCanAccessCourse(user, courseCode) {
  if (!user || !courseCode) return false
  // Casting first (Tom, 2026-09-12): a voice cast on the course holds it.
  if (castingRights.castingOn(user.casting, courseCode).length) return true
  if (user.courses === '*') return true
  if (Array.isArray(user.courses)) return user.courses.includes(courseCode)
  return false
}

// Helper: extract session from Authorization header and verify dashboard access
// Tries Supabase JWT first, falls back to old session-based auth
async function requireAdmin(req, res) {
  // A signed agent identity holding admin:all, already verified by the front
  // door (agentFrontDoor below) — attributed, logged, same-host only.
  const agent = agentAdminIdentity.agentFromRequest(req)
  if (agent) return agent
  // A narrower agent key (pod:write, voice-slot:write…) never reaches an admin:all route.
  if (agentAdminIdentity.agentWithoutAdminAll(req)) { res.status(403).json({ error: 'the agent key does not carry scope admin:all', code: 'AGENT_IDENTITY_REFUSED' }); return null }
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) { res.status(401).json({ error: 'Authentication required' }); return null }

  // Resolve via Supabase JWT first, then legacy dashboard sessions — but both
  // paths funnel through the ONE role gate. Any non-admin identity (editor,
  // checker, recorder, popty_user) is refused here, whichever path resolved it.
  const user = (await verifySupabaseJWT(token)) || (await authValidateSession(token))
  if (!hasAdminRole(user)) { res.status(403).json({ error: 'Admin access required' }); return null }
  return user
}

// Like requireAdmin but allows any dashboard user (editor, recorder, admin)
async function requireDashboardUser(req, res) {
  const agent = agentAdminIdentity.agentFromRequest(req)
  if (agent) return agent
  // A narrower agent key (pod:write, voice-slot:write…) never reaches an admin:all route.
  if (agentAdminIdentity.agentWithoutAdminAll(req)) { res.status(403).json({ error: 'the agent key does not carry scope admin:all', code: 'AGENT_IDENTITY_REFUSED' }); return null }
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) { res.status(401).json({ error: 'Authentication required' }); return null }

  const supabaseUser = await verifySupabaseJWT(token)
  if (supabaseUser) return supabaseUser

  const user = await authValidateSession(token)
  if (!user) { res.status(403).json({ error: 'Dashboard access required' }); return null }
  return user
}

// =============================================================================
// COURSE SCOPING — every route carrying :courseCode is gated in ONE place:
// the caller must be a dashboard user AND hold access to that course.
// A missing/empty course list on a non-admin record is a DENY (the
// dashboard_users.courses DB default of '"*"' is fail-open; only an explicit
// '*' or list membership grants access — userCanAccessCourse handles both).
// =============================================================================

// Same-host service-mesh calls (phase8 cache busts, course-builder/build-team
// agents spawned ON the host — the working remote design) arrive on loopback
// with NO forwarded headers. ngrok and LAN traffic always carry
// x-forwarded-for / a non-loopback peer address, so they cannot spoof this.
function isLoopbackDirectRequest(req) {
  const addr = req.socket?.remoteAddress || ''
  const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1'
  return isLoopback && !req.headers['x-forwarded-for'] && !req.headers['x-real-ip']
}

// Control-plane gate — see services/shared/control-plane-gate.cjs. The funnel
// puts these routes on the public internet; same-host mesh callers are
// unaffected, everyone else must be an admin.
const { createControlPlaneGate, loopbackOnly } = require('./shared/control-plane-gate.cjs')
const requireAdminOrLoopback = createControlPlaneGate({
  isLoopbackDirect: isLoopbackDirectRequest,
  requireAdmin,
})
const requireSameHost = loopbackOnly(isLoopbackDirectRequest)

// Read-only, precomputed estate coverage; no DB work on requests.
app.get('/api/admin/voice-coverage', requireAdminOrLoopback, require('./api/voice-coverage.cjs').handler())
// COURSE COMPLETENESS (cs #115·AT, Tom 2026-12-09): per round, does a cloned course hand the learner every piece its
// source does — known/target1/target2/intro clips that resolve, BUILD/USE phrases, live pods, bookends, parity tables?
// Read-only, information not a gate; tools/course-copy/course-complete-fill.cjs fills the gaps through Popty's routes
// and re-checks here.  ?source=<v1 course> (required) &gaps=0 drops the per-round list.
app.get('/api/production/:courseCode/completeness', requireAdminOrLoopback, async (req, res) => {
  const source = String(req.query.source || '')
  if (!/^[a-z0-9_]+$/.test(source)) return res.status(400).json({ error: 'need ?source=<the course this one was cloned from>' })
  let pg
  try {
    pg = await courseEditConnect()
    const out = await require('./shared/course-completeness.cjs').run(pg, source, req.params.courseCode)
    if (req.query.gaps === '0') out.rounds = { ...out.rounds, gaps: undefined }
    res.json(out)
  } catch (e) { res.status(500).json({ error: e.message }) } finally { if (pg) pg.end().catch(() => {}) }
})
app.get('/api/production/:courseCode/welsh-woven-audio-slots', requireAdminOrLoopback,
  require('./api/welsh-woven-audio-slots.cjs').handler(() => supabaseClient.getClient()))

// The sanctioned door for an AGENT at an admin route (job #410): a signed
// same-host call holding a named scope, attributed and logged. Routes opt in
// by calling requireAdminOrAgent(req, res, scope); everything else stays
// admin-session only. See services/shared/agent-admin-identity.cjs.
const agentAdminIdentity = require('./shared/agent-admin-identity.cjs')
const requireAdminOrAgent = agentAdminIdentity.adminOrAgent(
  agentAdminIdentity.createAgentAdminVerifier({ logger }),
  requireAdmin,
)

// Softer sibling of the control-plane gate: ANY signed-in dashboard user, or a
// same-host mesh caller. Used on writes that editors legitimately perform
// (creating a course, stopping a build, pushing course-configs, flipping a
// voice's status) — the point is only that an anonymous caller off the funnel
// cannot do them. Deliberately NOT requireAdmin: that would lock editors out.
const requireDashboardUserOrLoopback = createControlPlaneGate({
  isLoopbackDirect: isLoopbackDirectRequest,
  requireAdmin: requireDashboardUser,
})

// Resolve the calling dashboard user WITHOUT writing a response. Tries, in
// order: Supabase JWT → learners (popty_user/ssi_admin/god), legacy dashboard
// session id, then Supabase JWT email → dashboard_users (the client's OTP
// model: email = identity, dashboard_users = access control — mirrors
// /api/auth/me so an OTP'd editor without a learners role still resolves).
async function resolveDashboardUser(req) {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) return null

  const supabaseUser = await verifySupabaseJWT(token)
  if (supabaseUser) return supabaseUser

  const sessionUser = await authValidateSession(token)
  if (sessionUser) return await attachCasting(sessionUser, sessionUser.email)

  try {
    const { data: { user } } = await supabaseClient.getClient().auth.getUser(token)
    if (user?.email) return await attachCasting(await authGetUser(user.email), user.email)
  } catch (err) { /* invalid token — fall through to null */ }
  return null
}

// Small TTL cache so polling surfaces (build monitor, audio-stats, upload
// queue) don't hit Supabase auth on every request.
const courseScopeUserCache = new Map() // token → { user, expires }
const COURSE_SCOPE_CACHE_TTL = 60 * 1000
const COURSE_SCOPE_CACHE_MAX = 500

async function resolveDashboardUserCached(req) {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) return null
  const hit = courseScopeUserCache.get(token)
  if (hit && hit.expires > Date.now()) return hit.user
  const user = await resolveDashboardUser(req)
  if (user) {
    if (courseScopeUserCache.size >= COURSE_SCOPE_CACHE_MAX) {
      const oldest = courseScopeUserCache.keys().next().value
      courseScopeUserCache.delete(oldest)
    }
    courseScopeUserCache.set(token, { user, expires: Date.now() + COURSE_SCOPE_CACHE_TTL })
  }
  return user
}

app.param('courseCode', async (req, res, next, courseCode) => {
  try {
    if (isLoopbackDirectRequest(req)) return next()

    const user = await resolveDashboardUserCached(req)
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' })
    }
    // CASTING FIRST, THEN GRANTS (Tom, 2026-09-12: "You edit and record the
    // lines you're cast on. The editor shapes the course."). A voice cast on
    // this course is admitted by the casting alone; otherwise admin → all,
    // everyone else '*' or list membership. Missing/empty courses = DENY, and
    // the refusal is a sentence naming the course and the voice, never blank.
    const verdict = castingRights.courseAccessVerdict(user, courseCode)
    if (!verdict.ok) {
      logger.warn(`[CourseScope] DENY ${user.email || 'unknown'} → ${courseCode} (${req.method} ${req.path}): ${verdict.sentence}`)
      if (Array.isArray(user.casting) && user.casting.length) {
        castingRights.recordAccess({ kind: 'refused', email: user.email, voices: user.casting.map((c) => c.voiceId), courseCode, method: req.method, path: req.path, sentence: verdict.sentence, logger })
      }
      return res.status(403).json({ error: verdict.sentence, courseCode, reason: 'not_cast_no_grant' })
    }
    if (verdict.by === 'casting') {
      castingRights.recordAccess({ kind: 'reach', email: user.email, voices: verdict.voices, courseCode, method: req.method, path: req.path, logger })
    }
    req.dashboardUser = user
    req.castVoices = verdict.by === 'casting' ? verdict.voices : []
    next()
  } catch (err) {
    logger.error('[CourseScope] error:', err)
    res.status(500).json({ error: 'Course access check failed' })
  }
})

// Human voice engine: synthesis jobs + honest coverage. Mounted under
// /api/production/:courseCode so the app.param course-scope gate above fires
// for every route (the router itself uses mergeParams — it must NOT declare
// :courseCode internally or it would escape the gate).
app.use('/api/production/:courseCode/voice-engine',
  require('./voice-engine/router.cjs').createVoiceEngineRouter())

// Voice-engine team roster: members, voice-slot assignment (writes
// courses.voice_config — surgical single-slot merge), recorder invites.
// Same gate coverage as above; bumpCourseVersion so learner apps re-fetch
// after a voice_config change (mirrors voice-config-service).
app.use('/api/production/:courseCode/team',
  require('./voice-engine/team-router.cjs')({
    requireDashboardUser,
    userCanAccessCourse,
    getDb: () => supabaseClient.getClient(),
    logger,
    bumpCourseVersion: require('./shared/course-version.cjs').bumpCourseVersion,
  }))

// Intro lab (job #488): the spliced Tom-voice intro + the player's real debut, for any course. READ-ONLY (SELECTs and a byte
// proxy). Under /api/production/:courseCode so the app.param course-scope gate fires.
app.use('/api/production/:courseCode/intro-lab',
  require('./intro-lab/intro-lab-router.cjs').createIntroLabRouter({
    getDb: () => supabaseClient.getClient(),
    logger,
  }))

// LEGO proof (job #496): Aran's flag-a-LEGO list for the Welsh relaunch sandboxes. Read-only on course content; writes
// only lego_proof_flags. Under /api/production/:courseCode so the app.param course-scope gate fires.
app.use('/api/production/:courseCode/lego-proof',
  require('./lego-proof/lego-proof-router.cjs').createLegoProofRouter({
    getDb: () => supabaseClient.getClient(),
    logger,
  }))

// Phrase proof (job #562): the practice-phrase sibling of the LEGO proof page, same two sandboxes. Read-only on course
// content; writes only phrase_proof_flags. Under /api/production/:courseCode so the app.param course-scope gate fires.
app.use('/api/production/:courseCode/phrase-proof',
  require('./phrase-proof/phrase-proof-router.cjs').createPhraseProofRouter({
    getDb: () => supabaseClient.getClient(),
    logger,
  }))

// Course editor (job #116·AK): Aran's proof pages made an editor — running order, propose a change, apply it only on an
// admin's tap through the course-edit door (runCourseEdit below; function declarations are hoisted). Admin-only (or a
// same-host caller naming itself); kor_for_eng only for now. Under /api/production/:courseCode so the course-scope gate fires.
app.use('/api/production/:courseCode/course-editor',
  require('./course-editor/course-editor-router.cjs').createCourseEditorRouter({
    getDb: () => supabaseClient.getClient(),
    requireAdmin,
    isLoopbackDirect: isLoopbackDirectRequest,
    runCourseEdit: (...a) => runCourseEdit(...a),
    queueAudioPass: require('./shared/audio-pass-queue.cjs').queueAudioPass,
    isHumanVoiceCourse: require('./shared/human-voice-courses.cjs').isHumanVoiceCourse,
    renderUrl: (req) => `http://127.0.0.1:${req.socket.localPort || PORT}/api/audio/render`,
    logger,
  }))

// Pod recording coverage (keystone §5): per cast voice (voice_config.podCast)
// lines recorded / remaining + per-pod breakdown, human-vs-tts per sentence.
// REGISTERED BEFORE the pods router on purpose: this read-only route relies on
// the app.param gate alone (which keeps the same-host loopback bypass); the
// router's per-route requireDashboardUser has no such bypass and would 401
// mesh/local tooling.
app.get('/api/production/:courseCode/pods/coverage', async (req, res) => {
  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }
    const { computePodsCoverage } = require('./voice-engine/pods-coverage.cjs')
    const coverage = await computePodsCoverage(
      { supabase: supabaseClient.getClient(), logger }, req.params.courseCode)
    res.json(coverage)
  } catch (err) {
    logger.error(`[PodsCoverage] ${err.message}`)
    res.status(err.status || 500).json({ error: err.message })
  }
})

// THE pods page's search and its app-preview pass (job #628, Tom
// r-2026-11-07-ssi-pods-exactly-one-way-of): one in-memory index over every pod,
// scene and language; the pass frames the APP's own pod display, so Popty plays
// nothing of its own. The pass route sits under :courseCode for the scope gate.
{
  const podSearch = require('./pod-search-router.cjs')({
    getDb: () => supabaseClient.getClient(),
    resolveUser: resolveDashboardUserCached,
    canAccessCourse: (user, course) => castingRights.courseAccessVerdict(user, course).ok,
    logger,
  })
  app.use(podSearch.router)
  app.use('/api/production/:courseCode/pod-preview', podSearch.preview)
}

// Pod casting + per-voice recording plans (human pod recording keystone).
// Same gate coverage as the voice-engine mounts above. Writes touch ONLY
// courses.voice_config.podCast — an additive key TTS serving never reads —
// via a surgical merge (pods-cast.cjs), so no course-version bump is needed.
app.use('/api/production/:courseCode/pods',
  require('./voice-engine/pods-router.cjs')({
    castingRights,
    requireDashboardUser,
    userCanAccessCourse,
    getDb: () => supabaseClient.getClient(),
    logger,
  }))

// Audio preview: the human listening pass over rendered clips (READ-ONLY —
// pure SELECTs plus the veracity quarantine ledger; no writes, no TTS).
// Same app.param course-scope gate coverage as the mounts above.
app.use('/api/production/:courseCode/audio-preview',
  require('./audio-preview-router.cjs')({
    getDb: () => supabaseClient.getClient(),
    logger,
  }))

// Pod Drill preview (job #692): every cut card as the Drill plays it, plus the known-side
// re-record list, read from the stage's own run files in ops/pod-drill-cuts/. READ-ONLY, no DB.
app.use('/api/production/:courseCode/pod-drill',
  require('./pod-drill-router.cjs')({ logger }))

// The ONE recordist surface. Top-level /api/recording/* on purpose: this queue
// is derived BY LANGUAGE across every course (language_recording_policy), so it
// has no :courseCode to be scoped by, and its three recordist routes are
// deliberately unauthenticated — the link IS the identity. The admin routes it
// carries (/languages) take requireAdmin.
// Mounted AFTER handleRecordingUpload is defined (hoisted function declaration),
// which it calls rather than duplicating the upload seam.
// The recording-artists overview (Aran, 2026-10-14, job #350): God admins only,
// gated server-side inside the router. Under /api/recording so popty.app's
// same-origin rewrite reaches it; mounted first so nothing link-is-identity
// below can ever answer for it.
// PRIVATE BOOTH LINKS (Aran, 2026-10-14, job #380): one key store and one gate,
// shared by the booth routes (which check the key) and the God-admin panel (which
// shows, copies and regenerates links, and reads the gate's grace-mode log).
// identifyCaller resolves a signed-in caller WITHOUT answering, for the bypass.
const boothLinks = require('./voice-engine/booth-link-keys.cjs')
const boothKeys = boothLinks.createBoothKeyStore({
  getDb: () => (supabaseClient.isInitialized() ? supabaseClient.getClient() : null),
})
async function identifyCaller(req) {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) return null
  return (await verifySupabaseJWT(token)) || (await authValidateSession(token)) || null
}
const boothKeyGate = boothLinks.createBoothKeyGate({
  store: boothKeys,
  identify: identifyCaller,
  isGodAdmin: require('./voice-engine/booth-god-admins.cjs').isGodAdmin,
  ownsVoice: async (user, voiceKeyId) => {
    if (!user || !user.email || !supabaseClient.isInitialized()) return false
    const { voicesForEmail } = require('./voice-engine/recordist-queue.cjs')
    return (await voicesForEmail(supabaseClient.getClient(), user.email)).some((v) => v.voiceId === voiceKeyId)
  },
  // A signed same-host agent (Kai's take-reading tools, the room's wakers) passes the key gate as
  // itself; the route still checks its scope. Verified once and stamped, as agentFrontDoor does,
  // because a signature is single-use. A failed signature stamps nothing and the route answers it.
  verifyAgent: (() => {
    const verifier = agentAdminIdentity.createAgentAdminVerifier({ logger })
    return (req) => {
      if (req.agentAdmin) return true
      const r = verifier.check(req, null)
      if (!r || !r.ok) return false
      req.agentAdmin = r
      req.headers['x-agent-id'] = r.agent
      return true
    }
  })(),
  logger,
})
logger.info(`[BoothKey] private booth links: grace ${boothKeyGate.graceOn() ? 'ON (id-only links served and logged)' : 'OFF (id-only links refused)'}`)

// The booth is a person waiting: its DB statements bypass the load gate (cs #965). Agent-identified callers
// (x-agent-id / x-agent-role / x-service-name) on these paths stay governed. Mounted before every /api/recording router.
app.use('/api/recording', require('./shared/db-load-gate.cjs').interactiveHumans)

// "Edit this line" in the booth (Aran, 2026-10-15, job #709): God admins only, relaunch courses
// only, and every write goes through Popty's course-edit door with the caller's own session.
// Mounted BEFORE the artists router so its own gate answers its own paths.
app.use('/api/recording/admin/line-edit',
  require('./voice-engine/booth-line-edit-router.cjs')({
    getDb: () => (supabaseClient.isInitialized() ? supabaseClient.getClient() : null),
    logger,
    requireAdmin,
    onEdited: () => {
      const { invalidateLanguageQueueCache } = require('./voice-engine/recordist-queue-cache.cjs')
      for (const language of ['cym', 'eng']) invalidateLanguageQueueCache(language)
      if (supabaseClient.isInitialized()) require('./voice-engine/recordist-queue.cjs').invalidatePhrasePlan(supabaseClient.getClient())
    },
  }))

// The booth's "Problem" flag and its one list (Aran, 2026-12-04, cs #948). Its own mount, NOT under
// /api/recording/voice/…: a flag must never throw away a booth queue cache or stand in a take's way.
app.use('/api/recording/problems',
  require('./voice-engine/booth-problems-router.cjs')({
    getDb: () => (supabaseClient.isInitialized() ? supabaseClient.getClient() : null),
    logger,
    requireAdmin,
    requireAdminOrAgent,
    boothKeyGate,
  }))

app.use('/api/recording/admin',
  require('./voice-engine/booth-artists-router.cjs')({
    getDb: () => (supabaseClient.isInitialized() ? supabaseClient.getClient() : null),
    logger,
    requireAdmin,
    boothKeys,
    boothKeyGate,
  }))

// Every Dan and Eleri take goes through Resemble: one queue, one runner, in this process (cs #621).
const enhancementRunner = require('./voice-engine/human-enhancement-runner.cjs').createRunner({
  getDb: () => (supabaseClient.isInitialized() ? supabaseClient.getClient() : null),
  s3: require('./s3-production-service.cjs'), handleRecordingUpload, logger })

app.use('/api/recording',
  require('./voice-engine/recordist-router.cjs')({
    enhancementRunner,
    getDb: () => (supabaseClient.isInitialized() ? supabaseClient.getClient() : null),
    logger,
    requireAdmin,
    requireAdminOrAgent,
    requireDashboardUser,
    handleRecordingUpload,
    warmPhrasePlan: true,
    boothKeys,
    boothKeyGate,
    identifyCaller,
  }))

// Android test-build distribution. Same auth shape as the recordist routes
// above — the link IS the identity, via an unguessable token segment — because
// the readers are external testers with no Popty account. popty.app/builds/*
// rewrites onto this through the tailscale funnel; see services/builds-router.cjs.
app.use('/api/builds', require('./builds-router.cjs')({ logger }))

// Kai's course-build loop (cs #619·AR): switch, warn-before-bite and his one Y/N queue. Reading needs an admin;
// every change needs the Kai-only key. Writes no course content (the loop applies through the edit door).
app.use('/api/kai-loop', require('./kai-loop/router.cjs').createKaiLoopRouter({
  requireAdmin, kaiGoFromRequest: agentAdminIdentity.kaiGoFromRequest }))

// POST /api/auth/login — login with email + code
app.post('/api/auth/login', async (req, res) => {
  const { email, code } = req.body
  if (!email) return res.status(400).json({ error: 'Email required' })
  if (!code) return res.status(400).json({ error: 'Code required' })
  try {
    const result = await authVerifyLoginCode(email, code)
    if (result.error) return res.status(401).json({ error: result.error })
    const session = await authCreateSession(result.email)
    logger.info(`[Auth] Login successful for ${email}`)
    res.json({ success: true, session: session.sessionId, user: session.user, expires: session.expires })
  } catch (err) {
    logger.error('[Auth] Login error:', err)
    res.status(500).json({ error: 'Login failed' })
  }
})

// POST /api/auth/generate-code — admin generates a login code for a user
app.post('/api/auth/generate-code', async (req, res) => {
  const adminUser = await requireAdmin(req, res)
  if (!adminUser) return
  const { email } = req.body
  if (!email) return res.status(400).json({ error: 'Email required' })
  try {
    const result = await authGenerateLoginCode(email)
    if (result.error) return res.status(404).json({ error: result.error })
    logger.info(`[Auth] Login code generated for ${email} by ${adminUser.email}`)
    res.json({ success: true, code: result.code, expires: new Date(result.expires).toISOString() })
  } catch (err) {
    logger.error('[Auth] Generate code error:', err)
    res.status(500).json({ error: 'Failed to generate code' })
  }
})

// GET /api/auth/me — get current user from session or email lookup
app.get('/api/auth/me', async (req, res) => {
  // Path 1: Bearer token (JWT or old session)
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (token) {
    const supabaseUser = await verifySupabaseJWT(token)
    if (supabaseUser) return res.json(supabaseUser)

    const user = await authValidateSession(token)
    if (user) return res.json(user)
  }

  // Path 2: Email query param (used by frontend when direct Supabase is blocked by CORS)
  const email = req.query.email
  if (email) {
    const user = await attachCasting(await authGetUser(email), email)
    if (user) return res.json(user)
    return res.status(404).json({ error: 'User not found' })
  }

  return res.status(401).json({ error: 'No session or email provided' })
})

// POST /api/auth/invite-dashboard — create Supabase Auth account + learner with dashboard access
app.post('/api/auth/invite-dashboard', async (req, res) => {
  const adminUser = await requireAdmin(req, res)
  if (!adminUser) return

  const { email, name, platform_role = 'popty_user', dashboard_courses } = req.body
  if (!email) return res.status(400).json({ error: 'Email is required' })
  if (!['ssi_admin', 'popty_user'].includes(platform_role)) {
    return res.status(400).json({ error: 'Invalid platform_role' })
  }

  const db = supabaseClient.getClient()

  try {
    // Check if Supabase Auth account already exists
    const { data: existingUsers } = await db.auth.admin.listUsers()
    const existing = existingUsers?.users?.find(u => u.email?.toLowerCase() === email.toLowerCase())

    let authUserId
    if (existing) {
      authUserId = existing.id
      logger.info(`[Invite] Existing auth account found for ${email}: ${authUserId}`)
    } else {
      // Create Supabase Auth account (confirmed, no email sent)
      const { data: newUser, error: createErr } = await db.auth.admin.createUser({
        email,
        email_confirm: true,
      })
      if (createErr) throw createErr
      authUserId = newUser.user.id
      logger.info(`[Invite] Created auth account for ${email}: ${authUserId}`)
    }

    // Check if learner record exists
    const { data: existingLearner } = await db
      .from('learners')
      .select('id, platform_role, dashboard_courses')
      .eq('user_id', authUserId)
      .single()

    if (existingLearner) {
      // Update existing learner
      const updates = { platform_role }
      if (dashboard_courses) updates.dashboard_courses = dashboard_courses
      await db.from('learners').update(updates).eq('id', existingLearner.id)
      logger.info(`[Invite] Updated learner ${existingLearner.id} — role: ${platform_role}`)
      res.json({ success: true, message: `Updated ${email} — they can now sign in to Popty`, learner_id: existingLearner.id })
    } else {
      // Create learner record
      const displayName = name || email.split('@')[0]
      const { data: newLearner, error: insertErr } = await db
        .from('learners')
        .insert({
          user_id: authUserId,
          display_name: displayName,
          platform_role,
          dashboard_courses: dashboard_courses || null,
          verified_emails: [email.toLowerCase()],
        })
        .select('id')
        .single()
      if (insertErr) throw insertErr
      logger.info(`[Invite] Created learner for ${email}: ${newLearner.id} — role: ${platform_role}`)
      res.json({ success: true, message: `Invited ${email} — they can now sign in to Popty`, learner_id: newLearner.id })
    }
  } catch (err) {
    logger.error('[Invite] Error:', err)
    res.status(500).json({ error: err.message || 'Failed to invite user' })
  }
})

// POST /api/auth/invite — add new user (admin only) [LEGACY — old dashboard_users flow]
// PUT /api/auth/invite — edit existing user (admin only)
app.post('/api/auth/invite', async (req, res) => { handleInvite(req, res) })
app.put('/api/auth/invite', async (req, res) => { handleInvite(req, res) })

async function handleInvite(req, res) {
  const adminUser = await requireAdmin(req, res)
  if (!adminUser) return
  const { email, name, courses, role = 'editor' } = req.body
  if (!email) return res.status(400).json({ error: 'Email is required' })
  // 'recorder' still accepted for backward-compat with existing rows; new
  // invites default to 'editor'. Recorder role was retired from the UI on
  // 2026-04-21 — the only gating going forward is per-course access.
  if (!['recorder', 'editor', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role' })
  // Admins always have access to every course — store the '*' wildcard (renders
  // as a single "All courses" chip, not a wall of every course code) and skip
  // the per-course requirement. Non-admins must get at least one specific course.
  const isAdminInvite = role === 'admin'
  if (!isAdminInvite && (!courses || !Array.isArray(courses) || courses.length === 0)) {
    return res.status(400).json({ error: 'At least one course must be assigned' })
  }
  const effectiveCourses = isAdminInvite ? '*' : courses
  try {
    const db = supabaseClient.getClient()
    if (req.method === 'POST') {
      const existing = await authGetUser(email)
      if (existing) return res.status(409).json({ error: 'User already exists', existing })

      // Create Supabase Auth account so user can receive OTP
      try {
        const { data: authData, error: authErr } = await db.auth.admin.createUser({
          email,
          email_confirm: true,
        })
        if (authErr) {
          // "already registered" is fine — just means they already have an auth account
          if (authErr.message?.includes('already') || authErr.message?.includes('exists')) {
            logger.info(`[Auth] Supabase Auth account already exists for ${email}`)
          } else {
            logger.warn(`[Auth] Failed to create Supabase Auth account for ${email}: ${authErr.message}`)
          }
        } else {
          logger.info(`[Auth] Created Supabase Auth account for ${email}: ${authData?.user?.id}`)
        }
      } catch (authErr) {
        logger.warn(`[Auth] Supabase Auth account creation failed for ${email}: ${authErr.message}`)
      }

      // NO VOICE ID AT INVITE TIME (Tom, 2026-08-31: "we are never going to use
      // a voice without consent"). This used to mint `human_{email}_{lang}` for
      // every non-admin invitee — a voice id for a real person created at the
      // moment somebody typed their email address, before anyone had asked them
      // anything, and days or months before they were ever in the room.
      //
      // The id is now minted by the consent step of onboarding
      // (POST /api/production/:courseCode/team/consent), which writes it
      // together with the person's recorded yes in one `voices` write. Nothing
      // was lost by removing it: the invite-code REDEEM path below has never
      // set voice_id, so an account arriving that way already had none, and the
      // recordist surface takes its identity from the link (/r/:voiceId), not
      // from this column.
      const row = {
        email, name: name || email.split('@')[0], role, courses: effectiveCourses,
        invited_by: adminUser.email || adminUser.name, invited_at: new Date().toISOString()
      }
      const { data, error } = await db.from('dashboard_users').insert(row).select().single()
      if (error) throw error
      logger.info(`[Auth] User invited: ${email}`)
      res.json({ success: true, message: `Invited ${email}`, user: data })
    } else {
      const existing = await authGetUser(email)
      if (!existing) return res.status(404).json({ error: 'User not found' })
      const updates = {
        ...(name && { name }), role, courses: effectiveCourses,
        updated_by: adminUser.email || adminUser.name, updated_at: new Date().toISOString()
      }
      const { data, error } = await db.from('dashboard_users').update(updates).eq('email', email).select().single()
      if (error) throw error
      logger.info(`[Auth] User updated: ${email}`)
      res.json({ success: true, message: `Updated ${email}`, user: data })
    }
  } catch (err) {
    logger.error('[Auth] Invite/update error:', err)
    res.status(500).json({ error: 'Failed to process request' })
  }
}

// GET /api/auth/users — list all users (admin only)
// DELETE /api/auth/users — remove a user (admin only)
app.get('/api/auth/users', async (req, res) => {
  const adminUser = await requireAdmin(req, res)
  if (!adminUser) return
  try {
    const { data, error } = await supabaseClient.getClient()
      .from('dashboard_users').select('*').order('invited_at', { ascending: false })
    if (error) throw error
    res.json({ users: data || [], total: (data || []).length })
  } catch (err) {
    logger.error('[Auth] List users error:', err)
    res.status(500).json({ error: 'Failed to list users' })
  }
})

app.delete('/api/auth/users', async (req, res) => {
  const adminUser = await requireAdmin(req, res)
  if (!adminUser) return
  const email = req.query.email
  if (!email) return res.status(400).json({ error: 'Email query param required' })
  if (email === adminUser.email) return res.status(400).json({ error: 'Cannot delete your own account' })
  try {
    const existing = await authGetUser(email)
    if (!existing) return res.status(404).json({ error: 'User not found' })
    const { error } = await supabaseClient.getClient()
      .from('dashboard_users').delete().eq('email', email)
    if (error) throw error
    logger.info(`[Auth] User deleted: ${email} by ${adminUser.email}`)
    res.json({ success: true, message: `User ${email} removed` })
  } catch (err) {
    logger.error('[Auth] Delete user error:', err)
    res.status(500).json({ error: 'Failed to delete user' })
  }
})

// POST /api/auth/logout
app.post('/api/auth/logout', async (req, res) => {
  const sessionId = req.headers.authorization?.replace('Bearer ', '')
  if (sessionId) {
    try { await authDeleteSession(sessionId) } catch (err) { /* ignore */ }
  }
  res.json({ success: true })
})

// =============================================================================
// INVITE CODES
// =============================================================================

// POST /api/auth/invite-codes/generate — generate an invite code
// Admins: any role, any course. Editors: can only invite editors for their own courses.
// (The 'recorder' role was retired from the UI on 2026-04-21; accepted here for
// backward compat with any outstanding recorder invites. Gating is now by course access only.)
app.post('/api/auth/invite-codes/generate', async (req, res) => {
  const user = await requireDashboardUser(req, res)
  if (!user) return

  const { courses, role = 'editor', label, expires_days, max_uses = 1 } = req.body
  if (!courses || !Array.isArray(courses) || courses.length === 0) {
    return res.status(400).json({ error: 'courses array is required' })
  }
  if (!['recorder', 'editor', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' })
  }

  // Non-admins can only generate non-admin codes for their own courses.
  if (user.role !== 'admin') {
    if (role === 'admin') {
      return res.status(403).json({ error: 'Only admins can invite admins' })
    }
    const userCourses = Array.isArray(user.courses) ? user.courses : []
    const unauthorized = courses.filter(c => !userCourses.includes(c))
    if (unauthorized.length > 0) {
      return res.status(403).json({ error: `You don't have access to: ${unauthorized.join(', ')}` })
    }
  }

  try {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    let code = ''
    const bytes = crypto.randomBytes(8)
    for (let i = 0; i < 8; i++) { code += chars[bytes[i] % chars.length] }

    const expires_at = expires_days
      ? new Date(Date.now() + expires_days * 86400000).toISOString()
      : null

    const db = supabaseClient.getClient()
    const { data, error } = await db.from('dashboard_invite_codes').insert({
      code,
      role,
      courses: JSON.stringify(courses),
      label: label || null,
      created_by: user.email,
      expires_at,
      max_uses: max_uses || 1,
    }).select().single()

    if (error) throw error
    logger.info(`[Auth] Invite code generated: ${code} for ${courses.join(',')} by ${user.email}`)
    res.json({ code: data.code, id: data.id, expires_at: data.expires_at })
  } catch (err) {
    logger.error('[Auth] Generate invite code error:', err)
    res.status(500).json({ error: 'Failed to generate invite code' })
  }
})

// GET /api/auth/invite-codes — list all invite codes (admin only)
app.get('/api/auth/invite-codes', async (req, res) => {
  const adminUser = await requireAdmin(req, res)
  if (!adminUser) return

  try {
    const db = supabaseClient.getClient()
    const { data, error } = await db
      .from('dashboard_invite_codes')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) throw error
    res.json({ codes: data || [] })
  } catch (err) {
    logger.error('[Auth] List invite codes error:', err)
    res.status(500).json({ error: 'Failed to list invite codes' })
  }
})

// POST /api/auth/invite-codes/redeem — redeem an invite code (no admin required)
app.post('/api/auth/invite-codes/redeem', async (req, res) => {
  const { code: rawCode, email: rawEmail } = req.body
  if (!rawCode || !rawEmail) {
    return res.status(400).json({ error: 'code and email are required' })
  }

  // Supabase Auth normalises auth.users.email to lowercase; dashboard_users.email
  // is the join key verifySupabaseJWT uses (authGetUser(user.email), exact TEXT
  // match). Storing whatever case the user typed here silently orphans a
  // mixed-case redeemer — every later request resolves to "no dashboard access".
  const email = rawEmail.trim().toLowerCase()
  const code = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '').trim()

  try {
    const db = supabaseClient.getClient()

    // Check if user already has dashboard access
    const existing = await authGetUser(email)
    if (existing) {
      return res.status(409).json({ error: 'You already have dashboard access' })
    }

    // Atomically claim the code: increment use_count only if under max_uses
    const { data: invite, error: claimError } = await db
      .from('dashboard_invite_codes')
      .update({
        use_count: db.rpc ? undefined : undefined, // placeholder — real increment below
      })
      .eq('code', code)
      .select()
      .single()

    // Fetch the code first to validate
    const { data: codeRow, error: fetchError } = await db
      .from('dashboard_invite_codes')
      .select('*')
      .eq('code', code)
      .single()

    if (fetchError || !codeRow) {
      return res.status(404).json({ error: 'Invalid invite code' })
    }

    // Check expiry
    if (codeRow.expires_at && new Date(codeRow.expires_at) < new Date()) {
      return res.status(410).json({ error: 'This invite code has expired' })
    }

    // Check uses
    if (codeRow.use_count >= codeRow.max_uses) {
      return res.status(410).json({ error: 'This invite code has already been used' })
    }

    // Parse courses from the code
    let courses = codeRow.courses
    if (typeof courses === 'string') {
      try { courses = JSON.parse(courses) } catch { courses = [] }
    }

    // Create Supabase Auth account if needed (so they can log in with OTP)
    try {
      await db.auth.admin.createUser({ email, email_confirm: true })
    } catch (authErr) {
      // Already exists is fine
      if (!authErr.message?.includes('already') && !authErr.message?.includes('exists')) {
        logger.warn(`[Auth] Failed to create auth account for ${email}: ${authErr.message}`)
      }
    }

    // Create dashboard_users row
    const { data: newUser, error: insertError } = await db
      .from('dashboard_users')
      .insert({
        email,
        name: email.split('@')[0],
        role: codeRow.role,
        courses,
        invited_by: codeRow.created_by,
        invited_at: new Date().toISOString(),
      })
      .select()
      .single()

    if (insertError) throw insertError

    // Mark code as used (atomic increment + append redemption)
    const redemptions = [...(codeRow.redemptions || []), { email, redeemed_at: new Date().toISOString() }]
    await db
      .from('dashboard_invite_codes')
      .update({
        use_count: codeRow.use_count + 1,
        redemptions,
      })
      .eq('code', code)

    logger.info(`[Auth] Invite code ${code} redeemed by ${email} → ${codeRow.role}, courses: ${JSON.stringify(courses)}`)
    res.json({
      success: true,
      user: { email: newUser.email, name: newUser.name, role: newUser.role, courses: newUser.courses }
    })
  } catch (err) {
    logger.error('[Auth] Redeem invite code error:', err)
    res.status(500).json({ error: 'Failed to redeem invite code' })
  }
})

// =============================================================================
// END AUTH ROUTES
// =============================================================================

// Health check
app.get('/api/production/health', (req, res) => {
  const supabaseInitialized = supabaseClient.isInitialized()
  res.json({
    status: 'ok',
    service: 'Production API',
    port: PORT,
    timestamp: new Date().toISOString(),
    supabase: supabaseInitialized ? 'connected' : 'not initialized'
  })
})

// Schema validation - compare APML spec against live database
app.get('/api/production/schema/validate', async (req, res) => {
  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const validator = new SchemaValidator(supabaseClient.getClient())
    const results = await validator.validate()

    logger.info(`Schema validation: ${results.valid ? 'VALID' : 'DRIFT DETECTED'}`)

    res.json(results)
  } catch (err) {
    serverError(res, 'Schema validation failed:', err)
  }
})

// COURSE LIBRARY — the courses THIS signed-in user may open, hidden (sandbox)
// courses included. The browser's anon key cannot see visibility='hidden' rows
// (RLS, which the learning app relies on), so the service role reads them here,
// filtered by the same access rule as every :courseCode route. Read-only.
app.get('/api/library/courses', async (req, res) => {
  try {
    const user = await resolveDashboardUserCached(req)
    if (!user) return res.status(401).json({ error: 'Authentication required' })
    const { data, error } = await supabaseClient.getClient().from('courses').select('*')
    if (error) throw error
    res.json({ courses: coursesVisibleTo(user, data) })
  } catch (err) {
    serverError(res, 'Failed to get library courses:', err)
  }
})

// One course row, hidden or not — for the course pages. :courseCode is gated by app.param above.
app.get('/api/library/course/:courseCode', async (req, res) => {
  try {
    const { data, error } = await supabaseClient.getClient()
      .from('courses').select('*').eq('course_code', req.params.courseCode).maybeSingle()
    if (error) throw error
    if (!data) return res.status(404).json({ error: 'Course not found' })
    res.json({ course: { ...data, is_hidden: data.visibility === 'hidden' } })
  } catch (err) {
    serverError(res, 'Failed to get library course:', err)
  }
})

// List all courses (simplified endpoint for frontend)
// Replaces orchestrator's /api/courses endpoint
// Returns course metadata immediately; stats loaded separately via /api/courses/stats
app.get('/api/courses', async (req, res) => {
  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const courses = await supabaseClient.getCourses()

    // Helper to compute days since beta started
    function computeBetaDays(betaStartedAt) {
      if (!betaStartedAt) return null
      const start = new Date(betaStartedAt)
      const now = new Date()
      const diffMs = now - start
      return Math.floor(diffMs / (1000 * 60 * 60 * 24))
    }

    // If ?stats=true, include stats (legacy behaviour, slower)
    let stats = {}
    if (req.query.stats === 'true') {
      stats = await supabaseClient.getAllCourseContentStats()
    }

    // Merge course info with stats and platform status
    const result = courses.map(c => ({
      code: c.course_code,
      course_code: c.course_code,
      known_lang: c.known_lang,
      target_lang: c.target_lang,
      display_name: c.display_name,
      status: c.status,
      // Platform deployment status
      new_app_status: c.new_app_status || 'not_available',
      legacy_app_status: c.legacy_app_status || 'not_available',
      new_app_beta_started_at: c.new_app_beta_started_at,
      legacy_app_beta_started_at: c.legacy_app_beta_started_at,
      new_app_beta_days: computeBetaDays(c.new_app_beta_started_at),
      legacy_app_beta_days: computeBetaDays(c.legacy_app_beta_started_at),
      content_status: c.content_status || 'empty',
      export_ready: c.export_ready || false,
      created_at: c.created_at || null,
      updated_at: c.updated_at || null,
      stats: stats[c.course_code] || { seeds: 0, completedSeeds: 0, legos: 0, phrases: 0, audio: 0 }
    }))

    logger.info(`Returning ${result.length} courses from database${req.query.stats === 'true' ? ' (with stats)' : ''}`)
    res.json({ courses: result })
  } catch (err) {
    serverError(res, 'Failed to get courses:', err)
  }
})

// =============================================================================
// THE DERIVED ESTATE MAP — GET /api/estate-map
// =============================================================================
// The questions workers on this estate keep getting wrong, answered from the
// database on every read. Tom's ruling, 2026-08-13: "Code >> Doctrine - we
// basically moved to deprecate doctrine docs as much as possible because of our
// speed of iteration. It's too difficult to keep docs up to date." So this is a
// query, not a document: no cache, no snapshot, no materialised view, no cron.
// Fields are recomputed from the DB (cached ≤5 min, see estateMapCache) (public.estate_map(), see
// database/migrations/20260813_estate_map.sql).
//
// The SEMANTICS block below is the one human-authored part, and it is here rather
// than in a doc on purpose: the meaning of a field lives in the same file as the
// query that produces it, so a change to one lands next to the other. Most of this
// week's estate errors were wrong MEANINGS, not wrong numbers — "blocked" read as
// unreleased, "veracity" read as quality, "draft lines" read as missing content.

const ESTATE_MAP_SEMANTICS = {
  released:
    "new_app_status IN ('live','beta'). Tom: \"Live + Beta = released in the DB status.\" "
    + 'A course that is not marked released is not necessarily unbuilt — it may be fully built and simply not switched on.',
  blocked:
    'In the casting docs and the premium queue, "blocked" means AWAITING VOICE CASTING. It says nothing '
    + 'whatsoever about whether the course is released — released courses are routinely blocked, and blocked '
    + 'courses are routinely live. Reading "blocked" as "unreleased" is one of the specific errors this endpoint exists to stop.',
  blocked_reasons:
    'EVERY applicable blocker for the course, not just the top one. `blocked_reason` is the first and the one to '
    + 'act on; this list is the whole truth. They sum to more than the blocked course count.',
  blocked_reason:
    'Machine-readable blocker, most-blocking first: no_audio | pod_awaiting_voice_approval | '
    + 'pod_stale_voice_approval | pod_known_track_incomplete | pod_target_track_incomplete | null. '
    + 'Every value is about AUDIO PRODUCTION, never about release state.',
  veracity_checked:
    'Clips that have been through the veracity QA process. NOT a quality signal, and NOT a coverage target: '
    + 'blanket per-clip whisper checking was deliberately removed, and the standing model is one reducing '
    + 'sample (see `render_qa_policy`). A low figure here is the policy working as intended — it '
    + 'does NOT mean the audio is bad, unchecked in any meaningful sense, or in need of repair, and it is not '
    + 'a backlog to burn down.',
  render_qa_policy:
    'STANDING MODEL for render/QA, Tom 2026-11-07 (r-2026-11-07-whisper-is-never-used-to-check): ONE REDUCING '
    + 'SAMPLE, and Popty\'s only use of Whisper. 1 clip in 10 per course; 1 in 100 if no issues; and on by tens, '
    + 'with no floor. A sampled clip recorded as failing snaps that course back to 1 in 10. Record-only, never '
    + 'Welsh, never on a human recording, and it never vetoes or re-renders. Implemented in '
    + 'services/audio-veracity.cjs (createSampler). What it catches is a bad RUN — a voice gone silent, a '
    + 'truncating provider — not one bad clip among healthy ones; do not sell it as the latter.',
  voice_mode:
    'tts | human | mixed | unknown, derived from course_audio.origin. "unknown" means the course has no audio '
    + 'rows at all — it is not a guess at TTS. "mixed" is a real and common state on this estate, not a defect.',
  voices_of_record:
    'The voice ids actually carrying this course\'s clips, read from course_audio. NOT the stored cast: only 16 of '
    + '119 Spanish pod clips sit on the stored listening_pods.speakers cast, and 0 of 110 on cym_n. If you want to '
    + 'know what a learner hears, this is the field; the stored cast is INTENDED casting and is a different thing.',
  human_clips:
    "Aran's and Catrin's recordings are PROTECTED SLOTS. Those are their real voices, and TTS never overwrites "
    + 'them, even when a clip is dead. Tom\'s standing position on the 23 dead Welsh English stubs is that they '
    + "remain his voice's slots until Aran says otherwise.",
  welsh_is_human_voice:
    'HARD RULE, Tom 2026-08-13: WELSH IS A HUMAN-VOICE LANGUAGE. Its gaps are RECORDING TASKS FOR '
    + 'ARAN AND CATRIN, NOT RENDER TASKS. Every cym_* course is permanently excluded from every TTS '
    + 'render queue — recount, render plan, audio-pass request, all of it — and Aran\'s and Catrin\'s '
    + 'recordings are never overwritten by synthesis. A low Welsh audio-coverage figure in this '
    + 'response is a recording backlog and must never be costed, queued or proposed as renders. '
    + 'Enforced in code at services/shared/human-voice-courses.cjs (isHumanVoiceCourse / '
    + 'isHumanVoiceLang / assertNoHumanVoiceInQueue), with no runtime override by design: including '
    + 'Welsh would take a code change signed off by Tom. Breton (bre_for_fra) is the same class '
    + '(2026-07-27), and so is Pennsylvania Dutch (pdc_for_eng, 2026-08-14) — admitted to clip '
    + 'identity the same day it was ruled human-voice-only, so its clips can be written but never '
    + 'synthesised. The trigger was the 2026-08-13 recount proposing 23,442 Welsh renders while 91% '
    + 'of Welsh distinct texts were already humanly recorded and 23,960 slots already pointed at '
    + 'origin=\'human\' clips.',
  known_dead_stubs:
    'Slots linked to a clip whose file is under 2KB — linked in the database, silent to the learner. The 23 on the '
    + 'Welsh core pod English track are 834-byte files from a bad write on 2026-06-15. A linked slot is not a filled slot.',
  draft_lines:
    'Pod lines whose target text is machine-translated and no human has read yet. The text EXISTS; it is '
    + 'unconfirmed, not missing.',
  english_audio:
    'English renders once, estate-wide, and links everywhere: there is one English clone pool shared across the '
    + 'estate. Do not assume a course\'s English audio was rendered for that course.',
  pods_by_language:
    'STANDING FACT, Tom 2026-08-13: PODS ARE PER LANGUAGE, NOT PER COURSE. Each language\'s pod content renders '
    + 'ONCE and is shared across every course in that language — the English core-pod dedupe generalised to the '
    + 'whole estate. The player handles pod delivery speed; per-course pod duplication is not the answer to '
    + 'anything. This block is the ruling made countable: `slots_per_course_counting` is the OLD unit, '
    + '`distinct_lines` is the real render cost, and `collapse_factor` is the ratio between them.',
  collapse_factor:
    'slots_per_course_counting / distinct_lines for a language\'s SERVING pod content (`pod-1`). '
    + 'It is how much a per-course '
    + 'count over-states the render. CONSEQUENCE Tom flagged: the ~210k-clip premium-first non-English rebuild '
    + 'queue was counted per-course and should collapse significantly under per-language dedupe. That number '
    + 'wants recounting and publishing BEFORE anyone proposes spend against it.',
  serving_pod:
    'Per-COURSE state of THE POD THIS COURSE ACTUALLY SERVES — resolved, never assumed: the core pod on `pod-1` '
    + '(Tom, 2026-09-13: "there is only pod-1 now, and then pods by topic"); the `slug` field says which. It is still the right unit for "can a learner '
    + 'play this course\'s pod", and the WRONG unit for costing a render. To cost a render, read '
    + '`pods_by_language`. Both are in this response on purpose, because conflating them is what produced a '
    + 'per-course render queue.',
  lego_types:
    'An A-LEGO is one word on at least one side, and is therefore unmappable. An M-LEGO is two or more words on '
    + 'BOTH sides, is mappable, and mapping is offered on Intros only. Tom: "It\'s just classification that feeds the mapping."',
  mapping:
    'Presentational segmentation of the known text in target word order. Never a text change, never word-pairing. '
    + 'Editing a mapping is segmentation, not translation.',
  code_over_doctrine:
    'Tom: "Code >> Doctrine - we basically moved to deprecate doctrine docs as much as possible because of our '
    + 'speed of iteration. It\'s too difficult to keep docs up to date." Where a doc and the live database disagree, '
    + 'the doc is stale. This endpoint being derived rather than written is that principle applied to the estate map itself.',
}

const { estateMapBlockers, estateMapAsText } = require('./shared/estate-map-view.cjs')

// The request-independent part of the estate map: estate_map() re-totals ~2.5M course_audio rows
// and hit the 8 s DB statement limit (job #981), so it is cached with stale-while-revalidate.
// TTL 5 min: no tool exists to measure recordings-added-per-hour (see job #981 report), so this
// is the conservative default; ?fresh=1 forces a refresh. Request params stay outside the cache.
const ESTATE_MAP_TTL_MS = 5 * 60 * 1000
async function loadEstateMapBase() {
  if (!supabaseClient.isInitialized()) throw new Error('Supabase not initialized')
  const supabase = supabaseClient.getClient()
    // 1. The derived rows — one round trip, aggregated in SQL (~1.8s over ~2.5M audio rows).
    //    Returns { courses, pods_by_language }: pods are counted per LANGUAGE as well
    //    as per course, because per-language is the unit a render is actually costed in.
    const { data: derived, error } = await supabase.rpc('estate_map')
    if (error) throw new Error(`estate_map(): ${error.message}`)
    const rows = derived?.courses || []
    const podsByLanguage = derived?.pods_by_language || []

    // 2. Overlay the live voice-approval verdict on the pod each course serves.
    //    Same code path the real
    //    generation gate uses, so a course reported as awaiting approval here is a
    //    course /generate-pods will actually refuse.
    const [{ data: pods, error: podErr }, approvals] = await Promise.all([
      supabase.from('listening_pods').select('id, course_code, speakers'),
      podVoiceApprovals.loadApprovals(supabase),
    ])
    if (podErr) throw new Error(`load pods: ${podErr.message}`)
    const podsByCourse = new Map()
    for (const p of pods || []) {
      if (!podsByCourse.has(p.course_code)) podsByCourse.set(p.course_code, [])
      podsByCourse.get(p.course_code).push(p)
    }

    const courses = (rows || []).map(c => {
      const coursePods = podsByCourse.get(c.course_code) || []
      const approval = coursePods.length
        ? podVoiceApprovals.evaluateApproval(
          approvals[c.course_code] || null,
          podVoiceApprovals.castFingerprint(coursePods),
        )
        : null
      const blockers = estateMapBlockers(c, approval)
      return {
        ...c,
        pod_voice_approval: approval ? approval.reason : 'no_pods',
        blocked: blockers.length > 0,
        blocked_reason: blockers.length ? blockers[0].reason : null,
        blocked_detail: blockers.length ? blockers[0].detail : null,
        blocked_reasons: blockers.map(b => b.reason),
        blockers,
      }
    })
  return { courses, podsByLanguage }
}
// The audio totals estate_map() reads are precomputed per course (database/changes/20261030_estate_map_*),
// refreshed here one course per rpc so no statement can reach the 8 s DB limit. 30 min: a cycle
// re-reads every course's index once, so shorter costs more DB than the freshness is worth;
// estate_audio_refresh_log records when totals really moved so the interval can be tuned.
const ESTATE_AUDIO_REFRESH_MS = 30 * 60 * 1000
function refreshEstateAudioSummaryNow() {
  const supabase = supabaseClient.getClient()
  return require('./shared/estate-audio-summary.cjs').refreshEstateAudioSummary({
    rpc: (fn, args) => supabase.rpc(fn, args),
    listCourses: async () => {
      const { data, error } = await supabase.from('courses').select('course_code').order('course_code')
      if (error) throw new Error(`list courses: ${error.message}`)
      return data.map(r => r.course_code)
    },
    log: m => logger.info(m),
  })
}
if (!process.env.VITEST) {
  require('./shared/estate-audio-summary.cjs').scheduleEstateAudioSummary({
    run: () => supabaseClient.isInitialized() ? refreshEstateAudioSummaryNow() : Promise.resolve(),
    intervalMs: ESTATE_AUDIO_REFRESH_MS,
    onError: err => logger.error('estate audio summary refresh failed:', err.message),
  })
}
const estateMapCache = require('./shared/swr-cache.cjs').createSwrCache({
  load: loadEstateMapBase,
  ttlMs: ESTATE_MAP_TTL_MS,
  onError: err => logger.error('estate map refresh failed (serving last good):', err.message),
})

// GET /api/estate-map — the derived map. No auth, by design: any worker with a curl
// must be able to read it, or they will go back to inferring estate facts instead.
app.get('/api/estate-map', async (req, res) => {
  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }
    const supabase = supabaseClient.getClient()

    // 1+2. The expensive, request-independent part is cached (stale-while-revalidate, single-flight).
    const hit = await estateMapCache.get({ fresh: req.query.fresh === '1' })
    const { podsByLanguage } = hit.value
    let courses = hit.value.courses

    // 3. Cheap conveniences. The unfiltered read stays the default.
    if (req.query.released === 'true') courses = courses.filter(c => c.released)
    if (req.query.course) courses = courses.filter(c => c.course_code === req.query.course)

    const payload = {
      generated_at: new Date().toISOString(),
      cache: {
        cachedAt: new Date(hit.cachedAt).toISOString(),
        ageSeconds: Math.round(hit.ageMs / 1000),
        ttlSeconds: ESTATE_MAP_TTL_MS / 1000,
        stale: hit.stale,
        lastRefreshError: hit.lastError ? hit.lastError.message : null,
      },
      derived: 'Computed from the database, cached up to ttlSeconds (stale-while-revalidate; ?fresh=1 forces). '
        + 'See cache.ageSeconds. If this disagrees with a document, the document is stale.',
      totals: {
        courses: courses.length,
        released: courses.filter(c => c.released).length,
        new_app_live: courses.filter(c => c.new_app_status === 'live').length,
        new_app_beta: courses.filter(c => c.new_app_status === 'beta').length,
        legacy_released: courses.filter(c => ['live', 'beta', 'released'].includes(c.legacy_app_status)).length,
        voice_mode: {
          tts: courses.filter(c => c.audio.voice_mode === 'tts').length,
          human: courses.filter(c => c.audio.voice_mode === 'human').length,
          mixed: courses.filter(c => c.audio.voice_mode === 'mixed').length,
          unknown: courses.filter(c => c.audio.voice_mode === 'unknown').length,
        },
        with_serving_pod: courses.filter(c => c.serving_pod.exists).length,
        // Which slugs the estate is actually serving, counted — the fact a
        // hardcoded slug made unaskable. One slug, `pod-1`, since 2026-09-13.
        serving_pod_slugs: Object.entries(courses.reduce((acc, c) => {
          if (c.serving_pod.exists) acc[c.serving_pod.slug] = (acc[c.serving_pod.slug] || 0) + 1
          return acc
        }, {})).sort().map(([s, n]) => `${n} ${s}`).join(' + ') || 'none',
        blocked: courses.filter(c => c.blocked).length,
        // Counted over every applicable blocker, so a course blocked three ways
        // appears under all three. These will sum to more than `blocked`.
        blocked_by_reason: courses.reduce((acc, c) => {
          for (const r of c.blocked_reasons) acc[r] = (acc[r] || 0) + 1
          return acc
        }, {}),
        clips: courses.reduce((n, c) => n + (c.audio.clips || 0), 0),
        // Pods counted in BOTH units, so the gap between them is impossible to miss.
        // The per-course number is what a render queue gets costed at when nobody
        // remembers that pods are per language.
        serving_pod_lines: {
          per_course_counting: podsByLanguage.reduce((n, l) => n + l.slots_per_course_counting, 0),
          distinct_per_language: podsByLanguage.reduce((n, l) => n + l.distinct_lines, 0),
        },
      },
      // Tom, 2026-08-13: pods are per LANGUAGE. This is the unit to cost a render in.
      pods_by_language: podsByLanguage,
      semantics: ESTATE_MAP_SEMANTICS,
      courses,
    }

    logger.info(`Estate map: ${payload.totals.courses} courses, ${payload.totals.released} released, ${payload.totals.blocked} blocked`)

    if (req.query.format === 'text' || (req.accepts(['json', 'text']) === 'text' && !req.query.format)) {
      res.type('text/plain').send(estateMapAsText(payload))
      return
    }
    res.json(payload)
  } catch (err) {
    serverError(res, 'Failed to build estate map:', err)
  }
})

// Course content stats — per-course endpoint for progressive loading
app.get('/api/courses/:courseCode/stats', async (req, res) => {
  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }
    const stats = await supabaseClient.getCourseContentStats(req.params.courseCode)
    res.json({ course_code: req.params.courseCode, stats })
  } catch (err) {
    serverError(res, `Failed to get stats for ${req.params.courseCode}:`, err)
  }
})

// Update platform deployment status for a course
app.patch('/api/courses/:courseCode/platform-status', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { platform, status } = req.body

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Validate platform
    if (!['new_app', 'legacy_app'].includes(platform)) {
      return res.status(400).json({ error: 'Invalid platform. Must be "new_app" or "legacy_app"' })
    }

    // Validate status (UI uses 'testing'/'live', DB uses 'draft'/'released')
    const validStatuses = ['not_available', 'draft', 'testing', 'beta', 'released', 'live', 'deprecated']
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` })
    }
    // Normalize UI terms to DB terms: testing→draft, live→released
    let normalizedStatus = status
    if (status === 'testing') normalizedStatus = 'draft'
    if (status === 'live') normalizedStatus = 'released'

    // A replaced course is not signed off while code still reads it (cs #301, r-2026-12-28). Learners on it are unaffected.
    const { switchUnfinished } = require('./shared/current-course.cjs')
    if (platform === 'new_app' && normalizedStatus === 'deprecated' && switchUnfinished(courseCode)) {
      return res.status(409).json({ error: switchUnfinished(courseCode) })
    }

    const supabase = supabaseClient.getClient()

    // Get current course to check previous status
    const { data: current, error: fetchError } = await supabase
      .from('courses')
      .select(`${platform}_status, ${platform}_beta_started_at`)
      .eq('course_code', courseCode)
      .single()

    if (fetchError) {
      if (fetchError.code === 'PGRST116') {
        return res.status(404).json({ error: 'Course not found' })
      }
      throw fetchError
    }

    // Prepare update object
    const statusColumn = `${platform}_status`
    const betaColumn = `${platform}_beta_started_at`
    const updateData = { [statusColumn]: normalizedStatus }

    // Auto-set beta_started_at when entering beta
    const previousStatus = current[statusColumn]
    if (normalizedStatus === 'beta' && previousStatus !== 'beta') {
      updateData[betaColumn] = new Date().toISOString()
    }
    // Clear beta_started_at when leaving beta
    if (normalizedStatus !== 'beta' && previousStatus === 'beta') {
      updateData[betaColumn] = null
    }

    // Update the course
    const { data, error } = await supabase
      .from('courses')
      .update(updateData)
      .eq('course_code', courseCode)
      .select()
      .single()

    if (error) throw error

    logger.info(`Updated ${platform} status for ${courseCode}: ${previousStatus} -> ${status}`)
    // READINESS = COMPLETENESS (cs #115·AT, Tom 2026-12-09): a cloned course moved to beta/released carries its gap list
    // against its source on the answer — information for the person deciding, never a block (Tom: "more wisdom, less gates").
    let completeness
    const cc = require('./shared/course-completeness.cjs')
    if (['beta', 'released'].includes(normalizedStatus) && cc.SOURCE_OF[courseCode]) {
      let pg
      try { pg = await courseEditConnect(); const r = await cc.run(pg, cc.SOURCE_OF[courseCode], courseCode); completeness = { source: r.a, gaps: cc.readinessLines(r) } }
      catch (e) { completeness = { source: cc.SOURCE_OF[courseCode], error: e.message } } finally { if (pg) pg.end().catch(() => {}) }
      const unfinished = switchUnfinished(cc.SOURCE_OF[courseCode])
      if (unfinished && completeness.gaps) completeness.gaps.push(unfinished)
    }

    res.json({
      success: true,
      course_code: courseCode,
      platform,
      status,
      beta_started_at: data[betaColumn],
      ...(completeness ? { completeness } : {})
    })
  } catch (err) {
    logger.error(`Failed to update platform status for ${req.params.courseCode}:`, err)
    res.status(500).json({ error: err.message })
  }
})

// Stats endpoint - mirrors course-builder-api's /api/stats/:courseCode
// So TextGeneration.vue and ProductionOverview.vue can use the same endpoint via ngrok
app.get('/api/stats/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    // Count LEGOs
    const { count: legos } = await supabase
      .from('course_legos')
      .select('*', { count: 'exact', head: true })
      .eq('course_code', courseCode)

    // Count only NEW legos (unique introductions)
    const { count: newLegos } = await supabase
      .from('course_legos')
      .select('*', { count: 'exact', head: true })
      .eq('course_code', courseCode)
      .eq('is_new', true)

    // Count phrases
    const { count: phrases } = await supabase
      .from('course_practice_phrases')
      .select('*', { count: 'exact', head: true })
      .eq('course_code', courseCode)

    // Count total seeds
    const { count: totalSeeds } = await supabase
      .from('course_seeds')
      .select('*', { count: 'exact', head: true })
      .eq('course_code', courseCode)

    // Count completed seeds (those with BOTH known_text and target_text non-empty)
    const { count: completedSeeds } = await supabase
      .from('course_seeds')
      .select('*', { count: 'exact', head: true })
      .eq('course_code', courseCode)
      .neq('target_text', '')
      .neq('known_text', '')

    // Count seeds with decomposition done (decomposed_at IS NOT NULL)
    // This includes empty seeds (all vocab already known) which have no LEGO rows
    const { count: seedsWithLegos } = await supabase
      .from('course_seeds')
      .select('*', { count: 'exact', head: true })
      .eq('course_code', courseCode)
      .not('decomposed_at', 'is', null)

    // Ratio based on NEW legos only
    const effectiveLegos = newLegos || 0
    const ratio = effectiveLegos > 0 ? (phrases / effectiveLegos) : 0

    // Calculate average phrase quality score (USE phrases have scores 5-9)
    const { data: scoreData } = await supabase
      .from('course_practice_phrases')
      .select('score')
      .eq('course_code', courseCode)
      .not('score', 'is', null)

    const scoredPhrases = scoreData?.filter(p => typeof p.score === 'number') || []
    const avgScore = scoredPhrases.length > 0
      ? (scoredPhrases.reduce((sum, p) => sum + p.score, 0) / scoredPhrases.length)
      : null

    res.json({
      course_code: courseCode,
      total_seeds: totalSeeds || 668,
      completed_seeds: completedSeeds || 0,
      seeds_with_legos: seedsWithLegos || 0,
      seeds: seedsWithLegos || 0,
      legos: effectiveLegos,
      legos_total: legos || 0,
      phrases: phrases || 0,
      ratio: ratio.toFixed(1),
      avg_phrase_score: avgScore ? avgScore.toFixed(1) : null,
      scored_phrases: scoredPhrases.length
    })
  } catch (err) {
    serverError(res, `Failed to get stats for ${req.params.courseCode}:`, err)
  }
})

// Proxy /api/build/* to course-builder-api (port 3471)
// Course Builder runs on a separate service that handles osascript/iTerm launch
const COURSE_BUILDER_URL = process.env.COURSE_BUILDER_URL || 'http://localhost:3471'

// Course-code shape, including dialect and seed-count suffixes. The proxy mounts below are
// wildcards (/api/build/*, /api/v2/*, …) so the app.param('courseCode') gate
// never fires for them, and :courseCode sits in varying path positions. We
// locate the scoped course by matching this shape against the path segments
// (and, as a fallback, the JSON body) rather than by position.
const PROXY_COURSE_CODE_RE = /^[a-z0-9_-]+_for_[a-z0-9_-]+$/i

// Every course code the request could reach, as the course builder will read it.
// All of them must pass the scope check, not just the first: a request naming an
// allowed course first and another later (path then body, or two path segments)
// must not ride through on the first one. Returns null for a path the gate must
// refuse outright — a dot segment ("..", "%2e%2e") is re-resolved by fetch() in
// proxyCourseBuilder, so /api/course/spa_for_eng/../fra_for_eng/drafts reaches
// fra_for_eng upstream while only spa_for_eng is visible here.
function extractProxyCourseCodes(req) {
  const codes = []
  for (const rawSegment of (req.path || '').split('/')) {
    // Express decodes route parameters once; authorise that same course code.
    const seg = decodeURIComponent(rawSegment)
    if (seg === '.' || seg === '..' || seg.includes('/') || seg.includes('\\')) return null
    if (PROXY_COURSE_CODE_RE.test(seg)) codes.push(seg)
  }
  const sources = [req.body, req.query]
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue
    for (const key of ['course_code', 'courseCode', 'course']) {
      const v = src[key]
      if (typeof v === 'string' && PROXY_COURSE_CODE_RE.test(v)) codes.push(v)
    }
  }
  return codes
}

// Gate for the course-builder proxy routes. Course Builder (3471) has no auth of
// its own and these routes spawn Claude CLI agents on the host (osascript →
// iTerm2/Terminal → node/claude). Without this gate any caller reaching 3470
// could drive the machine for ANY course. Mirrors the app.param('courseCode')
// gate: same-host mesh/agent callbacks bypass; everyone else must be a resolved
// dashboard user, and a course named in the path/body is scoped to that user.
async function requireProxyCourseAccess(req, res, next) {
  try {
    // Same-host service-mesh / agent callbacks (spawned ON the host) — keep working.
    if (isLoopbackDirectRequest(req)) return next()

    const user = await resolveDashboardUserCached(req)
    if (!user) return res.status(401).json({ error: 'Authentication required' })

    const courseCodes = extractProxyCourseCodes(req)
    if (courseCodes === null) return res.status(400).json({ error: 'Invalid path' })
    // Agent PIDs refer to host-wide processes, not to a course named by the
    // caller. A body/query course must never grant access to these controls.
    if (/^\/(?:api\/)?agents(?:\/|$)/i.test(req.path || '') &&
        user.role !== 'admin' && !user.ssiAdmin) {
      return res.status(403).json({ error: 'Administrator access required for agent controls' })
    }
    const denied = (user.role === 'admin' || user.ssiAdmin) ? undefined : courseCodes.find(code => !userCanAccessCourse(user, code))
    if (denied) {
      logger.warn(`[ProxyScope] DENY ${user.email || 'unknown'} → ${denied} (${req.method} ${req.path})`)
      return res.status(403).json({ error: `No access to course ${denied}` })
    }
    req.dashboardUser = user
    next()
  } catch (err) {
    logger.error('[ProxyScope] error:', err)
    res.status(500).json({ error: 'Course access check failed' })
  }
}

// Generic proxy function for course-builder routes
async function proxyCourseBuilder(req, res) {
  try {
    const targetUrl = `${COURSE_BUILDER_URL}${req.originalUrl}`
    logger.info(`[Proxy] ${req.method} ${req.originalUrl} -> ${targetUrl}`)

    const body = ['POST', 'PUT', 'PATCH'].includes(req.method) && req.body
      ? JSON.stringify(req.body)
      : undefined

    const fetchOptions = {
      method: req.method,
      headers: {
        'Content-Type': req.headers['content-type'] || 'application/json',
        // Forward the caller's identity so 3471 can attribute/log the spawn and
        // make its own decisions (defence-in-depth). Previously dropped.
        ...(req.headers.authorization ? { Authorization: req.headers.authorization } : {}),
        // Mark the hop — but ONLY for traffic that actually came from outside.
        // Without this, a browser-originated write arrives at 3471 on bare
        // loopback and its editor-identity gate would read it as a same-host
        // caller, which is the one class of request that must never get
        // same-host leniency. A genuine same-host caller (agent, service mesh)
        // is left alone, so this deploy cannot break it.
        ...(isLoopbackDirectRequest(req) ? {} : {
          'x-forwarded-for': req.headers['x-forwarded-for']
            || req.headers['x-real-ip']
            || req.socket?.remoteAddress
            || 'unknown',
        }),
        ...(req.headers['x-agent-id'] ? { 'x-agent-id': req.headers['x-agent-id'] } : {}),
        ...(req.headers['x-agent-role'] ? { 'x-agent-role': req.headers['x-agent-role'] } : {}),
        ...(req.headers['x-service-name'] ? { 'x-service-name': req.headers['x-service-name'] } : {}),
        // Who is at the keyboard, as THIS gate verified it (never the client's own claim): the
        // course builder records it on build starts/stops so "Stopped by …" names a person (job #482).
        ...(req.dashboardUser?.email ? { 'x-dashboard-user': String(req.dashboardUser.email) } : {})
      },
      body
    }

    const response = await fetch(targetUrl, fetchOptions)
    const data = await response.json()

    res.status(response.status).json(data)
  } catch (err) {
    logger.error(`[Proxy] Failed to proxy ${req.originalUrl}:`, err.message)
    res.status(502).json({ error: 'Course Builder service unavailable', details: err.message })
  }
}

app.all('/api/build/*', requireProxyCourseAccess, proxyCourseBuilder)
app.all('/api/v2/*', requireProxyCourseAccess, proxyCourseBuilder)
app.all('/api/golden/*', requireProxyCourseAccess, proxyCourseBuilder)
app.all('/api/phrases/*', requireProxyCourseAccess, proxyCourseBuilder)
app.all('/api/legos/*', requireProxyCourseAccess, proxyCourseBuilder)
app.all('/api/agents', requireProxyCourseAccess, proxyCourseBuilder)
app.all('/api/agents/*', requireProxyCourseAccess, proxyCourseBuilder)
app.all('/api/orchestrator/*', requireProxyCourseAccess, proxyCourseBuilder)
app.all('/api/qa/*', requireProxyCourseAccess, proxyCourseBuilder)
app.all('/api/course/*', requireProxyCourseAccess, proxyCourseBuilder)
app.all('/api/seeds/*', requireProxyCourseAccess, proxyCourseBuilder)

// Proxy to orchestrator (port 3456) for mission-control and health endpoints
const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://localhost:3456'

async function proxyOrchestrator(req, res) {
  try {
    const targetUrl = `${ORCHESTRATOR_URL}${req.originalUrl}`
    logger.info(`[Proxy] ${req.method} ${req.originalUrl} -> ${targetUrl}`)

    // Only pass safe headers - exclude hop-by-hop headers that break proxying
    const safeHeaders = {
      'Content-Type': 'application/json',
      'Accept': req.headers.accept || 'application/json'
    }
    // Pass through ngrok-skip-browser-warning if present
    if (req.headers['ngrok-skip-browser-warning']) {
      safeHeaders['ngrok-skip-browser-warning'] = req.headers['ngrok-skip-browser-warning']
    }
    // Pass through authorization if present
    if (req.headers.authorization) {
      safeHeaders['Authorization'] = req.headers.authorization
    }

    const fetchOptions = {
      method: req.method,
      headers: safeHeaders
    }

    if (['POST', 'PUT', 'PATCH'].includes(req.method) && req.body) {
      fetchOptions.body = JSON.stringify(req.body)
    }

    const response = await fetch(targetUrl, fetchOptions)
    const data = await response.json()
    res.status(response.status).json(data)
  } catch (err) {
    logger.error(`[Proxy] Failed to proxy ${req.originalUrl}:`, err.message)
    res.status(502).json({ error: 'Orchestrator service unavailable', details: err.message })
  }
}

// =============================================================================
// DIRECT ROUTES (replacing orchestrator - consolidation Jan 2026)
// =============================================================================

// Health check - production-api's own health
let phraseCover = null // set when the server starts listening (cs #639)
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Production API',
    port: PORT || 3470,
    timestamp: new Date().toISOString(),
    supabase: supabaseClient.isInitialized() ? 'connected' : 'not initialized',
    // The live DB load gate (cs #835): governed?, the level it reads (green/amber/red), its current rate.
    dbLoadGate: require('./shared/db-load-gate.cjs').status(),
    // Welsh v2 phrases given their missing English since this process started: last pass, last ten clips (cs #639).
    phraseCover: phraseCover ? phraseCover.status() : null,
    // Which commit is THIS PROCESS running? Frozen at start, never re-read —
    // see services/shared/build-identity.cjs. This is what the staleness
    // watchdog compares against origin/main.
    build: buildIdentity()
  })
})

// Staleness state, as last written by ops/watchdog/popty-staleness-watchdog.sh.
// Read-only and cheap by design: this serves a cached file the cron job wrote,
// it never shells out to git inside a request handler.
// Keyed by checkout basename — the watchdog script derives the identical path
// from its own repo root, so the two meet with no shared config. watson-1 runs
// services from more than one clone; a single fixed path would let one
// checkout's verdict be served as another's.
const STALENESS_STATE_FILE = process.env.POPTY_STALENESS_STATE ||
  `/tmp/popty-staleness-${path.basename(require('./shared/build-identity.cjs').REPO_ROOT)}.json`

app.get('/api/ops/staleness', (req, res) => {
  try {
    const raw = fs.readFileSync(STALENESS_STATE_FILE, 'utf8')
    const state = JSON.parse(raw)
    // Age matters as much as content: a "fresh" verdict from six hours ago
    // means the watchdog itself stopped running, which is its own alarm.
    const checkedAt = state.checked_at ? Date.parse(state.checked_at) : NaN
    const ageSeconds = Number.isNaN(checkedAt) ? null : Math.round((Date.now() - checkedAt) / 1000)
    res.json({ ...state, age_seconds: ageSeconds, build: buildIdentity() })
  } catch (err) {
    res.json({
      status: 'unknown',
      reason: `no staleness state at ${STALENESS_STATE_FILE} (${err.code || err.message})`,
      build: buildIdentity()
    })
  }
})

// =============================================================================
// EXPLAINER PACK — the Docs surface's live path (founder ruling 2026-07-27).
// The compiler (tools/explainer/compile.mjs) is deterministic node, zero LLM,
// so re-running it on demand is cheap. GET serves the freshest pack this
// machine has (live refresh if one exists, else the committed bundle); POST
// re-runs the compiler with --live (Supabase course list, audio-pass queue,
// row counts) into scripts/explainer/ — gitignored, so a refresh never
// dirties the checkout. Code-derived facts refresh via commit+CI; the button
// only covers live-state derivables, and its UI copy says so.
// =============================================================================
const LIVE_PACK_REL = 'scripts/explainer/pack-live.json'

app.get('/api/explainer/pack', (req, res) => {
  try {
    const livePath = path.join(__dirname, '..', LIVE_PACK_REL)
    const committedPath = path.join(__dirname, '..', 'src', 'explainer', 'pack.json')
    const servePath = fs.existsSync(livePath) ? livePath : committedPath
    res.json(JSON.parse(fs.readFileSync(servePath, 'utf8')))
  } catch (err) {
    res.status(500).json({ error: `explainer pack unavailable: ${err.message}` })
  }
})

let explainerRefreshInFlight = false
app.post('/api/explainer/refresh', async (req, res) => {
  const user = await requireAdmin(req, res)
  if (!user) return
  if (explainerRefreshInFlight) return res.status(409).json({ error: 'A docs refresh is already running' })
  explainerRefreshInFlight = true
  const { execFile } = require('child_process')
  execFile(
    process.execPath,
    ['tools/explainer/compile.mjs', '--live', '--out', LIVE_PACK_REL],
    { cwd: path.join(__dirname, '..'), timeout: 60_000 },
    (err, stdout, stderr) => {
      explainerRefreshInFlight = false
      if (err) {
        logger.error('[Explainer] refresh failed:', stderr || err.message)
        // A drift-gate failure here is signal, not noise: the checkout's code
        // and rulings disagree — surface the compiler's own message.
        return res.status(500).json({ error: 'Compile failed', details: (stderr || stdout || err.message).slice(-2000) })
      }
      try {
        const pack = JSON.parse(fs.readFileSync(path.join(__dirname, '..', LIVE_PACK_REL), 'utf8'))
        logger.info(`[Explainer] pack refreshed by ${user.email} → ${pack.version}`)
        res.json({ ok: true, version: pack.version, generatedAt: pack.snapshot?.live?.generatedAt })
      } catch (readErr) {
        res.status(500).json({ error: `Compile succeeded but pack unreadable: ${readErr.message}` })
      }
    }
  )
})

// Languages endpoint - ISO 639 language codes from CSV
// Query params:
//   ?tts=true - Only languages with TTS configured (Azure, ElevenLabs, or Google)
//   ?format=legacy - Return legacy 3-letter codes (spa, fra) instead of ISO standard (es, fr)
app.get('/api/languages', async (req, res) => {
  try {
    const ttsOnly = req.query.tts === 'true'
    const useLegacy = req.query.format === 'legacy'

    // Get all languages from the CSV via language-code-service
    const allLanguages = languageCodeService.getAllLanguages({ ttsOnly, withLegacy: true })

    // Format response based on requested format
    const languages = allLanguages.map(lang => ({
      code: useLegacy && lang.legacyCode ? lang.legacyCode : lang.code,
      name: lang.name,
      native: lang.native || '',
      tts: {
        azure: lang.hasAzure,
        elevenlabs: lang.hasElevenLabs,
        google: lang.hasGoogle
      }
    }))

    logger.info(`[Languages] Returning ${languages.length} languages (ttsOnly=${ttsOnly}, format=${useLegacy ? 'legacy' : 'standard'})`)
    res.json(languages)
  } catch (error) {
    logger.error('Error serving languages:', error)
    res.status(500).json({ error: 'Failed to load languages' })
  }
})

// Courses list endpoint - query Supabase directly
app.get('/api/courses', async (req, res) => {
  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    // Get courses from database
    const { data: dbCourses, error } = await supabase
      .from('courses')
      .select('course_code, known_lang, target_lang, display_name, status')
      .order('course_code')

    if (error) throw error

    // Get content stats for each course
    const contentStats = await supabaseClient.getAllCourseContentStats()

    const courses = (dbCourses || []).map(c => {
      const stats = contentStats[c.course_code] || { seeds: 0, legos: 0, baskets: 0 }
      return {
        code: c.course_code,
        course_code: c.course_code,
        known_lang: c.known_lang,
        target_lang: c.target_lang,
        display_name: c.display_name,
        status: c.status || 'draft',
        seeds: stats.seeds,
        legos: stats.legos,
        phrases: stats.phrases || stats.baskets
      }
    })

    res.json(courses)
  } catch (error) {
    serverError(res, 'Error fetching courses:', error)
  }
})

// Create new course - DATABASE-FIRST (APML v14)
app.post('/api/courses/create', requireDashboardUserOrLoopback, async (req, res) => {
  const { courseCode, displayName, knownLanguage, sourceLanguage, targetLanguage, seedStart, seedEnd, seedCount } = req.body

  // Accept both knownLanguage (new) and sourceLanguage (legacy)
  const known = knownLanguage || sourceLanguage

  logger.info(`Creating course: ${courseCode}`)

  if (!courseCode || !known || !targetLanguage) {
    return res.status(400).json({
      error: 'Missing required fields',
      required: ['courseCode', 'knownLanguage', 'targetLanguage']
    })
  }

  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({
        error: 'Database not available',
        message: 'Supabase is not configured. Course creation requires database.'
      })
    }

    const supabase = supabaseClient.getClient()

    // Check if course already exists
    const { data: existing } = await supabase
      .from('courses')
      .select('course_code')
      .eq('course_code', courseCode)
      .single()

    if (existing) {
      return res.status(409).json({
        error: 'Course already exists',
        courseCode
      })
    }

    // Resolve the seed target the user chose on the page.
    // Priority: explicit seedCount → seedEnd (legacy field name) → 668 default.
    const resolvedSeedCount = Number.isFinite(Number(seedCount))
      ? parseInt(seedCount, 10)
      : (Number.isFinite(Number(seedEnd)) ? parseInt(seedEnd, 10) : 668)

    // ONE name, saved and answered: the response used to rebuild its own label
    // from `sourceLanguage`, which a caller sending `known` leaves undefined —
    // "cat for undefined speakers" (job #183) beside a correctly saved name.
    const savedDisplayName = displayName || `${languageCodeService.getName(targetLanguage) || targetLanguage} for ${languageCodeService.getName(known) || known} Speakers`

    // Insert into Supabase courses table
    const { error: dbError } = await supabase
      .from('courses')
      .insert({
        course_code: courseCode,
        known_lang: known,
        target_lang: targetLanguage,
        display_name: savedDisplayName,
        status: 'draft',
        seed_count: resolvedSeedCount
      })

    if (dbError) {
      logger.error(`Failed to insert course into database:`, dbError)
      return res.status(500).json({
        error: 'Failed to create course in database',
        message: dbError.message
      })
    }

    logger.info(`Course created in Supabase: ${courseCode}`)

    res.json({
      success: true,
      courseCode,
      displayName: savedDisplayName,
      sourceLanguage,
      targetLanguage,
      seedRange: { start: seedStart || 1, end: seedEnd || resolvedSeedCount },
      message: 'Course created. Use Course Builder to add content.'
    })

  } catch (error) {
    logger.error(`Failed to create course ${courseCode}:`, error)
    res.status(500).json({
      error: 'Failed to create course',
      message: error.message
    })
  }
})

// =============================================================================
// VOICE CONFIGURATION ROUTES (consolidated from orchestrator)
// =============================================================================

// GET /api/courses/:courseCode/voice-config - Load voice configuration
app.get('/api/courses/:courseCode/voice-config', async (req, res) => {
  const { courseCode } = req.params
  try {
    // The EDITOR reads the course's own stored config — never the
    // language-cast resolution, which this screen would otherwise save back
    // into the course row and freeze (Tom's ruling, 2026-08-29).
    const config = await voiceConfigService.loadStoredVoiceConfig(courseCode)
    // humanVoiceOnly: the standing no-TTS rule for this course (Welsh, Breton,
    // pdc — services/shared/human-voice-courses.cjs), so the course journey
    // can grey out the TTS step with the same answer the render gate gives.
    const { isHumanVoiceCourse } = require('./shared/human-voice-courses.cjs')
    res.json({ success: true, config, humanVoiceOnly: isHumanVoiceCourse(courseCode) })
  } catch (error) {
    logger.error(`[VoiceConfig] Error loading config for ${courseCode}:`, error)
    res.status(500).json({ success: false, error: error.message })
  }
})

// GET /api/courses/:courseCode/voice-config/resolved — what a render will use,
// and WHERE each role's voice came from.
//
// The editor route above deliberately returns the STORED row, because that is
// what the screen must save back. But a screen showing only the stored row
// cannot tell a human that the language cast has since overruled it, which is
// exactly the gap Tom named on 2026-08-29: a cast made in the Voice Lab was
// not what the Phase 8 screen showed. This route is the screen's second read —
// the resolution plus its reasoning — and the reasoning comes from the one
// reader, never re-derived in the browser.
app.get('/api/courses/:courseCode/voice-config/resolved', async (req, res) => {
  const { courseCode } = req.params
  try {
    const explained = await voiceConfigService.explainVoiceConfig(courseCode)
    res.json({ success: true, ...explained })
  } catch (error) {
    logger.error(`[VoiceConfig] Error resolving config for ${courseCode}:`, error)
    res.status(500).json({ success: false, error: error.message })
  }
})

// PUT /api/courses/:courseCode/voice-config - Save voice configuration
app.put('/api/courses/:courseCode/voice-config', async (req, res) => {
  const { courseCode } = req.params
  const config = req.body
  try {
    const validation = voiceConfigService.validateVoiceConfig({
      ...config,
      courseCode
    })
    if (!validation.valid) {
      return res.status(400).json({ success: false, errors: validation.errors })
    }
    // cs #828·AS: fill-only unless ?overwrite=target1,target2 names roles; ?dryRun=1 returns before->after without writing
    const overwrite = String(req.query.overwrite || '').split(',').map(x => x.trim()).filter(Boolean)
    const dryRun = req.query.dryRun === '1' || req.query.dryRun === 'true'
    const opts = { overwrite, dryRun }
    const savedConfig = await voiceConfigService.saveVoiceConfig(courseCode, config, opts)
    if (dryRun) return res.json({ success: true, ...savedConfig })
    res.json({ success: true, config: savedConfig, castDiff: opts._diff })
  } catch (error) {
    logger.error(`[VoiceConfig] Error saving config for ${courseCode}:`, error)
    res.status(500).json({ success: false, error: error.message })
  }
})

// PATCH /api/courses/:courseCode/voice-config/:role - Update single voice role
app.patch('/api/courses/:courseCode/voice-config/:role', async (req, res) => {
  const { courseCode, role } = req.params
  const voiceSettings = req.body
  try {
    const validRoles = ['target1', 'target2', 'known', 'presentation']
    if (!validRoles.includes(role)) {
      return res.status(400).json({ success: false, error: `Invalid role: ${role}` })
    }
    const updatedConfig = await voiceConfigService.updateVoiceRole(courseCode, role, voiceSettings)
    res.json({ success: true, config: updatedConfig })
  } catch (error) {
    logger.error(`[VoiceConfig] Error updating ${role} for ${courseCode}:`, error)
    res.status(500).json({ success: false, error: error.message })
  }
})

// =============================================================================
// VOICE DISCOVERY & PREVIEW ROUTES (for VoiceConfiguration component)
// =============================================================================

// GET /api/voices/discover/:language?provider=azure|xai - Discover voices for a language
// Defaults to azure if no provider specified (backwards-compatible).
// ElevenLabs voices are entered manually in the UI (no discovery endpoint).
app.get('/api/voices/discover/:language', async (req, res) => {
  const { language } = req.params
  const provider = (req.query.provider || 'azure').toLowerCase()
  try {
    logger.info(`[VoiceDiscovery] Discovering ${provider} voices for language: ${language}`)

    let voices
    if (provider === 'azure') {
      voices = await voiceDiscoveryService.discoverAzureVoices(language)
    } else if (provider === 'xai') {
      voices = await voiceDiscoveryService.discoverXaiVoices(language)
    } else {
      return res.status(400).json({ success: false, error: `Unknown provider: ${provider}` })
    }

    logger.info(`[VoiceDiscovery] Found ${voices.length} ${provider} voices for ${language}`)
    res.json({ success: true, provider, voices })
  } catch (error) {
    logger.error(`[VoiceDiscovery] Error discovering ${provider} voices for ${language}:`, error)
    res.status(500).json({ success: false, error: error.message })
  }
})

// GET /api/courses/:courseCode/seed-phrases-preview - Get sample phrases from seeds for voice testing
app.get('/api/courses/:courseCode/seed-phrases-preview', async (req, res) => {
  const { courseCode } = req.params
  try {
    const supabase = supabaseClient.getClient()
    // Pick ~10 seeds spread across the course for variety
    const { data: seeds } = await supabase
      .from('course_seeds')
      .select('known_text, target_text')
      .eq('course_code', courseCode)
      .not('known_text', 'is', null)
      .not('target_text', 'is', null)
      .order('seed_number')

    if (!seeds || seeds.length === 0) {
      return res.json({ known: [], target: [] })
    }

    // Sample ~10 evenly spaced seeds
    const step = Math.max(1, Math.floor(seeds.length / 10))
    const sampled = seeds.filter((_, i) => i % step === 0).slice(0, 10)

    res.json({
      known: sampled.map(s => s.known_text),
      target: sampled.map(s => s.target_text)
    })
  } catch (error) {
    logger.error(`[SeedPhrases] Error loading preview phrases for ${courseCode}:`, error)
    res.status(500).json({ known: [], target: [] })
  }
})

// POST /api/voices/preview - Generate a voice preview audio sample
// Body: { voiceId, text, speed?, provider?, language? }
// provider: 'azure' (default) | 'elevenlabs' | 'xai'
// language: BCP-47 code for xAI (e.g. 'es', 'pt-BR'). Derived from voiceId for Azure.
app.post('/api/voices/preview', async (req, res) => {
  if (!await requireDashboardUser(req, res)) return
  const { voiceId, text, speed, provider = 'azure', language } = req.body

  if (!voiceId) return res.status(400).json({ success: false, error: 'voiceId is required' })
  if (!text) return res.status(400).json({ success: false, error: 'text is required' })
  if (text.length > 1000) return res.status(400).json({ success: false, error: 'Text too long (max 1000 characters for preview)' })

  try {
    logger.info(`[VoicePreview] provider=${provider} voice=${voiceId} textLen=${text.length}`)

    let audioBuffer

    if (provider === 'azure') {
      const azureKey = process.env.AZURE_SPEECH_KEY
      const azureRegion = process.env.AZURE_SPEECH_REGION || 'westeurope'
      if (!azureKey) {
        return res.status(500).json({ success: false, error: 'Azure Speech not configured (AZURE_SPEECH_KEY not set)' })
      }
      const result = await ttsService.generateWithRetry(text, 'azure', {
        subscriptionKey: azureKey,
        region: azureRegion,
        voiceName: voiceId,
        speed: speed || 1.0,
        // A voice preview is an AUDITION at the one TTS door: exempt from the
        // cast gate (a voice is heard before it is cast), never from the lookup.
        door: { audition: true, language: language || undefined },
      })
      audioBuffer = result.audioBuffer
    } else if (provider === 'elevenlabs') {
      const apiKey = process.env.ELEVENLABS_API_KEY
      if (!apiKey) {
        return res.status(500).json({ success: false, error: 'ElevenLabs not configured (ELEVENLABS_API_KEY not set)' })
      }
      const result = await ttsService.generateWithRetry(text, 'elevenlabs', {
        apiKey, voiceId, speed: speed || 1.0,
        door: { audition: true, language: language || undefined },
      })
      audioBuffer = result.audioBuffer
    } else if (provider === 'xai') {
      return res.status(403).json({ success: false, error: 'xAI voice generation is banned (Tom 2026-10-10)' })
    } else {
      return res.status(400).json({ success: false, error: `Unknown provider: ${provider}` })
    }

    // Convert audio to base64 data URI for frontend playback
    const base64Audio = Buffer.from(audioBuffer).toString('base64')
    const dataUri = `data:audio/mpeg;base64,${base64Audio}`

    logger.info(`[VoicePreview] Generated ${audioBuffer.length} bytes of audio`)
    res.json({ success: true, audio: dataUri, byteLength: audioBuffer.length })
  } catch (error) {
    logger.error('[VoicePreview] Error generating preview:', error)
    res.status(500).json({ success: false, error: error.message })
  }
})

// =============================================================================
// MISSION CONTROL - Active Jobs from build_jobs table
// =============================================================================

/**
 * GET /api/mission-control/jobs
 * Returns active build jobs from the build_jobs database table
 * AND active audio generation jobs from Phase 8
 */
app.get('/api/mission-control/jobs', async (req, res) => {
  const jobs = []

  try {
    if (!supabaseClient.isInitialized()) {
      return res.json({ jobs: [], services: {}, timestamp: new Date().toISOString() })
    }

    const supabase = supabaseClient.getClient()

    // Query build_jobs for active jobs
    const { data: buildJobs, error } = await supabase
      .from('build_jobs')
      .select('*')
      .in('status', ['pending', 'running', 'stalled'])
      .order('started_at', { ascending: false })

    if (error) {
      logger.warn('[Mission Control] Could not fetch build_jobs:', error.message)
    } else if (buildJobs && buildJobs.length > 0) {
      // Fetch orchestrator messages for all active build jobs in parallel
      const messagePromises = buildJobs.map(row =>
        supabase
          .from('orchestrator_messages')
          .select('id, direction, message, status, created_at')
          .eq('course_code', row.course_code)
          .order('created_at', { ascending: false })
          .limit(10)
          .then(({ data: msgs, error: msgErr }) => {
            if (msgErr) logger.warn(`[Mission Control] Could not fetch orchestrator_messages for ${row.course_code}:`, msgErr.message)
            return { courseCode: row.course_code, messages: (msgs || []).reverse() }
          })
          .catch(err => {
            logger.warn(`[Mission Control] orchestrator_messages query failed for ${row.course_code}:`, err.message)
            return { courseCode: row.course_code, messages: [] }
          })
      )
      const allMessages = await Promise.all(messagePromises)
      const messagesByCourse = Object.fromEntries(allMessages.map(m => [m.courseCode, m.messages]))

      for (const row of buildJobs) {
        const totalSeeds = row.total_seeds || 300
        const seedsDecomposed = row.seeds_completed || 0  // Pass 2: seeds with LEGOs

        // Query Pass 1 progress: count seeds with target_text (translated)
        let seedsTranslated = 0
        try {
          const { count, error: countError } = await supabase
            .from('course_seeds')
            .select('*', { count: 'exact', head: true })
            .eq('course_code', row.course_code)
            .not('target_text', 'is', null)
            .neq('target_text', '')
            .not('known_text', 'is', null)
            .neq('known_text', '')

          if (!countError && count !== null) {
            seedsTranslated = count
          }
        } catch (err) {
          logger.warn(`[Mission Control] Could not count translated seeds for ${row.course_code}:`, err.message)
        }

        // Determine current pass and appropriate progress to show
        const currentPass = row.pass || (seedsTranslated < totalSeeds ? 1 : 2)
        const currentProgress = currentPass === 1 ? seedsTranslated : seedsDecomposed
        const percentage = Math.round((currentProgress / totalSeeds) * 100)

        jobs.push({
          id: `${row.course_code}-build`,
          courseCode: row.course_code,
          service: 'course-builder',
          type: 'build',
          status: row.status,
          startedAt: row.started_at,
          canStop: row.status === 'running',
          machine: row.machine_name || null,
          progress: {
            current: currentProgress,
            total: totalSeeds,
            percentage,
            // Include both pass metrics for detailed display
            seedsTranslated,      // Pass 1: seeds with target_text
            seedsDecomposed,      // Pass 2: seeds with LEGOs
            currentPass
          },
          metadata: {
            pass: currentPass,
            currentSeed: row.current_seed,
            requestedBy: row.requested_by,
            lastHeartbeat: row.last_heartbeat,
            errorMessage: row.error_message
          },
          activityLog: row.metadata?.activity_log || [],
          lastProgressAt: row.last_progress_at,
          chatMessages: messagesByCourse[row.course_code] || []
        })
      }
    }

    // Also check for active audio generation jobs from Phase 8
    try {
      const audioStatusResponse = await proxyToPhase8('GET', '/status')
      if (audioStatusResponse.status === 200 && audioStatusResponse.data?.active) {
        const audio = audioStatusResponse.data
        const current = audio.current || 0
        const total = audio.total || 1
        const percentage = total > 0 ? Math.round((current / total) * 100) : 0

        jobs.push({
          id: `${audio.courseCode || 'unknown'}-audio`,
          courseCode: audio.courseCode || 'unknown',
          service: 'phase8-audio',
          type: 'audio',
          status: 'running',
          startedAt: audio.startedAt || null,
          canStop: true,
          progress: {
            current,
            total,
            percentage,
            success: audio.success || 0,
            failed: audio.failed || 0
          },
          metadata: {
            operation: audio.operation || 'generate',
            role: audio.role || null,
            lastItem: audio.lastItem || null
          }
        })
      }
    } catch (audioErr) {
      // Phase 8 not running or no active job - that's fine
      logger.debug('[Mission Control] No active audio job (Phase 8 not running or idle)')
    }
  } catch (err) {
    logger.error('[Mission Control] Error fetching jobs:', err.message)
  }

  res.json({
    jobs,
    services: {},
    timestamp: new Date().toISOString()
  })
})

/**
 * POST /api/mission-control/jobs/:jobId/stop
 * Stop a job - proxies to course-builder for build jobs, Phase 8 for audio jobs
 */
app.post('/api/mission-control/jobs/:jobId/stop', requireDashboardUserOrLoopback, async (req, res) => {
  const { jobId } = req.params

  // Parse job ID: {courseCode}-{type}
  const match = jobId.match(/^(.+)-(build|audio)$/)
  if (!match) {
    return res.status(400).json({ success: false, error: 'Invalid job ID format' })
  }

  const [, courseCode, jobType] = match

  if (jobType === 'build') {
    // Proxy to course-builder
    try {
      // Say who stopped it (job #482): the build row and the page show "Stopped by …".
      const u = req.dashboardUser || null
      const by = (u && (u.email || u.name || u.display_name)) || req.get('x-agent-id') || null
      const response = await fetch(`${COURSE_BUILDER_URL}/api/build/stop/${courseCode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(by ? { 'x-stopped-by': String(by) } : {}) }
      })
      const data = await response.json()
      return res.json({ success: data.ok, ...data })
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message })
    }
  }

  if (jobType === 'audio') {
    // Proxy to Phase 8 audio generator cancel endpoint
    try {
      const response = await proxyToPhase8('POST', '/cancel')
      return res.json({ success: response.data?.success || true, ...response.data })
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message })
    }
  }

  res.status(400).json({ success: false, error: `Unknown job type: ${jobType}` })
})

/**
 * POST /api/mission-control/jobs/:jobId/resume
 * Resume a stalled job - spawns a new agent to continue the build
 */
app.post('/api/mission-control/jobs/:jobId/resume', requireDashboardUserOrLoopback, async (req, res) => {
  const { jobId } = req.params
  const { terminal = 'iTerm2' } = req.body || {}

  // Parse job ID: {courseCode}-{type}
  const match = jobId.match(/^(.+)-(build|audio)$/)
  if (!match) {
    return res.status(400).json({ success: false, error: 'Invalid job ID format' })
  }

  const [, courseCode, jobType] = match

  if (jobType === 'build') {
    // Proxy to course-builder's start endpoint (handles existing stalled jobs)
    try {
      const response = await fetch(`${COURSE_BUILDER_URL}/api/build/start/${courseCode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ terminal, targetSeeds: 260 })
      })
      const data = await response.json()
      return res.json({ success: data.ok, ...data })
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message })
    }
  }

  res.status(400).json({ success: false, error: `Resume not supported for job type: ${jobType}` })
})

/**
 * POST /api/mission-control/jobs/:jobId/clear
 * Clear/dismiss a stalled job from the active jobs list
 */
app.post('/api/mission-control/jobs/:jobId/clear', requireDashboardUserOrLoopback, async (req, res) => {
  const { jobId } = req.params

  // Parse job ID: {courseCode}-{type}
  const match = jobId.match(/^(.+)-(build|audio)$/)
  if (!match) {
    return res.status(400).json({ success: false, error: 'Invalid job ID format' })
  }

  const [, courseCode, jobType] = match

  if (jobType === 'build') {
    // Mark the stalled job as 'cleared' in the database
    const supabase = supabaseClient.getClient()
    try {
      const { data: job, error: findError } = await supabase
        .from('build_jobs')
        .select('id, status')
        .eq('course_code', courseCode)
        .eq('status', 'stalled')
        .order('started_at', { ascending: false })
        .limit(1)
        .single()

      if (findError || !job) {
        return res.status(404).json({ success: false, error: 'No stalled job found for this course' })
      }

      const { error: updateError } = await supabase
        .from('build_jobs')
        .update({
          status: 'stopped',
          stop_requested: true
        })
        .eq('id', job.id)

      if (updateError) {
        return res.status(500).json({ success: false, error: updateError.message })
      }

      logger.info(`[Mission Control] Cleared stalled job ${job.id} for ${courseCode}`)
      return res.json({ success: true, jobId: job.id, message: 'Job cleared' })
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message })
    }
  }

  res.status(400).json({ success: false, error: `Clear not supported for job type: ${jobType}` })
})

// PM2 service management routes - keep proxying to orchestrator for now
// These are admin-only and rarely used; can be migrated later
app.get('/api/services', requireAdminOrLoopback, proxyOrchestrator)
app.post('/api/services/:name/restart', requireAdminOrLoopback, proxyOrchestrator)
app.get('/api/services/:name/logs', requireAdminOrLoopback, proxyOrchestrator)
app.post('/api/deploy', requireAdminOrLoopback, proxyOrchestrator)
// Repair fallback — only offered after a deploy has failed on the target machine
app.post('/api/deploy/repair', requireAdminOrLoopback, proxyOrchestrator)
app.get('/api/deploy/history', requireAdminOrLoopback, proxyOrchestrator)

// Get content stats for all courses (seeds, legos, baskets counts)
// Used by dashboard course listings to show real counts
// Database-only: no local JSON fallback (remote users can't access local files)
app.get('/api/production/course-stats', async (req, res) => {
  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const stats = await supabaseClient.getAllCourseContentStats()
    logger.info(`Returning content stats for ${Object.keys(stats).length} courses from database`)

    res.json({
      success: true,
      stats
    })
  } catch (err) {
    serverError(res, 'Failed to get course content stats:', err)
  }
})

// Get content stats for a single course
// Used by Course Editor to show accurate counts matching Production Suite list
app.get('/api/production/:courseCode/stats', async (req, res) => {
  const { courseCode } = req.params
  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const stats = await supabaseClient.getCourseContentStats(courseCode)
    logger.info(`Returning content stats for ${courseCode}: ${JSON.stringify(stats)}`)

    res.json({
      success: true,
      courseCode,
      stats
    })
  } catch (err) {
    serverError(res, `Failed to get stats for ${courseCode}:`, err)
  }
})

// Get course info including status
// Used by Production Suite to display course status and allow status changes
app.get('/api/production/:courseCode/info', async (req, res) => {
  const { courseCode } = req.params
  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Fetch course and stats in parallel
    const [course, stats] = await Promise.all([
      supabaseClient.getCourse(courseCode),
      supabaseClient.getCourseContentStats(courseCode)
    ])

    if (!course) {
      return res.status(404).json({ error: `Course ${courseCode} not found` })
    }

    logger.info(`Returning info for ${courseCode}: status=${course.status}, completedSeeds=${stats.completedSeeds}`)

    // Extract learnings from quality_rules for easy frontend access
    const learnings = course.quality_rules?.learnings || []

    res.json({
      success: true,
      course: {
        code: course.course_code,
        displayName: course.display_name,
        knownLang: course.known_lang,
        targetLang: course.target_lang,
        status: course.status,
        courseType: course.course_type,
        creatorEmail: course.creator_email,
        createdAt: course.created_at,
        updatedAt: course.updated_at,
        seed_count: course.seed_count,  // Release target for decomposition
        // Include stats so frontend doesn't need separate Supabase queries
        stats: {
          seeds: stats.seeds,
          completedSeeds: stats.completedSeeds,
          legos: stats.legos,
          phrases: stats.phrases,
          audio: stats.audio
        },
        // Language-pair learnings from QA and course building
        learnings: learnings,
        learningsCount: learnings.length,
        // Pricing tier
        pricingTier: course.pricing_tier || 'premium',
        isCommunity: course.is_community || false
      }
    })
  } catch (err) {
    serverError(res, `Failed to get info for ${courseCode}:`, err)
  }
})

// Update course status
// Used by Production Suite to mark courses as draft, beta, or released
// UI sends: testing, beta, live → mapped to DB: draft, beta, released
app.post('/api/production/:courseCode/status', async (req, res) => {
  const { courseCode } = req.params
  const { status: uiStatus } = req.body

  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    if (!uiStatus) {
      return res.status(400).json({ error: 'Status is required' })
    }

    // Map UI status to database status
    // UI uses: testing, beta, live (user-friendly)
    // DB uses: draft, beta, released (canonical)
    const statusMap = {
      'testing': 'draft',
      'beta': 'beta',
      'live': 'released',
      // Also accept DB values directly for backwards compatibility
      'draft': 'draft',
      'released': 'released'
    }

    const dbStatus = statusMap[uiStatus]
    if (!dbStatus) {
      return res.status(400).json({
        error: `Invalid status: ${uiStatus}. Must be one of: testing, beta, live`
      })
    }

    // Map to new_app_status for learning app
    // Constraint: ('not_available', 'draft', 'beta', 'live')
    const appStatusMap = {
      'draft': 'draft',
      'beta': 'beta',
      'released': 'live'
    }
    const newAppStatus = appStatusMap[dbStatus]

    // NO APPROVAL GATE HERE ANY MORE. A manual play-through gate stood at this
    // point from 2026-08-05 until 2026-09-07 and was never once satisfied: zero
    // rows were ever written to course_round_signoffs or audio_clip_signoffs, no
    // course ever reached gate_status='passed', and the only six promotions it
    // saw went through on Tom's own overrides. Tom's ruling, 2026-09-07:
    // "let us just remove this - something that has not been used, ever, is
    // clearly not valuable enough". Gate, tables, views and UI all deleted.
    //
    // What still stands between a draft and a learner is the CHECK constraint
    // courses_learner_status_never_ahead_of_internal (ops/sql/20260907-...sql):
    // new_app_status may sit at or below courses.status, never above it. That
    // is enforced in the database, so it holds for a hand-written UPDATE too —
    // which is how four draft courses were served as beta for a month while
    // this endpoint's gate, standing right here, never saw the write.
    //
    // ONE AUTOMATIC CONTENT GATE DOES STAND HERE, and it is not the manual gate
    // above come back: it reads the course and needs nobody to sign anything.
    // Tom, 2026-09-30: a debut LEGO (is_new=true) NEEDS practice phrases, and a
    // course cannot be released while one lacks them. Moving to beta or live is
    // refused (409) while any debut has no real practice phrase — BUILD or USE
    // counts, the bare LEGO never does (Tom 11:14Z, job #910) — services/shared/debut-practice.cjs holds the rule and
    // its reasons. Demotion is never gated.
    const gate = await releaseGate(supabaseClient.getClient(), courseCode, dbStatus)
    if (!gate.allowed) {
      logger.warn(`Refused ${courseCode} → ${dbStatus}: ${gate.blocking.length} debut LEGO(s) without practice`)
      return res.status(409).json({
        error: `${courseCode} cannot move to ${uiStatus}: ${gate.blocking.length} debut LEGO(s) have no practice phrase (no BUILD or USE beyond the bare LEGO). Every is_new LEGO needs phrases when it is introduced.`,
        code: 'DEBUT_WITHOUT_PRACTICE',
        blocking: gate.blocking.slice(0, 50).map(describeBlocking),
        blocking_total: gate.blocking.length,
        fix: `node tools/check-debut-practice.cjs ${courseCode} lists them; node tools/course-optimization/regenerate-debut-practice.cjs ${courseCode} writes them through phrase v3.`,
      })
    }
    if (gate.exempted && gate.exempted.length) {
      logger.warn(`Release of ${courseCode} → ${dbStatus} lifts ${gate.exempted.length} named debut exemption(s) (debut-practice-exemptions.json): ${gate.exempted.join(', ')}`)
    }
    const updatedCourse = await supabaseClient.updateCourseStatus(courseCode, dbStatus, newAppStatus)
    logger.info(`Updated ${courseCode} status to ${dbStatus} (new_app_status: ${newAppStatus})`)

    // Emit WebSocket event for real-time UI updates
    io.emit('course:statusChanged', {
      courseCode,
      status: dbStatus,
      updatedAt: updatedCourse.updated_at
    })

    res.json({
      success: true,
      course: {
        code: updatedCourse.course_code,
        status: updatedCourse.status,
        updatedAt: updatedCourse.updated_at
      },
      exempted: gate.exempted || [],
    })
  } catch (err) {
    logger.error(`Failed to update status for ${courseCode}:`, err)
    res.status(500).json({ error: err.message })
  }
})

// Rename a course's learner-facing display_name (job #821: Welsh v2 goes live as "North/South Welsh for
// English Speakers", not its sandbox name). Admin or loopback only, and compare-and-set: the caller names
// the current display_name in expectFrom, so a stale or mistaken call changes nothing (409).
app.post('/api/production/:courseCode/display-name', requireAdminOrLoopback, async (req, res) => {
  const { courseCode } = req.params
  const { displayName, expectFrom } = req.body || {}
  try {
    if (!supabaseClient.isInitialized()) return res.status(503).json({ error: 'Supabase not initialized' })
    const name = typeof displayName === 'string' ? displayName.trim() : ''
    if (!name || name.length > 120) return res.status(400).json({ error: 'displayName (1-120 chars) is required' })
    if (typeof expectFrom !== 'string') return res.status(400).json({ error: 'expectFrom (the current display_name) is required' })
    const { data, error: dbError } = await supabaseClient.getClient()
      .from('courses')
      .update({ display_name: name })
      .eq('course_code', courseCode)
      .eq('display_name', expectFrom)
      .select('course_code, display_name, updated_at')
    if (dbError) throw dbError
    if (!data || !data.length) return res.status(409).json({ error: `${courseCode} not renamed: no course with display_name ${JSON.stringify(expectFrom)}` })
    logger.info(`Renamed ${courseCode}: ${JSON.stringify(expectFrom)} → ${JSON.stringify(name)} (by ${req.get('x-agent-id') || 'unknown'})`)
    res.json({ success: true, course: { code: data[0].course_code, displayName: data[0].display_name, updatedAt: data[0].updated_at } })
  } catch (err) {
    logger.error(`Failed to rename ${courseCode}:`, err)
    res.status(500).json({ error: err.message })
  }
})

// Update course pricing tier
// Used by Production Overview to mark courses as free, premium, or community
app.post('/api/production/:courseCode/pricing-tier', async (req, res) => {
  const { courseCode } = req.params
  const { pricingTier } = req.body

  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const validTiers = ['free', 'premium', 'community']
    if (!pricingTier || !validTiers.includes(pricingTier)) {
      return res.status(400).json({
        error: `Invalid pricing tier: ${pricingTier}. Must be one of: ${validTiers.join(', ')}`
      })
    }

    const { data, error: dbError } = await supabaseClient.getClient()
      .from('courses')
      .update({
        pricing_tier: pricingTier,
        is_community: pricingTier === 'community'
      })
      .eq('course_code', courseCode)
      .select('course_code, pricing_tier, is_community, updated_at')
      .single()

    if (dbError) throw dbError

    logger.info(`Updated ${courseCode} pricing_tier to ${pricingTier}`)

    io.emit('course:pricingTierChanged', {
      courseCode,
      pricingTier: data.pricing_tier,
      isCommunity: data.is_community,
      updatedAt: data.updated_at
    })

    res.json({
      success: true,
      course: {
        code: data.course_code,
        pricingTier: data.pricing_tier,
        isCommunity: data.is_community,
        updatedAt: data.updated_at
      }
    })
  } catch (err) {
    logger.error(`Failed to update pricing tier for ${courseCode}:`, err)
    res.status(500).json({ error: err.message })
  }
})

// Get introductions for a course
// Used by Course Editor INTRODUCTIONS tab to display lego presentations
app.get('/api/production/:courseCode/introductions', async (req, res) => {
  const { courseCode } = req.params
  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const introductions = await supabaseClient.getIntroductionsByCourse(courseCode)
    logger.info(`Returning ${introductions.count} introductions for ${courseCode}`)

    res.json({
      success: true,
      ...introductions
    })
  } catch (err) {
    serverError(res, `Failed to get introductions for ${courseCode}:`, err)
  }
})

// Get the presentation (intro) text + audio for a single LEGO.
// Reads the AUTHORITATIVE store (course_audio.text, role='presentation') — the same
// text the audio path generates from — so the Script Viewer edit affordance shows
// exactly what was/will-be spoken (not the orphaned S3 introductions.json).
// GET /api/production/:courseCode/presentation/:legoId
app.get('/api/production/:courseCode/presentation/:legoId', async (req, res) => {
  const { courseCode, legoId } = req.params
  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }
    const db = supabaseClient.getClient()
    // The clip the LEGO links to (a re-render leaves the old row keyed to the same LEGO) — job #978.
    const data = await require('./shared/presentation-read.cjs').loadPresentationClip(db, courseCode, legoId)

    // No row yet — most LEGOs on a course that has never had its intros authored.
    // Hand back the line this LEGO WOULD get, rendered off its OWN course's
    // template, flagged is_suggested so the editor can say it isn't stored yet.
    // Anything less leaves the edit box blank, and a blank box was read as
    // content once already (Deborah, 2026-08-12: the placeholder's Chinese
    // example looked like eus_for_eng's stored narration).
    let suggested = null
    if (!data) {
      try {
        const { data: course } = await db
          .from('courses')
          .select('known_lang, target_lang')
          .eq('course_code', courseCode)
          .maybeSingle()
        const seedNumber = parseInt(legoId.slice(1, 5), 10)
        const legoIndex = parseInt(legoId.slice(6, 8), 10)
        const { data: lego } = await db
          .from('course_legos')
          .select('known_text')
          .eq('course_code', courseCode)
          .eq('seed_number', seedNumber)
          .eq('lego_index', legoIndex)
          .maybeSingle()
        if (course && lego?.known_text) {
          suggested = await presentationAuthor.defaultIntroText(db, {
            knownLang: course.known_lang,
            targetLang: course.target_lang,
            knownText: lego.known_text
          })
        }
      } catch (draftErr) {
        // A missing template is not a reason to fail the read — fall back to blank.
        logger.warn(`No suggested narration for ${courseCode}/${legoId}: ${draftErr.message}`)
      }
    }

    // A human-authored line (Kai, 2026-09-21, job #506) shows its OWN words —
    // the mark is the source of truth, whatever a stale row or the template says.
    let humanAuthoredMark = null
    try {
      humanAuthoredMark = await humanAuthoredPresentations.loadMark(db, courseCode, legoId)
    } catch (markErr) {
      logger.warn(`human-authored mark unreadable for ${courseCode}/${legoId}: ${markErr.message}`)
    }

    // THE SOFT GUARD (Kai, 2026-11-11, job #247·AH): what in this line is
    // hand-authored wording — its "as in" example, a line no template makes, a
    // soft mark — so an agent about to rewrite this intro can see it first.
    let authorship = null
    if (!humanAuthoredMark && data?.text) {
      try {
        const { data: courseRow } = await db.from('courses').select('course_code, known_lang, target_lang').eq('course_code', courseCode).maybeSingle()
        if (courseRow) {
          const ctx = await introAuthorship.loadIntroContext(db, courseRow)
          const softMark = ctx.softMarks.get(legoId) || null
          const sig = introAuthorship.authorshipSignals(data.text, { compiled: ctx.compiled, mark: softMark })
          authorship = {
            as_in: sig.asIn, free_form: sig.freeForm, hand_authored: sig.handAuthored,
            soft_mark: softMark ? { author: softMark.author, authored_on: softMark.authored_on, source: softMark.source, text: softMark.text } : null,
          }
        }
      } catch (sigErr) {
        logger.warn(`intro authorship unreadable for ${courseCode}/${legoId}: ${sigErr.message}`)
      }
    }

    const isPending = !data?.s3_key || data.s3_key.startsWith('pending/')
    res.json({
      success: true,
      lego_id: legoId,
      exists: !!data,
      text: humanAuthoredMark ? humanAuthoredMark.text : (data?.text || suggested),
      is_suggested: !humanAuthoredMark && !data && !!suggested,
      human_authored: humanAuthoredMark
        ? { author: humanAuthoredMark.author, authored_on: humanAuthoredMark.authored_on, source: humanAuthoredMark.source, reconciled_at: humanAuthoredMark.reconciled_at, decisions: humanAuthoredMark.decisions }
        : null,
      authorship,
      audio_id: data?.id || null,
      voice_id: data?.voice_id || null,
      origin: data?.origin || null,
      spliced_from: data?.spliced_from || null,
      duration_ms: data?.duration_ms || null,
      hasAudio: !!data && !isPending
    })
  } catch (err) {
    serverError(res, `Failed to get presentation for ${courseCode}/${legoId}:`, err)
  }
})

// ─── Intro authorship marks, any course (Kai, 2026-11-11, job #247·AH) ──────────
// Until this route, the only thing that ever marked an intro as human-written was a
// tool hard-wired to two German lines (tools/course-optimization/
// mark-human-authored-presentations.cjs). These two routes make the mark general.
// A SOFT mark (the default) only makes rebuilds warn and suggest; a HARD mark is
// Kai's 2026-09-21 guard and has to be asked for by name. Both need the soft-guard
// column (database/changes/20261111_human_authored_presentations_soft_guard.sql)
// for a soft write; until it is applied the answer names that file.
function markerIdentity(req) {
  const u = req.dashboardUser || null
  return (u && (u.email || u.name || u.display_name)) || req.get('x-agent-id') || req.get('x-service-name') || null
}

// POST /api/production/:courseCode/presentation/:legoId/authorship
// Body: { author, guard?: 'soft'|'hard' (default soft), text? (default: the clip the
// LEGO links to), why?, authored_on? }. Header x-agent-id (or a dashboard session).
app.post('/api/production/:courseCode/presentation/:legoId/authorship', async (req, res) => {
  const { courseCode, legoId } = req.params
  const by = markerIdentity(req)
  if (!by) return res.status(401).json({ error: 'say who you are (x-agent-id, or a dashboard session) — a mark records who placed it', code: 'EDITOR_IDENTITY_REQUIRED' })
  const { author, guard = 'soft', why = null, authored_on: authoredOn = null } = req.body || {}
  if (!author) return res.status(400).json({ error: 'author is required — who wrote the words (write "unattributed" if nobody recorded it; never guess)' })
  try {
    const db = supabaseClient.getClient()
    const { data: lego, error: legoErr } = await db.from('course_legos').select('lego_id, seed_number, known_text, target_text')
      .eq('course_code', courseCode).eq('lego_id', legoId).maybeSingle()
    if (legoErr) throw legoErr
    if (!lego) return res.status(404).json({ error: `no LEGO ${courseCode}/${legoId}` })
    let text = (req.body && typeof req.body.text === 'string' && req.body.text.trim()) || null
    if (!text) {
      const clip = await require('./shared/presentation-read.cjs').loadPresentationClip(db, courseCode, legoId)
      text = clip?.text || null
    }
    if (!text) return res.status(400).json({ error: `${legoId} has no intro to mark and no text was given` })
    const mark = await humanAuthoredPresentations.markHumanAuthored(db, {
      courseCode, legoId, text, author, authoredOn, guard, lego, by,
      source: `marked via /presentation/:legoId/authorship by ${by}`, why,
    })
    res.json({ success: true, lego_id: legoId, guard: humanAuthoredPresentations.markGuard(mark), author: mark.author, text: mark.text })
  } catch (err) {
    const soft = /SOFT|guard|already carries a HARD/.test(err.message)
    res.status(soft ? 409 : 500).json({ error: err.message })
  }
})

// POST /api/production/:courseCode/intro-authorship/backfill
// Body: { apply?: false }. Every LEGO whose linked intro carries an "as in" example and
// has no mark yet gets a SOFT mark of those words — author "unattributed" (who wrote a
// pre-existing line was never recorded, and is never inferred: Tom, 2026-09-01). Dry run
// by default: the count and a sample, nothing written. No TTS, no course_audio write.
app.post('/api/production/:courseCode/intro-authorship/backfill', async (req, res) => {
  const { courseCode } = req.params
  const apply = req.body && req.body.apply === true
  const by = markerIdentity(req)
  if (apply && !by) return res.status(401).json({ error: 'say who you are (x-agent-id, or a dashboard session) before writing marks', code: 'EDITOR_IDENTITY_REQUIRED' })
  try {
    const db = supabaseClient.getClient()
    const { data: courseRow } = await db.from('courses').select('course_code, known_lang, target_lang').eq('course_code', courseCode).maybeSingle()
    if (!courseRow) return res.status(404).json({ error: `no course ${courseCode}` })
    const ctx = await introAuthorship.loadIntroContext(db, courseRow)
    const existing = await humanAuthoredPresentations.loadMarks(db, courseCode, null, { soft: 'both' })
    const legos = await readAllPages(() => db.from('course_legos')
      .select('lego_id, seed_number, known_text, target_text, presentation_audio_id')
      .eq('course_code', courseCode).not('presentation_audio_id', 'is', null), { orderCol: 'lego_id' })
    const clipById = new Map()
    const ids = [...new Set(legos.map(l => l.presentation_audio_id))]
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await db.from('course_audio').select('id, text').in('id', ids.slice(i, i + 200))
      if (error) throw error
      for (const c of data || []) clipById.set(String(c.id), c)
    }
    const candidates = []
    let alreadyMarked = 0
    for (const l of legos) {
      const clip = clipById.get(String(l.presentation_audio_id))
      if (!clip || !clip.text) continue
      const asIn = introAuthorship.parseAsIn(clip.text, ctx.compiled)
      if (!asIn) continue
      if (existing.has(l.lego_id)) { alreadyMarked++; continue }
      candidates.push({ lego: l, clip, asIn })
    }
    const out = { success: true, courseCode, dryRun: !apply, legos_with_intro: legos.length, as_in_intros: candidates.length + alreadyMarked, already_marked: alreadyMarked, to_mark: candidates.length, problems: ctx.problems,
      sample: candidates.slice(0, 20).map(c => ({ lego_id: c.lego.lego_id, text: introAuthorship.stripMarkup(c.clip.text), example: c.asIn })) }
    if (!apply) return res.json(out)
    let marked = 0
    const failed = []
    for (const c of candidates) {
      try {
        await humanAuthoredPresentations.markHumanAuthored(db, {
          courseCode, legoId: c.lego.lego_id, text: c.clip.text, author: 'unattributed', guard: 'soft', lego: c.lego, by, mirror: false,
          source: `as-in backfill (job #247·AH): the linked intro clip ${c.clip.id} carried an "as in" example; who wrote it was not recorded`,
          why: 'soft mark so a rebuild warns before replacing this as-in wording',
        })
        marked++
      } catch (e) {
        failed.push({ lego_id: c.lego.lego_id, error: e.message })
        if (failed.length === 1 && /guard/.test(e.message)) break  // the soft-guard column is not there: every write would fail the same way
      }
    }
    res.json({ ...out, marked, failed: failed.slice(0, 20), failed_count: failed.length })
  } catch (err) {
    serverError(res, `intro-authorship backfill failed for ${courseCode}:`, err)
  }
})

// Get course manifest
// Priority: 1) Database (if course structure exists), 2) S3 static file, 3) Stub
app.get('/api/production/:courseCode/manifest', async (req, res) => {
  try {
    const { courseCode } = req.params
    const source = req.query.source // 'db', 's3', or auto (default)

    // Option 1: Try database-first generation (new architecture) with caching
    if (source !== 's3' && supabaseClient.isInitialized()) {
      try {
        const manifest = await getCachedManifest(courseCode)
        if (manifest && manifest.slices?.[0]?.seeds?.length > 0) {
          return res.json({
            ...manifest,
            _source: 'database'
          })
        }
      } catch (dbError) {
        // Course not in database yet, fall through to S3
        logger.debug(`Database manifest generation failed for ${courseCode}: ${dbError.message}`)
      }
    }

    // Option 2: Try S3 static manifest (legacy)
    if (source !== 'db') {
      const manifest = await s3Service.getCourseManifest(courseCode)
      if (manifest) {
        logger.info(`Manifest for ${courseCode} loaded from S3`)
        return res.json({
          ...manifest,
          _source: 's3'
        })
      }
    }

    // Option 3: Return stub if course exists but manifest not ready
    const basketsPath = path.join(VFS_ROOT, courseCode, 'lego_baskets.json')
    if (await fs.pathExists(basketsPath)) {
      const baskets = await fs.readJson(basketsPath)
      const basketCount = Object.keys(baskets.baskets || baskets || {}).length
      return res.json({
        _stub: true,
        _source: 'stub',
        _message: 'Manifest not yet compiled. Import course to database or run audio generation.',
        courseCode,
        status: 'pre-audio',
        basketCount,
        seeds: [],
        audio: {},
        version: 'stub'
      })
    }

    return res.status(404).json({ error: 'Course not found' })
  } catch (error) {
    serverError(res, 'Error fetching manifest:', error)
  }
})

// Generate manifest from database (explicit trigger - bypasses and refreshes cache)
app.post('/api/production/:courseCode/manifest/generate', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Invalidate cache to force fresh generation
    invalidateManifestCache(courseCode)

    logger.info(`Generating fresh manifest for ${courseCode} from database...`)
    const startTime = Date.now()
    const manifest = await manifestGenerator.generateManifest(courseCode)
    const elapsed = Date.now() - startTime

    // Cache the fresh manifest
    manifestCache.set(courseCode, { manifest, timestamp: Date.now() })
    logger.info(`Manifest generated in ${elapsed}ms, cached for future requests`)

    // Validate it
    const validation = await manifestGenerator.validateManifest(manifest)

    res.json({
      success: true,
      manifest,
      validation,
      generationTimeMs: elapsed,
      stats: {
        seeds: manifest.slices?.[0]?.seeds?.length || 0,
        samples: Object.keys(manifest.slices?.[0]?.samples || {}).length
      }
    })
  } catch (error) {
    serverError(res, 'Error generating manifest:', error)
  }
})

// Validate manifest audio coverage
app.get('/api/production/:courseCode/manifest/validate', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const manifest = await getCachedManifest(courseCode)
    const validation = await manifestGenerator.validateManifest(manifest)

    res.json(validation)
  } catch (error) {
    serverError(res, 'Error validating manifest:', error)
  }
})

// =============================================================================
// LEGACY MANIFEST EXPORT WITH COMBINED AUDIO
// =============================================================================

// Track active legacy audio jobs
const legacyAudioJobs = new Map()

// Export legacy manifest (for old learning app)
// Query params:
//   withAudio=true  - Start background job to generate combined presentation audio
app.get('/api/production/:courseCode/export-legacy', async (req, res) => {
  try {
    const { courseCode } = req.params
    const withAudio = req.query.withAudio === 'true'

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Import the legacy manifest generator
    const { generateLegacyManifest, validateManifest } = require('./phases/generate-legacy-manifest.cjs')

    logger.info(`Generating legacy manifest for ${courseCode}${withAudio ? ' (with audio)' : ''}`)

    // Generate manifest (always without audio for immediate response)
    // The manifest already has placeholder presentation UUIDs
    const manifest = await generateLegacyManifest(courseCode, { withAudio: false })

    // Validate the manifest for critical issues
    const validation = validateManifest(manifest)
    if (!validation.valid) {
      logger.warn(`Legacy manifest validation issues for ${courseCode}: ${validation.summary}`)
    }

    // Generate filename with date
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const filename = `${manifest.id}_legacy_${date}.json`

    // Count intro items for audio generation
    let introCount = 0
    for (const seed of manifest.slices[0].seeds) {
      introCount += (seed.introduction_items || []).length
    }

    // Start background audio generation if requested
    let audioJobId = null
    if (withAudio && introCount > 0) {
      audioJobId = `legacy-audio-${courseCode}-${Date.now()}`
      startLegacyAudioGeneration(courseCode, audioJobId, manifest)
    }

    res.json({
      success: true,
      manifest,
      filename,
      stats: {
        seeds: manifest.slices[0].seeds.length,
        orderedEncouragements: manifest.slices[0].orderedEncouragements.length,
        pooledEncouragements: manifest.slices[0].pooledEncouragements.length
      },
      validation: {
        valid: validation.valid,
        summary: validation.summary,
        invalidUUIDs: validation.issues.invalidUUIDs.length,
        emptyStrings: validation.issues.emptyStrings.length,
        // Include first few details for display
        invalidUUIDDetails: validation.issues.invalidUUIDs.slice(0, 5),
        emptyStringDetails: validation.issues.emptyStrings.slice(0, 5)
      },
      audioJobId
    })
  } catch (error) {
    serverError(res, 'Error generating legacy manifest:', error)
  }
})

// Start background audio generation for legacy manifest
async function startLegacyAudioGeneration(courseCode, jobId, manifest) {
  // Import the combined presentations generator
  const { generateCombinedPresentations } = require('./phases/generate-legacy-manifest.cjs')

  // Query database to get lego info with original lego_id
  // We need this because the manifest only has generated UUIDs, not the S0001L01 format
  const client = supabaseClient.getClient()
  if (!client) {
    logger.error(`[LegacyAudio] Supabase not initialized`)
    return
  }

  // Get all new LEGOs with their lego_id
  const { data: dbLegos } = await client
    .from('course_legos')
    .select('lego_id, seed_number, lego_index, known_text, target_text, is_new')
    .eq('course_code', courseCode)
    .eq('is_new', true)
    .order('seed_number')
    .order('lego_index')

  if (!dbLegos || dbLegos.length === 0) {
    logger.info(`[LegacyAudio] No new LEGOs found for ${courseCode}`)
    return
  }

  // Build intro items directly from database LEGOs (not manifest)
  // This ensures we have the correct lego_id format for presentation lookup
  const introItems = dbLegos.map(lego => ({
    legoId: lego.lego_id,  // Original format: S0001L01
    knownText: lego.known_text,
    targetText: lego.target_text,
    // Presentation text isn't needed for lookup since we use lego_id
    presentation: `The ... for — '${lego.known_text}' — is: ... '${lego.target_text}' ... '${lego.target_text}'`
  }))

  logger.info(`[LegacyAudio] Built ${introItems.length} intro items from database LEGOs`)

  // Create job record
  legacyAudioJobs.set(jobId, {
    courseCode,
    status: 'running',
    total: introItems.length,
    completed: 0,
    startedAt: Date.now(),
    cancelled: false
  })

  logger.info(`[LegacyAudio] Starting job ${jobId} for ${courseCode}: ${introItems.length} items`)

  // Emit start event
  io.emit('legacyAudio:started', { jobId, courseCode, total: introItems.length })

  try {
    // Load audio data from database
    const client = supabaseClient.getClient()
    const course = await supabaseClient.getCourse(courseCode)
    const targetLang = course.target_lang
    const knownLang = course.known_lang

    // Load audio records
    // PAGED: a bare select stops at PostgREST's 60,000 rows (job #383).
    const dbAudio = await readAllPages(() => client
      .from('course_audio')
      .select('id, text, text_normalized, language, role, duration_ms, lego_id, s3_key')
      .eq('course_code', courseCode))

    // Build lookup maps
    const audioLookup = new Map()
    const presentationByLegoId = new Map()

    if (dbAudio) {
      for (const record of dbAudio) {
        if (record.role === 'presentation' && record.lego_id) {
          presentationByLegoId.set(record.lego_id, record)
        }
        const key = `${record.text_normalized}|${record.language}|${record.role}`
        audioLookup.set(key, record)
      }
    }

    logger.info(`[LegacyAudio] Audio lookup: ${audioLookup.size} by text, ${presentationByLegoId.size} presentations by lego_id`)

    // Generate combined presentations with progress callback
    const job = legacyAudioJobs.get(jobId)

    await generateCombinedPresentations(
      courseCode,
      introItems,
      audioLookup,
      presentationByLegoId,
      targetLang,
      knownLang,
      {
        dryRun: false,
        concurrency: 4,
        onProgress: (completed, total) => {
          const currentJob = legacyAudioJobs.get(jobId)
          if (currentJob) {
            currentJob.completed = completed
            io.emit('legacyAudio:progress', { jobId, completed, total })
          }
        },
        shouldCancel: () => {
          const currentJob = legacyAudioJobs.get(jobId)
          return currentJob?.cancelled === true
        }
      }
    )

    // Check if cancelled
    const finalJob = legacyAudioJobs.get(jobId)
    if (finalJob?.cancelled) {
      finalJob.status = 'cancelled'
      io.emit('legacyAudio:cancelled', { jobId })
      logger.info(`[LegacyAudio] Job ${jobId} cancelled`)
    } else {
      if (finalJob) finalJob.status = 'completed'
      io.emit('legacyAudio:completed', { jobId })
      logger.info(`[LegacyAudio] Job ${jobId} completed`)
    }
  } catch (err) {
    const job = legacyAudioJobs.get(jobId)
    if (job) job.status = 'failed'
    io.emit('legacyAudio:failed', { jobId, error: err.message })
    logger.error(`[LegacyAudio] Job ${jobId} failed:`, err)
  }

  // Clean up job after some time
  setTimeout(() => {
    legacyAudioJobs.delete(jobId)
  }, 5 * 60 * 1000) // Keep for 5 minutes
}

// Cancel legacy audio generation
app.post('/api/production/:courseCode/cancel-legacy-audio', (req, res) => {
  const { courseCode } = req.params

  // Find and cancel active job for this course
  for (const [jobId, job] of legacyAudioJobs) {
    if (job.courseCode === courseCode && job.status === 'running') {
      job.cancelled = true
      logger.info(`[LegacyAudio] Cancellation requested for job ${jobId}`)
      return res.json({ success: true, jobId })
    }
  }

  res.status(404).json({ error: 'No active audio job found for this course' })
})

// The last export's combined-intro result: every intro skipped (which component clip was missing) or
// failed, persisted by export-legacy-with-state so it is readable from any host (cs #695).
app.get('/api/production/:courseCode/combined-intro-result', (req, res) => {
  const f = path.join(__dirname, '../temp/course_export_states', `${req.params.courseCode}_combined_intro_result.json`)
  if (!fs.existsSync(f)) return res.status(404).json({ error: 'No combined-intro result recorded for this course (run step 1 with audio)' })
  res.json(fs.readJsonSync(f))
})

// Get legacy audio job status
app.get('/api/production/:courseCode/legacy-audio-status', (req, res) => {
  const { courseCode } = req.params

  for (const [jobId, job] of legacyAudioJobs) {
    if (job.courseCode === courseCode) {
      return res.json({
        jobId,
        status: job.status,
        total: job.total,
        completed: job.completed,
        startedAt: job.startedAt
      })
    }
  }

  res.json({ status: 'none' })
})

// Get sample flags
app.get('/api/production/:courseCode/flags', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Get flags from Supabase
    const flagsArray = await supabaseClient.getCourseFlags(courseCode)

    // Transform Supabase format to legacy S3 format for backward compatibility
    const flags = {
      courseCode,
      samples: {}
    }

    for (const flag of flagsArray) {
      flags.samples[flag.audio_uuid] = {
        status: flag.status,
        notes: flag.notes,
        flaggedBy: flag.flagged_by,
        updatedAt: flag.flagged_at,
        history: flag.history || []
      }
    }

    res.json(flags)
  } catch (error) {
    serverError(res, 'Error fetching flags:', error)
  }
})

// Update single sample flag
app.post('/api/production/:courseCode/flags/update', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { uuid, status, reason, notes, flaggedBy } = req.body

    if (!uuid || !status) {
      return res.status(400).json({ error: 'uuid and status required' })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Update flag in Supabase (includes automatic history tracking)
    const combinedNotes = reason ? `${reason}${notes ? '\n' + notes : ''}` : notes
    const updated = await supabaseClient.updateSampleFlag(uuid, {
      courseCode,
      status,
      notes: combinedNotes,
      flaggedBy
    })

    // Broadcast update via WebSocket
    io.to(`course:${courseCode}`).emit('sample_updated', {
      courseCode,
      uuid,
      update: {
        status: updated.status,
        notes: updated.notes,
        flaggedBy: updated.flagged_by,
        updatedAt: updated.flagged_at,
        history: updated.history
      }
    })

    res.json({
      success: true,
      sample: {
        status: updated.status,
        notes: updated.notes,
        flaggedBy: updated.flagged_by,
        updatedAt: updated.flagged_at,
        history: updated.history
      }
    })
  } catch (error) {
    serverError(res, 'Error updating flag:', error)
  }
})

// =============================================================================
// AUDIO FLAGS (NEW simple workflow)
// =============================================================================

// Get all audio flags for a course
app.get('/api/production/:courseCode/audio-flags', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const flags = await supabaseClient.getAudioFlags(courseCode)
    const stats = await supabaseClient.getAudioFlagStats(courseCode)

    res.json({ flags, stats })
  } catch (error) {
    serverError(res, 'Error getting audio flags:', error)
  }
})

// Get flagged items with audio context (fast — doesn't load all seeds)
// Returns items ready for FlaggedItemRow display
app.get('/api/production/:courseCode/flagged-items', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    // 1. Get all flagged UUIDs (small table, instant)
    const { data: flags, error: flagsErr } = await supabase
      .from('audio_flags')
      .select('audio_uuid, status, reason, flagged_by, created_at')
      .eq('course_code', courseCode)
      .eq('status', 'flagged')

    if (flagsErr) throw flagsErr
    if (!flags || flags.length === 0) {
      return res.json({ items: [], total: 0 })
    }

    const flagMap = new Map()
    flags.forEach(f => flagMap.set(f.audio_uuid, f))
    const uuids = flags.map(f => f.audio_uuid)

    // 2. Look up those UUIDs in course_audio to get text + role (batch in chunks)
    const audioRows = []
    for (let i = 0; i < uuids.length; i += 200) {
      const chunk = uuids.slice(i, i + 200)
      const { data } = await supabase
        .from('course_audio')
        .select('id, text, role')
        .eq('course_code', courseCode)
        .in('id', chunk)
      if (data) audioRows.push(...data)
    }

    // 3. Look up phrase context directly from course_practice_phrases (NOT practice_cycles view)
    // practice_cycles does 3 expensive LEFT JOINs with regexp_replace — can exhaust DB connections
    const uniqueTargetTexts = [...new Set(audioRows.filter(a => a.role !== 'known').map(a => a.text))]
    const uniqueKnownTexts = [...new Set(audioRows.filter(a => a.role === 'known').map(a => a.text))]

    const phraseRows = []
    // Look up by target_text
    for (let i = 0; i < uniqueTargetTexts.length; i += 200) {
      const chunk = uniqueTargetTexts.slice(i, i + 200)
      const { data } = await supabase
        .from('course_practice_phrases')
        .select('id, seed_number, lego_index, known_text, target_text')
        .eq('course_code', courseCode)
        .in('target_text', chunk)
      if (data) phraseRows.push(...data)
    }
    // Look up by known_text
    for (let i = 0; i < uniqueKnownTexts.length; i += 200) {
      const chunk = uniqueKnownTexts.slice(i, i + 200)
      const { data } = await supabase
        .from('course_practice_phrases')
        .select('id, seed_number, lego_index, known_text, target_text')
        .eq('course_code', courseCode)
        .in('known_text', chunk)
      if (data) phraseRows.push(...data)
    }

    // Build text → phrase context map
    // For each audio row, find which phrase it belongs to by matching text
    const uuidContext = new Map()
    for (const audio of audioRows) {
      if (uuidContext.has(audio.id)) continue
      const phrase = phraseRows.find(p =>
        audio.role === 'known' ? p.known_text === audio.text : p.target_text === audio.text
      )
      if (phrase) {
        const seedId = 'S' + String(phrase.seed_number).padStart(4, '0')
        const legoId = seedId + 'L' + String(phrase.lego_index).padStart(2, '0')
        uuidContext.set(audio.id, {
          seedId,
          legoId,
          phraseId: phrase.id,
          track: audio.role,
          text: audio.text
        })
      }
    }

    // 4. Build response items
    const items = []
    const seen = new Set()
    for (const [uuid, flag] of flagMap) {
      if (seen.has(uuid)) continue
      seen.add(uuid)

      const ctx = uuidContext.get(uuid)
      const audio = audioRows.find(a => a.id === uuid)

      items.push({
        uuid,
        seedId: ctx?.seedId || '?',
        legoId: ctx?.legoId || '?',
        phraseId: ctx?.phraseId || '?',
        track: ctx?.track || audio?.role || '?',
        text: ctx?.text || audio?.text || '?',
        status: flag.status,
        notes: flag.reason,
        flaggedAt: flag.created_at,
        flaggedBy: flag.flagged_by
      })
    }

    logger.info(`[FlaggedItems] ${courseCode}: ${items.length} items returned`)
    res.json({ items, total: items.length })
  } catch (error) {
    serverError(res, 'Error getting flagged items:', error)
  }
})

// Create or update an audio flag
app.post('/api/production/:courseCode/audio-flags', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { audio_uuid, status, reason, flagged_by } = req.body

    if (!audio_uuid) {
      return res.status(400).json({ error: 'audio_uuid required' })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const flag = await supabaseClient.upsertAudioFlag(audio_uuid, courseCode, {
      status: status || 'flagged',
      reason,
      flagged_by: flagged_by || 'qa'
    })

    logger.info(`Audio flagged: ${audio_uuid} in ${courseCode} - ${reason || 'no reason'}`)

    // Broadcast via WebSocket
    io.to(`course:${courseCode}`).emit('audio_flagged', {
      courseCode,
      audio_uuid,
      flag
    })

    res.json({ success: true, flag })
  } catch (error) {
    serverError(res, 'Error creating audio flag:', error)
  }
})

// Resolve an audio flag
app.post('/api/production/:courseCode/audio-flags/:audioUuid/resolve', async (req, res) => {
  try {
    const { courseCode, audioUuid } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const flag = await supabaseClient.resolveAudioFlag(audioUuid, courseCode)

    logger.info(`Audio flag resolved: ${audioUuid} in ${courseCode}`)

    io.to(`course:${courseCode}`).emit('audio_flag_resolved', {
      courseCode,
      audio_uuid: audioUuid,
      flag
    })

    res.json({ success: true, flag })
  } catch (error) {
    serverError(res, 'Error resolving audio flag:', error)
  }
})

// Delete an audio flag
app.delete('/api/production/:courseCode/audio-flags/:audioUuid', async (req, res) => {
  try {
    const { courseCode, audioUuid } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    await supabaseClient.deleteAudioFlag(audioUuid, courseCode)

    logger.info(`Audio flag deleted: ${audioUuid} in ${courseCode}`)

    io.to(`course:${courseCode}`).emit('audio_flag_deleted', {
      courseCode,
      audio_uuid: audioUuid
    })

    res.json({ success: true })
  } catch (error) {
    serverError(res, 'Error deleting audio flag:', error)
  }
})

// Bulk delete audio flags (resolve all at once)
app.post('/api/production/:courseCode/audio-flags/bulk-delete', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { audio_uuids } = req.body

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    if (!audio_uuids || !Array.isArray(audio_uuids) || audio_uuids.length === 0) {
      return res.status(400).json({ error: 'audio_uuids array required' })
    }

    // Delete in batches of 100 to avoid query size limits
    const BATCH = 100
    let deleted = 0
    for (let i = 0; i < audio_uuids.length; i += BATCH) {
      const batch = audio_uuids.slice(i, i + BATCH)
      const { error } = await supabaseClient.getClient()
        .from('audio_flags')
        .delete()
        .eq('course_code', courseCode)
        .in('audio_uuid', batch)
      if (error) throw error
      deleted += batch.length
    }

    logger.info(`Bulk deleted ${deleted} audio flags for ${courseCode}`)
    res.json({ success: true, deleted })
  } catch (error) {
    serverError(res, 'Error bulk deleting audio flags:', error)
  }
})

// Delete orphaned audio flags (flags whose text no longer matches any phrase)
app.post('/api/production/:courseCode/audio-flags/delete-orphaned', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    // 1. Get all flagged UUIDs
    const { data: flags, error: flagsErr } = await supabase
      .from('audio_flags')
      .select('audio_uuid')
      .eq('course_code', courseCode)
      .eq('status', 'flagged')

    if (flagsErr) throw flagsErr
    if (!flags || flags.length === 0) {
      return res.json({ deleted: 0, total: 0, remaining: 0 })
    }

    const uuids = flags.map(f => f.audio_uuid)

    // 2. Get audio text+role for each flagged UUID
    const audioRows = []
    for (let i = 0; i < uuids.length; i += 200) {
      const chunk = uuids.slice(i, i + 200)
      const { data } = await supabase
        .from('course_audio')
        .select('id, text, role')
        .eq('course_code', courseCode)
        .in('id', chunk)
      if (data) audioRows.push(...data)
    }

    // 3. Get all phrase texts for this course
    const { data: phrases, error: phrasesErr } = await supabase
      .from('course_practice_phrases')
      .select('known_text, target_text')
      .eq('course_code', courseCode)

    if (phrasesErr) throw phrasesErr

    const knownTexts = new Set((phrases || []).map(p => p.known_text))
    const targetTexts = new Set((phrases || []).map(p => p.target_text))

    // 4. Find orphaned flags (audio text doesn't match any phrase)
    const orphanedUuids = []
    for (const audio of audioRows) {
      const hasMatch = audio.role === 'known'
        ? knownTexts.has(audio.text)
        : targetTexts.has(audio.text)
      if (!hasMatch) orphanedUuids.push(audio.id)
    }

    // Also include flags whose UUID isn't even in course_audio anymore
    const audioIdSet = new Set(audioRows.map(a => a.id))
    for (const uuid of uuids) {
      if (!audioIdSet.has(uuid) && !orphanedUuids.includes(uuid)) {
        orphanedUuids.push(uuid)
      }
    }

    if (orphanedUuids.length === 0) {
      return res.json({ deleted: 0, total: flags.length, remaining: flags.length })
    }

    // 5. Delete orphaned flags
    const BATCH = 100
    for (let i = 0; i < orphanedUuids.length; i += BATCH) {
      const batch = orphanedUuids.slice(i, i + BATCH)
      const { error } = await supabase
        .from('audio_flags')
        .delete()
        .eq('course_code', courseCode)
        .in('audio_uuid', batch)
      if (error) throw error
    }

    logger.info(`[OrphanFlags] ${courseCode}: deleted ${orphanedUuids.length} orphaned flags out of ${flags.length} total`)
    res.json({ deleted: orphanedUuids.length, total: flags.length, remaining: flags.length - orphanedUuids.length })
  } catch (error) {
    logger.error('Error deleting orphaned flags:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// PHRASE MANAGEMENT
// =============================================================================

// Delete a practice phrase
app.delete('/api/production/:courseCode/phrases/:phraseId', async (req, res) => {
  try {
    const { courseCode, phraseId } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    // A deleted row cannot carry a stamp, so the event is the whole record.
    if (req.contentEdit) await req.contentEdit.record({ scope: { phrase_ids: [phraseId], rows: 1 } })

    // Delete the phrase from course_practice_phrases
    const { error } = await supabase
      .from('course_practice_phrases')
      .delete()
      .eq('course_code', courseCode)
      .eq('id', phraseId)

    if (error) {
      logger.error(`Error deleting phrase ${phraseId}:`, error)
      throw error
    }

    logger.info(`Phrase deleted: ${phraseId} from ${courseCode}`)

    // Broadcast deletion via WebSocket
    io.to(`course:${courseCode}`).emit('phrase_deleted', {
      courseCode,
      phraseId
    })

    res.json({ success: true })
  } catch (error) {
    logger.error('Error deleting phrase:', error)
    res.status(500).json({ error: error.message })
  }
})

// Batch delete practice phrases
// Point seed / LEGO / phrase audio slots at clips that already exist (job #388). Fill-only unless
// replace:true + expectCurrent; text must match; never deletes a clip. Rules: services/shared/link-clip.cjs.
// Body: { links: [{ seedNumber | legoId | phraseId | podSentenceId, role, audioId, replace?, expectCurrent?, allowDraft? }], dryRun? }
// A pod sentence takes role 'target' or 'known' (job #391), or 'segment' / 'takeg' to replace one clip of its
// sentence_audio_ids / takeg_audio_ids arrays (job #864, replace-only).
app.post('/api/production/:courseCode/link-clip', async (req, res) => {
  if (!supabaseClient.isInitialized()) return res.status(503).json({ error: 'Supabase not initialized' })
  try {
    const out = await require('./shared/link-clip.cjs').linkClips({
      db: supabaseClient.getClient(),
      courseCode: req.params.courseCode,
      links: req.body && req.body.links,
      dryRun: !!(req.body && req.body.dryRun),
      recordEdit: req.contentEdit ? (e) => req.contentEdit.record(e) : null,
      approval: (req.body && req.body.approval) || null,
      connect: courseEditConnect,
    })
    res.status(out.code === 'NO_LINKS' || out.code === 'BAD_APPROVAL' || out.code === 'TOO_MANY' ? 400 : out.ok ? 200 : 409).json(out)
  } catch (error) {
    logger.error('link-clip failed:', error)
    res.status(500).json({ error: error.message })
  }
})

// Re-credit a HUMAN take filed under the wrong person's voice id (2026-11-09: Aran's North "Siân" takes filed as Catrin).
// Only course_audio.voice_id changes, conditionally on the old value; the clip index is re-keyed. Rules: shared/clip-voice-relabel.cjs.
// Body: { clips: [{ audioId, from, to }], reason, dryRun? }
app.post('/api/production/:courseCode/clip-voice-relabel', async (req, res) => {
  if (!supabaseClient.isInitialized()) return res.status(503).json({ error: 'Supabase not initialized' })
  try {
    const body = req.body || {}
    const sb = supabaseClient.getClient()
    if (body.dryRun && req.contentEdit) req.contentEdit.wroteNothing()
    const source = require('./shared/clip-index.cjs').supabaseClipSource(sb, { log: logger, indexedBy: 'clip-voice-relabel' })
    const out = await require('./shared/clip-voice-relabel.cjs').relabelClipVoices({
      db: sb, courseCode: req.params.courseCode, clips: body.clips, reason: body.reason, dryRun: !!body.dryRun,
      recordEdit: req.contentEdit ? (e) => req.contentEdit.record(e) : null,
      reindex: (rows) => source.write(rows), logger,
    })
    if (!body.dryRun && !out.relabelled && req.contentEdit) req.contentEdit.wroteNothing()
    res.status(['NO_CLIPS', 'TOO_MANY', 'NO_REASON', 'NO_COURSE'].includes(out.code) ? 400 : out.ok ? 200 : 409).json(out)
  } catch (error) {
    logger.error('clip-voice-relabel failed:', error)
    res.status(500).json({ ok: false, error: error.message })
  }
})

// Re-sync lego_introductions.presentation_audio_id from course_legos.presentation_audio_id (job #143).
// DRY RUN unless body.apply === true; ':courseCode' may be 'all' for a dry-run count only. Rules: services/shared/sync-intro-links.cjs.
app.post('/api/production/:courseCode/sync-intro-links', async (req, res) => {
  if (!supabaseClient.isInitialized()) return res.status(503).json({ error: 'Supabase not initialized' })
  try {
    const out = await require('./shared/sync-intro-links.cjs').syncIntroLinks({
      db: supabaseClient.getClient(),
      courseCode: req.params.courseCode,
      apply: !!(req.body && req.body.apply === true),
      recordEdit: req.contentEdit ? (e) => req.contentEdit.record(e) : null,
    })
    res.status(out.code === 'ALL_IS_DRY_RUN_ONLY' || out.code === 'NO_COURSE' ? 400 : out.ok ? 200 : 409).json(out)
  } catch (error) {
    logger.error('sync-intro-links failed:', error)
    res.status(500).json({ error: error.message })
  }
})

// Repair the click at the end of target clips (cs #673): each repaired clip is a new recording, the original is kept.
// Body: { audioIds:[≤100], dryRun? (default TRUE) } or { undo:[swaps the first call returned] }. services/shared/click-tail-repair.cjs.
app.post('/api/production/:courseCode/click-tail-repair', async (req, res) => {
  if (!supabaseClient.isInitialized()) return res.status(503).json({ error: 'Supabase not initialized' })
  try {
    const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3')
    const s3 = require('./shared/audio-store.cjs').wrapAudioClient(new S3Client({ region: process.env.AWS_REGION || 'eu-west-1' }))
    const { AUDIO_CACHE_CONTROL } = require('./shared/audio-cache-control.cjs')
    const door = require('./shared/click-tail-repair.cjs')
    const ingest = require('./shared/ingest-cut.cjs')
    const db = supabaseClient.getClient()
    const courseCode = req.params.courseCode
    const deps = {
      db,
      put: (Key, Body) => s3.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET || 'ssi-audio-stage', Key, Body, ContentType: 'audio/mpeg', CacheControl: AUDIO_CACHE_CONTROL })),
      encode: (wav) => ingest.lameMp3(wav, { bitrate: 96, channels: 1 }),
      fetchServed: ingest.liveDeps({ sb: db }).fetchServed,
      recordEdit: req.contentEdit ? (e) => req.contentEdit.record(e) : null,
    }
    const body = req.body || {}
    // { restore:[link-clip links] } puts slots back on the clips a re-record took them off.
    const out = body.restore
      ? await door.restoreLinks({ courseCode, links: body.restore }, deps)
      : body.undo
      ? await door.undoClickTails({ courseCode, swaps: body.undo }, deps)
      : await door.repairClickTails({ courseCode, audioIds: body.audioIds || [], dryRun: body.dryRun !== false, includeHeld: body.includeHeld === true }, deps)
    if (!out.linked && req.contentEdit) req.contentEdit.wroteNothing()
    res.json(out)
  } catch (error) {
    logger.error('click-tail-repair failed:', error)
    res.status(500).json({ error: error.message })
  }
})

// Ingest a MACHINE CUT (job #374): one phrase cut out of a longer clip of a different text, audited, stored as its own clip
// and linked through link-clip's rules. DRY RUN unless dryRun:false. Usage, rules and the undo: services/shared/ingest-cut.cjs.
// Body: { seedNumber | legoId | phraseId, role, text, sourceAudioId, startSec, endSec, charStart, charEnd, replace?, expectCurrent?, dryRun? }
app.post('/api/production/:courseCode/ingest-cut', async (req, res) => {
  if (!supabaseClient.isInitialized()) return res.status(503).json({ error: 'Supabase not initialized' })
  try {
    const cutDoor = require('./shared/ingest-cut.cjs')
    const { S3Client } = require('@aws-sdk/client-s3')
    const { courseCode } = req.params
    const body = req.body || {}
    const who = String(req.headers['x-agent-id'] || req.headers['x-service-name'] || (req.contentEdit && req.contentEdit.identity && (req.contentEdit.identity.email || req.contentEdit.identity.id)) || '').trim()
    if (body.dryRun !== false && req.contentEdit) req.contentEdit.wroteNothing()
    const deps = cutDoor.liveDeps({
      sb: supabaseClient.getClient(),
      // R2 `ssi-audio` + S3 while dual — services/shared/audio-store.cjs (r-2026-11-06)
      s3: require('./shared/audio-store.cjs').wrapAudioClient(new S3Client({ region: process.env.AWS_REGION || 'eu-west-1' })),
      bucket: process.env.S3_BUCKET || 'ssi-audio-stage',
      logger,
      // the line also rides in every answer, so a store this user cannot write to costs the file, never the rollback
      rollbackPath: (() => { try { return require('../tools/lib/evidence-path.cjs').evidencePath(`audio/ingest-cut-rollback/${courseCode}.jsonl`) } catch { return null } })(),
    })
    deps.recordEdit = req.contentEdit ? (e) => req.contentEdit.record(e) : null
    const out = await cutDoor.ingestCut({ ...body, courseCode, requestedBy: who }, deps)
    res.status(out.ok ? 200 : out.code === 'IDENTITY_REQUIRED' ? 401 : 409).json(out)
  } catch (error) {
    logger.error('ingest-cut failed:', error)
    res.status(500).json({ ok: false, error: error.message })
  }
})

// FILE POD AUDIO (job #628, r-2026-11-07-ssi-pods-exactly-one-way-of): existing trial clips (Pod Drill pieces, Talk Bollocks
// lines) become pod-only course_audio rows — bytes copied unchanged to mastered/<same UUID>.mp3 in both stores, timings from
// trial/<UUID>.timings.json, role pod_atom (target) / pod_fine_known (known), never linked into a slot. Renders nothing.
// DRY RUN unless dryRun:false. Body: { clips: [{ trialId, text, voiceId, side: 'target'|'known' }], dryRun? }.
// Rules: services/shared/pod-audio.cjs.
app.post('/api/production/:courseCode/pod-audio/file', async (req, res) => {
  if (!supabaseClient.isInitialized()) return res.status(503).json({ error: 'Supabase not initialized' })
  try {
    const podAudio = require('./shared/pod-audio.cjs')
    const { S3Client } = require('@aws-sdk/client-s3')
    const body = req.body || {}
    const dryRun = body.dryRun !== false
    if (dryRun && req.contentEdit) req.contentEdit.wroteNothing()
    const deps = podAudio.liveDeps({
      sb: supabaseClient.getClient(),
      // R2 `ssi-audio` + S3 while dual — services/shared/audio-store.cjs
      s3: require('./shared/audio-store.cjs').wrapAudioClient(new S3Client({ region: process.env.AWS_REGION || 'eu-west-1' })),
      bucket: process.env.S3_BUCKET || 'ssi-audio-stage',
    })
    const out = await podAudio.fileTrialClips({ courseCode: req.params.courseCode, clips: body.clips, dryRun }, deps)
    if (!dryRun && !out.filed && req.contentEdit) req.contentEdit.wroteNothing()
    res.json(out)
  } catch (error) {
    if (error instanceof require('./shared/pod-audio.cjs').PodAudioRefusal) return res.status(400).json({ ok: false, code: error.code, error: error.message })
    logger.error('pod-audio/file failed:', error)
    res.status(500).json({ ok: false, error: error.message })
  }
})

// Set a listening pod's metadata.solo_readers (job #391): ["voice_id", …] makes the pod read solo by
// those voices; [] clears it so the pod is cast by its speakers again. :podId is the full pod id
// (URL-encoded) or the bare slug. Body: { solo_readers: [...], dryRun? }. Rules: shared/pod-solo-readers-edit.cjs.
app.patch('/api/production/:courseCode/pod/:podId/solo-readers', async (req, res) => {
  if (!supabaseClient.isInitialized()) return res.status(503).json({ error: 'Supabase not initialized' })
  try {
    const dryRun = !!(req.body && req.body.dryRun)
    if (dryRun) req.contentEdit?.wroteNothing()
    const out = await require('./shared/pod-solo-readers-edit.cjs').setSoloReaders({
      db: supabaseClient.getClient(),
      courseCode: req.params.courseCode,
      podId: req.params.podId,
      soloReaders: req.body && req.body.solo_readers,
      dryRun,
      recordEdit: req.contentEdit ? (e) => req.contentEdit.record(e) : null,
    })
    if (!out.ok || !out.changed) req.contentEdit?.wroteNothing()
    const { status, ...body } = out
    res.status(out.ok ? 200 : (status || 409)).json(body)
  } catch (error) {
    logger.error('pod solo-readers failed:', error)
    res.status(500).json({ error: error.message })
  }
})

app.post('/api/production/:courseCode/phrases/batch-delete', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { phraseIds } = req.body

    if (!phraseIds || !Array.isArray(phraseIds) || phraseIds.length === 0) {
      return res.status(400).json({ error: 'phraseIds array required' })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    if (req.contentEdit) await req.contentEdit.record({ scope: { phrase_ids: phraseIds, rows: phraseIds.length } })

    // Delete all phrases in the batch
    const { error, count } = await supabase
      .from('course_practice_phrases')
      .delete()
      .eq('course_code', courseCode)
      .in('id', phraseIds)

    if (error) {
      logger.error(`Error batch deleting phrases:`, error)
      throw error
    }

    logger.info(`Batch deleted ${phraseIds.length} phrases from ${courseCode}`)

    // Broadcast deletion via WebSocket
    io.to(`course:${courseCode}`).emit('phrases_batch_deleted', {
      courseCode,
      phraseIds,
      count: phraseIds.length
    })

    res.json({ success: true, deleted: phraseIds.length })
  } catch (error) {
    logger.error('Error batch deleting phrases:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// LEGACY FLAGS (old sample_flags table - keep for backwards compat)
// =============================================================================

// Delete a sample flag (item is done, no longer needs regen)
app.post('/api/production/:courseCode/flags/delete', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { uuid } = req.body

    if (!uuid) {
      return res.status(400).json({ error: 'uuid required' })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Delete flag from Supabase
    await supabaseClient.deleteSampleFlag(uuid)

    // Broadcast deletion via WebSocket
    io.to(`course:${courseCode}`).emit('sample_updated', {
      courseCode,
      uuid,
      update: { deleted: true }
    })

    res.json({ success: true })
  } catch (error) {
    serverError(res, 'Error deleting flag:', error)
  }
})

// Bulk update sample flags
app.post('/api/production/:courseCode/flags/bulk-update', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { updates } = req.body

    if (!Array.isArray(updates) || updates.length === 0) {
      return res.status(400).json({ error: 'updates array required' })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Apply all updates to Supabase
    const results = []
    for (const { uuid, status, reason, notes, flaggedBy } of updates) {
      const combinedNotes = reason ? `${reason}${notes ? '\n' + notes : ''}` : notes
      const updated = await supabaseClient.updateSampleFlag(uuid, {
        courseCode,
        status,
        notes: combinedNotes,
        flaggedBy
      })
      results.push(updated)
    }

    // Broadcast bulk update
    io.to(`course:${courseCode}`).emit('bulk_update', {
      courseCode,
      count: updates.length
    })

    res.json({ success: true, updated: updates.length })
  } catch (error) {
    serverError(res, 'Error bulk updating flags:', error)
  }
})

// ============================================================================
// USER FEEDBACK ENDPOINTS
// Crowdsourced QA - users flag issues, aggregated by threshold
// ============================================================================

// Submit user feedback on audio/content
app.post('/api/production/:courseCode/feedback', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { audioId, feedbackType, userId, comment, sessionContext } = req.body

    // Validate required fields
    if (!feedbackType) {
      return res.status(400).json({ error: 'feedbackType required' })
    }

    const validTypes = ['translation', 'audio_quality', 'pronunciation', 'too_fast', 'confusing', 'other']
    if (!validTypes.includes(feedbackType)) {
      return res.status(400).json({
        error: `Invalid feedbackType. Must be one of: ${validTypes.join(', ')}`
      })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    // Insert feedback
    const { data, error } = await supabase
      .from('content_feedback')
      .insert({
        audio_id: audioId || null,
        course_code: courseCode,
        feedback_type: feedbackType,
        user_id: userId || 'anonymous',
        comment: comment || null,
        session_context: sessionContext || null
      })
      .select()
      .single()

    if (error) throw error

    logger.info(`Feedback submitted: ${feedbackType} for ${courseCode}${audioId ? ` (audio: ${audioId})` : ''}`)

    // Broadcast feedback event
    io.to(`course:${courseCode}`).emit('feedback_submitted', {
      courseCode,
      feedbackType,
      audioId
    })

    res.json({ success: true, feedback: data })
  } catch (error) {
    serverError(res, 'Error submitting feedback:', error)
  }
})

// Get aggregated feedback above threshold
app.get('/api/production/:courseCode/feedback/aggregated', async (req, res) => {
  try {
    const { courseCode } = req.params
    const threshold = parseInt(req.query.threshold) || 3  // Default: 3 flags to surface
    const feedbackType = req.query.type || null           // Optional filter by type
    const limit = parseInt(req.query.limit) || 50

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    // Query aggregated feedback
    // Note: Using raw SQL via RPC would be more efficient, but this works for now
    let query = supabase
      .from('content_feedback')
      .select('audio_id, feedback_type, comment, created_at, session_context')
      .eq('course_code', courseCode)
      .is('resolved_at', null)
      .order('created_at', { ascending: false })

    if (feedbackType) {
      query = query.eq('feedback_type', feedbackType)
    }

    const { data: allFeedback, error } = await query

    if (error) throw error

    // Aggregate in JS (could be optimized with a DB view/function)
    const aggregated = {}
    for (const fb of allFeedback || []) {
      const key = `${fb.audio_id || 'general'}:${fb.feedback_type}`
      if (!aggregated[key]) {
        aggregated[key] = {
          audio_id: fb.audio_id,
          feedback_type: fb.feedback_type,
          flag_count: 0,
          comments: [],
          first_flagged: fb.created_at,
          last_flagged: fb.created_at,
          session_contexts: []
        }
      }
      aggregated[key].flag_count++
      aggregated[key].last_flagged = fb.created_at
      if (fb.comment) {
        aggregated[key].comments.push(fb.comment)
      }
      if (fb.session_context) {
        aggregated[key].session_contexts.push(fb.session_context)
      }
    }

    // Filter by threshold and sort by flag count
    const issues = Object.values(aggregated)
      .filter(item => item.flag_count >= threshold)
      .sort((a, b) => b.flag_count - a.flag_count)
      .slice(0, limit)

    // Get text info for audio IDs (v13: course_audio has text directly)
    const audioIds = issues.map(i => i.audio_id).filter(Boolean)
    let audioInfo = {}

    if (audioIds.length > 0) {
      const { data: audioData } = await supabase
        .from('course_audio')
        .select('id, text, language, voice_id')
        .in('id', audioIds)

      if (audioData) {
        for (const audio of audioData) {
          audioInfo[audio.id] = {
            text: audio.text,
            language: audio.language,
            voice_id: audio.voice_id
          }
        }
      }
    }

    // Enrich issues with text info
    const enrichedIssues = issues.map(issue => ({
      ...issue,
      text: audioInfo[issue.audio_id]?.text || null,
      language: audioInfo[issue.audio_id]?.language || null,
      voice_id: audioInfo[issue.audio_id]?.voice_id || null
    }))

    res.json({
      success: true,
      threshold,
      total_issues: enrichedIssues.length,
      issues: enrichedIssues
    })
  } catch (error) {
    serverError(res, 'Error getting aggregated feedback:', error)
  }
})

// Resolve feedback (mark as addressed)
app.post('/api/production/:courseCode/feedback/resolve', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { audioId, feedbackType, resolvedBy, resolutionNote } = req.body

    if (!resolvedBy) {
      return res.status(400).json({ error: 'resolvedBy required' })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    // Build update query
    let query = supabase
      .from('content_feedback')
      .update({
        resolved_at: new Date().toISOString(),
        resolved_by: resolvedBy,
        resolution_note: resolutionNote || null
      })
      .eq('course_code', courseCode)
      .is('resolved_at', null)

    if (audioId) {
      query = query.eq('audio_id', audioId)
    }
    if (feedbackType) {
      query = query.eq('feedback_type', feedbackType)
    }

    const { data, error, count } = await query.select()

    if (error) throw error

    logger.info(`Resolved ${data?.length || 0} feedback items for ${courseCode}`)

    // Broadcast resolution
    io.to(`course:${courseCode}`).emit('feedback_resolved', {
      courseCode,
      audioId,
      feedbackType,
      resolvedCount: data?.length || 0
    })

    res.json({
      success: true,
      resolved: data?.length || 0
    })
  } catch (error) {
    serverError(res, 'Error resolving feedback:', error)
  }
})

// Get feedback stats for course
app.get('/api/production/:courseCode/feedback/stats', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    // Get counts by type
    const { data: allFeedback, error } = await supabase
      .from('content_feedback')
      .select('feedback_type, resolved_at')
      .eq('course_code', courseCode)

    if (error) throw error

    const stats = {
      total: allFeedback?.length || 0,
      unresolved: 0,
      resolved: 0,
      by_type: {}
    }

    for (const fb of allFeedback || []) {
      if (fb.resolved_at) {
        stats.resolved++
      } else {
        stats.unresolved++
      }
      stats.by_type[fb.feedback_type] = (stats.by_type[fb.feedback_type] || 0) + 1
    }

    res.json({ success: true, stats })
  } catch (error) {
    serverError(res, 'Error getting feedback stats:', error)
  }
})

// Get audio metadata
app.get('/api/production/:courseCode/audio-metadata', async (req, res) => {
  try {
    const { courseCode } = req.params
    const metadata = await s3Service.getAudioMetadata(courseCode)
    res.json(metadata)
  } catch (error) {
    serverError(res, 'Error fetching audio metadata:', error)
  }
})

// =============================================================================
// Shared helper: Calculate audio stats from Supabase PLUS phase 8's /needs.
// Used by /audio-stats, /audio-pipeline/plan, and /audio-pipeline/missing
// Cached in-memory for 60s per course — invalidated on audio generation events
//
// HARD DEPENDENCY on phase 8 (port 3465): the pending count comes from phase 8's
// /needs so the dashboard number matches exactly what /generate would process.
// If 3465 is down this throws ECONNREFUSED and every caller 500s — that was the
// 2026-08-04 audio-stats outage. 3465 is supervised by
// ops/systemd/popty-phase8-audio.service and health-checked by the watchdog.
// (The comment here used to claim "no Phase 8 needed"; that stopped being true
// when the /needs call was introduced as the single source of truth.)
// =============================================================================
const _audioStatsCache = new Map() // courseCode → { data, expiry }
const AUDIO_STATS_CACHE_TTL = 5_000 // 5 seconds — short because Phase 8 linking can change counts between requests

function invalidateAudioStatsCache(courseCode) {
  if (courseCode) {
    _audioStatsCache.delete(courseCode)
  } else {
    _audioStatsCache.clear()
  }
}

async function getDirectAudioStats(courseCode) {
  // Check cache
  const cached = _audioStatsCache.get(courseCode)
  if (cached && Date.now() < cached.expiry) {
    return cached.data
  }

  const supabase = supabaseClient.getClient()

  // Get course info for shared audio (known_lang)
  const { data: course, error: courseError } = await supabase
    .from('courses')
    .select('seed_count, known_lang, target_lang')
    .eq('course_code', courseCode)
    .single()
  if (courseError) throw new Error(`Course not found: ${courseCode}`)
  const knownLang = course.known_lang || 'eng'

  // Single source of truth: phase 8's /needs endpoint, which uses getAudioNeeds().
  // This is the same function /generate uses to decide what to TTS, so the
  // dashboard's "Pending" number now matches what Generate will process exactly.
  // A bare ECONNREFUSED here surfaces as AggregateError with an EMPTY .message,
  // so the endpoint used to answer {"error":""} — true but useless. Name the
  // dependency instead; that is the whole diagnosis.
  let phase8Resp
  try {
    phase8Resp = await proxyToPhase8('GET', `/needs/${courseCode}`)
  } catch (err) {
    const reason = err?.code || err?.errors?.[0]?.code || err?.message || 'unknown error'
    throw new Error(
      `phase 8 audio service (localhost:3465) is unreachable (${reason}) — ` +
      `audio stats cannot be computed without it. ` +
      `Check: systemctl status popty-phase8-audio`
    )
  }
  if (phase8Resp.status >= 400) {
    throw new Error(`phase8 /needs failed (${phase8Resp.status}): ${JSON.stringify(phase8Resp.data)}`)
  }
  const phase8Needs = phase8Resp.data
  // Course TTS work = existing texts to render + intros /generate authors
  // itself (frame judgment) in the same run
  const azureMissing = (phase8Needs.toGenerate || 0) + (phase8Needs.toAuthor || 0)
  const azureSlots = phase8Needs.totalSlots || 0
  const azureExisting = phase8Needs.existing || 0

  // Shared audio (NOT generated by Generate Missing Audio — separate bulk-audio scripts).
  // Reported here so existing /audio-pipeline/missing consumers don't break, but
  // dashboard surfaces should use /shared-audio-status for richer per-bucket info.
  const SHARED_REQUIREMENTS = { encouragement: 48, instruction: 48 }
  const [encRes, instrRes, welcomeRes] = await Promise.all([
    supabase.from('shared_audio').select('*', { count: 'exact', head: true })
      .eq('language', knownLang).eq('audio_type', 'encouragement'),
    supabase.from('shared_audio').select('*', { count: 'exact', head: true })
      .eq('language', knownLang).eq('audio_type', 'instruction'),
    supabase.from('course_audio').select('id')
      .eq('course_code', courseCode).eq('role', 'welcome')
      .not('s3_key', 'like', 'pending/%').limit(1)
  ])
  const sharedMissing = Math.max(0, SHARED_REQUIREMENTS.encouragement - (encRes.count || 0))
    + Math.max(0, SHARED_REQUIREMENTS.instruction - (instrRes.count || 0))
  const sharedTotal = SHARED_REQUIREMENTS.encouragement + SHARED_REQUIREMENTS.instruction
  const welcomeMissing = (welcomeRes.data?.length > 0) ? 0 : 1
  const welcomeTotal = 1

  // Combined totals — Pending widget reads `missing` and now matches /generate.
  const totalSlots = azureSlots + sharedTotal + welcomeTotal
  const totalMissing = azureMissing + sharedMissing + welcomeMissing
  const totalExisting = totalSlots - totalMissing

  const result = {
    total: totalSlots,
    existing: totalExisting,
    missing: totalMissing,
    // NEW: course-specific TTS work (the Generate button). Excludes shared.
    toGenerate: azureMissing,
    toAuthor: phase8Needs.toAuthor || 0,
    ledger: phase8Needs.ledger || null,
    toLink: phase8Needs.toLink || 0,
    azureSlots,
    azureExisting,
    breakdown: phase8Needs.breakdown || { known: 0, target1: 0, target2: 0, presentation: 0 },
    // "missing" vs "unlinked" — a slot whose audio exists (and whose object is
    // in the bucket) was never missing, it was just unbound. Kept as separate
    // counts so the dashboard stops calling one the other.
    unlinkedBreakdown: phase8Needs.unlinkedBreakdown || { known: 0, target1: 0, target2: 0, presentation: 0 },
    missingBreakdown: phase8Needs.missingBreakdown || phase8Needs.breakdown || { known: 0, target1: 0, target2: 0, presentation: 0 },
    toCopy: phase8Needs.toCopy || 0,
    storageBroken: phase8Needs.storageBroken || 0,
    storageBrokenBreakdown: phase8Needs.storageBrokenBreakdown || { known: 0, target1: 0, target2: 0 },
    existingByRole: {},
    totalPhrases: 0, // not in /needs response; consumers use /audio-pipeline/missing for breakdowns
    totalLegos: 0,
    totalNewLegos: 0,
    sharedNeeded: sharedTotal,
    sharedExisting: sharedTotal - sharedMissing,
    welcomeExists: welcomeMissing === 0,
    readyForGenerate: phase8Needs.readyForGenerate,
    presentationStatus: phase8Needs.presentationStatus,
    releaseTarget: phase8Needs.releaseTarget
  }

  // Cache result
  _audioStatsCache.set(courseCode, { data: result, expiry: Date.now() + AUDIO_STATS_CACHE_TTL })
  return result
}

// Paid-target languages — courses with these as target get paywall encouragements
// (currently only available in English known-language; see memory/project_paywall_encouragements.md)
const PAID_TARGET_LANGUAGES = new Set(['eng', 'ara', 'cmn', 'jpn', 'kor', 'ita', 'fra', 'spa', 'por', 'deu'])

// The welcome script's words live in services/shared/welcome-script.cjs (job #464): the render route's
// role 'welcome' and this status read the same tracked templates.
const { welcomeScriptFor } = require('./shared/welcome-script.cjs')

// GET /api/production/:courseCode/shared-audio-status
// Per-bucket status for the dashboard's Shared Audio section.
// Buckets: welcome, ordered (instructions), pooled (encouragements), paywall (paid courses only).
app.get('/api/production/:courseCode/shared-audio-status', async (req, res) => {
  try {
    const { courseCode } = req.params
    const supabase = supabaseClient.getClient()
    if (!supabase) return res.status(503).json({ error: 'Supabase not initialized' })

    const { data: course, error: courseError } = await supabase
      .from('courses').select('known_lang, target_lang').eq('course_code', courseCode).single()
    if (courseError || !course) return res.status(404).json({ error: 'Course not found' })

    const knownLang = course.known_lang
    const targetLang = course.target_lang
    const paywallApplies = PAID_TARGET_LANGUAGES.has(targetLang)

    const [orderedRes, pooledRes, welcomeRes, paywallRes] = await Promise.all([
      supabase.from('shared_audio').select('id', { count: 'exact', head: true })
        .eq('language', knownLang).eq('audio_type', 'instruction'),
      supabase.from('shared_audio').select('id', { count: 'exact', head: true })
        .eq('language', knownLang).eq('audio_type', 'encouragement'),
      supabase.from('course_audio').select('id, s3_key, text')
        .eq('course_code', courseCode).eq('role', 'welcome').limit(1),
      paywallApplies
        ? supabase.from('shared_audio').select('id', { count: 'exact', head: true })
            .eq('language', knownLang).eq('audio_type', 'paywall')
        : Promise.resolve({ count: 0 })
    ])

    const ORDERED_TOTAL = 48
    const POOLED_TOTAL = 48

    const welcomeRow = welcomeRes.data?.[0]
    const welcomePopulated = !!(welcomeRow && welcomeRow.s3_key && !welcomeRow.s3_key.startsWith('pending/'))

    // The text stored on the welcome course_audio row is just "welcome" (a label).
    // The actual spoken script is built from the template + per-target slot fills.
    const welcomeScript = welcomeScriptFor({ course_code: courseCode, known_lang: knownLang, target_lang: targetLang })

    res.json({
      knownLang,
      targetLang,
      welcome: {
        populated: welcomePopulated,
        text: welcomeScript || welcomeRow?.text || null,
        s3_key: welcomeRow?.s3_key || null
      },
      ordered: {
        populated_count: orderedRes.count || 0,
        total: ORDERED_TOTAL,
        complete: (orderedRes.count || 0) >= ORDERED_TOTAL
      },
      pooled: {
        populated_count: pooledRes.count || 0,
        total: POOLED_TOTAL,
        complete: (pooledRes.count || 0) >= POOLED_TOTAL
      },
      paywall: {
        applies: paywallApplies,
        populated_count: paywallRes.count || 0,
        // Total for paywall not known per-language; report 0 when not applicable
        // and the actual count when it does. Frontend renders accordingly.
      }
    })
  } catch (error) {
    serverError(res, 'shared-audio-status error:', error)
  }
})

// FAST audio stats endpoint - counts audio matching CURRENT course content
// Returns total needed vs existing audio for Progress Dashboard
// Uses same normalizeText logic as the /plan endpoint for consistent counts
app.get('/api/production/:courseCode/audio-stats', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Allow cache-bust via ?fresh=1
    if (req.query.fresh) invalidateAudioStatsCache(courseCode)
    const stats = await getDirectAudioStats(courseCode)

    res.json({
      success: true,
      total: stats.total,
      existing: stats.existing,
      missing: stats.missing,
      // NEW canonical fields for the dashboard:
      // - toGenerate: course-specific TTS work (matches what /generate processes)
      // - toLink: rows that already have audio, just need binding (no TTS spend)
      // - readyForGenerate: false → "Generate presentation text first"
      toGenerate: stats.toGenerate,
      toLink: stats.toLink,
      readyForGenerate: stats.readyForGenerate,
      presentationStatus: stats.presentationStatus,
      breakdown: {
        ...stats.breakdown,
        phrases: stats.totalPhrases,
        seeds: 0,
        uniquePhraseAudio: stats.uniquePhraseAudio,
        newLegos: stats.totalNewLegos,
        presentationsExisting: stats.existingByRole?.presentation,
        sharedNeeded: stats.sharedNeeded,
        sharedExisting: stats.sharedExisting,
        welcomeExists: stats.welcomeExists
      }
    })
  } catch (error) {
    serverError(res, 'Error fetching audio stats:', error)
  }
})

// =============================================================================
// LISTENING PODS (Layer 2)
// =============================================================================

// GET /api/pods/:courseCode — list pods for a course with coverage summary
app.get('/api/pods/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const supabase = supabaseClient.getClient()

    const { data: pods, error: podsErr } = await supabase
      .from('listening_pods')
      // `visibility` (Tom, 2026-08-23): admin listings must SEE a held pod and
      // badge it, which they can only do if the column comes down the wire.
      .select('id, course_code, pod_type, slug, title, scene, difficulty, speakers, metadata, source_file, updated_at, visibility')
      .eq('course_code', courseCode)
      .order('pod_type').order('slug')

    if (podsErr) throw podsErr

    const results = []
    for (const pod of pods || []) {
      const { count: totalSentences } = await supabase
        .from('listening_pod_sentences')
        .select('*', { count: 'exact', head: true })
        .eq('pod_id', pod.id)
      const { count: targetAudio } = await supabase
        .from('listening_pod_sentences')
        .select('*', { count: 'exact', head: true })
        .eq('pod_id', pod.id)
        .not('target_audio_id', 'is', null)
      const { count: knownAudio } = await supabase
        .from('listening_pod_sentences')
        .select('*', { count: 'exact', head: true })
        .eq('pod_id', pod.id)
        .not('known_audio_id', 'is', null)

      results.push({
        ...pod,
        sentence_count: totalSentences || 0,
        audio_coverage: {
          target: targetAudio || 0,
          known: knownAudio || 0,
          total_sentences: totalSentences || 0,
        },
      })
    }

    res.json({ course_code: courseCode, pods: results })
  } catch (err) {
    logger.error(`[Pods list] ${err.message}`)
    res.status(500).json({ error: err.message })
  }
})

// GET /api/pods/:courseCode/:slug — pod detail with all sentences
app.get('/api/pods/:courseCode/:slug', async (req, res) => {
  try {
    const { courseCode, slug } = req.params
    const supabase = supabaseClient.getClient()
    const podId = `${courseCode}:${slug}`

    const { data: pod, error: podErr } = await supabase
      .from('listening_pods').select('*').eq('id', podId).single()
    if (podErr || !pod) return res.status(404).json({ error: `Pod not found: ${podId}` })

    const { data: sentences, error: sErr } = await supabase
      .from('listening_pod_sentences')
      .select('id, scene_number, sentence_number, global_order, beat_label, speaker, target_text, known_text, target_audio_id, known_audio_id, jump_in')
      .eq('pod_id', podId)
      .order('global_order')
    if (sErr) throw sErr

    // Every line carries `jumpIn` (Tom, 2026-09-12: a jump-in plays with no gap,
    // a genuine turn keeps today's gap) — services/shared/pod-jump-in-rule.cjs.
    const { withJumpIn } = require('./shared/pod-jump-in-rule.cjs')
    res.json({ pod, sentences: (sentences || []).map(withJumpIn) })
  } catch (err) {
    logger.error(`[Pod detail] ${err.message}`)
    res.status(500).json({ error: err.message })
  }
})

// POST /api/admin/pods/:courseCode/:slug/visibility — hold a pod back from
// learners, or release it to them.
//
// Tom's ruling of 2026-08-23: a pod a human is still recording must be
// unreachable until it is finished AND a human has decided to release it.
// GOING LIVE IS A HUMAN ACT — nothing may flip a pod live because it looks
// complete. And the reverse (Tom, 2026-09-13): once live, a pod is never held
// back again — it is fixed line by line. This endpoint is THE ONLY WRITE PATH to listening_pods.visibility
// in the codebase; the decision logic and the confirm-token rationale live in
// services/pod-visibility.cjs.
//
// The gate itself is RLS (database/changes/20260823_listening_pod_visibility.sql):
// held means the learner app's anon key cannot see the pod row OR its
// sentences. This service reads with the service role and still sees
// everything, which is why the admin pages keep working on a held pod.
app.post('/api/admin/pods/:courseCode/:slug/visibility', async (req, res) => {
  const admin = await requireAdmin(req, res)
  if (!admin) return
  const { courseCode, slug } = req.params
  const podId = `${courseCode}:${slug}`

  // Two fields, one lever (job #605, 2026-09-13): `visibility` and/or
  // `required_role`. A body carrying only `required_role` skips the visibility
  // parse; a body carrying neither is refused by it. Clearing a role opens the
  // pod to every learner and needs the same named-pod `confirm` as a release.
  const body = req.body || {}
  const hasRole = Object.prototype.hasOwnProperty.call(body, 'required_role')
  const hasVisibility = Object.prototype.hasOwnProperty.call(body, 'visibility') || !hasRole
  const parsed = hasVisibility ? podVisibility.parseVisibilityRequest(body, podId) : { ok: true, visibility: null }
  if (!parsed.ok) return res.status(parsed.status).json({ error: parsed.error })
  const parsedRole = hasRole ? podVisibility.parseRequiredRoleRequest(body, podId) : { ok: true }
  if (!parsedRole.ok) return res.status(parsedRole.status).json({ error: parsedRole.error })

  try {
    const sb = supabaseClient.getClient()
    // The decision AND the write discipline live in pod-visibility.cjs
    // (applyPodAccessChange): one read, one judgement over both fields, one
    // UPDATE that is a compare-and-swap on the visibility AND the role that
    // were read — so a hold can never stamp 'held' over a pod that went live
    // in between (Astra #582), a narrow can never land on one either (Astra
    // #608), a combined body never half-succeeds, and a no-op writes nothing.
    // This route only supplies the two store calls.
    const store = {
      readPod: async (id) => {
        const { data, error } = await sb
          .from('listening_pods').select('id, metadata, visibility, required_role').eq('id', id).maybeSingle()
        if (error) throw error
        return data
      },
      // ONE UPDATE for both levers (job #611): the WHERE asserts BOTH the
      // visibility and the role that were read. Guarding only the role let a
      // narrow land on a pod that went live in between (Astra #608); guarding
      // each column in its own UPDATE let a combined body half-succeed.
      updateWhereState: async (id, expected, patch) => {
        let q = sb.from('listening_pods')
          .update({ ...patch, updated_at: new Date().toISOString() })
          .eq('id', id)
        q = expected.visibility === null ? q.is('visibility', null) : q.eq('visibility', expected.visibility)
        q = expected.required_role === null ? q.is('required_role', null) : q.eq('required_role', expected.required_role)
        // Guard metadata too, not only visibility/required_role: pod-sync writes
        // scene_hashes/sections into this same jsonb column, and patch.metadata
        // here is a snapshot merged onto whatever this request read — without
        // this the WHERE would still hit and silently overwrite a concurrent
        // metadata write with that stale snapshot.
        // The value MUST be JSON text: supabase-js puts a filter value into the
        // query string as-is, so a JS object arrives as "[object Object]" and
        // Postgres refuses it ("invalid input syntax for type json") — which
        // broke every release/hold from 16 Sept to job #701 (3 Nov). PostgREST
        // casts the text to jsonb, and jsonb equality ignores key order.
        q = expected.metadata === null ? q.is('metadata', null) : q.eq('metadata', JSON.stringify(expected.metadata))
        const { data, error } = await q.select('id, visibility, required_role, metadata').maybeSingle()
        if (error) throw error
        return data
      },
    }
    const result = await podVisibility.applyPodAccessChange({
      podId,
      visibility: hasVisibility ? parsed.visibility : undefined,
      requiredRole: hasRole ? parsedRole.requiredRole : undefined,
      actor: admin, nowIso: new Date().toISOString(), store,
    })
    if (result.status === 200 && !result.body.noop) {
      const who = podVisibility.describeActor(admin)
      if (hasRole && !result.body.roleNoop) {
        logger.info(`[PodVisibility] ${podId}: required_role ${result.body.wasRole ?? 'NULL'} -> ${parsedRole.requiredRole ?? 'NULL'} by ${who}`)
      }
      if (hasVisibility && result.body.was !== parsed.visibility) {
        logger.info(`[PodVisibility] ${podId}: ${result.body.was} -> ${parsed.visibility} by ${who}`)
      }
    }
    res.status(result.status).json(result.body)
  } catch (e) {
    logger.error('[PodVisibility] error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// ---------------------------------------------------------------------------
// POD SCRIPT VIEWER (2026-08-24) — read-only. Tom: "Can I not see the scripts
// anywhere in Popty to have a quick butcher's at them? … I think I need to be
// able to see them all."
//
// These two routes READ ONLY. They never write a row, never queue audio, never
// render. They read listening_pods + listening_pod_sentences live on every
// request — no cache, no snapshot, no JSON export — because the whole point is
// that the screen agrees with what the learner is served.
//
// The casting verdict is NOT computed here. tools/pods/pod-script-view.cjs
// calls tools/pods/pod-cast-gate.cjs, which is the estate's one definition of
// "cast correctly" and the same module the flip and recast paths solve to.
//
// A course may carry a retired pod alongside its live one
// ("pod-1-retired-2026-08-24"); the live pod-1 is the default and a retired
// slug is only ever served when asked for by name.
// ---------------------------------------------------------------------------

const RETIRED_SLUG = /-retired-/

// THE SERVING SLUG IS A PER-COURSE FACT, never a literal (Tom, 2026-08-22:
// "We want to not have a Pod 0 from now on. We want this first one to be called
// Pod 1."). The list and its preference order live once, in
// tools/pods/serving-slug.cjs, shared with clone-pod, the pod generator and the
// generator's HTTP route; it mirrors the player's own resolver
// (packages/player-vue/src/composables/servedPod.ts). Imported, not re-declared,
// so this page cannot drift from what the learner is actually served.
const { SERVING_POD_SLUGS, pickServingPod, fetchServingSlug } = require('../tools/pods/serving-slug.cjs')

/** The one serving core pod for each course, grouped from a fleet-wide read.
 *  The RULE itself is not written here — `pickServingPod` in
 *  tools/pods/serving-slug.cjs is the estate's single definition, shared with
 *  clone-pod, the pod generator and the LEGO extractor. */
function pickServingPodPerCourse (pods) {
  const byCourse = new Map()
  for (const p of pods || []) {
    if (!byCourse.has(p.course_code)) byCourse.set(p.course_code, [])
    byCourse.get(p.course_code).push(p)
  }
  return [...byCourse.keys()].sort()
    .map(code => pickServingPod(byCourse.get(code)))
    .filter(Boolean)
}

/** Page past PostgREST's 1000-row default. Ordered, because offset paging without
 *  an ORDER BY can repeat or skip rows. */
async function fetchAllPodSentences (supabase, podIds, { withSplitArrays = false } = {}) {
  const cols = 'id, pod_id, scene_number, sentence_number, global_order, beat_label, speaker, ' +
    'target_text, known_text, target_audio_id, known_audio_id' +
    (withSplitArrays ? ', sentence_audio_ids, sentence_known_audio_ids, takeg_audio_ids, explainer_audio_id, note_audio_id' : '')
  // The pod script order (pod_id, global_order) is the product; readAllPages
  // appends its own order on id only as a tiebreak behind it.
  return readAllPages(() => supabase
    .from('listening_pod_sentences')
    .select(cols)
    .in('pod_id', podIds)
    .order('pod_id').order('global_order'), { pageSize: 1000 })
}

// GET /api/pod-scripts — the fleet index: every course that has a live SERVING
// pod, whatever its slug, each with the summary Tom scans (scenes, lines, cast,
// violation counts) so he can see which courses are worst without opening each
// one.
//
// IT NO LONGER ASSUMES A SLUG. Until 2026-09-03 this route defaulted to the
// literal `pod-1` while two thirds of the estate served an older core slug, so
// 45 of 67 courses read as EMPTY on this page. Nothing was broken; the default
// was simply wrong for two thirds of the estate. (Since Tom's ruling of
// 2026-09-13 every core pod IS `pod-1`; the resolution stays, because a course
// with no core pod must read as a named gap, not a guessed slug.) The serving
// slug is a PER-COURSE fact and is resolved the same
// way the player resolves it (pickServingSlug below), never defaulted to a
// literal. An explicit `?slug=` is still honoured verbatim, which is how a
// retired pod is read by name.
app.get('/api/pod-scripts', async (req, res) => {
  try {
    const askedSlug = req.query.slug ? String(req.query.slug) : null
    const track = req.query.track === 'known' ? 'known' : 'target'
    const supabase = supabaseClient.getClient()
    const { buildPodScript } = require('../tools/pods/pod-script-view.cjs')

    let query = supabase
      .from('listening_pods')
      .select('id, course_code, slug, title, speakers, pod_type, visibility')
      .order('course_code')
    // Without an explicit slug, ask for the whole serving family and let the
    // per-course resolver pick; with one, behave exactly as before.
    query = askedSlug ? query.eq('slug', askedSlug) : query.in('slug', SERVING_POD_SLUGS)
    const { data: pods, error: podsErr } = await query
    if (podsErr) throw podsErr

    const notRetired = (pods || []).filter(p => !RETIRED_SLUG.test(p.slug))
    const live = askedSlug ? notRetired : pickServingPodPerCourse(notRetired)
    if (!live.length) return res.json({ slug: askedSlug, track, courses: [], errors: [] })

    const rows = await fetchAllPodSentences(supabase, live.map(p => p.id))
    const byPod = new Map(live.map(p => [p.id, []]))
    for (const r of rows) if (byPod.has(r.pod_id)) byPod.get(r.pod_id).push(r)

    const courses = []
    const errors = []
    for (const pod of live) {
      try {
        const view = buildPodScript({ pod, rows: byPod.get(pod.id) || [], track })
        courses.push({
          course_code: pod.course_code,
          pod_id: pod.id,
          slug: pod.slug,
          title: pod.title,
          summary: view.summary,
        })
      } catch (e) {
        // A course that fails to build is a NAMED gap, never a silent omission.
        errors.push({ course_code: pod.course_code, pod_id: pod.id, error: e?.message || String(e) })
        logger.error(`[Pod scripts] ${pod.id}: ${e?.message || e}`)
      }
    }
    res.json({ slug: askedSlug, track, courses, errors })
  } catch (err) {
    logger.error(`[Pod scripts index] ${err.message}`)
    res.status(500).json({ error: err.message })
  }
})

// GET /api/pod-scripts/:courseCode — one course's script, scene by scene, in
// playing order, with each line's character, voice (name + gender), target and
// known text, and its casting violations already marked.
//
//   ?slug=   omitted → the slug this course actually serves, resolved per
//            course (`pod-1`); pass a retired slug to read it by name
//   ?track=  target (default) | known
//   ?clips=0 skip the clip load. ON by default since 2026-08-24: Tom — "this is
//            pointless unless I can actually hear it … I need the clips right
//            there, that the DB is expecting the app to play". Playback is the
//            point of the page, so the clips are not an option you turn on; the
//            switch only exists to make the text-only read cheap.
//
// The clip load also reads audio_revision, because the learner app addresses a
// revised clip as `<uuid>.v<N>` and a bare uuid means "current". Hand the view
// anything else and Tom hears a clip that may already have been replaced —
// which is the exact complaint this page exists to answer.
app.get('/api/pod-scripts/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const track = req.query.track === 'known' ? 'known' : 'target'
    const wantClips = !(req.query.clips === '0' || req.query.clips === 'false')
    const supabase = supabaseClient.getClient()
    const { buildPodScript } = require('../tools/pods/pod-script-view.cjs')

    // No `?slug=` means "the pod this course serves" — resolved, not assumed.
    const slug = req.query.slug ? String(req.query.slug) : await fetchServingSlug(supabase, courseCode)
    if (!slug) return res.status(404).json({ error: `${courseCode} has no serving core pod (looked for ${SERVING_POD_SLUGS.join(', ')})` })
    const podId = `${courseCode}:${slug}`

    const { data: pod, error: podErr } = await supabase
      .from('listening_pods')
      .select('id, course_code, slug, title, speakers, metadata, updated_at')
      .eq('id', podId).maybeSingle()
    if (podErr) throw podErr
    if (!pod) return res.status(404).json({ error: `Pod not found: ${podId}` })

    const rows = await fetchAllPodSentences(supabase, [podId], { withSplitArrays: wantClips })

    let clips = null
    if (wantClips) {
      const ids = new Set()
      for (const r of rows) {
        for (const f of ['target_audio_id', 'known_audio_id']) if (r[f]) ids.add(r[f])
        for (const f of ['sentence_audio_ids', 'sentence_known_audio_ids', 'takeg_audio_ids']) {
          for (const id of r[f] || []) if (id) ids.add(id)
        }
      }
      clips = {}
      const all = [...ids]
      // 100 ids per call, not 500: a uuid costs ~40 chars in the PostgREST query
      // string and 500 of them overruns the URL length limit. Measured on
      // ita_for_eng pod-1 (1,084 clips), a 500-id batch came back with 84 rows
      // and no usable error, which reads on the page as 969 dangling clips —
      // i.e. the page would have accused the DB of losing nearly every clip.
      for (let i = 0; i < all.length; i += 100) {
        let data, error
        try {
          ({ data, error } = await supabase
            .from('course_audio').select('id, text, voice_id, audio_revision, duration_ms').in('id', all.slice(i, i + 100)))
        } catch (e) {
          // A thrown fetch names WHICH batch and why, rather than reaching the
          // page as a bare "fetch failed" with a thousand clips unaccounted for.
          throw new Error(`clip batch ${i}–${i + 100} of ${all.length} failed: ${e.message}${e.cause ? ` (${e.cause.code || e.cause.message})` : ''}`)
        }
        if (error) throw error
        for (const c of data || []) clips[c.id] = { text: c.text, voice_id: c.voice_id, audio_revision: c.audio_revision, duration_ms: c.duration_ms }
      }
    }

    // Sibling pods (including any retired one) so the UI can offer them without
    // ever showing a retired pod as the live script by accident.
    const { data: siblings } = await supabase
      .from('listening_pods').select('slug, title').eq('course_code', courseCode).order('slug')

    const view = buildPodScript({ pod, rows, track, clips })
    res.json({
      ...view,
      updated_at: pod.updated_at,
      // Which database answered, and when: check-approved-cast.cjs refuses anything but live (cs #149).
      live_database: require('./shared/db-load-gate.cjs').isLiveRestUrl(`${process.env.SUPABASE_URL}/rest/v1/`),
      database_host: new URL(process.env.SUPABASE_URL).host,
      read_at: new Date().toISOString(),
      retired: RETIRED_SLUG.test(pod.slug),
      siblings: (siblings || []).map(s => ({ ...s, retired: RETIRED_SLUG.test(s.slug) })),
    })
  } catch (err) {
    logger.error(`[Pod script] ${err.message}`)
    res.status(500).json({ error: err.message })
  }
})

// POST /api/admin/pods/generate — create/extend a listening pod for a course by
// flexing the canonical scenarios (canonical_pod_scenarios) into the course's
// language pair via the Max-plan Claude CLI. Resumable: generates scenes within
// a wall-time budget and returns more_remaining; the UI calls again to continue.
// Generated sentences have no audio yet, so they're a reviewable/editable DRAFT
// until audio is run.
// Refuses to overwrite a pod that already has audio unless { force: true }.
//
// THE SLUG HAS NO DEFAULT (2026-09-02). It used to read
// `String(req.body?.slug || '<the serving slug>').trim()` — a caller could omit the single most
// dangerous parameter and land on a slug the player serves for ~68 courses, with
// force:true and mode:'full' in the same body wiping every sentence row first. Absent
// or blank slug is now a 400, and a serving destination is refused by the generator
// unless `serveNow: true` says the operator means it. Parsing and the refusal are pure
// and tested in ./pod-generate-guard.cjs; the serving rule itself lives once, in
// tools/pods/serving-slug.cjs, shared with clone-pod.
app.post('/api/admin/pods/generate', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const { parsePodGenerateRequest } = require('./pod-generate-guard.cjs')
  const parsed = parsePodGenerateRequest(req.body)
  if (parsed.error) return res.status(400).json({ error: parsed.error })
  const { courseCode, slug, canonicalSlug, force, mode, serveNow } = parsed
  try {
    const podGenerator = require('./pod-dialogue-generator.cjs')
    const r = await podGenerator.generatePodBatch({
      courseCode, podSlug: slug, canonicalSlug, force, mode, serveNow,
      deadlineMs: 45_000, maxScenes: 4, // bounded per call; UI loops until more_remaining=false
      log: (m) => logger.info('[PodGen] ' + m),
    })
    res.json({ ok: true, ...r })
  } catch (e) {
    logger.error('[PodGen] error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// POST /api/admin/pods/:courseCode/:slug/stage-draft — create a HELD topic pod
// whose every line is a DRAFT awaiting proofread, from text a human already
// wrote, with structure copied from a mirror pod. No audio, no cast, never a
// serving slug, never into a booth. The rules and their tests are in
// services/pod-stage-draft.cjs. DRY RUN unless "apply": true.
// Body: { mirror: "<course>:<slug>", lines: [{ id, target_text, known_text }], title?, apply? }
app.post('/api/admin/pods/:courseCode/:slug/stage-draft', async (req, res) => {
  // Pod work: an admin, or a signed agent key carrying pod:write (job #809).
  const admin = await requireAdminOrAgent(req, res, agentAdminIdentity.SCOPES.POD_WRITE)
  if (!admin) return
  const { parseStageDraftRequest, planStageDraft } = require('./pod-stage-draft.cjs')
  const parsed = parseStageDraftRequest(req.params.courseCode, req.params.slug, req.body)
  if (parsed.error) return res.status(400).json({ error: parsed.error })
  const podId = `${parsed.courseCode}:${parsed.slug}`
  try {
    const sb = supabaseClient.getClient()
    const [existing, mirrorPod, mirrorSentences, course] = await Promise.all([
      sb.from('listening_pods').select('id').eq('id', podId).maybeSingle(),
      sb.from('listening_pods').select('id, pod_type, title, scene, difficulty, speakers').eq('id', parsed.mirror).maybeSingle(),
      sb.from('listening_pod_sentences')
        .select('id, scene_number, sentence_number, global_order, beat_label, speaker, variant_key, glue_to_next, jump_in')
        .eq('pod_id', parsed.mirror).order('global_order').range(0, 9999),
      sb.from('courses').select('course_code, voice_config').eq('course_code', parsed.courseCode).maybeSingle(),
    ])
    for (const r of [existing, mirrorPod, mirrorSentences, course]) if (r.error) throw r.error
    if (!course.data) return res.status(404).json({ error: `course ${parsed.courseCode} not found` })
    const by = (req.agentAdmin && req.agentAdmin.agent) || admin.email || null
    const plan = planStageDraft(parsed, {
      existingPod: existing.data,
      mirrorPod: mirrorPod.data,
      mirrorSentences: mirrorSentences.data || [],
      podCast: (course.data.voice_config && course.data.voice_config.podCast) || {},
      by,
    })
    if (plan.error) return res.status(409).json({ error: plan.error })
    if (!parsed.apply) return res.json({ ok: true, dryRun: true, ...plan.summary, sample: plan.sentences.slice(0, 2) })

    const { error: podErr } = await sb.from('listening_pods').insert(plan.pod)
    if (podErr) throw podErr
    const { error: sErr } = await sb.from('listening_pod_sentences').insert(plan.sentences)
    if (sErr) {
      // No transaction through this client: take back the header row this
      // request just created, so a failed stage leaves nothing half-made.
      await sb.from('listening_pods').delete().eq('id', podId)
      throw sErr
    }
    const { count } = await sb.from('listening_pod_sentences')
      .select('*', { count: 'exact', head: true }).eq('pod_id', podId).eq('target_text_draft', true)
    logger.info(`[PodStageDraft] ${podId} staged by ${by}: ${count} draft lines, mirror ${parsed.mirror}`)
    res.json({ ok: true, dryRun: false, ...plan.summary, draftLinesInDb: count })
  } catch (e) {
    logger.error('[PodStageDraft] error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// POST /api/admin/pods/:courseCode/:slug/create-authored — create a HELD topic pod from text a human
// already WROTE AND APPROVED (no mirror needed, no re-writing), or append further lines to one this door
// made (append: true). No audio. Never a serving slug, never an overwrite. Rules in
// services/pod-create-authored.cjs (job #387·AN, Pod 2 North). DRY RUN unless "apply": true.
app.post('/api/admin/pods/:courseCode/:slug/create-authored', async (req, res) => {
  const admin = await requireAdminOrAgent(req, res, agentAdminIdentity.SCOPES.POD_WRITE)
  if (!admin) return
  const { parseCreateAuthoredRequest, planCreateAuthored } = require('./pod-create-authored.cjs')
  const parsed = parseCreateAuthoredRequest(req.params.courseCode, req.params.slug, req.body)
  if (parsed.error) return res.status(400).json({ error: parsed.error })
  const podId = `${parsed.courseCode}:${parsed.slug}`
  try {
    const sb = supabaseClient.getClient()
    const [existing, others, course, have] = await Promise.all([
      sb.from('listening_pods').select('id, speakers, metadata').eq('id', podId).maybeSingle(),
      sb.from('listening_pods').select('id, pod_order').eq('course_code', parsed.courseCode),
      sb.from('courses').select('course_code').eq('course_code', parsed.courseCode).maybeSingle(),
      sb.from('listening_pod_sentences').select('id, scene_number, sentence_number, global_order').eq('pod_id', podId).range(0, 9999),
    ])
    for (const r of [existing, others, course, have]) if (r.error) throw r.error
    if (!course.data) return res.status(404).json({ error: `course ${parsed.courseCode} not found` })
    const by = (req.agentAdmin && req.agentAdmin.agent) || admin.email || null
    const plan = planCreateAuthored(parsed, {
      existingPod: existing.data,
      existingSentences: have.data || [],
      otherPodOrders: (others.data || []).filter((p) => p.id !== podId).map((p) => p.pod_order).filter((n) => n != null),
      by,
    })
    if (plan.error) return res.status(409).json({ error: plan.error })
    if (!parsed.apply) return res.json({ ok: true, dryRun: true, ...plan.summary, sample: plan.sentences.slice(0, 2), undo: plan.undo })

    if (plan.pod) {
      const { error: podErr } = await sb.from('listening_pods').insert(plan.pod)
      if (podErr) throw podErr
    }
    const { error: sErr } = await sb.from('listening_pod_sentences').insert(plan.sentences)
    if (sErr) {
      // No transaction through this client: a fresh pod's header row is taken back so nothing is left half-made.
      if (plan.pod) await sb.from('listening_pods').delete().eq('id', podId)
      throw sErr
    }
    const { count } = await sb.from('listening_pod_sentences').select('*', { count: 'exact', head: true }).eq('pod_id', podId)
    logger.info(`[PodCreateAuthored] ${podId} ${parsed.append ? 'appended' : 'created'} by ${by}: +${plan.sentences.length} lines (now ${count}), approved by ${parsed.approvedBy}`)
    res.json({ ok: true, dryRun: false, ...plan.summary, linesInDb: count, undo: plan.undo })
  } catch (e) {
    logger.error('[PodCreateAuthored] error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// PATCH /api/admin/pod-sentences/:id — edit a generated pod sentence's text.
// Editing target/known text nulls its audio (the recorded audio no longer
// matches), same convention as the course-content tables — Phase 8 regenerates.
app.patch('/api/admin/pod-sentences/:id', async (req, res) => {
  // Pod work: an admin, or a signed agent key carrying pod:write (job #809). The
  // agent id is logged with the line it changed, below.
  const who = await requireAdminOrAgent(req, res, agentAdminIdentity.SCOPES.POD_WRITE)
  if (!who) return
  const id = String(req.params.id || '')
  const patch = {}
  // A side's SPLIT clips go with its text too (tools/pods/split-audio-inheritance.cjs: "Split audio belongs to a row's TEXT,
  // never to its SLOT … where it cannot be carried, the correct value is NULL — the player then falls back to the whole-turn
  // clip"). Job #799: this route used to null only the whole-turn pointer, so an edited line kept its old per-sentence clips,
  // which the player prefers — the learner would have heard the OLD words under the new text.
  if (typeof req.body?.target_text === 'string') { patch.target_text = req.body.target_text.trim(); patch.target_audio_id = null; patch.sentence_audio_ids = null; patch.takeg_audio_ids = null }
  if (typeof req.body?.known_text === 'string') { patch.known_text = req.body.known_text.trim(); patch.known_audio_id = null; patch.sentence_known_audio_ids = null }
  if (Object.keys(patch).length === 0) return res.status(400).json({ error: 'target_text or known_text required' })
  try {
    const sb = supabaseClient.getClient()
    // The three word maps cut up the TARGET line's own words, so they go when those words really change (cs #149): app
    // versions of about July to November 2026 build Drill's small chunks from them and would show the old words. With
    // empty maps those versions play the whole sentence. The same words handed back, or a known-only edit, leaves them.
    // This route acts on live lines too, so the old words and maps are filed in the edit record FIRST: no record, no clear.
    let mapsCleared = false
    let editEventId = null
    if ('target_text' in patch) {
      const { data: before, error: readErr } = await sb.from('listening_pod_sentences').select('id, pod_id, target_text, atom_map, atom_map_fine, window_known_map').eq('id', id).maybeSingle()
      if (readErr) throw readErr
      if (!before) return res.status(404).json({ error: `sentence not found: ${id}` })
      if (patch.target_text !== (before.target_text || '').trim()) {
        const { atom_map, atom_map_fine, window_known_map } = before
        if (atom_map != null || atom_map_fine != null || window_known_map != null) {
          const { data: pod, error: podErr } = await sb.from('listening_pods').select('course_code').eq('id', before.pod_id).maybeSingle()
          if (podErr) throw podErr
          if (!pod?.course_code) throw new Error(`no course found for ${before.pod_id}; nothing was changed`)
          const agent = req.agentAdmin && req.agentAdmin.agent
          const actorId = agent || who.id || who.email
          editEventId = await recordContentEdit(sb, {
            identity: { kind: agent ? 'agent' : 'human', id: actorId, label: agent || who.name || who.email || actorId, role: who.role || null, verified: !agent },
            courseCode: pod.course_code,
            surface: 'production-api:PATCH /api/admin/pod-sentences/:id',
            operation: 'pod-line-text',
            scope: { pod_id: before.pod_id, pod_sentence_ids: [id] },
            detail: { maps_cleared: true, new_target_text: patch.target_text, before: { target_text: before.target_text, atom_map, atom_map_fine, window_known_map } },
            requestId: req.headers['x-request-id'] || null,
            fromRequest: true,
          })
          mapsCleared = true
        }
        patch.atom_map = null; patch.atom_map_fine = null; patch.window_known_map = null
      }
    }
    const { data, error } = await sb.from('listening_pod_sentences').update(patch).eq('id', id).select('id, target_text, known_text').maybeSingle()
    if (error) throw error
    if (!data) return res.status(404).json({ error: `sentence not found: ${id}` })
    logger.info(`[PodSentence] ${id} edited by ${(req.agentAdmin && req.agentAdmin.agent) || who.email || who.id || '?'}: ${Object.keys(patch).filter((k) => k.endsWith('_text')).join(', ')}${mapsCleared ? `; maps cleared (old maps in edit record ${editEventId})` : ''}`)
    speakabilityGrid.invalidate()
    res.json({ ok: true, sentence: data, maps_cleared: mapsCleared, ...(mapsCleared ? { message: 'maps cleared', edit_event_id: editEventId } : {}) })
  } catch (e) {
    logger.error('[PodSentence] patch error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// POST /api/admin/pod-sentences/:id/clear-word-maps {apply} — empty the three word maps of a line whose words were changed
// before the edit route above did it (cs #149). HELD pods only: never a pod learners are served. Dry run unless apply is
// true; both answers carry the maps as they stood, so the caller saves the dry run's to a file before applying.
app.post('/api/admin/pod-sentences/:id/clear-word-maps', async (req, res) => {
  const who = await requireAdminOrAgent(req, res, agentAdminIdentity.SCOPES.POD_WRITE)
  if (!who) return
  const id = String(req.params.id || '')
  const apply = req.body?.apply === true
  try {
    const sb = supabaseClient.getClient()
    const { data: line, error } = await sb.from('listening_pod_sentences').select('id, pod_id, target_text, atom_map, atom_map_fine, window_known_map').eq('id', id).maybeSingle()
    if (error) throw error
    if (!line) return res.status(404).json({ error: `sentence not found: ${id}` })
    const { data: pod, error: podErr } = await sb.from('listening_pods').select('id, visibility').eq('id', line.pod_id).maybeSingle()
    if (podErr) throw podErr
    if (!pod || pod.visibility !== 'held') return res.status(409).json({ error: `${line.pod_id} is not a held pod; word maps are cleared on held copies only` })
    if (apply) {
      const { error: upErr } = await sb.from('listening_pod_sentences').update({ atom_map: null, atom_map_fine: null, window_known_map: null }).eq('id', id)
      if (upErr) throw upErr
      logger.info(`[PodSentence] ${id} word maps cleared by ${(req.agentAdmin && req.agentAdmin.agent) || who.email || who.id || '?'}`)
    }
    res.json({ ok: true, dryRun: !apply, before: line })
  } catch (e) {
    logger.error('[PodSentence] clear-word-maps error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// GET|POST /api/admin/pod-text-swaps — make-before-break pod word changes (job #551,
// voice-engine/pod-text-swaps.cjs). GET: where each swap stands and whether its take
// exists. POST {"apply":true}: apply every pending swap whose take already exists
// (the same one-statement text+audio write a booth take triggers); without apply,
// a dry run that is the GET. The booth applies them by itself; this is the fallback.
// A swap HELD FOR A SWITCH (waitForSwitch, job #512) is never applied by its take nor by a bare apply: it needs
// {"apply":true,"switch":["<sentenceId>", …]} naming it (or "switch":true for every held swap whose take exists).
async function podTextSwapsRoute(req, res) {
  const who = await requireAdmin(req, res)
  if (!who) return
  const apply = req.method === 'POST' && req.body && req.body.apply === true
  const sw = req.method === 'POST' && req.body ? req.body.switch : undefined
  if (sw !== undefined && sw !== true && !(Array.isArray(sw) && sw.every((x) => typeof x === 'string'))) {
    return res.status(400).json({ error: 'switch must be true or a list of sentence ids' })
  }
  const switched = sw === true ? true : Array.isArray(sw) ? new Set(sw) : null
  try {
    const swaps = await require('./voice-engine/recordist-queue.cjs').podTextSwapReport(supabaseClient.getClient(), { apply, switched, logger })
    if (apply) logger.info(`[PodSwap] admin apply by ${who.email || who.agentId || who.id || '?'}: ${swaps.filter((s) => s.applied && s.applied.length).length} applied`)
    res.json({ ok: true, apply, swaps })
  } catch (e) {
    logger.error('[PodSwap] route error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
}
app.get('/api/admin/pod-text-swaps', podTextSwapsRoute)
app.post('/api/admin/pod-text-swaps', podTextSwapsRoute)

// GET|POST /api/admin/phrase-text-swaps — practice phrases waiting on new words in both voices (cs #42,
// voice-engine/phrase-text-swaps.cjs). GET: where each stands. POST {"apply":true}: switch every waiting phrase whose
// two takes already exist (the same transaction a booth take triggers). The booth switches by itself; this is the fallback.
async function phraseTextSwapsRoute(req, res) {
  const who = await requireAdmin(req, res)
  if (!who) return
  const apply = req.method === 'POST' && !!req.body && req.body.apply === true
  try {
    const by = who.email || who.agentId || who.id || 'admin'
    const swaps = await require('./voice-engine/phrase-text-swaps.cjs').phraseTextSwapReport(supabaseClient.getClient(), { apply, by })
    if (swaps.some((s) => s.applied)) require('./voice-engine/recordist-queue.cjs').afterCourseContentEdit()
    res.json({ ok: true, apply, swaps })
  } catch (e) {
    logger.error('[PhraseSwap] route error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
}
app.get('/api/admin/phrase-text-swaps', phraseTextSwapsRoute)
app.post('/api/admin/phrase-text-swaps', phraseTextSwapsRoute)

// GET /api/admin/pods/:courseCode/audio-plan — what pod audio is missing.
// Thin passthrough to Phase 8's /plan-pods (port 3465). Optional ?slug=<slug>
// scopes to one pod (Phase 8's route takes a comma-separated ?pods=<id> list,
// where a pod id is `${courseCode}:${slug}`). Returns Phase 8's shape so the UI
// reads total_clips_to_generate + per-pod missing counts directly.
app.get('/api/admin/pods/:courseCode/audio-plan', async (req, res) => {
  if (!await requireAdminOrAgent(req, res, agentAdminIdentity.SCOPES.POD_WRITE)) return
  const { courseCode } = req.params
  const slug = req.query.slug ? String(req.query.slug).trim() : null
  try {
    let path = `/plan-pods/${courseCode}`
    if (slug) path += `?pods=${encodeURIComponent(`${courseCode}:${slug}`)}`
    const response = await proxyToPhase8('GET', path)
    logger.info(`[Pods audio-plan] ${courseCode}${slug ? ' (' + slug + ')' : ''}: ${response.status}`)
    res.status(response.status).json(response.data)
  } catch (e) {
    logger.error('[Pods audio-plan] error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// POST /api/admin/pods/:courseCode/clone | language-text | switchover — the
// committed pod tools (tools/pods/clone-pod.cjs, language-text-for-staged-pod.cjs,
// pod-switchover.cjs), run unchanged by Popty with Popty's database login, so an
// agent changes a pod through the API and never through a DB login of its own
// (job #809, r-2026-11-03-agents-act-on-popty-only-thr). DRY RUN unless
// "apply": true; body keys map to the tool's own flags, allow-listed, with every
// human-only escape hatch left out — services/shared/pod-tool-routes.cjs.
// Gate: an admin, or a signed agent key carrying pod:write.
{
  const { podToolRoute } = require('./shared/pod-tool-routes.cjs')
  const podToolDeps = {
    gate: (req, res) => requireAdminOrAgent(req, res, agentAdminIdentity.SCOPES.POD_WRITE),
    databaseUrl: () => require('./shared/round-index-refresh.cjs').databaseUrl(), // owner login via ROUND_INDEX_ENV_PSQL on the unit
    logger,
  }
  for (const tool of ['clone', 'language-text', 'switchover']) {
    app.post(`/api/admin/pods/:courseCode/${tool}`, podToolRoute(tool, podToolDeps))
  }
}

// POST /api/admin/pods/:courseCode/generate-audio — fill MISSING pod audio.
// Thin passthrough to Phase 8's /generate-pods (port 3465). Body may carry
// { pod_ids?: string[], roles?, concurrency? }; Phase 8 only generates clips
// whose audio_id is null, so this never deletes or overwrites existing audio.
// Returns Phase 8's shape ({ generated, reused, failed, total, ... }).
app.post('/api/admin/pods/:courseCode/generate-audio', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const { courseCode } = req.params
  try {
    const response = await proxyToPhase8('POST', `/generate-pods/${courseCode}`, req.body || {})
    logger.info(`[Pods generate-audio] ${courseCode}: ${response.status} (generated=${response.data?.generated}, failed=${response.data?.failed})`)
    res.status(response.status).json(response.data)
  } catch (e) {
    logger.error('[Pods generate-audio] error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// GET /api/admin/canonical-pods — which canonical pod scripts exist, with their
// size. Course-free by design: the Script Lab reaches the canonical scripts
// without a course ever being named (Tom, 2026-08-30 — "I want a single place I
// can edit the canonical scripts for the pods").
app.get('/api/admin/canonical-pods', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  try {
    const sb = supabaseClient.getClient()
    const byslug = new Map()
    const rows = await readAllPages(() => sb.from('canonical_pod_scenarios')
      .select('pod_slug, scene_number'), { pageSize: 1000 })
    for (const r of rows) {
      if (!byslug.has(r.pod_slug)) byslug.set(r.pod_slug, { slug: r.pod_slug, lines: 0, scenes: new Set() })
      const e = byslug.get(r.pod_slug)
      e.lines++
      e.scenes.add(r.scene_number)
    }
    const pods = [...byslug.values()]
      .map(e => ({ slug: e.slug, lines: e.lines, scenes: e.scenes.size }))
      .sort((a, b) => a.slug.localeCompare(b.slug))
    res.json({ pods })
  } catch (e) {
    logger.error('[CanonicalPods] index error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// GET /api/admin/canonical-pods/:slug — the language-neutral English scenarios
// (the editable source the generator flexes per course).
app.get('/api/admin/canonical-pods/:slug', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  try {
    const sb = supabaseClient.getClient()
    const slug = String(req.params.slug || 'pod-1')
    const { data, error } = await sb.from('canonical_pod_scenarios')
      .select('id, scene_number, scene_label, scene_title, scene_subtitle, sentence_number, global_order, speaker, english_text, target_text, target_lang, author_notes')
      .eq('pod_slug', slug).order('global_order', { ascending: true })
    if (error) throw error
    // The walk, in node-reference form, from the store beside the dialogue. The
    // live slate's walk lives in services/shared/metagraph/walks/pod-1.json and is
    // read on the client; a pod ingested from markdown carries its walk here
    // instead, so this is empty for pod-1 and the old read path is unchanged.
    const { data: walk, error: walkError } = await sb.from('canonical_pod_walk_steps')
      .select('id, walk_id, walk_name, scene_number, step_order, kind, node_id, declared_as, register, resolution, scenario_id, note')
      .eq('pod_slug', slug).order('scene_number', { ascending: true }).order('step_order', { ascending: true })
    if (walkError) throw walkError
    res.json({ slug, scenarios: data || [], walk: walk || [] })
  } catch (e) {
    logger.error('[CanonicalPods] list error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// PATCH /api/admin/canonical-pods/:id — edit a canonical scenario line (English
// + optional speaker/notes). This is the "Aran writes the English" surface.
app.patch('/api/admin/canonical-pods/:id', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const id = String(req.params.id || '')
  const patch = {}
  for (const k of ['english_text', 'speaker', 'author_notes']) {
    if (typeof req.body?.[k] === 'string') patch[k] = req.body[k]
  }
  if (Object.keys(patch).length === 0) return res.status(400).json({ error: 'nothing to update' })
  try {
    const sb = supabaseClient.getClient()
    const { data, error } = await sb.from('canonical_pod_scenarios').update(patch).eq('id', id).select('id, english_text, speaker, author_notes').maybeSingle()
    if (error) throw error
    if (!data) return res.status(404).json({ error: `canonical line not found: ${id}` })
    speakabilityGrid.invalidate()
    res.json({ ok: true, line: data })
  } catch (e) {
    logger.error('[CanonicalPods] patch error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// GET /api/canonical-seeds — the 668 language-neutral English seeds (the SSoT
// in the canonical_seeds table). Public read: this drives the docs/seeds page.
// Returns the shape that view renders: { id, seed_number, seed_id, canonical_id, source }.
app.get('/api/canonical-seeds', async (req, res) => {
  try {
    const sb = supabaseClient.getClient()
    const { data, error } = await sb.from('canonical_seeds')
      .select('id, seed_number, seed_id, canonical_id, source_text')
      .order('seed_number', { ascending: true })
    if (error) throw error
    const seeds = (data || []).map(r => ({
      id: r.id, seed_number: r.seed_number, seed_id: r.seed_id,
      canonical_id: r.canonical_id, source: r.source_text,
    }))
    res.json({ seeds, total: seeds.length })
  } catch (e) {
    logger.error('[CanonicalSeeds] list error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// GET /api/admin/speakability-grid — the Layers × shapes page (Metagraph's neighbour). GENERATED
// from the stored tags + the live seeds and pod lines on every read (30 s cache, dropped by the
// pod-text and seed write routes below), so a changed or new line shows as untagged, never guessed.
// Other pod-text writers (generator, recordist edit) need no wiring: the read is live.
app.get('/api/admin/speakability-grid', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  try {
    res.json(await speakabilityGrid.loadGrid(supabaseClient.getClient(), { fresh: req.query.fresh === '1' }))
  } catch (e) {
    logger.error('[SpeakabilityGrid] error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// PATCH /api/admin/canonical-seeds/:id — edit a canonical seed's English source.
// Admin-gated. Updates source_text only; re-translation is a separate pipeline
// step (editing the canonical does not auto-propagate to course translations).
app.patch('/api/admin/canonical-seeds/:id', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const id = String(req.params.id || '')
  const source = req.body?.source
  if (typeof source !== 'string' || !source.trim()) {
    return res.status(400).json({ error: 'source (non-empty string) required' })
  }
  try {
    const sb = supabaseClient.getClient()
    const { data, error } = await sb.from('canonical_seeds')
      .update({ source_text: source }).eq('id', id)
      .select('id, seed_id, source_text').maybeSingle()
    if (error) throw error
    if (!data) return res.status(404).json({ error: `seed not found: ${id}` })
    speakabilityGrid.invalidate()
    res.json({ ok: true, seed: { id: data.id, seed_id: data.seed_id, source: data.source_text } })
  } catch (e) {
    logger.error('[CanonicalSeeds] patch error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// Documentation API — lifted to services/docs-router.cjs (job #101), URLs
// unchanged; mounted here, at the same point in the chain it always sat.
app.use('/api/docs', require('./docs-router.cjs')({ supabaseClient, logger }))

// Get signed URL for audio playback
// Looks up s3_key from database for v13 audio, falls back to legacy path
// GET /api/production/audio/:uuid/stream
// A clip's bytes, resolved through course_audio.s3_key and 302'd to a signed URL.
//
// WHY THIS EXISTS. Popty used to build clip URLs by CONVENTION —
// `mastered/<row-id>.mp3` — in api.js getAudioStreamUrl and in the
// useScriptPlayer fallback. That convention held only while a clip's s3_key
// equalled its row id. The versioned no-holes swap deliberately breaks that:
// it keeps the ROW ID stable (so no holder FK moves and no hole opens) and
// writes a NEW s3_key. Every convention-built URL therefore kept serving the
// PRE-SWAP object, for ever — which is exactly why replaced clips sounded
// unchanged in the Audio Preview tool and the cycle player on 2026-08-07.
//
// Synchronous by design: it returns a URL a caller can assign straight to
// `audio.src`, so every existing call site is fixed by changing one string
// rather than by an async refactor of each player.
app.get('/api/production/audio/:uuid/stream', async (req, res) => {
  try {
    const { uuid } = req.params
    let s3Key = null
    if (supabaseClient.isInitialized()) {
      const supabase = supabaseClient.getClient()
      const { data } = await supabase
        .from('course_audio').select('s3_key').eq('id', uuid).maybeSingle()
      if (data?.s3_key) s3Key = data.s3_key
      if (!s3Key) {
        // TAKE FALLBACK (2026-08-19). Not every recorded take is a clip: a
        // script-mode SLOW read is deliberately never filed as course_audio
        // (services/script-take-filing.cjs), and a take whose filing failed has
        // bytes but no row. Both are things a recordist has just spoken and must
        // be able to play back — "there is no clip" is not an answer to "let me
        // hear that again". recording_provenance holds the take's s3_key in its
        // quality_notes context, keyed by the minted take uuid.
        //
        // READ-ONLY, and it files nothing: it makes existing bytes audible, it
        // does not create or backfill any course_audio row.
        const { data: takeRow } = await supabase
          .from('recording_provenance').select('quality_notes').eq('audio_uuid', uuid).maybeSingle()
        if (takeRow?.quality_notes && typeof takeRow.quality_notes === 'string' && takeRow.quality_notes[0] === '{') {
          try {
            const ctx = JSON.parse(takeRow.quality_notes)
            if (ctx?.s3_key) s3Key = ctx.s3_key
          } catch { /* a non-JSON quality_notes is an old plain-text row — no key to find */ }
        }
      }
    }
    if (!s3Key) return res.status(404).json({ error: `no course_audio row, recorded take or s3_key for ${uuid}` })
    if (s3Key.startsWith('pending/')) return res.status(409).json({ error: 'clip has no rendered audio yet' })
    const url = await s3Service.getAudioSignedUrl(uuid, 3600, { s3Key })
    // no-store: the signed URL expires, and a cached redirect would pin a
    // learner-invisible clip to a stale object after the next swap.
    res.set('Cache-Control', 'no-store')
    res.redirect(302, url)
  } catch (error) {
    serverError(res, 'Error streaming audio by id:', error)
  }
})

app.get('/api/production/:courseCode/audio/:uuid/url', async (req, res) => {
  try {
    const { courseCode, uuid } = req.params

    // The DB is authoritative for a clip's s3_key, and a caller's copy of it is
    // not. A regen keeps the ROW ID stable and writes a NEW s3_key (see the
    // /audio/:uuid/stream block above), so a page that loaded before the regen
    // holds a key pointing at the PRE-REGEN object — which is still on S3,
    // because make-before-break never deletes it. Trusting that key served the
    // old take back for ever and read as "my regenerated audio reverted"
    // (Deborah, eus_for_eng, 2026-08-12). Same failure the /stream endpoint was
    // built to kill on 2026-08-07; it survived here because this endpoint let
    // the client win. The query param is now only a fallback for a clip with no
    // row (legacy paths), never an override of one that has.
    let s3Key = null

    if (supabaseClient.isInitialized()) {
      const supabase = supabaseClient.getClient()
      const { data: audioData } = await supabase
        .from('course_audio')
        .select('s3_key')
        .eq('id', uuid)
        .maybeSingle()

      if (audioData?.s3_key) {
        s3Key = audioData.s3_key
      }
    }

    if (!s3Key) s3Key = req.query.s3Key || null

    // Generate signed URL (uses s3_key if available, otherwise legacy path)
    const url = await s3Service.getAudioSignedUrl(uuid, 3600, { s3Key })
    res.json({ url })
  } catch (error) {
    serverError(res, 'Error generating signed URL:', error)
  }
})

// Check audio file exists
app.get('/api/production/:courseCode/audio/:uuid/exists', async (req, res) => {
  try {
    const { uuid } = req.params
    const exists = await s3Service.audioFileExists(uuid)
    res.json({ exists })
  } catch (error) {
    serverError(res, 'Error checking audio existence:', error)
  }
})

// Get audio URL by text lookup
// Used by CyclePlayer and ScriptViewer to find audio for phrases
// v13 Schema: course_audio (flat table with text, course_code, role, s3_key)
app.get('/api/production/:courseCode/audio/by-text', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { text, role = 'target1' } = req.query

    if (!text) {
      return res.status(400).json({ error: 'text parameter required' })
    }

    const supabase = supabaseClient.getClient()
    if (!supabase) {
      return res.status(500).json({ error: 'Database not initialized' })
    }

    // v13: Query course_audio directly (flat table, no joins needed)
    const normalizedText = normalizeForAudio(text.toString())
    // Fallback: strip all punctuation for legacy records with inconsistent normalization
    const PUNCT_REGEX = /[。？！、，.!?,;:()（）「」『』\[\]…—–\-]+/g
    const strippedText = normalizedText.replace(PUNCT_REGEX, '').trim()

    const { data: audioData, error: audioError } = await supabase
      .from('course_audio')
      .select('id, s3_key, voice_id, role')
      .eq('course_code', courseCode)
      .eq('text_normalized', normalizedText)
      .eq('role', role)
      .single()

    if (audioError || !audioData) {
      // Try without role filter and find best match
      const { data: anyAudio } = await supabase
        .from('course_audio')
        .select('id, s3_key, voice_id, role')
        .eq('course_code', courseCode)
        .eq('text_normalized', normalizedText)
        .limit(1)
        .single()

      if (!anyAudio && strippedText !== normalizedText) {
        // Fallback: try punctuation-stripped text (handles 你想。 → 你想 mismatch)
        const { data: strippedAudio } = await supabase
          .from('course_audio')
          .select('id, s3_key, voice_id, role')
          .eq('course_code', courseCode)
          .eq('text_normalized', strippedText)
          .eq('role', role)
          .single()

        if (strippedAudio) {
          const url = await s3Service.getAudioSignedUrl(strippedAudio.id, 3600, { s3Key: strippedAudio.s3_key })
          return res.json({ url, uuid: strippedAudio.id, role: strippedAudio.role })
        }

        // Try stripped text without role filter
        const { data: strippedAny } = await supabase
          .from('course_audio')
          .select('id, s3_key, voice_id, role')
          .eq('course_code', courseCode)
          .eq('text_normalized', strippedText)
          .limit(1)
          .single()

        if (strippedAny) {
          const url = await s3Service.getAudioSignedUrl(strippedAny.id, 3600, { s3Key: strippedAny.s3_key })
          return res.json({ url, uuid: strippedAny.id, role: strippedAny.role })
        }
      }

      if (!anyAudio) {
        return res.status(404).json({ error: `Audio not found for text in course ${courseCode}` })
      }

      // Use the fallback audio
      const url = await s3Service.getAudioSignedUrl(anyAudio.id, 3600, { s3Key: anyAudio.s3_key })
      return res.json({ url, uuid: anyAudio.id, role: anyAudio.role })
    }

    // Get signed URL using s3_key from database
    const url = await s3Service.getAudioSignedUrl(audioData.id, 3600, { s3Key: audioData.s3_key })
    res.json({ url, uuid: audioData.id })
  } catch (error) {
    serverError(res, 'Error fetching audio by text:', error)
  }
})

// Upload human recording
// POST /api/production/:courseCode/recording/upload
//
// Extracted from its route closure so the recordist surface
// (/api/recording/voice/:voiceId/take, services/voice-engine/recordist-router.cjs)
// can hand a take to THIS handler instead of growing a second uploader. The
// recordist route adapts its multipart body into the shape below and calls
// handleRecordingUpload directly — which is what keeps raw/{UUID}.{ext}
// archive-before-process, the two refusals, provenance and pod registration
// identical on both surfaces, with one set of tests over them.
async function handleRecordingUpload(req, res) {
  try {
    const { courseCode } = req.params
    const {
      uuid,
      audioData,
      metadata = {},
      provenance = {},
      mimeType = DEFAULT_UPLOAD_MIME
    } = req.body

    // Script-mode takes (new-course autocue) have no pre-existing audio identity;
    // regeneration-mode takes re-record an existing course_audio row by real uuid.
    // Pod-mode takes (dialogue autocue) carry pod identity in metadata — a NEW
    // course_audio row is minted and the pod sentence FK re-pointed at commit.
    const isPodMode = podsRegistration.isPodModeUpload(metadata)
    const isScriptMode = !isPodMode && isScriptModeUpload(uuid, metadata)

    if (!audioData || (!uuid && !isScriptMode && !isPodMode)) {
      return res.status(400).json({ error: 'uuid and audioData required' })
    }

    // Script mode: mint the take's identity server-side and store at the canon
    // prefix. Client-fabricated ids (script-0..N) produced one global key per index
    // (ssiborg-assets/mastered/script-0.mp3) shared across every course, session
    // and voice — later sessions PUT over earlier ones.
    // Every take gets a FRESH object key — an existing S3 object is never PUT over.
    // Regeneration mode: the course_audio row keeps its id; its s3_key moves to the
    // fresh key after upload (the old object stays at the old key for reversibility).
    const audioId = (isScriptMode || isPodMode) ? crypto.randomUUID().toUpperCase() : uuid
    const s3KeyUuid = isScriptMode ? audioId : crypto.randomUUID().toUpperCase()
    const s3Key = `mastered/${s3KeyUuid}.mp3`

    // Pod mode: validate identity + resolve the cast voice BEFORE the S3 PUT
    // (same principle as the regeneration lookup below — a bad sentenceId must
    // never orphan bytes). voice_id resolves SERVER-side from
    // voice_config.podCast (client metadata.voiceId advisory).
    let podContext = null
    if (isPodMode) {
      if (!supabaseClient.isInitialized()) {
        return res.status(503).json({ error: 'Supabase not initialized — pod recordings cannot be registered' })
      }
      const prep = await podsRegistration.preparePodRegistration({
        supabase: supabaseClient.getClient(), courseCode, metadata, logger,
        // Set ONLY by the recordist surface, which resolved the voice from
        // language_recording_policy before it got here (req.recordistVoiceId).
        // Absent on every other caller, so the cast stays authoritative there.
        forcedVoiceId: req.recordistVoiceId || null
      })
      if (prep.error) return res.status(prep.status || 400).json({ error: prep.error })
      podContext = prep.context
    }

    // Regeneration mode re-records an existing course_audio row — look it up
    // BEFORE the S3 PUT so a bad uuid can't orphan bytes.
    let existingRow = null
    if (!isScriptMode && !isPodMode && supabaseClient.isInitialized()) {
      const { data: row, error: rowError } = await supabaseClient.getClient()
        .from('course_audio')
        .select('id, s3_key, origin, voice_id')
        .eq('id', uuid)
        .eq('course_code', courseCode)
        .maybeSingle()
      if (rowError) {
        if (rowError.code === '22P02') {
          return res.status(400).json({ error: `Invalid course_audio uuid: ${uuid}` })
        }
        throw rowError
      }
      if (!row) {
        return res.status(404).json({ error: `No course_audio row ${uuid} in ${courseCode}` })
      }
      existingRow = row
    }

    // A RE-CLEAN names the take it was made from (provenance.reclean_of, sent by
    // tools/audio/take-reclean.cjs). It is filed as a new REVISION of that take —
    // see recleanTakeContext — so it must be checked BEFORE any bytes go up: the
    // clip has to still hold that take's own bytes, or the re-clean would overrule
    // a later take. Regeneration mode only; script/pod uploads never carry it.
    let recleanSource = null
    const recleanOf = provenance && (provenance.reclean_of || provenance.recleanOf)
    if (recleanOf) {
      if (!existingRow) return res.status(400).json({ error: 'reclean_of needs a regeneration-mode upload (uuid = the clip row)' })
      const ids = [...new Set([String(recleanOf), String(recleanOf).toUpperCase(), String(recleanOf).toLowerCase()])]
      const { data: srcRows, error: srcErr } = await supabaseClient.getClient()
        .from('recording_provenance').select('*').in('audio_uuid', ids)
      if (srcErr) return res.status(503).json({ error: `reclean source read failed: ${srcErr.message}` })
      const srcRow = (srcRows || [])[0] || null
      let srcCtx = null
      try { srcCtx = srcRow && typeof srcRow.quality_notes === 'string' && srcRow.quality_notes[0] === '{' ? JSON.parse(srcRow.quality_notes) : null } catch { srcCtx = null }
      const refusal = recleanSourceRefusal({ sourceCtx: srcCtx, clipS3Key: existingRow.s3_key })
      if (refusal) return res.status(refusal.status).json(refusal)
      recleanSource = { row: srcRow, ctx: srcCtx, uuid: srcRow.audio_uuid }
    }

    // Decode base64 audio data
    if (provenance.enhance_rebuild && (!recleanSource || !require('./shared/post-trim-enhance.cjs').enhancerForTake({
      voiceId: existingRow?.voice_id,
      recordingDevice: provenance.recording_device || provenance.recordingDevice,
      readStyle: readStyleForTake(metadata)
    }))) {
      return res.status(409).json({ error: 'enhancement rebuild needs an eligible take revision and the enabled runtime', reason: 'enhancement_not_enabled' })
    }
    let enhanceReferenceLufs = null
    if (provenance.enhance_rebuild) {
      const previous = await fetch(await s3Service.getAudioSignedUrl(null, 3600, { s3Key: existingRow.s3_key }))
      if (!previous.ok) return res.status(503).json({ error: 'cannot read the previous master for the volume comparison' })
      const measured = await require('./audio-intelligence/tiers/loudness.cjs').measure(Buffer.from(await previous.arrayBuffer()))
      if (!measured.measured) return res.status(503).json({ error: 'cannot measure the previous master for the volume comparison' })
      enhanceReferenceLufs = measured.lufs
    }
    const rawBuffer = Buffer.from(audioData, 'base64')
    logger.log(`[Upload] Received ${rawBuffer.length} bytes for ${audioId}${isScriptMode ? ' (script mode, server-minted)' : ''}`)

    // The silent-take floor (MIN_TAKE_MS, recording-upload-helpers.cjs), enforced inside
    // retainAndProcessTake below.

    // RETAIN THE RAW TAKE, THEN PROCESS — the order is deliberate and load-bearing.
    //
    // Until now the raw container lived only in this request-local buffer and was
    // gone the moment the handler returned; only the processed MP3 was ever PUT.
    // That is why the originals of 107 butchered Welsh clips do not exist anywhere
    // in ssi-audio-stage (T-20 post-mortem): every destructive step in the chain
    // had no undo. A voice actor's take is irreplaceable — archive it first.
    //
    // The archive write happens BEFORE processing so that even a take this handler
    // goes on to REFUSE (unprocessable, or nothing audible after the trim — both
    // below, both unchanged) still has its original kept. A refused take is exactly
    // the one someone will want to recover or diagnose. Orphans under raw/ are
    // acceptable and wanted; orphans under mastered/ are not, which is why the two
    // refusals still sit before the mastered PUT.
    //
    // A failed archive write does NOT fail the take (retainAndProcessTake swallows
    // and logs it) — losing the upload because the archive PUT failed would be
    // worse than the problem being solved.
    if (req.boothMarks) req.boothMarks('pre')
    logger.log(`[Upload] Retaining raw take + processing (mimeType: ${mimeType})...`)
    const take = await retainAndProcessTake({
      rawBuffer,
      mimeType,
      s3KeyUuid,
      audioId,
      minTakeMs: MIN_TAKE_MS,
      logger,
      retainRaw: ({ rawKey, buffer, contentType }) => s3Service.uploadRawTake({
        key: rawKey,
        buffer,
        contentType,
        metadata: {
          courseCode,
          audioId,
          masteredKey: s3Key,
          mimeType,
          via: 'recording'
        }
      }),
      // A GAPPED take is protected in the middle (readStyleForTake, recording-upload-helpers.cjs).
      readStyle: readStyleForTake(metadata),
      recordingDevice: provenance.recording_device || provenance.recordingDevice || null,
      voiceId: req.recordistVoiceId || podContext?.voiceId || existingRow?.voice_id || null,
      enhanceBackground: req.enhanceBackground === true,
      // A take saves at once as its plain master; Resemble follows from the queue (cs #621).
      processRecording: (buffer, options) => audioProcessor.processRecordingBuffer(buffer, { ...options, enhanceReferenceLufs,
        cutSec: req.enhanceCutSec || null, ...(req.enhanceBackground ? {} : { enhanceTrimmed: null }) })
    })

    const rawKey = take.rawKey
    const { audioMeta } = take
    const enhanceVoice = req.recordistVoiceId || podContext?.voiceId || existingRow?.voice_id || null
    const enhanceQueued = !req.enhanceBackground && !!audioMeta.processed && require('./shared/post-trim-enhance.cjs').shouldEnhance(enhanceVoice) &&
      readStyleForTake(metadata) === 'natural'
    if (enhanceQueued) audioMeta.enhance = { applied: false, state: 'queued' } // not finished until the queue says so

    // A rebuild that cannot improve this take leaves its existing revision in place.
    // A fresh recording still saves normally through the plain-master fallback.
    if (req.enhanceBackground && recleanSource && audioMeta.enhance && !audioMeta.enhance.applied) {
      return res.json({ success: true, skipped: true, reason: audioMeta.enhance.reason,
        audioId, audioProcessing: audioMeta, s3Key: existingRow.s3_key })
    }

    // Both refusals are the pre-existing ones, verbatim: unprocessable audio (500)
    // and a take that trimmed down to nothing (422). They still fire BEFORE the
    // mastered PUT — the raw is already archived by this point, and the response
    // now carries its key so a refused take is recoverable.
    if (take.refused) {
      return res.status(take.refused.status).json(take.refused.body)
    }
    const processedBuffer = take.processedBuffer

    // THE THREE REFUSAL GATES on the processed take — speech content, steady noise, boundaries —
    // in refuseProcessedTake (recording-upload-helpers.cjs), where the sample gate's recorder hash
    // covers them. Same order, same outcomes: refuse BEFORE the S3 PUT, raw already archived,
    // an UNCHECKED result logged and let through.
    const gateText = takeGateText(metadata, podContext)
    let roomMeasures = null
    if (req.boothMarks) req.boothMarks('archive+master')
    let gateRefusal = await refuseProcessedTake({ speechGate: speechGateForLine(speechGate, req.recordistLineId), processedBuffer, audioMeta, gateText, courseCode, kind: metadata.kind, audioId, rawKey, rawBuffer, mimeType, device: provenance.recording_device || provenance.recordingDevice || null, logger, onMeasured: (m) => { roomMeasures = m } })
    // A CUT-OFF SOMEBODY HAS ALREADY HEARD AND ACCEPTED (cs #207·AI, Kai 16 Nov on the June angry-eyes
    // takes: "They mostly cut off at the end. I think you can use them for now"). Only the in-tray
    // (add-recording) can set req.acceptBoundaryCut, in-process, with a named person and basis; the
    // booth cannot. It waives the BOUNDARY verdict alone: speech and steady-noise run first and still refuse.
    if (gateRefusal && gateRefusal.body && gateRefusal.body.truncated && req.acceptBoundaryCut) {
      logger.warn(`[Upload] boundary refusal WAIVED for ${audioId} (${gateRefusal.body.reason}) by ${req.acceptBoundaryCut.by}: ${req.acceptBoundaryCut.basis} ${JSON.stringify(gateRefusal.body.detail)}`)
      gateRefusal = null
    }
    // A ROOM A NAMED REVIEWER HAS HEARD AND ACCEPTED (cs #916, Tom 2 Dec: "explicitly accepted by a named
    // reviewer (not the recorder clicking past)"). Same shape as the boundary waiver: only the in-tray
    // (add-recording) sets req.acceptRoomQuality, in-process, with { by, basis }; the booth cannot, so the
    // recorder can never accept their own room. It waives the ROOM verdict alone, which runs last.
    if (gateRefusal && gateRefusal.body && gateRefusal.body.roomQuality && req.acceptRoomQuality) {
      logger.warn(`[Upload] room-quality refusal WAIVED for ${audioId} (${gateRefusal.body.reason}) by ${req.acceptRoomQuality.by}: ${req.acceptRoomQuality.basis} ${JSON.stringify(gateRefusal.body.detail)}`)
      gateRefusal = null
    }
    if (gateRefusal) {
      return res.status(gateRefusal.status).json(gateRefusal.body)
    }
    if (req.boothMarks) req.boothMarks('gate')
    // A TAKE FAR BELOW THIS SPEAKER'S USUAL (cs #13·AO): saved, but flagged to the booth on this very
    // answer and to the owner's Watson. Booth takes only (req.recordistVoiceId). Never refuses.
    let qualityDrop = null
    if (roomMeasures && req.recordistVoiceId) {
      qualityDrop = await sharedTakeQualityDrift({ s3: s3Service, logger }).checkTake({
        voiceId: req.recordistVoiceId, measures: roomMeasures, rawKey, audioId,
        device: provenance.recording_device || provenance.recordingDevice || null,
      })
    }

    if (req.boothMarks) req.boothMarks('drift')
    // No speech-to-text on a human recording, ever (Tom, 2026-11-07,
    // r-2026-11-07-whisper-is-never-used-to-check). The gates above measure the take and refuse it
    // instantly; whether it says the right words is a person's ear.

    // Upload processed audio to S3 at the canon mastered/{UUID}.mp3 key.
    // S3 user metadata rides in HTTP headers with a 2KB total cap — long target
    // text and chunk maps percent-encode at ~6-9 bytes per non-Latin char and
    // would 400 the PUT. Supabase (recording_provenance) holds the truth; keep
    // only short identifiers on the object.
    const { text: _metaText, spokenText: _metaSpoken, chunksString: _metaChunks, chunkBoundariesMs: _metaBounds, ...s3SafeMetadata } = metadata
    const result = await s3Service.uploadRecording(courseCode, audioId, processedBuffer, {
      ...s3SafeMetadata,
      recordedBy: 'human',
      via: 'recording',
      audioProcessing: audioMeta,
      // Pointer to this clip's untouched original (raw/{UUID}.{ext}). A short
      // key, never text — S3 caps TOTAL user metadata at 2KB. Null when the
      // archive write failed, so the object never claims an original it lacks.
      rawKey: rawKey || null
    }, { s3Key })

    // Regeneration mode: repoint the course_audio row at the fresh human take.
    // origin='human' marks it precious (allowed by the live CHECK: 'tts'|'human').
    // The old s3_key is recorded in recording_provenance below for reversibility.
    if (existingRow) {
      // VERSIONED. A retake replaces the bytes under an unchanged row id, and
      // the learner's address for that clip is <uuid>.v<audio_revision> — held
      // in the browser cache under `immutable` and in player-vue's IndexedDB
      // under the bare ref string. Repointing s3_key without bumping the
      // revision means the recordist hears their new take and every learner who
      // already played the old one never does. Same versioned swap the repair
      // panel and the reuse-first render use.
      const swap = await swapClipInPlace({
        supabase: supabaseClient.getClient(),
        audioId: uuid,
        newS3Key: s3Key,
        durationMs: (audioMeta.processed && audioMeta.durationMs) ? audioMeta.durationMs : null,
        fileSizeBytes: (audioMeta.processed && audioMeta.durationMs) ? processedBuffer.length : null,
        patch: { origin: 'human' },
        expectedS3Key: recleanSource ? existingRow.s3_key : undefined,
        source: 'recordist-retake',
        acceptedBy: 'production-api /upload (recording)',
        reason: 'human retake replacing an existing clip',
      })
      logger.log(`[Upload] course_audio ${uuid} repointed ${existingRow.s3_key} -> ${s3Key} (origin=human, revision ${swap.previousRevision} -> ${swap.revision})`)
    }

    if (req.boothMarks) req.boothMarks('s3')
    // Pod mode: register the human take (course_audio upsert, origin='human',
    // role per kind — recon §1) and re-point the sentence's audio FK explicitly
    // (recon §2: the autolink trigger never touches listening_pod_sentences).
    // Re-record = new/repointed row + re-point; the old take's row and S3
    // object are kept (replaced ids recorded in provenance below).
    let podResult = null
    if (isPodMode && podContext) {
      podResult = await podsRegistration.commitPodRegistration({
        supabase: supabaseClient.getClient(),
        courseCode,
        context: podContext,
        s3Key,
        durationMs: (audioMeta.processed && audioMeta.durationMs) ? audioMeta.durationMs : null,
        fileSizeBytes: processedBuffer.length,
        // Client-supplied capture time, read straight off the raw body (before
        // normalizeProvenance() below) so the stale-take guard can run before
        // an older recording clobbers a newer one already on this line.
        recordedAt: (provenance && (provenance.recorded_at || provenance.recordedAt)) || null,
        logger
      })
    }

    // Which voice this take belongs to, resolved SERVER-side from the course's
    // voice_config slot — the client's metadata.voiceId is advisory (used only
    // when the slot has no human voice assigned yet, e.g. recording ahead of
    // roster assignment). A slot still holding its TTS voice lends nothing:
    // see resolveTakeVoiceId.
    //
    // HOISTED (2026-08-19) out of the provenance block below, because script-mode
    // filing now needs it too and it must be resolved ONCE, from one place, so a
    // take's course_audio row and its provenance row can never name two different
    // voices. The course row is fetched here for the same reason: filing needs
    // its target_lang/known_lang, and one read serves both.
    let slotVoiceId = null
    //
    // A READ BLIP IS NOT "NO COURSE" (job #917, 2026-10-23): the error used to be ignored, so a
    // failed read looked like a missing course and the take was saved but filed as 'no_course'
    // with a 200. Now a failed read falls back to the last good row (10 min), and if there is none
    // the filing says 'course_read_failed', which the booth answers 503 so the phone resends.
    let courseRow = null
    let courseReadFailed = false
    if (supabaseClient.isInitialized()) {
      try {
        courseRow = await recordingCourseRows.read(`course:${courseCode}`, () => rowOrThrow(
          supabaseClient.getClient().from('courses').select('voice_config, target_lang, known_lang')
            .eq('course_code', courseCode).maybeSingle(),
          'course row read'))
      } catch (courseReadError) {
        courseReadFailed = true
        logger.warn('[Recording] course row read failed:', courseReadError.message)
      }
    }
    if (isPodMode && podContext) {
      // Pod mode already resolved the cast voice server-side in prepare
      // (voice_config.podCast[speaker] / podCast.__explainer__).
      slotVoiceId = podContext.voiceId
    } else {
      const slotRole = metadata?.role || null
      if (slotRole) {
        const resolved = resolveTakeVoiceId({
          voiceConfig: courseRow?.voice_config || null,
          role: slotRole,
          clientVoiceId: metadata?.voiceId || null
        })
        slotVoiceId = resolved.voiceId
        if (resolved.warning) logger.warn(`[Recording] ${resolved.warning}`)
      }
      if (!slotVoiceId && metadata?.voiceId) slotVoiceId = metadata.voiceId
    }
    // THE IN-TRAY (POST /api/audio/add-recording, job #703) sets this on the request
    // AFTER it has checked the named artist against the voices registry — same
    // shape as req.recordistVoiceId for pods. A recording added to the library
    // belongs to the artist who made it, whatever voice the home course casts on
    // that slot. Never read from the body: a client cannot name its own voice here.
    if (req.libraryArtistVoiceId) slotVoiceId = req.libraryArtistVoiceId

    // SCRIPT MODE: file the take as a course_audio row so it can actually be
    // served. Until 2026-08-19 this branch did not exist — script takes got
    // bytes in S3 and a provenance row and nothing that could play them back,
    // which is why 50 takes recorded on 2026-08-19 have no clip and why the
    // review screen's play button was dead. See services/script-take-filing.cjs
    // for why the slow cadence is deliberately not filed.
    //
    // Filing NEVER fails the upload: the bytes are already safe at s3Key and
    // refusing here would throw away a take to report a database problem. The
    // verdict rides back in the response instead, and the recorder shows it.
    // Who recorded this take: the authenticated user's email when a session token
    // is presented, else the client-sent recorded_by. Clients send snake_case
    // provenance keys; the old camelCase-only gate meant recording_provenance was
    // NEVER written (live: 0 rows ever).
    //
    // Resolved BEFORE filing, not after: a re-record now files through the
    // versioned swap, whose history column accepted_by is NOT NULL — so the
    // identity has to exist by the time the take is filed, not merely by the
    // time provenance is written. Nothing between here and its old position
    // read `prov`, so this is a pure hoist.
    const prov = normalizeProvenance(provenance)
    let recordedBy = prov.recordedBy || metadata.recordedBy || 'human'
    const authToken = req.headers.authorization?.replace('Bearer ', '')
    if (authToken) {
      try {
        const sessionUser = (await verifySupabaseJWT(authToken)) || (await authValidateSession(authToken))
        if (sessionUser?.email) recordedBy = sessionUser.email
      } catch (authErr) {
        // Endpoint is not auth-gated — fall back to the client-sent identity
      }
    }

    let scriptFiling = null
    if (isScriptMode && supabaseClient.isInitialized()) {
      const plan = planScriptTakeFiling({ metadata, voiceId: slotVoiceId, course: courseRow, courseReadFailed })
      scriptFiling = await fileScriptTake({
        supabase: supabaseClient.getClient(),
        courseCode,
        plan,
        s3Key,
        durationMs: (audioMeta.processed && audioMeta.durationMs) ? audioMeta.durationMs : null,
        recordedBy,
        logger
      })

      // ATTACH: a filed clip is a clip in the library; the item's FK is what
      // makes it play. Takes recorded from the course-order script carry their
      // item's identity, so the clip becomes that item's audio immediately —
      // the same three tables and nine columns TTS links through
      // (script-take-attach.cjs). A take with no item identity (the coverage
      // script) is filed exactly as before and simply isn't attached.
      if (scriptFiling?.filed) {
        const attachPlan = planAttach({ metadata, courseAudioId: scriptFiling.courseAudioId })
        const attachResult = await attachScriptTake({
          supabase: supabaseClient.getClient(),
          courseCode,
          plan: attachPlan,
          courseAudioId: scriptFiling.courseAudioId,
          logger
        })
        scriptFiling = { ...scriptFiling, attached: attachResult.attached, itemsLinked: attachResult.linked }
      }
    } else if (isScriptMode) {
      scriptFiling = {
        filed: false,
        courseAudioId: null,
        reason: 'no_database',
        deliberate: false,
        message: 'This take was saved to storage but the database was unreachable, so it was not filed as a clip and will not play back. Tell whoever runs the course build — the recording itself is safe.'
      }
      logger.error(`[ScriptTake] FILING SKIPPED for ${courseCode}: Supabase not initialized — take ${s3Key} has no course_audio row`)
    }

    if (req.boothMarks) req.boothMarks('filed') // course row read, clip row filed and attached (cs #948)
    // Update the sample flag in Supabase to mark as recorded.
    // Regeneration mode only: script-mode takes have no sample_flags row (their
    // identity is server-minted) and the insert here used to 500 the upload AFTER
    // the S3 PUT succeeded. QA-state failures must never fail an uploaded take.
    // Pod-mode takes also skip — pod sentences have no sample_flags row.
    if (supabaseClient.isInitialized()) {
      if (!isScriptMode && !isPodMode) {
        try {
          await supabaseClient.updateRecordingStatus(
            uuid,
            courseCode,
            'needs_review',
            `Recorded by ${recordedBy} at ${new Date().toISOString()}`,
            recordedBy
          )
        } catch (flagError) {
          logger.error('Error updating recording status (upload kept):', flagError)
        }
      }

      // Register the take in recording_provenance — who/when plus the aligner-critical
      // context (course, seed/phrase identity, chunks_string pause map, replaced
      // s3_key). The live table has no dedicated columns for that context, so it
      // rides in quality_notes as JSON. Keyed by the take's fresh S3 uuid so every
      // re-record gets its own row. voice_id was resolved above (hoisted so
      // filing and provenance can never disagree about the voice).
      // A re-clean is filed as a revision of its source take (recleanTakeContext): whole
      // inherited identity, cleaned key, and the source superseded by it below.
      const provenanceContext = recleanSource ? recleanTakeContext({
        sourceCtx: recleanSource.ctx,
        sourceUuid: recleanSource.uuid,
        s3Key,
        uploadRawKey: rawKey,
        courseAudioId: uuid,
        replacedS3Key: existingRow.s3_key,
        voiceId: slotVoiceId,
        recleanedBy: recordedBy,
        note: prov.recordingDevice || null,
        at: new Date().toISOString(),
      }) : buildProvenanceContext({
        courseCode,
        isScriptMode,
        metadata,
        provenance: prov,
        s3Key,
        rawS3Key: rawKey,
        courseAudioId: isPodMode
          ? (podResult ? podResult.audioRow.id : null)
          // Script mode now HAS a course_audio row (natural cadence), so the
          // provenance row names it — the join from a take to its clip used to
          // be an honest null here only because the clip did not exist.
          : (isScriptMode ? (scriptFiling?.courseAudioId || null) : (existingRow ? uuid : null)),
        replacedS3Key: isPodMode
          ? (podResult ? podResult.replacedS3Key : null)
          : (existingRow ? existingRow.s3_key : null),
        voiceId: slotVoiceId,
        pod: (isPodMode && podContext) ? {
          podId: podContext.podId,
          sentenceId: podContext.sentenceId,
          kind: podContext.kind,
          replacedAudioId: podResult ? podResult.replacedAudioId : podContext.replacedAudioId
        } : null
      })
      if (audioMeta.enhance) provenanceContext.enhance = audioMeta.enhance
      try {
        // The revision's who/when/consent are the SOURCE take's: it is still that person's read.
        const src = recleanSource ? recleanSource.row : null
        const inherited = src ? Object.fromEntries(RECLEAN_ROW_FIELDS.map((k) => [k, src[k]])) : null
        await supabaseClient.insertRecordingProvenance(inherited ? {
          audioUuid: s3KeyUuid,
          recordedBy: inherited.recorded_by,
          speakerNativeLanguage: inherited.speaker_native_language,
          speakerProficiency: inherited.speaker_proficiency,
          speakerAgeRange: inherited.speaker_age_range,
          speakerDialect: inherited.speaker_dialect,
          speakerRegion: inherited.speaker_region,
          recordedAt: inherited.recorded_at,
          recordingLocation: inherited.recording_location,
          recordingDevice: prov.recordingDevice,
          recordingEnvironment: inherited.recording_environment,
          speakerConsent: inherited.speaker_consent,
          consentFormRef: inherited.consent_form_ref,
          usageRights: inherited.usage_rights,
          qualityNotes: JSON.stringify(provenanceContext),
          retakeCount: inherited.retake_count || 0
        } : {
          audioUuid: s3KeyUuid,
          recordedBy,
          speakerNativeLanguage: prov.speakerNativeLanguage,
          speakerProficiency: prov.speakerProficiency,
          speakerAgeRange: prov.speakerAgeRange,
          speakerDialect: prov.speakerDialect,
          speakerRegion: prov.speakerRegion,
          recordedAt: prov.recordedAt || new Date().toISOString(),
          recordingLocation: prov.recordingLocation,
          recordingDevice: prov.recordingDevice,
          recordingEnvironment: prov.recordingEnvironment,
          speakerConsent: prov.speakerConsent !== undefined ? prov.speakerConsent : true,
          consentFormRef: prov.consentFormRef,
          usageRights: prov.usageRights,
          qualityNotes: JSON.stringify(provenanceContext),
          retakeCount: prov.retakeCount || 0
        })
        logger.log(`Provenance recorded for ${s3KeyUuid} (${provenanceContext.mode} mode)`)

        // A redo must actually retire what it replaced. Mark every earlier take
        // of this same line/cadence/voice as superseded by this one, so the take
        // the recordist rejected can never be selected again — regardless of
        // what their phone thought the time was. NOTHING IS DELETED: the
        // superseded takes keep their rows and their S3 objects.
        //
        // Best-effort on purpose. A take whose bytes are safely stored is worth
        // more than a tidy supersede ledger, so this never fails the upload; if
        // it does not manage to mark, the reader falls back to recency exactly
        // as before.
        try {
          // A re-clean retires exactly its source take — never "every earlier take of the
          // line", which could retire a later plugged-in take (supersedeTakeBy).
          const sup = recleanSource ? await takeSupersede.supersedeTakeBy(supabaseClient.getClient(), {
            audioUuid: recleanSource.uuid, by: s3KeyUuid, reason: 'reclean'
          }) : await takeSupersede.supersedeEarlierTakes(supabaseClient.getClient(), {
            courseCode,
            text: metadata.text || null,
            cadence: metadata.cadence || null,
            voiceId: slotVoiceId,
            role: metadata.role || null,
            audioUuid: s3KeyUuid
          })
          if (sup.superseded.length) {
            logger.log(`Superseded ${sup.superseded.length} earlier take(s) of this line by ${s3KeyUuid} (bytes kept)`)
          }
          if (sup.error) logger.error('Superseding earlier takes failed (upload kept):', sup.error)
        } catch (supersedeError) {
          logger.error('Superseding earlier takes threw (upload kept):', supersedeError)
        }
      } catch (provenanceError) {
        // Log error but don't fail the upload
        logger.error('Error inserting provenance metadata:', provenanceError)
        logger.error('Upload succeeded but provenance recording failed')
      }
    }

    if (req.boothMarks) req.boothMarks('provenance') // who/when row written, earlier takes superseded
    // Pod mode: the take's canonical identity is the course_audio row the
    // sentence FK now points at (clients carry this, not the minted s3 uuid).
    // Script mode: the course_audio row's id when the take was filed, so the
    // review screen's play button resolves through /api/production/audio/:uuid
    // /stream like every other clip in the estate. A take that was NOT filed
    // (the slow cadence, or a filing failure) falls back to the minted take
    // uuid, which that route resolves through recording_provenance — so the
    // recordist can always hear what they just recorded, filed or not.
    const responseUuid = (isPodMode && podResult)
      ? podResult.audioRow.id
      : (isScriptMode && scriptFiling?.courseAudioId) ? scriptFiling.courseAudioId : audioId

    if (enhanceQueued && s3Key && (!isScriptMode || scriptFiling?.courseAudioId)) {
      enhancementRunner.enqueue({ audioId: responseUuid, courseCode, voiceId: enhanceVoice })
    }

    // Emit recording_completed event
    io.to(`course:${courseCode}`).emit('recording_completed', {
      courseCode,
      uuid: responseUuid,
      metadata: {
        recordedAt: prov.recordedAt || new Date().toISOString(),
        recordedBy,
        via: 'recording',
        ...metadata
      }
    })

    res.json({
      success: true,
      // Script mode: the server-minted identity — clients must carry this, not script-N
      // Pod mode: the course_audio row id now linked on the pod sentence
      uuid: responseUuid,
      // SCRIPT MODE ONLY. Whether this take became a clip, and if not, why —
      // in words a recordist can act on. The recorder shows this; a `filed:
      // false` with `deliberate: false` is a warning they must not be able to
      // miss. Absent on pod/regeneration uploads, which have always filed.
      ...(scriptFiling ? { filing: scriptFiling } : {}),
      ...(isPodMode && podResult ? {
        pod: {
          podId: podContext.podId,
          sentenceId: podContext.sentenceId,
          kind: podContext.kind,
          audioId: podResult.audioRow.id,
          replacedAudioId: podResult.replacedAudioId,
          voiceId: podContext.voiceId
        }
      } : {}),
      s3Key: s3Key || null,
      rawKey: rawKey || null,
      ...(qualityDrop ? { qualityDrop } : {}),
      uploaded: true,
      audioProcessing: audioMeta.processed ? {
        durationMs: audioMeta.durationMs,
        format: audioMeta.format,
        sizeReduction: audioMeta.inputSize - audioMeta.outputSize,
        enhance: audioMeta.enhance || null,
        loudnessOutLufs: audioMeta.loudnessOutLufs
      } : null
    })
  } catch (error) {
    logger.error('Error uploading recording:', error)
    res.status(500).json({ error: error.message })
  }
}

app.post('/api/production/:courseCode/recording/upload', handleRecordingUpload)

// Helper function to proxy requests to Phase 8 Audio Generator (port 3465)
async function proxyToPhase8(method, path, body = null, extraHeaders = {}) {
  const http = require('http')

  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      // PHASE8_URL decides which phase8 this API talks to (staging API → :3495); default prod :3465.
      port: Number(new URL(process.env.PHASE8_URL || 'http://localhost:3465').port) || 3465,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...extraHeaders
      }
    }

    const req = http.request(options, (res) => {
      let data = ''

      res.on('data', (chunk) => {
        data += chunk
      })

      res.on('end', () => {
        try {
          const parsed = JSON.parse(data)
          resolve({ status: res.statusCode, data: parsed })
        } catch (error) {
          resolve({ status: res.statusCode, data })
        }
      })
    })

    req.on('error', (error) => {
      reject(error)
    })

    if (body) {
      req.write(JSON.stringify(body))
    }

    req.end()
  })
}

// NOTE: Audio Pipeline routes are defined at the bottom of this file (lines ~940+)
// They use axios with proper response transformation for the frontend

// Recording Queue: Get recording queue
// GET /api/production/:courseCode/recording/queue
app.get('/api/production/:courseCode/recording/queue', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { page = 1, pageSize = 20 } = req.query

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    logger.log(`Getting recording queue for ${courseCode}`)

    const result = await supabaseClient.getRecordingQueue(
      courseCode,
      parseInt(page),
      parseInt(pageSize)
    )

    res.json(result)
  } catch (error) {
    logger.error('Error getting recording queue:', error)
    res.status(500).json({ error: error.message })
  }
})

// Recording: Claim a sample for recording
// POST /api/production/:courseCode/recording/claim
// Body: { uuid, claimedBy }
app.post('/api/production/:courseCode/recording/claim', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { uuid, claimedBy } = req.body

    if (!uuid) {
      return res.status(400).json({ error: 'uuid is required' })
    }
    if (!claimedBy) {
      return res.status(400).json({ error: 'claimedBy is required' })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    logger.log(`${claimedBy} claiming sample ${uuid} for recording in ${courseCode}`)

    // Update status from 'flagged_human_needed' to 'in_recording'
    const updated = await supabaseClient.updateRecordingStatus(
      uuid,
      courseCode,
      'in_recording',
      `Claimed by ${claimedBy}`,
      claimedBy
    )

    // Emit WebSocket event
    io.to(`course:${courseCode}`).emit('recording_claimed', {
      courseCode,
      uuid,
      claimedBy,
      timestamp: new Date().toISOString()
    })

    res.json({
      success: true,
      sample: updated
    })
  } catch (error) {
    logger.error('Error claiming recording:', error)

    // Handle invalid transition
    if (error.message.includes('Invalid transition')) {
      return res.status(400).json({ error: error.message })
    }

    res.status(500).json({ error: error.message })
  }
})

// Recording: Release a claimed sample
// POST /api/production/:courseCode/recording/release
// Body: { uuid, releasedBy }
app.post('/api/production/:courseCode/recording/release', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { uuid, releasedBy } = req.body

    if (!uuid) {
      return res.status(400).json({ error: 'uuid is required' })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    logger.log(`${releasedBy || 'User'} releasing sample ${uuid} in ${courseCode}`)

    // Update status from 'in_recording' back to 'flagged_human_needed'
    const updated = await supabaseClient.updateRecordingStatus(
      uuid,
      courseCode,
      'flagged_human_needed',
      `Released by ${releasedBy || 'User'}`,
      releasedBy
    )

    // Emit WebSocket event
    io.to(`course:${courseCode}`).emit('recording_released', {
      courseCode,
      uuid,
      releasedBy,
      timestamp: new Date().toISOString()
    })

    res.json({
      success: true,
      sample: updated
    })
  } catch (error) {
    logger.error('Error releasing recording:', error)

    if (error.message.includes('Invalid transition')) {
      return res.status(400).json({ error: error.message })
    }

    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// REGENERATION ENDPOINTS
// =============================================================================

// Regeneration Queue: Get samples needing regeneration
// GET /api/production/:courseCode/regeneration/queue
app.get('/api/production/:courseCode/regeneration/queue', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Get flagged samples from audio_flags table (new simplified system)
    const flaggedSamples = await supabaseClient.getAudioFlagsWithDetails(courseCode)

    // Transform to match expected format
    const items = flaggedSamples.map(flag => ({
      uuid: flag.audio_uuid,
      status: flag.status,
      notes: flag.reason,
      flaggedBy: flag.flagged_by,
      flaggedAt: flag.created_at,
      regenCount: flag.regen_count || 0,
      audio: flag.audio
    }))

    // Group by role for UI display
    const byRole = { known: 0, target1: 0, target2: 0 }
    for (const item of items) {
      if (item.audio?.role && byRole[item.audio.role] !== undefined) {
        byRole[item.audio.role]++
      }
    }

    res.json({
      items,
      total: items.length,
      byRole
    })
  } catch (error) {
    serverError(res, 'Error fetching regeneration queue:', error)
  }
})

// Regeneration: Trigger regeneration for specific samples
// POST /api/production/:courseCode/regeneration/trigger
app.post('/api/production/:courseCode/regeneration/trigger', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { uuids } = req.body

    if (!Array.isArray(uuids) || uuids.length === 0) {
      return res.status(400).json({ error: 'uuids array required' })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    logger.log(`Triggering regeneration for ${uuids.length} samples in ${courseCode}`)

    // Update status to 'in_pipeline'
    await supabaseClient.bulkUpdateFlagStatus(
      uuids,
      courseCode,
      'in_pipeline',
      'Regeneration triggered'
    )

    // Get sample details for regeneration
    const samples = []
    for (const uuid of uuids) {
      const sample = await supabaseClient.getCourseAudio(uuid)
      if (sample) {
        samples.push(sample)
      }
    }

    // Call Phase 8 to generate audio for these specific UUIDs
    // Note: Phase 8's /generate endpoint generates MISSING audio, not regenerates
    // For UUID-based regeneration, we need to use the direct TTS approach
    // For now, proxy to generate endpoint with courseCode in path
    const response = await proxyToPhase8('POST', `/generate/${courseCode}`, {
      dryRun: false,
      limit: uuids.length
    })

    // Emit WebSocket event
    io.to(`course:${courseCode}`).emit('regeneration_started', {
      courseCode,
      uuids,
      count: uuids.length,
      timestamp: new Date().toISOString()
    })

    // Update status based on Phase 8 response
    if (response.status === 200) {
      // Mark flags as complete after successful regeneration
      await supabaseClient.bulkUpdateFlagStatus(
        uuids,
        courseCode,
        'complete',
        'Regeneration completed'
      )
      res.json({
        success: true,
        count: uuids.length,
        jobId: response.data.jobId
      })
    } else {
      // If Phase 8 failed, update status back to flagged
      await supabaseClient.bulkUpdateFlagStatus(
        uuids,
        courseCode,
        'flagged_regen_tts',
        `Regeneration failed: ${response.data.error || 'Unknown error'}`
      )
      res.status(response.status).json(response.data)
    }
  } catch (error) {
    logger.error('Error triggering regeneration:', error)
    res.status(500).json({ error: error.message })
  }
})

// Regeneration: Trigger regeneration for ALL flagged samples
// POST /api/production/:courseCode/regeneration/trigger-all
app.post('/api/production/:courseCode/regeneration/trigger-all', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    logger.log(`Triggering regeneration for ALL flagged samples in ${courseCode}`)

    // Get all flagged samples (using new audio_flags system)
    const flaggedSamples = await supabaseClient.getAudioFlagsWithDetails(courseCode)

    if (flaggedSamples.length === 0) {
      return res.json({
        success: true,
        count: 0,
        message: 'No samples flagged for regeneration'
      })
    }

    // Group by role for regeneration
    const byRole = {}
    for (const flag of flaggedSamples) {
      const role = flag.audio?.role || 'unknown'
      if (!byRole[role]) byRole[role] = []
      byRole[role].push(flag.audio_uuid)
    }

    const uuids = flaggedSamples.map(flag => flag.audio_uuid)

    // Emit WebSocket event
    io.to(`course:${courseCode}`).emit('regeneration_started', {
      courseCode,
      uuids,
      count: uuids.length,
      byRole: Object.fromEntries(Object.entries(byRole).map(([k, v]) => [k, v.length])),
      timestamp: new Date().toISOString()
    })

    // Call Phase 8 to regenerate each role with flaggedOnly=true
    // Process roles in parallel for efficiency
    const roleResults = await Promise.all(
      Object.keys(byRole)
        .filter(role => ['known', 'target1', 'target2', 'presentation'].includes(role))
        .map(async (role) => {
          try {
            const response = await proxyToPhase8('POST', `/regenerate-role/${courseCode}`, {
              role,
              dryRun: false,
              flaggedOnly: true,
              limit: byRole[role].length
            })
            return { role, success: response.status === 200, data: response.data }
          } catch (err) {
            return { role, success: false, error: err.message }
          }
        })
    )

    // Check results
    const allSuccess = roleResults.every(r => r.success)
    const totalProcessed = roleResults.reduce((sum, r) => sum + (r.data?.success || 0), 0)
    const totalFailed = roleResults.reduce((sum, r) => sum + (r.data?.failed || 0), 0)

    // Aggregate regeneratedItems from all roles for inline preview
    const allRegeneratedItems = roleResults.flatMap(r => r.data?.regeneratedItems || [])

    // NOTE: Don't auto-resolve flags here - let user review and mark done manually
    // Flags stay at 'flagged' until user clicks "Done" after reviewing audio

    if (allSuccess) {
      res.json({
        success: true,
        count: uuids.length,
        processed: totalProcessed,
        failed: totalFailed,
        regeneratedItems: allRegeneratedItems,
        byRole: roleResults.map(r => ({ role: r.role, ...r.data }))
      })
    } else {
      // Some roles failed
      res.json({
        success: false,
        partial: true,
        count: uuids.length,
        processed: totalProcessed,
        failed: totalFailed,
        regeneratedItems: allRegeneratedItems,
        byRole: roleResults.map(r => ({ role: r.role, success: r.success, ...r.data, error: r.error }))
      })
    }
  } catch (error) {
    logger.error('Error triggering bulk regeneration:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// ROLE-BASED REGENERATION ENDPOINTS
// =============================================================================

// GET /api/audio/status - Get audio generation status (proxies to Phase 8)
app.get('/api/audio/status', async (req, res) => {
  try {
    const response = await proxyToPhase8('GET', '/status')
    res.status(response.status).json(response.data)
  } catch (error) {
    // If Phase 8 is not running, return inactive status
    res.json({ active: false, error: 'Audio server not running' })
  }
})

// Regenerate audio by role (known, target1, target2)
// POST /api/audio/regenerate-role/:courseCode
// Body: { role, dryRun, flaggedOnly, limit }
app.post('/api/audio/regenerate-role/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { role, dryRun = true, flaggedOnly = false, limit } = req.body

    if (!role || !['known', 'target1', 'target2', 'presentation'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Must be known, target1, target2, or presentation' })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    logger.log(`[Regenerate Role] ${dryRun ? 'Preview' : 'Execute'} ${role} for ${courseCode}, flaggedOnly=${flaggedOnly}`)

    // Get course voice config
    const course = await supabaseClient.getCourse(courseCode)
    if (!course) {
      return res.status(404).json({ error: `Course not found: ${courseCode}` })
    }

    // THE LANGUAGE CAST (Tom's ruling, 2026-08-29). This preview names the
    // voice a regeneration would render in, so it must name the CAST voice or
    // the operator approves one voice and gets another. With no rows in
    // voice_language_roles this is the identity and the preview is unchanged.
    const voiceConfig = await voiceConfigService.resolveVoiceConfig({
      voiceConfig: course.voice_config || {}, course, courseCode,
    }) || {}
    const voiceId = voiceConfig.voices?.[role]?.voiceId || voiceConfig[role] || voiceConfig.default || 'unknown'
    const language = role === 'known' ? course.known_lang : course.target_lang

    // Query audio samples by role
    let audioQuery = supabaseClient.getClient()
      .from('course_audio')
      .select('id, text, text_normalized, language, role, voice_id, duration_ms')
      .eq('course_code', courseCode)
      .eq('role', role)

    // Apply limit only if explicitly provided
    if (limit) {
      audioQuery = audioQuery.limit(limit)
    }

    const { data: audioSamples, error: audioError } = await audioQuery

    if (audioError) {
      logger.error('Error fetching audio samples:', audioError)
      return res.status(500).json({ error: audioError.message })
    }

    let samplesToRegenerate = audioSamples || []

    // If flaggedOnly, start from flagged UUIDs and filter audio by those
    // (Reversed from previous approach which hit 414 URI Too Large with large audio tables)
    if (flaggedOnly) {
      const { data: flags } = await supabaseClient.getClient()
        .from('audio_flags')
        .select('audio_uuid')
        .eq('course_code', courseCode)
        .eq('status', 'flagged')

      const flaggedUuids = new Set((flags || []).map(f => f.audio_uuid))
      samplesToRegenerate = samplesToRegenerate.filter(s => flaggedUuids.has(s.id))
    }

    // For dry run, just return preview
    if (dryRun) {
      return res.json({
        dryRun: true,
        count: samplesToRegenerate.length,
        voiceId,
        language,
        sample: samplesToRegenerate[0] || null
      })
    }

    // Execute regeneration
    if (samplesToRegenerate.length === 0) {
      return res.json({
        dryRun: false,
        total: 0,
        success: 0,
        failed: 0,
        voiceId,
        language,
        regeneratedItems: [],
        message: 'No samples to regenerate'
      })
    }

    const uuids = samplesToRegenerate.map(s => s.id)

    // Emit WebSocket event
    io.to(`course:${courseCode}`).emit('regeneration_started', {
      courseCode,
      uuids,
      role,
      count: uuids.length,
      timestamp: new Date().toISOString()
    })

    // Return 202 immediately — regeneration runs in background
    // Frontend polls GET /api/audio/status for progress
    res.status(202).json({
      accepted: true,
      dryRun: false,
      total: uuids.length,
      voiceId,
      language,
      role,
      message: `Regeneration of ${uuids.length} ${role} samples started in background. Monitor progress via audio status.`
    })

    // Run phase8 regeneration in background
    ;(async () => {
      try {
        const response = await proxyToPhase8('POST', `/regenerate-role/${courseCode}`, {
          role,
          dryRun: false,
          flaggedOnly,
          ...(limit ? { limit } : {})
        })

        if (response.status === 200) {
          logger.log(`[Regenerate Role] Completed ${role} for ${courseCode}: ${response.data.success || uuids.length} success, ${response.data.failed || 0} failed`)

          // Clear flags for regenerated audio
          if (flaggedOnly && uuids.length > 0) {
            try {
              const { error: delErr, count } = await supabaseClient.getClient()
                .from('audio_flags')
                .delete({ count: 'exact' })
                .eq('course_code', courseCode)
                .eq('status', 'flagged')
                .in('audio_uuid', uuids)
              if (delErr) logger.warn(`[Regenerate Role] Failed to clear flags: ${delErr.message}`)
              else logger.log(`[Regenerate Role] Cleared ${count} flags for regenerated ${role} audio`)
            } catch (e) {
              logger.warn(`[Regenerate Role] Error clearing flags: ${e.message}`)
            }
          }

          io.to(`course:${courseCode}`).emit('regeneration_completed', {
            courseCode,
            role,
            total: uuids.length,
            success: response.data.success || uuids.length,
            failed: response.data.failed || 0
          })
        } else {
          logger.error(`[Regenerate Role] Failed ${role} for ${courseCode}: ${response.data.error || 'Unknown error'}`)
          io.to(`course:${courseCode}`).emit('regeneration_error', {
            courseCode,
            role,
            error: response.data.error || 'Regeneration failed'
          })
        }
      } catch (error) {
        logger.error(`[Regenerate Role] Background error for ${courseCode}/${role}:`, error.message)
        io.to(`course:${courseCode}`).emit('regeneration_error', {
          courseCode,
          role,
          error: error.message
        })
      }
    })()
  } catch (error) {
    logger.error('Error in regenerate-role:', error)
    res.status(500).json({ error: error.message })
  }
})

// THE ONE ROUTE FOR AUDIO (job #702, Tom 2026-09-29): any agent or worker asks
// Popty for a line of audio here — library first, spend guard, one render, write
// back (services/shared/audio-render-entry.cjs). The caller must say who it is:
// x-agent-id / x-service-name, which lands in the ledger as requestedBy.
// POST /api/audio/render  { courseCode, role, text, purpose, language?, voiceId?, legoId?, dryRun? }
// Rate cap + daytime dry-run budget per caller (job #699): every bulk audio job passes here, so the
// cap that protects the shared DB lives here — header and override env in services/shared/agent-rate-cap.cjs.
const audioRenderRateCap = require('./shared/agent-rate-cap.cjs').createAgentRateCap()
const { opsEvent: audioRenderOpsEvent } = require('./shared/ops-event.cjs') // firings → ops_events too (job #706)
app.post('/api/audio/render', async (req, res) => {
  try {
    const who = String(req.headers['x-agent-id'] || req.headers['x-service-name'] || '').trim()
    if (!who) return res.status(401).json({ ok: false, code: 'IDENTITY_REQUIRED', error: 'say who is asking: send x-agent-id (or x-service-name)' })
    const cap = audioRenderRateCap.admit(who, { dryRun: !!(req.body && req.body.dryRun) })
    if (!cap.ok) {
      logger.warn(`[agent-rate-cap] refused ${cap.code} who=${who} dryRun=${!!(req.body && req.body.dryRun)}`)
      audioRenderOpsEvent('agent-rate-cap', 'refuse', `/api/audio/render ${cap.code} who=${who} dryRun=${!!(req.body && req.body.dryRun)}`)
      return res.status(cap.status).json({ ok: false, code: cap.code, error: cap.error })
    }
    if (cap.waitMs > 1000) { logger.warn(`[agent-rate-cap] held ${cap.waitMs}ms who=${who}`); audioRenderOpsEvent('agent-rate-cap', 'held', `/api/audio/render ${cap.waitMs}ms who=${who}`) }
    if (cap.waitMs > 0) await new Promise(r => setTimeout(r, cap.waitMs))
    // The caller's conversation token rides through ONLY when it carries an approval, so phase8 can ask the surface which seat
    // issued it (job #116·AI, services/shared/approval-origin.cjs). Never logged.
    const conv = req.body && req.body.approval && req.headers['x-cs-conv'] ? { 'x-cs-conv': String(req.headers['x-cs-conv']) } : {}
    const response = await proxyToPhase8('POST', '/render', { ...(req.body || {}), requestedBy: who }, conv)
    res.status(response.status).json(response.data)
  } catch (error) {
    logger.error('Render proxy error:', error)
    // Phase 8 restarting/down is retryable (voice-gap-fill re-asks on 503), not a 500.
    const status = require('./shared/phase8-transport-error.cjs').isPhase8TransportError(error) ? 503 : 500
    res.status(status).json({ ok: false, error: error.message || 'Phase 8 audio server not reachable' })
  }
})

// AN AGREED BATCH (cs #502·AK): one reservation, 15 at a time, inside Popty — phase8 POST /render-batch
// (services/shared/audio-render-batch.cjs). Same identity rule as /api/audio/render; the per-line rate cap runs in phase8.
// Off unless TTS_SPEND_JOB_HOLDS=on there (409 JOB_HOLDS_OFF).
app.post('/api/audio/render-batch', async (req, res) => {
  try {
    const who = String(req.headers['x-agent-id'] || req.headers['x-service-name'] || '').trim()
    if (!who) return res.status(401).json({ ok: false, code: 'IDENTITY_REQUIRED', error: 'say who is asking: send x-agent-id (or x-service-name)' })
    const conv = req.body && req.body.approval && req.headers['x-cs-conv'] ? { 'x-cs-conv': String(req.headers['x-cs-conv']) } : {}
    const response = await proxyToPhase8('POST', '/render-batch', { ...(req.body || {}), requestedBy: who }, { 'x-agent-id': who, ...conv })
    res.status(response.status).json(response.data)
  } catch (error) {
    logger.error('Render batch proxy error:', error)
    const status = require('./shared/phase8-transport-error.cjs').isPhase8TransportError(error) ? 503 : 500
    res.status(status).json({ ok: false, error: error.message || 'Phase 8 audio server not reachable' })
  }
})

// THE ATTESTED RE-RECORD GRANT DOOR (job #772) is retired (Tom 2026-12-09, job #102: "lose the notion of a grant").
// Re-records need no grant; this answers so old callers learn that, and writes nothing.
app.post('/api/rerecord-permission/attested', (req, res) => {
  res.status(410).json({ ok: false, grantRequired: false, code: 'GRANT_RETIRED', error: 're-records need no grant any more (Tom 2026-12-09); nothing was written' })
})

// ABAIR voices for a trial audition (job #525): which abair_<voice> ids POST /api/audio/render (trial:true) can name.
app.get('/api/audio/abair/voices', async (req, res) => {
  try {
    const r = await fetch(`${process.env.PHASE8_URL || 'http://localhost:3465'}/abair-voices`)
    res.status(r.status).json(await r.json())
  } catch (e) { res.status(503).json({ ok: false, error: e.message }) }
})

// Listen to a TRIAL clip (job #748): the render answer's playPath. phase8 reads it from S3 trial/; nothing here knows a course.
app.get('/api/audio/trial/:id', async (req, res) => {
  try {
    const r = await fetch(`${process.env.PHASE8_URL || 'http://localhost:3465'}/trial-audio/${encodeURIComponent(req.params.id)}`)
    if (!r.ok) return res.status(r.status).json({ ok: false, error: `trial clip ${req.params.id} not available` })
    res.setHeader('Content-Type', 'audio/mpeg'); res.setHeader('Cache-Control', 'no-store')
    res.send(Buffer.from(await r.arrayBuffer()))
  } catch (e) { res.status(503).json({ ok: false, error: e.message }) }
})

// A replacement can be heard before its course pointer moves (cs #214).
app.get('/api/audio/render-candidate/:id', async (req, res) => {
  try {
    const r = await fetch(`${process.env.PHASE8_URL || 'http://localhost:3465'}/render-candidate/${encodeURIComponent(req.params.id)}`)
    if (!r.ok) return res.status(r.status).json({ ok: false, error: 'replacement candidate not available' })
    res.set('Content-Type', 'audio/mpeg'); res.set('Cache-Control', 'no-store')
    res.send(Buffer.from(await r.arrayBuffer()))
  } catch (e) { res.status(503).json({ ok: false, error: e.message }) }
})

// THE IN-TRAY of the same chain (job #703, Tom 2026-09-29): a human recording is added
// to the library as a NAMED voice — artist, language/dialect, gender, text — through the
// booth's own take path, then indexed (services/shared/audio-intake-entry.cjs).
// POST /api/audio/add-recording { artist | register, text, audio (base64), mimeType?, purpose,
//                                  language?, gender?, courseCode?, role?, replace?, booth? }
app.post('/api/audio/add-recording', async (req, res) => {
  const intake = require('./shared/audio-intake-entry.cjs')
  const clipIndex = require('./shared/clip-index.cjs')
  const { tryCanonicalVoiceId, tryCanonicalLanguage } = require('./shared/clip-identity.cjs')
  try {
    const who = String(req.headers['x-agent-id'] || req.headers['x-service-name'] || '').trim()
    if (!who) return res.status(401).json({ ok: false, code: 'IDENTITY_REQUIRED', error: 'say who is adding this: send x-agent-id (or x-service-name)' })
    if (!supabaseClient.isInitialized()) return res.status(503).json({ ok: false, error: 'Supabase not initialized' })
    const sb = supabaseClient.getClient()
    const humanVoices = async () => {
      const { data, error } = await sb.from('voices').select('voice_id, human_name, gender, clip_language, dialect, languages').eq('type', 'human').not('clip_language', 'is', null)
      if (error) throw new Error(`voices registry unreadable: ${error.message}`)
      return data || []
    }
    const cut = req.body && req.body.acceptBoundaryCut
    const boundaryCut = cut && typeof cut.by === 'string' && cut.by.trim() && typeof cut.basis === 'string' && cut.basis.trim()
      ? { by: `${cut.by.trim()} (via ${who})`, basis: cut.basis.trim() } : null
    if (cut && !boundaryCut) return res.status(400).json({ ok: false, code: 'BOUNDARY_CUT_UNNAMED', error: 'acceptBoundaryCut needs { by: who heard it, basis: what they said }' })
    // A TAKE THE ROOM GATE REFUSED, ACCEPTED BY A NAMED REVIEWER (cs #916). The refusal kept the raw
    // original and answered its rawKey; the reviewer's call names that key instead of carrying bytes
    // (no caller holds the bucket's keys), and Popty reads it itself. The reviewer is never the artist.
    const room = req.body && req.body.acceptRoomQuality
    const roomAccept = room && typeof room.by === 'string' && room.by.trim() && typeof room.basis === 'string' && room.basis.trim()
      ? { by: `${room.by.trim()} (via ${who})`, basis: room.basis.trim(), reviewer: room.by.trim() } : null
    if (room && !roomAccept) return res.status(400).json({ ok: false, code: 'ROOM_ACCEPT_UNNAMED', error: 'acceptRoomQuality needs { by: the reviewer who heard it, basis: what they said }' })
    // A TAKE THE BOOTH SET ASIDE, SENT THROUGH AGAIN (cs #948): booth = { lineId, device } from its set-aside record. The
    // room check chooses its limits by the microphone, so without the device a plug-in mic is judged by the wrong ones.
    // This waives nothing: every check runs, and a take that fails is refused here exactly as in the booth.
    const b = req.body && req.body.booth
    const booth = b && typeof b.lineId === 'string' && b.lineId.trim() && typeof b.device === 'string' && b.device.trim()
      ? { lineId: b.lineId.trim(), device: b.device.trim() } : null
    if (b && !booth) return res.status(400).json({ ok: false, code: 'BOOTH_TAKE_UNNAMED', error: 'booth needs { lineId, device } from the set-aside take' })
    const body = { ...(req.body || {}) }
    if (body.rawKey && !body.audio) {
      const raw = await s3Service.getRawTakeBuffer(String(body.rawKey))
      if (!raw) return res.status(404).json({ ok: false, code: 'RAW_NOT_FOUND', error: `no retained raw take at ${body.rawKey}` })
      body.audio = raw.buffer.toString('base64')
      body.mimeType = body.mimeType || raw.mimeType
    }
    const out = await intake.addRecording({ ...body, requestedBy: who }, {
      findArtist: async q => {
        const all = await humanVoices(), k = q.toLowerCase()
        const byId = all.filter(v => v.voice_id.toLowerCase() === k)
        return byId.length ? byId : all.filter(v => (v.human_name || '').toLowerCase() === k)
      },
      registerArtist: async r => {
        const slug = String(r.name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
        const base = tryCanonicalLanguage(String(r.clip_language).split('_')[0])
        if (!slug || !base) throw new intake.IntakeError(`cannot register "${r.name}" for clip_language "${r.clip_language}" — the language key starts with a language code (cym_n, deu_at)`)
        const row = { voice_id: `human_${slug}_${r.clip_language}`, type: 'human', human_name: r.name, display_name: r.name, gender: r.gender || null,
          languages: [base], clip_language: r.clip_language, dialect: r.dialect || null, is_active: true }
        const { error } = await sb.from('voices').insert(row)
        if (error) throw new intake.IntakeError(`registering ${r.name} failed: ${error.message}`, 409, 'REGISTER_FAILED')
        return row
      },
      homeCourse: async (clipLanguage, courseCode, role) => {
        const base = tryCanonicalLanguage(String(clipLanguage).split('_')[0]) || clipLanguage
        if (courseCode) {
          // a named course must teach the artist's language (its target, e.g. the zzz test courses whose codes are not zzz_for_*)
          const { data, error } = await sb.from('courses').select('course_code, target_lang, known_lang').eq('course_code', courseCode).maybeSingle()
          if (error) throw new Error(`courses unreadable: ${error.message}`)
          const teaches = data && (tryCanonicalLanguage(data.target_lang) || data.target_lang) === base
          // ...or, for a take the caller says is a KNOWN line, prompt in it: the booth files Aran's English words under cym_n_for_eng (cs #948)
          const promptsIn = data && role === 'known' && (tryCanonicalLanguage(data.known_lang) || data.known_lang) === base
          if (!teaches && !promptsIn) throw new intake.IntakeError(`${courseCode} is not a ${clipLanguage} course`, 409, 'NO_HOME_COURSE')
          return data
        }
        const { data, error } = await sb.from('courses').select('course_code, target_lang, known_lang').ilike('course_code', `${clipLanguage}%`)
        if (error) throw new Error(`courses unreadable: ${error.message}`)
        const mine = (data || []).filter(c => c.course_code.startsWith(`${clipLanguage}_for_`))
        const pick = mine.find(c => c.course_code === `${clipLanguage}_for_eng`) || mine[0]
        if (!pick) throw new intake.IntakeError(`no ${clipLanguage} course to file a ${clipLanguage} recording in — name one with courseCode`, 409, 'NO_HOME_COURSE')
        return pick
      },
      libraryHas: async ({ language, course, text, voiceId }) => {
        const key = clipIndex.clipLanguageKey(String(language).split('_')[0], course) || language
        const rows = await clipIndex.lookupIndexed(sb, key, text)
        const hit = rows.find(r => tryCanonicalVoiceId(r.voice_id) === tryCanonicalVoiceId(voiceId))
        return hit ? { audioId: hit.id } : null
      },
      store: async ({ courseCode, role, text, voiceId, artist, audio, mimeType, requestedBy }) => {
        if (roomAccept) {
          const r = roomAccept.reviewer.toLowerCase()
          const own = [artist.voice_id, artist.human_name, artist.display_name].filter(Boolean).map(x => String(x).toLowerCase())
          if (own.some(n => n === r || r.split(/\s+/)[0] === n.split(/\s+/)[0])) {
            throw new intake.IntakeError(`acceptRoomQuality must name a reviewer other than the artist (${artist.human_name || artist.voice_id})`, 403, 'ROOM_ACCEPT_BY_RECORDER')
          }
        }
        const captured = await new Promise(resolve => {
          const fakeRes = { code: 200, status(c) { this.code = c; return this }, json(b) { resolve({ status: this.code, body: b }) } }
          handleRecordingUpload({
            params: { courseCode }, headers: {}, libraryArtistVoiceId: voiceId,
            // body.booth: a take the booth set aside, sent through again: judged and finished as the booth does (cs #948)
            ...(booth ? { recordistVoiceId: voiceId, recordistLineId: booth.lineId } : {}),
            // body.acceptBoundaryCut: { by, basis } — the person who heard the cut-off and accepted it (see the waiver in handleRecordingUpload)
            acceptBoundaryCut: boundaryCut,
            // body.acceptRoomQuality: { by, basis } — the named reviewer who heard the room and accepted it (cs #916)
            acceptRoomQuality: roomAccept,
            body: { audioData: audio, mimeType,
              metadata: { mode: 'script', role, text, cadence: 'natural', voiceId, recordedBy: requestedBy, kind: role },
              provenance: { recorded_by: requestedBy, speaker_dialect: artist.dialect || null, ...(booth ? { mode: 'recordist', recording_device: booth.device } : {}) } },
          }, fakeRes)
        })
        if (captured.status >= 400 || !captured.body.success) throw new intake.IntakeError(`the take was refused: ${captured.body.error || captured.body.reason || captured.status}`, 422, 'TAKE_REFUSED', { body: captured.body })
        const filing = captured.body.filing || {}
        return { audioId: filing.filed ? filing.courseAudioId : null, s3Key: captured.body.s3Key, durationMs: captured.body.audioProcessing && captured.body.audioProcessing.durationMs, filing }
      },
      index: async audioId => {
        const { data, error } = await sb.from('course_audio').select('id, course_code, text, language, voice_id, role, s3_key, origin, veracity_pass').eq('id', audioId).single()
        if (error) throw new Error(`filed clip unreadable: ${error.message}`)
        return clipIndex.supabaseClipSource(sb, { log: logger, indexedBy: 'intake' }).write([data])
      },
    })
    res.json(out)
  } catch (error) {
    if (error instanceof intake.IntakeError) return res.status(error.status).json({ ok: false, code: error.code, error: error.message, ...error.extra })
    logger.error('Add-recording error:', error)
    res.status(500).json({ ok: false, error: error.message })
  }
})

// Regenerate a single audio file by UUID (inline from journey view)
// POST /api/audio/regenerate-single/:courseCode/:audioUuid
app.post('/api/audio/regenerate-single/:courseCode/:audioUuid', async (req, res) => {
  try {
    const { courseCode, audioUuid } = req.params
    logger.log(`[Regenerate Single] ${courseCode} / ${audioUuid}`)
    const response = await proxyToPhase8('POST', `/regenerate-single/${courseCode}/${audioUuid}`)
    res.status(response.status).json(response.data)
  } catch (error) {
    logger.error('Regenerate single proxy error:', error)
    res.status(500).json({ error: error.message || 'Phase 8 audio server not reachable' })
  }
})

// Surgical per-LEGO presentation edit + regen (single intro clip)
// POST /api/audio/regenerate-presentation/:courseCode/:legoId
// Body: { text? } — if provided, persists new presentation text to course_audio
// (the authoritative store for intro audio) then regenerates ONLY this lego's
// presentation clip. No-op for every other row. Proxies to phase8.
app.post('/api/audio/regenerate-presentation/:courseCode/:legoId', async (req, res) => {
  try {
    const { courseCode, legoId } = req.params
    logger.log(`[Regenerate Presentation] ${courseCode} / ${legoId}`)
    const response = await proxyToPhase8('POST', `/regenerate-presentation/${courseCode}/${legoId}`, req.body || {})
    res.status(response.status).json(response.data)
  } catch (error) {
    logger.error('Regenerate presentation proxy error:', error)
    res.status(500).json({ error: error.message || 'Phase 8 audio server not reachable' })
  }
})

// Surgical per-PHRASE text edit + role-scoped regen (component_practice/build/use rows)
// POST /api/audio/regenerate-phrase/:courseCode/:phraseId
// Body: { known_text?, target_text?, roles: ["known"|"target1"|"target2", ...] }
// TTSes the NEW text (never re-reads stale course_audio.text — the desync trap),
// persists course_practice_phrases text + course_audio.text, mints a fresh UUID/S3 key
// per regenerated role, rebinds the phrase pointer, returns fresh *_audio_id + durations.
// Auto-approve (no accept step); old S3 objects survive. Admin-only — it costs TTS (D3).
app.post('/api/audio/regenerate-phrase/:courseCode/:phraseId', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  try {
    const { courseCode, phraseId } = req.params
    logger.log(`[Regenerate Phrase] ${courseCode} / ${phraseId}`)
    const response = await proxyToPhase8('POST', `/regenerate-phrase/${courseCode}/${phraseId}`, req.body || {})
    res.status(response.status).json(response.data)
  } catch (error) {
    logger.error('Regenerate phrase proxy error:', error)
    res.status(500).json({ error: error.message || 'Phase 8 audio server not reachable' })
  }
})

// Surgical per-LEGO AUDIO regen — LEGO TEXT IS LOCKED (never written)
// POST /api/audio/regenerate-lego/:courseCode/:legoId
// Body: { roles: ["known"|"target1"|"target2", ...], tts_known_text?, tts_target_text? }
// tts_* is the SPOKEN text only (e.g. "mit dir." to test trailing punctuation on the
// voice); course_legos.known_text/target_text are NEVER touched, so no BUILD-phrase
// cascade. Mints a fresh UUID/S3 key per role, rebinds only this LEGO's *_audio_id.
// Admin-only — it costs TTS (same posture as regenerate-phrase).
app.post('/api/audio/regenerate-lego/:courseCode/:legoId', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  try {
    const { courseCode, legoId } = req.params
    logger.log(`[Regenerate Lego] ${courseCode} / ${legoId}`)
    const response = await proxyToPhase8('POST', `/regenerate-lego/${courseCode}/${legoId}`, req.body || {})
    res.status(response.status).json(response.data)
  } catch (error) {
    logger.error('Regenerate lego proxy error:', error)
    res.status(500).json({ error: error.message || 'Phase 8 audio server not reachable' })
  }
})

// Regenerate presentation audio
// POST /api/audio/regenerate-presentations/:courseCode
// Body: { dryRun, regenerateAudio }
// This endpoint generates presentation TEXT for all LEGOs (e.g., "The Chinese for 'hello' is:")
// It proxies to phase8's /regenerate-presentations which handles the actual logic
app.post('/api/audio/regenerate-presentations/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { dryRun = true, regenerateAudio = false, full = false } = req.body

    logger.log(`[Regenerate Presentations] ${dryRun ? 'Preview' : 'Execute'} for ${courseCode}`)

    // Proxy to phase8's /regenerate-presentations endpoint which:
    // 1. Gets all LEGOs for the course
    // 2. Generates presentation text using template
    // 3. Upserts to course_audio
    // 4. Updates lego_introductions and course_legos.presentation_audio_id
    const response = await proxyToPhase8('POST', `/regenerate-presentations/${courseCode}`, {
      dryRun,
      regenerateAudio,
      full: dryRun === true && full === true // cs #691: every authored line in a dry run, nothing written
    })

    if (!dryRun && response.status === 200) {
      io.to(`course:${courseCode}`).emit('presentations_generated', {
        courseCode,
        count: response.data.total || response.data.count || 0,
        timestamp: new Date().toISOString()
      })
    }

    res.status(response.status).json(response.data)
  } catch (error) {
    logger.error('Error in regenerate-presentations:', error)
    res.status(500).json({ error: error.message })
  }
})

// POST /api/audio/link-presentation-audio/:courseCode
// Fix presentation audio linking for a course
app.post('/api/audio/link-presentation-audio/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const response = await proxyToPhase8('POST', `/link-presentation-audio/${courseCode}`)
    res.status(response.status).json(response.data)
  } catch (error) {
    logger.error('Error linking presentation audio:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// REUSE-FIRST REGENERATION — /api/audio/reuse-*
// =============================================================================
// Thin passthroughs to Phase 8 (port 3465). The rule these serve: before any
// TTS spend, set aside every clip the first N rounds need, ask "does this
// voice x text x language already exist?", relink what does, and render only
// what is genuinely missing. Phase 8 owns all the logic — these routes add
// nothing but transport, so the UI reads Phase 8's shape directly.

// GET /api/audio/reuse-plan/:courseCode?rounds=10
// Read-only. Generates nothing, writes nothing, costs nothing.
app.get('/api/audio/reuse-plan/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const rounds = req.query.rounds ? Number(req.query.rounds) : 10
    const response = await proxyToPhase8('GET', `/reuse-plan/${courseCode}?rounds=${encodeURIComponent(rounds)}`)
    logger.info(`[Reuse plan] ${courseCode} rounds=${rounds}: ${response.status}`)
    res.status(response.status).json(response.data)
  } catch (error) {
    logger.error('Reuse plan proxy error:', error?.message || error)
    res.status(500).json({ error: error.message || 'Phase 8 audio server not reachable' })
  }
})

// GET /api/audio/reuse-coverage/:courseCode?rounds=10
// Read-only. Measures, for every candidate voice, how much of what this course
// needs already exists in the estate — the lookup key is voice x text x
// language and nothing else, so a clip recorded as target2 in another course
// counts for the known side here. Generates nothing; the coverage table is the
// evidence for a voice choice, not a step in making one.
app.get('/api/audio/reuse-coverage/:courseCode', async (req, res) => {
  try {
    const { courseCode } = req.params
    const rounds = req.query.rounds ? Number(req.query.rounds) : 10
    const response = await proxyToPhase8('GET', `/reuse-coverage/${courseCode}?rounds=${encodeURIComponent(rounds)}`)
    logger.info(`[Reuse coverage] ${courseCode} rounds=${rounds}: ${response.status}`)
    res.status(response.status).json(response.data)
  } catch (error) {
    logger.error('Reuse coverage proxy error:', error?.message || error)
    res.status(500).json({ error: error.message || 'Phase 8 audio server not reachable' })
  }
})

// POST /api/audio/reuse-apply/:courseCode
// Body: { rounds, dryRun, confirm }. dryRun:false SPENDS MONEY on TTS, so it
// is admin-only and Phase 8 additionally requires confirm === courseCode.
// Returns 202 + { runId } for real runs; progress comes from GET /api/audio/status.
app.post('/api/audio/reuse-apply/:courseCode', async (req, res) => {
  const dryRun = req.body?.dryRun !== false
  if (!dryRun && !await requireAdmin(req, res)) return
  try {
    const { courseCode } = req.params
    logger.log(`[Reuse apply] ${dryRun ? 'Dry run' : 'LIVE'} for ${courseCode} (rounds=${req.body?.rounds})`)
    const response = await proxyToPhase8('POST', `/reuse-apply/${courseCode}`, req.body || {})
    res.status(response.status).json(response.data)
  } catch (error) {
    logger.error('Reuse apply proxy error:', error?.message || error)
    res.status(500).json({ error: error.message || 'Phase 8 audio server not reachable' })
  }
})

// GET /api/audio/reuse-run/:runId — the outcome of a finished reuse-first run.
app.get('/api/audio/reuse-run/:runId', async (req, res) => {
  try {
    const { runId } = req.params
    const response = await proxyToPhase8('GET', `/reuse-run/${runId}`)
    res.status(response.status).json(response.data)
  } catch (error) {
    logger.error('Reuse run proxy error:', error?.message || error)
    res.status(500).json({ error: error.message || 'Phase 8 audio server not reachable' })
  }
})

// =============================================================================
// NON-DESTRUCTIVE AUDIO REPAIR — /api/audio/repair/*
// =============================================================================
// propose / preview / accept / reject, uniform across every clip kind
// including role='presentation'. Accept is a SAME-ID in-place swap, so no row
// is deleted and no CASCADE can fire — which is why introductions have a
// repair path at all now. Read services/audio-repair-core.cjs for the design.
// Mounted rather than inlined: this file is large and edited concurrently.
require('./api/audio-repair-routes.cjs').mount(app, { requireAdmin, requireDashboardUser, logger })
require('./api/remaster-headers-routes.cjs').mount(app, { requireAdmin, logger })

// =============================================================================
// VOICELAB — /api/voicelab/*
// =============================================================================
// A bench for voices and gate thresholds: parameters, runs, and every run kept as
// an experiment. Reads are open to dashboard users; POST /runs and /rerun are
// admin-only because they are the calls that spend money. It writes no course_audio
// and no algorithm_config — /export hands a config back for a human to apply.
require('./voicelab/router.cjs').mount(app, { requireAdmin, requireAdminOrAgent, requireDashboardUser, logger })

// =============================================================================
// PROCEDURES — /api/procedures/*
// =============================================================================
// The admin Procedures panel's door: it launches ONLY procedures declared in
// services/procedures/registry.cjs (Tom, 2026-10-12), each as its own systemd
// unit so a run survives a deploy. SSi admins run non-course procedures; a course
// procedure needs a grant on that course (registry.mayRun, checked on dry-run and run).
require('./procedures/router.cjs').mount(app, {
  requireUser: requireDashboardUser,
  logger,
  listCourses: async () => {
    const { data, error } = await supabaseClient.getClient().from('courses').select('course_code')
    if (error) throw new Error(error.message)
    return data.map((c) => c.course_code)
  },
})

// =============================================================================
// TAIL-TRUNCATION SCAN — /api/audio/tail-scan/*
// =============================================================================
// A whole-course tail scan is one S3 GET plus one ffmpeg decode per clip, so it
// is a JOB (start / poll / read the report), never a synchronous request. Every
// route is a read: no TTS, no writes, nothing on the learner path. Job state is
// in-process and does not survive a restart — see services/audio-tail-scan.cjs.
// getDb because /raise-flags writes its findings through services/audio-clip-flags.cjs,
// the one module that owns audio_clip_flags.
require('./api/audio-tail-scan-routes.cjs').mount(app, {
  requireDashboardUser, getDb: () => supabaseClient.getClient(), logger,
})

// =============================================================================
// VOICE MANAGEMENT ENDPOINTS
// =============================================================================

// List all voices with optional filters
// GET /api/production/voices?type=human&language=spa&active=true
app.get('/api/production/voices', async (req, res) => {
  try {
    const { type, language, active } = req.query

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const filters = {}
    if (type) filters.type = type
    if (language) filters.language = language
    if (active !== undefined) filters.isActive = active === 'true'

    const voices = await supabaseClient.listVoices(filters)

    res.json({
      success: true,
      count: voices.length,
      voices
    })
  } catch (error) {
    serverError(res, 'Error listing voices:', error)
  }
})

// Get voice details by ID
// GET /api/production/voices/:voiceId
app.get('/api/production/voices/:voiceId', async (req, res) => {
  try {
    const { voiceId } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const voice = await supabaseClient.getVoice(voiceId)

    if (!voice) {
      return res.status(404).json({ error: 'Voice not found' })
    }

    res.json({
      success: true,
      voice
    })
  } catch (error) {
    serverError(res, 'Error getting voice:', error)
  }
})

// Register a new human voice
// POST /api/production/voices/register-human
// Body: { voiceId, humanName, humanEmail, languages, metadata }
app.post('/api/production/voices/register-human', async (req, res) => {
  try {
    // No :courseCode here, so the course-scope param gate never fires — gate
    // explicitly: the human-voice registry anchors recording provenance and
    // must not be writable anonymously.
    const authedUser = await requireDashboardUser(req, res)
    if (!authedUser) return

    const { voiceId, humanName, humanEmail, languages, metadata } = req.body

    // Validation
    if (!voiceId) {
      return res.status(400).json({ error: 'voiceId is required' })
    }
    if (!humanName) {
      return res.status(400).json({ error: 'humanName is required' })
    }
    if (!languages || !Array.isArray(languages) || languages.length === 0) {
      return res.status(400).json({ error: 'languages array must have at least one entry' })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Register the voice
    const voice = await supabaseClient.registerHumanVoice({
      voiceId,
      humanName,
      humanEmail,
      languages,
      metadata
    })

    logger.log(`Registered human voice: ${voiceId} (${humanName})`)

    res.status(201).json({
      success: true,
      voice
    })
  } catch (error) {
    logger.error('Error registering human voice:', error)

    // Handle duplicate voice error
    if (error.message.includes('already exists')) {
      return res.status(409).json({ error: error.message })
    }

    // Handle validation errors
    if (error.message.includes('must start with') ||
        error.message.includes('is required') ||
        error.message.includes('must have at least')) {
      return res.status(400).json({ error: error.message })
    }

    res.status(500).json({ error: error.message })
  }
})

// Update voice status (activate/deactivate)
// PATCH /api/production/voices/:voiceId/status
// Body: { isActive: boolean }
app.patch('/api/production/voices/:voiceId/status', requireDashboardUserOrLoopback, async (req, res) => {
  try {
    const { voiceId } = req.params
    const { isActive } = req.body

    // Validation
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ error: 'isActive must be a boolean' })
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Update status
    const voice = await supabaseClient.updateVoiceStatus(voiceId, isActive)

    logger.log(`Updated voice ${voiceId} status to: ${isActive ? 'active' : 'inactive'}`)

    res.json({
      success: true,
      voice
    })
  } catch (error) {
    logger.error('Error updating voice status:', error)

    // Handle not found error
    if (error.code === 'PGRST116') {
      return res.status(404).json({ error: 'Voice not found' })
    }

    res.status(500).json({ error: error.message })
  }
})

// WebSocket connection handling
io.on('connection', (socket) => {
  logger.log(`Client connected: ${socket.id}`)

  socket.on('join_course', ({ courseCode }) => {
    socket.join(`course:${courseCode}`)
    logger.log(`${socket.id} joined course:${courseCode}`)
  })

  socket.on('leave_course', ({ courseCode }) => {
    socket.leave(`course:${courseCode}`)
    logger.log(`${socket.id} left course:${courseCode}`)
  })

  socket.on('disconnect', () => {
    logger.log(`Client disconnected: ${socket.id}`)
  })
})

// Emit helper for external use (e.g., from audio pipeline)
function emitToRoom(courseCode, event, data) {
  io.to(`course:${courseCode}`).emit(event, data)
}

// Internal emit endpoint - for phase servers to emit WebSocket events
// POST /api/production/internal/emit
app.post('/api/production/internal/emit', requireSameHost, (req, res) => {
  const { courseCode, event, data } = req.body

  if (!courseCode || !event) {
    return res.status(400).json({ error: 'courseCode and event required' })
  }

  emitToRoom(courseCode, event, { courseCode, ...data })
  logger.log(`Emitted ${event} to course:${courseCode}`)

  res.json({ success: true, event, courseCode })
})

// =============================================================================
// AUDIO PIPELINE ROUTES - Proxy to Phase 8 service on port 3465
// =============================================================================

const PHASE8_URL = process.env.PHASE8_URL || 'http://localhost:3465'
const axios = require('axios')

// NOTE: Dead duplicate audio-stats route removed — the fast endpoint at line ~2214
// handles /api/production/:courseCode/audio-stats directly without needing Phase 8

// GET /api/production/:courseCode/audio-pipeline/plan
// Get generation plan with cost estimates
// Uses fast Supabase query (cached). Phase 8 is only needed for actual generation.
app.get('/api/production/:courseCode/audio-pipeline/plan', async (req, res) => {
  const { courseCode } = req.params
  try {
    const stats = await getDirectAudioStats(courseCode)
    const estimatedCostUSD = (stats.missing * 0.004).toFixed(2)

    // Fetch Phase 8's actual generation plan (deduped unique clips to generate)
    // This is the slow call (~3s) so it only runs when user explicitly requests plan
    let generationPlan = null
    try {
      const planRes = await axios.get(`${PHASE8_URL}/plan/${courseCode}`, { timeout: 30000 })
      generationPlan = {
        missing: planRes.data.missing,
        total: planRes.data.total,
        existing: planRes.data.existing,
        breakdown: planRes.data.breakdown
      }
    } catch (e) {
      // Phase 8 may not be running
    }

    const costSource = generationPlan ? generationPlan.missing : stats.missing
    return res.json({
      success: true,
      estimatedCost: `$${(costSource * 0.004).toFixed(2)}`,
      estimatedTime: `${Math.ceil(costSource / 60)} min`,
      total: stats.total,
      existing: stats.existing,
      missing: stats.missing,
      generationPlan,
      phraseNeeds: stats.totalPhrases,
      introNeeds: stats.totalNewLegos,
      breakdown: [
        { role: 'known', count: stats.breakdown.known },
        { role: 'target1', count: stats.breakdown.target1 },
        { role: 'target2', count: stats.breakdown.target2 },
        { role: 'introduction', count: stats.breakdown.presentation }
      ],
      assembly: null,
      voices: {},
      dataSource: 'database'
    })
  } catch (error) {
    logger.error(`Audio plan error for ${courseCode}:`, error.message)
    return res.status(500).json({ error: error.message })
  }
})

// POST /api/production/:courseCode/audio-pipeline/start
// Start audio generation
app.post('/api/production/:courseCode/audio-pipeline/start', async (req, res) => {
  if (!await requireDashboardUser(req, res)) return
  const { courseCode } = req.params
  const { options } = req.body
  try {
    invalidateAudioStatsCache(courseCode)
    const response = await axios.post(`${PHASE8_URL}/generate/${courseCode}`, options || {}, {
      timeout: 3600000 // 1 hour - audio generation can take a very long time for large courses
    })
    // After generation, trigger linking so audio IDs get set on content rows
    let linkResult = null
    try {
      const linkResponse = await axios.post(`${PHASE8_URL}/link-audio-ids/${courseCode}`, {}, {
        timeout: 600000 // 10 min for linking
      })
      linkResult = linkResponse.data
    } catch (linkErr) {
      logger.warn(`Audio linking after generation failed for ${courseCode}: ${linkErr.message}`)
    }
    invalidateAudioStatsCache(courseCode)
    const result = response.data
    if (linkResult) result.linkResult = linkResult
    res.json(result)
  } catch (error) {
    logger.error(`Audio start error for ${courseCode}:`, error.message)
    if (error.code === 'ECONNREFUSED') {
      return res.status(503).json({ error: 'Phase 8 audio service not running' })
    }
    res.status(error.response?.status || 500).json(error.response?.data || { error: error.message })
  }
})

// GET /api/audio/health — proxy phase 8's own /health, which carries
// tail_repair_mode. Without this, the only way to learn whether a machine's
// render service still mutates audio is a shell on that machine — which is
// exactly what we do not have for the Camberley Mac. Port 3470 is the single
// public door, so the answer has to come through it.
// cs #924: the provider's REAL billing-cycle usage (ElevenLabs /v1/user/subscription) through the spend guard's own
// reader, so a worker without the key can read the true remaining credits before/after a fill. Read-only; counts only.
app.get('/api/audio/provider-usage/:provider', async (req, res) => {
  try {
    const readers = require('./shared/tts-spend-guard.cjs').liveUsageReaders(process.env)
    const read = readers[req.params.provider]
    if (!read) return res.status(404).json({ error: `no usage reader for ${req.params.provider}` })
    const u = await read()
    res.json({ provider: req.params.provider, usedChars: u.usedChars, limitChars: u.limitChars, remaining: u.limitChars != null ? u.limitChars - u.usedChars : null, resetAt: u.resetAt || null, at: new Date().toISOString() })
  } catch (e) { res.status(502).json({ error: e.message }) }
})

app.get('/api/audio/health', async (req, res) => {
  try {
    const response = await axios.get(`${PHASE8_URL}/health`, { timeout: 8000 })
    res.json(response.data)
  } catch (e) {
    res.status(503).json({ status: 'unreachable', service: 'phase8-audio-v13', error: e.message })
  }
})

// GET /api/production/:courseCode/audio-pipeline/status
// Get generation status
app.get('/api/production/:courseCode/audio-pipeline/status', async (req, res) => {
  const { courseCode } = req.params
  try {
    // Phase8 /status returns global state (no courseCode in URL)
    const response = await axios.get(`${PHASE8_URL}/status`)
    const status = response.data

    // Check if the active job is for the requested course
    if (status.active && status.courseCode !== courseCode) {
      // Job is for a different course
      return res.json({ success: true, job: null, message: 'No active job for this course' })
    }

    // Wrap in job object for frontend compatibility
    if (status.active) {
      res.json({
        success: true,
        job: {
          status: 'running',
          courseCode: status.courseCode,
          operation: status.operation,
          progress: {
            current: status.current,
            total: status.total,
            generated: status.success,
            failed: status.failed
          },
          lastItem: status.lastItem,
          startedAt: status.startedAt
        }
      })
    } else {
      res.json({ success: true, job: null, message: 'No active job' })
    }
  } catch (error) {
    if (error.response?.status === 404) {
      return res.json({ success: true, job: null, message: 'No active job' })
    }
    logger.error(`Audio status error for ${courseCode}:`, error.message)
    if (error.code === 'ECONNREFUSED') {
      return res.status(503).json({ error: 'Phase 8 audio service not running' })
    }
    res.status(error.response?.status || 500).json(error.response?.data || { error: error.message })
  }
})

// POST /api/production/:courseCode/audio-pipeline/cancel
// Cancel generation (POST to match frontend expectation)
app.post('/api/production/:courseCode/audio-pipeline/cancel', async (req, res) => {
  if (!await requireDashboardUser(req, res)) return
  const { courseCode } = req.params
  try {
    const response = await axios.delete(`${PHASE8_URL}/cancel/${courseCode}`)
    res.json(response.data)
  } catch (error) {
    logger.error(`Audio cancel error for ${courseCode}:`, error.message)
    if (error.code === 'ECONNREFUSED') {
      return res.status(503).json({ error: 'Phase 8 audio service not running' })
    }
    res.status(error.response?.status || 500).json(error.response?.data || { error: error.message })
  }
})

// POST /api/production/:courseCode/audio-pipeline/retry
// Retry failed audio generation
app.post('/api/production/:courseCode/audio-pipeline/retry', async (req, res) => {
  if (!await requireDashboardUser(req, res)) return
  const { courseCode } = req.params
  const { options } = req.body
  try {
    const response = await axios.post(`${PHASE8_URL}/generate/${courseCode}`, {
      retry: true,
      ...options
    }, {
      timeout: 3600000 // 1 hour - audio generation can take a very long time for large courses
    })
    res.json(response.data)
  } catch (error) {
    logger.error(`Audio retry error for ${courseCode}:`, error.message)
    if (error.code === 'ECONNREFUSED') {
      return res.status(503).json({ error: 'Phase 8 audio service not running' })
    }
    res.status(error.response?.status || 500).json(error.response?.data || { error: error.message })
  }
})

// POST /api/production/:courseCode/audio-pipeline/link-and-recount
// Link unlinked audio to content rows, then return refreshed stats
// Called async by frontend after initial stats load to refine counts
app.post('/api/production/:courseCode/audio-pipeline/link-and-recount', async (req, res) => {
  const { courseCode } = req.params
  try {
    let linked = 0
    try {
      const linkResponse = await axios.post(`${PHASE8_URL}/link-audio-ids/${courseCode}`, {}, {
        timeout: 120000 // 2 min for linking
      })
      linked = linkResponse.data?.totalLinked || linkResponse.data?.results?.total || 0
    } catch (linkErr) {
      logger.warn(`Audio linking for ${courseCode}: ${linkErr.code === 'ECONNREFUSED' ? 'Phase 8 not running' : linkErr.message}`)
    }

    // Invalidate cache and re-fetch stats with fresh data
    invalidateAudioStatsCache(courseCode)
    const stats = await getDirectAudioStats(courseCode)

    res.json({
      success: true,
      linked,
      stats
    })
  } catch (error) {
    logger.error(`Link-and-recount error for ${courseCode}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// GET /api/production/:courseCode/audio-pipeline/missing
// Get detailed list of missing audio with sample playback URLs for voice matching
// AZURE COUNTS: Direct Supabase via getDirectAudioStats() — fast, cached
// ELEVENLABS COUNTS: Handled locally (shared audio, welcomes)
app.get('/api/production/:courseCode/audio-pipeline/missing', async (req, res) => {
  const { courseCode } = req.params
  logger.info(`Getting missing audio details for ${courseCode}`)

  try {
    // =========================================================================
    // AZURE TTS COUNTS: Direct Supabase via getDirectAudioStats() — fast, cached
    // =========================================================================
    const stats = await getDirectAudioStats(courseCode)
    const breakdown = stats.breakdown
    // "Missing" now means no audio exists. Slots whose audio is already
    // rendered and storage-verified — they were simply never bound — are
    // reported as `unlinked`, their own count with its own fix (link, no TTS).
    const unlinkedCounts = stats.unlinkedBreakdown || { known: 0, target1: 0, target2: 0, presentation: 0 }
    const trulyMissingCounts = stats.missingBreakdown || breakdown
    const sumRoles = (b) => (b.known || 0) + (b.target1 || 0) + (b.target2 || 0) + (b.presentation || 0)
    const azureMissing = sumRoles(trulyMissingCounts)
    const azureUnlinked = sumRoles(unlinkedCounts)

    const supabase = supabaseClient.getClient()
    const knownLang = stats.course?.known_lang || 'eng'
    const releaseTarget = stats.releaseTarget || 260

    // =========================================================================
    // SAMPLE AUDIO: Get one sample per role for voice matching UI
    // =========================================================================
    const samplesByRole = { known: null, target1: null, target2: null, presentation: null }

    const { data: sampleAudio } = await supabase
      .from('course_audio')
      .select('id, text, role, voice_id, s3_key')
      .eq('course_code', courseCode)
      .not('s3_key', 'like', 'pending/%')
      .in('role', ['known', 'target1', 'target2', 'presentation'])
      .limit(100)

    for (const sa of sampleAudio || []) {
      if (!samplesByRole[sa.role]) {
        samplesByRole[sa.role] = {
          text: sa.text,
          audioId: sa.id,
          voiceId: sa.voice_id,
          s3Key: sa.s3_key
        }
      }
    }

    // Generate signed URLs for samples
    for (const role of ['known', 'target1', 'target2', 'presentation']) {
      if (samplesByRole[role]) {
        try {
          const url = await s3Service.getAudioSignedUrl(samplesByRole[role].audioId, 3600, {
            s3Key: samplesByRole[role].s3Key
          })
          samplesByRole[role].url = url
        } catch (e) {
          logger.warn(`Could not get signed URL for ${role} sample: ${e.message}`)
        }
      }
    }

    // =========================================================================
    // ELEVENLABS: Shared audio (encouragements, instructions, welcome)
    // =========================================================================
    const SHARED_AUDIO_REQUIREMENTS = { encouragement: 48, instruction: 48 }

    const { count: encCount } = await supabase
      .from('shared_audio')
      .select('*', { count: 'exact', head: true })
      .eq('language', knownLang)
      .eq('audio_type', 'encouragement')

    const { count: instrCount } = await supabase
      .from('shared_audio')
      .select('*', { count: 'exact', head: true })
      .eq('language', knownLang)
      .eq('audio_type', 'instruction')

    const sharedAudio = {
      language: knownLang,
      encouragements: {
        expected: SHARED_AUDIO_REQUIREMENTS.encouragement,
        existing: encCount || 0,
        missing: Math.max(0, SHARED_AUDIO_REQUIREMENTS.encouragement - (encCount || 0))
      },
      instructions: {
        expected: SHARED_AUDIO_REQUIREMENTS.instruction,
        existing: instrCount || 0,
        missing: Math.max(0, SHARED_AUDIO_REQUIREMENTS.instruction - (instrCount || 0))
      }
    }

    // Welcome audio check
    // Welcome audio — check course_audio table
    let welcomeStatus = { exists: false, hasAudio: false, details: null }
    try {
      const { data: welcomeAudio } = await supabase
        .from('course_audio')
        .select('id, s3_key, voice_id, duration_ms')
        .eq('course_code', courseCode)
        .eq('role', 'welcome')
        .not('s3_key', 'like', 'pending/%')
        .limit(1)
        .single()
      if (welcomeAudio) {
        welcomeStatus = {
          exists: true,
          hasAudio: true,
          hasDuration: (welcomeAudio.duration_ms || 0) > 0,
          details: { id: welcomeAudio.id, duration: welcomeAudio.duration_ms, voice: welcomeAudio.voice_id }
        }
      }
    } catch (e) { /* no welcome audio */ }

    // =========================================================================
    // BUILD RESPONSE: Supabase data for Azure, local data for ElevenLabs
    // =========================================================================
    const sharedMissing = sharedAudio.encouragements.missing + sharedAudio.instructions.missing
    const welcomeMissing = welcomeStatus.hasAudio ? 0 : 1
    const totalMissing = azureMissing + sharedMissing + welcomeMissing

    // Build missing arrays for UI (empty - UI uses counts, detail lists not needed)
    const missingByRole = { known: [], target1: [], target2: [], presentation: [] }

    res.json({
      success: true,
      courseCode,
      releaseTarget,
      totalMissing,
      totalPhrases: stats.totalPhrases || 0,
      totalLegos: stats.totalNewLegos || 0,
      existingCounts: stats.existingByRole || { known: 0, target1: 0, target2: 0, presentation: 0 },

      // Breakdown for Azure (UI reads counts via byProcess)
      missing: missingByRole,
      missingCounts: trulyMissingCounts,  // no audio anywhere — needs TTS
      unlinkedCounts,                     // audio exists in storage, slot unbound
      totalUnlinked: azureUnlinked,
      unboundCounts: breakdown,           // unlinked + missing, the old meaning
      copyable: stats.toCopy || 0,        // exists in another course, right voice
      storageBroken: stats.storageBroken || 0,
      storageBrokenBreakdown: stats.storageBrokenBreakdown || { known: 0, target1: 0, target2: 0 },
      samples: samplesByRole,

      // Seeds/LEGOs included in deduped counts (no separate tracking needed)
      seeds: { counts: {}, missing: { known: [], target1: [], target2: [] }, totalMissing: 0 },
      legos: { counts: {}, missing: { known: [], target1: [], target2: [] }, totalMissing: 0 },

      // ElevenLabs (local)
      sharedAudio,
      welcome: welcomeStatus,

      // Summary by generation process. Labels are provider-neutral: the
      // actual voice per role comes from voice_config (presentations resolve
      // to the English clone on eng-known courses), not a hardcoded engine.
      byProcess: {
        azure: {
          label: 'Course TTS (Phrases)',
          missing: trulyMissingCounts.known + trulyMissingCounts.target1 + trulyMissingCounts.target2,
          unlinked: unlinkedCounts.known + unlinkedCounts.target1 + unlinkedCounts.target2,
          categories: ['known', 'target1', 'target2']
        },
        azureSeeds: {
          label: 'Course TTS (Seeds)',
          missing: 0,  // Included in deduped counts
          unlinked: 0,
          categories: []
        },
        azureLegos: {
          label: 'Intros (LEGO debuts)',
          missing: trulyMissingCounts.presentation,
          unlinked: unlinkedCounts.presentation || 0,
          categories: ['presentation']
        },
        elevenLabs: {
          label: 'UI Audio (shared)',
          missing: sharedMissing + welcomeMissing,
          categories: ['encouragements', 'instructions', 'welcome']
        }
      }
    })

  } catch (error) {
    logger.error(`Missing audio error for ${courseCode}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// GET /api/production/:courseCode/audio-pipeline/ungeneratable
// List items whose text is empty/punctuation-only AND have no audio linked.
// These are silently filtered by Phase 8 generation, so the dashboard needs
// to surface them — otherwise the user sees "X missing", clicks generate,
// nothing changes, and they have no idea why.
app.get('/api/production/:courseCode/audio-pipeline/ungeneratable', async (req, res) => {
  const { courseCode } = req.params

  try {
    const supabase = supabaseClient.getClient()
    if (!supabase) return res.status(500).json({ error: 'Database not initialized' })

    const items = []

    // Practice phrases — known/target1/target2 with NULL audio_id
    const { data: phrases, error: pErr } = await supabase
      .from('course_practice_phrases')
      .select('id, known_text, target_text, known_audio_id, target1_audio_id, target2_audio_id')
      .eq('course_code', courseCode)
      .or('known_audio_id.is.null,target1_audio_id.is.null,target2_audio_id.is.null')
      .limit(10000)
    if (pErr) throw pErr

    for (const row of phrases || []) {
      if (row.known_audio_id === null && isPunctuationOnly(row.known_text)) {
        items.push({ source: 'phrase', id: row.id, role: 'known', text: row.known_text || '' })
      }
      if (row.target1_audio_id === null && isPunctuationOnly(row.target_text)) {
        items.push({ source: 'phrase', id: row.id, role: 'target1', text: row.target_text || '' })
      }
      if (row.target2_audio_id === null && isPunctuationOnly(row.target_text)) {
        items.push({ source: 'phrase', id: row.id, role: 'target2', text: row.target_text || '' })
      }
    }

    // LEGOs — known/target1 with NULL audio_id
    const { data: legos, error: lErr } = await supabase
      .from('course_legos')
      .select('lego_id, seed_number, lego_index, known_text, target_text, known_audio_id, target1_audio_id')
      .eq('course_code', courseCode)
      .or('known_audio_id.is.null,target1_audio_id.is.null')
      .limit(10000)
    if (lErr) throw lErr

    for (const row of legos || []) {
      if (row.known_audio_id === null && isPunctuationOnly(row.known_text)) {
        items.push({ source: 'lego', id: row.lego_id, seed: row.seed_number, legoIndex: row.lego_index, role: 'known', text: row.known_text || '' })
      }
      if (row.target1_audio_id === null && isPunctuationOnly(row.target_text)) {
        items.push({ source: 'lego', id: row.lego_id, seed: row.seed_number, legoIndex: row.lego_index, role: 'target1', text: row.target_text || '' })
      }
    }

    res.json({
      success: true,
      courseCode,
      count: items.length,
      items
    })
  } catch (error) {
    logger.error(`Ungeneratable items error for ${courseCode}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// GET /api/production/:courseCode/audio-pipeline/orphan-legos
// Find NEW LEGOs that don't have any phrases (position=0 is the debut phrase)
// Phrase table uses seed_number + lego_index to identify the LEGO, not lego_id
app.get('/api/production/:courseCode/audio-pipeline/orphan-legos', async (req, res) => {
  const { courseCode } = req.params
  logger.info(`Finding orphan LEGOs for ${courseCode}`)

  try {
    const supabase = supabaseClient.getClient()

    // Get all NEW LEGOs (only new LEGOs need debut phrases)
    const { data: legos, error: legosError } = await supabase
      .from('course_legos')
      .select('lego_id, seed_number, lego_index, known_text, target_text, type')
      .eq('course_code', courseCode)
      .eq('is_new', true)

    if (legosError) throw legosError

    // Get all practice phrases (any phrase, position 0 is debut)
    // Use seed_number + lego_index to identify which LEGO has phrases
    const { data: phrases, error: phrasesError } = await supabase
      .from('course_practice_phrases')
      .select('seed_number, lego_index')
      .eq('course_code', courseCode)

    if (phrasesError) throw phrasesError

    // Build set of LEGOs that have at least one phrase
    const legosWithPhrases = new Set(
      (phrases || []).map(p => `${p.seed_number}-${p.lego_index}`)
    )

    // Find LEGOs without any phrases
    const orphanLegos = (legos || []).filter(l =>
      !legosWithPhrases.has(`${l.seed_number}-${l.lego_index}`)
    )

    logger.info(`Found ${orphanLegos.length} orphan LEGOs (LEGOs without any phrases)`)

    res.json({
      success: true,
      orphanLegos,
      total: orphanLegos.length
    })
  } catch (error) {
    logger.error(`Orphan LEGOs error for ${courseCode}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// POST /api/production/:courseCode/audio-pipeline/fix-orphan-legos
// REPORTS LEGOs that have no practice phrases. It used to "fix" them by writing
// the bare LEGO out as a BUILD row — a row the learner never hears — which zeroed
// the orphan count without teaching anything. See the note in the handler.
app.post('/api/production/:courseCode/audio-pipeline/fix-orphan-legos', async (req, res) => {
  const { courseCode } = req.params
  const { dryRun = false } = req.body

  try {
    const supabase = supabaseClient.getClient()

    // OPTIMIZATION: Quick count of new LEGOs first - most courses have none
    const { count: newLegoCount, error: countError } = await supabase
      .from('course_legos')
      .select('*', { count: 'exact', head: true })
      .eq('course_code', courseCode)
      .eq('is_new', true)

    if (countError) throw countError

    // Fast path: no new LEGOs means no orphans possible
    if (!newLegoCount || newLegoCount === 0) {
      return res.json({ success: true, addedCount: 0, message: 'No new LEGOs to check' })
    }

    logger.info(`Fixing orphan LEGOs for ${courseCode} (${newLegoCount} new LEGOs, dryRun: ${dryRun})`)

    // Get all NEW LEGOs (we know there are some)
    const { data: legos, error: legosError } = await supabase
      .from('course_legos')
      .select('lego_id, seed_number, lego_index, known_text, target_text, type')
      .eq('course_code', courseCode)
      .eq('is_new', true)

    if (legosError) throw legosError

    // Only get phrases for the seeds that have new LEGOs (much smaller query)
    const seedNumbers = [...new Set(legos.map(l => l.seed_number))]
    const { data: phrases, error: phrasesError } = await supabase
      .from('course_practice_phrases')
      .select('seed_number, lego_index')
      .eq('course_code', courseCode)
      .in('seed_number', seedNumbers)

    if (phrasesError) throw phrasesError

    // Build set of LEGOs that have at least one phrase
    const legosWithPhrases = new Set(
      (phrases || []).map(p => `${p.seed_number}-${p.lego_index}`)
    )

    // Find LEGOs without any phrases
    const orphanLegos = (legos || []).filter(l =>
      !legosWithPhrases.has(`${l.seed_number}-${l.lego_index}`)
    )

    if (orphanLegos.length === 0) {
      return res.json({ success: true, addedCount: 0, message: 'No orphan LEGOs found' })
    }

    // ── This route no longer writes (2026-08-26). It REPORTS. ───────────────
    //
    // It used to "fix" an orphan LEGO by writing the LEGO's own target out as a
    // BUILD phrase at position 1. Every row it produced was a bare-LEGO row by
    // construction — and a bare-LEGO row is never played: intro and debut both
    // render the LEGO straight from course_legos, and the round generator claims
    // that phrase id whether a row exists or not. So the "fix" made the orphan
    // count go to zero while the learner still heard nothing new. It made the
    // measurement look right, which is worse than leaving it looking wrong.
    //
    // ralph-methodology.md: a BUILD phrase is the new LEGO plugged into PRIOR
    // vocabulary. A LEGO with no phrases needs phrases AUTHORED, through
    // POST /api/v2/phrases/:courseCode or /api/seed/complete, both of which
    // validate vocab, containment and ZUT. There is no cheap row that stands in
    // for that, so this route hands back the list and says so.
    //
    // Verified before removal: zero rows in the estate carry this route's
    // signature (metadata IS NULL, position 1, id ending B01) — it never fired
    // against production data, so nothing needs cleaning up behind it.
    logger.info(
      `${courseCode}: ${orphanLegos.length} orphan LEGO(s) have no practice phrases — ` +
      'reporting only; a bare-LEGO debut row would never be played'
    )

    res.json({
      success: true,
      addedCount: 0,
      needsPhrases: orphanLegos.length,
      dryRun: !!dryRun,
      orphanLegos: orphanLegos.map(l => ({
        lego_id: l.lego_id,
        known_text: l.known_text,
        target_text: l.target_text
      })),
      message:
        `${orphanLegos.length} LEGO(s) have no practice phrases. This route reports them; ` +
        'it no longer writes a bare-LEGO debut row, because such a row is never played. ' +
        'Author real BUILD/USE phrases via POST /api/v2/phrases/:courseCode.'
    })
  } catch (error) {
    logger.error(`Fix orphan LEGOs error for ${courseCode}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// POST /api/production/:courseCode/audio-pipeline/sync-s3
// Sync existing S3 audio files to Supabase (import existing audio)
app.post('/api/production/:courseCode/audio-pipeline/sync-s3', async (req, res) => {
  const { courseCode } = req.params
  logger.info(`Starting S3 to Supabase sync for ${courseCode}`)

  try {
    // Step 1: Get ALL audio needs directly from database (not limited like Phase 8 plan)
    const supabase = supabaseClient.getClient()

    // Get course voices (voice_config JSONB column, courses.course_code is PK)
    const { data: courseData } = await supabase
      .from('courses')
      .select('voice_config')
      .eq('course_code', courseCode)
      .single()

    const voiceConfig = courseData?.voice_config || {}
    const voices = {
      known: voiceConfig.known,
      target1: voiceConfig.target1,
      target2: voiceConfig.target2
    }

    // Get all practice phrases for this course
    const { data: phrases, error: phrasesError } = await supabase
      .from('course_practice_phrases')
      .select('seed_number, lego_index, position, known_text, target_text')
      .eq('course_code', courseCode)

    if (phrasesError) throw phrasesError

    logger.info(`Found ${phrases?.length || 0} practice phrases in database for ${courseCode}`)

    // Parse course code for languages
    const parts = courseCode.split('_for_')
    const targetLang = parts[0] || 'zho'
    const knownLang = parts[1] || 'eng'

    // Build samples list with UUIDs
    const samples = []
    const seen = new Set()

    for (const phrase of phrases || []) {
      // Target1 audio
      if (phrase.target_text && voices.target1) {
        const uuid = supabaseClient.generateAudioUUID(voices.target1, phrase.target_text, targetLang, 'target1', 'slow')
        if (!seen.has(uuid)) {
          seen.add(uuid)
          samples.push({ uuid, text: phrase.target_text, lang: targetLang, role: 'target1' })
        }
      }
      // Target2 audio
      if (phrase.target_text && voices.target2) {
        const uuid = supabaseClient.generateAudioUUID(voices.target2, phrase.target_text, targetLang, 'target2', 'slow')
        if (!seen.has(uuid)) {
          seen.add(uuid)
          samples.push({ uuid, text: phrase.target_text, lang: targetLang, role: 'target2' })
        }
      }
      // Known audio
      if (phrase.known_text && voices.known) {
        const uuid = supabaseClient.generateAudioUUID(voices.known, phrase.known_text, knownLang, 'known', 'natural')
        if (!seen.has(uuid)) {
          seen.add(uuid)
          samples.push({ uuid, text: phrase.known_text, lang: knownLang, role: 'known' })
        }
      }
    }

    logger.info(`Extracted ${samples.length} unique audio needs from database`)

    if (samples.length === 0) {
      return res.json({ success: true, message: 'No audio samples needed', synced: 0 })
    }

    // Step 2: Batch check which UUIDs exist in S3
    const uuids = samples.map(s => s.uuid)
    const existsResults = await s3Service.batchCheckAudio(uuids, process.env.S3_BUCKET || 'ssi-audio-stage')

    const existingInS3 = samples.filter(s => existsResults[s.uuid])
    logger.info(`Found ${existingInS3.length}/${samples.length} samples in S3`)

    if (existingInS3.length === 0) {
      return res.json({ success: true, message: 'No matching audio in S3', synced: 0 })
    }

    // Step 3: Register in Supabase (v13: use course_audio table)
    let synced = 0
    let skipped = 0
    let errors = 0

    for (const sample of existingInS3) {
      try {
        // Check if already registered (v13: course_audio with text_normalized)
        const normalizedText = normalizeForAudio(sample.text)
        const { data: existing } = await supabase
          .from('course_audio')
          .select('id')
          .eq('course_code', courseCode)
          .eq('text_normalized', normalizedText)
          .eq('role', sample.role)
          .single()

        if (existing) {
          skipped++
          continue
        }

        // Register the audio (v13: course_audio is flat)
        const { error } = await supabase
          .from('course_audio')
          .insert({
            course_code: courseCode,
            text: sample.text,
            text_normalized: normalizedText,
            language: sample.lang,
            role: sample.role,
            voice_id: voices[sample.role] || null,
            origin: 'tts',
            s3_key: `${sample.uuid}.mp3`
          })

        if (error && error.code !== '23505') {
          logger.warn(`Error registering ${sample.uuid}: ${error.message}`)
          errors++
        } else {
          synced++
        }
      } catch (err) {
        logger.warn(`Error processing ${sample.uuid}: ${err.message}`)
        errors++
      }
    }

    logger.info(`S3 sync complete: ${synced} synced, ${skipped} skipped, ${errors} errors`)
    res.json({
      success: true,
      totalInPlan: samples.length,
      foundInS3: existingInS3.length,
      synced,
      skipped,
      errors
    })
  } catch (error) {
    logger.error(`S3 sync error for ${courseCode}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// Database-First Course Data Endpoints
// =============================================================================

// Get seeds from database
app.get('/api/production/:courseCode/seeds', async (req, res) => {
  const { courseCode } = req.params
  const status = req.query.status || 'all'  // Default to all statuses (draft, released, etc.)
  try {
    const seeds = await courseDataService.getSeedsByCourse(courseCode, { status })

    // Transform database format to match frontend expectations:
    // - course_legos → legos
    // - course_practice_phrases → basket_phrases
    const transformedSeeds = seeds.map(seed => ({
      ...seed,
      legos: (seed.course_legos || []).map(lego => ({
        ...lego,
        basket_phrases: lego.course_practice_phrases || []
      }))
    }))

    // Remove the original nested properties to avoid confusion
    transformedSeeds.forEach(seed => {
      delete seed.course_legos
      seed.legos.forEach(lego => {
        delete lego.course_practice_phrases
      })
    })

    res.json({
      courseCode,
      count: transformedSeeds.length,
      seeds: transformedSeeds
    })
  } catch (error) {
    logger.error(`Error fetching seeds for ${courseCode}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// Get LEGOs from database
app.get('/api/production/:courseCode/legos', async (req, res) => {
  const { courseCode } = req.params
  try {
    const legos = await courseDataService.getLegosByCourse(courseCode)
    res.json({
      courseCode,
      count: legos.length,
      legos
    })
  } catch (error) {
    logger.error(`Error fetching legos for ${courseCode}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// Get course progress from database
app.get('/api/production/:courseCode/progress', async (req, res) => {
  const { courseCode } = req.params
  try {
    const progress = await courseDataService.getCourseProgress(courseCode)
    res.json(progress)
  } catch (error) {
    logger.error(`Error fetching progress for ${courseCode}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// ─── THE COURSE-EDIT DOOR (job #391, 2026-10-14) ──────────────────────────────
// Since job #388 agents cannot write course tables by SQL. These routes are how
// they edit instead: one op vocabulary (services/shared/course-edit-ops.cjs), one
// transaction per request, a dry run that is the real transaction rolled back, and
// an undo derived from the before/after rows. All of them sit behind the
// editor-identity gate (content-write-surfaces.cjs) and, being under
// /api/production/:courseCode, behind the course-scope gate too.
const courseEditOps = require('./shared/course-edit-ops.cjs')

const { courseEditUndoDir, writeUndoFile } = require('./shared/course-edit-undo.cjs')

async function courseEditConnect() {
  const { Client } = require('pg')
  const client = new Client({ connectionString: require('./shared/round-index-refresh.cjs').databaseUrl() })
  await client.connect()
  return client
}

// WHO AND WHEN ON EVERY course-edit LOG LINE (cs #888): this service's log carries no timestamps, and a
// dry run or a refused batch writes no content_edit_events row (its transaction rolls back) — so on
// 2026-11-18 23:06-23:12Z a batch that ran real UPDATE/INSERTs on live and rolled back left no record of
// who sent it. Every line now names the caller, the time, the size and whether it was a dry run.
function courseEditTag(req, ops, apply) {
  const who = req.editorIdentity?.id || req.get?.('x-agent-id') || 'unidentified'
  return `at ${new Date().toISOString()} by ${who} (${Array.isArray(ops) ? ops.length : 0} op(s), ${apply ? 'apply' : 'dry run'})`
}

async function runCourseEdit(req, res, ops, { apply, courseCode = req.params.courseCode, extra = {}, onApplied = null, eventDetail = {}, handEditor = null }) {
  let plans
  try {
    plans = courseEditOps.planOps(ops, courseCode)
  } catch (err) {
    req.contentEdit?.wroteNothing()
    return res.status(400).json({ error: err.message, code: err.code || 'BAD_OP', index: err.index })
  }
  if (apply && plans.some(p => p.structural)) {
    let courseStatus = null
    try {
      const { data: c } = await supabaseClient.getClient().from('courses').select('status').eq('course_code', courseCode).maybeSingle()
      courseStatus = c ? c.status : null
    } catch (e) { req.contentEdit?.wroteNothing(); return res.status(503).json({ error: `cannot read course status: ${e.message}`, code: 'STATUS_UNREADABLE', applied: false }) }
    const kaiGo = agentAdminIdentity.kaiGoFromRequest(req)
    const refused = courseEditOps.structuralGate({ plans, courseStatus, apply, tomGo: req.body?.tom_go, kaiGo })
    if (refused) { req.contentEdit?.wroteNothing(); return res.status(refused.status).json({ error: refused.error, code: refused.code, applied: false }) }
    if (req.body?.tom_go) eventDetail = { ...eventDetail, tom_go: req.body.tom_go }
    if (kaiGo) eventDetail = { ...eventDetail, kai_go: kaiGo }
  }
  if (!apply) req.contentEdit?.wroteNothing()
  try {
    const out = await courseEditOps.runPlans({
      connect: courseEditConnect,
      courseCode,
      plans,
      apply,
      approval: req.body?.approval || null,
      previewTiles: req.body?.previewTiles === true,
      handEditor, // only the course editor's router passes this (cs #128·AL)
      eventId: () => req.contentEdit.record({
        scope: {
          seed_numbers: [...new Set(ops.map(o => Number(o.seed_number || o.row?.seed_number)).filter(Number.isFinite))],
          lego_ids: [...new Set(ops.map(o => o.lego_id).filter(Boolean))],
          phrase_ids: [...new Set(ops.map(o => o.phrase_id || (o.op === 'phrase.insert' ? o.row?.id : null)).filter(Boolean))],
          rows: ops.length,
        },
        detail: { ops: ops.slice(0, 50).map(o => o.op), op_count: ops.length, ...eventDetail },
      }),
    })
    let undoFile = null, undoFileError = null
    if (out.applied) {
      // A committed edit moves nothing on a phone until content_version moves: the
      // learner app keys its cached course bundle on it, and no trigger bumps it.
      await require('./shared/course-version.cjs').bumpCourseVersion(supabaseClient.getClient(), courseCode, 'patch').catch(e =>
        logger.warn(`[course-edit] content_version bump failed for ${courseCode}: ${e.message}`))
      // ...and nothing moves on a booth either until its cached queues let go of the old words:
      // a reader's Re-record card shows the change on its very next load (job #113).
      try { require('./voice-engine/recordist-queue.cjs').afterCourseContentEdit() } catch (e) {
        logger.warn(`[course-edit] booth queue caches not dropped for ${courseCode}: ${e.message}`)
      }
      if (onApplied) await Promise.resolve(onApplied(out)).catch(e => logger.warn(`[course-edit] after-apply hook failed for ${courseCode}: ${e.message}`))
      if (out.undo_ops.length) {
        try {
          undoFile = writeUndoFile({ courseCode, eventId: req.contentEdit?.eventId || null, actor: req.editorIdentity?.id || null,
            undoOps: out.undo_ops, extra: eventDetail.kai_go ? { kai_go: eventDetail.kai_go } : {} })
        } catch (e) { undoFileError = e.message; undoFile = null }
      }
      logger.info(`[course-edit] ${courseCode}: ${ops.length} op(s) applied by ${req.editorIdentity?.id} (event ${req.contentEdit?.eventId}) ${courseEditTag(req, ops, true)}`)
    } else {
      logger.info(`[course-edit] ${courseCode}: dry run rolled back ${courseEditTag(req, ops, false)}`)
    }
    res.json({
      ok: true,
      dryRun: !out.applied,
      applied: out.applied,
      event_id: out.applied ? (req.contentEdit?.eventId || null) : null,
      results: out.results,
      undo_ops: out.undo_ops,
      undo_file: undoFile,
      ...(undoFileError ? { undo_file_error: undoFileError } : {}),
      ...extra,
      ...(out.applied ? {} : { note: 'Dry run: the transaction ran and was rolled back. Send "apply": true to commit.' }),
    })
  } catch (err) {
    // A database refusal (a guard trigger such as #912's debut-practice guard, a
    // constraint) is the answer, not a crash: 409 with Postgres's own words.
    const refusedByDb = !!err.severity && /^[0-9A-Z]{5}$/.test(String(err.code || ''))
    const status = err.code === 'BAD_APPROVAL' ? 400 : err.code === 'NOT_FOUND' ? 404 : ((err instanceof courseEditOps.EditOpError || refusedByDb) ? 409 : 500)
    if (status !== 500) req.contentEdit?.wroteNothing()
    logger.warn(`[course-edit] ${courseCode}: refused/failed ${courseEditTag(req, ops, apply)} — ${err.message}`)
    res.status(status).json({ error: err.message, code: err.code || 'EDIT_FAILED', index: err.index, applied: false })
  }
}

// The vocabulary, read-only.
app.get('/api/production/:courseCode/edit-ops', (req, res) => {
  res.json({ ops: courseEditOps.OP_HELP, max_ops: courseEditOps.MAX_OPS,
    single: `POST /api/production/${req.params.courseCode}/edit  {op…}  (applies; "dryRun": true to preview)`,
    batch: `POST /api/production/${req.params.courseCode}/edit-batch  {"ops":[…]}  (dry run unless "apply": true)` })
})

// ONE op, applied unless it says dryRun:true.
app.post('/api/production/:courseCode/edit', async (req, res) => {
  const { dryRun, previewTiles, ...op } = req.body || {}
  return runCourseEdit(req, res, [op], { apply: dryRun !== true })
})

// MANY ops, one transaction, a DRY RUN unless "apply": true. "undo_file" replays
// an undo written by an earlier apply of this course.
async function editBatch(req, res) {
  const body = req.body || {}
  let ops = body.ops
  if (body.undo_file) {
    const name = path.basename(String(body.undo_file))
    try {
      ops = JSON.parse(fs.readFileSync(path.join(courseEditUndoDir(req.params.courseCode), name), 'utf8')).undo_ops
    } catch (e) {
      req.contentEdit?.wroteNothing()
      return res.status(404).json({ error: `undo_file ${name}: ${e.message}`, code: 'NO_UNDO_FILE' })
    }
  }
  // NO HEAVY WRITES THROUGH THIS DOOR (cs #835; Tom 2026-11-18: "There should be no need to write to the live
  // database in a heavy way"). More than EDIT_BATCH_MAX_OPS ops in one request is refused before any DB work:
  // compute on the nightly copy, emit a changeset (services/shared/changeset.cjs), and let
  // tools/changeset/apply-changeset.cjs push it in small governed batches at night. Replaying an undo is exempt,
  // because an undo must always be able to run whole.
  if (!body.undo_file && Array.isArray(ops) && ops.length > EDIT_BATCH_MAX_OPS) {
    req.contentEdit?.wroteNothing()
    return res.status(413).json({ error: `${ops.length} ops in one request (max ${EDIT_BATCH_MAX_OPS}): a heavy write to the live DB. Compute on the nightly copy, write a changeset (services/shared/changeset.cjs) and apply it with tools/changeset/apply-changeset.cjs (small governed batches, quiet hours). Design: https://watson-1.tail4968cb.ts.net/d/973c9f34`, code: 'BULK_EDIT', applied: false })
  }
  const eventDetail = body.changeset && typeof body.changeset === 'object' ? { changeset: { id: String(body.changeset.id || '').slice(0, 120), batch: Number(body.changeset.batch) || null } } : {}
  // Paced and stamped by the load governor (cs #785·AX): one admission per applied batch, stamp in the event.
  if (body.apply === true) eventDetail.load_gate = await require('./shared/db-load-gate.cjs').admitBatch(`edit-batch:${req.params.courseCode}`, Array.isArray(ops) ? ops.length : 0)
  return runCourseEdit(req, res, ops, { apply: body.apply === true, eventDetail })
}
const EDIT_BATCH_MAX_OPS = 100
app.post('/api/production/:courseCode/edit-batch', editBatch)
// The same door for a SIGNED agent (tools/agent-admin/call.cjs): /api/admin is the prefix the
// agent front door verifies, so the content-edit event names the agent, not "undeclared-loopback".
// Same engine, same dry-run default, same undo file, same gates (job #544).
app.post('/api/admin/course-edit/:courseCode/edit-batch', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  return editBatch(req, res)
})

// ─── ADMIN EDIT DOORS FOR AGENTS (Tom 2026-10-14, r-2026-10-14-kai-is-team-his-agents-get) ─
// Both ride the course-edit engine: one transaction, a DRY RUN unless "apply": true,
// a derived undo (undo_file, replayed through edit-batch), a before-state assertion.
// They live under /api/admin so a signed agent holding admin:all reaches them
// (agentFrontDoor); an admin session reaches them as before.
const pageAll = (build) => readAllPages(build, { pageSize: 1000 })

// Dialect/version parts are allowed (cym_nv2_for_eng, cym_s_for_eng): the bare
// shape refused every Welsh dialect course (lanes review of 3fb3cbf). The route's
// own course lookup still refuses a code that does not exist.
const ADMIN_COURSE_CODE = /^[a-z]{2,4}(?:_[a-z0-9]+)*_for_[a-z]{2,4}$/
const FORCE_RECOMPUTE_MAX = 50

// POST /api/admin/recompute-decompositions
//   {courseCode, phrase_ids?: [..], seeds?: [..], apply?: bool, force?: bool}
// Word-tile decomposition recomputed CONTENT-keyed (stored gloss vs the LEGO's
// current known_text) for the listed phrases, or every phrase of the listed seeds.
// "force": true (phrase_ids only, at most FORCE_RECOMPUTE_MAX) recomputes the named
// phrases even when no gloss has drifted, including phrases with no tiles at all.
// Sets decomposition + decomposition_course_version only. Port of
// tools/course-optimization/refresh-stale-phrase-decompositions.cjs.
app.post('/api/admin/recompute-decompositions', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const body = req.body || {}
  const courseCode = String(body.courseCode || '')
  const refuse = (status, error, code = 'BAD_REQUEST') => { req.contentEdit?.wroteNothing(); return res.status(status).json({ error, code }) }
  if (!ADMIN_COURSE_CODE.test(courseCode)) return refuse(400, 'courseCode required (e.g. fra_for_eng)')
  const phraseIds = Array.isArray(body.phrase_ids) ? [...new Set(body.phrase_ids.map(String))] : []
  let seeds = []
  try { seeds = body.seeds === undefined ? [] : require('./shared/seed-approval.cjs').parseSeedList(body.seeds) } catch (e) { return refuse(400, e.message) }
  if (!phraseIds.length && !seeds.length) return refuse(400, 'give "phrase_ids" and/or "seeds": this door never sweeps a whole course')
  if (phraseIds.some(id => !id.startsWith(courseCode + ':'))) return refuse(400, `every phrase id must start "${courseCode}:"`)
  // FORCE (cs #861, following #858·AN): a phrase with NO tiles, or with the tiles of a DIFFERENT
  // sentence whose glosses still match their LEGOs, looks "fresh" to the content-keyed staleness
  // test, and a phrase with no decomposition is never even considered — so no door could repair
  // either. Force recomputes exactly the NAMED phrases (planRecompute's forceIds, the same path
  // refreshTilesForSlots uses). It is refused with seeds, or with no phrase_ids, so it can never
  // sweep a seed or a course; capped so a long list is a deliberate second call. The dry-run
  // default, the planner's SKIP statuses and the before-state `expect` (null for an untiled row)
  // are unchanged. Without "force" this door behaves exactly as before.
  const force = body.force === true
  if (force) {
    if (seeds.length) return refuse(400, '"force" recomputes named phrases only: give "phrase_ids", never "seeds"')
    if (!phraseIds.length) return refuse(400, '"force" needs "phrase_ids"')
    if (phraseIds.length > FORCE_RECOMPUTE_MAX) return refuse(400, `"force" takes at most ${FORCE_RECOMPUTE_MAX} phrase_ids per call (got ${phraseIds.length})`)
  }
  try {
    const sb = supabaseClient.getClient()
    const { data: course, error: cErr } = await sb.from('courses').select('version').eq('course_code', courseCode).maybeSingle()
    if (cErr) throw cErr
    if (!course) return refuse(404, `course not found: ${courseCode}`, 'NOT_FOUND')
    const cols = 'id, seed_number, lego_index, target_text, decomposition'
    const phrases = new Map()
    for (let i = 0; i < phraseIds.length; i += 200) {
      for (const r of await pageAll(() => sb.from('course_practice_phrases').select(cols).eq('course_code', courseCode).in('id', phraseIds.slice(i, i + 200)))) phrases.set(r.id, r)
    }
    for (let i = 0; i < seeds.length; i += 100) {
      for (const r of await pageAll(() => sb.from('course_practice_phrases').select(cols).eq('course_code', courseCode).in('seed_number', seeds.slice(i, i + 100)))) phrases.set(r.id, r)
    }
    const missing = phraseIds.filter(id => !phrases.has(id))
    const legos = await pageAll(() => sb.from('course_legos').select('seed_number, lego_index, target_text, known_text').eq('course_code', courseCode))
    const plan = require('./shared/decomposition-refresh.cjs').planRecompute({
      courseCode, legos, phrases: [...phrases.values()].filter(p => force || p.decomposition), courseVersion: course.version ?? null,
      ...(force ? { forceIds: new Set(phraseIds) } : {}),
    })
    const extra = { summary: plan.summary, rows: plan.rows, missing_phrase_ids: missing }
    if (!plan.ops.length) {
      req.contentEdit?.wroteNothing()
      return res.json({ ok: true, dryRun: body.apply !== true, applied: false, results: [], undo_ops: [], ...extra, note: 'Nothing stale to rewrite.' })
    }
    return runCourseEdit(req, res, plan.ops, { apply: body.apply === true, courseCode, extra })
  } catch (err) {
    req.contentEdit?.wroteNothing()
    logger.error('[recompute-decompositions]', err?.message || err)
    res.status(500).json({ error: err?.message || 'unknown error' })
  }
})

// ─── PHRASE v4 DOORS (job #517, r-2026-10-14-phrase-v4-is-the-phrase-builder) ──
// v4 reads a course and lands its gap-fill phrases through these, not psql (#384).
// Logic, and why it is shaped this way: services/shared/phrase-v4-door.cjs.
// GET  /api/admin/phrase-v4/courses          every course with status + BUILD/USE count
// GET  /api/admin/phrase-v4/course/:code     {course, seeds, legos, phrases} (?maxSeed=N)
// POST /api/admin/phrase-v4/gap-fill         {courseCode, rows, tom_go?, apply?}
app.get('/api/admin/phrase-v4/courses', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  try {
    res.json({ courses: await require('./shared/phrase-v4-door.cjs').listCourses(supabaseClient.getClient()) })
  } catch (err) {
    logger.error('[phrase-v4/courses]', err?.message || err)
    res.status(500).json({ error: err?.message || 'unknown error' })
  }
})

app.get('/api/admin/phrase-v4/course/:courseCode', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  if (!ADMIN_COURSE_CODE.test(req.params.courseCode)) return res.status(400).json({ error: 'courseCode required (e.g. fra_for_eng)', code: 'BAD_REQUEST' })
  try {
    const maxSeed = req.query.maxSeed === undefined ? 9999 : Number(req.query.maxSeed)
    if (!Number.isInteger(maxSeed) || maxSeed < 1) return res.status(400).json({ error: 'maxSeed must be a positive integer', code: 'BAD_REQUEST' })
    const data = await require('./shared/phrase-v4-door.cjs').readCourse(supabaseClient.getClient(), req.params.courseCode, { maxSeed, withAudio: req.query.audio === '1' })
    if (!data) return res.status(404).json({ error: `no course ${req.params.courseCode}`, code: 'NOT_FOUND' })
    res.json(data)
  } catch (err) {
    logger.error('[phrase-v4/course]', err?.message || err)
    res.status(500).json({ error: err?.message || 'unknown error' })
  }
})

// READ-ONLY: Popty's per-phrase gates + whole-course ZUT over staged rows (gap-fill-course.cjs's
// gate stage asks this; the apply door asks the same question again). Body {courseCode, rows} (≤ 200).
app.post('/api/admin/phrase-v4/gate', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const door = require('./shared/phrase-v4-door.cjs')
  const body = req.body || {}
  const courseCode = String(body.courseCode || '')
  try {
    if (!Array.isArray(body.rows) || body.rows.length > 200) return res.status(400).json({ error: '"rows" must be an array of at most 200 staged rows', code: 'BAD_REQUEST' })
    const sb = supabaseClient.getClient()
    const data = ADMIN_COURSE_CODE.test(courseCode) && !/^cym/.test(courseCode) ? await door.readCourse(sb, courseCode, { componentsOnly: true }) : null
    const bad = body.rows.length ? door.precheck({ courseCode, rows: body.rows, course: data && data.course, apply: false }) : null
    if (bad) return res.status(bad.status).json({ error: bad.error, code: bad.code })
    const { refused } = await door.gateStagedRows({ sb, courseCode, rows: body.rows, data,
      deps: { ...require('../tools/phrase-gate/gate-check.cjs'), checkPhraseZUT: require('./course-builder/lib/validation.cjs').checkPhraseZUT } })
    res.json({ checked: body.rows.length, refused })
  } catch (err) {
    logger.error('[phrase-v4/gate]', err?.message || err)
    res.status(500).json({ error: err?.message || 'unknown error' })
  }
})

// Preview unless "apply": true. Preview = every gate re-run + the real insert transaction rolled back.
app.post('/api/admin/phrase-v4/gap-fill', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const door = require('./shared/phrase-v4-door.cjs')
  const body = req.body || {}
  const courseCode = String(body.courseCode || '')
  const apply = body.apply === true
  const kaiGo = agentAdminIdentity.kaiGoFromRequest(req)
  const refuse = (status, error, code, more = {}) => { req.contentEdit?.wroteNothing(); return res.status(status).json({ error, code, applied: false, ...more }) }
  try {
    const sb = supabaseClient.getClient()
    const data = ADMIN_COURSE_CODE.test(courseCode) && !/^cym/.test(courseCode) ? await door.readCourse(sb, courseCode, { componentsOnly: true }) : null
    const bad = door.precheck({ courseCode, rows: body.rows, course: data && data.course, apply, tomGo: body.tom_go, kaiGo })
    if (bad) return refuse(bad.status, bad.error, bad.code)
    const { refused } = await door.gateStagedRows({ sb, courseCode, rows: body.rows, data,
      deps: { ...require('../tools/phrase-gate/gate-check.cjs'), checkPhraseZUT: require('./course-builder/lib/validation.cjs').checkPhraseZUT } })
    if (refused.length) return refuse(409, `${refused.length} staged row(s) fail a gate; nothing was written. Cut them from the staged file and send again.`, 'GATE_REFUSED', { refused: refused.slice(0, 50), refused_count: refused.length })
    const existing = await door.readTouchedPhrases(sb, courseCode, body.rows)
    const { rows, skipped } = door.planInsert(courseCode, body.rows, existing)
    const plan = { course: courseCode, status: data.course.status, to_insert: rows.length, skipped: skipped.length,
      by_role: { build: rows.filter(r => r.phrase_role === 'build').length, use: rows.filter(r => r.phrase_role === 'use').length } }
    if (!rows.length) return refuse(200, 'Nothing to insert: every staged row is already on its LEGO.', 'NOTHING_TO_DO', { plan, ok: true })
    return runCourseEdit(req, res, door.toInsertOps(rows), {
      apply, courseCode, extra: { plan, skipped: skipped.slice(0, 50), tom_go: body.tom_go || null }, eventDetail: { tom_go: body.tom_go || null, ...(kaiGo ? { kai_go: kaiGo } : {}), pipeline: 'v4-gap', staged_at: body.staged_at || null },
      onApplied: () => require('./shared/audio-pass-queue.cjs').queueAudioPass(sb, { courseCode, reason: 'v4 gap fill (#924)', requestedBy: req.editorIdentity?.id || null, metadata: { rowsTouched: rows.length } }),
    })
  } catch (err) {
    req.contentEdit?.wroteNothing()
    logger.error('[phrase-v4/gap-fill]', err?.message || err)
    res.status(500).json({ error: err?.message || 'unknown error' })
  }
})

// POST /api/admin/unapprove-seeds  {courseCode, seeds:[..], apply?: bool}
// approved_at = NULL on the listed seeds; decomposition, LEGOs and phrases are
// untouched. Dry run unless "apply": true; the undo re-stamps the old approved_at.
app.post('/api/admin/unapprove-seeds', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const body = req.body || {}
  const courseCode = String(body.courseCode || '')
  const approval = require('./shared/seed-approval.cjs')
  let seeds
  try {
    if (!ADMIN_COURSE_CODE.test(courseCode)) throw Object.assign(new Error('courseCode required (e.g. fra_for_eng)'), { code: 'BAD_REQUEST' })
    seeds = approval.parseSeedList(body.seeds)
  } catch (e) { req.contentEdit?.wroteNothing(); return res.status(400).json({ error: e.message, code: e.code }) }
  return runCourseEdit(req, res, approval.planUnapprove(seeds), { apply: body.apply === true, courseCode })
})

// Update a LEGO. Same door as lego.update; camelCase accepted for old callers.
app.patch('/api/production/:courseCode/lego/:legoId', async (req, res) => {
  const set = {}
  for (const [k, v] of Object.entries(req.body || {})) set[k.replace(/[A-Z]/g, c => '_' + c.toLowerCase())] = v
  delete set.dry_run
  delete set.preview_tiles
  const key = /^[0-9a-f-]{36}$/i.test(req.params.legoId) ? { id: req.params.legoId } : { lego_id: req.params.legoId }
  return runCourseEdit(req, res, [{ op: 'lego.update', ...key, set }], { apply: req.body?.dryRun !== true })
})

// Delete a seed from database (soft delete by removing from course)
app.delete('/api/production/:courseCode/seed/:seedNumber', async (req, res) => {
  const { courseCode, seedNumber } = req.params
  try {
    const eventId = req.contentEdit ? await req.contentEdit.record({ scope: { seed_numbers: [parseInt(seedNumber)] } }) : null
    const result = await courseDataService.deleteSeed(courseCode, parseInt(seedNumber))
    if (!result) {
      return res.status(404).json({ error: `Seed ${seedNumber} not found in course ${courseCode}` })
    }
    res.json({
      success: true,
      deleted: courseDataService.formatSeedId(parseInt(seedNumber)),
      event_id: eventId
    })
  } catch (error) {
    logger.error(`Error deleting seed ${seedNumber} from ${courseCode}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// Get basket phrases for a LEGO
app.get('/api/production/:courseCode/lego/:legoId/basket', async (req, res) => {
  const { courseCode, legoId } = req.params
  try {
    // Parse legoId: "S0001L02" -> seedNumber=1, legoIndex=2
    const seedNumber = courseDataService.parseSeedNumber(legoId)
    const legoIndex = courseDataService.parseLegoIndex(legoId)

    if (!seedNumber || !legoIndex) {
      return res.status(400).json({ error: `Invalid legoId format: ${legoId}` })
    }

    const phrases = await courseDataService.getPracticePhrases(courseCode, seedNumber, legoIndex)
    res.json({
      courseCode,
      legoId,
      count: phrases.length,
      phrases
    })
  } catch (error) {
    logger.error(`Error fetching basket for lego ${legoId}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// Get all baskets for a seed (for LegoBasketViewer)
app.get('/api/production/:courseCode/seed/:seedId/baskets', async (req, res) => {
  const { courseCode, seedId } = req.params
  try {
    // Get seed with all legos and their practice phrases (nested via includeLegos)
    const seedData = await courseDataService.getSeed(courseCode, seedId.toUpperCase(), {
      includeLegos: true  // This includes course_legos (with components JSONB) and course_practice_phrases
    })

    if (!seedData) {
      return res.status(404).json({ error: `Seed ${seedId} not found in ${courseCode}` })
    }

    // Build baskets object keyed by lego_id (e.g., "S0001L01")
    const baskets = {}
    for (const lego of seedData.course_legos || []) {
      // Derive lego_id from seed_number and lego_index
      const derivedSeedId = 'S' + seedData.seed_number.toString().padStart(4, '0')
      const derivedLegoId = derivedSeedId + 'L' + lego.lego_index.toString().padStart(2, '0')

      if (lego.course_practice_phrases && lego.course_practice_phrases.length > 0) {
        baskets[derivedLegoId] = {
          lego: {
            known: lego.known_text,
            target: lego.target_text
          },
          type: lego.type,
          is_new: lego.is_new,
          components: (lego.components || []).map(c => ({
            known: c.known,
            target: c.target
          })),
          practice_phrases: lego.course_practice_phrases.sort((a, b) => a.position - b.position).map(bp => ({
            known: bp.known_text,
            target: bp.target_text,
            position: bp.position,
            word_count: bp.word_count,
            lego_count: bp.lego_count
            // NOTE: phrase_type computed at runtime from position/word_count/lego_count per registry v1.1.0
          }))
        }
      }
    }

    res.json({
      courseCode,
      seedId: courseDataService.formatSeedId(seedData.seed_number),
      seed_pair: {
        known: seedData.known_text,
        target: seedData.target_text
      },
      basketCount: Object.keys(baskets).length,
      baskets
    })
  } catch (error) {
    logger.error(`Error fetching baskets for seed ${seedId}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// SCRIPT VIEW ENDPOINT
// Returns hierarchical structure: seeds -> legos -> phrases for script editing
// =============================================================================

/**
 * Batch lookup audio UUIDs for a set of texts
 * Returns a map: normalized_text -> { known, target1, target2 }
 *
 * Uses audio_registry table (v12 schema) with voice/cadence matching
 * This matches the practice_cycles view join logic
 */
async function batchLookupAudioUuids(supabase, courseCode, knownTexts, targetTexts) {
  const audioMap = new Map()  // normalized_text -> { known?, target1?, target2? }

  // Get course config for voice/cadence matching
  const { data: course, error: courseError } = await supabase
    .from('courses')
    .select('known_lang, target_lang, known_voice, target1_voice, target2_voice, known_cadence, target_cadence')
    .eq('course_code', courseCode)
    .single()

  if (courseError || !course) {
    logger.warn(`Could not find course ${courseCode} for audio lookup`)
    return audioMap
  }

  // Normalize and deduplicate texts
  const normalizedKnown = [...new Set(knownTexts.filter(t => t).map(t => normalizeForAudio(t)))]
  const normalizedTarget = [...new Set(targetTexts.filter(t => t).map(t => normalizeForAudio(t)))]

  if (normalizedKnown.length === 0 && normalizedTarget.length === 0) return audioMap

  // Query known audio (source language)
  if (normalizedKnown.length > 0 && course.known_voice) {
    const { data: knownAudio } = await supabase
      .from('audio_registry')
      .select('audio_id, content_normalized, duration_ms')
      .in('content_normalized', normalizedKnown)
      .eq('language', course.known_lang)
      .eq('voice_id', course.known_voice)
      .eq('cadence', course.known_cadence || 'natural')

    for (const audio of (knownAudio || [])) {
      if (!audioMap.has(audio.content_normalized)) {
        audioMap.set(audio.content_normalized, {})
      }
      const entry = audioMap.get(audio.content_normalized)
      entry.known = audio.audio_id
      entry.known_duration_ms = audio.duration_ms
    }
  }

  // Query target1 audio
  if (normalizedTarget.length > 0 && course.target1_voice) {
    const { data: target1Audio } = await supabase
      .from('audio_registry')
      .select('audio_id, content_normalized, duration_ms')
      .in('content_normalized', normalizedTarget)
      .eq('language', course.target_lang)
      .eq('voice_id', course.target1_voice)
      .eq('cadence', course.target_cadence || 'slow')

    for (const audio of (target1Audio || [])) {
      if (!audioMap.has(audio.content_normalized)) {
        audioMap.set(audio.content_normalized, {})
      }
      const entry = audioMap.get(audio.content_normalized)
      entry.target1 = audio.audio_id
      entry.target1_duration_ms = audio.duration_ms
    }
  }

  // Query target2 audio
  if (normalizedTarget.length > 0 && course.target2_voice) {
    const { data: target2Audio } = await supabase
      .from('audio_registry')
      .select('audio_id, content_normalized, duration_ms')
      .in('content_normalized', normalizedTarget)
      .eq('language', course.target_lang)
      .eq('voice_id', course.target2_voice)
      .eq('cadence', course.target_cadence || 'slow')

    for (const audio of (target2Audio || [])) {
      if (!audioMap.has(audio.content_normalized)) {
        audioMap.set(audio.content_normalized, {})
      }
      const entry = audioMap.get(audio.content_normalized)
      entry.target2 = audio.audio_id
      entry.target2_duration_ms = audio.duration_ms
    }
  }

  return audioMap
}

// Get script view data - all phrases grouped by seed and LEGO
// Queries course_practice_phrases and course_legos directly (NOT the cycle views)
// Supports pagination via query params: seedStart, seedEnd (e.g., S0001, S0030)
app.get('/api/production/:courseCode/script-view', async (req, res) => {
  const { courseCode } = req.params
  const { seedStart, seedEnd, flaggedOnly } = req.query

  // Parse seed range from query params (S0001 -> 1, S0030 -> 30)
  const parseSeedNumber = (s) => {
    if (!s) return null
    const match = String(s).match(/(\d+)/)
    return match ? parseInt(match[1], 10) : null
  }
  let startNum = parseSeedNumber(seedStart)
  let endNum = parseSeedNumber(seedEnd)

  // Enforce max seed range to prevent runaway queries that exhaust DB connections
  // practice_cycles view does 3 LEFT JOINs with regexp — loading 296 seeds can take 5+ minutes
  const MAX_SEED_RANGE = 50
  if (startNum !== null && endNum !== null && (endNum - startNum) > MAX_SEED_RANGE) {
    endNum = startNum + MAX_SEED_RANGE
    logger.warn(`[ScriptView] Clamped seed range to max ${MAX_SEED_RANGE}: S${startNum}-S${endNum}`)
  }
  if (startNum === null && endNum === null && flaggedOnly !== 'true') {
    // No range specified — default to first 30 seeds instead of loading everything
    startNum = 1
    endNum = 30
    logger.warn(`[ScriptView] No seed range specified — defaulting to S1-S30`)
  }

  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    // flaggedOnly through script-view is deprecated — use /flagged-items endpoint
    if (flaggedOnly === 'true') {
      logger.warn(`[ScriptView] flaggedOnly=true rejected — use GET /api/production/${courseCode}/flagged-items instead`)
      return res.status(400).json({
        error: 'Use /api/production/' + courseCode + '/flagged-items instead',
        redirect: `/api/production/${courseCode}/flagged-items`
      })
    }

    // Query course_practice_phrases directly (NOT practice_cycles view!)
    // The practice_cycles view does 3 LEFT JOINs on lower(trim(text)) against course_audio
    // which takes 5+ minutes for a full course and can exhaust the connection pool.
    // Audio UUIDs are already on course_practice_phrases — no join needed.
    // AbortSignal prevents runaway queries from exhausting DB connection pool.
    const queryTimeout = AbortSignal.timeout(60000) // 60s max per query
    let cyclesQuery = supabase
      .from('course_practice_phrases')
      .select('*')
      .eq('course_code', courseCode)
      .abortSignal(queryTimeout)

    // Apply seed range filter if provided
    if (startNum !== null) {
      cyclesQuery = cyclesQuery.gte('seed_number', startNum)
    }
    if (endNum !== null) {
      cyclesQuery = cyclesQuery.lte('seed_number', endNum)
    }

    cyclesQuery = cyclesQuery.order('seed_number', { ascending: true })
      .order('lego_index', { ascending: true })
      .order('position', { ascending: true })

    // Also query course_seeds and course_legos for their text values
    let seedsQuery = supabase
      .from('course_seeds')
      .select('seed_number, known_text, target_text, status')
      .eq('course_code', courseCode)

    if (startNum !== null) {
      seedsQuery = seedsQuery.gte('seed_number', startNum)
    }
    if (endNum !== null) {
      seedsQuery = seedsQuery.lte('seed_number', endNum)
    }

    let legosQuery = supabase
      .from('course_legos')
      .select('seed_number, lego_index, known_text, target_text, type, is_new')
      .eq('course_code', courseCode)

    if (startNum !== null) {
      legosQuery = legosQuery.gte('seed_number', startNum)
    }
    if (endNum !== null) {
      legosQuery = legosQuery.lte('seed_number', endNum)
    }

    // Query audio_flags for this course (NEW simplified system)
    const flagsQuery = supabase
      .from('audio_flags')
      .select('audio_uuid, status, reason, flagged_by, created_at, regen_count')
      .eq('course_code', courseCode)

    // Query course_legos directly (NOT lego_cycles view which does expensive text JOINs)
    let legoCyclesQuery = supabase
      .from('course_legos')
      .select('id, lego_id, seed_number, lego_index, known_text, target_text, known_audio_id, target1_audio_id, target2_audio_id, target1_duration_ms, target2_duration_ms')
      .eq('course_code', courseCode)
      .abortSignal(queryTimeout)

    if (startNum !== null) {
      legoCyclesQuery = legoCyclesQuery.gte('seed_number', startNum)
    }
    if (endNum !== null) {
      legoCyclesQuery = legoCyclesQuery.lte('seed_number', endNum)
    }

    // Run all queries in parallel
    const [cyclesResult, seedsResult, legosResult, flagsResult, legoCyclesResult] = await Promise.all([
      cyclesQuery,
      seedsQuery,
      legosQuery,
      flagsQuery,
      legoCyclesQuery
    ])

    if (cyclesResult.error) {
      logger.error(`Script view cycles query error for ${courseCode}:`, cyclesResult.error)
      throw cyclesResult.error
    }

    const cycles = cyclesResult.data
    const seedsData = seedsResult.data || []
    const legosData = legosResult.data || []
    const flagsData = flagsResult.data || []
    const legoCyclesData = legoCyclesResult.data || []

    // Build LEGO debut lookup: "seed_number:lego_index" -> lego cycle with audio
    const legoDebutMap = new Map()
    for (const lc of legoCyclesData) {
      const key = `${lc.seed_number}:${lc.lego_index}`
      legoDebutMap.set(key, lc)
    }

    // Build flags lookup map: audio_uuid -> { status, notes, flagged_by, flagged_at, regen_count }
    const flagsMap = new Map()
    for (const flag of flagsData) {
      flagsMap.set(flag.audio_uuid, {
        status: flag.status,
        notes: flag.reason, // Map to old field name for compatibility
        flagged_by: flag.flagged_by,
        flagged_at: flag.created_at, // Map to old field name for compatibility
        regen_count: flag.regen_count || 0
      })
    }

    // Build lookup maps for seeds and legos
    const seedTextMap = new Map()  // seed_number -> { known_text, target_text, status }
    for (const seed of seedsData) {
      seedTextMap.set(seed.seed_number, {
        known_text: seed.known_text,
        target_text: seed.target_text,
        status: seed.status
      })
    }

    const legoTextMap = new Map()  // "seed_number:lego_index" -> { known_text, target_text, type, is_new }
    for (const lego of legosData) {
      const key = `${lego.seed_number}:${lego.lego_index}`
      legoTextMap.set(key, {
        known_text: lego.known_text,
        target_text: lego.target_text,
        type: lego.type,
        is_new: lego.is_new
      })
    }

    logger.info(`Loaded ${cycles?.length || 0} practice cycles, ${seedsData.length} seeds, ${legosData.length} legos for ${courseCode}`)

    // Group flat cycles into hierarchical structure: seeds -> legos -> phrases
    const seedsMap = new Map()  // seed_number -> { legos: Map<lego_id, { phrases: [] }> }

    for (const cycle of (cycles || [])) {
      const seedNum = cycle.seed_number
      // Construct lego_id from seed_number + lego_index (was computed in practice_cycles view)
      const legoId = 'S' + String(seedNum).padStart(4, '0') + 'L' + String(cycle.lego_index).padStart(2, '0')

      // Get or create seed entry
      if (!seedsMap.has(seedNum)) {
        seedsMap.set(seedNum, {
          seed_number: seedNum,
          seed_id: 'S' + String(seedNum).padStart(4, '0'),
          known_text: null,  // Will get from first phrase
          target_text: null,
          legos: new Map()
        })
      }
      const seedEntry = seedsMap.get(seedNum)

      // Get or create lego entry
      if (!seedEntry.legos.has(legoId)) {
        seedEntry.legos.set(legoId, {
          lego_id: legoId,
          lego_index: cycle.lego_index,
          type: null,  // Not in practice_cycles view
          known_text: null,
          target_text: null,
          is_new: null,
          phrases: []
        })
      }
      const legoEntry = seedEntry.legos.get(legoId)

      // S3 path is mastered/{UUID-UPPERCASE}.mp3 (same as learning app)
      const buildS3Key = (uuid) => uuid ? `mastered/${uuid.toUpperCase()}.mp3` : null

      // Map table column names (*_audio_id) to what the frontend expects (*_audio_uuid)
      const knownAudioUuid = cycle.known_audio_id || null
      const target1AudioUuid = cycle.target1_audio_id || null
      const target2AudioUuid = cycle.target2_audio_id || null

      // Check flags for any audio in this phrase
      const knownFlag = knownAudioUuid ? flagsMap.get(knownAudioUuid) : null
      const target1Flag = target1AudioUuid ? flagsMap.get(target1AudioUuid) : null
      const target2Flag = target2AudioUuid ? flagsMap.get(target2AudioUuid) : null
      const isFlagged = (flag) => flag?.status === 'flagged'
      const anyFlagged = isFlagged(knownFlag) || isFlagged(target1Flag) || isFlagged(target2Flag)

      // Add phrase
      legoEntry.phrases.push({
        id: cycle.id,
        position: cycle.position,
        known_text: cycle.known_text,
        target_text: cycle.target_text,
        type: cycle.phrase_role || 'build',
        introduce: cycle.introduce,
        word_count: cycle.word_count,
        lego_count: cycle.lego_count,
        known_audio_uuid: knownAudioUuid,
        target1_audio_uuid: target1AudioUuid,
        target2_audio_uuid: target2AudioUuid,
        // S3 keys for direct URL construction
        known_s3_key: buildS3Key(knownAudioUuid),
        target1_s3_key: buildS3Key(target1AudioUuid),
        target2_s3_key: buildS3Key(target2AudioUuid),
        // Durations
        known_duration_ms: null,  // not stored on table, only target durations
        target1_duration_ms: cycle.target1_duration_ms || null,
        target2_duration_ms: cycle.target2_duration_ms || null,
        // Flag status from database
        is_flagged: anyFlagged,
        known_flag: knownFlag || null,
        target1_flag: target1Flag || null,
        target2_flag: target2Flag || null
      })
    }

    // Convert maps to arrays and sort, enriching with seed/lego text from lookup maps
    const transformedSeeds = Array.from(seedsMap.values())
      .sort((a, b) => a.seed_number - b.seed_number)
      .map(seed => {
        // Get seed text from lookup map
        const seedData = seedTextMap.get(seed.seed_number) || {}

        return {
          seed_id: seed.seed_id,
          seed_number: seed.seed_number,
          known_text: seedData.known_text || null,
          target_text: seedData.target_text || null,
          status: seedData.status || null,
          legos: Array.from(seed.legos.values())
            .sort((a, b) => a.lego_index - b.lego_index)
            .map(lego => {
              // Get lego text from lookup map
              const legoKey = `${seed.seed_number}:${lego.lego_index}`
              const legoData = legoTextMap.get(legoKey) || {}

              // Get LEGO debut (the LEGO itself as a phrase at position 0)
              const legoDebut = legoDebutMap.get(legoKey)
              const allPhrases = [...lego.phrases]

              // Insert LEGO debut as position 0 if it has audio
              if (legoDebut && (legoDebut.known_audio_id || legoDebut.target1_audio_id || legoDebut.target2_audio_id)) {
                const buildS3Key = (uuid) => uuid ? `mastered/${uuid.toUpperCase()}.mp3` : null
                const knownFlag = legoDebut.known_audio_id ? flagsMap.get(legoDebut.known_audio_id) : null
                const target1Flag = legoDebut.target1_audio_id ? flagsMap.get(legoDebut.target1_audio_id) : null
                const target2Flag = legoDebut.target2_audio_id ? flagsMap.get(legoDebut.target2_audio_id) : null
                const isFlagged = (flag) => flag?.status === 'flagged'

                allPhrases.unshift({
                  id: legoDebut.id,
                  position: 0,
                  known_text: legoDebut.known_text,
                  target_text: legoDebut.target_text,
                  type: 'lego_debut',
                  word_count: 1,
                  lego_count: 1,
                  known_audio_uuid: legoDebut.known_audio_id || null,
                  target1_audio_uuid: legoDebut.target1_audio_id || null,
                  target2_audio_uuid: legoDebut.target2_audio_id || null,
                  known_s3_key: buildS3Key(legoDebut.known_audio_id),
                  target1_s3_key: buildS3Key(legoDebut.target1_audio_id),
                  target2_s3_key: buildS3Key(legoDebut.target2_audio_id),
                  known_duration_ms: null,
                  target1_duration_ms: legoDebut.target1_duration_ms || null,
                  target2_duration_ms: legoDebut.target2_duration_ms || null,
                  is_flagged: isFlagged(knownFlag) || isFlagged(target1Flag) || isFlagged(target2Flag),
                  known_flag: knownFlag || null,
                  target1_flag: target1Flag || null,
                  target2_flag: target2Flag || null
                })
              }

              return {
                lego_id: lego.lego_id,
                lego_index: lego.lego_index,
                type: legoData.type || null,
                known_text: legoData.known_text || null,
                target_text: legoData.target_text || null,
                is_new: legoData.is_new ?? null,
                phrases: allPhrases.sort((a, b) => a.position - b.position)
              }
            })
        }
      })

    // Get total seed count for pagination info (without range filter)
    const { count: totalSeedCount } = await supabase
      .from('course_seeds')
      .select('*', { count: 'exact', head: true })
      .eq('course_code', courseCode)

    const rangeInfo = startNum || endNum
      ? ` (range: ${startNum || 1}-${endNum || totalSeedCount})`
      : ' (all)'
    logger.info(`Returning script view for ${courseCode}: ${transformedSeeds.length} seeds${rangeInfo}`)

    res.json({
      courseCode,
      seeds: transformedSeeds,
      pagination: {
        returned: transformedSeeds.length,
        total: totalSeedCount || transformedSeeds.length,
        seedStart: startNum,
        seedEnd: endNum
      }
    })
  } catch (err) {
    serverError(res, `Failed to get script view for ${courseCode}:`, err)
  }
})

// =============================================================================
// LEARNING JOURNEY VIEW
// =============================================================================
// Generate learning script showing how the course looks to a learner
// Shows rounds with spaced repetition (Fibonacci-based reviews)
// Ported from ssi-learning-app's generateLearningScript()
// =============================================================================
// GLOSS ALIGNMENT — read on the row, re-segment in place
//
// The alignment is the literal known-language gloss cut into chunks that sit
// UNDER the target's own words, in the target's own order (Tom, 2026-08-12:
// "word order of target must be preserved and known language will look wrong
// when the orders differ"). Deborah reported it wrong on Basque `hitz bat`
// (2026-08-12) and asked to be able to fix it herself; this is that write path.
//
// Editing is SEGMENTATION, not pairing. The target words are fixed columns and
// are never touched. All this endpoint can change is where the breaks fall and
// which known words land in each chunk. Consequences, all deliberate:
//
//  - no target text and no known text changes anywhere, on any row, ever;
//  - no row is deleted or recreated, and `decomposition` is not touched at all,
//    so the learner's LEGO tiling and its salient highlight are untouched;
//  - therefore no audio clip can go stale and no audio pass is owed;
//  - it can never reach a re-translate or a TTS render.
//
// Two hard gates buy all of that, so neither is a nicety:
//  1. the chunk spans must sum to the row's actual target word count — the
//     alignment can never claim more or fewer columns than the target has;
//  2. the gloss words must be exactly the words already there, as a multiset.
//     Order is deliberately NOT compared — re-cutting to follow the target's
//     order is what reorders the gloss ("a word" -> `word` `a`), so comparing
//     order would refuse the very edit this exists to make. Words may move
//     anywhere; none may be invented, dropped or edited.
// A request failing either is a 4xx, never a partial write.
//
// REVERT (2026-08-12): both gates police a re-PAIRING, and neither can express
// "nobody has segmented this row" — so before this, one tap marked a row as
// hand-segmented for good and only raw SQL could undo it. A body sending
// `segments` as null or as an empty list is an explicit revert: the row's
// `known_gloss_segments` goes back to NULL and the gloss reads as whatever the
// generator derives. It writes that one column and nothing else, and it still
// answers to the editor gate, the unknown-row 404 and the nothing-to-align 409.
// =============================================================================

const MAPPING_EDIT_ROLES = ['admin', 'editor']
function canEditMapping(user) {
  return !!user && MAPPING_EDIT_ROLES.includes(user.role)
}

const glossWords = str => String(str || '').trim().split(/\s+/).filter(Boolean)

// The gloss as a word MULTISET, independent of order and of where the breaks
// are. Order deliberately plays no part: re-segmenting to follow the target's
// word order is exactly what reorders the gloss — Basque `hitz bat` turns
// "a word" into `word` `a` — so an ordered comparison would refuse the very
// edit this tool exists to make. What must not change is WHICH words are there.
function glossWordMultiset(segments) {
  return segments.flatMap(s => glossWords(s.known)).sort().join(' ')
}

// An explicit "put this row back to how it was before anyone touched it" —
// `segments` sent as null or as an empty list. Pure and unit-tested next door.
const { isRevertRequest } = require('./shared/mapping-revert-intent.cjs')

function invalidSegments(segments, wordCount) {
  if (!Array.isArray(segments) || segments.length === 0) return 'segments must be a non-empty array'
  let total = 0
  for (const seg of segments) {
    if (!seg || typeof seg !== 'object') return 'each segment must be an object'
    if (!Number.isInteger(seg.span) || seg.span < 1) return 'each segment needs a whole span of at least 1'
    if (typeof seg.known !== 'string') return 'each segment needs a known string'
    total += seg.span
  }
  if (total !== wordCount) {
    return `the segments cover ${total} target words but this row has ${wordCount}`
  }
  return null
}

app.post('/api/production/:courseCode/mapping/:rowId', async (req, res) => {
  const { courseCode, rowId } = req.params
  const { source, segments } = req.body || {}

  const editor = await resolveDashboardUserCached(req)
  if (!canEditMapping(editor)) {
    return res.status(403).json({ error: 'You need editor access to change a word mapping.' })
  }
  if (source !== 'phrase' && source !== 'lego') {
    return res.status(400).json({ error: "source must be 'phrase' or 'lego'" })
  }

  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }
    const supabase = supabaseClient.getClient()

    const table = source === 'phrase' ? 'course_practice_phrases' : 'course_legos'
    const blockColumn = source === 'phrase' ? 'decomposition' : 'components'
    const idColumn = source === 'phrase' ? 'id' : 'lego_id'
    // Only course_legos has a type; the A/M split is what decides mappability.
    const typeColumn = source === 'lego' ? 'type, ' : ''

    const { data: row, error: fetchError } = await supabase
      .from(table)
      .select(`${idColumn}, known_text, target_text, ${typeColumn}${blockColumn}, known_gloss_segments`)
      .eq(idColumn, rowId)
      .eq('course_code', courseCode)
      .maybeSingle()

    if (fetchError) throw fetchError
    if (!row) return res.status(404).json({ error: `No such row ${rowId} in ${courseCode}` })

    // The columns are the target's words, read from the row itself — never from
    // the request. The client cannot widen or narrow the grid.
    const words = learningScriptGenerator.targetWordsOf(row.target_text)
    if (words.length < 2) {
      return res.status(409).json({ error: 'This row has no alignment to change.' })
    }

    // An A-LEGO is one word in at least one language, so it cannot be split and
    // mapped (Tom, 2026-08-13). The viewer shows it no glyph; this is the same
    // rule at the write end, so a stray call cannot author one behind the UI's
    // back. Checked on the row's own declared type, never on the request.
    if (source === 'lego' && !learningScriptGenerator.legoIsMappable(row)) {
      return res.status(409).json({
        error: 'An A-LEGO is a single word on one side, so it has no mapping to change.',
      })
    }

    const reverting = isRevertRequest(req.body)

    if (!reverting) {
      const shapeError = invalidSegments(segments, words.length)
      if (shapeError) return res.status(400).json({ error: shapeError })
    }

    // What the gloss reads NOW: the stored segmentation if a human has made one,
    // otherwise the same derivation the viewer showed them.
    // A declared M-LEGO with no components has no DERIVED start — but it is a
    // mapping candidate all the same (Tom, 2026-08-13: "it's just classification
    // that feeds the mapping"), so the editor opens on blank columns and the
    // save must not 409. 1,354 of the 4,088 rows reclassified that day are
    // exactly this shape, `a word = hitz bat` among them. The blank start
    // carries no words of its own, so the multiset check below falls through to
    // the row's own known text — which is the only source an author may draw on.
    const current = learningScriptGenerator.glossAlignment(
      source, row.target_text, row[blockColumn], row.known_gloss_segments)
      || learningScriptGenerator.blankAlignment(source, row.target_text)
    if (!current) {
      return res.status(409).json({ error: 'This row has no alignment to change.' })
    }

    // The multiset check polices a RE-PAIRING: the same words, cut differently.
    // A revert submits no words at all, so there is nothing to compare — the
    // row simply stops carrying a human cut and goes back to what the generator
    // derives. Every other guard above still applies to it.
    //
    // TWO multisets are acceptable, and the second one is the point. What is
    // being segmented is the row's OWN KNOWN TEXT against the target's word
    // order — never a word-pairing exercise, and never a re-translation. The
    // derived start is usually that same text cut by LEGO blocks, so the two
    // agree and nothing changes. But a LEGO whose components do not occur in
    // its own target text derives its start from the COMPONENTS' glosses
    // instead, and then the only words on offer are words the sentence does not
    // contain: eus_for_eng `gogoratzen saiatzen ari naiz` starts as "to
    // remember" + "wishing to" while its known text reads "I'm trying to
    // remember". Under one multiset that row can never be given a correct
    // literal build — which is exactly the sentence Tom photographed on
    // 2026-08-13 and asked to see mapped. Accepting the row's own known words
    // unblocks it while keeping the guard's whole purpose: every word must come
    // from this row, and no edit may invent or re-translate one.
    const acceptable = [
      glossWordMultiset(current.segments),
      glossWordMultiset([{ known: row.known_text || '' }]),
    ]
    if (!reverting && !acceptable.includes(glossWordMultiset(segments))) {
      return res.status(400).json({
        error: 'A mapping edit may only move the existing words around, not change them.',
      })
    }

    const cleaned = reverting ? null : segments.map(s => ({ span: s.span, known: s.known.trim() }))

    const { error: updateError } = await supabase
      .from(table)
      .update({ known_gloss_segments: cleaned })
      .eq(idColumn, rowId)
      .eq('course_code', courseCode)

    if (updateError) throw updateError

    // Read back. An /api/* path that is not routed on this estate answers 200
    // with the SPA's HTML, so a 200 is not proof a write landed — the caller is
    // told what the database now holds and can check it itself.
    const { data: after, error: reReadError } = await supabase
      .from(table)
      .select('known_gloss_segments')
      .eq(idColumn, rowId)
      .eq('course_code', courseCode)
      .maybeSingle()
    if (reReadError) throw reReadError

    const stored = after ? after.known_gloss_segments : cleaned

    // On a revert the stored value is NULL, which is the point — so answer with
    // what the row now READS as, the generator's own derivation, and the caller
    // can render the honest state without a second request.
    const derived = reverting
      ? (learningScriptGenerator.glossAlignment(source, row.target_text, row[blockColumn], null)
         || learningScriptGenerator.blankAlignment(source, row.target_text))
      : null

    logger.info(
      `[Mapping] ${editor.email || 'unknown'} ${reverting ? 'reverted' : 're-segmented'} ` +
      `${source} ${rowId} in ${courseCode}`)

    io.to(`course:${courseCode}`).emit('mapping_updated', { courseCode, source, rowId })

    res.json({
      success: true,
      source,
      rowId,
      words,
      segments: reverting ? (derived ? derived.segments : []) : stored,
      segmented: !reverting,
      ...(reverting ? { reverted: true } : {}),
    })
  } catch (error) {
    logger.error(`[Mapping] Failed to re-segment ${source} ${rowId} in ${courseCode}:`, error.message)
    res.status(500).json({ error: 'The mapping could not be saved. Nothing was changed.' })
  }
})

app.get('/api/production/:courseCode/learning-journey', async (req, res) => {
  const { courseCode } = req.params
  const { maxLegos, offset, learnerView } = req.query

  // Parse query params
  const maxLegosNum = maxLegos ? parseInt(maxLegos, 10) : 50
  const offsetNum = offset ? parseInt(offset, 10) : 0
  // learnerView=1 applies the learner app's audio gates PER ITEM: an unvoiced
  // intro/debut cycle or phrase is skipped on its own while its round keeps its
  // number and everything else it has, exactly as the player does since
  // 2026-08-06. Default (production view) keeps + flags the gaps.
  const learnerViewFlag = learnerView === '1' || learnerView === 'true'

  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    const [scriptResult, legoCountResult] = await Promise.all([
      learningScriptGenerator.generateLearningScript(
        supabase,
        courseCode,
        maxLegosNum,
        offsetNum,
        { learnerView: learnerViewFlag }
      ),
      supabase.from('course_legos').select('id', { count: 'exact', head: true }).eq('course_code', courseCode)
    ])

    const { rounds, allItems, stats, legosLoaded } = scriptResult
    const totalLegoCount = legoCountResult.count || 0

    logger.info(`Returning learning journey for ${courseCode}: ${rounds.length} rounds, ${allItems.length} items (${legosLoaded} LEGOs loaded, ${totalLegoCount} total in course)`)

    res.json({
      courseCode,
      rounds,
      allItems,
      stats,
      totalLegoCount,
      // Whether THIS caller may re-pair a row's word mapping. Read is open to
      // any course-scoped dashboard user; the write is editor/admin only, and
      // the viewer hides the editing gesture (not the mapping) when false.
      canEditMapping: canEditMapping(req.dashboardUser || await resolveDashboardUserCached(req)),
      pagination: {
        maxLegos: maxLegosNum,
        offset: offsetNum,
        returned: legosLoaded || rounds.length,
      }
    })
  } catch (err) {
    serverError(res, `Failed to generate learning journey for ${courseCode}:`, err)
  }
})

// Search learning journey across ALL content (not paginated)
app.get('/api/production/:courseCode/learning-journey/search', async (req, res) => {
  const { courseCode } = req.params
  const { q } = req.query

  if (!q || q.trim().length === 0) {
    return res.json({ courseCode, rounds: [], allItems: [], stats: null, query: '' })
  }

  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()
    const query = q.trim().toLowerCase()

    // Search course_legos for matching LEGOs (by known/target text or seed number)
    let matchingLegoIds = new Set()

    // 1. Search LEGOs by text
    const { data: legoMatches } = await supabase
      .from('course_legos')
      .select('lego_id, seed_number, known_text, target_text')
      .eq('course_code', courseCode)
      .or(`known_text.ilike.%${query}%,target_text.ilike.%${query}%`)

    if (legoMatches) {
      for (const m of legoMatches) matchingLegoIds.add(m.lego_id)
    }

    // 2. Search by seed number (e.g. "42" matches seed 42)
    if (/^\d+$/.test(query)) {
      const seedNum = parseInt(query, 10)
      const { data: seedMatches } = await supabase
        .from('course_legos')
        .select('lego_id')
        .eq('course_code', courseCode)
        .eq('seed_number', seedNum)
      if (seedMatches) {
        for (const m of seedMatches) matchingLegoIds.add(m.lego_id)
      }
    }

    // 3. Search practice phrases by text
    const { data: phraseMatches } = await supabase
      .from('course_practice_phrases')
      .select('seed_number, lego_index')
      .eq('course_code', courseCode)
      .or(`known_text.ilike.%${query}%,target_text.ilike.%${query}%`)
      .limit(500)

    if (phraseMatches) {
      for (const m of phraseMatches) {
        // Derive lego_id from seed_number + lego_index (lego_id column may be null)
        const legoId = `S${String(m.seed_number).padStart(4,'0')}L${String(m.lego_index).padStart(2,'0')}`
        matchingLegoIds.add(legoId)
      }
    }

    if (matchingLegoIds.size === 0) {
      return res.json({ courseCode, rounds: [], allItems: [], stats: null, query: q })
    }

    // Generate full journey (all LEGOs) then filter to matching rounds
    const { rounds, allItems, stats } = await learningScriptGenerator.generateLearningScript(
      supabase,
      courseCode,
      9999, // Load all
      0
    )

    const filteredRounds = rounds.filter(r => matchingLegoIds.has(r.legoId))
    const filteredItems = []
    for (const r of filteredRounds) {
      filteredItems.push(...r.items)
    }

    logger.info(`Journey search "${query}" for ${courseCode}: ${matchingLegoIds.size} LEGOs, ${filteredRounds.length} rounds`)

    res.json({
      courseCode,
      rounds: filteredRounds,
      allItems: filteredItems,
      stats: { ...stats, roundsGenerated: filteredRounds.length, totalItems: filteredItems.length },
      query: q
    })
  } catch (err) {
    serverError(res, `Failed to search learning journey for ${courseCode}:`, err)
  }
})

// Mark LEGO as new/not-new
app.post('/api/production/:courseCode/lego/:legoId/mark-new', async (req, res) => {
  const { courseCode, legoId } = req.params
  const { isNew } = req.body
  try {
    // Parse legoId: "S0001L02" -> seedNumber=1, legoIndex=2
    const seedNumber = courseDataService.parseSeedNumber(legoId)
    const legoIndex = courseDataService.parseLegoIndex(legoId)

    if (!seedNumber || !legoIndex) {
      return res.status(400).json({ error: `Invalid legoId format: ${legoId}` })
    }

    const result = await courseDataService.markLegoAsNew(courseCode, seedNumber, legoIndex, isNew)
    res.json({
      success: true,
      lego: result
    })
  } catch (error) {
    logger.error(`Error marking lego ${legoId} as new:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// PHRASE EDITING ENDPOINT
// =============================================================================

// Update a practice phrase (text editing with regeneration flagging)
// PATCH /api/production/:courseCode/phrase/:phraseId
// Body: { known_text?, target_text?, flag_for_regeneration? }
app.patch('/api/production/:courseCode/phrase/:phraseId', async (req, res) => {
  const { courseCode, phraseId } = req.params
  const { known_text, target_text, flag_for_regeneration, introduce } = req.body

  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    // First, get the existing phrase to merge metadata
    const { data: existingPhrase, error: fetchError } = await supabase
      .from('course_practice_phrases')
      .select('*')
      .eq('id', phraseId)
      .eq('course_code', courseCode)
      .single()

    if (fetchError) {
      if (fetchError.code === 'PGRST116') {
        return res.status(404).json({ error: `Phrase ${phraseId} not found in course ${courseCode}` })
      }
      throw fetchError
    }

    // Build the update object
    const updateData = {}

    if (known_text !== undefined) {
      updateData.known_text = known_text
    }

    if (target_text !== undefined) {
      updateData.target_text = target_text
    }
    if (req.body.target_text_roman !== undefined) {
      updateData.target_text_roman = req.body.target_text_roman || null
    }
    // A target edit without its new romanisation clears the old one (shared/roman-sync.cjs, job #252).
    const romanSync = require('./shared/roman-sync.cjs').clearStaleRoman(existingPhrase, updateData)
    Object.assign(updateData, romanSync.patch)

    if (introduce !== undefined) {
      updateData.introduce = !!introduce
    }

    // Handle regeneration flagging in metadata
    if (flag_for_regeneration !== undefined) {
      const existingMetadata = existingPhrase.metadata || {}
      updateData.metadata = {
        ...existingMetadata,
        needs_regeneration: flag_for_regeneration,
        regeneration_flagged_at: flag_for_regeneration ? new Date().toISOString() : null
      }
    }

    // If no updates provided, return error
    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: 'No valid update fields provided' })
    }

    // Single row edited by hand: worth carrying the before/after text.
    updateData.last_edit_event_id = req.contentEdit ? await req.contentEdit.record({
      scope: { phrase_ids: [phraseId], seed_numbers: [existingPhrase.seed_number] },
      detail: {
        before: { known_text: existingPhrase.known_text, target_text: existingPhrase.target_text },
        after: {
          known_text: updateData.known_text ?? existingPhrase.known_text,
          target_text: updateData.target_text ?? existingPhrase.target_text
        }
      }
    }) : null

    // Perform the update
    const { data: updatedPhrase, error: updateError } = await supabase
      .from('course_practice_phrases')
      .update(updateData)
      .eq('id', phraseId)
      .eq('course_code', courseCode)
      .select()
      .single()

    if (updateError) {
      throw updateError
    }

    logger.info(`Updated phrase ${phraseId} in ${courseCode}: ${JSON.stringify(updateData)}`)

    // A changed target text has no gender expansion row until one is written (the
    // table is keyed by the text). Not awaited: the editor never waits on a model
    // call, and a regenerate pressed next shares this same in-flight refresh.
    if (typeof target_text === 'string' && target_text !== existingPhrase.target_text) {
      genderHaikuService.ensureExpansionForText(courseCode, target_text, supabase)
        .then(r => logger.info(`Gender expansion for edited ${phraseId}: ${r.status}`))
        .catch(e => logger.warn(`Gender expansion refresh failed for edited ${phraseId}: ${e.message}`))
    }

    // Emit WebSocket event for real-time updates
    io.to(`course:${courseCode}`).emit('phrase_updated', {
      courseCode,
      phraseId,
      phrase: updatedPhrase
    })

    res.json({
      success: true,
      phrase: updatedPhrase
    })
  } catch (error) {
    logger.error(`Error updating phrase ${phraseId}:`, error.message)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// RECORDING OPTIMIZER ENDPOINTS
// =============================================================================

// Import the recording optimizer algorithm
const { generateRecordingScript, generateTwoPoolScript } = require('../tools/recording-optimizer/generate-recording-script.cjs')
const { buildScriptItems, buildCourseScriptItems, buildTwoPoolScriptItems, isNaturalOnly } = require('./recording-script-items.cjs')
const { loadCourseOrderScript, loadRecordedProgress, loadVolumeBreakdown } = require('./course-order-script.cjs')

// GET /api/production/:courseCode/recording-optimizer
// Runs the GuaranteedCoverage algorithm to find minimum recording set
app.get('/api/production/:courseCode/recording-optimizer', async (req, res) => {
  try {
    const { courseCode } = req.params

    logger.log(`[Recording Optimizer] Generating script for ${courseCode}`)

    // Run the algorithm (suppress console output by redirecting)
    const originalLog = console.log
    const logs = []
    console.log = (...args) => logs.push(args.join(' '))

    const result = await generateRecordingScript(courseCode, { verbose: false })

    console.log = originalLog

    if (!result) {
      return res.status(404).json({ error: 'No LEGOs found for course. Run Course Builder first.' })
    }

    // Format response for dashboard
    res.json({
      courseCode,
      generatedAt: result.generatedAt,
      statistics: {
        totalLegos: result.statistics.totalLegos,
        phrasesToRecord: result.recordingScript.phrases.length,
        directRecord: result.directRecord.items.length,
        totalRecordings: result.statistics.totalRecordings,
        coveragePercent: result.statistics.coveragePercent,
        reductionPercent: result.statistics.reductionPercent,
        estimatedMinutes: result.statistics.estimatedMinutes,
        totalPhrases: result.statistics.totalLegos * 10 // Approx phrases generatable
      },
      recordingScript: result.recordingScript.phrases.slice(0, 50), // First 50 for preview
      directRecord: result.directRecord.items.slice(0, 20), // First 20 for preview
      fullScript: result // Full data if needed
    })
  } catch (error) {
    logger.error('Error running recording optimizer:', error)
    res.status(500).json({ error: error.message })
  }
})

// How much of a course one voice slot has already recorded, for ANY reading
// mode's response. NO SCREEN MAY EVER TELL A RECORDIST THEY HAVE RECORDED
// NOTHING WHEN CLIPS EXIST: the course-order response has carried this count
// since it was written, the coverage response never did, and on 2026-08-23 a
// recordist with 225 takes in the can opened the coverage screen and saw a
// display that read as a fresh start.
//
// Read-only. Returns nulls — never zeros — when it cannot be computed, so the
// screen says "not available" instead of asserting that nothing is recorded.
async function readRecordedProgress(courseCode, { maxSeed = null, role = 'target1' } = {}) {
  if (!supabaseClient.isInitialized()) return { totalInCourse: null, alreadyRecorded: null, voiceId: null }
  try {
    return await loadRecordedProgress(supabaseClient.getClient(), courseCode, { maxSeed, role })
  } catch (err) {
    logger.warn(`[Recording Script] already-recorded count unavailable for ${courseCode}: ${err.message}`)
    return { totalInCourse: null, alreadyRecorded: null, voiceId: null }
  }
}

// GET /api/production/:courseCode/recording-volumes
// What recording this course actually COSTS at each seat of the seed cap —
// Tom, 2026-09-02: "I'd LIKE to do it for any SEED volume - i.e. 30 SEEDS,
// 50/100/150/300 — just to see wha the scope was". The volume picker in the
// booth shows this before anyone commits to a run; ?maxSeed=N (which already
// existed) is what a choice then sets. One pass over the course answers every
// volume, so the picker costs a single query, not one per option.
const DEFAULT_RECORDING_VOLUMES = [30, 50, 100, 150, 300, null]

app.get('/api/production/:courseCode/recording-volumes', async (req, res) => {
  try {
    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'The database is unreachable, so the volumes cannot be counted.' })
    }
    const { courseCode } = req.params
    // ?volumes=30,50 overrides the defaults; "all" (or a bare trailing comma)
    // means the uncapped whole course.
    const requested = String(req.query.volumes || '')
      .split(',').map(v => v.trim()).filter(Boolean)
    const volumes = requested.length
      ? requested.map(v => (v.toLowerCase() === 'all' ? null : parseInt(v, 10)))
          .filter(v => v === null || (Number.isInteger(v) && v > 0))
      : DEFAULT_RECORDING_VOLUMES

    const breakdown = await loadVolumeBreakdown(supabaseClient.getClient(), courseCode, volumes)
    res.json({ courseCode, secondsPerLine: 6, volumes: breakdown })
  } catch (err) {
    logger.error('[Recording Volumes] error:', err)
    res.status(500).json({ error: err.message })
  }
})

// GET /api/production/:courseCode/recording-script
// Returns the optimizer's script formatted for the autocue — interleaved normal/slow pairs
// with direct record items appended. Each phrase appears twice: natural then slow cadence.
app.get('/api/production/:courseCode/recording-script', async (req, res) => {
  try {
    const { courseCode } = req.params
    // Default: skip anything already spliceable from existing HUMAN
    // recordings, so a course with real recording history (e.g. cym) shows
    // only the actual gap, not the same from-scratch script every time.
    // ?full=true opts back into the original unfiltered script.
    const excludeRecorded = req.query.full !== 'true'
    // ?maxSeed=N caps the script to seeds 1..N. The optimizer orders by LEGO
    // coverage, so an uncapped 668-seed course opens somewhere in the 300s —
    // fine for a full campaign, wrong for a test session that wants something
    // listenable from the start. No param = whole course (existing behaviour).
    const rawMaxSeed = parseInt(req.query.maxSeed, 10)
    const maxSeed = Number.isInteger(rawMaxSeed) && rawMaxSeed > 0 ? rawMaxSeed : null
    // Which voice slot this script is FOR. Only matters when excludeRecorded is
    // on: the "already recorded" pool must be that slot's own takes, since each
    // target voice needs its own complete set. Unknown/absent → target1, the
    // historical behaviour.
    const role = ['target1', 'target2'].includes(req.query.role) ? req.query.role : 'target1'
    // ?order=course is the straight-through recording mode (Kai, 2026-08-21):
    // the COURSE in course sequence — each seed sentence, then each of its
    // LEGOs, then the phrases built on that LEGO — read ONCE at natural speed,
    // with every take filed and attached directly as that item's audio. It
    // does not run the coverage optimiser at all: the optimiser's whole output
    // is a splicing plan, and these takes are never spliced. Default stays
    // 'coverage', so nothing changes for anyone who doesn't ask for it.
    const order = req.query.order === 'course' ? 'course' : 'coverage'
    const naturalOnly = isNaturalOnly(order)
    // ?pools=true is the TWO-POOL script (Kai's ruling, 2026-08-21): Pool A,
    // every LEGO and every component read once on its own as that unit's
    // teaching clip; then Pool B, the slow phrase reads, sized ONLY by what it
    // takes to reassemble every phrase in the course. It replaces both the
    // coverage optimiser and the direct-record list, because both of those
    // exist to isolate teaching units and Pool A now does that job.
    const twoPools = req.query.pools === 'true'
    // Smallest piece a phrase may be spliced from. 1 (default) allows a
    // word-sized piece; 2 forbids them, which reads far better and costs a much
    // longer script — the exchange rate is measured per course, see
    // docs/recording/two-pool-redesign-2026-08-22.md.
    const rawMinPiece = parseInt(req.query.minPieceWords, 10)
    const minPieceWords = Number.isInteger(rawMinPiece) && rawMinPiece > 0 ? rawMinPiece : 1

    if (twoPools) {
      const originalLogTP = console.log
      console.log = () => {}
      let poolResult
      try {
        poolResult = await generateTwoPoolScript(courseCode, { verbose: false, maxSeed, minPieceWords })
      } finally {
        console.log = originalLogTP
      }
      if (!poolResult) {
        return res.status(404).json({
          error: maxSeed
            ? `No LEGOs found in seeds 1-${maxSeed} for ${courseCode}.`
            : 'No LEGOs found for course. Run Course Builder first.'
        })
      }
      const poolItems = buildTwoPoolScriptItems({
        poolA: poolResult.poolA.items,
        poolB: poolResult.poolB.lines,
      })
      const poolProgress = await readRecordedProgress(courseCode, { maxSeed, role })
      return res.json({
        courseCode,
        maxSeed,
        role,
        mode: 'two-pool',
        naturalOnly: false,
        totalInCourse: poolProgress.totalInCourse,
        alreadyRecorded: poolProgress.alreadyRecorded,
        recordedVoiceId: poolProgress.voiceId ?? null,
        minPieceWords,
        totalItems: poolItems.length,
        totalPoolA: poolResult.poolA.items.length,
        totalPoolB: poolResult.poolB.lines.length,
        estimatedMinutes: poolResult.statistics.estimatedMinutes,
        statistics: poolResult.statistics,
        // Never silent: if the hard rule is not met, the caller sees which
        // phrases failed rather than a slightly smaller percentage.
        unassemblablePhrases: poolResult.failures,
        items: poolItems
      })
    }

    logger.log(`[Recording Script] Generating ${naturalOnly ? 'natural-only' : 'interleaved'} script for ${courseCode} [${role}]${excludeRecorded ? ' (gap only)' : ' (full)'}${maxSeed ? ` (seeds 1-${maxSeed})` : ''} (${order} order)`)

    if (order === 'course') {
      if (!supabaseClient.isInitialized()) {
        return res.status(503).json({ error: 'The database is unreachable, so the course script cannot be read.' })
      }
      const { items: courseItems, totalInCourse, alreadyRecorded, voiceId } = await loadCourseOrderScript(
        supabaseClient.getClient(), courseCode, { maxSeed, role, excludeRecorded }
      )
      if (!totalInCourse) {
        return res.status(404).json({
          error: maxSeed
            ? `No course content found in seeds 1-${maxSeed} for ${courseCode}.`
            : 'No course content found. Run Course Builder first.'
        })
      }
      const items = buildCourseScriptItems(courseItems)
      // With ?full=true nothing is pruned, so loadCourseOrderScript has no
      // already-recorded figure to report and returns 0 — which is the very
      // claim this screen must never make when clips exist. Count it directly.
      const recordedSoFar = excludeRecorded
        ? alreadyRecorded
        : (await readRecordedProgress(courseCode, { maxSeed, role })).alreadyRecorded
      return res.json({
        courseCode,
        maxSeed,
        role,
        order,
        naturalOnly,
        totalItems: items.length,
        // The course-order script has no phrase/direct split: every line is a
        // course item, and the counts the recorder shows are of items, not of
        // optimiser buckets.
        totalPhrases: items.length,
        totalDirect: 0,
        totalInCourse,
        alreadyRecorded: recordedSoFar,
        // WHOSE count that is. null means the course casts no human in this
        // slot, so nothing was pruned and the script is the whole course —
        // which a screen should be able to say out loud rather than leave the
        // recordist to infer from a suspiciously long list.
        recordedVoiceId: voiceId,
        estimatedMinutes: Math.round((items.length * 6) / 60),
        items
      })
    }

    // Run the optimizer (suppress console output)
    const originalLog = console.log
    const logs = []
    console.log = (...args) => logs.push(args.join(' '))

    const result = await generateRecordingScript(courseCode, { verbose: false, excludeRecorded, maxSeed, role, order })

    console.log = originalLog

    if (!result) {
      return res.status(404).json({
        error: maxSeed
          ? `No LEGOs found in seeds 1-${maxSeed} for ${courseCode}.`
          : 'No LEGOs found for course. Run Course Builder first.'
      })
    }

    const phrases = result.recordingScript.phrases
    const directItems = result.directRecord.items

    // Same count the course-order response carries, computed the same way, so
    // switching reading mode never changes what a recordist is told they have
    // already recorded. See readRecordedProgress above for why it exists.
    const progress = await readRecordedProgress(courseCode, { maxSeed, role })

    // Shape the reading list. In coverage order each line is read twice
    // (natural, then slow); in course order it is read ONCE, natural only —
    // see services/recording-script-items.cjs for what that costs downstream.
    const items = buildScriptItems({ phrases, directItems, order })

    // Estimate: ~6 seconds per item (read + pause)
    const estimatedMinutes = Math.round((items.length * 6) / 60)

    res.json({
      courseCode,
      maxSeed,
      role,
      order,
      // So the recorder can say so on screen rather than infer it from the
      // absence of amber lines halfway through a session.
      naturalOnly,
      totalItems: items.length,
      totalPhrases: phrases.length,
      totalDirect: directItems.length,
      totalInCourse: progress.totalInCourse,
      alreadyRecorded: progress.alreadyRecorded,
      estimatedMinutes,
      items
    })
  } catch (error) {
    logger.error('Error generating recording script:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// EXPORT WORKFLOW ENDPOINTS (Legacy Manifest Publication)
// =============================================================================

const s3DeployService = require('./s3-deploy-service.cjs')
const exportAudioCheck = require('./shared/export-audio-check.cjs')

// Kai 2026-10-28 (job #994): no legacy export unless Step 2's length/format check ran in full.
function legacyExportAudioGate (courseCode) {
  return exportAudioCheck.legacyExportAudioGate(async () => {
    if (!supabaseClient.isInitialized()) throw new Error('Supabase not initialized')
    const { data, error } = await supabaseClient.getClient()
      .from('course_export_states').select('s3_verification').eq('course_code', courseCode).maybeSingle()
    if (error) throw error
    return data?.s3_verification || null
  })
}

// GET /api/production/:courseCode/export-state
// Get current export workflow state for a course
app.get('/api/production/:courseCode/export-state', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()
    const { data, error } = await supabase
      .from('course_export_states')
      .select('*')
      .eq('course_code', courseCode)
      .single()

    if (error && error.code !== 'PGRST116') {
      throw error
    }

    // Return empty state if not found
    if (!data) {
      return res.json({
        courseCode,
        manifestGenerated: false,
        s3Verified: false,
        manifestPublished: false,
        audioDeployed: false
      })
    }

    res.json({
      courseCode: data.course_code,
      manifestGenerated: data.manifest_generated,
      manifestGeneratedAt: data.manifest_generated_at,
      s3Verified: data.s3_verified,
      s3VerifiedAt: data.s3_verified_at,
      manifestPublished: data.manifest_published,
      manifestPublishedAt: data.manifest_published_at,
      audioDeployed: data.audio_deployed,
      audioDeployedAt: data.audio_deployed_at,
      manifestVersion: data.manifest_version,
      manifestStatus: data.manifest_status,
      s3Verification: data.s3_verification,
      publishCourseConfigsPath: data.publish_course_configs_path,
      publishApidevFilename: data.publish_apidev_filename,
      deployPlan: data.deploy_plan,
      deployExecutedAt: data.deploy_executed_at,
      updatedAt: data.updated_at,
      pendingManifestPath: data.pending_manifest_path,
      generatedOnMachine: data.generated_on_machine
    })
  } catch (error) {
    serverError(res, 'Error getting export state:', error)
  }
})

// POST /api/production/:courseCode/export-state
// Update export workflow state for a course
app.post('/api/production/:courseCode/export-state', async (req, res) => {
  try {
    const { courseCode } = req.params
    const updates = req.body

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const supabase = supabaseClient.getClient()

    // Build update object with snake_case keys
    const updateData = { course_code: courseCode }

    if ('manifestGenerated' in updates) updateData.manifest_generated = updates.manifestGenerated
    if ('manifestGeneratedAt' in updates) updateData.manifest_generated_at = updates.manifestGeneratedAt
    if ('s3Verified' in updates) updateData.s3_verified = updates.s3Verified
    if ('s3VerifiedAt' in updates) updateData.s3_verified_at = updates.s3VerifiedAt
    if ('manifestPublished' in updates) updateData.manifest_published = updates.manifestPublished
    if ('manifestPublishedAt' in updates) updateData.manifest_published_at = updates.manifestPublishedAt
    if ('audioDeployed' in updates) updateData.audio_deployed = updates.audioDeployed
    if ('audioDeployedAt' in updates) updateData.audio_deployed_at = updates.audioDeployedAt
    if ('manifestVersion' in updates) updateData.manifest_version = updates.manifestVersion
    if ('manifestStatus' in updates) updateData.manifest_status = updates.manifestStatus
    if ('manifestHash' in updates) updateData.manifest_hash = updates.manifestHash
    if ('manifestSeedCount' in updates) updateData.manifest_seed_count = updates.manifestSeedCount
    if ('manifestLegoCount' in updates) updateData.manifest_lego_count = updates.manifestLegoCount
    if ('manifestAudioCount' in updates) updateData.manifest_audio_count = updates.manifestAudioCount
    if ('s3Verification' in updates) updateData.s3_verification = updates.s3Verification
    if ('publishCourseConfigsPath' in updates) updateData.publish_course_configs_path = updates.publishCourseConfigsPath
    if ('publishApidevFilename' in updates) updateData.publish_apidev_filename = updates.publishApidevFilename
    if ('deployPlan' in updates) updateData.deploy_plan = updates.deployPlan
    if ('deployExecutedAt' in updates) updateData.deploy_executed_at = updates.deployExecutedAt
    if ('pendingManifestPath' in updates) updateData.pending_manifest_path = updates.pendingManifestPath
    if ('generatedOnMachine' in updates) updateData.generated_on_machine = updates.generatedOnMachine

    const { data, error } = await supabase
      .from('course_export_states')
      .upsert(updateData, { onConflict: 'course_code' })
      .select()
      .single()

    if (error) throw error

    logger.info(`Export state updated for ${courseCode}`)
    res.json({ success: true, state: data })
  } catch (error) {
    serverError(res, 'Error updating export state:', error)
  }
})

// POST /api/production/:courseCode/export-legacy-with-state
// Step 1: Generate legacy manifest and save to temp with state tracking
app.post('/api/production/:courseCode/export-legacy-with-state', async (req, res) => {
  const { courseCode } = req.params
  try {
    const { withAudio = false, useAsIs = false } = req.body

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Get course metadata
    const course = await supabaseClient.getCourse(courseCode)
    if (!course) {
      return res.status(404).json({ error: `Course ${courseCode} not found` })
    }

    const knownCode = languageCodeService.legacyToStandard(course.known_lang)
    const targetCode = languageCodeService.legacyToStandard(course.target_lang)
    const courseConfigsId = buildCourseConfigsId(courseCode, course.known_lang, course.target_lang, knownCode, targetCode)

    // Import the legacy manifest generator
    const { generateLegacyManifest, validateManifest } = require('./phases/generate-legacy-manifest.cjs')

    logger.info(`Generating legacy manifest for ${courseCode} (courseConfigsId: ${courseConfigsId}, withAudio: ${withAudio}, useAsIs: ${useAsIs})`)

    // Generate a job ID for audio generation tracking
    const audioJobId = withAudio ? `legacy-audio-${courseCode}-${Date.now()}` : null

    // If withAudio, run audio generation in background and return response immediately
    if (withAudio && audioJobId) {
      // Generate manifest WITHOUT audio first (fast)
      const { manifest, audioGenerationWarnings: noAudioWarnings, welcomeMissing, missingSamples } = await generateLegacyManifest(courseCode, { withAudio: false })

      // Validate and save manifest
      const validation = validateManifest(manifest)
      const seedCount = manifest.slices?.[0]?.seeds?.length || 0
      const orderedEnc = manifest.slices?.[0]?.orderedEncouragements?.length || 0
      const pooledEnc = manifest.slices?.[0]?.pooledEncouragements?.length || 0

      const legoIds = new Set()
      for (const seed of manifest.slices[0]?.seeds || []) {
        for (const item of seed.introduction_items || []) {
          if (item.node?.id) legoIds.add(item.node.id)
        }
      }
      const legoCount = legoIds.size

      const audioIds = new Set()
      for (const variants of Object.values(manifest.slices[0]?.samples || {})) {
        for (const audio of variants) {
          if (audio.id) audioIds.add(audio.id)
        }
      }
      const audioCount = audioIds.size

      // Save manifest
      const manifestPath = path.join(__dirname, '../temp/course_export_states', `${courseCode}_pending_manifest.json`)
      await fs.ensureDir(path.dirname(manifestPath))
      await fs.writeJson(manifestPath, manifest, { spaces: 2 })
      logger.info(`Saved pending manifest to: ${manifestPath}`)

      // Save to Supabase
      const supabase = supabaseClient.getClient()
      await supabase
        .from('course_export_states')
        .upsert({
          course_code: courseCode,
          manifest_generated: true,
          manifest_generated_at: new Date().toISOString(),
          manifest_seed_count: seedCount,
          manifest_lego_count: legoCount,
          manifest_audio_count: audioCount,
          pending_manifest_path: manifestPath,
          generated_on_machine: require('os').hostname(),
          s3_verified: false,
          s3_verified_at: null,
          s3_verification: null,
          manifest_published: false,
          manifest_published_at: null
        }, { onConflict: 'course_code' })

      logger.info(`Export state saved for ${courseCode}`)

      // Return response IMMEDIATELY so frontend can connect WebSocket
      res.json({
        success: true,
        courseCode,
        courseConfigsId,
        stats: {
          seeds: seedCount,
          legos: legoCount,
          audio: audioCount,
          orderedEncouragements: orderedEnc,
          pooledEncouragements: pooledEnc
        },
        validation: {
          valid: validation.valid,
          summary: validation.summary
        },
        savedToState: true,
        pendingPath: manifestPath,
        warnings: [
          ...(welcomeMissing ? ['Welcome audio missing - course will use placeholder introduction'] : []),
          ...(missingSamples && missingSamples.length > 0
            ? [`${missingSamples.length} sample audio role(s) missing — manifest will ship with gaps. First few: ` +
                missingSamples.slice(0, 5).map(m => `[${m.role}] "${m.text.slice(0, 50)}"`).join('; ') +
                (missingSamples.length > 5 ? ` (+${missingSamples.length - 5} more)` : '')]
            : [])
        ],
        missingSamples: missingSamples || [],
        audioJobId: audioJobId
      })

      // NOW generate combined audio in background
      logger.info(`[AudioProgress] Starting background audio generation for job ${audioJobId}`)

      // Re-generate manifest with audio (will use the existing one and just add combined audio)
      const { manifest: finalManifest, audioGenerationWarnings } = await generateLegacyManifest(courseCode, {
        withAudio: true,
        useAsIs,
        onAudioProgress: (completed, total) => {
          logger.info(`[AudioProgress] Emitting progress: ${completed}/${total} for job ${audioJobId}`)
          io.emit('legacyAudio:progress', { jobId: audioJobId, completed, total, courseCode })
        }
      })

      // Update manifest with combined audio
      await fs.writeJson(manifestPath, finalManifest, { spaces: 2 })

      // Persist the combined-intro skip/fail list so any host can read it over the API (cs #695):
      // GET /api/production/:courseCode/combined-intro-result
      try {
        await fs.writeJson(path.join(path.dirname(manifestPath), `${courseCode}_combined_intro_result.json`), {
          courseCode, audioJobId, finishedAt: new Date().toISOString(),
          skippedCount: audioGenerationWarnings?.skippedCount || 0,
          skipped: audioGenerationWarnings?.skippedItems || [],
          errors: audioGenerationWarnings?.errors || []
        }, { spaces: 2 })
      } catch (e) { logger.error(`[AudioProgress] could not persist combined-intro result for ${courseCode}: ${e.message}`) }
      logger.info(`Updated manifest with combined presentations: ${manifestPath}`)

      // Emit completion event
      const skippedCount = audioGenerationWarnings?.skippedCount || 0
      const skippedItems = audioGenerationWarnings?.skippedItems || []
      logger.info(`[AudioProgress] Emitting completion for job ${audioJobId}, skipped: ${skippedCount}`)
      io.emit('legacyAudio:completed', {
        jobId: audioJobId,
        courseCode,
        successful: 704 - skippedCount,
        skippedCount,
        skipped: skippedItems
      })

      return // Already sent response
    }

    // Normal path (withAudio: false)
    const { manifest, audioGenerationWarnings, welcomeMissing, missingSamples } = await generateLegacyManifest(courseCode, { withAudio: false })

    // Validate the manifest
    const validation = validateManifest(manifest)

    // Compute stats
    const seedCount = manifest.slices?.[0]?.seeds?.length || 0
    const orderedEnc = manifest.slices?.[0]?.orderedEncouragements?.length || 0
    const pooledEnc = manifest.slices?.[0]?.pooledEncouragements?.length || 0

    // Count LEGOs (unique LEGO IDs)
    const legoIds = new Set()
    for (const seed of manifest.slices[0]?.seeds || []) {
      for (const item of seed.introduction_items || []) {
        if (item.node?.id) legoIds.add(item.node.id)
      }
    }
    const legoCount = legoIds.size

    // Count audio (all UUIDs in samples)
    const audioIds = new Set()
    for (const variants of Object.values(manifest.slices[0]?.samples || {})) {
      for (const audio of variants) {
        if (audio.id) audioIds.add(audio.id)
      }
    }
    const audioCount = audioIds.size

    // Save manifest to temp/course_export_states
    const manifestPath = path.join(__dirname, '../temp/course_export_states', `${courseCode}_pending_manifest.json`)
    await fs.ensureDir(path.dirname(manifestPath))
    await fs.writeJson(manifestPath, manifest, { spaces: 2 })
    logger.info(`Saved pending manifest to: ${manifestPath}`)

    // Save to Supabase export state
    const supabase = supabaseClient.getClient()
    await supabase
      .from('course_export_states')
      .upsert({
        course_code: courseCode,
        manifest_generated: true,
        manifest_generated_at: new Date().toISOString(),
        manifest_seed_count: seedCount,
        manifest_lego_count: legoCount,
        manifest_audio_count: audioCount,
        pending_manifest_path: manifestPath,
        generated_on_machine: require('os').hostname(),
        // Clear previous verification state
        s3_verified: false,
        s3_verified_at: null,
        s3_verification: null,
        manifest_published: false,
        manifest_published_at: null
      }, { onConflict: 'course_code' })

    logger.info(`Export state saved for ${courseCode}`)

    res.json({
      success: true,
      courseCode,
      courseConfigsId,
      stats: {
        seeds: seedCount,
        legos: legoCount,
        audio: audioCount,
        orderedEncouragements: orderedEnc,
        pooledEncouragements: pooledEnc
      },
      validation: {
        valid: validation.valid,
        summary: validation.summary
      },
      savedToState: true,
      pendingPath: manifestPath,
      warnings: [
        ...(audioGenerationWarnings ? [audioGenerationWarnings.message] : []),
        ...(welcomeMissing ? ['Welcome audio missing - course will use placeholder introduction'] : []),
        ...(missingSamples && missingSamples.length > 0
          ? [`${missingSamples.length} sample audio role(s) missing — manifest will ship with gaps. First few: ` +
              missingSamples.slice(0, 5).map(m => `[${m.role}] "${m.text.slice(0, 50)}"`).join('; ') +
              (missingSamples.length > 5 ? ` (+${missingSamples.length - 5} more)` : '')]
          : [])
      ],
      missingSamples: missingSamples || [],
      audioJobId: audioJobId // Will be null if withAudio=false
    })
  } catch (error) {
    serverError(res, `Error generating legacy manifest for ${courseCode}:`, error)
  }
})

// DELETE /api/production/:courseCode/export-state
// Reset export workflow state for a course
app.delete('/api/production/:courseCode/export-state', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Delete local temp files (manifest and durations only)
    const manifestPath = path.join(__dirname, '../temp/course_export_states', `${courseCode}_pending_manifest.json`)
    const durationsPath = path.join(__dirname, '../temp/course_export_states', `${courseCode}_extracted_durations.json`)

    if (fs.existsSync(manifestPath)) {
      await fs.remove(manifestPath)
      logger.info(`Deleted pending manifest for ${courseCode}`)
    }

    if (fs.existsSync(durationsPath)) {
      await fs.remove(durationsPath)
      logger.info(`Deleted extracted durations for ${courseCode}`)
    }

    // Delete from Supabase
    const supabase = supabaseClient.getClient()
    const { error } = await supabase
      .from('course_export_states')
      .delete()
      .eq('course_code', courseCode)

    if (error && error.code !== 'PGRST116') {
      // Ignore "not found" error
      throw error
    }

    logger.info(`Export state reset for ${courseCode}`)
    res.json({ success: true, message: 'Export state reset successfully' })
  } catch (error) {
    serverError(res, 'Error resetting export state:', error)
  }
})

// GET /api/production/:courseCode/pending-manifest
// Download pending manifest for review before publishing
app.get('/api/production/:courseCode/pending-manifest', async (req, res) => {
  try {
    const { courseCode } = req.params

    // Load manifest from temp/course_export_states
    const manifestPath = path.join(__dirname, '../temp/course_export_states', `${courseCode}_pending_manifest.json`)
    if (!fs.existsSync(manifestPath)) {
      return res.status(404).json({ error: 'No pending manifest found. Generate manifest first (Step 1).' })
    }

    const manifest = await fs.readJson(manifestPath)
    res.json(manifest)
  } catch (error) {
    serverError(res, `Get pending manifest error for ${courseCode}:`, error)
  }
})

// GET /api/production/:courseCode/export-state/manifest
// Re-download manifest (Step 1 - Redownload button)
app.get('/api/production/:courseCode/export-state/manifest', async (req, res) => {
  try {
    const { courseCode } = req.params

    // Check if manifest exists in temp folder
    const manifestPath = path.join(__dirname, '../temp/course_export_states', `${courseCode}_pending_manifest.json`)
    if (!fs.existsSync(manifestPath)) {
      return res.status(404).json({ error: 'No pending manifest found. Generate manifest first (Step 1).' })
    }

    const manifest = await fs.readJson(manifestPath)

    // Get generation info from Supabase
    if (supabaseClient.isInitialized()) {
      const supabase = supabaseClient.getClient()
      const { data: exportState } = await supabase
        .from('course_export_states')
        .select('manifest_generated_at, manifest_hash')
        .eq('course_code', courseCode)
        .single()

      res.json({
        manifest,
        generatedAt: exportState?.manifest_generated_at || null,
        hash: exportState?.manifest_hash || null
      })
    } else {
      res.json({ manifest })
    }
  } catch (error) {
    serverError(res, 'Error getting cached manifest:', error)
  }
})

// POST /api/production/:courseCode/publish-manifest
// Step 3: Publish manifest to course-configs repo and/or apidev
app.post('/api/production/:courseCode/publish-manifest', async (req, res) => {
  try {
    const { courseCode } = req.params
    const {
      version,
      status = 'published',
      commitToCourseConfigs = true,
      scpToApidev = false
    } = req.body

    if (!version) {
      return res.status(400).json({ error: 'Version is required' })
    }

    // Check if manifest exists
    const manifestPath = path.join(__dirname, '../temp/course_export_states', `${courseCode}_pending_manifest.json`)
    if (!fs.existsSync(manifestPath)) {
      return res.status(404).json({ error: 'No pending manifest found. Generate and verify first.' })
    }

    const manifest = await fs.readJson(manifestPath)

    // Refuse to publish a manifest whose audio length/format check did not run (job #994).
    const audioGate = await legacyExportAudioGate(courseCode)
    if (audioGate) {
      logger.warn(`[PUBLISH] Refused for ${courseCode}: ${audioGate.error}`)
      return res.status(412).json(audioGate)
    }

    // Block publishing if any samples have duration 0 (combined presentations not yet fixed)
    const zeroDurationSamples = []
    const manifestSamples = manifest.slices?.[0]?.samples || {}
    for (const [text, variants] of Object.entries(manifestSamples)) {
      for (const variant of variants) {
        if (variant.id && (!variant.duration || variant.duration === 0)) {
          zeroDurationSamples.push({ id: variant.id, text: text.substring(0, 80) })
        }
      }
    }
    // The welcome sits at top-level `introduction`, not in slices[0].samples, so the loop
    // above never sees it — a zero-duration welcome used to ship unchallenged.
    if (manifest.introduction?.id && !manifest.introduction.duration) zeroDurationSamples.push({ id: manifest.introduction.id, text: 'introduction (welcome)' })
    if (zeroDurationSamples.length > 0) {
      logger.warn(`[PUBLISH] Blocked: ${zeroDurationSamples.length} samples have duration 0`)
      return res.status(400).json({
        error: `Cannot publish: ${zeroDurationSamples.length} samples have duration 0. Run "Verify S3" to fix durations first.`,
        zeroDurationCount: zeroDurationSamples.length,
        examples: zeroDurationSamples.slice(0, 5)
      })
    }

    logger.info(`Publishing manifest for ${courseCode}: v${version}, status=${status}`)

    // Use publish manifest service
    const result = await publishManifestService.publishManifest(manifest, {
      version,
      status,
      commitToCourseConfigs,
      scpToApidev
    })

    if (result.success) {
      // Update export state
      if (supabaseClient.isInitialized()) {
        const supabase = supabaseClient.getClient()
        // The error used to be dropped, so a publish showed success while the export state stayed
        // unpublished (cs #722·AU: the manifest_status CHECK allows alpha/beta/release, not the
        // 'published' live manifests carry). Report it instead of swallowing it.
        const { error: stateError } = await supabase
          .from('course_export_states')
          .upsert({
            course_code: courseCode,
            manifest_published: true,
            manifest_published_at: new Date().toISOString(),
            manifest_version: version,
            manifest_status: status,
            publish_course_configs_path: result.courseConfigs?.filePath || null,
            publish_apidev_filename: result.apidev?.filename || null
          }, { onConflict: 'course_code' })
        result.exportStateRecorded = !stateError
        if (stateError) {
          result.exportStateError = stateError.message
          logger.warn(`[PUBLISH] ${courseCode}: export state not recorded: ${stateError.message}`)
        }
      }

      logger.info(`Manifest published for ${courseCode}: v${version}`)
    }

    res.json(result)
  } catch (error) {
    logger.error('Error publishing manifest:', error)
    res.status(500).json({ error: error.message })
  }
})

// GET /api/production/:courseCode/publish-manifest/version
// Step 3: Check course-configs repo and suggest next version
app.get('/api/production/:courseCode/publish-manifest/version', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const course = await supabaseClient.getCourse(courseCode)
    if (!course) {
      return res.status(404).json({ error: `Course ${courseCode} not found` })
    }

    const knownCode = languageCodeService.legacyToStandard(course.known_lang)
    const targetCode = languageCodeService.legacyToStandard(course.target_lang)
    const courseConfigsId = buildCourseConfigsId(courseCode, course.known_lang, course.target_lang, knownCode, targetCode)

    const repoCheck = publishManifestService.checkCourseConfigsRepo()
    if (repoCheck.exists) await publishManifestService.pullAuthorBranch()
    const versionInfo = publishManifestService.suggestVersion(courseConfigsId)

    res.json({
      courseCode,
      courseConfigsId,
      repoAvailable: repoCheck.exists,
      repoError: repoCheck.error,
      ...versionInfo
    })
  } catch (error) {
    logger.error('Error getting version suggestion:', error)
    res.status(500).json({ error: error.message })
  }
})

// GET /api/production/:courseCode/manifest-diff
// Step 3: Compare pending manifest against published version in course-configs
app.get('/api/production/:courseCode/manifest-diff', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    const course = await supabaseClient.getCourse(courseCode)
    if (!course) {
      return res.status(404).json({ error: `Course ${courseCode} not found` })
    }

    const knownCode = languageCodeService.legacyToStandard(course.known_lang)
    const targetCode = languageCodeService.legacyToStandard(course.target_lang)
    const courseConfigsId = buildCourseConfigsId(courseCode, course.known_lang, course.target_lang, knownCode, targetCode)

    // Load pending manifest
    const pendingPath = path.join(__dirname, '../temp/course_export_states', `${courseCode}_pending_manifest.json`)
    if (!fs.existsSync(pendingPath)) {
      return res.status(404).json({ error: 'No pending manifest found. Generate one first (Step 1).' })
    }
    const pending = await fs.readJson(pendingPath)

    // Load published manifest from course-configs (pull latest first)
    const repoCheck = publishManifestService.checkCourseConfigsRepo()
    if (!repoCheck.exists) {
      return res.json({ isNewCourse: true, suggestedVersion: '1.0.0', suggestedBump: 'none', major: [], minor: [], patch: [], stats: {} })
    }
    await publishManifestService.pullAuthorBranch()

    const publishedPath = path.join(repoCheck.path, 'Courses', `${courseConfigsId}.json`)
    if (!fs.existsSync(publishedPath)) {
      return res.json({ isNewCourse: true, suggestedVersion: '1.0.0', suggestedBump: 'none', major: [], minor: [], patch: [], stats: {} })
    }

    const published = await fs.readJson(publishedPath)

    // Run diff
    const diff = manifestDiffService.diffManifests(published, pending)
    diff.courseConfigsId = courseConfigsId

    logger.info(`[ManifestDiff] ${courseCode}: ${diff.suggestedBump} bump (${diff.major.length} major, ${diff.minor.length} minor, ${diff.patch.length} patch)`)
    res.json(diff)
  } catch (error) {
    serverError(res, 'Error computing manifest diff:', error)
  }
})

// GET /api/production/course-configs/status
// Get status of course-configs repo (commits ahead, branch, etc.)
app.get('/api/production/course-configs/status', async (req, res) => {
  try {
    const status = publishManifestService.getRepoStatus()
    res.json(status)
  } catch (error) {
    logger.error('Error getting repo status:', error)
    res.status(500).json({ error: error.message })
  }
})

// POST /api/production/course-configs/push
// Push course-configs commits to remote
app.post('/api/production/course-configs/push', requireDashboardUserOrLoopback, async (req, res) => {
  try {
    logger.info('Pushing course-configs to remote...')
    const result = await publishManifestService.pushToRemote()

    if (result.success) {
      res.json(result)
    } else if (result.refused === 'MISSING_SAMPLES') {
      res.status(412).json(result)
    } else {
      res.status(500).json(result)
    }
  } catch (error) {
    logger.error('Error pushing to remote:', error)
    res.status(500).json({ error: error.message })
  }
})

// POST /api/production/:courseCode/stage-deploy
// Step 3 (sub-step): Run apidev `./check -e stage deploy` for this course.
// Pipes services/stage-deploy.py over SSH; the pexpect script drives the
// 4-prompt interaction and emits __SD__:... events on stderr.
//
// Body: { deleteProgress?: boolean, skipChecks?: boolean }
//   deleteProgress (default true)  — answer to "Delete progress entries?"
//   skipChecks (default false)     — answer "n" to "Run checks?" (retry path
//                                    after a mid-cp crash that's already had
//                                    a successful checks pass)
app.post('/api/production/:courseCode/stage-deploy', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { deleteProgress = true, skipChecks = false } = req.body || {}

    // Only block on a job that's actually still running. Cancelled/failed/
    // succeeded jobs linger in the map for 60s (see the close handler) so the
    // cancel endpoint can still find them — but that linger shouldn't prevent
    // a fresh retry. Use job.state, not .has().
    const existing = stageDeployJobs.get(courseCode)
    if (existing && existing.state === 'running') {
      return res.status(409).json({
        error: 'Stage deploy already running for this course',
        jobId: existing.jobId
      })
    }
    // Clear any terminal (cancelled/failed/success/identical) entry now so the
    // setTimeout cleanup doesn't race with the new job we're about to insert.
    if (existing) stageDeployJobs.delete(courseCode)

    // Block if course-configs has unpushed commits — same guard Step 3→4 uses
    // for advancing the wizard. If we deploy with unpushed commits, apidev's
    // `./check` reads a stale en-XX.json and the live manifest diverges from
    // what we just published locally.
    try {
      const repoStatus = publishManifestService.getRepoStatus()
      if (repoStatus.success && repoStatus.commitsAhead > 0) {
        return res.status(412).json({
          error: 'course-configs has unpushed commits — push first',
          commitsAhead: repoStatus.commitsAhead,
          needsPush: true
        })
      }
    } catch (err) {
      // Non-fatal: if the status check itself errors, let the deploy proceed
      // rather than blocking on a transient repo-read issue.
      logger.warn(`[StageDeploy] could not read course-configs status: ${err.message}`)
    }

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // Refuse to deploy to the legacy app when the audio length/format check did not run (job #994).
    const audioGate = await legacyExportAudioGate(courseCode)
    if (audioGate) {
      logger.warn(`[StageDeploy] Refused for ${courseCode}: ${audioGate.error}`)
      return res.status(412).json(audioGate)
    }

    // Derive the courseConfigsId (e.g. fra_ca_for_eng -> en-fr-ca)
    const course = await supabaseClient.getCourse(courseCode)
    if (!course) return res.status(404).json({ error: `Course ${courseCode} not found` })

    const knownCode = languageCodeService.legacyToStandard(course.known_lang)
    const targetCode = languageCodeService.legacyToStandard(course.target_lang)
    const courseConfigsId = buildCourseConfigsId(
      courseCode, course.known_lang, course.target_lang, knownCode, targetCode
    )

    // Strict whitelist — interpolated into the SSH-relayed command
    if (!/^[a-z0-9-]+$/.test(courseConfigsId)) {
      return res.status(400).json({ error: `Refusing to deploy with unsafe courseConfigsId: ${courseConfigsId}` })
    }

    const scriptPath = path.join(__dirname, 'stage-deploy.py')
    if (!fs.existsSync(scriptPath)) {
      return res.status(500).json({ error: `stage-deploy.py not found at ${scriptPath}` })
    }

    const jobId = `stage_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const startedAt = new Date().toISOString()

    // Build remote command. courseConfigsId is whitelisted; flags are constants.
    const flags = []
    if (deleteProgress) flags.push('--delete-progress')
    if (skipChecks) flags.push('--skip-checks')
    const remoteCmd = `python3 - ${courseConfigsId}${flags.length ? ' ' + flags.join(' ') : ''}`

    logger.info(`[StageDeploy] ${courseCode} (${courseConfigsId}) jobId=${jobId} remote: ${remoteCmd}`)

    // Pipe the script via stdin: `cat scriptPath | ssh ... "remoteCmd"`
    const { spawn: spawnProc } = require('child_process')
    const cat = spawnProc('cat', [scriptPath])
    const ssh = spawnProc('ssh', [
      '-o', 'BatchMode=yes',
      '-o', 'ServerAliveInterval=15',
      '-o', 'ServerAliveCountMax=4',
      'ssi@apidev',
      remoteCmd
    ])
    cat.stdout.pipe(ssh.stdin)
    cat.on('error', (err) => logger.error(`[StageDeploy] cat error: ${err.message}`))

    const job = {
      jobId, courseCode, courseConfigsId,
      sshProc: ssh, catProc: cat,
      startedAt, state: 'running',
      sawChecksPassed: false, sawNewCourse: false,
      skipChecks, deleteProgress
    }
    stageDeployJobs.set(courseCode, job)

    io.emit('stageDeploy:started', {
      jobId, courseCode, courseConfigsId, startedAt, skipChecks, deleteProgress
    })

    // Line-buffered stderr parser for __SD__: events
    // Split on \r, \n, and \r\n so in-place progress updates (./check's S3
    // check writes "Checking N/total..\r..\r..") flush as they happen.
    let stderrBuf = ''
    ssh.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString()
      const lines = stderrBuf.split(/\r\n|\n|\r/)
      stderrBuf = lines.pop()
      for (const line of lines) handleStderrLine(job, line)
    })

    // Line-buffered stdout — forward to UI as log
    let stdoutBuf = ''
    ssh.stdout.on('data', (chunk) => {
      stdoutBuf += chunk.toString()
      const lines = stdoutBuf.split(/\r\n|\n|\r/)
      stdoutBuf = lines.pop()
      for (const line of lines) {
        if (line === '') continue // collapse runs of separators
        io.emit('stageDeploy:log', { jobId, courseCode, stream: 'stdout', line })
      }
    })

    ssh.on('error', (err) => {
      logger.error(`[StageDeploy] ssh spawn error: ${err.message}`)
    })

    ssh.on('close', (code, signal) => {
      // Flush partial buffers
      if (stdoutBuf) io.emit('stageDeploy:log', { jobId, courseCode, stream: 'stdout', line: stdoutBuf })
      if (stderrBuf) handleStderrLine(job, stderrBuf)

      // If no terminal event was seen, derive state from exit code
      if (job.state === 'running') {
        job.state = (code === 0) ? 'success' : 'failed'
      }

      io.emit('stageDeploy:closed', {
        jobId, courseCode,
        exitCode: code, signal,
        finalState: job.state,
        sawChecksPassed: job.sawChecksPassed,
        sawNewCourse: job.sawNewCourse
      })

      logger.info(`[StageDeploy] ${courseCode} closed exit=${code} signal=${signal} state=${job.state}`)

      // Keep the job entry around briefly so the cancel endpoint can find it
      setTimeout(() => stageDeployJobs.delete(courseCode), 60 * 1000)
    })

    res.json({
      success: true,
      jobId, courseCode, courseConfigsId, startedAt,
      skipChecks, deleteProgress
    })
  } catch (error) {
    logger.error('[StageDeploy] error:', error)
    res.status(500).json({ error: error.message })
  }
})

// Parse a single line from stage-deploy.py's stderr stream. __SD__:events
// drive websocket state updates; other lines are forwarded as log noise.
function handleStderrLine(job, line) {
  if (!line) return
  const { jobId, courseCode } = job
  if (isStageEventLine(line)) {
    const parsed = parseStageEventLine(line)
    if (!parsed) return
    const { event, payload } = parsed
    switch (event) {
      case 'start':       io.emit('stageDeploy:start', { jobId, courseCode, ...payload }); break
      case 'newCourse':   job.sawNewCourse = true
                          io.emit('stageDeploy:newCourse', { jobId, courseCode, ...payload }); break
      case 'identical':   io.emit('stageDeploy:identical', { jobId, courseCode }); break
      case 'checksPassed':job.sawChecksPassed = true
                          io.emit('stageDeploy:checksPassed', { jobId, courseCode }); break
      case 'deployed':    io.emit('stageDeploy:deployed', { jobId, courseCode }); break
      case 'done':        // Don't overwrite if 'identical' already set this state
                          if (job.state !== 'success') job.state = 'success'
                          io.emit('stageDeploy:done', { jobId, courseCode }); break
      case 'failed':      job.state = 'failed'
                          io.emit('stageDeploy:failed', { jobId, courseCode }); break
      case 'exit':        /* informational; close event carries final state */ break
      default:            logger.warn(`[StageDeploy] unknown event: ${event}`)
    }
  } else {
    // Unstructured stderr (warnings, SSH messages) — forward as log
    io.emit('stageDeploy:log', { jobId, courseCode, stream: 'stderr', line })
  }
}

// POST /api/production/:courseCode/stage-deploy/cancel
// Best-effort cancel. SIGTERMs the local SSH process; also fires a remote pkill
// so any orphaned python3/check process on apidev gets cleaned up.
app.post('/api/production/:courseCode/stage-deploy/cancel', async (req, res) => {
  try {
    const { courseCode } = req.params
    const job = stageDeployJobs.get(courseCode)
    if (!job) return res.status(404).json({ error: 'No active stage deploy for this course' })

    job.state = 'cancelled'
    try { job.sshProc.kill('SIGTERM') } catch (e) {
      logger.warn(`[StageDeploy] SIGTERM ssh failed: ${e.message}`)
    }

    // Remote cleanup — process group might survive the SSH disconnect
    const { spawn: spawnProc } = require('child_process')
    const pkill = spawnProc('ssh', [
      '-o', 'BatchMode=yes',
      'ssi@apidev',
      `pkill -TERM -f "python3 -.*${job.courseConfigsId}" || true`
    ])
    pkill.on('error', () => {})
    pkill.unref()

    io.emit('stageDeploy:cancelled', { jobId: job.jobId, courseCode })

    // Drop the entry from the map immediately so a retry isn't blocked by the
    // 60s close-handler cleanup. (The duplicate guard in POST stage-deploy
    // already accepts terminal-state entries, but removing it here means the
    // GET /status endpoint also stops claiming `active: true` straight away.)
    stageDeployJobs.delete(courseCode)
    res.json({ success: true, jobId: job.jobId })
  } catch (error) {
    logger.error('[StageDeploy] cancel error:', error)
    res.status(500).json({ error: error.message })
  }
})

// GET /api/production/:courseCode/stage-deploy/status
// Lightweight peek so a refreshing UI can re-attach mid-run.
app.get('/api/production/:courseCode/stage-deploy/status', (req, res) => {
  const { courseCode } = req.params
  const job = stageDeployJobs.get(courseCode)
  if (!job) return res.json({ active: false })
  res.json({
    active: true,
    jobId: job.jobId,
    courseConfigsId: job.courseConfigsId,
    startedAt: job.startedAt,
    state: job.state,
    sawChecksPassed: job.sawChecksPassed,
    sawNewCourse: job.sawNewCourse,
    skipChecks: job.skipChecks,
    deleteProgress: job.deleteProgress
  })
})

// POST /api/production/:courseCode/stage-restart
// Run ~/api/stage/restart.sh on apidev and watch for the "Server started"
// notice. Independent of stage-deploy — meant to be invoked by a button
// after a successful deploy (or as a recovery action).
app.post('/api/production/:courseCode/stage-restart', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (stageRestartJobs.has(courseCode)) {
      return res.status(409).json({
        error: 'Stage restart already running for this course',
        jobId: stageRestartJobs.get(courseCode).jobId
      })
    }

    const scriptPath = path.join(__dirname, 'stage-restart.py')
    if (!fs.existsSync(scriptPath)) {
      return res.status(500).json({ error: `stage-restart.py not found at ${scriptPath}` })
    }

    const jobId = `restart_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const startedAt = new Date().toISOString()

    logger.info(`[StageRestart] ${courseCode} jobId=${jobId}`)

    const { spawn: spawnProc } = require('child_process')
    const cat = spawnProc('cat', [scriptPath])
    // jobId doubles as a sentinel in the remote argv list. stage-restart.py
    // ignores extra argv, but the token shows up in `ps` so the cancel
    // handler's pkill can scope to THIS restart only — not a concurrent
    // stage-deploy.py also piped through `python3 -`.
    const ssh = spawnProc('ssh', [
      '-o', 'BatchMode=yes',
      '-o', 'ServerAliveInterval=15',
      '-o', 'ServerAliveCountMax=4',
      'ssi@apidev',
      `python3 - ${jobId}`
    ])
    cat.stdout.pipe(ssh.stdin)
    cat.on('error', (err) => logger.error(`[StageRestart] cat error: ${err.message}`))

    const job = {
      jobId, courseCode,
      sshProc: ssh, catProc: cat,
      startedAt, phase: 'running' // 'running' | 'succeeded' | 'failed' | 'cancelled'
    }
    stageRestartJobs.set(courseCode, job)

    io.emit('stageDeploy:restartStarted', { jobId, courseCode, startedAt })

    let stderrBuf = ''
    ssh.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString()
      const lines = stderrBuf.split(/\r\n|\n|\r/)
      stderrBuf = lines.pop()
      for (const line of lines) handleRestartStderrLine(job, line)
    })

    let stdoutBuf = ''
    ssh.stdout.on('data', (chunk) => {
      stdoutBuf += chunk.toString()
      const lines = stdoutBuf.split(/\r\n|\n|\r/)
      stdoutBuf = lines.pop()
      for (const line of lines) {
        if (line === '') continue
        io.emit('stageDeploy:log', { jobId, courseCode, stream: 'stdout', line })
      }
    })

    ssh.on('error', (err) => logger.error(`[StageRestart] ssh spawn error: ${err.message}`))

    ssh.on('close', (code, signal) => {
      if (stdoutBuf) io.emit('stageDeploy:log', { jobId, courseCode, stream: 'stdout', line: stdoutBuf })
      if (stderrBuf) handleRestartStderrLine(job, stderrBuf)

      // If phase still running, derive from exit code
      if (job.phase === 'running') {
        job.phase = (code === 0) ? 'succeeded' : 'failed'
        if (job.phase === 'succeeded') {
          io.emit('stageDeploy:restartSucceeded', { jobId, courseCode })
        } else {
          io.emit('stageDeploy:restartFailed', { jobId, courseCode, reason: `ssh exited ${code}` })
        }
      }

      logger.info(`[StageRestart] ${courseCode} closed exit=${code} signal=${signal} phase=${job.phase}`)
      setTimeout(() => stageRestartJobs.delete(courseCode), 60 * 1000)
    })

    res.json({ success: true, jobId, courseCode, startedAt })
  } catch (error) {
    logger.error('[StageRestart] error:', error)
    res.status(500).json({ error: error.message })
  }
})

function handleRestartStderrLine(job, line) {
  if (!line) return
  const { jobId, courseCode } = job
  if (isStageEventLine(line)) {
    const parsed = parseStageEventLine(line)
    if (!parsed) return
    const { event, payload } = parsed
    switch (event) {
      case 'start':            io.emit('stageDeploy:restartStarted', { jobId, courseCode, ...payload }); break
      case 'restartSucceeded': job.phase = 'succeeded'
                               io.emit('stageDeploy:restartSucceeded', { jobId, courseCode }); break
      case 'restartFailed':    job.phase = 'failed'
                               io.emit('stageDeploy:restartFailed', { jobId, courseCode, ...payload }); break
      case 'exit':             break
      default:                 logger.warn(`[StageRestart] unknown event: ${event}`)
    }
  } else {
    io.emit('stageDeploy:log', { jobId, courseCode, stream: 'stderr', line })
  }
}

// POST /api/production/:courseCode/stage-restart/cancel
app.post('/api/production/:courseCode/stage-restart/cancel', async (req, res) => {
  try {
    const { courseCode } = req.params
    const job = stageRestartJobs.get(courseCode)
    if (!job) return res.status(404).json({ error: 'No active stage restart for this course' })

    job.phase = 'cancelled'
    try { job.sshProc.kill('SIGTERM') } catch (e) {
      logger.warn(`[StageRestart] SIGTERM ssh failed: ${e.message}`)
    }
    // Defensive remote cleanup — scoped to THIS job's jobId sentinel so a
    // concurrent stage-deploy.py (also piped through `python3 -`) isn't
    // collateral damage.
    const { spawn: spawnProc } = require('child_process')
    const pkill = spawnProc('ssh', [
      '-o', 'BatchMode=yes',
      'ssi@apidev',
      `pkill -TERM -f "python3 -.*${job.jobId}" || true`
    ])
    pkill.on('error', () => {})
    pkill.unref()

    io.emit('stageDeploy:restartFailed', { jobId: job.jobId, courseCode, reason: 'cancelled' })
    res.json({ success: true, jobId: job.jobId })
  } catch (error) {
    logger.error('[StageRestart] cancel error:', error)
    res.status(500).json({ error: error.message })
  }
})


// POST /api/production/:courseCode/verify-s3
// Step 2: Verify stage audio exists and durations match manifest.
// The run takes 30-40 min and every main push restarts this API, so it is NOT done here (job #27): a
// detached worker (tools/audio/export-step2-worker.cjs; unit has KillMode=process, so it survives a
// restart) does the whole of Step 2 and this process only starts it and relays its progress file.
const EXPORT_STATE_DIR = path.join(__dirname, '../temp/course_export_states')
const step2State = require('./shared/export-step2-state.cjs')

// Relay the worker's progress file to the dashboard sockets until the run ends. Also called at boot
// for runs that were already going when the API restarted.
function watchStep2Run(courseCode) {
  if (runningVerifications.get(courseCode)?.watching) return
  const entry = runningVerifications.get(courseCode) || { startedAt: Date.now() }
  entry.watching = true
  runningVerifications.set(courseCode, entry)
  let lastSent = ''
  const tick = () => {
    const run = step2State.readRun(EXPORT_STATE_DIR, courseCode)
    if (!run) { runningVerifications.delete(courseCode); return clearInterval(timer) }
    entry.startedAt = run.startedAt || entry.startedAt
    entry.pid = run.pid
    if (run.status === 'running') {
      const msg = JSON.stringify(run.progress)
      if (msg !== lastSent) { lastSent = msg; io.emit('s3Verify:progress', { courseCode, ...run.progress }) }
      return
    }
    clearInterval(timer)
    runningVerifications.delete(courseCode)
    if (run.status === 'completed') {
      logger.info(`[VERIFY-S3] All stages complete for ${courseCode}`)
      io.emit('s3Verify:completed', { courseCode, ...run.results, s3Verified: run.s3Verified })
    } else if (run.status === 'cancelled') {
      io.emit('s3Verify:cancelled', { courseCode })
    } else {
      logger.error(`[VERIFY-S3] ${courseCode} failed: ${run.error}`)
      io.emit('s3Verify:error', { courseCode, error: run.error })
    }
  }
  const timer = setInterval(tick, 2000)
  tick()
}

app.post('/api/production/:courseCode/verify-s3', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }

    // One run per course: a live worker (ours, or one that outlived an API restart) wins.
    const existing = step2State.readRun(EXPORT_STATE_DIR, courseCode)
    if (existing?.status === 'running') {
      const elapsed = Math.round((Date.now() - existing.startedAt) / 1000)
      logger.info(`[VERIFY-S3] Verification already running for ${courseCode} (${elapsed}s elapsed), skipping duplicate request`)
      watchStep2Run(courseCode)
      return res.status(409).json({ error: 'Verification already in progress', alreadyRunning: true, elapsedSeconds: elapsed })
    }

    const manifestPath = path.join(EXPORT_STATE_DIR, `${courseCode}_pending_manifest.json`)
    if (!fs.existsSync(manifestPath)) {
      return res.status(404).json({ error: 'No pending manifest found. Generate manifest first.' })
    }

    const startedAt = Date.now()
    step2State.writeRun(EXPORT_STATE_DIR, courseCode, { courseCode, status: 'running', startedAt, pid: null, progress: { phase: 'existence', checked: 0, total: 0 } })
    const logFile = path.join(EXPORT_STATE_DIR, `${courseCode}_step2_worker.log`)
    const out = fs.openSync(logFile, 'a')
    const child = require('child_process').spawn(process.execPath, [path.join(__dirname, '../tools/audio/export-step2-worker.cjs'), courseCode, EXPORT_STATE_DIR], {
      detached: true, stdio: ['ignore', out, out], env: process.env, cwd: path.join(__dirname, '..')
    })
    fs.closeSync(out)
    child.unref()
    step2State.writeRun(EXPORT_STATE_DIR, courseCode, { courseCode, status: 'running', startedAt, pid: child.pid, progress: { phase: 'existence', checked: 0, total: 0 } })
    logger.info(`[VERIFY-S3] ${courseCode}: Step 2 worker started (pid ${child.pid}), log ${logFile}`)
    watchStep2Run(courseCode)
    res.status(202).json({ started: true, pid: child.pid, message: 'Verification running in the background; progress arrives on s3Verify:progress, the result on s3Verify:completed' })
  } catch (error) {
    serverError(res, `Verify S3 start error for ${req.params.courseCode}:`, error)
  }
})

// GET /api/production/:courseCode/verify-s3 — where the run stands (survives API restarts)
app.get('/api/production/:courseCode/verify-s3', (req, res) => {
  const run = step2State.readRun(EXPORT_STATE_DIR, req.params.courseCode)
  if (!run) return res.status(404).json({ error: 'No Step 2 run recorded for this course' })
  const { results, ...rest } = run
  res.json(rest)
})

// After an API restart, pick up runs whose worker is still going.
try {
  for (const f of fs.readdirSync(EXPORT_STATE_DIR)) {
    const m = f.match(/^(.+)_step2_run\.json$/)
    if (m && step2State.readRun(EXPORT_STATE_DIR, m[1])?.status === 'running') watchStep2Run(m[1])
  }
} catch (e) { /* no state dir yet */ }

// DELETE /api/production/:courseCode/verify-s3
// Cancel a running S3 verification
app.delete('/api/production/:courseCode/verify-s3', (req, res) => {
  const { courseCode } = req.params
  const run = step2State.readRun(EXPORT_STATE_DIR, courseCode)

  if (run?.status !== 'running') {
    return res.status(404).json({ error: 'No verification running for this course' })
  }

  logger.info(`[VERIFY-S3] Cancelling verification for ${courseCode}`)
  try { if (run.pid) process.kill(run.pid, 'SIGTERM') } catch (e) { logger.warn(`[VERIFY-S3] kill ${run.pid}: ${e.message}`) }
  res.json({ cancelled: true, message: `Verification cancelled for ${courseCode}` })
})

/**
 * Load published manifest from course-configs repo or local fallback
 * @param {string} courseCode - Course code (e.g., 'fra_for_eng')
 * @returns {Object} { manifest, source } - manifest object and source location
 */
async function loadPublishedManifest(courseCode) {
  // Get course to compute courseConfigsId from language codes
  const course = await supabaseClient.getCourse(courseCode)
  if (!course) {
    throw new Error(`Course ${courseCode} not found`)
  }

  // Compute courseConfigsId dynamically from language codes (e.g., "en-cmn" for zho_for_eng)
  // Dialect-aware: spa_mx_for_eng → "en-es-mx", fra_ca_for_eng → "en-fr-ca"
  const knownCode = languageCodeService.databaseToManifest(course.known_lang)
  const targetCode = languageCodeService.databaseToManifest(course.target_lang)
  const courseConfigsId = buildCourseConfigsId(courseCode, course.known_lang, course.target_lang, knownCode, targetCode)

  // Try course-configs repo first (canonical published location)
  const courseConfigsRepo = process.env.COURSE_CONFIGS_REPO || path.join(require('os').homedir(), 'Documents', 'GitHub', 'course-configs')
  const courseConfigsPath = path.join(courseConfigsRepo, 'Courses', `${courseConfigsId}.json`)

  if (fs.existsSync(courseConfigsPath)) {
    logger.info(`Loading published manifest from course-configs: ${courseConfigsPath}`)
    const manifest = await fs.readJson(courseConfigsPath)
    return { manifest, source: 'course-configs' }
  }

  // Fallback to local published manifest
  const localPath = path.join(__dirname, '../temp/course_export_states', `${courseCode}_published_manifest.json`)
  if (fs.existsSync(localPath)) {
    logger.info(`Loading published manifest from local: ${localPath}`)
    const manifest = await fs.readJson(localPath)
    return { manifest, source: 'local' }
  }

  throw new Error('No published manifest found. Publish manifest first (Step 3).')
}

// Extract all audio UUIDs from a manifest — lives in s3-deploy-service so
// tools/audio/verify-export-stage.cjs collects exactly the same set (job #427).
const { collectManifestUuids } = require('./s3-deploy-service.cjs')

/**
 * Build verification progress callback for verifyProductionDurations
 * Handles the (phase, checked, total, ...rest) signature correctly
 */
function buildVerifyProgressCallback(io, courseCode, totalUuids, runningDeploysMap) {
  return (phase, checked, total, ...rest) => {
    if (phase === 'existence') {
      io.emit('audioDeploy:verifyProgress', {
        courseCode, phase, checked, total: totalUuids,
        matched: 0, mismatched: 0, errors: 0
      })
      // Update runningDeploys progress for status endpoint
      if (runningDeploysMap) {
        const entry = runningDeploysMap.get(courseCode)
        if (entry) entry.progress = { phase: 'verifying', verified: checked, total: totalUuids }
      }
    } else if (phase === 'duration') {
      const [matched, mismatched, errors] = rest
      io.emit('audioDeploy:verifyProgress', {
        courseCode, phase, checked, total,
        matched: matched || 0, mismatched: mismatched || 0, errors: errors || 0
      })
      if (runningDeploysMap) {
        const entry = runningDeploysMap.get(courseCode)
        if (entry) entry.progress = { phase: 'verifying-durations', verified: checked, total, matched: matched || 0, mismatched: mismatched || 0, errors: errors || 0 }
      }
    }
  }
}

const { buildDeployMessage } = require('./shared/deploy-audio-message.cjs')

// POST /api/production/:courseCode/deploy-audio/plan
// Get deployment plan with automatic duration checking for overwrites
// Returns immediately with {started: true}, sends result via WebSocket
app.post('/api/production/:courseCode/deploy-audio/plan', async (req, res) => {
  const { courseCode } = req.params
  try {
    // Prevent duplicate runs
    const running = runningDeployPlans.get(courseCode)
    if (running) {
      const elapsed = Math.round((Date.now() - running.startedAt) / 1000)
      logger.info(`[Deploy Plan] Already running for ${courseCode} (${elapsed}s elapsed)`)
      return res.status(409).json({
        error: 'Deploy plan already in progress',
        alreadyRunning: true,
        elapsedSeconds: elapsed
      })
    }

    runningDeployPlans.set(courseCode, { startedAt: Date.now() })

    // Respond immediately so the frontend doesn't time out
    res.json({ started: true, message: 'Deploy plan started, results via WebSocket' })

    // Run the heavy work in background
    setImmediate(async () => {
      try {
        const { manifest: publishedManifest, source } = await loadPublishedManifest(courseCode)
        logger.info(`[Deploy Plan] Loaded manifest for ${courseCode} from ${source}`)

        const uuids = collectManifestUuids(publishedManifest)
        logger.info(`[Deploy Plan] Collected ${uuids.length} UUIDs for ${courseCode}`)

        const plan = await s3DeployService.generateDeployPlanWithDurations(
          uuids,
          publishedManifest,
          (phase, checked, total, matched, mismatched, errors) => {
            io.emit('deployPlan:progress', {
              courseCode,
              phase,
              checked,
              total,
              matched,
              mismatched,
              errors
            })
          }
        )
        logger.info(`[Deploy Plan] Complete for ${courseCode}: ${plan.newFiles} new, ${plan.overwrites} overwrites, scenario: ${plan.scenario}`)

        // Save to state (database-first)
        if (supabaseClient.isInitialized()) {
          const supabase = supabaseClient.getClient()
          await supabase
            .from('course_export_states')
            .update({
              deploy_plan: plan,
              updated_at: new Date().toISOString()
            })
            .eq('course_code', courseCode)
        }

        io.emit('deployPlan:completed', { courseCode, plan })
        runningDeployPlans.delete(courseCode)
      } catch (error) {
        logger.error(`[Deploy Plan] Background error for ${courseCode}:`, error)
        io.emit('deployPlan:error', { courseCode, error: error.message })
        runningDeployPlans.delete(courseCode)
      }
    })
  } catch (error) {
    logger.error(`[Deploy Plan] Error for ${courseCode}:`, error)
    runningDeployPlans.delete(courseCode)
    res.status(500).json({ error: error.message })
  }
})

// POST /api/production/:courseCode/deploy-audio/execute
// Execute deployment (copy stage → production) with post-deployment verification
// Non-blocking: returns 202 immediately, runs deploy in background, emits completion via WebSocket
app.post('/api/production/:courseCode/deploy-audio/execute', async (req, res) => {
  const { courseCode } = req.params

  // Dedup guard
  const running = runningDeploys.get(courseCode)
  if (running) {
    const elapsed = Math.round((Date.now() - running.startedAt) / 1000)
    logger.info(`[DEPLOY] Already running for ${courseCode} (${elapsed}s, type: ${running.type})`)
    return res.status(409).json({ error: 'Deploy already in progress', alreadyRunning: true, type: running.type, elapsedSeconds: elapsed })
  }

  try {
    // Validate synchronously before accepting
    const { confirmation } = req.body
    const { manifest: publishedManifest } = await loadPublishedManifest(courseCode)
    const uuids = collectManifestUuids(publishedManifest)

    // Register and return 202 immediately
    runningDeploys.set(courseCode, { startedAt: Date.now(), type: 'execute', progress: { phase: 'deploying', deployed: 0, total: uuids.length } })
    res.status(202).json({ accepted: true, type: 'execute', total: uuids.length })

    // Run deploy + verify in background
    ;(async () => {
      try {
        const result = await s3DeployService.deployToProduction(uuids, {
          confirmOverwrite: confirmation,
          onProgress: (deployed, total) => {
            io.emit('audioDeploy:progress', { courseCode, deployed, total })
            const entry = runningDeploys.get(courseCode)
            if (entry) entry.progress = { phase: 'deploying', deployed, total }
          }
        })

        // Post-deployment verification (full manifest)
        logger.info(`[DEPLOY execute] Post-deployment verification for ${courseCode}`)
        const entry = runningDeploys.get(courseCode)
        if (entry) entry.progress = { phase: 'verifying', deployed: result.deployed, total: uuids.length }

        const verificationResult = await s3DeployService.verifyProductionDurations(
          uuids, publishedManifest, buildVerifyProgressCallback(io, courseCode, uuids.length, runningDeploys)
        )

        const verificationPassed = (
          verificationResult.missing === 0 &&
          verificationResult.durationMismatched === 0 &&
          verificationResult.durationErrors === 0
        )

        // Save to state — only mark deployed if verification passed
        if (supabaseClient.isInitialized()) {
          const supabase = supabaseClient.getClient()
          await supabase
            .from('course_export_states')
            .update({
              audio_deployed: verificationPassed,
              audio_deployed_at: verificationPassed ? new Date().toISOString() : null,
              deploy_plan: verificationResult,
              updated_at: new Date().toISOString()
            })
            .eq('course_code', courseCode)
        }

        const message = buildDeployMessage(result, verificationResult, verificationPassed)
        logger.info(`[DEPLOY execute] ${courseCode}: ${message}`)

        io.emit('audioDeploy:completed', {
          courseCode,
          success: verificationPassed,
          deployed: result.deployed,
          failed: result.failed,
          failedUuids: result.failedUuids || [],
          verification: verificationResult,
          verificationPassed,
          message
        })
      } catch (error) {
        logger.error(`Deploy error for ${courseCode}:`, error)
        io.emit('audioDeploy:error', { courseCode, error: error.message })
      } finally {
        runningDeploys.delete(courseCode)
      }
    })()
  } catch (error) {
    // Validation failed before accepting — return error synchronously
    logger.error(`Deploy validation error for ${courseCode}:`, error)
    runningDeploys.delete(courseCode)
    res.status(500).json({ error: error.message })
  }
})

// POST /api/production/:courseCode/deploy-audio/new-only
// Deploy ONLY new files (accepts newUuids from frontend plan)
// Non-blocking: returns 202 immediately, runs deploy in background, emits completion via WebSocket
app.post('/api/production/:courseCode/deploy-audio/new-only', async (req, res) => {
  const { courseCode } = req.params

  // Dedup guard
  const running = runningDeploys.get(courseCode)
  if (running) {
    const elapsed = Math.round((Date.now() - running.startedAt) / 1000)
    logger.info(`[DEPLOY] Already running for ${courseCode} (${elapsed}s, type: ${running.type})`)
    return res.status(409).json({ error: 'Deploy already in progress', alreadyRunning: true, type: running.type, elapsedSeconds: elapsed })
  }

  const { newUuids = [] } = req.body

  if (newUuids.length === 0) {
    return res.json({
      success: true, message: 'No new files to deploy', deployed: 0, failed: 0,
      verification: null, verificationPassed: true
    })
  }

  // Register and return 202 immediately
  runningDeploys.set(courseCode, { startedAt: Date.now(), type: 'new-only', progress: { phase: 'deploying', deployed: 0, total: newUuids.length } })
  res.status(202).json({ accepted: true, type: 'new-only', total: newUuids.length })

  // Run deploy + verify in background
  ;(async () => {
    try {
      logger.info(`[DEPLOY new-only] Deploying ${newUuids.length} new files for ${courseCode}`)

      const result = await s3DeployService.deployToProduction(newUuids, {
        confirmOverwrite: true,
        onProgress: (deployed, total) => {
          io.emit('audioDeploy:progress', { courseCode, deployed, total: newUuids.length })
          const entry = runningDeploys.get(courseCode)
          if (entry) entry.progress = { phase: 'deploying', deployed, total: newUuids.length }
        }
      })

      // Post-deployment verification (full manifest — verify ALL production audio)
      logger.info(`[DEPLOY new-only] Post-deployment verification for ${courseCode}`)
      const { manifest: publishedManifest } = await loadPublishedManifest(courseCode)
      const allUuids = collectManifestUuids(publishedManifest)

      const entry = runningDeploys.get(courseCode)
      if (entry) entry.progress = { phase: 'verifying', deployed: result.deployed, total: allUuids.length }

      const verificationResult = await s3DeployService.verifyProductionDurations(
        allUuids, publishedManifest, buildVerifyProgressCallback(io, courseCode, allUuids.length, runningDeploys)
      )

      const verificationPassed = (
        verificationResult.missing === 0 &&
        verificationResult.durationMismatched === 0 &&
        verificationResult.durationErrors === 0
      )

      // Save to state — only mark deployed if verification passed
      if (supabaseClient.isInitialized()) {
        const supabase = supabaseClient.getClient()
        await supabase
          .from('course_export_states')
          .update({
            audio_deployed: verificationPassed,
            audio_deployed_at: verificationPassed ? new Date().toISOString() : null,
            updated_at: new Date().toISOString()
          })
          .eq('course_code', courseCode)
      }

      const message = buildDeployMessage(result, verificationResult, verificationPassed)
      logger.info(`[DEPLOY new-only] ${courseCode}: ${message}`)

      io.emit('audioDeploy:completed', {
        courseCode,
        success: verificationPassed,
        deployed: result.deployed,
        failed: result.failed,
        failedUuids: result.failedUuids || [],
        verification: verificationResult,
        verificationPassed,
        message
      })
    } catch (error) {
      logger.error(`Deploy new-only error for ${courseCode}:`, error)
      io.emit('audioDeploy:error', { courseCode, error: error.message })
    } finally {
      runningDeploys.delete(courseCode)
    }
  })()
})

// POST /api/production/:courseCode/deploy-audio/new-and-mismatched
// Deploy new files AND mismatched overwrites (skip identical overwrites)
// Non-blocking: returns 202 immediately, runs deploy in background, emits completion via WebSocket
app.post('/api/production/:courseCode/deploy-audio/new-and-mismatched', async (req, res) => {
  const { courseCode } = req.params

  // Dedup guard
  const running = runningDeploys.get(courseCode)
  if (running) {
    const elapsed = Math.round((Date.now() - running.startedAt) / 1000)
    logger.info(`[DEPLOY] Already running for ${courseCode} (${elapsed}s, type: ${running.type})`)
    return res.status(409).json({ error: 'Deploy already in progress', alreadyRunning: true, type: running.type, elapsedSeconds: elapsed })
  }

  const { newUuids = [], mismatchedUuids = [] } = req.body
  const uuidsToDeploy = [...newUuids, ...mismatchedUuids]

  if (uuidsToDeploy.length === 0) {
    return res.json({
      success: true, message: 'No UUIDs provided to deploy', deployed: 0, failed: 0,
      verification: null, verificationPassed: true
    })
  }

  // Register and return 202 immediately
  runningDeploys.set(courseCode, { startedAt: Date.now(), type: 'new-and-mismatched', progress: { phase: 'deploying', deployed: 0, total: uuidsToDeploy.length } })
  res.status(202).json({ accepted: true, type: 'new-and-mismatched', total: uuidsToDeploy.length })

  // Run deploy + verify in background
  ;(async () => {
    try {
      logger.info(`[DEPLOY new+mismatched] Deploying ${newUuids.length} new + ${mismatchedUuids.length} mismatched files for ${courseCode}`)

      const result = await s3DeployService.deployToProduction(uuidsToDeploy, {
        confirmOverwrite: true,
        onProgress: (deployed, total) => {
          io.emit('audioDeploy:progress', { courseCode, deployed, total })
          const entry = runningDeploys.get(courseCode)
          if (entry) entry.progress = { phase: 'deploying', deployed, total }
        }
      })

      // Post-deployment verification (full manifest)
      logger.info(`[DEPLOY new+mismatched] Post-deployment verification for ${courseCode}`)
      const { manifest: publishedManifest } = await loadPublishedManifest(courseCode)
      const allUuids = collectManifestUuids(publishedManifest)

      const entry = runningDeploys.get(courseCode)
      if (entry) entry.progress = { phase: 'verifying', deployed: result.deployed, total: allUuids.length }

      const verificationResult = await s3DeployService.verifyProductionDurations(
        allUuids, publishedManifest, buildVerifyProgressCallback(io, courseCode, allUuids.length, runningDeploys)
      )

      const verificationPassed = (
        verificationResult.missing === 0 &&
        verificationResult.durationMismatched === 0 &&
        verificationResult.durationErrors === 0
      )

      // Save to state — only mark deployed if verification passed
      if (supabaseClient.isInitialized()) {
        const supabase = supabaseClient.getClient()
        await supabase
          .from('course_export_states')
          .update({
            audio_deployed: verificationPassed,
            audio_deployed_at: verificationPassed ? new Date().toISOString() : null,
            updated_at: new Date().toISOString()
          })
          .eq('course_code', courseCode)
      }

      const message = buildDeployMessage(result, verificationResult, verificationPassed)
      logger.info(`[DEPLOY new+mismatched] ${courseCode}: ${message}`)

      io.emit('audioDeploy:completed', {
        courseCode,
        success: verificationPassed,
        deployed: result.deployed,
        failed: result.failed,
        failedUuids: result.failedUuids || [],
        verification: verificationResult,
        verificationPassed,
        message
      })
    } catch (error) {
      logger.error(`Deploy new-and-mismatched error for ${courseCode}:`, error)
      io.emit('audioDeploy:error', { courseCode, error: error.message })
    } finally {
      runningDeploys.delete(courseCode)
    }
  })()
})

// GET /api/production/:courseCode/deploy-audio/status
// Lightweight status check for running deploys (reads from in-memory Map)
app.get('/api/production/:courseCode/deploy-audio/status', (req, res) => {
  const { courseCode } = req.params
  const running = runningDeploys.get(courseCode)
  if (!running) return res.json({ running: false })
  res.json({
    running: true,
    type: running.type,
    elapsedSeconds: Math.round((Date.now() - running.startedAt) / 1000),
    progress: running.progress || {}
  })
})

// GET /api/production/audio/:uuid/download/:bucket
// Proxy download audio file from stage or production bucket (avoids CORS issues)
app.get('/api/production/audio/:uuid/download/:bucket', async (req, res) => {
  try {
    const { uuid, bucket } = req.params
    const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3')

    const STAGE_BUCKET = 'ssi-audio-stage'
    const PROD_BUCKET = 'ssiborg-assets'
    const REGION = process.env.S3_REGION || 'eu-west-1'

    // Validate bucket parameter
    let targetBucket
    let filename
    if (bucket === 'stage') {
      targetBucket = STAGE_BUCKET
      filename = `${uuid}_stage.mp3`
    } else if (bucket === 'production' || bucket === 'prod') {
      targetBucket = PROD_BUCKET
      filename = `${uuid}_production.mp3`
    } else {
      return res.status(400).json({ error: 'Invalid bucket. Use "stage" or "production".' })
    }

    const s3Client = new S3Client({ region: REGION })
    const command = new GetObjectCommand({
      Bucket: targetBucket,
      Key: `mastered/${uuid}.mp3`
    })

    const response = await s3Client.send(command)

    // Set headers for download
    res.setHeader('Content-Type', 'audio/mpeg')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    if (response.ContentLength) {
      res.setHeader('Content-Length', response.ContentLength)
    }

    // Stream the file to the response
    response.Body.pipe(res)
  } catch (error) {
    logger.error(`Error downloading audio ${req.params.uuid} from ${req.params.bucket}:`, error)
    if (error.name === 'NoSuchKey') {
      res.status(404).json({ error: 'Audio file not found' })
    } else {
      res.status(500).json({ error: error.message })
    }
  }
})

// POST /api/production/:courseCode/verify-production-durations
// Step 4: Verify production audio durations WITHOUT deploying
app.post('/api/production/:courseCode/verify-production-durations', async (req, res) => {
  try {
    const { courseCode } = req.params

    const { manifest: publishedManifest } = await loadPublishedManifest(courseCode)
    const uuids = collectManifestUuids(publishedManifest)

    const verificationResult = await s3DeployService.verifyProductionDurations(
      uuids, publishedManifest, buildVerifyProgressCallback(io, courseCode, uuids.length)
    )

    // Save to state (database-first)
    if (supabaseClient.isInitialized()) {
      const supabase = supabaseClient.getClient()
      await supabase
        .from('course_export_states')
        .update({
          deploy_plan: verificationResult,
          updated_at: new Date().toISOString()
        })
        .eq('course_code', courseCode)
    }

    res.json(verificationResult)
  } catch (error) {
    serverError(res, `Verify production error for ${courseCode}:`, error)
  }
})

// POST /api/production/:courseCode/deploy-audio/missing-only
// Deploy ONLY missing files (safe deployment after verification)
// Non-blocking: returns 202 immediately, runs deploy in background
app.post('/api/production/:courseCode/deploy-audio/missing-only', async (req, res) => {
  const { courseCode } = req.params

  // Dedup guard
  const running = runningDeploys.get(courseCode)
  if (running) {
    const elapsed = Math.round((Date.now() - running.startedAt) / 1000)
    return res.status(409).json({ error: 'Deploy already in progress', alreadyRunning: true, type: running.type, elapsedSeconds: elapsed })
  }

  try {
    const { manifest: publishedManifest } = await loadPublishedManifest(courseCode)
    const uuids = collectManifestUuids(publishedManifest)

    // First verify production to get missing files (sync — needed to know total)
    const verification = await s3DeployService.verifyProductionDurations(
      uuids, publishedManifest, buildVerifyProgressCallback(io, courseCode, uuids.length)
    )

    const missingUuids = verification.missingUuids || []

    if (missingUuids.length === 0) {
      return res.json({
        success: true, message: 'No missing files to deploy', deployed: 0, failed: 0,
        verification: null, verificationPassed: true
      })
    }

    // Register and return 202 immediately
    runningDeploys.set(courseCode, { startedAt: Date.now(), type: 'missing-only', progress: { phase: 'deploying', deployed: 0, total: missingUuids.length } })
    res.status(202).json({ accepted: true, type: 'missing-only', total: missingUuids.length })

    // Run deploy in background
    ;(async () => {
      try {
        const result = await s3DeployService.deployToProduction(missingUuids, {
          confirmOverwrite: false,
          onProgress: (deployed, total) => {
            io.emit('audioDeploy:progress', { courseCode, deployed, total: missingUuids.length })
            const entry = runningDeploys.get(courseCode)
            if (entry) entry.progress = { phase: 'deploying', deployed, total: missingUuids.length }
          }
        })

        // Post-deploy re-verification
        logger.info(`[DEPLOY missing-only] Post-deployment verification for ${courseCode}`)
        const entry = runningDeploys.get(courseCode)
        if (entry) entry.progress = { phase: 'verifying', deployed: result.deployed, total: uuids.length }

        const verificationResult = await s3DeployService.verifyProductionDurations(
          uuids, publishedManifest, buildVerifyProgressCallback(io, courseCode, uuids.length, runningDeploys)
        )

        const verificationPassed = (
          verificationResult.missing === 0 &&
          verificationResult.durationMismatched === 0 &&
          verificationResult.durationErrors === 0
        )

        if (supabaseClient.isInitialized()) {
          const supabase = supabaseClient.getClient()
          await supabase
            .from('course_export_states')
            .update({
              audio_deployed: verificationPassed,
              audio_deployed_at: verificationPassed ? new Date().toISOString() : null,
              deploy_plan: verificationResult,
              updated_at: new Date().toISOString()
            })
            .eq('course_code', courseCode)
        }

        const message = buildDeployMessage(result, verificationResult, verificationPassed)
        logger.info(`[DEPLOY missing-only] ${courseCode}: ${message}`)

        io.emit('audioDeploy:completed', {
          courseCode,
          success: verificationPassed,
          deployed: result.deployed,
          failed: result.failed,
          failedUuids: result.failedUuids || [],
          verification: verificationResult,
          verificationPassed,
          message
        })
      } catch (error) {
        logger.error(`Deploy missing-only error for ${courseCode}:`, error)
        io.emit('audioDeploy:error', { courseCode, error: error.message })
      } finally {
        runningDeploys.delete(courseCode)
      }
    })()
  } catch (error) {
    logger.error(`Deploy missing-only validation error for ${courseCode}:`, error)
    runningDeploys.delete(courseCode)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// GENDER PREP ROUTES
// =============================================================================

const genderHaikuService = require('./gender-haiku-service.cjs')
const genderPrepDetector = require('./gender-prep-detector.cjs')
const voiceGenderMap = require('./voice-gender-map.cjs')

function safeParseJson(s) { try { return JSON.parse(s) } catch { return null } }

// POST /api/production/:courseCode/gender-prep/check
// Run a Haiku check on this course's actual phrases to determine whether
// gender prep is needed. Persists the result to courses.needs_gender_prep.
// Skips if a human has set the determination, unless ?force=true.
app.post('/api/production/:courseCode/gender-prep/check', async (req, res) => {
  try {
    const { courseCode } = req.params
    const force = req.query.force === 'true' || req.body?.force === true
    const result = await genderPrepDetector.detectNeedsGenderPrep(courseCode, { force })
    res.json(result)
  } catch (e) {
    logger.error('Error in gender-prep/check:', e)
    res.status(500).json({ error: e.message })
  }
})

// POST /api/production/:courseCode/gender-prep/override
// Manually set needs_gender_prep for a course (audit-trail marked `set_by: human`).
// Body: { value: true | false | null, reason?: string }
// Subsequent auto-detector runs won't overwrite this unless called with force=true.
app.post('/api/production/:courseCode/gender-prep/override', async (req, res) => {
  try {
    const { courseCode } = req.params
    const { value, reason } = req.body || {}
    if (value !== true && value !== false && value !== null) {
      return res.status(400).json({ error: 'Body must include value: true | false | null' })
    }
    const result = await genderPrepDetector.setManualOverride(courseCode, value, reason)
    res.json(result)
  } catch (e) {
    logger.error('Error in gender-prep/override:', e)
    res.status(500).json({ error: e.message })
  }
})

// GET /api/production/:courseCode/gender-prep/status
// Check gender expansion status for a course
app.get('/api/production/:courseCode/gender-prep/status', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }
    const supabase = supabaseClient.getClient()

    // Get course target language + per-course override (if migration applied)
    let course
    let { data: courseData, error: courseErr } = await supabase
      .from('courses')
      .select('target_lang, needs_gender_prep, gender_prep_check_notes, gender_prep_checked_at')
      .eq('course_code', courseCode)
      .single()
    if (courseErr) {
      // If migration not applied, retry without the new fields
      if (/column .* does not exist|Could not find the/.test(courseErr.message || '')) {
        const fb = await supabase.from('courses').select('target_lang').eq('course_code', courseCode).single()
        if (!fb.data) return res.status(404).json({ error: 'Course not found' })
        course = { ...fb.data, needs_gender_prep: null, gender_prep_check_notes: null, gender_prep_checked_at: null }
      } else {
        return res.status(404).json({ error: 'Course not found' })
      }
    } else {
      course = courseData
    }

    // Per-course flag wins; null falls back to hardcoded language list
    const isGendered = course.needs_gender_prep === true ||
      (course.needs_gender_prep === null && genderHaikuService.GENDERED_LANGUAGES.includes(course.target_lang))

    if (!isGendered) {
      return res.json({
        isGendered: false, processed: false, totalExpansions: 0, processedAt: null,
        autoChecked: course.gender_prep_checked_at || null,
        checkNotes: course.gender_prep_check_notes ? safeParseJson(course.gender_prep_check_notes) : null
      })
    }

    // Count existing expansions
    const { count, error: countErr } = await supabase
      .from('course_gender_expansions')
      .select('id', { count: 'exact', head: true })
      .eq('course_code', courseCode)

    // Get most recent processed_at
    const { data: latest } = await supabase
      .from('course_gender_expansions')
      .select('processed_at')
      .eq('course_code', courseCode)
      .order('processed_at', { ascending: false })
      .limit(1)

    const totalExpansions = count || 0
    const processedAt = latest?.[0]?.processed_at || null

    res.json({
      isGendered: true,
      processed: totalExpansions > 0,
      totalExpansions,
      processedAt
    })
  } catch (error) {
    logger.error('Error fetching gender-prep status:', error)
    res.status(500).json({ error: error.message })
  }
})

// POST /api/production/:courseCode/gender-prep/start
// Spawn a single coordinator in one iTerm window that runs parallel Haiku --print calls
app.post('/api/production/:courseCode/gender-prep/start', async (req, res) => {
  if (!await requireDashboardUser(req, res)) return
  try {
    const { courseCode } = req.params
    const { spawn: spawnProc } = require('child_process')

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }
    const supabase = supabaseClient.getClient()

    // Verify course exists and is gendered. voice_config is needed for the
    // voice-gender gate (no female target voice → prep is pointless).
    let { data: course, error: courseErr } = await supabase
      .from('courses')
      .select('target_lang, display_name, needs_gender_prep, voice_config')
      .eq('course_code', courseCode)
      .single()

    if (courseErr) {
      // Migration not applied yet — retry without the new column
      if (/column .* does not exist/.test(courseErr.message || '')) {
        const fb = await supabase.from('courses').select('target_lang, display_name, voice_config').eq('course_code', courseCode).single()
        course = fb.data ? { ...fb.data, needs_gender_prep: null } : null
      }
    }
    if (!course) return res.status(404).json({ error: 'Course not found' })

    // Allow if either the per-course flag is true OR (flag is null AND language in fallback list)
    const inFallback = genderHaikuService.GENDERED_LANGUAGES.includes(course.target_lang)
    const courseFlag = course.needs_gender_prep
    if (courseFlag === false || (courseFlag === null && !inFallback)) {
      return res.status(400).json({ error: `Course ${courseCode} (${course.target_lang}) is not flagged as needing gender prep` })
    }

    // Voice-config gate: skip if both target voices are confirmed male — the
    // masculine canonical text is the only thing that will ever speak, so the
    // pipeline would produce dead-weight variants. Unknown voices fall through
    // (run prep) to stay safe.
    const hasFem = voiceGenderMap.anyTargetVoiceFemale(course.voice_config)
    if (hasFem === false) {
      const g = voiceGenderMap.getCourseVoiceGenders(course.voice_config)
      return res.status(400).json({
        error: `Course ${courseCode} has no female target voice — gender prep would produce unused variants.`,
        target1: g.voiceIds.target1, target1_gender: g.target1,
        target2: g.voiceIds.target2, target2_gender: g.target2,
        hint: 'If this is wrong (e.g. the voice gender is misidentified), set the voice_id in voice_config or use /gender-prep/override to force a manual decision.',
      })
    }

    // Check for already-running gender-prep job (with staleness auto-cleanup)
    const { data: existingJob } = await supabase
      .from('build_jobs')
      .select('id, status, started_at, last_heartbeat')
      .eq('course_code', courseCode)
      .eq('pass', 'gender-prep')
      .in('status', ['running', 'pending'])
      .limit(1)

    if (existingJob && existingJob.length > 0) {
      const job = existingJob[0]
      const lastActivity = job.last_heartbeat || job.started_at
      const staleMins = (Date.now() - new Date(lastActivity).getTime()) / 60000

      // Auto-fail jobs with no heartbeat for 10+ minutes
      if (staleMins > 10) {
        logger.warn(`[GENDER-PREP] Auto-failing stale job ${job.id} (no heartbeat for ${Math.round(staleMins)} min)`)
        await supabase.from('build_jobs')
          .update({ status: 'failed', error_message: `Stale: no heartbeat for ${Math.round(staleMins)} minutes`, completed_at: new Date().toISOString() })
          .eq('id', job.id)
      } else {
        return res.status(409).json({ error: 'Gender prep already running', job_id: job.id })
      }
    }

    // Quick count of texts (coordinator does the actual querying)
    const { count: phraseCount } = await supabase.from('course_practice_phrases').select('*', { count: 'exact', head: true }).eq('course_code', courseCode)
    const { count: legoCount } = await supabase.from('course_legos').select('*', { count: 'exact', head: true }).eq('course_code', courseCode)
    const { count: seedCount } = await supabase.from('course_seeds').select('*', { count: 'exact', head: true }).eq('course_code', courseCode)
    const estimatedTexts = (phraseCount || 0) + (legoCount || 0) + (seedCount || 0)

    // Insert build_jobs row as 'pending' — coordinator sets 'running' on actual startup
    const { data: jobRow, error: jobErr } = await supabase
      .from('build_jobs')
      .insert({
        course_code: courseCode,
        pass: 'gender-prep',
        status: 'pending',
        total_seeds: estimatedTexts,
        started_at: new Date().toISOString()
      })
      .select('id')
      .single()

    if (jobErr) {
      logger.error('[GENDER-PREP] Failed to create build_jobs row:', jobErr.message)
      return res.status(500).json({ error: 'Failed to create job record' })
    }

    const jobId = jobRow.id

    // Spawn coordinator in a terminal window (iTerm preferred, Terminal.app fallback)
    const projectDir = path.resolve(__dirname, '..')
    const coordinatorPath = path.resolve(__dirname, 'gender-prep-coordinator.cjs')
    const cmd = `cd "${projectDir}" && node "${coordinatorPath}" ${courseCode} --concurrency 5 --batch-size 200 --job-id ${jobId}`
    const escapedCmd = cmd.replace(/"/g, '\\"')

    function spawnInTerminalApp() {
      const termScript = `tell application "Terminal"
  activate
  do script "${escapedCmd}"
end tell`
      const termAgent = spawnProc('osascript', ['-e', termScript], { stdio: 'pipe', detached: true })
      termAgent.unref()
      termAgent.on('error', async (e) => {
        logger.error(`[GENDER-PREP] Terminal.app spawn failed: ${e.message}`)
        await supabase.from('build_jobs').update({ status: 'failed', error_message: `Terminal spawn failed: ${e.message}`, completed_at: new Date().toISOString() }).eq('id', jobId)
      })
      termAgent.on('exit', async (code) => {
        if (code !== 0) {
          logger.error(`[GENDER-PREP] Terminal.app osascript exit code ${code}`)
          await supabase.from('build_jobs').update({ status: 'failed', error_message: `Terminal spawn exited with code ${code}`, completed_at: new Date().toISOString() }).eq('id', jobId)
        } else {
          logger.info(`[GENDER-PREP] Coordinator launched in Terminal.app for ${courseCode}`)
        }
      })
    }

    const itermScript = `tell application "iTerm"
  activate
  set newWindow to (create window with default profile)
  tell current session of newWindow
    set name to "Gender Prep: ${courseCode}"
    write text "${escapedCmd}"
  end tell
end tell`

    const agent = spawnProc('osascript', ['-e', itermScript], { stdio: 'pipe', detached: true })
    agent.unref()
    agent.on('error', async (e) => {
      logger.warn(`[GENDER-PREP] iTerm not available (${e.message}), falling back to Terminal.app`)
      spawnInTerminalApp()
    })
    agent.on('exit', async (code) => {
      if (code !== 0) {
        logger.warn(`[GENDER-PREP] iTerm failed (exit ${code}), falling back to Terminal.app`)
        spawnInTerminalApp()
      } else {
        logger.info(`[GENDER-PREP] Coordinator launched in iTerm for ${courseCode}`)
      }
    })

    const BATCH_SIZE = 200
    const estimatedBatches = Math.ceil(estimatedTexts / BATCH_SIZE)

    await supabase.from('orchestrator_messages').insert({
      course_code: courseCode,
      direction: 'agent_to_human',
      message: `Gender prep spawned — processing ${estimatedTexts} texts across ${estimatedBatches} batches`,
      status: 'pending',
      metadata: { action: 'gender_prep_spawned' }
    })

    res.json({
      ok: true,
      spawned: true,
      course_code: courseCode,
      language: course.target_lang,
      totalTexts: estimatedTexts,
      agents: 1,
      batches: estimatedBatches,
      concurrency: 5,
      batchSize: BATCH_SIZE,
      message: `Coordinator spawned in 1 iTerm window (${estimatedTexts} texts, ${estimatedBatches} batches, concurrency 5)`
    })
  } catch (error) {
    logger.error('Error spawning gender-prep coordinator:', error)
    res.status(500).json({ error: error.message })
  }
})

// generateGenderPrepBrief removed — brief generation now lives in gender-prep-coordinator.cjs

// GET /api/production/:courseCode/gender-expansions?text=<exact>  |  ?contains=<substring>   [&side=target|known]
// READ-ONLY. The course_gender_expansions row(s) for a text, WITH their ids — the key the edit ops gender.update /
// gender.delete need (services/shared/course-edit-ops.cjs). Before this (cs #507, 30 Nov; #473·AM's gap) nothing
// exposed a row or its id, so a wrong female reading could be seen only through the render route's dryRun echo.
// `text` is the exact key the render route reads (course, original_text, text_side). `contains` is a case-insensitive
// substring search for census work, capped at 200 rows so one call never sweeps a course.
app.get('/api/production/:courseCode/gender-expansions', async (req, res) => {
  try {
    const { courseCode } = req.params
    const text = typeof req.query.text === 'string' ? req.query.text : null
    const contains = typeof req.query.contains === 'string' ? req.query.contains.trim() : null
    const side = typeof req.query.side === 'string' ? req.query.side : 'target'
    if (!text && !contains) return res.status(400).json({ error: 'give ?text=<exact original_text> or ?contains=<substring>' })
    if (contains && contains.length < 3) return res.status(400).json({ error: 'contains needs at least 3 characters' })
    if (!['target', 'known'].includes(side)) return res.status(400).json({ error: "side is 'target' or 'known'" })
    if (!supabaseClient.isInitialized()) return res.status(503).json({ error: 'Supabase not initialized' })
    const supabase = supabaseClient.getClient()
    let q = supabase.from('course_gender_expansions')
      .select('id, course_code, original_text, language, expanded_f, expanded_m, text_side, processed_at')
      .eq('course_code', courseCode).eq('text_side', side)
    q = text ? q.eq('original_text', text) : q.ilike('original_text', `%${contains.replace(/[%_\\]/g, (c) => '\\' + c)}%`)
    const { data, error } = await q.order('original_text').limit(200)
    if (error) return res.status(500).json({ error: error.message })
    res.json({ courseCode, side, query: text ? { text } : { contains }, count: data.length, capped: data.length === 200, rows: data })
  } catch (error) {
    logger.error('Error reading gender expansions:', error)
    res.status(500).json({ error: error.message })
  }
})

// GET /api/production/:courseCode/gender-prep/flag-count
// Count audio flags with reason 'gender-expansion-regen'
app.get('/api/production/:courseCode/gender-prep/flag-count', async (req, res) => {
  try {
    const { courseCode } = req.params

    if (!supabaseClient.isInitialized()) {
      return res.status(503).json({ error: 'Supabase not initialized' })
    }
    const supabase = supabaseClient.getClient()

    // Get flags with audio details for role breakdown
    const { data: flags, error } = await supabase
      .from('audio_flags')
      .select('audio_uuid')
      .eq('course_code', courseCode)
      .eq('reason', 'gender-expansion-regen')

    if (error) throw error

    const flaggedCount = flags?.length || 0

    // Get role breakdown if there are flags
    let roleBreakdown = { target1: 0, target2: 0 }
    if (flaggedCount > 0) {
      const uuids = flags.map(f => f.audio_uuid)
      // Query audio to get roles (in batches of 500)
      for (let i = 0; i < uuids.length; i += 500) {
        const batch = uuids.slice(i, i + 500)
        const { data: audioRows } = await supabase
          .from('course_audio')
          .select('id, role')
          .in('id', batch)
        if (audioRows) {
          for (const row of audioRows) {
            if (row.role === 'target1') roleBreakdown.target1++
            else if (row.role === 'target2') roleBreakdown.target2++
          }
        }
      }
    }

    res.json({
      flagged: flaggedCount,
      role_breakdown: roleBreakdown
    })
  } catch (error) {
    logger.error('Error fetching gender-prep flag count:', error)
    res.status(500).json({ error: error.message })
  }
})

// =============================================================================
// CHECKPOINT PROXY ROUTES (to Course Builder API)
// =============================================================================

const COURSE_BUILDER_API_URL = process.env.COURSE_BUILDER_API_URL || 'http://localhost:3471'

// Proxy /api/checkpoint/* to Course Builder API
app.use('/api/checkpoint', async (req, res) => {
  const targetUrl = `${COURSE_BUILDER_API_URL}/api/checkpoint${req.url}`
  logger.info(`[Checkpoint Proxy] ${req.method} ${targetUrl}`)

  try {
    const response = await axios({
      method: req.method,
      url: targetUrl,
      data: req.body,
      headers: {
        'Content-Type': 'application/json'
      },
      timeout: 30000
    })

    res.status(response.status).json(response.data)
  } catch (error) {
    if (error.code === 'ECONNREFUSED') {
      return res.status(503).json({
        error: 'Course Builder API not running',
        message: 'Start with: pm2 start services/course-builder-api.cjs --name course-builder'
      })
    }

    const status = error.response?.status || 500
    const data = error.response?.data || { error: error.message }
    res.status(status).json(data)
  }
})

// ─── Admin: iTerm2 Agent Management ─────────────────────────────────

const { execFile, spawn } = require('child_process')
const { promisify } = require('util')
const execFileAsync = promisify(execFile)

// Run `pm2 save` only when every managed process is online and has been up
// long enough to not be mid-flap. Polls pm2 jlist until healthy or timeout.
// Reason this exists: a naive `pm2 restart X && pm2 save` can capture a
// 'launching' or 'errored' state into ~/.pm2/dump.pm2, and the next reboot
// will resurrect that broken state — services come up "stopped" and the
// machine is unreachable until someone SSHs in.
async function pm2SaveIfHealthy({ waitMs = 10000, minUptimeMs = 5000 } = {}) {
  const deadline = Date.now() + waitMs
  let lastUnhealthy = []
  while (Date.now() < deadline) {
    try {
      const { stdout } = await execFileAsync('bash', ['-c', 'pm2 jlist'])
      const procs = JSON.parse(stdout || '[]')
      if (procs.length === 0) {
        return { saved: false, reason: 'no pm2 processes' }
      }
      const now = Date.now()
      const unhealthy = procs.filter(p => {
        const status = p.pm2_env?.status
        const uptime = p.pm2_env?.pm_uptime ? now - p.pm2_env.pm_uptime : 0
        return status !== 'online' || uptime < minUptimeMs
      }).map(p => ({
        name: p.name,
        status: p.pm2_env?.status || '?',
        uptime_ms: p.pm2_env?.pm_uptime ? now - p.pm2_env.pm_uptime : 0
      }))
      if (unhealthy.length === 0) {
        await execFileAsync('bash', ['-c', 'pm2 save'])
        return { saved: true, reason: 'all online' }
      }
      lastUnhealthy = unhealthy
    } catch (e) {
      lastUnhealthy = [{ name: 'pm2 jlist failed', status: e.message }]
    }
    await new Promise(r => setTimeout(r, 500))
  }
  logger.warn('[pm2SaveIfHealthy] save skipped, unhealthy:',
    lastUnhealthy.map(u => `${u.name}=${u.status}`).join(', '))
  return { saved: false, reason: 'unhealthy after timeout', unhealthy: lastUnhealthy }
}

// GET /api/admin/agents — list all iTerm2 sessions with their status
app.get('/api/admin/agents', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  try {
    const { stdout } = await execFileAsync('osascript', ['-e', `
      tell application "iTerm"
        set output to ""
        set winIdx to 0
        repeat with w in windows
          set winIdx to winIdx + 1
          set tabIdx to 0
          repeat with t in tabs of w
            set tabIdx to tabIdx + 1
            repeat with s in sessions of t
              set sName to name of s
              set isAt to (is at shell prompt of s)
              set sTty to tty of s
              set output to output & winIdx & "," & tabIdx & "," & sTty & "," & isAt & "," & sName & linefeed
            end repeat
          end repeat
        end repeat
        return output
      end tell
    `])

    const sessions = stdout.trim().split('\n').filter(Boolean).map(line => {
      const [winIdx, tabIdx, tty, atPrompt, ...nameParts] = line.split(',')
      return {
        window: parseInt(winIdx),
        tab: parseInt(tabIdx),
        tty: tty.trim(),
        atPrompt: atPrompt.trim() === 'true',
        name: nameParts.join(',').trim()
      }
    })

    res.json({ ok: true, sessions, total: sessions.length, idle: sessions.filter(s => s.atPrompt).length })
  } catch (error) {
    logger.error('[Admin] Error listing agents:', error.message)
    res.status(500).json({ error: error.message })
  }
})

// POST /api/admin/agents/kill — kill specific sessions by PID, or all idle ones
// Body: { pids: [123, 456] } or { idle: true } to kill all at-prompt sessions
app.post('/api/admin/agents/kill', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  try {
    const { pids, idle } = req.body || {}

    if (idle) {
      // Kill all sessions that are at shell prompt (completed agents)
      const { stdout } = await execFileAsync('osascript', ['-e', `
        tell application "iTerm"
          set killed to 0
          repeat with w in windows
            repeat with t in tabs of w
              repeat with s in sessions of t
                if (is at shell prompt of s) then
                  tell s to close
                  set killed to killed + 1
                end if
              end repeat
            end repeat
          end repeat
          return killed
        end tell
      `])
      const killed = parseInt(stdout.trim()) || 0
      res.json({ ok: true, killed, mode: 'idle' })
    } else if (pids && pids.length > 0) {
      // Kill specific PIDs
      let killed = 0
      for (const pid of pids) {
        try {
          process.kill(pid, 'SIGTERM')
          killed++
        } catch (e) {
          logger.warn(`[Admin] Could not kill PID ${pid}: ${e.message}`)
        }
      }
      res.json({ ok: true, killed, requested: pids.length, mode: 'pids' })
    } else {
      res.status(400).json({ error: 'Provide { pids: [...] } or { idle: true }' })
    }
  } catch (error) {
    logger.error('[Admin] Error killing agents:', error.message)
    res.status(500).json({ error: error.message })
  }
})

// POST /api/admin/agents/kill-all — kill all claude processes then close iTerm windows
app.post('/api/admin/agents/kill-all', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  try {
    // Step 1: Find and kill all claude processes (except our own node process)
    const { stdout: psList } = await execFileAsync('bash', ['-c', 'ps aux | grep "[c]laude" | awk \'{print $2}\''])
    const claudePids = psList.trim().split('\n').filter(Boolean).map(Number)

    let killed = 0
    for (const pid of claudePids) {
      try {
        process.kill(pid, 'SIGTERM')
        killed++
      } catch (e) { /* already dead */ }
    }

    // Step 2: Wait for processes to die, then force-kill iTerm2 app
    setTimeout(async () => {
      try {
        await execFileAsync('bash', ['-c', 'pkill -9 iTerm2 || true'], { timeout: 5000 })
        logger.info('[Admin] iTerm2 force-killed')
      } catch (e) {
        logger.warn('[Admin] iTerm2 force-kill note:', e.message)
      }
    }, 2000)

    res.json({ ok: true, claudeProcessesKilled: killed, pids: claudePids, message: `Killed ${killed} claude processes. iTerm windows closing in 2s.` })
  } catch (error) {
    logger.error('[Admin] Error killing agents:', error.message)
    res.status(500).json({ error: error.message })
  }
})

// GET /api/admin/system — system stats (RAM, CPU, uptime)
const os = require('os')
app.get('/api/admin/system', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const totalMem = os.totalmem()
  const freeMem = os.freemem()
  const usedMem = totalMem - freeMem

  // Get top memory consumers
  let topProcesses = []
  try {
    const { stdout } = await execFileAsync('bash', ['-c', 'ps aux --sort=-%mem 2>/dev/null || ps aux -m 2>/dev/null | head -16'])
    const lines = stdout.trim().split('\n')
    topProcesses = lines.slice(1, 16).map(line => {
      const parts = line.trim().split(/\s+/)
      return { user: parts[0], pid: parts[1], cpu: parts[2] + '%', mem: parts[3] + '%', command: parts.slice(10).join(' ').substring(0, 80) }
    })
  } catch (e) { /* ignore */ }

  res.json({
    ok: true,
    hostname: os.hostname(),
    platform: os.platform(),
    uptime: Math.floor(os.uptime() / 3600) + 'h',
    cpu: { model: os.cpus()[0]?.model, cores: os.cpus().length, load: os.loadavg() },
    memory: {
      total: (totalMem / 1e9).toFixed(1) + ' GB',
      used: (usedMem / 1e9).toFixed(1) + ' GB',
      free: (freeMem / 1e9).toFixed(1) + ' GB',
      percent: ((usedMem / totalMem) * 100).toFixed(1) + '%'
    },
    topProcesses
  })
})

// GET /api/admin/pm2 — pm2 process list with watch status
app.get('/api/admin/pm2', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  try {
    const { stdout } = await execFileAsync('bash', ['-c', 'pm2 jlist'])
    const procs = JSON.parse(stdout)
    res.json({ ok: true, processes: procs.map(p => ({
      name: p.name, pid: p.pid, status: p.pm2_env?.status,
      watch: p.pm2_env?.watch, restarts: p.pm2_env?.restart_time,
      memory: Math.round((p.monit?.memory || 0) / 1e6) + 'MB',
      cpu: (p.monit?.cpu || 0) + '%'
    }))})
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// POST /api/admin/pm2/fix — disable watch on all processes and save
app.post('/api/admin/pm2/fix', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  // Respond immediately — restart happens after, so connection isn't dropped
  res.json({ ok: true, message: 'Disabling pm2 watch and restarting all services in 3s...' })
  setTimeout(async () => {
    try {
      await execFileAsync('bash', ['-c', 'pm2 restart all --watch false'])
      await pm2SaveIfHealthy()
    } catch (e) {
      logger.warn('[Admin] pm2/fix error:', e.message)
    }
  }, 3000)
})

// POST /api/admin/pm2/restart — restart a named pm2 process
// Self-restart (production-api restarting itself) replies first, then restarts
// after a short delay so the browser actually receives the success response
// instead of seeing the connection drop mid-reply.
app.post('/api/admin/pm2/restart', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const name = req.body?.name
  if (!name) return res.status(400).json({ error: 'name required' })
  const selfName = process.env.name || 'production-api'
  if (name === selfName) {
    res.json({ ok: true, name, message: `Self-restart scheduled in 1s` })
    setTimeout(async () => {
      try {
        await execFileAsync('bash', ['-c', `pm2 restart ${name}`])
        await pm2SaveIfHealthy()
      } catch (e) { logger.warn('[Admin] self-restart error:', e.message) }
    }, 1000)
    return
  }
  try {
    const { stdout } = await execFileAsync('bash', ['-c', `pm2 restart ${name}`])
    const save = await pm2SaveIfHealthy()
    res.json({ ok: true, name, output: stdout.trim(), save })
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message })
  }
})

// POST /api/admin/pm2/stop — stop a named pm2 process (e.g. ssi-dashboard dev server)
app.post('/api/admin/pm2/stop', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const name = req.body?.name
  if (!name) return res.status(400).json({ error: 'name required' })
  try {
    const { stdout } = await execFileAsync('bash', ['-c', `pm2 stop ${name}`])
    // Stop is an explicit user action — capture it. But only if no OTHER
    // process is mid-flap, otherwise we'd persist some unrelated bad state.
    const save = await pm2SaveIfHealthy({ waitMs: 3000 })
    res.json({ ok: true, name, output: stdout.trim(), save })
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message })
  }
})

// POST /api/admin/pm2/delete — permanently remove a process from pm2
app.post('/api/admin/pm2/delete', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const name = req.body?.name
  if (!name) return res.status(400).json({ error: 'name required' })
  try {
    const { stdout } = await execFileAsync('bash', ['-c', `pm2 delete ${name}`])
    const save = await pm2SaveIfHealthy({ waitMs: 3000 })
    res.json({ ok: true, name, output: stdout.trim(), save })
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message })
  }
})

// POST /api/admin/setup-remote — one-time remote setup for headless operation
// Saves pm2 process list, checks startup config, adds sudoers NOPASSWD for reboot
app.post('/api/admin/setup-remote', async (req, res) => {
  const secret = req.query.secret || req.headers['x-admin-secret']
  const expected = process.env.ADMIN_SECRET
  if (!expected || secret !== expected) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const results = {}

  // 1. pm2 save (healthy only)
  try {
    const result = await pm2SaveIfHealthy()
    results.pm2_save = { ok: result.saved, ...result }
  } catch (e) {
    results.pm2_save = { ok: false, error: e.message }
  }

  // 2. Check if pm2 startup is already configured (launchd plist exists)
  try {
    const { stdout } = await execFileAsync('bash', ['-c', 'launchctl list | grep pm2 || echo "NOT_FOUND"'])
    results.pm2_startup = { configured: !stdout.includes('NOT_FOUND'), output: stdout.trim() }
  } catch (e) {
    results.pm2_startup = { configured: false, error: e.message }
  }

  // 3. Add sudoers NOPASSWD for reboot (so restart-machine works headless)
  try {
    const user = process.env.USER || 'tomcassidy'
    const sudoersLine = `${user} ALL=(ALL) NOPASSWD: /sbin/reboot`
    const sudoersFile = '/etc/sudoers.d/ssi-reboot'
    await execFileAsync('bash', ['-c', `echo "${sudoersLine}" | sudo tee ${sudoersFile} > /dev/null && sudo chmod 440 ${sudoersFile}`])
    results.sudoers_reboot = { ok: true, file: sudoersFile }
  } catch (e) {
    results.sudoers_reboot = { ok: false, error: e.message }
  }

  // 4. Set SPAWN_MODE=headless in .env (removes all iTerm2/osascript dependencies)
  try {
    const envPath = path.join(__dirname, '..', '.env')
    let envContent = fs.readFileSync(envPath, 'utf8')
    if (envContent.includes('SPAWN_MODE=')) {
      envContent = envContent.replace(/SPAWN_MODE=.*/g, 'SPAWN_MODE=headless')
    } else {
      envContent += '\n# Headless agent spawning — no iTerm2/osascript needed\nSPAWN_MODE=headless\n'
    }
    fs.writeFileSync(envPath, envContent)
    results.spawn_mode = { ok: true, value: 'headless', note: 'Agents now run as background processes — no iTerm2 permissions needed' }
  } catch (e) {
    results.spawn_mode = { ok: false, error: e.message }
  }

  // 5. Check auto-login status
  try {
    const { stdout } = await execFileAsync('bash', ['-c', 'sudo defaults read /Library/Preferences/com.apple.loginwindow autoLoginUser 2>/dev/null || echo "NOT_SET"'])
    results.auto_login = { configured: !stdout.includes('NOT_SET'), current_user: stdout.trim() }
  } catch (e) {
    results.auto_login = { configured: false, note: 'Must be set manually in System Settings → Users & Groups' }
  }

  results.manual_steps_still_needed = [
    !results.auto_login?.configured && 'Auto-login: System Settings → Users & Groups → enable Automatic Login'
  ].filter(Boolean)

  results.note = 'SPAWN_MODE=headless eliminates all iTerm2/Automation permission requirements'

  res.json({ ok: true, ...results })
})

// POST /api/admin/kill-pid — kill a process by PID
app.post('/api/admin/kill-pid', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const pids = Array.isArray(req.body?.pids) ? req.body.pids : [req.body?.pid]
  if (!pids[0]) return res.status(400).json({ error: 'pid or pids required' })
  const results = {}
  for (const pid of pids) {
    try {
      await execFileAsync('kill', ['-9', String(pid)])
      results[pid] = 'killed'
    } catch (e) {
      results[pid] = e.message
    }
  }
  res.json({ ok: true, results })
})

// POST /api/admin/git-pull — stash local changes and pull latest code, then restart services
app.post('/api/admin/git-pull', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const projectDir = path.resolve(__dirname, '..')
  const log = []
  const add = msg => { log.push(msg); logger.log('[git-pull]', msg) }
  try {
    const status = (await execFileAsync('git', ['status', '--porcelain'], { cwd: projectDir })).stdout.trim()
    if (status) {
      add(`Stashing ${status.split('\n').length} local changes...`)
      await execFileAsync('git', ['stash'], { cwd: projectDir })
    }
    const pull = (await execFileAsync('git', ['pull', '--ff-only'], { cwd: projectDir })).stdout.trim()
    add(`git pull: ${pull}`)
    res.json({ ok: true, log })
    // Restart services after responding. Save only after they settle —
    // see pm2SaveIfHealthy comment for why this matters.
    setTimeout(async () => {
      try {
        await execFileAsync('bash', ['-c', 'pm2 restart all --watch false'])
        await pm2SaveIfHealthy()
      } catch (e) { logger.warn('[git-pull] restart error:', e.message) }
    }, 2000)
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message, log })
  }
})

// POST /api/admin/kill-apps — kill non-essential GUI apps to free RAM
// Kills: Google Chrome, iTerm2, Safari, Finder (optional), Xcode, etc.
// macOS-only: on a headless Linux host there are no GUI apps to kill, and
// `killall "Google Chrome"` would just be a no-op the caller can't distinguish
// from success. Refuse honestly instead.
app.post('/api/admin/kill-apps', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  if (require('os').platform() !== 'darwin') {
    return res.status(400).json({
      ok: false,
      error: 'kill-apps is macOS-only — this host has no GUI apps to kill.'
    })
  }
  const targets = req.body?.apps || ['Google Chrome', 'iTerm2']
  const results = {}
  for (const app of targets) {
    try {
      await execFileAsync('killall', [app])
      results[app] = 'killed'
    } catch (e) {
      results[app] = e.stderr?.includes('No matching processes') ? 'not running' : e.message
    }
  }
  res.json({ ok: true, results })
})

// Memory stats that mean what a human expects.
// os.freemem() on macOS only counts truly-free pages — file cache shows as
// "used" even though it's instantly reclaimable, so the raw metric pegs at
// 95-99% on a healthy machine. vm_stat gives us Activity Monitor's numbers:
// wired + active + compressed = real "Memory Used"; the rest is cache.
async function getMemStats() {
  const os = require('os')
  const totalBytes = os.totalmem()

  if (os.platform() === 'darwin') {
    try {
      const { stdout } = await execFileAsync('vm_stat')
      const pageSizeMatch = stdout.match(/page size of (\d+) bytes/)
      const pageSize = pageSizeMatch ? parseInt(pageSizeMatch[1], 10) : 16384
      const grab = (label) => {
        const m = stdout.match(new RegExp(`^${label}:\\s+(\\d+)\\.?\\s*$`, 'm'))
        return m ? parseInt(m[1], 10) : 0
      }
      const wired       = grab('Pages wired down')
      const active      = grab('Pages active')
      const compressor  = grab('Pages occupied by compressor')
      const usedBytes   = Math.min(totalBytes, (wired + active + compressor) * pageSize)
      return {
        total_bytes: totalBytes,
        used_bytes: usedBytes,
        free_bytes: totalBytes - usedBytes,
        used_percent: Math.round((usedBytes / totalBytes) * 1000) / 10
      }
    } catch (_) { /* fall through to os.freemem() */ }
  }

  const freeMem = os.freemem()
  const usedMem = totalBytes - freeMem
  return {
    total_bytes: totalBytes,
    used_bytes: usedMem,
    free_bytes: freeMem,
    used_percent: Math.round((usedMem / totalBytes) * 1000) / 10
  }
}

// Disk stats for the root volume. `df -Pk /` gives portable single-line
// output with sizes in 1024-byte blocks. On macOS APFS the raw "1024-blocks"
// includes sealed system volumes, so used/total reads at ~3% on a healthy
// machine; we report the container-fullness view (used / (used + available))
// to match df's own Capacity column and what a human means by "disk full".
async function getDiskStats() {
  try {
    const { stdout } = await execFileAsync('df', ['-Pk', '/'])
    const lines = stdout.trim().split('\n')
    const parts = lines[lines.length - 1].trim().split(/\s+/)
    const usedBytes = parseInt(parts[2], 10) * 1024
    const freeBytes = parseInt(parts[3], 10) * 1024
    const allocatableBytes = usedBytes + freeBytes
    return {
      total_bytes: allocatableBytes,
      used_bytes: usedBytes,
      free_bytes: freeBytes,
      used_percent: Math.round((usedBytes / allocatableBytes) * 1000) / 10,
      mount: parts[5] || '/'
    }
  } catch (e) {
    return { error: e.message }
  }
}

// Check reboot readiness — whether services will come back after a reboot.
// What "comes back" MEANS is platform-specific: on macOS it's PM2's launchd
// agent + saved dump; on Linux this API runs as a systemd USER unit, so it's
// the unit being enabled plus user lingering (without linger, user units die
// with the last session and never start at boot).
//
// Two independent questions, deliberately kept apart:
//   ready   — will things restart afterwards?
//   reboot  — can this host be rebooted from here at all?
// The old code conflated them, so a host that simply lacks passwordless sudo
// was told "PM2 would not auto-resurrect", which was not true.
//
// Every probe is readable without sudo.
async function checkRebootReadiness() {
  const os = require('os')
  const platform = os.platform()
  return platform === 'linux'
    ? await linuxRebootReadiness()
    : await darwinRebootReadiness()
}

// macOS path — unchanged semantics and unchanged field names (Camberley).
async function darwinRebootReadiness() {
  const os = require('os')
  const home = os.homedir()
  const user = os.userInfo().username
  const plistPath = `${home}/Library/LaunchAgents/pm2.${user}.plist`
  const dumpPath = `${home}/.pm2/dump.pm2`

  const out = {
    platform: os.platform(),
    pm2_launch_agent: { exists: false, path: plistPath },
    pm2_dump: { exists: false, path: dumpPath, mtime: null, age_seconds: null },
    ready: false,
    fix_command: null
  }
  try {
    const s = await fs.stat(plistPath)
    out.pm2_launch_agent.exists = true
    out.pm2_launch_agent.mtime = s.mtime.toISOString()
  } catch {}
  try {
    const s = await fs.stat(dumpPath)
    out.pm2_dump.exists = true
    out.pm2_dump.mtime = s.mtime.toISOString()
    out.pm2_dump.age_seconds = Math.round((Date.now() - s.mtimeMs) / 1000)
  } catch {}

  out.ready = out.pm2_launch_agent.exists && out.pm2_dump.exists
  if (!out.pm2_launch_agent.exists) {
    out.fix_command = `sudo env PATH=$PATH:$(dirname $(which node)) pm2 startup launchd -u ${user} --hp ${home} && pm2 save`
  } else if (!out.pm2_dump.exists) {
    out.fix_command = 'pm2 save'
  }

  // Same two rows the panel has always shown, now as generic checks so the
  // UI has one render path across platforms.
  out.checks = [
    {
      key: 'pm2_launch_agent',
      label: 'PM2 launch agent',
      ok: out.pm2_launch_agent.exists,
      detail: out.pm2_launch_agent.exists ? 'installed' : 'missing'
    },
    {
      key: 'pm2_dump',
      label: 'PM2 saved state',
      ok: out.pm2_dump.exists,
      detail: out.pm2_dump.exists ? null : 'missing',
      age_seconds: out.pm2_dump.age_seconds
    }
  ]
  // osascript restart needs no sudo and always exists on macOS.
  out.reboot = { capable: true, reason: null }
  return out
}

// Linux path — systemd user unit + lingering.
async function linuxRebootReadiness() {
  const os = require('os')
  const user = os.userInfo().username
  const unit = process.env.POPTY_SYSTEMD_UNIT || 'popty-production-api'

  // When this process IS the user unit, XDG_RUNTIME_DIR is already set; keep a
  // fallback so an interactive/ssh invocation probes the same user bus.
  const env = {
    ...process.env,
    XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR || `/run/user/${os.userInfo().uid}`
  }
  const probe = async (cmd, args) => {
    try {
      const { stdout } = await execFileAsync(cmd, args, { env })
      return stdout.trim()
    } catch (e) {
      // systemctl exits non-zero for "disabled"/"static" but still prints it.
      return (e.stdout || '').trim() || null
    }
  }

  const enabledState = await probe('systemctl', ['--user', 'is-enabled', unit])
  const lingerRaw = await probe('loginctl', ['show-user', user, '--property=Linger'])
  const linger = lingerRaw === 'Linger=yes'
  const enabled = enabledState === 'enabled' || enabledState === 'enabled-runtime'

  const out = {
    platform: 'linux',
    systemd_unit: { name: unit, enabled, state: enabledState },
    linger: { enabled: linger, user },
    ready: enabled && linger,
    fix_command: null,
    checks: [
      {
        key: 'systemd_unit',
        label: `Service ${unit}`,
        ok: enabled,
        detail: enabledState || 'not found'
      },
      {
        key: 'linger',
        label: 'User lingering',
        ok: linger,
        detail: linger ? 'on' : 'off'
      }
    ]
  }
  if (!out.ready) {
    const fixes = []
    if (!enabled) fixes.push(`systemctl --user enable ${unit}`)
    if (!linger) fixes.push(`sudo loginctl enable-linger ${user}`)
    out.fix_command = fixes.join(' && ')
  }

  // Rebooting a Linux host from here needs passwordless sudo. If we don't have
  // it, say so plainly rather than blaming auto-resurrect.
  let capable = false
  try {
    await execFileAsync('sudo', ['-n', 'true'])
    capable = true
  } catch {}
  out.reboot = capable
    ? { capable: true, reason: null }
    : {
        capable: false,
        reason: `No passwordless sudo for ${user} on this host — reboot it from the VM console/host instead.`
      }
  return out
}

// GET /api/admin/system-health — RAM, load, PM2 process snapshot, reboot readiness
// Read-only; no auth (same posture as /health).
app.get('/api/admin/system-health', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const os = require('os')
  const health = {
    hostname: os.hostname(),
    platform: os.platform(),
    uptime_seconds: Math.round(os.uptime()),
    mem: await getMemStats(),
    disk: await getDiskStats(),
    load_avg: os.loadavg(),
    cpu_count: os.cpus().length,
    pm2: [],
    reboot_readiness: await checkRebootReadiness()
  }
  try {
    const { stdout } = await execFileAsync('bash', ['-c', 'pm2 jlist'])
    const list = JSON.parse(stdout || '[]')
    health.pm2 = list.map(p => ({
      name: p.name,
      pm_id: p.pm_id,
      pid: p.pid,
      status: p.pm2_env?.status,
      restart_count: p.pm2_env?.restart_time,
      uptime_ms: p.pm2_env?.pm_uptime ? Date.now() - p.pm2_env.pm_uptime : null,
      mem_bytes: p.monit?.memory ?? 0,
      cpu_percent: p.monit?.cpu ?? 0
    }))
  } catch (e) {
    health.pm2_error = e.message
  }
  res.json(health)
})

// POST /api/admin/restart-machine — remotely reboot the machine
// Refuses unless reboot readiness checks pass, to avoid bricking a remote
// box whose PM2 won't auto-resurrect. Pass ?force=1 to override.
// The reboot button does two things and nothing else: it preserves the
// last-known-good pm2 dump, then reboots. Service recovery is not its job —
// use the restart-all button for that. Keeping responsibilities separate is
// what makes this reliable.
app.post('/api/admin/restart-machine', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const force = req.query.force === '1' || req.body?.force === true

  // Resurrect must be wired up, otherwise nothing comes back on boot.
  const readiness = await checkRebootReadiness()
  if (!force && !readiness.ready) {
    return res.status(412).json({
      ok: false,
      error: readiness.platform === 'linux'
        ? 'Reboot blocked: services are not configured to start at boot.'
        : 'Reboot blocked: PM2 auto-resurrect is not configured.',
      readiness,
      hint: 'Run the fix_command on the target machine, or pass ?force=1 to reboot anyway.'
    })
  }
  // No amount of ?force=1 conjures sudo we don't have — fail before pretending.
  if (readiness.reboot && readiness.reboot.capable === false) {
    return res.status(412).json({
      ok: false,
      error: `Reboot unavailable: ${readiness.reboot.reason}`,
      readiness
    })
  }

  // Save the current pm2 state ONLY if every process is online. If anything
  // is unhealthy we leave the existing dump alone — resurrect will use the
  // last known-good snapshot. Never overwrite a good dump with a broken one.
  const saveResult = await pm2SaveIfHealthy({ waitMs: 3000 })
  const save = saveResult.saved ? 'saved current state' : 'preserved previous dump'

  res.json({ ok: true, save, saveResult, message: 'Rebooting in 5 seconds...' })

  // Detached so it survives if production-api gets killed for any reason.
  // macOS: osascript goes through the GUI restart flow, needs no sudo, and asks
  // apps to quit gracefully. Linux is headless — there are no GUI apps to quit
  // and no osascript; systemctl reboot (via the sudo we just verified) is it.
  const rebootScript = readiness.platform === 'linux'
    ? 'sleep 5; sudo -n systemctl reboot || sudo -n /sbin/reboot'
    : 'sleep 5; ' +
      'killall iTerm2 2>/dev/null; killall "Google Chrome" 2>/dev/null; ' +
      'osascript -e \'tell application "System Events" to restart\' || sudo -n /sbin/reboot'
  spawn('bash', ['-c', rebootScript], { detached: true, stdio: 'ignore' }).unref()
})

// ============================================================================
// Content audit log — read stats + manual cleanup
// ============================================================================
// Backs the popty Maintenance page. The audit log itself is populated by
// triggers on the at-risk content tables (course_legos, course_seeds, etc.)
// — see ssi-learning-app migration 20260510_content_audit_history.sql.
// Retention is manual: this endpoint surfaces the stats, the Clean button
// runs the DELETE.

// GET /api/admin/audit-stats — row count, oldest entry, days since oldest.
// The query itself, and why it is shaped the way it is, lives in
// services/shared/audit-stats.cjs next to the test that holds it there.
// total_rows is a PLANNER ESTIMATE and the response says so (total_rows_estimated).
app.get('/api/admin/audit-stats', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  try {
    res.json(await fetchAuditStats(supabaseClient.getClient(), logger))
  } catch (e) {
    // A bodyless PostgREST failure gives supabase-js an error with an EMPTY message,
    // which used to reach the panel as the useless string "unknown error". Say what
    // we actually know instead, so the next person reads a cause rather than a shrug.
    const detail = e?.message || e?.code || e?.details || e?.hint || ''
    logger.error('[Audit] stats error:', detail || e)
    res.status(500).json({ error: detail || 'audit-stats query failed with no error message — check the service log' })
  }
})

// GET /api/admin/audit-events — searchable feed of recent audit rows
// Query params (all optional):
//   table=course_legos      filter by source table
//   change_type=UPDATE      filter by op (UPDATE or DELETE)
//   hours=24                window in hours (default 24, capped at 720 = 30 days)
//                           fractional allowed (0.5 = last 30 min, 0.25 = 15 min)
//   q=<text>                substring search inside the JSONB old_row
//   primary_key=<id>        exact match on primary_key
//   limit=100 / offset=0    pagination (limit capped at 500)
// Returns events newest-first + total count for the filter.
app.get('/api/admin/audit-events', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  try {
    const sb = supabaseClient.getClient()
    const hoursRaw = Number(req.query.hours)
    // Fractional hours allowed so the UI can offer "last 30 min" without
    // introducing a separate minutes param. Tiny floor prevents 0/negative.
    const hours = Number.isFinite(hoursRaw) && hoursRaw > 0
      ? Math.min(hoursRaw, 720)
      : 24
    const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
    const limitRaw = Number(req.query.limit)
    const limit = Number.isFinite(limitRaw) && limitRaw > 0
      ? Math.min(Math.floor(limitRaw), 500)
      : 100
    const offsetRaw = Number(req.query.offset)
    const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0
      ? Math.floor(offsetRaw)
      : 0

    // `count: 'estimated'` because content_audit_log is ~9M rows and growing.
    // An exact count requires Postgres to scan and count every matching row,
    // which hits the 8s statement_timeout on this table. The estimated count
    // is good enough for the UI ("~60k events in last 24h") and the page
    // through is independent of the count value anyway.
    // Deliberately omit old_row from the list select. Some old_row JSONB
    // payloads are very large (a single course_legos snapshot can be ~100 KB);
    // shipping 100 of them tipped this query past the statement_timeout under
    // production network conditions. The expanded-row UI fetches old_row via
    // /api/admin/audit-row?event_id=… on demand instead.
    let q = sb.from('content_audit_log')
      .select('id,changed_at,change_type,table_name,primary_key,changed_by_role,changed_by_uid', { count: 'estimated' })
      .gte('changed_at', since)
      .order('changed_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (req.query.table) q = q.eq('table_name', String(req.query.table))
    if (req.query.change_type) {
      const t = String(req.query.change_type).toUpperCase()
      if (t === 'UPDATE' || t === 'DELETE') q = q.eq('change_type', t)
    }
    if (req.query.primary_key) q = q.eq('primary_key', String(req.query.primary_key))
    if (req.query.q) {
      // Substring search across the fields most likely to be useful: the
      // primary key (lego id, course code) and the visible text fields the
      // audit usually captures (known_text, target_text). PostgREST can
      // ilike on JSONB ->> extractions; can't ilike on a JSONB ::text cast.
      const needle = String(req.query.q).replace(/[%_,]/g, ' ')  // commas would break .or()
      const pat = `%${needle}%`
      q = q.or(
        `primary_key.ilike.${pat},` +
        `old_row->>known_text.ilike.${pat},` +
        `old_row->>target_text.ilike.${pat}`
      )
    }

    const { data, count, error } = await q
    if (error) throw error
    res.json({ events: data || [], total: count ?? 0, limit, offset, hours })
  } catch (e) {
    logger.error('[Audit] events error:', e.message)
    res.status(500).json({ error: e.message })
  }
})

// Map of audited table → primary-key column. Required for restore to know
// what to match on / upsert against. Keep in sync with the triggers in
// ssi-learning-app migration 20260510_content_audit_history.sql.
const AUDIT_TABLE_PK = {
  course_legos: 'id',
  course_seeds: 'id',
  course_practice_phrases: 'id',
  course_audio: 'id',
  courses: 'course_code',
  // Added 2026-05-11 (ssi-learning-app migration 20260511_audit_more_content_tables.sql)
  canonical_seeds: 'id',
  canonical_seed_translations: 'id',
  listening_pod_sentences: 'id',
  listening_pods: 'id',
  lego_introductions: 'id',
  voices: 'voice_id',
  shared_audio: 'id'
}

// GET /api/admin/audit-row?table=X&pk=Y[&event_id=N] — fetch the current
// live row at (table, primary_key), and optionally the captured old_row
// + change_type for a specific audit event id. Used by the Maintenance UI
// to render a captured-vs-current diff when an audit event is expanded.
//
// Returns { current, old_row, change_type }:
//   current     — current live row, or null if it no longer exists (deleted
//                 since the captured snapshot)
//   old_row     — the captured snapshot from content_audit_log for the
//                 given event_id, or null if event_id not provided/not found
//   change_type — 'UPDATE' | 'DELETE' for that event, or null
//
// old_row is fetched per-row on expand rather than included in the list
// query because some old_row JSONB payloads are very large (~100 KB) and
// shipping 100 of them in the list response tipped that query past the
// statement_timeout.
app.get('/api/admin/audit-row', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const tableName = String(req.query.table || '')
  const pkValue = String(req.query.pk || '')
  const eventId = req.query.event_id ? String(req.query.event_id) : null
  if (!tableName || !pkValue) return res.status(400).json({ error: 'table + pk required' })
  const pkCol = AUDIT_TABLE_PK[tableName]
  if (!pkCol) return res.status(400).json({ error: `unknown table ${tableName}` })
  try {
    const sb = supabaseClient.getClient()
    const queries = [
      sb.from(tableName).select('*').eq(pkCol, pkValue).maybeSingle(),
    ]
    if (eventId) {
      queries.push(
        sb.from('content_audit_log')
          .select('old_row,change_type')
          .eq('id', eventId)
          .maybeSingle()
      )
    }
    const results = await Promise.all(queries)
    const currentRes = results[0]
    const eventRes = eventId ? results[1] : null
    if (currentRes.error) throw currentRes.error
    if (eventRes?.error) {
      logger.warn('[Audit] event_id fetch failed:', eventRes.error.message)
    }
    res.json({
      current: currentRes.data ?? null,
      old_row: eventRes?.data?.old_row ?? null,
      change_type: eventRes?.data?.change_type ?? null,
    })
  } catch (e) {
    logger.error('[Audit] row fetch error:', e.message)
    res.status(500).json({ error: e.message })
  }
})

// POST /api/admin/audit-restore — restore rows to their captured state
// Body: { event_ids: [...] }
//
// For each event we upsert the OLD row back into the source table. Upsert
// handles both cases cleanly: UPDATE rollback (row exists, gets reverted to
// the captured snapshot) and DELETE rollback (row absent, gets inserted).
//
// Conflict resolution: if multiple selected events touch the same
// (table, primary_key), only the OLDEST is applied — that restores to the
// earliest pre-change snapshot. Newer events for the same row would just
// overwrite the older restore.
//
// The restore itself is a write to the source table, so the trigger fires
// AGAIN and a new audit row gets captured for the restore. Rollbacks are
// themselves rollback-able.
app.post('/api/admin/audit-restore', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const eventIds = Array.isArray(req.body?.event_ids) ? req.body.event_ids : []
  if (eventIds.length === 0) return res.status(400).json({ error: 'event_ids required' })
  if (eventIds.length > 1000) return res.status(400).json({ error: 'max 1000 events per restore' })

  try {
    const sb = supabaseClient.getClient()
    const { data: events, error: fetchErr } = await sb
      .from('content_audit_log')
      .select('id,changed_at,change_type,table_name,primary_key,old_row')
      .in('id', eventIds)
      .order('changed_at', { ascending: true })  // oldest first
    if (fetchErr) throw fetchErr

    // Oldest-per-(table, primary_key) wins. Drop any newer duplicates from
    // the apply list but report them as "skipped" so the UI can show them.
    const seen = new Set()
    const toApply = []
    const skipped = []
    for (const ev of events) {
      const key = `${ev.table_name} ${ev.primary_key}`
      if (seen.has(key)) {
        skipped.push({ event_id: ev.id, reason: 'newer event selected for same row; oldest applied' })
        continue
      }
      seen.add(key)
      toApply.push(ev)
    }

    const restored = []
    const failed = []
    for (const ev of toApply) {
      const pkCol = AUDIT_TABLE_PK[ev.table_name]
      if (!pkCol) {
        failed.push({ event_id: ev.id, reason: `unknown table ${ev.table_name}` })
        continue
      }
      try {
        const { error } = await sb.from(ev.table_name).upsert(ev.old_row, { onConflict: pkCol })
        if (error) {
          failed.push({ event_id: ev.id, reason: error.message })
        } else {
          restored.push({
            event_id: ev.id,
            table: ev.table_name,
            primary_key: ev.primary_key,
            change_type: ev.change_type
          })
        }
      } catch (e) {
        failed.push({ event_id: ev.id, reason: e.message })
      }
    }

    logger.info(`[Audit] Restore: ${restored.length} ok, ${failed.length} failed, ${skipped.length} skipped`)
    res.json({ restored, failed, skipped })
  } catch (e) {
    logger.error('[Audit] restore error:', e.message)
    res.status(500).json({ error: e.message })
  }
})

// POST /api/admin/audit-cleanup — delete entries older than `days` (default 3)
// Hard-capped at 365 days so a stray/zero/negative value can't wipe the table.
app.post('/api/admin/audit-cleanup', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const requested = Number(req.body?.days)
  const days = Number.isFinite(requested) && requested >= 1 && requested <= 365
    ? Math.floor(requested)
    : 3
  try {
    const sb = supabaseClient.getClient()
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
    // Batch the delete: a single DELETE on millions of rows hits Postgres's
    // statement_timeout. We page through old rows by id and delete in
    // chunks, capped at 60s of wall time per request — partial progress is
    // still progress, the next click finishes the job.
    //
    // BATCH=500 because PostgREST builds the DELETE as
    // `?id=in.(uuid1,uuid2,...)` in the URL — 500 UUIDs is ~4KB which sits
    // comfortably under typical URL limits, 5,000 was ~40KB which the
    // ngrok/PostgREST layer rejected with 400 Bad Request.
    const BATCH = 500
    const DEADLINE_MS = 60_000
    const start = Date.now()
    let totalDeleted = 0
    let exhausted = true
    while (Date.now() - start < DEADLINE_MS) {
      const { data: batch, error: selErr } = await sb
        .from('content_audit_log')
        .select('id')
        .lt('changed_at', cutoff)
        .limit(BATCH)
      if (selErr) throw selErr
      if (!batch || batch.length === 0) break
      const ids = batch.map(r => r.id)
      const { error: delErr } = await sb.from('content_audit_log').delete().in('id', ids)
      if (delErr) throw delErr
      totalDeleted += ids.length
      if (ids.length < BATCH) break
      // Loop continues — there's more to delete, take the next batch
      exhausted = ids.length < BATCH
    }
    const more_remaining = !exhausted && (Date.now() - start >= DEADLINE_MS)
    logger.info(`[Audit] Cleanup deleted ${totalDeleted} rows older than ${days} days (more_remaining=${more_remaining})`)
    res.json({ ok: true, deleted: totalDeleted, days, cutoff, more_remaining })
  } catch (e) {
    logger.error('[Audit] cleanup error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// ============================================================================
// Audit archive (S3 tiering) — POST /api/admin/audit-archive
// ============================================================================
// Tiers content_audit_log: archive days older than hotDays to S3 as gzipped
// NDJSON (recovery-readable via recover-pod-audio-from-audit.cjs --archive),
// and with prune=true delete them from Postgres. Reuses the tested CLI
// (tools/archive-audit-log.cjs) via spawn rather than duplicating its logic.
// Capped at ~110s wall time — archive-before-delete means partial progress is
// safe; click again to continue. The nightly scheduler (below) runs the same
// CLI with --execute --prune.
const { spawn: spawnArchive } = require('child_process')
const ARCHIVE_TOOL = path.join(__dirname, '..', 'tools', 'archive-audit-log.cjs')

function runArchiveTool(flags, { timeoutMs = 110_000 } = {}) {
  return new Promise((resolve) => {
    const child = spawnArchive('node', [ARCHIVE_TOOL, ...flags], {
      cwd: path.join(__dirname, '..'),
      env: process.env,
    })
    let stdout = '', stderr = '', timedOut = false
    const killer = setTimeout(() => { timedOut = true; child.kill('SIGTERM') }, timeoutMs)
    child.stdout.on('data', d => { stdout += d })
    child.stderr.on('data', d => { stderr += d })
    child.on('close', (code) => { clearTimeout(killer); resolve({ code, stdout, stderr, timedOut }) })
    child.on('error', (e) => { clearTimeout(killer); resolve({ code: -1, stdout, stderr: `${stderr}\n${e.message}`, timedOut }) })
  })
}

app.post('/api/admin/audit-archive', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const hotDays = Math.max(1, Math.min(365, Math.floor(Number(req.body?.hotDays)) || 14))
  const maxDays = Math.max(1, Math.min(400, Math.floor(Number(req.body?.maxDays)) || 30))
  const execute = req.body?.execute === true
  const prune = req.body?.prune === true
  const flags = [`--hot-days=${hotDays}`, `--max-days=${maxDays}`]
  if (execute) flags.push('--execute')
  if (prune) flags.push('--prune')
  try {
    logger.info(`[AuditArchive] run ${flags.join(' ')}`)
    const r = await runArchiveTool(flags)
    res.json({
      ok: r.code === 0 && !r.timedOut,
      execute, prune, hotDays, maxDays,
      timedOut: r.timedOut,
      exitCode: r.code,
      output: `${r.stdout}${r.stderr ? `\n[stderr]\n${r.stderr}` : ''}`.trim(),
    })
  } catch (e) {
    logger.error('[AuditArchive] error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// ============================================================================
// Phrase decomposition — backfill + audit
// ============================================================================
// See new_vision/PHRASE_DECOMPOSITION_SPEC.md.
//
// The build-time phrase decomposer pre-chunks `target_text` into LEGO + ghost
// blocks at phrase-write time. These endpoints surface drift (phrases whose
// stored decomposition is missing or stale relative to courses.version) and
// let an admin trigger backfill / dry-run from the Maintenance UI.

// GET /api/admin/decomposition-audit/:courseCode — drift summary for one course.
//
// Returns:
//   null_count    — phrases with decomposition IS NULL (never computed)
//   stale_count   — decomposition present AND its version stamp is NULL or
//                   older than courses.version
//   clean_count   — decomposition present AND version is current
//
// An UNSTAMPED row (decomposition present, decomposition_course_version NULL)
// counts as STALE. It used to count as neither: `< version` and `>= version`
// are both NULL — hence false — for a NULL stamp, so those rows fell out of
// every bucket and total != null + stale + clean. 71% of decomposed phrases
// estate-wide are unstamped, so the audit was hiding most of its own subject:
// eus_for_eng reported 49 stale where content inspection found 502
// (docs/gloss-mapping-bug-2026-08-12.md). Reporting a small clean number is
// precisely what stopped anyone looking.
//   total         — total phrases in this course
//   course_version — current courses.version (the target)
//
// Click-to-refresh, not auto-polled. Use this to decide whether to run the
// backfill endpoint.
app.get('/api/admin/decomposition-audit/:courseCode', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const courseCode = req.params.courseCode
  try {
    const sb = supabaseClient.getClient()

    const { data: courseRow, error: courseErr } = await sb
      .from('courses')
      .select('version')
      .eq('course_code', courseCode)
      .maybeSingle()
    if (courseErr) throw courseErr
    if (!courseRow) return res.status(404).json({ error: `course not found: ${courseCode}` })
    const courseVersion = courseRow.version ?? 1

    // Four count queries in parallel. Each uses count:'exact' on a HEAD-only
    // request so we don't drag row data over the wire.
    const [totalRes, nullRes, staleRes, cleanRes] = await Promise.all([
      sb.from('course_practice_phrases')
        .select('*', { count: 'exact', head: true })
        .eq('course_code', courseCode),
      sb.from('course_practice_phrases')
        .select('*', { count: 'exact', head: true })
        .eq('course_code', courseCode)
        .is('decomposition', null),
      sb.from('course_practice_phrases')
        .select('*', { count: 'exact', head: true })
        .eq('course_code', courseCode)
        .not('decomposition', 'is', null)
        .or(`decomposition_course_version.is.null,decomposition_course_version.lt.${courseVersion}`),
      sb.from('course_practice_phrases')
        .select('*', { count: 'exact', head: true })
        .eq('course_code', courseCode)
        .not('decomposition', 'is', null)
        .gte('decomposition_course_version', courseVersion)
    ])
    for (const r of [totalRes, nullRes, staleRes, cleanRes]) {
      if (r.error) throw r.error
    }

    res.json({
      course_code: courseCode,
      course_version: courseVersion,
      total: totalRes.count ?? 0,
      null_count: nullRes.count ?? 0,
      stale_count: staleRes.count ?? 0,
      clean_count: cleanRes.count ?? 0
    })
  } catch (e) {
    logger.error('[Decomposition] audit error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// POST /api/admin/decomposition-backfill — compute + persist decompositions.
//
// Body: { courseCode?: string, dryRun?: boolean, limit?: int }
//   courseCode — if omitted, walks ALL courses. Useful for a one-time sweep.
//   dryRun     — if true, computes but doesn't write. Returns sample blocks.
//   limit      — max phrases to process this request (default 500, cap 5000).
//
// Resumable + capped: batched scan, 60s wall-time deadline per request.
// Response includes `more_remaining: true` if the deadline tripped or the
// limit was hit — the UI loops back with another POST.
//
// Pattern mirrors /api/admin/audit-cleanup (see ~line 9451): same deadline,
// chunked-loop shape, partial-progress reporting.
app.post('/api/admin/decomposition-backfill', async (req, res) => {
  if (!await requireAdmin(req, res)) return

  const courseCode = req.body?.courseCode ? String(req.body.courseCode) : null
  const dryRun = !!req.body?.dryRun
  const requestedLimit = Number(req.body?.limit)
  const maxRows = Number.isFinite(requestedLimit) && requestedLimit > 0
    ? Math.min(Math.floor(requestedLimit), 5000)
    : 500

  const DEADLINE_MS = 60_000
  const PAGE_SIZE = 100
  const start = Date.now()

  let processed = 0
  let updated = 0
  let failed = 0
  let sample = [] // dry-run only — first 3 decompositions for inspection
  const failures = [] // first 5 failure reasons for the report

  try {
    const sb = supabaseClient.getClient()

    // Build the list of courses we're walking.
    let courseList
    if (courseCode) {
      const { data, error } = await sb.from('courses').select('course_code, version').eq('course_code', courseCode)
      if (error) throw error
      if (!data || data.length === 0) return res.status(404).json({ error: `course not found: ${courseCode}` })
      courseList = data
    } else {
      const { data, error } = await sb.from('courses').select('course_code, version').order('course_code')
      if (error) throw error
      courseList = data || []
    }

    // One event for the whole sweep; every row it rewrites points back at it.
    const eventId = req.contentEdit ? await req.contentEdit.record({
      scope: { course_code: courseCode || 'ALL', limit: maxRows, dry_run: dryRun }
    }) : null

    let moreRemaining = false
    let cutoffReached = false

    // Per-course: cache vocabulary (one fetch covers every phrase in the
    // course, since we always look up by seed_number ≤ phrase.seed_number).
    const vocabCache = new Map()
    async function getVocab(cc) {
      if (vocabCache.has(cc)) return vocabCache.get(cc)
      const { data, error } = await sb
        .from('course_legos')
        .select('seed_number, lego_index, target_text, known_text')
        .eq('course_code', cc)
      if (error) throw error
      const vocab = (data || []).map(l => ({
        lego_id: `S${String(l.seed_number).padStart(4, '0')}L${String(l.lego_index).padStart(2, '0')}`,
        target_text: l.target_text,
        known_text: l.known_text,
        seed_number: l.seed_number
      }))
      vocabCache.set(cc, vocab)
      return vocab
    }

    outer: for (const course of courseList) {
      const cc = course.course_code
      const courseVersion = course.version ?? 1

      // Page through phrases needing work. The "needs work" predicate is
      // decomposition IS NULL OR its version stamp is NULL or < courseVersion.
      // PostgREST's `or()` handles that compactly.
      //
      // NOTE — deliberately NOT widened to unstamped rows, even though the
      // audit endpoint above now counts them as stale.
      //
      // `decomposition_course_version.lt.N` is NULL — not true — for an
      // unstamped row, so a phrase that HAS a decomposition and NO stamp
      // matches neither leg and is never backfilled. That is 71% of decomposed
      // phrases estate-wide. Widening this predicate looks like the fix and is
      // not: this loop writes with decomposeText, which has no parent LEGO and
      // so cannot restore a salient anchor. Turning it loose on ~435k
      // previously-untouched rows would overwrite correct anchored
      // decompositions with weaker unanchored ones — a regression bigger than
      // the drift it repairs.
      //
      // Widening is safe only once this loop decomposes with decomposeAnchored
      // (needs lego_index in the select for the parent LEGO, plus the
      // kind==='error' skip so a phrase that does not contain its own LEGO is
      // left alone rather than silently flattened). Until then the content-keyed
      // repair path is tools/course-optimization/refresh-stale-phrase-decompositions.cjs.
      // See docs/gloss-mapping-bug-2026-08-12.md.
      // We don't use offset/range because we mutate as we go — keep refetching
      // the first page until it stops returning rows.
      while (true) {
        if (Date.now() - start >= DEADLINE_MS) {
          moreRemaining = true
          cutoffReached = true
          break outer
        }
        if (processed >= maxRows) {
          moreRemaining = true
          break outer
        }

        const { data: rows, error: pageErr } = await sb
          .from('course_practice_phrases')
          .select('id, course_code, seed_number, target_text, decomposition_course_version')
          .eq('course_code', cc)
          .or(`decomposition.is.null,decomposition_course_version.lt.${courseVersion}`)
          .limit(Math.min(PAGE_SIZE, maxRows - processed))
        if (pageErr) throw pageErr
        if (!rows || rows.length === 0) break

        const vocab = await getVocab(cc)

        for (const row of rows) {
          processed++
          try {
            const vocabForPhrase = vocab.filter(l => l.seed_number <= row.seed_number)
            const blocks = decomposeText(row.target_text, vocabForPhrase)

            if (dryRun) {
              if (sample.length < 3) sample.push({ phrase_id: row.id, target_text: row.target_text, blocks })
              continue
            }

            const { error: updateErr } = await sb
              .from('course_practice_phrases')
              .update({ decomposition: blocks, decomposition_course_version: courseVersion, last_edit_event_id: eventId })
              .eq('id', row.id)
            if (updateErr) throw updateErr
            updated++
          } catch (e) {
            failed++
            if (failures.length < 5) failures.push({ phrase_id: row.id, reason: e?.message || String(e) })
          }
        }

        // Page returned fewer rows than asked = course done (for this version).
        if (rows.length < PAGE_SIZE) break
      }
    }

    logger.info(
      `[Decomposition] Backfill: processed=${processed} updated=${updated} failed=${failed} ` +
      `more=${moreRemaining} cutoff=${cutoffReached} dryRun=${dryRun} course=${courseCode || 'ALL'}`
    )

    res.json({
      ok: true,
      dry_run: dryRun,
      processed,
      updated,
      failed,
      more_remaining: moreRemaining,
      cutoff_reached: cutoffReached,
      sample: dryRun ? sample : undefined,
      failures: failures.length > 0 ? failures : undefined
    })
  } catch (e) {
    logger.error('[Decomposition] backfill error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// ============================================================================
// Uptime monitoring + DB health — diagnostic panel for the Maintenance tab
// ============================================================================
// Backs the popty UptimePanel. Read-only proxies onto two external sources:
//   - Better Stack (external HTTPS probing of the learner-path URLs)
//   - Supabase Metrics API (Prometheus exposition, Pro-plan feature)
// No alert routing, no persistence — Tom checks these when investigating
// "did the app go down?" or "why are queries slow right now?".

// GET /api/admin/uptime-summary — proxy Better Stack monitors + last-24h incidents.
// If BETTERSTACK_API_KEY is unset, returns { configured: false } cleanly so the
// panel can show a setup CTA instead of a generic 500.
app.get('/api/admin/uptime-summary', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const apiKey = process.env.BETTERSTACK_API_KEY
  if (!apiKey) {
    return res.json({ configured: false })
  }
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const headers = { Authorization: `Bearer ${apiKey}` }
    const [monitorsRes, incidentsRes] = await Promise.all([
      fetch('https://uptime.betterstack.com/api/v2/monitors', { headers }),
      fetch(`https://uptime.betterstack.com/api/v2/incidents?from=${encodeURIComponent(since)}`, { headers })
    ])
    if (!monitorsRes.ok) throw new Error(`Better Stack monitors HTTP ${monitorsRes.status}`)
    if (!incidentsRes.ok) throw new Error(`Better Stack incidents HTTP ${incidentsRes.status}`)
    const [monitorsBody, incidentsBody] = await Promise.all([monitorsRes.json(), incidentsRes.json()])

    const monitors = (monitorsBody.data || []).map(m => ({
      id: m.id,
      name: m.attributes?.pronounceable_name || m.attributes?.url || m.id,
      url: m.attributes?.url,
      status: m.attributes?.status,            // 'up' | 'down' | 'paused' | 'pending' | 'validating'
      last_checked_at: m.attributes?.last_checked_at,
      // Response time shape varies across plans; pick the first numeric we find.
      last_response_time_ms:
        m.attributes?.regions?.[0]?.response_times?.[0]?.response_time
        ?? m.attributes?.last_response_time
        ?? null
    }))
    const incidents = (incidentsBody.data || []).map(i => ({
      id: i.id,
      monitor_id: i.attributes?.monitor_id ?? i.relationships?.monitor?.data?.id,
      started_at: i.attributes?.started_at,
      resolved_at: i.attributes?.resolved_at,
      cause: i.attributes?.cause
    }))
    res.json({ configured: true, monitors, incidents, since })
  } catch (e) {
    logger.error('[Uptime] summary error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

const { parsePrometheusText, sumMetric, firstMetric } = require('./shared/prometheus-text.cjs')

// GET /api/admin/db-health — scrape Supabase Metrics API, extract 6-8 metrics
// that tell the "is the DB healthy right now?" story. Resilient to missing
// metrics (logs a warning, returns null in that slot). Project ref is derived
// from SUPABASE_URL so we don't need a separate env var.
app.get('/api/admin/db-health', async (req, res) => {
  if (!await requireAdmin(req, res)) return
  const supaUrl = process.env.SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_KEY
  if (!supaUrl || !serviceKey) {
    return res.status(500).json({ error: 'SUPABASE_URL / SUPABASE_SERVICE_KEY missing' })
  }
  // Derive project ref from https://<ref>.supabase.co
  const refMatch = supaUrl.match(/^https?:\/\/([^.]+)\.supabase\.co/)
  if (!refMatch) {
    return res.status(500).json({ error: `Cannot derive project ref from SUPABASE_URL=${supaUrl}` })
  }
  const projectRef = refMatch[1]
  const metricsUrl = `https://${projectRef}.supabase.co/customer/v1/privileged/metrics`
  const auth = 'Basic ' + Buffer.from(`service_role:${serviceKey}`).toString('base64')

  try {
    const scrapeStart = Date.now()
    const r = await fetch(metricsUrl, { headers: { Authorization: auth } })
    if (!r.ok) throw new Error(`Metrics scrape HTTP ${r.status}`)
    const text = await r.text()
    const scrapeMs = Date.now() - scrapeStart
    const samples = parsePrometheusText(text)

    // Pull out the metrics that matter. Supabase's exposition (as of May 2026)
    // uses _total-suffixed counters (Prometheus convention) and num_backends
    // with an underscore. Older code looked for un-suffixed names which no
    // longer match — we use the suffixed names with the un-suffixed names as
    // fallbacks so older exporter versions still work.
    //
    //   pg_stat_database_blks_hit_total / _blks_read_total   cache hit rate
    //   pg_stat_database_xact_commit_total / _xact_rollback_total
    //   pg_stat_database_deadlocks_total / _conflicts_total
    //   pg_stat_database_num_backends                        active connections (gauge)
    //   max_connections_connection_count                     pool ceiling
    //   physical_replication_lag_*                           replica lag (if any)
    //   pg_database_size_bytes                               on-disk size
    //
    // Anything we can't find returns null and gets logged.
    const isMainDb = (l) => !l.datname || l.datname === 'postgres'

    // Cache hit rate
    const blksHit =
      sumMetric(samples, 'pg_stat_database_blks_hit_total', isMainDb)
      ?? sumMetric(samples, 'pg_stat_database_blks_hit', isMainDb)
    const blksRead =
      sumMetric(samples, 'pg_stat_database_blks_read_total', isMainDb)
      ?? sumMetric(samples, 'pg_stat_database_blks_read', isMainDb)
    const cacheHitRate = (blksHit && blksRead && (blksHit.value + blksRead.value) > 0)
      ? blksHit.value / (blksHit.value + blksRead.value)
      : null

    // Transaction counters
    const xactCommit =
      sumMetric(samples, 'pg_stat_database_xact_commit_total', isMainDb)
      ?? sumMetric(samples, 'pg_stat_database_xact_commit', isMainDb)
    const xactRollback =
      sumMetric(samples, 'pg_stat_database_xact_rollback_total', isMainDb)
      ?? sumMetric(samples, 'pg_stat_database_xact_rollback', isMainDb)

    // Statement-timeout cancellations show up as deadlocks + confl_* counters
    // depending on exporter version. We surface deadlocks (clear) and the
    // aggregate conflicts_total — both are the failure modes that mask slow
    // queries.
    const deadlocks =
      sumMetric(samples, 'pg_stat_database_deadlocks_total', isMainDb)
      ?? sumMetric(samples, 'pg_stat_database_deadlocks', isMainDb)
    const conflicts =
      sumMetric(samples, 'pg_stat_database_conflicts_total', isMainDb)
      ?? sumMetric(samples, 'pg_stat_database_conflicts', isMainDb)

    // Active connections: gauge — current backend count.
    // num_backends (with underscore) is what current Supabase exports.
    const activeConnections =
      sumMetric(samples, 'pg_stat_database_num_backends', isMainDb)?.value
      ?? firstMetric(samples, 'pg_stat_activity_count', isMainDb)
      ?? sumMetric(samples, 'pg_stat_database_numbackends', isMainDb)?.value
      ?? null

    // Max connections: Supabase exposes max_connections_connection_count.
    // Older exporters used pg_settings_max_connections; keep as fallback.
    const maxConnections =
      firstMetric(samples, 'max_connections_connection_count')
      ?? firstMetric(samples, 'pg_settings_max_connections')
      ?? null

    const poolUtilization = (activeConnections != null && maxConnections != null && maxConnections > 0)
      ? activeConnections / maxConnections
      : null

    // Replication lag — Supabase currently exposes a boolean
    // physical_replication_lag_is_connected_to_primary plus per-slot bytes
    // metrics, but no straight seconds figure. We keep the old name lookups
    // for forward compatibility; null is the correct answer when nothing
    // seconds-shaped is present.
    const replicationLagSeconds =
      firstMetric(samples, 'physical_replication_lag_seconds')
      ?? firstMetric(samples, 'pg_replication_lag')
      ?? firstMetric(samples, 'pg_stat_replication_lag_seconds')
      ?? null

    // Disk / WAL pressure — early warning before queries start timing out.
    const dbSizeBytes = sumMetric(samples, 'pg_database_size_bytes', isMainDb)?.value ?? null

    const metrics = {
      cache_hit_rate: cacheHitRate,                     // 0-1, ideally > 0.99
      active_connections: activeConnections,            // current backend count
      max_connections: maxConnections,                  // pool ceiling
      pool_utilization: poolUtilization,                // 0-1
      replication_lag_seconds: replicationLagSeconds,   // null if no replica
      deadlocks_total: deadlocks?.value ?? null,        // counter, watch for jumps
      conflicts_total: conflicts?.value ?? null,        // counter, statement_timeout cancellations land here
      transactions_committed: xactCommit?.value ?? null,
      transactions_rolled_back: xactRollback?.value ?? null,
      db_size_bytes: dbSizeBytes
    }

    // Log any metrics we couldn't find so we know to add fallbacks.
    const missing = Object.entries(metrics).filter(([_, v]) => v === null).map(([k]) => k)
    if (missing.length) {
      logger.warn(`[DBHealth] metrics not found in scrape: ${missing.join(', ')}`)
    }

    res.json({
      configured: true,
      scraped_at: new Date().toISOString(),
      scrape_ms: scrapeMs,
      sample_count: samples.length,
      metrics,
      missing
    })
  } catch (e) {
    logger.error('[DBHealth] scrape error:', e?.message || e)
    res.status(500).json({ error: e?.message || 'unknown error' })
  }
})

// ============================================================================
// Nightly audit-log archive+prune scheduler
// ============================================================================
// Tiers content_audit_log to S3 each night at 03:00 UTC via the same CLI the
// Maintenance button uses. pg_cron can't write to S3, so the schedule lives
// here in the long-running API process. OPT-IN: set AUDIT_ARCHIVE_CRON=on, so
// merely deploying this code never silently starts deleting prod audit rows.
function scheduleNightlyArchive() {
  if (process.env.AUDIT_ARCHIVE_CRON !== 'on') {
    logger.log('[AuditArchive] nightly schedule DISABLED — set AUDIT_ARCHIVE_CRON=on to enable')
    return
  }
  const HOUR_UTC = 3
  const hotDays = Math.max(1, Math.floor(Number(process.env.AUDIT_ARCHIVE_HOT_DAYS)) || 14)
  const msUntilNext = () => {
    const now = new Date()
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), HOUR_UTC, 0, 0))
    if (next <= now) next.setUTCDate(next.getUTCDate() + 1)
    return next - now
  }
  const arm = () => {
    const delay = msUntilNext()
    logger.log(`[AuditArchive] nightly armed — next run in ${(delay / 3600000).toFixed(1)}h (03:00 UTC, hot-days=${hotDays})`)
    setTimeout(async () => {
      try {
        logger.log('[AuditArchive] nightly run starting')
        const r = await runArchiveTool([`--hot-days=${hotDays}`, '--max-days=120', '--execute', '--prune'], { timeoutMs: 30 * 60_000 })
        logger.log(`[AuditArchive] nightly run done (exit ${r.code}${r.timedOut ? ', TIMED OUT' : ''})`)
      } catch (e) {
        logger.error('[AuditArchive] nightly run error:', e?.message || e)
      } finally {
        arm() // reschedule for tomorrow
      }
    }, delay)
  }
  arm()
}

// ============================================================
// INSIGHT DISCOVERY — trigger the SSi-learning-app insights deep-run on this
// machine so it can be fired from popty without being at the box. Runs the
// zero-dep discovery script (claude --print on the Max plan — same headless
// mechanism as services/shared/claude-cli.cjs — school-demo learners excluded),
// which writes findings to the shared insight_discoveries table. The learning
// app's /admin/insights feed then reads them. requireAdmin.
// ============================================================
const INSIGHT_SCRIPT = process.env.INSIGHT_DISCOVERY_SCRIPT
  || path.resolve(__dirname, 'insight-discovery.cjs')  // services/insight-discovery.cjs (this repo — present on every machine)
const INSIGHT_CWD = path.resolve(__dirname, '..')      // dashboard repo root (its .env)

app.post('/api/insight-discovery/run', async (req, res) => {
  const admin = await requireAdmin(req, res)
  if (!admin) return
  const demo = req.body && req.body.demo === true
  const args = [INSIGHT_SCRIPT, '--write']
  if (demo) args.push('--demo')
  try {
    const { spawn: spawnProc } = require('child_process')
    // Nested claude --print: scrub the billed key (use the subscription) and
    // unset CLAUDECODE (per CLAUDE.md — required for nested Claude CLI calls).
    const childEnv = { ...process.env }
    delete childEnv.ANTHROPIC_API_KEY
    delete childEnv.ANTHROPIC_AUTH_TOKEN
    delete childEnv.CLAUDECODE
    const child = spawnProc('node', args, { cwd: INSIGHT_CWD, detached: true, stdio: 'ignore', env: childEnv })
    child.on('error', (e) => logger.error(`[InsightDiscovery] spawn error: ${e.message}`))
    child.unref()
    logger.log(`[InsightDiscovery] triggered (${demo ? 'demo' : 'real'}) by ${admin.email || admin.id} → ${INSIGHT_SCRIPT}`)
    res.status(202).json({ triggered: true, source: demo ? 'demo' : 'real', note: 'Deep-run started on the machine; the feed updates when it finishes (~1-2 min).' })
  } catch (e) {
    logger.error(`[InsightDiscovery] failed to start: ${e.message}`)
    res.status(500).json({ error: 'Failed to start discovery run', detail: e.message })
  }
})

// GET the latest persisted discovery (service-key read — popty's own auth can't
// pass the table's god-gate, so the dashboard reads it through this admin route).
app.get('/api/insight-discovery/latest', async (req, res) => {
  const admin = await requireAdmin(req, res)
  if (!admin) return
  const source = req.query.source === 'demo' ? 'demo' : 'real'
  try {
    const base = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
    const r = await fetch(`${base}/rest/v1/insight_discoveries?source=eq.${source}&order=generated_at.desc&limit=1&select=generated_at,window_days,source,findings`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    })
    const rows = await r.json()
    res.json({ latest: Array.isArray(rows) && rows[0] ? rows[0] : null })
  } catch (e) {
    logger.error(`[InsightDiscovery] latest read failed: ${e.message}`)
    res.status(500).json({ error: 'Failed to read latest discovery' })
  }
})

// Release notes — lifted to services/release-notes-router.cjs (job #101), URLs
// unchanged; every route stays behind requireAdmin, passed in.
app.use('/api/release-notes', require('./release-notes-router.cjs')({ requireAdmin, logger }))

const PORT = process.env.PRODUCTION_API_PORT || 3470
// Bind loopback-only by default. watson-1 has a public IP; public access to this
// service is meant to arrive via the tailscale funnel on :8443, which proxies to
// http://localhost:3470 — so loopback keeps the funnel working while removing the
// raw 0.0.0.0 path. Override with BIND_HOST only with a deliberate reason.
const HOST = process.env.BIND_HOST || '127.0.0.1'

httpServer.listen(PORT, HOST, () => {
  logger.log(`Production API server running on ${HOST}:${PORT}`)
  logger.log(`WebSocket path: /api/production/websocket`)
  scheduleNightlyArchive()
  enhancementRunner.start().catch(err => logger.error('Resemble queue did not start:', err.message))
  // An edit or a linked take that never reached the learners' published files is published again, or alarms (cs #527).
  require('./shared/publish-watch.cjs').createPublishWatch({ logger }).start()
  // A Welsh v2 practice phrase added or reworded without its English gets the clip that already exists (cs #639).
  phraseCover = require('./shared/phrase-prompt-cover.cjs').createPhrasePromptCover({ db: () => supabaseClient.getClient(), base: `http://localhost:${PORT}`, logger })
  phraseCover.start()
  estateMapCache.get().catch(err => logger.error('estate map warm-up failed:', err.message))
  // Export Step 2 needs sox (with MP3) + ffprobe. Say so at boot; every Step 2 run re-checks and
  // fails closed without them (job #994) — the API itself still starts, it serves far more than export.
  exportAudioCheck.audioToolsPreflight().then(({ ok, reason }) => {
    if (ok) logger.log('Export audio check tools present (sox with MP3, ffprobe)')
    else logger.error(`EXPORT STEP 2 WILL FAIL: ${reason} — no course can be verified or exported to the legacy app until this is fixed`)
  })
})

module.exports = { app, io, emitToRoom }
