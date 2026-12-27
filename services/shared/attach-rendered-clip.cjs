/**
 * A CLIP THE RENDER ROUTE ANSWERS WITH IS PUT IN THE SLOTS WAITING FOR IT (cs #184·BD, 2026-12-25).
 *
 * POST /api/audio/render used to answer with a clip and leave every seed, LEGO and phrase slot to the DB's audio_autolink
 * trigger. That trigger runs only when a clip row is INSERTED (never on a library answer or an in-place swap), and it compares
 * the clip with the voice STORED on the course, while the route records in the RESOLVED cast. On ita_for_eng all three roles
 * differed, so 361 phrases were recorded and stayed silent.
 *
 * Here the route fills them itself: EMPTY slots of this course whose words are exactly the request's, through linkClips, which
 * owns every rule (cast voice, the words the clip says, conditional fill-only write, the edit event). A filled slot is never
 * touched. A failure never fails the render, whose characters are already spent: it comes back as slotsLinkError.
 */
const { linkClips } = require('./link-clip.cjs')
const { bumpCourseVersion } = require('./course-version.cjs')
const { recordContentEdit } = require('./content-edit-log.cjs')
const { serviceIdentity } = require('./editor-identity.cjs')

const ATTACH_SERVICE = 'render-route-attach'
const ROLES = ['known', 'target1', 'target2']
const MAX_SLOTS = 200 // one line rarely sits in more than a handful of slots
const BUMP_AFTER_MS = 60 * 1000

/** Is this answer a course clip that empty slots may be waiting for? Pure. */
function shouldAttach(req, out) {
  return !!(req && out && out.ok !== false && out.audioId && req.courseCode && req.text && ROLES.includes(req.role)
    && !req.dryRun && !out.dryRun && !req.trial && !req.podSentenceId && !req.podSide && !req.replaceAudioId)
}

/** The empty slots of this role carrying exactly these words, as link-clip links. */
async function emptySlots(db, { courseCode, role, text, audioId }) {
  const textCol = role === 'known' ? 'known_text' : 'target_text'
  const read = async (table, columns) => {
    const { data, error } = await db.from(table).select(columns).eq('course_code', courseCode)
      .eq(textCol, text).is(`${role}_audio_id`, null).limit(MAX_SLOTS)
    if (error) throw new Error(`${table} unreadable: ${error.message}`)
    return data || []
  }
  const pad = (n, w) => String(n).padStart(w, '0')
  const [phrases, legos, seeds] = await Promise.all([
    read('course_practice_phrases', 'id'), read('course_legos', 'seed_number, lego_index'), read('course_seeds', 'seed_number'),
  ])
  return [
    ...phrases.map((r) => ({ phraseId: r.id })),
    ...legos.map((r) => ({ legoId: `S${pad(r.seed_number, 4)}L${pad(r.lego_index, 2)}` })),
    ...seeds.map((r) => ({ seedNumber: r.seed_number })),
  ].map((slot) => ({ ...slot, role, audioId })).slice(0, 500)
}

/** A batch renders hundreds of lines: one version bump a minute per course, not one a line. */
const pendingBumps = new Map()
async function bumpSoon(db, courseCode, bump = bumpCourseVersion, afterMs = BUMP_AFTER_MS) {
  if (pendingBumps.has(courseCode)) return null
  pendingBumps.set(courseCode, setTimeout(() => {
    pendingBumps.delete(courseCode)
    Promise.resolve().then(() => bump(db, courseCode, 'patch')).catch((e) => console.error(`[render-attach] version bump ${courseCode}: ${e.message}`))
  }, afterMs))
  return null
}

/** The render's answer, with slotsLinked (and slotsRefused / slotsLinkError when there is something to say). */
async function attachRendered({ db, req, out, link = linkClips, recorder = recordContentEdit, logger = console }) {
  if (!shouldAttach(req, out)) return out
  const { courseCode, role, text } = req
  try {
    const links = await emptySlots(db, { courseCode, role, text, audioId: out.audioId })
    if (!links.length) return { ...out, slotsLinked: 0 }
    const res = await link({
      // linkClips calls bump(db, course, 'patch'): passed bare, 'patch' became bumpSoon's own `bump`, and the
      // TypeError in its timer took the whole audio service down a minute after a render filled a slot (cs #836·BD).
      db, courseCode, links, bump: (d, course) => bumpSoon(d, course),
      recordEdit: ({ scope, detail }) => recorder(db, {
        identity: serviceIdentity(ATTACH_SERVICE), courseCode, surface: 'phase8:POST /render', operation: 'audio-link', scope,
        detail: { ...detail, requestedBy: req.requestedBy || null, purpose: req.purpose || null, job: req.job || null },
      }),
    })
    const refused = (res.results || []).filter((r) => !r.ok).map((r) => ({ slot: r.slot, code: r.code, error: r.error }))
    if (refused.length) logger.warn(`[render-attach] ${courseCode} ${role} ${out.audioId}: ${refused.length} slot(s) refused, first ${refused[0].code}: ${refused[0].error}`)
    return { ...out, slotsLinked: res.linked || 0, ...(refused.length ? { slotsRefused: refused.slice(0, 5) } : {}), ...(res.error ? { slotsLinkError: res.error } : {}) }
  } catch (e) {
    logger.error(`[render-attach] ${courseCode} ${role} ${out.audioId}: ${e.message}`)
    return { ...out, slotsLinked: 0, slotsLinkError: e.message }
  }
}

module.exports = { attachRendered, shouldAttach, emptySlots, bumpSoon, ATTACH_SERVICE }
