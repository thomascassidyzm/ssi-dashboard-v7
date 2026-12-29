// services/shared/pod-edit-ops.cjs
//
// TWO POD EDITS THE COURSE-EDIT DOOR DID NOT HAVE (cs #370·AN, 2026-12-01), run inside
// course-edit-ops.cjs runPlans, so they inherit its one transaction, its dry run (the same
// transaction rolled back), the editor-identity gate and the derived undo file.
//
//   pod.speaker.rename {pod_slug, from, to}
//     Aran, 2026-12-01: "in each Pod, the names for the first language speaker should be common
//     names in that target language, so Sian (with the correct to bach) should have priority."
//     Pod 1's Welsh speaker was labelled "Sarah" while every line already called her "Siân"
//     (#551·AA swapped the words). The label lives in three places and the booth reads two of
//     them, so they move together or not at all:
//       1. listening_pod_sentences.speaker on every line of THIS pod that carries FROM
//          ("Sarah", or a variant "Sarah (8 am)" — the parenthesised suffix is kept);
//       2. listening_pods.speakers: the key FROM becomes TO, and FROM in its variants list;
//       3. courses.voice_config.podCast — the course cast the booth cards read through
//          recordist-queue castEntryFor(canonicalSpeakerName(speaker)). It is course-wide, so
//          podCast[TO] is added as an exact copy of podCast[FROM], and podCast[FROM] is removed
//          only when no line in ANY pod of the course still carries FROM.
//     It REFUSES and writes nothing when: FROM is not in the pod (FROM_NOT_PRESENT); TO is
//     already a different speaker of the pod or of the course cast (TO_EXISTS); or, comparing
//     every line of the pod before and after, any clip link moved (CLIP_LINKS_MOVED).
//     THE VOICE APPROVAL IS CARRIED, NOT STALED (amendment to #370, Tom's Watson): the approval
//     (pod-voice-approvals.cjs, app_config pod_voice_approvals) is pinned to a fingerprint that
//     includes speaker NAMES, so a label-only rename would move it. When the approval matched the
//     casting before the rename, and the casting after is the casting before with FROM read as
//     TO (same voices, same tracks, no clip moved), its cast_fingerprint is moved to the new
//     value in the same transaction and the carry is recorded on the approval. An approval that
//     was already stale stays stale; a course with no approval is reported as such.
//     canonical_pod_scenarios.speaker is NOT touched: it is the cross-language English canon.
//
//   pod.line.text {line_id, set: {target_text?, known_text?}}
//     A spelling fix that KEEPS the clip (Aran's standing rule: capitals, accents and
//     punctuation keep their take; relabel the clip text first, then the row, in one batch).
//     Refused (WORDS_CHANGED) unless old and new are the same words once diacritics, case and
//     punctuation are set aside. For each side changed, the linked clip's course_audio.text is
//     relabelled first (when the clip is this course's and says the same words), then the row,
//     then every clip link on the row is compared before/after (CLIP_LINKS_MOVED).
//
//   pod.cast.set {pod_slug, speakers, relabels?, pod_cast?, expect_current, serving_ok?}   (cs #389·AN, 2026-12-01)
//     WRITES A WHOLE POD CAST — of any number of voices — in one transaction: exactly the three stores
//     tools/pods/pod1-percall-recast.cjs used to write straight over pg (its --apply is retired):
//       1. listening_pod_sentences.speaker — scene-unique relabels {line_id, from, to}, each asserted against
//          the line's current label;
//       2. listening_pods.speakers — replaced whole by `speakers`, which must cast EVERY label the pod's lines
//          carry after the relabels, and nothing else;
//       3. courses.voice_config.podCast — replaced by `pod_cast` when the op carries one (null removes it);
//          omitted = left exactly as it is.
//     The plan is computed elsewhere (tools/pods/pod-cast-planner.cjs, on the nightly copy) against a state;
//     `expect_current` is that state's fingerprint (castStateFingerprint below: the pod's speakers, every line's
//     id+speaker, the course podCast). Any drift refuses CAST_DRIFTED and writes nothing. It refuses too on:
//     CLIP_LINKS_MOVED (every line's target_text, known_text and clip columns compared before/after),
//     VOICES_CHANGED (voice_config.voices must come out byte-identical), CAST_KEYS_MISMATCH (a line left uncast
//     or a cast key no line uses), GLUE_SPLIT (a relabel would split a glued chain — the player chains glue by
//     raw speaker string), CAST_GATE (the new cast would fail tools/pods/pod-cast-gate.cjs's cast rule: an
//     uncast character or a same-voice exchange pair; clip-voice findings are REPORTED, not refused, because
//     re-voicing clips is the step after this one) and SERVING_POD (the slug serves learners — a staged pod is
//     cast before the switchover; casting the serving pod needs serving_ok:true said out loud).
//     THE VOICE APPROVAL is handled as pod.speaker.rename handles it: when the casting after is the casting
//     before with only labels changed (same voices on the same characters), a current approval is carried to
//     the new fingerprint; otherwise it is LEFT to go stale (not rewritten) and the result says so.
//     The undo is the reverse pod.cast.set (old labels, old speakers, old podCast) with the after-state as its
//     expect_current, so it refuses if anything moved in between.
//   pod.speaker.voice {pod_slug, speaker, side, voice_id}                       (cs #383·AN, 2026-12-01)
//     Casts ONE speaker of a HELD pod on one side: listening_pods.speakers[speaker][side].voice_id (+ provider) and nothing
//     else — no line, no clip link, no other speaker moves. Refused when the pod serves learners (serving-slug.cjs: a live
//     pod is never re-cast in place, it is switched over), when the speaker is not in the cast (NOT_IN_CAST), and when an
//     ENGLISH side's voice is not an English pod voice for the speaker's sex (englishPodKnownVoice, pod-line-voice.cjs —
//     Pod 1 English stays TWO voices, Charlotte + Tom-006: Tom 2026-12-01 17:39Z, which reverted cs #383·AN's second man,
//     so human-voiced courses are not disadvantaged). Clips are moved by rendering
//     each line again with {podSentenceId, podCast:true} and linking, make-before-break; this op only says who speaks it.
//
//   pod.line.words {line_id, set: {target_text?, known_text?}, clips: {target_audio_id?, known_audio_id?}}  (cs #383·AN)
//     A WORD change on a HELD pod line, carried with the clip that already says the new words — so the line is never left
//     silent or speaking its old words (make before break). Each side changed must name an EXISTING clip whose text is the
//     new text (same words, setting aside case/accents/punctuation) in the same voice as the side's current clip, or in the
//     pod cast voice of the line's speaker (CLIP_TEXT_MISMATCH / CLIP_VOICE_MISMATCH). The side's split arrays are nulled
//     with it (split audio belongs to a row's text; the player falls back to the whole-turn clip). Refused on a serving pod.
//     Built for eng_for_spa Pod 1 lines 21-22 (Scene 4's coffee invitation, the English canon since job #799) and line 12's
//     Spanish known text (it duplicated line 157's, which makes the switchover's progress migration a guess).
//
//   pod.line.respell {line_id, from, to, expect?}                                (cs #97, 2026-12-29)
//     ONE TARGET WORD SPELT DIFFERENTLY BUT SAID THE SAME, takes kept. Only the pairs in RESPELLINGS (rulings), whole word,
//     capitals carried; every other character stays. Clips first: the line's target clips, and this course's unlinked human
//     takes of exactly the old line (the booth decides "recorded" by words, so a take left on the old spelling would be
//     asked for again). Then target_text and the row's stored pieces of it (RESPELL_JSON_COLS), then CLIP_LINKS_MOVED.
//     A clip of another course is never renamed (CLIP_ELSEWHERE: relink it first). The known side is never touched.
//     A pod bound to its language's canon is refused (CANON_BOUND) unless the op says canon:true (Aran, 2026-12-29, South
//     Pod 1). The trigger then moves the master text with the row, so it is allowed only while this is the ONE pod bound
//     to that master text (CANON_SHARED) and the master line reads exactly as the row does, before and after (CANON_DRIFT).

const crypto = require('crypto');
const { servesLearners } = require('../../tools/pods/serving-slug.cjs');
const approvals = require('../pod-voice-approvals.cjs');

const APPROVALS_KEY = 'pod_voice_approvals';
// Every column of a pod line that points at a clip. Compared whole, before and after.
const LINE_CLIP_COLS = ['target_audio_id', 'known_audio_id', 'explainer_audio_id', 'note_audio_id',
  'sentence_audio_ids', 'sentence_known_audio_ids', 'takeg_audio_ids'];
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;

const canonicalSpeaker = (s) => String(s || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();

/** "Sarah" → "Siân", "Sarah (8 am)" → "Siân (8 am)"; anything else → null (not FROM's line). */
function renamedLabel(label, from, to) {
  const s = String(label || '');
  if (s === from) return to;
  if (s.startsWith(from + ' (') || s.startsWith(from + '(')) return to + s.slice(from.length);
  return null;
}

/** Same words, setting aside diacritics, case and punctuation. "Sian Doyle." ≡ "Siân Doyle". */
function sameWords(a, b) {
  const norm = (t) => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  return norm(a) === norm(b);
}

// Spellings ruled to be the same spoken word; each pair works both ways, so an undo is the same op reversed.
// jyst/jesd: Aran, 2026-10-27 and 2026-12-29 (always write 'jesd').
const RESPELLINGS = [['jyst', 'jesd']];
const isRespelling = (from, to) => RESPELLINGS.some(([a, b]) => (a === from && b === to) || (a === to && b === from));
// Row columns besides target_text that store pieces of the target line.
const RESPELL_JSON_COLS = ['atom_map', 'atom_map_fine', 'window_known_map', 'explainer_decomposition'];
const RESPELL_COLS = ['target_text', ...RESPELL_JSON_COLS];

const wholeWord = (w) => new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${w}(?![\\p{L}\\p{N}\\p{M}])`, 'giu');
const hasWord = (text, w) => wholeWord(w).test(String(text == null ? '' : text));
/** "Jyst picio" → "Jesd picio"; "jystio" is another word and stays. */
function respell(text, from, to) {
  return String(text).replace(wholeWord(from), (m) => {
    if (m === m.toUpperCase()) return to.toUpperCase();
    return m[0] === m[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to;
  });
}
/** The text in its ruled spelling (jyst → jesd), to compare two texts that say the same words. */
const ruledSpelling = (text) => RESPELLINGS.reduce((t, [from, to]) => respell(t, from, to), String(text == null ? '' : text));
/** respell over every string VALUE of a JSON value (keys are left alone). */
function respellJson(v, from, to) {
  if (typeof v === 'string') return respell(v, from, to);
  if (Array.isArray(v)) return v.map((x) => respellJson(x, from, to));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, respellJson(x, from, to)]));
  return v;
}

const clipKey = (row) => JSON.stringify(LINE_CLIP_COLS.map(c => row[c] ?? null));
const digest = (rows) => crypto.createHash('sha256').update(rows.map(r => `${r.id}=${clipKey(r)}`).sort().join('\n')).digest('hex').slice(0, 16);

function planPodOp(op, index, courseCode, EditOpError) {
  if (op.op === 'pod.speaker.rename') {
    const slug = String(op.pod_slug || '');
    if (!SLUG_RE.test(slug)) throw new EditOpError(index, 'pod.speaker.rename needs pod_slug (e.g. "pod-1")');
    const from = typeof op.from === 'string' ? op.from.trim() : '';
    const to = typeof op.to === 'string' ? op.to.trim().normalize('NFC') : '';
    if (!from || !to) throw new EditOpError(index, 'pod.speaker.rename needs "from" and "to" speaker labels');
    if (from === to) throw new EditOpError(index, 'pod.speaker.rename: from and to are the same');
    if (canonicalSpeaker(from) !== from || canonicalSpeaker(to) !== to) throw new EditOpError(index, 'pod.speaker.rename: from/to are bare speaker names, without a "(…)" suffix');
    return { index, name: op.op, kind: 'pod', podOp: 'rename', podId: `${courseCode}:${slug}`, slug, from, to, expect: null };
  }
  if (op.op === 'pod.line.text') {
    const lineId = String(op.line_id || '');
    if (!lineId.startsWith(`${courseCode}:`)) throw new EditOpError(index, `pod.line.text needs line_id starting "${courseCode}:"`);
    const set = op.set && typeof op.set === 'object' ? op.set : {};
    const sides = Object.keys(set);
    if (!sides.length || sides.some(c => !['target_text', 'known_text'].includes(c))) throw new EditOpError(index, 'pod.line.text set may hold target_text and/or known_text only');
    for (const c of sides) if (typeof set[c] !== 'string' || !set[c].trim()) throw new EditOpError(index, `pod.line.text ${c} must be non-empty text`);
    return { index, name: op.op, kind: 'pod', podOp: 'text', lineId, set, expect: null };
  }
  if (op.op === 'pod.line.respell') {
    const lineId = String(op.line_id || '');
    if (!lineId.startsWith(`${courseCode}:`)) throw new EditOpError(index, `pod.line.respell needs line_id starting "${courseCode}:"`);
    if (!isRespelling(op.from, op.to)) throw new EditOpError(index, `pod.line.respell: "${op.from}" → "${op.to}" is not a ruled respelling (${RESPELLINGS.map(p => p.join(' / ')).join(', ')})`);
    // only: what an undo may touch — exactly the columns and clips the op it reverses changed.
    const only = op.only === undefined ? null : op.only;
    if (only && !(Array.isArray(only.columns) && Array.isArray(only.clips))) throw new EditOpError(index, 'pod.line.respell only is {columns: [...], clips: [...]}');
    const expect = op.expect && typeof op.expect === 'object' ? op.expect : {};
    if (Object.keys(expect).some(c => c !== 'target_text' && !LINE_CLIP_COLS.includes(c))) throw new EditOpError(index, 'pod.line.respell expect may hold target_text and the clip columns only');
    if (op.canon !== undefined && typeof op.canon !== 'boolean') throw new EditOpError(index, 'pod.line.respell canon is true or false');
    return { index, name: op.op, kind: 'pod', podOp: 'respell', lineId, from: op.from, to: op.to, only, expect, canon: op.canon === true };
  }
  if (op.op === 'pod.cast.set') {
    const slug = String(op.pod_slug || '');
    if (!SLUG_RE.test(slug)) throw new EditOpError(index, 'pod.cast.set needs pod_slug (e.g. "pod-1-231")');
    const speakers = op.speakers;
    if (!speakers || typeof speakers !== 'object' || Array.isArray(speakers) || !Object.keys(speakers).length) throw new EditOpError(index, 'pod.cast.set needs speakers: {label: cast entry}');
    for (const [k, e] of Object.entries(speakers)) {
      if (canonicalSpeaker(k) !== k) throw new EditOpError(index, `pod.cast.set speakers key "${k}" must be a bare label, without a "(…)" suffix`);
      if (!e || typeof e !== 'object' || !e.target || !e.target.voice_id) throw new EditOpError(index, `pod.cast.set speakers["${k}"] needs target.voice_id`);
    }
    const relabels = Array.isArray(op.relabels) ? op.relabels : [];
    const seen = new Set();
    for (const r of relabels) {
      if (!r || typeof r.line_id !== 'string' || !r.line_id.startsWith(`${courseCode}:`)) throw new EditOpError(index, `pod.cast.set relabels[].line_id must start "${courseCode}:"`);
      if (typeof r.from !== 'string' || typeof r.to !== 'string' || !r.to.trim() || r.from === r.to) throw new EditOpError(index, `pod.cast.set relabel ${r.line_id} needs different "from" and "to" labels`);
      if (seen.has(r.line_id)) throw new EditOpError(index, `pod.cast.set relabels ${r.line_id} twice`);
      seen.add(r.line_id);
    }
    if (op.pod_cast !== undefined && op.pod_cast !== null && (typeof op.pod_cast !== 'object' || Array.isArray(op.pod_cast))) throw new EditOpError(index, 'pod.cast.set pod_cast is an object, null (remove), or omitted (leave)');
    const ex = op.expect_current;
    if (!ex || typeof ex !== 'object' || !['speakers', 'lines', 'pod_cast'].every(k => typeof ex[k] === 'string')) {
      throw new EditOpError(index, 'pod.cast.set needs expect_current {speakers, lines, pod_cast}: the fingerprint the plan was computed against (castStateFingerprint)');
    }
    return { index, name: op.op, kind: 'pod', podOp: 'cast', podId: `${courseCode}:${slug}`, slug, speakers, relabels,
      podCast: op.pod_cast, setPodCast: op.pod_cast !== undefined, expectCurrent: ex, servingOk: op.serving_ok === true, expect: null };
  }
  if (op.op === 'pod.speaker.voice') {
    const slug = String(op.pod_slug || '');
    if (!SLUG_RE.test(slug)) throw new EditOpError(index, 'pod.speaker.voice needs pod_slug (e.g. "pod-1-231")');
    const speaker = typeof op.speaker === 'string' ? op.speaker.trim() : '';
    if (!speaker) throw new EditOpError(index, 'pod.speaker.voice needs "speaker" (a key of the pod cast)');
    if (!['target', 'known'].includes(op.side)) throw new EditOpError(index, 'pod.speaker.voice side is "target" or "known"');
    const m = /^(cartesia|azure|elevenlabs|human)_(.+)$/.exec(String(op.voice_id || '').trim());
    if (!m) throw new EditOpError(index, 'pod.speaker.voice voice_id must be provider-prefixed (cartesia_<id>, azure_<id>, human_<id>); xAI is retired');
    return { index, name: op.op, kind: 'pod', podOp: 'voice', podId: `${courseCode}:${slug}`, slug, speaker, side: op.side, voiceId: m[0], provider: m[1], bare: m[2], expect: null };
  }
  if (op.op === 'pod.line.words') {
    const lineId = String(op.line_id || '');
    if (!lineId.startsWith(`${courseCode}:`)) throw new EditOpError(index, `pod.line.words needs line_id starting "${courseCode}:"`);
    const set = op.set && typeof op.set === 'object' ? op.set : {};
    const clips = op.clips && typeof op.clips === 'object' ? op.clips : {};
    const sides = Object.keys(set);
    if (!sides.length || sides.some(c => !['target_text', 'known_text'].includes(c))) throw new EditOpError(index, 'pod.line.words set may hold target_text and/or known_text only');
    for (const c of sides) {
      if (typeof set[c] !== 'string' || !set[c].trim()) throw new EditOpError(index, `pod.line.words ${c} must be non-empty text`);
      const col = c === 'target_text' ? 'target_audio_id' : 'known_audio_id';
      if (typeof clips[col] !== 'string' || !/^[0-9a-f-]{36}$/i.test(clips[col])) throw new EditOpError(index, `pod.line.words: ${c} changes, so clips.${col} must name the existing clip that says the new words`);
    }
    return { index, name: op.op, kind: 'pod', podOp: 'words', lineId, set, clips, expect: null };
  }
  return null;
}

/** JSON with object keys sorted at every depth: Postgres jsonb reorders keys, so a fingerprint must not see order. */
function stableJson(v) {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stableJson(v[k])}`).join(',')}}`;
  return JSON.stringify(v === undefined ? null : v);
}
const sha16 = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);

/**
 * The state a cast plan is computed against, as three short digests. PURE, shared by the planner (which stamps
 * it into the payload as expect_current) and pod.cast.set (which recomputes it under lock before writing).
 *   speakers  — listening_pods.speakers of the pod
 *   lines     — every line's id=speaker (the labels a relabel moves)
 *   pod_cast  — courses.voice_config.podCast (null when absent)
 */
function castStateFingerprint({ speakers, lines, podCast }) {
  return {
    speakers: sha16(stableJson(speakers || {})),
    lines: sha16((lines || []).map(l => `${l.id}=${l.speaker == null ? '' : l.speaker}`).sort().join('\n')),
    pod_cast: sha16(stableJson(podCast === undefined ? null : podCast)),
  };
}

async function linesOf(client, podId) {
  const { rows } = await client.query(
    `SELECT id, speaker, ${LINE_CLIP_COLS.join(', ')} FROM listening_pod_sentences WHERE pod_id = $1 ORDER BY global_order, id FOR UPDATE`, [podId]);
  return rows;
}

function assertClipsUnchanged(before, after, plan, fail) {
  const a = new Map(after.map(r => [r.id, clipKey(r)]));
  const moved = before.filter(r => a.get(r.id) !== clipKey(r)).map(r => r.id);
  if (moved.length || before.length !== after.length) {
    fail(plan.index, `clip links would move on ${moved.length || 'some'} line(s): ${moved.slice(0, 10).join(', ')} — nothing written`, 'CLIP_LINKS_MOVED');
  }
  return { checked: before.length, unchanged: before.length - moved.length, digest_before: digest(before), digest_after: digest(after) };
}

async function runRename(client, plan, courseCode, { evId, fail }) {
  const pod = (await client.query(`SELECT id, speakers FROM listening_pods WHERE id = $1 AND course_code = $2 FOR UPDATE`, [plan.podId, courseCode])).rows[0];
  if (!pod) fail(plan.index, `no pod ${plan.podId}`, 'NOT_FOUND');
  const { from, to } = plan;
  const speakers = pod.speakers && typeof pod.speakers === 'object' ? pod.speakers : {};
  const before = await linesOf(client, plan.podId);
  const renames = before.map(r => ({ id: r.id, from: r.speaker, to: renamedLabel(r.speaker, from, to) })).filter(r => r.to);

  if (!renames.length && !(from in speakers)) fail(plan.index, `"${from}" is not a speaker of ${plan.podId}`, 'FROM_NOT_PRESENT');
  if (to in speakers || before.some(r => canonicalSpeaker(r.speaker) === to)) fail(plan.index, `"${to}" is already a speaker of ${plan.podId}`, 'TO_EXISTS');

  const courseRow = (await client.query(`SELECT voice_config FROM courses WHERE course_code = $1 FOR UPDATE`, [courseCode])).rows[0];
  const vc = courseRow && courseRow.voice_config && typeof courseRow.voice_config === 'object' ? courseRow.voice_config : null;
  const podCast = vc && vc.podCast && typeof vc.podCast === 'object' ? vc.podCast : null;
  if (podCast && to in podCast && from in podCast && JSON.stringify(podCast[to]) !== JSON.stringify(podCast[from])) {
    fail(plan.index, `course cast already has a different "${to}" entry`, 'TO_EXISTS');
  }

  // The casting before, for the approval carry.
  const podsBefore = (await client.query(`SELECT id, speakers FROM listening_pods WHERE course_code = $1 FOR UPDATE`, [courseCode])).rows;
  const fpBefore = approvals.castFingerprint(podsBefore);
  const linesBefore = approvals.castLines(podsBefore);

  // 1. the lines.
  for (const r of renames) {
    await client.query(`UPDATE listening_pod_sentences SET speaker = $2 WHERE id = $1 AND pod_id = $3`, [r.id, r.to, plan.podId]);
  }
  // 2. the pod's speaker list, key order kept.
  let podKeyRenamed = false;
  const nextSpeakers = {};
  for (const [k, v] of Object.entries(speakers)) {
    if (k === from) {
      podKeyRenamed = true;
      const e = v && typeof v === 'object' ? { ...v } : v;
      if (e && Array.isArray(e.variants)) e.variants = e.variants.map(x => renamedLabel(x, from, to) || x);
      nextSpeakers[to] = e;
    } else nextSpeakers[k] = v;
  }
  if (podKeyRenamed) await client.query(`UPDATE listening_pods SET speakers = $2 WHERE id = $1`, [plan.podId, JSON.stringify(nextSpeakers)]);

  // 3. the course cast the booth reads.
  let courseCast = { present: !!podCast, had_from: !!(podCast && from in podCast), added_to: false, removed_from: false, from_still_used_by: [] };
  if (podCast && from in podCast) {
    const stillUsed = (await client.query(
      `SELECT s.pod_id, count(*)::int AS n FROM listening_pod_sentences s JOIN listening_pods p ON p.id = s.pod_id
        WHERE p.course_code = $1 AND (s.speaker = $2 OR s.speaker LIKE $3) GROUP BY s.pod_id`, [courseCode, from, `${from} (%`])).rows;
    const nextCast = { ...podCast };
    if (!(to in nextCast)) { nextCast[to] = podCast[from]; courseCast.added_to = true; }
    if (!stillUsed.length) { delete nextCast[from]; courseCast.removed_from = true; }
    courseCast.from_still_used_by = stillUsed;
    await client.query(`UPDATE courses SET voice_config = $2 WHERE course_code = $1`, [courseCode, JSON.stringify({ ...vc, podCast: nextCast })]);
  }

  // The proof: every line's clip links, before and after.
  const clips = assertClipsUnchanged(before, await linesOf(client, plan.podId), plan, fail);

  // 4. the voice approval — carried across only when the casting is the same casting renamed.
  const podsAfter = (await client.query(`SELECT id, speakers FROM listening_pods WHERE course_code = $1`, [courseCode])).rows;
  const fpAfter = approvals.castFingerprint(podsAfter);
  const renamedBefore = [...new Set(linesBefore.map(l => {
    const p = l.split('|'); if (p[0] === plan.podId && p[1] === from) p[1] = to; return p.join('|');
  }))].sort();
  const sameCasting = JSON.stringify(renamedBefore) === JSON.stringify(approvals.castLines(podsAfter));
  const appRow = (await client.query(`SELECT value FROM app_config WHERE key = $1 FOR UPDATE`, [APPROVALS_KEY])).rows[0];
  const approval = appRow && appRow.value ? appRow.value[courseCode] : null;
  let approvalState;
  if (!approval) approvalState = { state: 'no_approval', note: 'no voice approval on record for this course; nothing to carry' };
  else if (approval.cast_fingerprint !== fpBefore) approvalState = { state: 'already_stale', note: `approval was for ${approval.cast_fingerprint}, casting before the rename was ${fpBefore}; left as it was` };
  else if (fpBefore === fpAfter) approvalState = { state: 'current', note: 'fingerprint unchanged' };
  else if (!sameCasting) fail(plan.index, 'the casting after the rename is not the casting before with the name changed; refusing rather than staling or carrying the approval', 'CASTING_CHANGED');
  else {
    const carried = { ...approval, cast_fingerprint: fpAfter,
      carried: [...(Array.isArray(approval.carried) ? approval.carried : []),
        { from_fingerprint: fpBefore, to_fingerprint: fpAfter, by: 'pod.speaker.rename', rename: `${plan.podId}: ${from} → ${to}`, clip_digest: clips.digest_after, event_id: evId || null, at: new Date().toISOString() }] };
    await client.query(`UPDATE app_config SET value = $2, updated_at = now() WHERE key = $1`, [APPROVALS_KEY, JSON.stringify({ ...appRow.value, [courseCode]: carried })]);
    approvalState = { state: 'carried', from_fingerprint: fpBefore, to_fingerprint: fpAfter };
  }

  return {
    result: { pod_id: plan.podId, from, to, lines_renamed: renames.length, line_ids: renames.map(r => r.id), pod_speaker_key_renamed: podKeyRenamed,
      course_cast: courseCast, clip_links: `clip links unchanged: ${clips.unchanged} of ${clips.checked}`, clip_digest: clips.digest_after,
      cast_fingerprint: { before: fpBefore, after: fpAfter }, approval: approvalState,
      not_touched: 'canonical_pod_scenarios.speaker (the cross-language English canon)' },
    undo_ops: [{ op: 'pod.speaker.rename', pod_slug: plan.slug, from: to, to: from }],
    changed: renames.length > 0 || podKeyRenamed || courseCast.added_to || courseCast.removed_from,
  };
}

async function runLineText(client, plan, courseCode, { fail }) {
  const line = (await client.query(
    `SELECT s.id, s.pod_id, s.target_text, s.known_text, ${LINE_CLIP_COLS.map(c => 's.' + c).join(', ')}
       FROM listening_pod_sentences s JOIN listening_pods p ON p.id = s.pod_id
      WHERE s.id = $1 AND p.course_code = $2 FOR UPDATE OF s`, [plan.lineId, courseCode])).rows[0];
  if (!line) fail(plan.index, `no pod line ${plan.lineId} in ${courseCode}`, 'NOT_FOUND');
  const clipCol = { target_text: 'target_audio_id', known_text: 'known_audio_id' };
  const sides = [];
  const undoSet = {};
  for (const [col, next] of Object.entries(plan.set)) {
    const prev = line[col];
    if (prev === next) { sides.push({ side: col, changed: false }); continue; }
    if (!sameWords(prev, next)) fail(plan.index, `${col}: the words change, not just accents/case/punctuation ("${prev}" → "${next}") — that needs a re-record, not this op`, 'WORDS_CHANGED');
    undoSet[col] = prev;
    // Clip first (Aran's rule): relabel the take's text so line and clip agree.
    const audioId = line[clipCol[col]];
    let clip = { audio_id: audioId || null, relabelled: false };
    if (audioId) {
      const c = (await client.query(`SELECT id, course_code, text FROM course_audio WHERE id = $1 FOR UPDATE`, [audioId])).rows[0];
      if (!c) clip.note = 'clip row not found';
      else if (c.text === next) clip.note = 'clip text already matches';
      else if (!sameWords(c.text, next)) clip.note = `clip text "${c.text}" says other words; left alone`;
      else if (c.course_code !== courseCode) clip.note = `clip belongs to ${c.course_code}; relabel it in that course's batch`;
      else {
        await client.query(`UPDATE course_audio SET text = $2 WHERE id = $1`, [audioId, next]);
        clip = { audio_id: audioId, relabelled: true, before: c.text, after: next };
      }
    }
    sides.push({ side: col, changed: true, before: prev, after: next, clip });
  }
  const sets = Object.keys(undoSet);
  if (sets.length) {
    await client.query(`UPDATE listening_pod_sentences SET ${sets.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1`,
      [plan.lineId, ...sets.map(c => plan.set[c])]);
  }
  const after = (await client.query(`SELECT id, ${LINE_CLIP_COLS.join(', ')} FROM listening_pod_sentences WHERE id = $1`, [plan.lineId])).rows;
  const clips = assertClipsUnchanged([line], after, plan, fail);
  return {
    result: { line_id: plan.lineId, sides, clip_links: `clip links unchanged: ${clips.unchanged} of ${clips.checked}`,
      clip_ids: { target_audio_id: after[0].target_audio_id, known_audio_id: after[0].known_audio_id } },
    undo_ops: sets.length ? [{ op: 'pod.line.text', line_id: plan.lineId, set: undoSet }] : [],
    changed: sets.length > 0,
  };
}

/** The master-text line behind a canon-bound pod line, by the key the trigger uses (20260920_pod_one_text_per_target_language). */
async function masterText(client, courseCode, globalOrder) {
  const row = (await client.query(
    `SELECT target_text FROM canonical_pod_target_text
      WHERE pod_slug = 'pod-1' AND target_lang = split_part($1, '_for_', 1) AND global_order = $2 FOR UPDATE`,
    [courseCode, globalOrder])).rows[0];
  return row ? row.target_text : null;
}

async function runLineRespell(client, plan, courseCode, { fail }) {
  const { from, to, only } = plan;
  const line = (await client.query(
    `SELECT s.id, s.pod_id, s.global_order, s.explainer_text, ${[...RESPELL_COLS, ...LINE_CLIP_COLS].map(c => 's.' + c).join(', ')}, p.canonical_lang_text
       FROM listening_pod_sentences s JOIN listening_pods p ON p.id = s.pod_id
      WHERE s.id = $1 AND p.course_code = $2 FOR UPDATE OF s`, [plan.lineId, courseCode])).rows[0];
  if (!line) fail(plan.index, `no pod line ${plan.lineId} in ${courseCode}`, 'NOT_FOUND');
  for (const [c, v] of Object.entries(plan.expect)) {
    if (stableJson(line[c]) !== stableJson(v)) fail(plan.index, `before-state drift on ${c} (expected ${JSON.stringify(v)}, found ${JSON.stringify(line[c])})`, 'DRIFT');
  }
  // A trigger copies a canon-bound pod's words to every course of the language: wider than this op's one course.
  if (line.canonical_lang_text) {
    if (!plan.canon) fail(plan.index, `${line.pod_id} is bound to its language's pod canon; canon:true moves the master text too, while no other pod uses it`, 'CANON_BOUND');
    const others = (await client.query(
      `SELECT id FROM listening_pods WHERE canonical_lang_text AND id <> $1
          AND split_part(course_code, '_for_', 1) = split_part($2, '_for_', 1) ORDER BY id`, [line.pod_id, courseCode])).rows;
    if (others.length) fail(plan.index, `the master text of ${line.pod_id} is also used by ${others.map(o => o.id).join(', ')}`, 'CANON_SHARED');
    const master = await masterText(client, courseCode, line.global_order);
    if (master !== line.target_text) fail(plan.index, `the master text of ${plan.lineId} reads ${JSON.stringify(master)}, not the line's words`, 'CANON_DRIFT');
  }

  const patch = {};
  for (const c of RESPELL_COLS) {
    if (line[c] == null || (only && !only.columns.includes(c))) continue;
    const next = respellJson(line[c], from, to);
    if (stableJson(next) === stableJson(line[c])) continue;
    // Both spellings in one value: the undo could not tell which one was changed.
    if (hasWord(JSON.stringify(line[c]), to)) fail(plan.index, `${c} holds both "${from}" and "${to}"`, 'MIXED_SPELLING');
    patch[c] = next;
  }
  if (!('target_text' in patch)) return { result: { line_id: plan.lineId, note: `the line does not say "${from}"; nothing done` }, undo_ops: [], changed: false };

  const slotOf = new Map();
  for (const c of ['target_audio_id', 'sentence_audio_ids', 'takeg_audio_ids']) {
    for (const id of [].concat(line[c] || []).filter(Boolean)) if (!slotOf.has(id)) slotOf.set(id, c);
  }
  const clips = (await client.query(
    `SELECT id, course_code, text, voice_id, role, language FROM course_audio
      WHERE id = ANY($1::uuid[]) OR (course_code = $2 AND text_normalized = normalize_text($3) AND voice_id LIKE 'human\\_%')
      ORDER BY id FOR UPDATE`, [[...slotOf.keys()], courseCode, line.target_text])).rows;
  const relabelled = [];
  for (const c of clips) {
    if (!hasWord(c.text, from) || (only && !only.clips.includes(c.id))) continue;
    if (c.course_code !== courseCode) fail(plan.index, `clip ${c.id} (${slotOf.get(c.id)}) belongs to ${c.course_code}: it is not renamed from here, relink the line first`, 'CLIP_ELSEWHERE');
    if (hasWord(c.text, to)) fail(plan.index, `clip ${c.id} holds both "${from}" and "${to}"`, 'MIXED_SPELLING');
    const next = respell(c.text, from, to);
    const twin = (await client.query(
      `SELECT id FROM course_audio WHERE course_code = $1 AND text_normalized = normalize_text($2) AND language = $3 AND role = $4 AND voice_id = $5 AND id <> $6`,
      [courseCode, next, c.language, c.role, c.voice_id, c.id])).rows[0];
    if (twin) fail(plan.index, `clip ${c.id}: ${c.voice_id} already has clip ${twin.id} labelled "${next}"`, 'CLIP_TWIN');
    await client.query(`UPDATE course_audio SET text = $2 WHERE id = $1`, [c.id, next]);
    relabelled.push({ audio_id: c.id, slot: slotOf.get(c.id) || 'unlinked take', voice_id: c.voice_id, before: c.text, after: next });
  }
  // Another line playing one of these clips now disagrees with it unless this batch respells it too: reported.
  const alsoOn = (await client.query(
    `SELECT s.id, s.target_text FROM listening_pod_sentences s JOIN listening_pods p ON p.id = s.pod_id
      WHERE p.course_code = $1 AND s.id <> $2
        AND (s.target_audio_id = ANY($3::uuid[]) OR s.sentence_audio_ids && $3::uuid[] OR s.takeg_audio_ids && $3::uuid[])`,
    [courseCode, plan.lineId, relabelled.map(r => r.audio_id)])).rows;

  const cols = Object.keys(patch);
  await client.query(`UPDATE listening_pod_sentences SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1`,
    [plan.lineId, ...cols.map(c => (c === 'target_text' ? patch[c] : JSON.stringify(patch[c])))]);
  const after = (await client.query(`SELECT id, target_text, ${LINE_CLIP_COLS.join(', ')} FROM listening_pod_sentences WHERE id = $1`, [plan.lineId])).rows;
  const kept = assertClipsUnchanged([line], after, plan, fail);
  if (line.canonical_lang_text) {
    const master = await masterText(client, courseCode, line.global_order);
    if (master !== patch.target_text) fail(plan.index, `the master text of ${plan.lineId} did not move with the line`, 'CANON_DRIFT');
  }
  return {
    result: { line_id: plan.lineId, before: line.target_text, after: after[0].target_text, columns: cols, clips: relabelled, also_on: alsoOn,
      ...(line.canonical_lang_text ? { master_text: { before: line.target_text, after: patch.target_text, other_pods_using_it: 0 } } : {}),
      ...(hasWord(line.explainer_text, from) ? { left_alone: 'explainer_text says the old spelling (its own clip speaks it)' } : {}),
      clip_links: `clip links unchanged: ${kept.unchanged} of ${kept.checked}`, clip_ids: Object.fromEntries(LINE_CLIP_COLS.map(c => [c, after[0][c]])) },
    undo_ops: [{ op: 'pod.line.respell', line_id: plan.lineId, from: to, to: from, ...(line.canonical_lang_text ? { canon: true } : {}), only: { columns: cols, clips: relabelled.map(r => r.audio_id) } }],
    changed: true,
  };
}

async function runCastSet(client, plan, courseCode, { evId, fail }) {
  // Lazy: the cast gate (pure; reads the one exchange definition, pod-exchange-graph.cjs), loaded only when this op runs.
  const { checkPodCast } = require('../../tools/pods/pod-cast-gate.cjs');
  const pod = (await client.query(`SELECT id, slug, pod_type, speakers FROM listening_pods WHERE id = $1 AND course_code = $2 FOR UPDATE`, [plan.podId, courseCode])).rows[0];
  if (!pod) fail(plan.index, `no pod ${plan.podId}`, 'NOT_FOUND');
  const serving = !!servesLearners({ slug: pod.slug, podType: pod.pod_type });
  if (serving && !plan.servingOk) fail(plan.index, `${plan.podId} is a serving pod (slug ${pod.slug}): cast the staged pod before the switchover, or say serving_ok:true`, 'SERVING_POD');

  const COLS = `id, scene_number, sentence_number, global_order, speaker, glue_to_next, target_text, known_text, ${LINE_CLIP_COLS.join(', ')}`;
  const readLines = async () => (await client.query(`SELECT ${COLS} FROM listening_pod_sentences WHERE pod_id = $1 ORDER BY global_order, scene_number, sentence_number FOR UPDATE`, [plan.podId])).rows;
  const before = await readLines();
  const courseRow = (await client.query(`SELECT voice_config FROM courses WHERE course_code = $1 FOR UPDATE`, [courseCode])).rows[0];
  if (!courseRow) fail(plan.index, `no course ${courseCode}`, 'NOT_FOUND');
  const vc = courseRow.voice_config && typeof courseRow.voice_config === 'object' ? courseRow.voice_config : {};
  const oldPodCast = vc.podCast === undefined ? null : vc.podCast;
  const oldSpeakers = pod.speakers && typeof pod.speakers === 'object' ? pod.speakers : {};

  // 0. the live pre-check: is this the state the plan was computed against?
  const fpNow = castStateFingerprint({ speakers: oldSpeakers, lines: before, podCast: oldPodCast });
  const drift = ['speakers', 'lines', 'pod_cast'].filter(k => fpNow[k] !== plan.expectCurrent[k]);
  if (drift.length) fail(plan.index, `live ${drift.join(', ')} drifted from the plan (expected ${drift.map(k => `${k}=${plan.expectCurrent[k]}`).join(', ')}; found ${drift.map(k => `${k}=${fpNow[k]}`).join(', ')}) — re-plan on a fresh copy`, 'CAST_DRIFTED');

  // 1. the relabels, each against its line's current label.
  const byId = new Map(before.map(r => [r.id, r]));
  const nextLabel = new Map(before.map(r => [r.id, r.speaker]));
  for (const rl of plan.relabels) {
    const r = byId.get(rl.line_id);
    if (!r) fail(plan.index, `relabel ${rl.line_id}: not a line of ${plan.podId}`, 'NOT_FOUND');
    if (r.speaker !== rl.from) fail(plan.index, `relabel ${rl.line_id}: line says "${r.speaker}", plan says "${rl.from}"`, 'CAST_DRIFTED');
    nextLabel.set(r.id, rl.to);
  }
  for (let i = 0; i + 1 < before.length; i++) {
    const a = before[i], b = before[i + 1];
    if (a.glue_to_next && a.speaker === b.speaker && nextLabel.get(a.id) !== nextLabel.get(b.id)) {
      fail(plan.index, `relabel splits the glued chain ${a.id} → ${b.id} (the player chains glue by raw speaker string)`, 'GLUE_SPLIT');
    }
  }
  const labelsAfter = new Set(before.map(r => canonicalSpeaker(nextLabel.get(r.id))).filter(Boolean));
  const keys = new Set(Object.keys(plan.speakers));
  const uncastLabels = [...labelsAfter].filter(l => !keys.has(l));
  const unusedKeys = [...keys].filter(k => !labelsAfter.has(k));
  if (uncastLabels.length || unusedKeys.length) {
    fail(plan.index, `the cast must name exactly the pod's labels: uncast ${uncastLabels.join(', ') || 'none'}; unused keys ${unusedKeys.join(', ') || 'none'}`, 'CAST_KEYS_MISMATCH');
  }

  // 2. the cast rule, judged by the very gate the switchover runs (cast part, target track).
  const gateRows = before.map(r => ({ ...r, speaker: nextLabel.get(r.id) }));
  const gate = checkPodCast({ rows: gateRows, speakers: plan.speakers, track: 'target', course: courseCode });
  if (gate.uncast.length || gate.sameVoicePairs.length) fail(plan.index, `the cast gate would refuse this cast: ${gate.failures.join(' | ')}`, 'CAST_GATE');

  // The casting before, for the approval decision.
  const podsBefore = (await client.query(`SELECT id, speakers FROM listening_pods WHERE course_code = $1 FOR UPDATE`, [courseCode])).rows;
  const fpBefore = approvals.castFingerprint(podsBefore);
  const linesBefore = approvals.castLines(podsBefore);

  // 3. write: lines, pod cast, course podCast.
  for (const rl of plan.relabels) {
    const u = await client.query(`UPDATE listening_pod_sentences SET speaker = $2 WHERE id = $1 AND pod_id = $3 AND speaker = $4`, [rl.line_id, rl.to, plan.podId, rl.from]);
    if (u.rowCount !== 1) fail(plan.index, `relabel ${rl.line_id} touched ${u.rowCount} rows`, 'CAST_DRIFTED');
  }
  await client.query(`UPDATE listening_pods SET speakers = $2 WHERE id = $1`, [plan.podId, JSON.stringify(plan.speakers)]);
  if (plan.setPodCast) {
    const next = { ...vc };
    if (plan.podCast === null) delete next.podCast; else next.podCast = plan.podCast;
    await client.query(`UPDATE courses SET voice_config = $2 WHERE course_code = $1`, [courseCode, JSON.stringify(next)]);
  }

  // The proofs: texts + clip links on every line, and voice_config.voices, before and after.
  const after = await readLines();
  const textKey = (r) => JSON.stringify([r.target_text ?? null, r.known_text ?? null]);
  const a = new Map(after.map(r => [r.id, r]));
  const moved = before.filter(r => !a.has(r.id) || clipKey(a.get(r.id)) !== clipKey(r) || textKey(a.get(r.id)) !== textKey(r)).map(r => r.id);
  if (moved.length || before.length !== after.length) fail(plan.index, `texts or clip links would move on ${moved.length || 'some'} line(s): ${moved.slice(0, 10).join(', ')} — nothing written`, 'CLIP_LINKS_MOVED');
  const vcAfter = (await client.query(`SELECT voice_config FROM courses WHERE course_code = $1`, [courseCode])).rows[0].voice_config || {};
  if (stableJson(vcAfter.voices ?? null) !== stableJson(vc.voices ?? null)) fail(plan.index, 'voice_config.voices changed — nothing written', 'VOICES_CHANGED');

  // 4. the voice approval: carried only when the casting is the same casting with labels moved.
  const podsAfter = (await client.query(`SELECT id, speakers FROM listening_pods WHERE course_code = $1`, [courseCode])).rows;
  const fpAfter = approvals.castFingerprint(podsAfter);
  const renameOf = new Map(); // old canonical label → set of new canonical labels, this pod only
  for (const r of before) {
    const o = canonicalSpeaker(r.speaker), n = canonicalSpeaker(nextLabel.get(r.id));
    if (!renameOf.has(o)) renameOf.set(o, new Set());
    renameOf.get(o).add(n);
  }
  const relabelledBefore = [...new Set(linesBefore.flatMap(l => {
    const p = l.split('|');
    if (p[0] !== plan.podId || !renameOf.has(p[1])) return [l];
    return [...renameOf.get(p[1])].map(n => [p[0], n, ...p.slice(2)].join('|'));
  }))].sort();
  const pureRelabel = JSON.stringify(relabelledBefore) === JSON.stringify(approvals.castLines(podsAfter));
  const appRow = (await client.query(`SELECT value FROM app_config WHERE key = $1 FOR UPDATE`, [APPROVALS_KEY])).rows[0];
  const approval = appRow && appRow.value ? appRow.value[courseCode] : null;
  let approvalState;
  if (!approval) approvalState = { state: 'no_approval', note: 'no voice approval on record for this course; nothing to carry' };
  else if (approval.cast_fingerprint !== fpBefore) approvalState = { state: 'already_stale', note: `approval was for ${approval.cast_fingerprint}, casting before was ${fpBefore}; left as it was` };
  else if (fpBefore === fpAfter) approvalState = { state: 'current', note: 'fingerprint unchanged' };
  else if (!pureRelabel) approvalState = { state: 'goes_stale', from_fingerprint: fpBefore, to_fingerprint: fpAfter, note: 'voices changed, not just labels: the approval is left as it was and is now stale — Kai re-approves the new casting' };
  else {
    const carried = { ...approval, cast_fingerprint: fpAfter,
      carried: [...(Array.isArray(approval.carried) ? approval.carried : []),
        { from_fingerprint: fpBefore, to_fingerprint: fpAfter, by: 'pod.cast.set', relabels: plan.relabels.length, event_id: evId || null, at: new Date().toISOString() }] };
    await client.query(`UPDATE app_config SET value = $2, updated_at = now() WHERE key = $1`, [APPROVALS_KEY, JSON.stringify({ ...appRow.value, [courseCode]: carried })]);
    approvalState = { state: 'carried', from_fingerprint: fpBefore, to_fingerprint: fpAfter };
  }

  const fpAfterState = castStateFingerprint({ speakers: plan.speakers, lines: after, podCast: plan.setPodCast ? plan.podCast : oldPodCast });
  const voicesAfter = [...new Set(Object.values(plan.speakers).map(e => e.target.voice_id))].sort();
  return {
    result: { pod_id: plan.podId, slug: pod.slug, serving, lines_relabelled: plan.relabels.length, cast_keys: Object.keys(plan.speakers).length,
      target_voices: voicesAfter, pod_cast: plan.setPodCast ? (plan.podCast === null ? 'removed' : 'replaced') : 'left as it was',
      gate: { cast_ok: true, voices_in_use: gate.voicesInUse, exchange_pairs: gate.exchangePairs, clip_findings: gate.clipFailures },
      clip_links: `texts and clip links unchanged on ${before.length} of ${before.length} lines`,
      state_fingerprint: { before: fpNow, after: fpAfterState }, cast_fingerprint: { before: fpBefore, after: fpAfter }, approval: approvalState },
    undo_ops: [{ op: 'pod.cast.set', pod_slug: plan.slug, speakers: oldSpeakers,
      relabels: plan.relabels.map(r => ({ line_id: r.line_id, from: r.to, to: r.from })),
      ...(plan.setPodCast ? { pod_cast: oldPodCast } : {}), expect_current: fpAfterState, ...(serving ? { serving_ok: true } : {}) }],
    changed: plan.relabels.length > 0 || stableJson(oldSpeakers) !== stableJson(plan.speakers) || (plan.setPodCast && stableJson(oldPodCast) !== stableJson(plan.podCast)),
  };
}

const bareVoice = (v) => String(v || '').trim().toLowerCase().replace(/^(xai|azure|cartesia|elevenlabs|google)_/, '');

async function refuseServing(client, podId, plan, fail) {
  const p = (await client.query(`SELECT id, slug, pod_type FROM listening_pods WHERE id = $1`, [podId])).rows[0];
  if (!p) fail(plan.index, `no pod ${podId}`, 'NOT_FOUND');
  if (servesLearners({ slug: p.slug, podType: p.pod_type })) {
    fail(plan.index, `${podId} serves learners (slug ${p.slug}) — a live pod is never edited in place; edit the held pod and switch it over (tools/pods/pod-switchover.cjs)`, 'SERVING_POD');
  }
  return p;
}

async function runSpeakerVoice(client, plan, courseCode, { fail }) {
  const { englishPodKnownVoice } = require('./pod-line-voice.cjs');
  await refuseServing(client, plan.podId, plan, fail);
  const pod = (await client.query(`SELECT id, speakers FROM listening_pods WHERE id = $1 AND course_code = $2 FOR UPDATE`, [plan.podId, courseCode])).rows[0];
  const speakers = pod && pod.speakers && typeof pod.speakers === 'object' ? pod.speakers : {};
  const entry = speakers[plan.speaker];
  if (!entry || typeof entry !== 'object') fail(plan.index, `"${plan.speaker}" is not a key of the ${plan.podId} cast`, 'NOT_IN_CAST');
  const before = await linesOf(client, plan.podId);
  // An English side is held to the English pod voices for the speaker's sex.
  const course = (await client.query(`SELECT known_lang, target_lang FROM courses WHERE course_code = $1`, [courseCode])).rows[0] || {};
  const iso2 = (l) => String(l || '').toLowerCase().slice(0, 2);
  const english = iso2(plan.side === 'known' ? course.known_lang : course.target_lang) === 'en';
  if (english && plan.provider !== 'human') {
    const g = englishPodKnownVoice({ courseCode, voiceId: plan.voiceId, gender: entry.gender === 'f' || entry.gender === 'm' ? entry.gender : null, podId: plan.podId });
    if (g.refuse) fail(plan.index, g.message, g.code);
  }
  const prev = entry[plan.side] && typeof entry[plan.side] === 'object' ? entry[plan.side] : null;
  const unchanged = !!prev && bareVoice(prev.voice_id) === bareVoice(plan.voiceId) && (prev.provider || 'cartesia') === plan.provider;
  if (!unchanged) {
    const nextSide = { ...(prev || {}), voice_id: plan.voiceId, provider: plan.provider };
    delete nextSide.name; // a name belonged to the old voice
    const next = { ...speakers, [plan.speaker]: { ...entry, [plan.side]: nextSide } };
    await client.query(`UPDATE listening_pods SET speakers = $2 WHERE id = $1`, [plan.podId, JSON.stringify(next)]);
  }
  const clips = assertClipsUnchanged(before, await linesOf(client, plan.podId), plan, fail);
  const prevId = prev && prev.voice_id ? (/^(cartesia|azure|elevenlabs|human)_/.test(prev.voice_id) ? prev.voice_id : `${prev.provider || 'cartesia'}_${prev.voice_id}`) : null;
  return {
    result: { pod_id: plan.podId, speaker: plan.speaker, side: plan.side, before: prev, after: { voice_id: plan.voiceId, provider: plan.provider },
      clip_links: `clip links unchanged: ${clips.unchanged} of ${clips.checked}`,
      next: unchanged ? 'nothing to do' : "render each of this speaker's lines with {podSentenceId, podCast:true}, then link-clip (replace + expectCurrent)" },
    undo_ops: unchanged || !prevId ? [] : [{ op: 'pod.speaker.voice', pod_slug: plan.slug, speaker: plan.speaker, side: plan.side, voice_id: prevId }],
    changed: !unchanged,
  };
}

async function runLineWords(client, plan, courseCode, { fail }) {
  const { castFor } = require('./pod-line-voice.cjs');
  const line = (await client.query(
    `SELECT s.id, s.pod_id, s.speaker, s.target_text, s.known_text, ${LINE_CLIP_COLS.map(c => 's.' + c).join(', ')}, p.speakers
       FROM listening_pod_sentences s JOIN listening_pods p ON p.id = s.pod_id
      WHERE s.id = $1 AND p.course_code = $2 FOR UPDATE OF s`, [plan.lineId, courseCode])).rows[0];
  if (!line) fail(plan.index, `no pod line ${plan.lineId} in ${courseCode}`, 'NOT_FOUND');
  await refuseServing(client, line.pod_id, plan, fail);
  const SIDES = { target_text: { clip: 'target_audio_id', split: ['sentence_audio_ids', 'takeg_audio_ids'], cast: 'target' },
    known_text: { clip: 'known_audio_id', split: ['sentence_known_audio_ids'], cast: 'known' } };
  const patch = {}; const undoSet = {}; const undoClips = {}; const sides = [];
  for (const [col, next] of Object.entries(plan.set)) {
    const sd = SIDES[col];
    const newClipId = plan.clips[sd.clip];
    const prev = line[col];
    if (prev === next && line[sd.clip] === newClipId) { sides.push({ side: col, changed: false }); continue; }
    const c = (await client.query(`SELECT id, text, voice_id FROM course_audio WHERE id = $1`, [newClipId])).rows[0];
    if (!c) fail(plan.index, `${sd.clip} ${newClipId} has no course_audio row`, 'NOT_FOUND');
    if (!sameWords(c.text, next)) fail(plan.index, `${col}: clip ${newClipId} says "${c.text}", not "${next}"`, 'CLIP_TEXT_MISMATCH');
    const cur = line[sd.clip] ? (await client.query(`SELECT voice_id FROM course_audio WHERE id = $1`, [line[sd.clip]])).rows[0] : null;
    const cast = castFor(line.speakers, line.speaker);
    const castVoice = cast && cast[sd.cast] && cast[sd.cast].voice_id;
    // A STAND-IN POD's English (aran-clone-standin.cjs POD_STANDIN_PODS, cs #445·AO): the cast names the human reader, whose
    // take may not exist yet, so the clone of the character's sex is that side's voice too — exactly what the render route
    // speaks an empty line in. Never the other sex's clone.
    const standIn = sd.cast === 'known' ? require('./aran-clone-standin.cjs').podStandInVoice({ podId: line.pod_id, gender: cast && cast.gender }) : null;
    const okVoices = [cur && cur.voice_id, castVoice, standIn].filter(Boolean).map(bareVoice);
    if (!okVoices.includes(bareVoice(c.voice_id))) fail(plan.index, `${col}: clip ${newClipId} is voiced ${c.voice_id}; this line's ${sd.cast} side speaks ${okVoices.join(' / ') || '(nothing)'}`, 'CLIP_VOICE_MISMATCH');
    patch[col] = next; patch[sd.clip] = newClipId;
    for (const sc of sd.split) patch[sc] = null;
    undoSet[col] = prev; undoClips[sd.clip] = line[sd.clip];
    sides.push({ side: col, changed: true, before: prev, after: next, clip_before: line[sd.clip], clip_after: newClipId, clip_voice: c.voice_id,
      split_nulled: sd.split.filter(sc => Array.isArray(line[sc]) && line[sc].some(Boolean)) });
  }
  const cols = Object.keys(patch);
  if (cols.length) {
    await client.query(`UPDATE listening_pod_sentences SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1`, [plan.lineId, ...cols.map(c => patch[c])]);
  }
  const changed = sides.some(x => x.changed);
  return {
    result: { line_id: plan.lineId, speaker: line.speaker, sides },
    // Undo puts the old words and the old whole-turn clip back; nulled split arrays are not restored (they spoke the old words).
    undo_ops: changed && Object.values(undoClips).every(Boolean) ? [{ op: 'pod.line.words', line_id: plan.lineId, set: undoSet, clips: undoClips }] : [],
    changed,
  };
}

async function runPodOp(client, plan, courseCode, ctx) {
  if (plan.podOp === 'cast') return runCastSet(client, plan, courseCode, ctx);
  if (plan.podOp === 'rename') return runRename(client, plan, courseCode, ctx);
  if (plan.podOp === 'voice') return runSpeakerVoice(client, plan, courseCode, ctx);
  if (plan.podOp === 'words') return runLineWords(client, plan, courseCode, ctx);
  if (plan.podOp === 'respell') return runLineRespell(client, plan, courseCode, ctx);
  return runLineText(client, plan, courseCode, ctx);
}

const POD_OP_HELP = {
  'pod.speaker.rename': { key: 'pod_slug', from: 'speaker label now', to: 'speaker label wanted',
    moves: 'every line of the pod labelled FROM (or "FROM (…)"), the pod speakers key and its variants, and the course cast voice_config.podCast entry (copied to TO; FROM removed only when no line of the course still uses it)',
    refusals: 'FROM_NOT_PRESENT, TO_EXISTS, CLIP_LINKS_MOVED (every line\'s clip ids compared before/after), CASTING_CHANGED',
    approval: 'a current pod voice approval is carried to the new fingerprint in the same transaction (recorded under approval.carried); a stale one stays stale',
    note: 'canonical_pod_scenarios.speaker is never touched' },
  'pod.cast.set': { key: 'pod_slug', speakers: 'the WHOLE new listening_pods.speakers {label: {gender, variants?, target:{voice_id,…}, known?}}', relabels: '[{line_id, from, to}] scene-unique relabels (optional)',
    pod_cast: 'courses.voice_config.podCast replacement (object), null to remove, omitted to leave', expect_current: '{speakers, lines, pod_cast}: castStateFingerprint of the state the plan was computed on',
    serving_ok: 'true to cast a pod on a serving slug (refused otherwise: SERVING_POD)',
    refusals: 'CAST_DRIFTED, CAST_KEYS_MISMATCH, GLUE_SPLIT, CAST_GATE (uncast or same-voice exchange under tools/pods/pod-cast-gate.cjs), CLIP_LINKS_MOVED, VOICES_CHANGED, SERVING_POD, NOT_FOUND',
    approval: 'carried when only labels moved (same voices on the same characters); otherwise left to go stale and reported (goes_stale)',
    planner: 'tools/pods/pod-cast-planner.cjs emits this op for a pod (k voices, Kai\'s pod voice rule)' },
  'pod.line.text': { key: 'line_id', set: 'target_text and/or known_text', note: 'diacritics/case/punctuation only (WORDS_CHANGED otherwise); relabels the linked clip\'s text first when it is this course\'s clip, then the row; clip links never move (CLIP_LINKS_MOVED)' },
  'pod.line.respell': { key: 'line_id', from: 'spelling now', to: 'spelling wanted', pairs: RESPELLINGS.map(p => p.join(' / ')), expect: '{target_text?, target_audio_id?, …clip columns}: DRIFT if the row differs',
    note: "a ruled respelling of one target word said the same: relabels the line's target clips and this course's unlinked human takes of the line first, then the row and its stored pieces; clip links never move",
    canon: 'true for a line of a canon-bound pod: the master text moves with it, only while no other pod uses that master text',
    refusals: 'DRIFT, MIXED_SPELLING, CLIP_ELSEWHERE, CLIP_TWIN, CANON_BOUND, CANON_SHARED, CANON_DRIFT, CLIP_LINKS_MOVED, NOT_FOUND' },
  'pod.speaker.voice': { key: 'pod_slug', speaker: 'a key of the pod cast', side: 'target | known', voice_id: 'provider-prefixed voice id',
    note: "held pods only (SERVING_POD); an English side takes only English pod voices for the speaker's sex; no line or clip moves (CLIP_LINKS_MOVED)" },
  'pod.line.words': { key: 'line_id', set: 'target_text and/or known_text (new words)', clips: '{target_audio_id?, known_audio_id?}: the EXISTING clip saying the new words, per side changed',
    note: "held pods only (SERVING_POD); the clip must say the new words (CLIP_TEXT_MISMATCH) in the side's current or cast voice (CLIP_VOICE_MISMATCH); the side's split arrays are nulled" },
};

module.exports = { planPodOp, runPodOp, POD_OP_HELP, renamedLabel, sameWords, respell, respellJson, ruledSpelling, LINE_CLIP_COLS, castStateFingerprint, stableJson };
