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
//   pod.speaker.voice {pod_slug, speaker, side, voice_id}                       (cs #383·AN, 2026-12-01)
//     Casts ONE speaker of a HELD pod on one side: listening_pods.speakers[speaker][side].voice_id (+ provider) and nothing
//     else — no line, no clip link, no other speaker moves. Built for Kai's YES (1 Dec 17:28Z) to a second male English pod
//     voice: eng_for_spa Pod 1's Bar Customer 2 and Diner 2 each exchange lines with another Tom-006 man, which the cast gate
//     refuses. Refused when the pod serves learners (serving-slug.cjs: a live pod is never re-cast in place, it is switched
//     over), when the speaker is not in the cast (NOT_IN_CAST), when an ENGLISH side's voice is not an English pod voice for
//     the speaker's sex (englishPodKnownVoice, pod-line-voice.cjs), and, for the second man's voice, unless secondManAllowed
//     says the speaker really is the second man of a two-men exchange (SECOND_MAN_NOT_NEEDED). Clips are moved by rendering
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
  const { englishPodKnownVoice, secondManAllowed, ENGLISH_POD_SECOND_MAN } = require('./pod-line-voice.cjs');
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
  let secondMan = null;
  if (bareVoice(plan.voiceId) === bareVoice(ENGLISH_POD_SECOND_MAN)) {
    const rows = (await client.query(`SELECT scene_number, sentence_number, speaker FROM listening_pod_sentences WHERE pod_id = $1 ORDER BY global_order, scene_number, sentence_number`, [plan.podId])).rows;
    secondMan = secondManAllowed({ rows, speakers, speaker: plan.speaker, side: plan.side });
    if (!secondMan.ok) fail(plan.index, secondMan.reason, 'SECOND_MAN_NOT_NEEDED');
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
      second_man: secondMan, clip_links: `clip links unchanged: ${clips.unchanged} of ${clips.checked}`,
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
    const okVoices = [cur && cur.voice_id, castVoice].filter(Boolean).map(bareVoice);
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
  if (plan.podOp === 'rename') return runRename(client, plan, courseCode, ctx);
  if (plan.podOp === 'voice') return runSpeakerVoice(client, plan, courseCode, ctx);
  if (plan.podOp === 'words') return runLineWords(client, plan, courseCode, ctx);
  return runLineText(client, plan, courseCode, ctx);
}

const POD_OP_HELP = {
  'pod.speaker.rename': { key: 'pod_slug', from: 'speaker label now', to: 'speaker label wanted',
    moves: 'every line of the pod labelled FROM (or "FROM (…)"), the pod speakers key and its variants, and the course cast voice_config.podCast entry (copied to TO; FROM removed only when no line of the course still uses it)',
    refusals: 'FROM_NOT_PRESENT, TO_EXISTS, CLIP_LINKS_MOVED (every line\'s clip ids compared before/after), CASTING_CHANGED',
    approval: 'a current pod voice approval is carried to the new fingerprint in the same transaction (recorded under approval.carried); a stale one stays stale',
    note: 'canonical_pod_scenarios.speaker is never touched' },
  'pod.line.text': { key: 'line_id', set: 'target_text and/or known_text', note: 'diacritics/case/punctuation only (WORDS_CHANGED otherwise); relabels the linked clip\'s text first when it is this course\'s clip, then the row; clip links never move (CLIP_LINKS_MOVED)' },
  'pod.speaker.voice': { key: 'pod_slug', speaker: 'a key of the pod cast', side: 'target | known', voice_id: 'provider-prefixed voice id',
    note: "held pods only (SERVING_POD); an English side takes only English pod voices for the speaker's sex; the second man's voice only for the second man of a two-men exchange (SECOND_MAN_NOT_NEEDED); no line or clip moves (CLIP_LINKS_MOVED)" },
  'pod.line.words': { key: 'line_id', set: 'target_text and/or known_text (new words)', clips: '{target_audio_id?, known_audio_id?}: the EXISTING clip saying the new words, per side changed',
    note: "held pods only (SERVING_POD); the clip must say the new words (CLIP_TEXT_MISMATCH) in the side's current or cast voice (CLIP_VOICE_MISMATCH); the side's split arrays are nulled" },
};

module.exports = { planPodOp, runPodOp, POD_OP_HELP, renamedLabel, sameWords, LINE_CLIP_COLS };
