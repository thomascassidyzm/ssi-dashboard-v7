// services/shared/course-edit-undo.cjs
//
// Where a committed course edit's undo is kept, and how it is written: one file per event, replayed by
// POST /api/production/<course>/edit-batch {"undo_file":"<name>","apply":true}. Used by the edit door
// (production-api.cjs runCourseEdit) and by the booth's phrase swaps (voice-engine/phrase-text-swaps.cjs).

const fs = require('fs')
const path = require('path')

function courseEditUndoDir(courseCode) {
  const root = process.env.COURSE_EDIT_UNDO_DIR
    || path.dirname(require('../../tools/lib/evidence-path.cjs').evidencePath('ops/course-edit-undo/.keep'))
  const dir = path.join(root, courseCode)
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

/** Write one event's undo; returns the file NAME the edit door takes. Throws if it cannot be written. */
function writeUndoFile({ courseCode, eventId, actor = null, undoOps, extra = {} }) {
  const at = new Date().toISOString()
  const name = `${at.replace(/[:.]/g, '-')}-${eventId || 'noevent'}.json`
  const file = path.join(courseEditUndoDir(courseCode), name)
  fs.writeFileSync(file, JSON.stringify({
    course_code: courseCode, event_id: eventId || null, actor, created_at: at, ...extra,
    how_to_undo: `POST /api/production/${courseCode}/edit-batch {"undo_file":"${name}","apply":true}`,
    undo_ops: undoOps,
  }, null, 2))
  fs.chmodSync(file, 0o664)
  return name
}

module.exports = { courseEditUndoDir, writeUndoFile }
