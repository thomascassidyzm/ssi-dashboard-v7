/**
 * Which course a name or code means (cs #301; Tom, 28 Dec 2026: "Welsh means the current courses").
 *
 * cym_n_for_eng and cym_s_for_eng are retired. "North Welsh" means cym_nv2_for_eng, "South Welsh"
 * cym_sv2_for_eng. A retired code is refused unless the caller asks for it on purpose, and the
 * output then says "retired". Never silently swapped for the current code: the content differs.
 *
 * The learning app keeps the same pairs in packages/core/src/pricing/courseAliases.ts. A new
 * retirement is added in both repos.
 */
const CURRENT_OF = { cym_n_for_eng: 'cym_nv2_for_eng', cym_s_for_eng: 'cym_sv2_for_eng' }

const NAMES = {
  'north welsh': 'cym_nv2_for_eng', 'welsh north': 'cym_nv2_for_eng', 'northern welsh': 'cym_nv2_for_eng',
  'south welsh': 'cym_sv2_for_eng', 'welsh south': 'cym_sv2_for_eng', 'southern welsh': 'cym_sv2_for_eng',
}

const isRetired = (code) => Object.hasOwn(CURRENT_OF, code)

function resolveCourse(name, { allowRetired = false } = {}) {
  const raw = String(name ?? '').trim()
  const key = raw.toLowerCase().replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim()
  if (key === 'welsh') throw new Error('Which Welsh? Say "North Welsh" (cym_nv2_for_eng) or "South Welsh" (cym_sv2_for_eng).')
  const code = Object.hasOwn(NAMES, key) ? NAMES[key] : raw
  if (isRetired(code) && !allowRetired) {
    const err = new Error(`${code} is a retired course. The current one is ${CURRENT_OF[code]}. To use the retired course on purpose, add --retired (allowRetired: true in an API call).`)
    err.code = 'RETIRED_COURSE'
    throw err
  }
  return code
}

/** A course named on a tool's command line. Stops the tool on a retired code without --retired. */
function courseArg(name, allowRetired = process.argv.includes('--retired')) {
  if (!name) return name
  let code
  try { code = resolveCourse(name, { allowRetired }) } catch (e) { console.error(e.message); process.exit(2) }
  if (isRetired(code)) console.error(`Using ${code}, a retired course, because --retired was given.`)
  return code
}

const courseArgs = (list) => String(list ?? '').split(',').map((c) => c.trim()).filter(Boolean).map((c) => courseArg(c))

module.exports = { CURRENT_OF, isRetired, resolveCourse, courseArg, courseArgs }
