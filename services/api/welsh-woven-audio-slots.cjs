'use strict'

// Job #83: bounded inventory, including draft woven LEGOs. No phrase joins,
// rendering, or writes. Slot IDs describe linkage, not audible clip validity.
const { readAllPages } = require('../shared/paged-read.cjs')
const COURSES = ['cym_nv2_for_eng', 'cym_sv2_for_eng']
const COLUMNS = 'id,course_code,lego_id,seed_number,lego_index,is_new,status,known_text,target_text,known_audio_id,presentation_audio_id,target1_audio_id,target2_audio_id'
const ROLES = ['known', 'presentation', 'target1', 'target2']

async function inventory(db, courseCode) {
  if (!COURSES.includes(courseCode)) throw Object.assign(new Error('Expected a Welsh v2 course'), { status: 400 })
  const rows = await readAllPages(() => db.from('course_legos').select(COLUMNS)
    .eq('course_code', courseCode).gte('seed_number', 1003).lte('seed_number', 1668), { pageSize: 250 })
  // The explicitly commissioned old North gap is separate from woven totals.
  const old = courseCode === COURSES[0]
    ? await readAllPages(() => db.from('course_legos').select(COLUMNS)
      .eq('course_code', courseCode).eq('lego_id', 'S0314L04'), { pageSize: 1 }) : []
  const describe = row => ({ ...row, missing: ROLES.filter(role => !row[`${role}_audio_id`]) })
  const slots = rows.sort((a, b) => a.seed_number - b.seed_number || a.lego_index - b.lego_index).map(describe)
  return {
    courseCode, measuredAt: new Date().toISOString(), seedRange: [1003, 1668], statusScope: 'all',
    linkageOnly: true,
    totals: { legos: slots.length, missing: Object.fromEntries(ROLES.map(role =>
      [role, slots.filter(row => row.missing.includes(role)).length])) },
    slots, oldNorth: old.map(describe),
    missingWelsh: slots.filter(row => row.missing.includes('target1') || row.missing.includes('target2')),
  }
}

function handler(getDb) {
  return async (req, res) => {
    try { res.json(await inventory(getDb(), req.params.courseCode)) }
    catch (error) { res.status(error.status || 500).json({ error: error.message }) }
  }
}
module.exports = { inventory, handler, COURSES }
