// services/shared/course-edit-ops.cjs
//
// THE ONE ENGINE behind Popty's course-edit door (job #391, 2026-10-14).
//
// Why it exists: since job #388 the agent login (agent_script) can read every
// course table and write none of them. The edits agents used to make by SQL —
// relink a slot to a clip, fix a seed/LEGO/phrase text, drop or insert a phrase,
// correct a clip's metadata, fix a gender expansion — now go through Popty, which
// resolves who is asking (content-edit-gate.cjs) and keeps an undo. This module is
// that "go through Popty": one op vocabulary, used by the single-op route, the
// batch route and the legacy PATCH lego route alike.
//
// The shape, and why:
//   - ALL ops of a request run in ONE Postgres transaction on the owner login.
//     A sweep either lands whole or not at all; there is no half-applied batch.
//   - DRY RUN IS THE SAME TRANSACTION, ROLLED BACK. The preview therefore shows
//     exactly what the database would do, triggers included (a text edit that
//     makes null_*_audio_on_text_change re-point or drop a clip shows up in the
//     dry run's "after"), rather than what this file guesses it would do.
//   - THE UNDO IS DERIVED, NOT AUTHORED: every touched row is read before and
//     after, and the undo of an update sets back every column that differs — the
//     trigger's side effects included. Undo ops are ordinary ops: post them back.
//   - Text columns are written before audio columns, in two statements, because
//     the text-change triggers re-derive the audio links from OLD.*: restoring a
//     text and its old clip in one UPDATE would let the trigger overwrite the clip.
//   - Every op may carry `expect: {column: value}` — a before-state assertion.
//     Drift aborts the whole transaction (the sweep protocol's "abort on drift").

const { hasNonExampleText } = require('../course-builder/lib/validation.cjs');
const { romanGoesStale, ROMAN_STALE_MESSAGE } = require('./roman-sync.cjs');
const spokenWords = require('./clip-spoken-words.cjs');
const legoReorder = require('./lego-reorder.cjs');
const decompositionRefresh = require('./decomposition-refresh.cjs');
const podEditOps = require('./pod-edit-ops.cjs'); // pod.speaker.rename, pod.line.text (cs #370·AN)

const MAX_OPS = 2000;

// Columns that are never set by a caller: identity, bookkeeping, triggers' own.
const NEVER_SET = new Set(['course_code', 'last_edit_event_id', 'version', 'updated_at', 'created_at']);
const AUDIO_COLS = ['known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id'];
// Ignored when diffing before/after for the undo: the database moves them itself.
const DIFF_IGNORE = new Set(['version', 'updated_at', 'last_edit_event_id', 'text_normalized']);

// What an `update` op may set, per table. Audio-slot columns are allowed on the
// content tables so an undo can put a clip back; the checked door for linking a
// clip is `audio.link`, which proves the clip speaks the row's words.
const UPDATABLE = {
  // frame_mask: the row's frames as bits, P1 = bit 0 (job #446, tools/frame-layer/v4/write-frame-masks.cjs).
  course_seeds: ['known_text', 'target_text', 'target_text_roman', 'status', 'approved_at', 'frame_mask',
    'known_audio_id', 'target1_audio_id', 'target2_audio_id'],
  course_legos: ['known_text', 'target_text', 'type', 'is_new', 'components', 'status',
    'target_text_roman', 'known_gloss_segments', 'target_lego_id',
    'known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id',
    // The hand-edit lock (database/migrations/20261124_hand_edit_lock.sql, cs #128·AL). Listed so the derived undo of a
    // fine-tuning edit puts the previous lock state back; the a0_hand_edit_lock trigger holds them for anybody who is
    // not the fine-tuning editor (runPlans handEditor), whatever this list says.
    'hand_edited_by', 'hand_edited_at', 'intro_hand_by', 'intro_hand_at', 'phrase_order_hand_by', 'phrase_order_hand_at', 'hand_edit_held'],
  course_practice_phrases: ['known_text', 'target_text', 'phrase_role', 'position', 'introduce',
    'status', 'register', 'difficulty', 'lego_id', 'connected_lego_ids', 'lego_position',
    'target_text_roman', 'metadata', 'known_gloss_segments', 'word_count', 'lego_count',
    'target_syllable_count', 'target_phrase_id', 'decomposition', 'decomposition_course_version', 'frame_mask',
    // display_tiling: the learner app's script tiles + romaji labels (n/r). Hand-correctable so a wrong label (T-544,
    // jpn S0051L01U03 'wa / muzukashii' on 'suru no ga suki?') is fixed through this door, with an undo (cs #730).
    'display_tiling',
    'known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id',
    'hand_edited_by', 'hand_edited_at', 'hand_order', 'hand_edit_held'],   // hand-edit lock, as on course_legos
  // s3_key, clip_id, id and course_code are not metadata: moving them moves the
  // file a slot plays, which is the render route's business, not this door's.
  course_audio: ['text', 'role', 'voice_id', 'origin', 'lego_id', 'language',
    'rerecord_wanted', 'word_boundaries', 'word_timings', 'duration_ms', 'sequence', 'recorded_at',
    'veracity_pass', 'veracity_reason', 'veracity_checked_at', 'veracity_checker'],
  course_gender_expansions: ['original_text', 'language', 'expanded_f', 'expanded_m', 'text_side', 'processed_at'],
};

// Insertable = any live column except NEVER_SET (an undo of a delete puts the
// whole row back, audio links, decomposition and all).
const INSERTABLE_TABLES = new Set(['course_practice_phrases', 'course_gender_expansions', 'course_legos']);
const DELETABLE_TABLES = new Set(['course_practice_phrases', 'course_gender_expansions', 'course_legos']);
// course_legos.lego_id is a GENERATED column (S<seed>L<index>): it is read, never written. So is course_audio.text_stripped
// (GENERATED ALWAYS from text_normalized): an undo that put it back failed with 428C9 "can only be updated to DEFAULT", so
// every relabel's undo was refused (course editor live check, cs #121·AK). Never in an undo's set; dropped from a stored one.
const GENERATED = { course_legos: ['lego_id'], course_audio: ['text_stripped'] };
const LEGO_TYPES = ['A', 'M'];
// What an insert's copy_of must match in its source row to be exempt from the new-row shape rules.
const COPY_CHECKED = {
  course_legos: ['seed_number', 'lego_index', 'type', 'is_new', 'known_text', 'target_text', 'components'],
  course_practice_phrases: ['seed_number', 'lego_index', 'phrase_role', 'known_text', 'target_text'],
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LEGO_ID_RE = /^S\d{4}L\d{2}$/;
const SLOTS = ['known', 'target1', 'target2', 'presentation'];

class EditOpError extends Error {
  constructor(index, message, code = 'BAD_OP') { super(`op ${index}: ${message}`); this.index = index; this.code = code; }
}

/** The op vocabulary, served by GET /api/production/:courseCode/edit-ops. */
const OP_HELP = {
  'seed.update':   { key: 'seed_number', set: UPDATABLE.course_seeds },
  'lego.update':   { key: 'lego_id (S0001L02) or id (uuid)', set: UPDATABLE.course_legos,
                     tiles: 'when target_text changes, every phrase tile in the course naming this slot is recomputed in the same transaction (results[] op "tiles.refresh"; the undo restores them). When ONLY known_text changes, nothing is re-tiled: the English gloss on blocks naming this slot is updated (op "tiles.gloss"). Same for lego.insert and lego.delete. A DRY RUN SKIPS the refresh (tiles.refresh skipped:true) unless the body carries "previewTiles": true; an apply always refreshes.' },
  'phrase.update': { key: 'phrase_id', set: UPDATABLE.course_practice_phrases },
  'phrase.insert': { row: 'full course_practice_phrases row; id must start "<course>:"',
                     copy_of: 'optional {course, id}: a verbatim copy of that course\'s phrase; may carry its empty side, refused unless seed_number/lego_index/role/texts match it' },
  'phrase.delete': { key: 'phrase_id', note: 'its course_qa_flags rows go with it' },
  'lego.insert':   { row: 'course_legos row: seed_number (the seed must exist), lego_index (free), known_text, target_text, type A|M (M needs components[]); lego_id is derived',
                     copy_of: 'optional {course, id}: a verbatim copy of that course\'s LEGO; skips the shape rules, refused unless seed_number/lego_index/type/is_new/texts/components match it',
                     note: 'structural: on a beta/released course an apply needs "tom_go". The undo is lego.delete.' },
  'lego.delete':   { key: 'lego_id (S0001L02) or id (uuid)', cascade_phrases: 'true to delete its BUILD/USE/component rows with it; otherwise refused while any remain',
                     note: 'structural: on a beta/released course an apply needs "tom_go". Clips are never deleted. The undo re-inserts the LEGO and its phrases whole.' },
  'lego.reorder':  { key: 'seed_number', order: 'every LEGO of the seed, each named once, in the NEW teaching order: lego_ids (S0012L03) or uuids',
                     moves: 'lego_index is the teaching order and lego_id is generated from it, so a reorder RELABELS the seed\'s LEGOs. Moved with them, in one transaction: the seed\'s phrases (lego_index, lego_id, and the label inside the text id …:S0012L01B01), their course_qa_flags (phrase_id, lego_id), every decomposition tile and connected_lego_ids entry anywhere in the course, course_audio.lego_id, lego_introductions, course_lego_positions, course_audio_usage. uuids, texts and audio links are untouched.',
                     never: 'learner state (lego_progress, learner_lego_metrics, learner_l1_state, course_enrollments cursors, classes / class_sessions cursors): an apply is REFUSED (LEARNER_STATE) while any row names a moved LEGO; the dry run counts them. course_round_signoffs are counted, not carried (a sign-off is a verdict on the round as it was).',
                     phrases: 'optional {"<phrase id, before or after the reorder>": "keep"|"move"|"delete"}. The dry run lists, under results[].phrases, every phrase of the seed whose basket now uses a piece of the seed taught LATER (status newly_reaches_forward) with a proposal: move (to the first basket where all its pieces are taught, as a USE phrase, QA flags following) / keep / delete; to edit one instead, add a phrase.update after this op in the same batch and mark it keep. An apply is REFUSED (PHRASES_UNDECIDED) until every newly_reaches_forward phrase has a decision. already_reached_forward / fixed_by_reorder / unchecked (no tiles) are listed for information. Decisions run in the dry run too.',
                     phrases_default: '"keep": keep every flagged phrase without naming them (the undo uses it)',
                     refusals: 'PHRASES_UNDECIDED (apply only), PHRASE_NOT_FLAGGED, MOVE_UNSUPPORTED, ORDER_MISMATCH (order is not exactly the seed\'s LEGOs), REORDER_NOOP (order is the current order), NO_SUCH_SEED, TOO_MANY_LEGOS (an index above 49 leaves no room to park), LEARNER_STATE (apply only)',
                     note: 'structural: on a beta/released course an apply needs "tom_go" (or kai_go). The undo puts moved/deleted phrases back, then runs the reverse lego.reorder by uuid.' },
  'audio.link':    { key: 'target: seed|lego|phrase + seed_number|lego_id|phrase_id', slot: SLOTS,
                     audio_id: 'course_audio id, or null to unlink',
                     note: 'refused unless the clip speaks the row\'s words (normalize_text); allow_text_mismatch:true overrides. presentation is exempt.' },
  'audio.update':  { key: 'audio_id', set: UPDATABLE.course_audio,
                     pin: 'a rerecord_wanted with pin_top:true (\'Record these first\') is refused without reason: one short line (max 80) the reader sees under the line; longer account in reason_detail; pinned_at (ISO date) stamped today when absent (cs #633·AQ)' },
  'audio.spoken':  { key: 'audio_id', spoken_text: 'the words the clip SAYS where they differ from its text (or null to remove)', basis: 'the evidence', note: 'clip_spoken_text, pinned to the clip\'s current audio_revision; every reuse path then refuses the clip for its text (cs #160·AI)' },
  'gender.update': { key: 'id', set: UPDATABLE.course_gender_expansions },
  'gender.insert': { row: 'course_gender_expansions row (id optional)' },
  'gender.delete': { key: 'id' },
  'qaflag.restore': { row: 'a course_qa_flags row as read before a phrase.delete; phrase_id must start "<course>:"', note: 'written by the undo of a phrase delete, so the flags come back with the phrase' },
  ...podEditOps.POD_OP_HELP,
  common: { expect: '{column: value} before-state assertion; drift aborts the whole request' },
};

/**
 * A PIN CARRIES ITS REASON (Aran, 2026-12-07, cs #633·AQ: "Y" to showing why a line is back on 'Record these
 * first'). A re-record want with `pin_top: true` puts a line at the top of a reader's booth; the booth draws
 * `reason` under it as "<reason> · <D Mon>" so a pinned line never looks like a bug (#627·AQ found 12 deliberate
 * pins with nothing saying why). So a pin is refused without a short plain `reason` (the booth line; a longer
 * account goes in `reason_detail`), and is stamped `pinned_at` (ISO date, today UTC) when it carries none.
 * An undo (restore:true) puts a want back exactly as it was and is never checked. Returns the want to write.
 */
const PIN_REASON_MAX = 80;
function checkPin(want, index, today = new Date().toISOString().slice(0, 10)) {
  if (!want || typeof want !== 'object' || want.pin_top !== true) return want;
  const reason = typeof want.reason === 'string' ? want.reason.trim() : '';
  if (!reason) throw new EditOpError(index, 'a pin (rerecord_wanted.pin_top) needs rerecord_wanted.reason: one short plain line the reader sees under the pinned line, e.g. "Built-in mic, Tom judged unusable"', 'PIN_NEEDS_REASON');
  if (reason.length > PIN_REASON_MAX) throw new EditOpError(index, `a pin's reason is the one line the reader sees (max ${PIN_REASON_MAX} characters, this is ${reason.length}); put the longer account in rerecord_wanted.reason_detail`, 'PIN_REASON_TOO_LONG');
  if (want.pinned_at != null && !(typeof want.pinned_at === 'string' && /^\d{4}-\d{2}-\d{2}/.test(want.pinned_at) && !Number.isNaN(Date.parse(want.pinned_at)))) {
    throw new EditOpError(index, 'rerecord_wanted.pinned_at must be an ISO date (2026-12-02) when given', 'PIN_BAD_DATE');
  }
  return { ...want, reason, pinned_at: want.pinned_at || today };
}

/** Resolve one op into { table, kind, where, set|row, ... }. Pure; throws EditOpError. */
function planOp(op, index, courseCode) {
  if (!op || typeof op !== 'object') throw new EditOpError(index, 'not an object');
  const name = op.op;
  const expect = op.expect && typeof op.expect === 'object' ? op.expect : null;
  const base = { index, name, expect, restore: op.restore === true };

  const needSet = (table) => {
    // A generated column is the database's to move: an undo stored before cs #121·AK may still carry one, so drop it.
    const set = op.set && typeof op.set === 'object'
      ? Object.fromEntries(Object.entries(op.set).filter(([c]) => !(GENERATED[table] || []).includes(c))) : op.set;
    if (!set || typeof set !== 'object' || !Object.keys(set).length) throw new EditOpError(index, `${name} needs a non-empty "set"`);
    const bad = Object.keys(set).filter(c => !UPDATABLE[table].includes(c));
    if (bad.length) throw new EditOpError(index, `${name} cannot set ${bad.join(', ')} (allowed: ${UPDATABLE[table].join(', ')})`);
    for (const c of ['known_text', 'target_text']) {
      if (c in set && table !== 'course_audio' && (typeof set[c] !== 'string' || !set[c].trim() || hasNonExampleText(set[c]))) {
        throw new EditOpError(index, `${c} must be plain speakable text: no brackets, (notes) or slash-separated alternatives`, 'NON_EXAMPLE_TEXT');
      }
    }
    return set;
  };

  switch (name) {
    case 'seed.update': {
      const n = Number(op.seed_number);
      if (!Number.isInteger(n) || n < 1) throw new EditOpError(index, 'seed.update needs seed_number');
      return { ...base, table: 'course_seeds', kind: 'update', where: { course_code: courseCode, seed_number: n }, set: needSet('course_seeds') };
    }
    case 'lego.update': {
      return { ...base, table: 'course_legos', kind: 'update', where: legoWhere(op, index, courseCode), set: needSet('course_legos') };
    }
    case 'phrase.update': {
      return { ...base, table: 'course_practice_phrases', kind: 'update', where: phraseWhere(op, index, courseCode), set: needSet('course_practice_phrases') };
    }
    case 'lego.insert': {
      const row = op.row;
      if (!row || typeof row !== 'object') throw new EditOpError(index, 'lego.insert needs "row"');
      const seedN = Number(row.seed_number), idx = Number(row.lego_index);
      if (!Number.isInteger(seedN) || seedN < 1) throw new EditOpError(index, 'lego.insert row.seed_number must be a positive integer');
      if (!Number.isInteger(idx) || idx < 1) throw new EditOpError(index, 'lego.insert row.lego_index must be a positive integer');
      // A row that carries its `id` is a RESTORE (the undo of lego.delete puts back exactly what was there,
      // legacy values and all); only a NEW LEGO is held to the content shape.
      const restoring = row.id !== undefined;
      // A VERBATIM COPY of an existing LEGO in another course (job #519: gle_for_eng into its draft
      // copy) is exempt from the new-LEGO shape rules for the same reason a restore is: it re-states
      // a row that already exists, legacy shape and all (gle_for_eng has 52 M LEGOs with no
      // components). The exemption is not taken on trust — runPlans() reads the named source row in
      // the same transaction and refuses (COPY_MISMATCH) unless its content columns are identical.
      let copyOf = null;
      if (op.copy_of !== undefined) {
        const c = op.copy_of;
        if (!c || typeof c !== 'object' || typeof c.course !== 'string' || !c.course || c.course === courseCode || !UUID_RE.test(String(c.id || ''))) {
          throw new EditOpError(index, 'lego.insert copy_of must be {course: <another course code>, id: <its course_legos uuid>}');
        }
        if (restoring) throw new EditOpError(index, 'lego.insert: copy_of and row.id cannot be combined (a copy gets a new id)');
        copyOf = { course: c.course, id: String(c.id) };
      }
      if (typeof row.target_text !== 'string' || !row.target_text.trim()) throw new EditOpError(index, 'lego.insert row.target_text is required');
      if (!restoring && !copyOf) {
        for (const c of ['known_text', 'target_text']) {
          if (typeof row[c] !== 'string' || !row[c].trim()) throw new EditOpError(index, `lego.insert row.${c} is required`);
          if (hasNonExampleText(row[c])) throw new EditOpError(index, `${c} must be plain speakable text: no brackets, (notes) or slash-separated alternatives`, 'NON_EXAMPLE_TEXT');
        }
        if (!LEGO_TYPES.includes(row.type)) throw new EditOpError(index, `lego.insert row.type must be one of ${LEGO_TYPES.join(', ')}`);
        if (row.type === 'M' && !(Array.isArray(row.components) && row.components.length)) throw new EditOpError(index, 'an M LEGO needs a non-empty components[] (its tiling parts)');
      }
      if (row.lego_id !== undefined && row.lego_id !== legoIdOf(seedN, idx)) throw new EditOpError(index, `row.lego_id is derived from seed_number + lego_index (${legoIdOf(seedN, idx)}); leave it out`);
      if (row.id !== undefined && !UUID_RE.test(String(row.id))) throw new EditOpError(index, 'lego.insert row.id must be a uuid when given');
      return { ...base, table: 'course_legos', kind: 'insert', structural: true, row: stripNeverSet(row, 'course_legos'),
        key: { seed_number: seedN, lego_index: idx }, courseCode, ...(copyOf ? { copyOf } : {}) };
    }
    case 'lego.delete': {
      return { ...base, table: 'course_legos', kind: 'delete', structural: true, cascadePhrases: op.cascade_phrases === true, where: legoWhere(op, index, courseCode) };
    }
    case 'phrase.delete': {
      return { ...base, table: 'course_practice_phrases', kind: 'delete', where: phraseWhere(op, index, courseCode) };
    }
    case 'phrase.insert': {
      const row = op.row;
      if (!row || typeof row !== 'object') throw new EditOpError(index, 'phrase.insert needs "row"');
      if (typeof row.id !== 'string' || !hasPhraseIdPrefix(row.id, courseCode)) {
        throw new EditOpError(index, `phrase.insert row.id must start "${courseCode}:"`);
      }
      // copy_of (job #519): a verbatim copy of another course's phrase may carry that row's legacy
      // empty side (gle_for_eng S0014L02C01, a component with no known text); runPlans() proves it verbatim.
      let copyOf = null;
      if (op.copy_of !== undefined) {
        const c = op.copy_of;
        if (!c || typeof c !== 'object' || typeof c.course !== 'string' || !c.course || c.course === courseCode || typeof c.id !== 'string' || !c.id.startsWith(`${c.course}:`)) {
          throw new EditOpError(index, 'phrase.insert copy_of must be {course: <another course code>, id: <its phrase id>}');
        }
        copyOf = { course: c.course, id: c.id };
      }
      for (const c of copyOf ? ['seed_number', 'lego_index', 'phrase_role'] : ['seed_number', 'lego_index', 'known_text', 'target_text', 'phrase_role']) {
        if (row[c] === undefined || row[c] === null || row[c] === '') throw new EditOpError(index, `phrase.insert row.${c} is required`);
      }
      for (const c of ['known_text', 'target_text']) {
        if (hasNonExampleText(row[c])) throw new EditOpError(index, `${c} must be plain speakable text`, 'NON_EXAMPLE_TEXT');
      }
      return { ...base, table: 'course_practice_phrases', kind: 'insert', row: stripNeverSet(row, 'course_practice_phrases'), key: { id: row.id }, courseCode, ...(copyOf ? { copyOf } : {}) };
    }
    case 'lego.reorder': {
      const n = Number(op.seed_number);
      if (!Number.isInteger(n) || n < 1) throw new EditOpError(index, 'lego.reorder needs seed_number');
      if (!Array.isArray(op.order) || op.order.length < 2) throw new EditOpError(index, 'lego.reorder needs "order": the seed\'s LEGOs (lego_id or uuid) in the new order', 'ORDER_MISMATCH');
      const order = op.order.map(String);
      const bad = order.filter(x => !UUID_RE.test(x) && !LEGO_ID_RE.test(x));
      if (bad.length) throw new EditOpError(index, `lego.reorder order entries must be lego_ids (S0012L03) or uuids; not: ${bad.join(', ')}`, 'ORDER_MISMATCH');
      const phrases = op.phrases === undefined ? {} : op.phrases;
      if (!phrases || typeof phrases !== 'object' || Array.isArray(phrases)) throw new EditOpError(index, 'lego.reorder "phrases" must be {"<phrase id>": "keep"|"move"|"delete"}');
      const badAct = Object.entries(phrases).filter(([, v]) => !legoReorder.PHRASE_ACTIONS.includes(v));
      if (badAct.length) throw new EditOpError(index, `lego.reorder phrase decisions must be ${legoReorder.PHRASE_ACTIONS.join('|')}; not: ${badAct.map(([k, v]) => `${k}=${v}`).join(', ')}`);
      if (op.phrases_default !== undefined && op.phrases_default !== 'keep') throw new EditOpError(index, 'lego.reorder phrases_default may only be "keep"');
      return { ...base, table: 'course_legos', kind: 'reorder', structural: true, where: { course_code: courseCode, seed_number: n }, order,
        phrases, phrasesDefault: op.phrases_default === 'keep' ? 'keep' : null };
    }
    case 'audio.link': {
      const slot = op.slot;
      if (!SLOTS.includes(slot)) throw new EditOpError(index, `audio.link slot must be one of ${SLOTS.join(', ')}`);
      const audioId = op.audio_id === undefined ? undefined : op.audio_id;
      if (audioId !== null && !(typeof audioId === 'string' && UUID_RE.test(audioId))) {
        throw new EditOpError(index, 'audio.link audio_id must be a course_audio uuid, or null to unlink');
      }
      let table, where;
      if (op.target === 'seed') {
        if (slot === 'presentation') throw new EditOpError(index, 'a seed has no presentation slot');
        const n = Number(op.seed_number);
        if (!Number.isInteger(n) || n < 1) throw new EditOpError(index, 'audio.link on a seed needs seed_number');
        table = 'course_seeds'; where = { course_code: courseCode, seed_number: n };
      } else if (op.target === 'lego') {
        table = 'course_legos'; where = legoWhere(op, index, courseCode);
      } else if (op.target === 'phrase') {
        table = 'course_practice_phrases'; where = phraseWhere(op, index, courseCode);
      } else {
        throw new EditOpError(index, 'audio.link target must be seed, lego or phrase');
      }
      return { ...base, table, kind: 'update', where, set: { [`${slot}_audio_id`]: audioId },
        link: { slot, audioId, allowTextMismatch: op.allow_text_mismatch === true } };
    }
    case 'audio.update': {
      if (!UUID_RE.test(String(op.audio_id || ''))) throw new EditOpError(index, 'audio.update needs audio_id (uuid)');
      const set = needSet('course_audio');
      if (!base.restore && set.rerecord_wanted) set.rerecord_wanted = checkPin(set.rerecord_wanted, index);
      return { ...base, table: 'course_audio', kind: 'update', where: { course_code: courseCode, id: op.audio_id }, set };
    }
    case 'audio.spoken': {
      // The words a clip SAYS where they are not its label (clip_spoken_text; cs #160·AI, shared/clip-spoken-words.cjs).
      // spoken_text null removes the verdict. The verdict is pinned to the clip's CURRENT audio_revision, read in the
      // transaction; a later re-record makes it stale and every reuse path ignores it again.
      if (!UUID_RE.test(String(op.audio_id || ''))) throw new EditOpError(index, 'audio.spoken needs audio_id (uuid)');
      const spoken = op.spoken_text === null ? null : (typeof op.spoken_text === 'string' && op.spoken_text.trim() ? op.spoken_text : undefined);
      if (spoken === undefined) throw new EditOpError(index, 'audio.spoken needs spoken_text (the words the clip says), or null to remove the verdict');
      if (spoken !== null && !(typeof op.basis === 'string' && op.basis.trim())) throw new EditOpError(index, 'audio.spoken needs basis: the evidence for the spoken words');
      return { ...base, table: 'clip_spoken_text', kind: 'spoken', where: { course_code: courseCode, id: op.audio_id },
        audioId: op.audio_id, spokenText: spoken, basis: spoken === null ? null : op.basis };
    }
    case 'gender.update': {
      if (!UUID_RE.test(String(op.id || ''))) throw new EditOpError(index, 'gender.update needs id (uuid)');
      return { ...base, table: 'course_gender_expansions', kind: 'update', where: { course_code: courseCode, id: op.id }, set: needSet('course_gender_expansions') };
    }
    case 'gender.delete': {
      if (!UUID_RE.test(String(op.id || ''))) throw new EditOpError(index, 'gender.delete needs id (uuid)');
      return { ...base, table: 'course_gender_expansions', kind: 'delete', where: { course_code: courseCode, id: op.id } };
    }
    case 'gender.insert': {
      const row = op.row;
      if (!row || typeof row !== 'object' || !row.original_text) throw new EditOpError(index, 'gender.insert needs row.original_text');
      if (row.id !== undefined && !UUID_RE.test(String(row.id))) throw new EditOpError(index, 'gender.insert row.id must be a uuid when given');
      return { ...base, table: 'course_gender_expansions', kind: 'insert', row: stripNeverSet(row, 'course_gender_expansions'), key: row.id ? { id: row.id } : null, courseCode };
    }
    case 'qaflag.restore': {
      const row = op.row;
      if (!row || typeof row !== 'object' || typeof row.phrase_id !== 'string' || !hasPhraseIdPrefix(row.phrase_id, courseCode)) {
        throw new EditOpError(index, `qaflag.restore needs row.phrase_id starting "${courseCode}:"`);
      }
      return { ...base, table: 'course_qa_flags', kind: 'insert', row: stripNeverSet(row, 'course_qa_flags'), key: null, courseCode };
    }
    case 'pod.speaker.rename':
    case 'pod.line.respell':
    case 'pod.line.text':
    case 'pod.cast.set': // cs #389·AN: a whole pod cast, any number of voices (pod-edit-ops.cjs)
    case 'pod.speaker.voice':
    case 'pod.line.words':
      return { ...base, ...podEditOps.planPodOp(op, index, courseCode, EditOpError) };
    default:
      throw new EditOpError(index, `unknown op "${name}" (known: ${Object.keys(OP_HELP).filter(k => k !== 'common').join(', ')})`);
  }
}

function legoWhere(op, index, courseCode) {
  if (op.id && UUID_RE.test(String(op.id))) return { course_code: courseCode, id: op.id };
  if (LEGO_ID_RE.test(String(op.lego_id || ''))) return { course_code: courseCode, lego_id: op.lego_id };
  throw new EditOpError(index, `${op.op} needs lego_id like S0001L02 (or the row uuid as id)`);
}
// Legacy phrase-id prefixes, accepted as aliases of the course code (ticket 9abad0ac, 2026-10-19).
// ell_for_eng's phrases were minted as "el_for_eng:S…" and keep those ids — they are never
// migrated. Either spelling names the same row: the lookup tries the id as given, then its alias.
const PHRASE_ID_PREFIX_ALIASES = { ell_for_eng: ['el_for_eng'] };
const phraseIdPrefixes = (courseCode) => [courseCode, ...(PHRASE_ID_PREFIX_ALIASES[courseCode] || [])];
const hasPhraseIdPrefix = (id, courseCode) => phraseIdPrefixes(courseCode).some(p => String(id).startsWith(`${p}:`));
/** The other spellings of a phrase id under its course's aliases, as given first. */
function phraseIdSpellings(id, courseCode) {
  const prefix = phraseIdPrefixes(courseCode).find(p => id.startsWith(`${p}:`));
  if (!prefix) return [id];
  const rest = id.slice(prefix.length);
  return [id, ...phraseIdPrefixes(courseCode).filter(p => p !== prefix).map(p => p + rest)];
}
function phraseWhere(op, index, courseCode) {
  const id = String(op.phrase_id || '');
  if (!hasPhraseIdPrefix(id, courseCode)) throw new EditOpError(index, `${op.op} needs phrase_id starting "${courseCode}:"`);
  return { course_code: courseCode, id };
}
const legoIdOf = (seed, index) => `S${String(seed).padStart(4, '0')}L${String(index).padStart(2, '0')}`;
function stripNeverSet(row, table) {
  const out = {};
  const generated = GENERATED[table] || [];
  for (const [k, v] of Object.entries(row)) if ((!NEVER_SET.has(k) || k === 'created_at') && !generated.includes(k)) out[k] = v;
  return out;
}

/** Validate a whole request before any database work. Returns plans or throws. */
function planOps(ops, courseCode) {
  if (!Array.isArray(ops) || !ops.length) throw new EditOpError(-1, '"ops" must be a non-empty array');
  if (ops.length > MAX_OPS) throw new EditOpError(-1, `at most ${MAX_OPS} ops per request (got ${ops.length})`);
  return ops.map((op, i) => planOp(op, i, courseCode));
}

// ─── SQL ────────────────────────────────────────────────────────────────────

function q(ident) { return `"${String(ident).replace(/"/g, '""')}"`; }

/** Column types, read once per transaction: json/jsonb values are stringified, arrays passed as arrays. */
async function columnTypes(client, table) {
  const { rows } = await client.query(
    `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`, [table]);
  return new Map(rows.map(r => [r.column_name, r.data_type]));
}
function paramValue(types, col, v) {
  const t = types.get(col);
  if (v !== null && v !== undefined && (t === 'json' || t === 'jsonb')) return JSON.stringify(v);
  return v;
}

function whereSql(where, params) {
  return Object.entries(where).map(([c, v]) => { params.push(v); return `${q(c)} = $${params.length}`; }).join(' AND ');
}

async function selectRow(client, table, where, { lock = false } = {}) {
  const params = [];
  const sql = `SELECT * FROM ${q(table)} WHERE ${whereSql(where, params)}${lock ? ' FOR UPDATE' : ''}`;
  const { rows } = await client.query(sql, params);
  return rows;
}

async function updateRow(client, types, table, where, set) {
  if (!Object.keys(set).length) return;
  const params = [];
  const assigns = Object.entries(set).map(([c, v]) => {
    if (!types.has(c)) throw new Error(`${table} has no column ${c}`);
    params.push(paramValue(types, c, v)); return `${q(c)} = $${params.length}`;
  });
  const sql = `UPDATE ${q(table)} SET ${assigns.join(', ')} WHERE ${whereSql(where, params)}`;
  await client.query(sql, params);
}

function same(a, b) {
  if (a instanceof Date) a = a.toISOString();
  if (b instanceof Date) b = b.toISOString();
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) return a == b; // null ~ undefined
  if (typeof a === 'object' || typeof b === 'object') return JSON.stringify(a) === JSON.stringify(b);
  return String(a) === String(b);
}

/** The undo op that turns `after` back into `before` for one row. */
// QUESTION TWINS (cs #273, Tom testing Easy mode 2026-12-01): "how do you feel at the moment" and "how do you feel at the
// moment?" in one LEGO are ONE phrase, not two. A practice row whose texts differ from a BUILD/USE sibling in the same
// LEGO only by a leading "¿" or a trailing "?" (and the space before it) is refused, insert or text edit alike; give the
// row the sibling's exact words instead, or delete it. An undo carries restore:true and may put back what it removed.
const questionTwinKey = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/^¿\s*/, '').replace(/\s*[?？]+$/, '').trim();
async function assertNoQuestionTwin(client, courseCode, row, index) {
  if (!['build', 'use'].includes(row.phrase_role) || row.seed_number == null || row.lego_index == null) return;
  const { rows } = await client.query(
    `SELECT id, known_text, target_text FROM course_practice_phrases
      WHERE course_code = $1 AND seed_number = $2 AND lego_index = $3 AND phrase_role IN ('build', 'use') AND id <> $4`,
    [courseCode, row.seed_number, row.lego_index, String(row.id || '')]);
  const kk = questionTwinKey(row.known_text), tk = questionTwinKey(row.target_text);
  const twin = rows.find((r) => questionTwinKey(r.known_text) === kk && questionTwinKey(r.target_text) === tk
    && !(r.known_text === row.known_text && r.target_text === row.target_text));
  if (twin) throw new EditOpError(index, `"${row.target_text}" differs from ${twin.id} "${twin.target_text}" only by a question mark: one phrase, so use its exact words or delete this row`, 'QUESTION_TWIN');
}

function undoFor(plan, before, after, opName) {
  const keyOf = (row) => plan.table === 'course_practice_phrases' ? { phrase_id: row.id }
    : plan.table === 'course_seeds' ? { seed_number: row.seed_number }
    : plan.table === 'course_legos' ? { id: row.id }
    : plan.table === 'course_audio' ? { audio_id: row.id }
    : { id: row.id };
  const updOp = { course_seeds: 'seed.update', course_legos: 'lego.update', course_practice_phrases: 'phrase.update',
    course_audio: 'audio.update', course_gender_expansions: 'gender.update' }[plan.table];
  const insOp = { course_practice_phrases: 'phrase.insert', course_gender_expansions: 'gender.insert', course_legos: 'lego.insert' }[plan.table];
  const delOp = { course_practice_phrases: 'phrase.delete', course_gender_expansions: 'gender.delete', course_legos: 'lego.delete' }[plan.table];

  if (plan.table === 'course_qa_flags') return null; // a restored flag is undone by deleting its phrase again
  if (!before && after) return { op: delOp, ...keyOf(after), ...(plan.table === 'course_legos' ? { lego_id: undefined } : {}) };
  if (before && !after) return { op: insOp, row: stripNeverSet(before, plan.table) };
  const set = {};
  const allowed = new Set(UPDATABLE[plan.table]);
  for (const c of Object.keys(before)) {
    if (DIFF_IGNORE.has(c) || !allowed.has(c)) continue;
    if (!same(before[c], after[c])) set[c] = before[c] instanceof Date ? before[c].toISOString() : before[c];
  }
  if (!Object.keys(set).length) return null;
  // An audio undo puts a want back exactly as it was, an old pin with no reason included (checkPin skips a restore).
  return { op: updOp, ...keyOf(after), set, ...(plan.table === 'course_audio' ? { restore: true } : {}) };
}

/**
 * Run planned ops in one transaction.
 *
 * @param {Object} args
 * @param {() => Promise<pg.Client>} args.connect   returns a CONNECTED client
 * @param {string}  args.courseCode
 * @param {Array}   args.plans       from planOps()
 * @param {boolean} args.apply       false → roll back (dry run)
 * @param {boolean} [args.previewTiles]  dry run only: also run the tile refresh (cs #945). An apply always refreshes.
 * @param {() => Promise<string>} [args.eventId]  called once, only when applying; its id is stamped on content rows
 * @returns {Promise<{applied, results, undo_ops, touched}>}
 */
async function runPlans({ connect, courseCode, plans, apply, eventId, approval = null, previewTiles = false, handEditor = null }) {
  const trigApproval = triggerApprovalFor(approval); // throws BAD_APPROVAL before any connection is opened
  const client = await connect();
  const results = [];
  const undo = [];
  const touched = { seed_numbers: new Set(), lego_ids: new Set(), phrase_ids: new Set(), audio_ids: new Set(), legos: false, audio_slots: false };
  // Tiles follow the LEGO (cs #937): slots whose LEGO this batch changed (text edit, delete, insert),
  // and phrases whose decomposition the batch set itself or deleted (never second-guessed).
  const changedSlots = new Set();
  const retiled = new Set();
  const glossSlots = new Map(); // slot -> {from, to}: English-only LEGO edits (gloss refresh, no re-tile)
  const twinChecks = []; // cs #273: phrases to judge for question twins once every op of the batch has run
  const decompositionDecided = new Set();
  let committed = false;
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL statement_timeout = '60s'`);
    // Kai's/Tom's human-take grant: transaction-local (is_local=true), so it dies with this COMMIT/ROLLBACK and cannot leak to a pooled connection.
    if (trigApproval) {
      await client.query(`SELECT set_config('popty.tom_human_take_approval', $1, true)`, [trigApproval]);
      console.log(`[human-take] approval by ${approverOf(approval)} on edit-batch ${courseCode}: ${approval}`);
    }
    // THE FINE-TUNING EDITOR DECLARES ITSELF (cs #128·AL). Transaction-local like the grant above: the a0_hand_edit_lock
    // trigger lets this transaction — and only a transaction that says this — write a hand-locked row, and stamps the
    // lock on the rows it changes. Only services/course-editor/course-editor-router.cjs passes it, after checking the
    // caller is a fine-tuning editor (Aran).
    if (handEditor) await client.query(`SELECT set_config('popty.fine_tune_editor', $1, true)`, [String(handEditor)]);
    const evId = apply && eventId ? await eventId() : null;
    const typesCache = new Map();
    const types = async (t) => { if (!typesCache.has(t)) typesCache.set(t, await columnTypes(client, t)); return typesCache.get(t); };

    for (const plan of plans) {
      if (plan.kind === 'spoken') {
        // audio.spoken: the clip must be this course's; expect asserts against the CLIP row (e.g. {text, audio_revision}).
        const clip = (await selectRow(client, 'course_audio', plan.where, { lock: true }))[0];
        if (!clip) throw new EditOpError(plan.index, `audio.spoken: no course_audio row ${plan.audioId} in ${courseCode}`, 'NOT_FOUND');
        if (plan.expect) {
          const drift = Object.entries(plan.expect).filter(([c, v]) => !same(clip[c], v));
          if (drift.length) throw new EditOpError(plan.index, `before-state drift on ${drift.map(([c, v]) => `${c} (expected ${JSON.stringify(v)}, found ${JSON.stringify(clip[c])})`).join('; ')}`, 'DRIFT');
        }
        const before = (await selectRow(client, 'clip_spoken_text', { audio_id: clip.id }, { lock: true }))[0] || null;
        let after = null;
        if (plan.spokenText === null) {
          await client.query(`DELETE FROM clip_spoken_text WHERE audio_id = $1`, [clip.id]);
        } else {
          const { rows } = await client.query(
            `INSERT INTO clip_spoken_text (audio_id, spoken_text, basis, audio_revision, checked_at) VALUES ($1, $2, $3, $4, now())
             ON CONFLICT (audio_id) DO UPDATE SET spoken_text = EXCLUDED.spoken_text, basis = EXCLUDED.basis,
               audio_revision = EXCLUDED.audio_revision, checked_at = EXCLUDED.checked_at RETURNING *`,
            [clip.id, plan.spokenText, plan.basis, clip.audio_revision ?? 1]);
          after = rows[0];
        }
        touched.audio_ids.add(clip.id);
        const changed = !(before && after && before.spoken_text === after.spoken_text && before.basis === after.basis && Number(before.audio_revision) === Number(after.audio_revision)) && !(!before && !after);
        const u = !changed ? null : before
          ? { op: 'audio.spoken', audio_id: clip.id, spoken_text: before.spoken_text, basis: before.basis }
          : { op: 'audio.spoken', audio_id: clip.id, spoken_text: null };
        if (u) undo.unshift(u);
        results.push({ index: plan.index, op: plan.name, key: { audio_id: clip.id }, clip_text: clip.text, audio_revision: clip.audio_revision, before, after, changed });
        continue;
      }
      if (plan.kind === 'pod') {
        // Pod edits (pod-edit-ops.cjs): each refuses inside this transaction, so a refusal rolls back the whole batch.
        const r = await podEditOps.runPodOp(client, plan, courseCode, { evId, apply,
          fail: (i, msg, code) => { throw new EditOpError(i, msg, code); } });
        undo.unshift(...r.undo_ops);
        results.push({ index: plan.index, op: plan.name, key: plan.podId ? { pod_id: plan.podId } : { line_id: plan.lineId }, ...r.result, changed: r.changed });
        continue;
      }
      if (plan.kind === 'reorder') {
        // A REORDER MOVES HAND-EDITED ROWS ON PURPOSE (Tom's Watson's impact check #129·AL, verified 2026-11-24): the
        // a0_hand_edit_lock trigger refuses to move a hand-edited or hand-placed LEGO/phrase unless the transaction names
        // the path that must. Declared for this op only, and every row it moves logs it (hand_lock_overrides); a no-op
        // before the lock migration exists. Cleared after, so the batch's other ops never inherit it.
        await client.query(`SELECT set_config('popty.hand_lock_override', $1, true)`,
          [`lego.reorder seed ${plan.where.seed_number} (course-edit door${evId ? `, event ${evId}` : ''})`]);
        let r;
        try {
          r = await legoReorder.runReorder(client, plan, courseCode, { evId, apply, types,
            fail: (msg, code) => { throw new EditOpError(plan.index, msg, code); } });
        } finally {
          // A failed statement aborts the transaction; the reset then fails too, harmlessly (it is rolled back anyway).
          await client.query(`SELECT set_config('popty.hand_lock_override', '', true)`).catch(() => {});
        }
        touched.legos = true;
        touched.seed_numbers.add(plan.where.seed_number);
        for (const id of r.lego_ids) touched.lego_ids.add(id);
        for (const id of r.phrase_ids) touched.phrase_ids.add(id);
        undo.unshift(...r.undo_ops);
        results.push({ index: plan.index, op: plan.name, key: plan.where, ...r.result, changed: true });
        continue;
      }
      const t = await types(plan.table);
      let before = null, after = null, cascadeUndo = null;

      if (plan.kind === 'insert') {
        const row = { ...plan.row, ...(t.has('course_code') ? { course_code: courseCode } : {}) };
        if (plan.table === 'course_practice_phrases' && evId) row.last_edit_event_id = evId;
        const cols = Object.keys(row);
        const bad = cols.filter(c => !t.has(c));
        if (bad.length) throw new EditOpError(plan.index, `${plan.table} has no column ${bad.join(', ')}`);
        if (plan.key) {
          const exists = await selectRow(client, plan.table, { course_code: courseCode, ...plan.key });
          if (exists.length) throw new EditOpError(plan.index, `${plan.name}: ${JSON.stringify(plan.key)} already exists`, 'EXISTS');
        }
        if (plan.name === 'lego.insert') {
          // The seed must be there to carry it, and the slot (seed, index) must be free — an id is never reused.
          const seed = await selectRow(client, 'course_seeds', { course_code: courseCode, seed_number: row.seed_number });
          if (!seed.length) throw new EditOpError(plan.index, `lego.insert: ${courseCode} has no seed ${row.seed_number}; a LEGO needs its seed`, 'NO_SUCH_SEED');
          const taken = await selectRow(client, 'course_legos', { course_code: courseCode, seed_number: row.seed_number, lego_index: row.lego_index });
          if (taken.length) throw new EditOpError(plan.index, `lego.insert: ${legoIdOf(row.seed_number, row.lego_index)} already exists`, 'EXISTS');
        }
        if (plan.copyOf) {
          const src = (await selectRow(client, plan.table, { course_code: plan.copyOf.course, id: plan.copyOf.id }))[0];
          if (!src) throw new EditOpError(plan.index, `${plan.name} copy_of: ${plan.copyOf.course} has no row ${plan.copyOf.id}`, 'COPY_MISMATCH');
          const differ = COPY_CHECKED[plan.table].filter(c => !same(src[c] ?? null, row[c] ?? null));
          if (differ.length) throw new EditOpError(plan.index, `${plan.name} copy_of: not a verbatim copy of ${plan.copyOf.course} ${src.lego_id || src.id} (${differ.join(', ')} differ)`, 'COPY_MISMATCH');
        }
        if (plan.table === 'course_practice_phrases' && !plan.restore) twinChecks.push({ id: row.id, index: plan.index });
        // Text first, audio links after (see header): an insert has no OLD, but the
        // phrase trigger refusing component presentation binds still reads NEW.
        const params = cols.map(c => paramValue(t, c, row[c]));
        const { rows } = await client.query(
          `INSERT INTO ${q(plan.table)} (${cols.map(q).join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`, params);
        after = rows[0];
      } else {
        let rows = await selectRow(client, plan.table, plan.where, { lock: true });
        if (rows.length === 0 && plan.table === 'course_practice_phrases' && plan.where.id) {
          for (const alt of phraseIdSpellings(plan.where.id, courseCode).slice(1)) {
            rows = await selectRow(client, plan.table, { ...plan.where, id: alt }, { lock: true });
            if (rows.length) { plan.where = { ...plan.where, id: alt }; break; }
          }
        }
        if (rows.length === 0) throw new EditOpError(plan.index, `${plan.name}: no row ${JSON.stringify(plan.where)}`, 'NOT_FOUND');
        if (rows.length > 1) throw new EditOpError(plan.index, `${plan.name}: ${rows.length} rows match ${JSON.stringify(plan.where)}; refusing`, 'AMBIGUOUS');
        before = rows[0];
        if (plan.expect) {
          const drift = Object.entries(plan.expect).filter(([c, v]) => !same(before[c], v));
          if (drift.length) {
            throw new EditOpError(plan.index, `before-state drift on ${drift.map(([c, v]) => `${c} (expected ${JSON.stringify(v)}, found ${JSON.stringify(before[c])})`).join('; ')}`, 'DRIFT');
          }
        }
        const where = { id: before.id };

        if (plan.kind === 'delete' && plan.table === 'course_legos') {
          // A LEGO with phrases under it is refused unless the caller says the phrases go with it.
          const kids = await selectRow(client, 'course_practice_phrases',
            { course_code: courseCode, seed_number: before.seed_number, lego_index: before.lego_index }, { lock: true });
          if (kids.length && !plan.cascadePhrases) {
            const by = {}; for (const k of kids) by[k.phrase_role] = (by[k.phrase_role] || 0) + 1;
            throw new EditOpError(plan.index, `lego.delete: ${before.lego_id} still has ${kids.length} phrase row(s) (${JSON.stringify(by)}); delete them first or send "cascade_phrases": true`, 'LEGO_HAS_PHRASES');
          }
          const kidFlags = [];
          for (const k of kids) {
            kidFlags.push(...await selectRow(client, 'course_qa_flags', { phrase_id: k.id }));
            await client.query(`DELETE FROM course_qa_flags WHERE phrase_id = $1`, [k.id]);
            await client.query(`DELETE FROM course_practice_phrases WHERE id = $1`, [k.id]);
            touched.phrase_ids.add(k.id);
          }
          await client.query(`DELETE FROM course_legos WHERE id = $1`, [before.id]);
          after = null;
          // Undo order matters: the LEGO goes back before its phrases.
          cascadeUndo = [{ op: 'lego.insert', row: stripNeverSet(before, 'course_legos') },
            ...kids.map(k => ({ op: 'phrase.insert', row: stripNeverSet(k, 'course_practice_phrases') })),
            ...kidFlags.map(f => ({ op: 'qaflag.restore', row: stripNeverSet(f, 'course_qa_flags') }))];
        } else if (plan.kind === 'delete') {
          // The phrase's QA flags go with it — and are read first, so the undo restores them after
          // re-inserting the phrase (lanes review of fbd3a7e: an open error flag must not vanish).
          let flags = [];
          if (plan.table === 'course_practice_phrases') {
            flags = await selectRow(client, 'course_qa_flags', { phrase_id: before.id });
            await client.query(`DELETE FROM course_qa_flags WHERE phrase_id = $1`, [before.id]);
          }
          await client.query(`DELETE FROM ${q(plan.table)} WHERE id = $1`, [before.id]);
          after = null;
          if (flags.length) cascadeUndo = [{ op: 'phrase.insert', row: stripNeverSet(before, 'course_practice_phrases') },
            ...flags.map(f => ({ op: 'qaflag.restore', row: stripNeverSet(f, 'course_qa_flags') }))];
        } else {
          if (plan.table === 'course_practice_phrases' && !plan.restore && ('known_text' in plan.set || 'target_text' in plan.set)) {
            twinChecks.push({ id: before.id, index: plan.index });
          }
          if (romanGoesStale(before, plan.set)) throw new EditOpError(plan.index, `${plan.name}: ${ROMAN_STALE_MESSAGE}`, 'ROMAN_STALE');
          if (plan.link && plan.link.audioId) await checkLink(client, plan, before, courseCode);
          const textSet = {}, audioSet = {};
          for (const [c, v] of Object.entries(plan.set)) (AUDIO_COLS.includes(c) ? audioSet : textSet)[c] = v;
          const stamp = evId && 'last_edit_event_id' in before ? { last_edit_event_id: evId } : {};
          await updateRow(client, t, plan.table, where, { ...textSet, ...stamp });
          // Punctuation-only Welsh edit: re-fit the stored tiles so they still spell the phrase (cs #368·AR);
          // links untouched, a word change leaves them as stored. Read back into `after`, so the undo carries it.
          if (plan.table === 'course_practice_phrases' && 'target_text' in textSet && !('decomposition' in plan.set)
              && !same(before.target_text, textSet.target_text)) {
            const refit = decompositionRefresh.refitTilesToPunctuation(before.decomposition, textSet.target_text);
            if (refit) await updateRow(client, t, plan.table, where, { decomposition: refit });
          }
          await updateRow(client, t, plan.table, where, audioSet);
          after = (await selectRow(client, plan.table, where))[0];
        }
      }

      const row = after || before;
      if (plan.table === 'course_legos') {
        const slot = row.lego_id || legoIdOf(row.seed_number, row.lego_index);
        // WELSH TILES FOLLOW THE WELSH (job #298·AQ, event 70a926b2): tiling segments and links a phrase by TARGET
        // text only; known_text is never matched, only copied into each block's `known` gloss (phrase-decomposer
        // decompose()). So an English-only LEGO edit (Deborah's comma "yes that's" -> "yes, that's") must NOT
        // re-tile: a from-scratch recompute re-resolved 10 of 34 North phrases with today's decomposer and lost a
        // correct link (S1189L01U04 "ga i ofyn" -> S1119L01). An insert, delete or Welsh change re-tiles fully;
        // an English-only change only rewrites the gloss on the blocks that name this slot.
        const targetMoved = !before || !after || !same(before.target_text, after.target_text);
        if (targetMoved) changedSlots.add(slot);
        else if (!same(before.known_text, after.known_text)) glossSlots.set(slot, { from: before.known_text, to: after.known_text });
      }
      if (plan.table === 'course_practice_phrases' && (!after || (plan.set && 'decomposition' in plan.set))) decompositionDecided.add(row.id);
      if (row.seed_number) touched.seed_numbers.add(row.seed_number);
      if (plan.table === 'course_legos') { touched.legos = true; if (row.lego_id) touched.lego_ids.add(row.lego_id); }
      if (plan.table === 'course_practice_phrases') touched.phrase_ids.add(row.id);
      if (plan.table === 'course_audio') touched.audio_ids.add(row.id);
      const audioMoved = AUDIO_COLS.some(c => before && after && c in before && !same(before[c], after[c]));
      if (audioMoved || plan.link) touched.audio_slots = true;

      const asRestore = (o) => (o && /^phrase\./.test(o.op) ? { ...o, restore: true } : o); // cs #273: an undo may put a question twin back
      const u = cascadeUndo ? cascadeUndo[0] : undoFor(plan, before, after, plan.name);
      if (cascadeUndo) undo.unshift(...cascadeUndo.map(asRestore));
      else if (u) undo.unshift(asRestore(u));
      results.push({ index: plan.index, op: plan.name, key: plan.where || plan.key, before: summarise(before, plan), after: summarise(after, plan), changed: !!u });
    }

    // QUESTION TWINS are judged on the batch's END state (cs #273, verifier #284): a merge that rewrites two
    // unpunctuated rows onto their "?" sibling (jpn S0061L01 B01+B02) passes through a moment where one is
    // rewritten and the other not yet. Each phrase this batch inserted or re-worded is re-read now, with its siblings.
    for (const c of twinChecks) {
      const now = (await selectRow(client, 'course_practice_phrases', { id: c.id }))[0];
      if (now) await assertNoQuestionTwin(client, courseCode, now, c.index);
    }

    // TILES FOLLOW THE LEGO (cs #937, Kai's Watson finding #930): a tile names a slot, so when this
    // batch changed the LEGO in a slot, every tile in the course naming it is recomputed here, in the
    // same transaction — carried by the undo. lego.reorder relabels its own.
    // A DRY RUN SKIPS IT unless the caller sends "previewTiles": true (cs #945): the refresh is the
    // heaviest part of a LEGO edit and a dry run throws it away, so previewing it is opt-in. An apply
    // always refreshes. The skip is reported as a tiles.refresh result with skipped:true and the slots.
    if (changedSlots.size && !apply && !previewTiles) {
      results.push({ index: null, op: 'tiles.refresh', key: { lego_ids: [...changedSlots] }, skipped: true,
        note: 'dry run: tile refresh not previewed; send "previewTiles": true to preview it. An apply always refreshes.', changed: false });
    } else if (changedSlots.size) {
      const r = await decompositionRefresh.refreshTilesForSlots(client, courseCode, [...changedSlots],
        { skipPhraseIds: decompositionDecided, eventId: evId });
      for (const w of r.rewritten) {
        touched.phrase_ids.add(w.id); retiled.add(w.id);
        undo.unshift({ op: 'phrase.update', phrase_id: w.id, set: { decomposition: w.before, decomposition_course_version: w.beforeVersion } });
      }
      results.push({ index: null, op: 'tiles.refresh', key: { lego_ids: [...changedSlots] }, considered: r.considered,
        rewritten: r.rewritten.map(w => ({ phrase_id: w.id, before: w.before, after: w.after })),
        needs_a_person: r.unlocatable, changed: r.rewritten.length > 0 });
    }

    // English-only LEGO edits: the gloss on each block naming the slot follows the new English; Welsh segments and
    // links stay exactly as stored. Same dry-run gate as the re-tile above. A phrase this batch already re-tiled
    // or set explicitly is left alone (its tiles were just computed with the current English).
    for (const s of changedSlots) glossSlots.delete(s);
    if (glossSlots.size && !apply && !previewTiles) {
      results.push({ index: null, op: 'tiles.gloss', key: { lego_ids: [...glossSlots.keys()] }, skipped: true,
        note: 'dry run: gloss refresh not previewed; send "previewTiles": true to preview it. An apply always refreshes.', changed: false });
    } else if (glossSlots.size) {
      const skip = new Set([...decompositionDecided, ...retiled]);
      const r = await decompositionRefresh.refreshGlossesForSlots(client, courseCode, glossSlots, { skipPhraseIds: skip, eventId: evId });
      for (const w of r.rewritten) {
        touched.phrase_ids.add(w.id);
        undo.unshift({ op: 'phrase.update', phrase_id: w.id, set: { decomposition: w.before } });
      }
      results.push({ index: null, op: 'tiles.gloss', key: { lego_ids: [...glossSlots.keys()] }, considered: r.considered,
        rewritten: r.rewritten.map(w => ({ phrase_id: w.id, before: w.before, after: w.after })), changed: r.rewritten.length > 0 });
    }

    if (apply) { await client.query('COMMIT'); committed = true; }
    else await client.query('ROLLBACK');
  } catch (err) {
    if (!committed) await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await client.end().catch(() => {});
  }
  return {
    applied: committed,
    results,
    undo_ops: undo,
    touched: {
      seed_numbers: [...touched.seed_numbers], lego_ids: [...touched.lego_ids], phrase_ids: [...touched.phrase_ids],
      audio_ids: [...touched.audio_ids], legos: touched.legos, audio_slots: touched.audio_slots,
    },
  };
}

/** audio.link proves the clip exists, and speaks the row's words unless told otherwise. */
async function checkLink(client, plan, before, courseCode) {
  const { slot, audioId, allowTextMismatch } = plan.link;
  const { rows } = await client.query(`SELECT id, course_code, text, language, role, voice_id FROM course_audio WHERE id = $1`, [audioId]);
  if (!rows.length) throw new EditOpError(plan.index, `audio.link: no course_audio row ${audioId}`, 'NO_SUCH_AUDIO');
  if (slot === 'presentation' || allowTextMismatch) return;
  const rowText = slot === 'known' ? before.known_text : before.target_text;
  const { rows: m } = await client.query(`SELECT normalize_text($1) = normalize_text($2) AS ok`, [rows[0].text, rowText]);
  if (!m[0]?.ok) {
    throw new EditOpError(plan.index,
      `audio.link: clip ${audioId} says ${JSON.stringify(rows[0].text)} but the ${slot} text is ${JSON.stringify(rowText)} (allow_text_mismatch:true to link anyway)`,
      'TEXT_MISMATCH');
  }
  // The words the clip SAYS (cs #160·AI, shared/clip-spoken-words.cjs): a clip filed under this text that says other words
  // (an in-place female-form re-record) is refused too, unless allow_text_mismatch.
  const { rows: sp } = await client.query(
    `SELECT s.spoken_text FROM clip_spoken_text s JOIN course_audio a ON a.id = s.audio_id
      WHERE s.audio_id = $1 AND s.audio_revision = a.audio_revision`, [audioId]);
  if (sp.length && spokenWords.saysOtherWords({ spoken_text: sp[0].spoken_text }, rowText)) {
    throw new EditOpError(plan.index,
      `audio.link: clip ${audioId} is filed as ${JSON.stringify(rows[0].text)} but says ${JSON.stringify(sp[0].spoken_text)} (clip_spoken_text); the ${slot} text is ${JSON.stringify(rowText)} (allow_text_mismatch:true to link anyway)`,
      'SPOKEN_WORDS_MISMATCH');
  }
}

function summarise(row, plan) {
  if (!row) return null;
  const keep = new Set(['id', 'seed_number', 'lego_index', 'lego_id', ...(plan.set ? Object.keys(plan.set) : []),
    'known_text', 'target_text', ...AUDIO_COLS.filter(c => c in row)]);
  if (plan.table === 'course_audio' || plan.table === 'course_gender_expansions') return row;
  const out = {};
  for (const k of keep) if (k in row) out[k] = row[k];
  return out;
}

const { triggerApprovalFor, approverOf } = require('./human-take-guard.cjs');

module.exports = { planOp, planOps, runPlans, undoFor, checkPin, OP_HELP, UPDATABLE, EditOpError, MAX_OPS };

/**
 * The live-course gate for STRUCTURAL ops (lego.insert, lego.delete, lego.reorder). They move the
 * rounds a learner walks, so on a beta/released course an APPLY needs Tom's words
 * ("tom_go"), exactly as the v4 gap-fill door asks. A preview never needs it.
 * Returns null when fine, else {status, error, code}. Pure.
 */
function structuralGate({ plans, courseStatus, apply, tomGo, kaiGo }) {
  if (!apply || !plans.some(p => p.structural)) return null;
  if (['beta', 'released'].includes(courseStatus) && !String(tomGo || '').trim() && !String(kaiGo || '').trim()) {
    return { status: 409, code: 'TOM_GO_REQUIRED',
      error: `refusing: this course is ${courseStatus} (served to learners) and the batch inserts, deletes or reorders LEGOs; an apply needs "tom_go": "<Tom's words>". A preview needs nothing.` };
  }
  return null;
}
module.exports.structuralGate = structuralGate;
