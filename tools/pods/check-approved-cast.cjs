#!/usr/bin/env node
'use strict';
// Read-only: does EVERY clip a pod line holds speak in the voice approved for THAT line? (cs #149, 2026-12-29)
//
// WHY, when pod-cast-gate.cjs already checks the clips: the gate asks whether a voice is anywhere in the pod's STORED cast,
// so a man's line in the woman's voice passes, and a cast that was never updated passes too. A re-recorded pod needs the
// stricter question before learners get it: this line, this side, this one voice, named in a file a person approved.
// Nothing here trusts the switch plan: the lines and clips are read after the switch, through Popty's own page route
// (GET /api/pod-scripts/:course). A worker's own connection is quietly sent to last night's copy, so this opens none, and
// it refuses an answer that does not say it came from the live database.
//
// Checked on every line, course language and English: whole line, sentence clips, drill pieces on the line (the gate's SLOTS).
//   voice      the clip speaks in any voice but the approved one, or has no voice on record
//   dangling   the id has no course_audio row
//   missing    no whole-line clip, or a gap inside the sentence clips
//   sentences  a line of several sentences without one clip each on both sides, or a lone sentence clip
//   words      the clip's recorded words are blank or not the line's words (each sentence clip its own sentence; drill pieces in order)
//   cast       a line the approved file does not name, a name with no line, or one line twice
//   left       a line pod-rerecord's plan could not settle (switch-left.json; the switch-plan.json beside it must be for this pod)
//   unread     an explainer or note clip on the line: nothing plays them today, so nothing would show an old voice there
//   drill      the app holds a drill file for this course: learners hear THOSE clips and this check does not read them
// Listed, not failed: words that differ in punctuation only, and sentence clips whose cut points the text cannot prove.
// NOT checked: what the audio really says (words are the clip's stored text; a person listens), and any English the app
// finds by its text while playing instead of by clip id.
//
// APPROVED FILE: { podId, voices: { target: {m, f}, known: {m, f} }, lines: { "SC01-S001": { target: "m", known: "m", sentences?: 2 } } }
//   `sentences` overrides the count from full stops: Thai writes none, "Dr. Smit" has one too many, and 1 = a line approved
//   to play whole. Those lines are listed in the output.
//
//   node tools/pods/check-approved-cast.cjs <approved.json> (--left switch-left.json | --no-left) --app <learning-app checkout> [--out report.json]
// Fetch the app checkout first: its origin/main and origin/staging are read for a drill file, and must match GitHub's.
// Refused: a retired pod, and a course the app serves from another course's pod (Welsh v2 → the original): check that one.
// Exit 0 = every line clean; 2 = faults, all listed; 1 = could not check. Writes nothing to the database.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { SLOTS, dense } = require('./pod-cast-gate.cjs');
const { sentenceCount } = require('./switch-pod-clip-pointers.cjs');

const BOUNDARY = /(?<=[.!?])\s+/; // the player's POD_SENTENCE_BOUNDARY, as in switch-pod-clip-pointers.cjs
const DRILL_DIR = 'packages/player-vue/src/data/podDrillPieces';
const bare = (v) => String(v || '').trim().toLowerCase().replace(/^(xai|azure|cartesia|elevenlabs|google)_/, '');
const lineKey = (id) => String(id).split(':').pop();
const POD_SOURCE = 'shared/podSourceCourse.ts';
const POPTY = 'http://localhost:3470';
const UNREAD = ['explainer_audio_id', 'note_audio_id'];
/** dense, but keeping accents: å is not a. İ first, because lower-casing it leaves a loose dot. */
const letters = (s) => String(s ?? '').normalize('NFKC').replace(/İ/g, 'i').toLowerCase().replace(/\[pause\]/g, '').normalize('NFC').replace(/[^\p{L}\p{N}\p{M}]+/gu, '');
/** Punctuation kept too; only capitals, spacing and a render's own pause (a … standing alone) are ignored. */
const marks = (s) => String(s ?? '').normalize('NFC').replace(/İ/g, 'i').toLowerCase().replace(/(?<=\s)…(?=\s)/g, '').replace(/\s+/g, '');
const list = (v) => (Array.isArray(v) ? v : []);

/** Pure. The route's answer → rows + clips. Throws unless it is a full reading of this pod from the live database. */
function fromAnswer(answer, podId) {
  if (answer?.pod_id !== podId) throw new Error(`asked for ${podId}, Popty answered ${answer?.pod_id}`);
  if (answer.live_database !== true) throw new Error('Popty does not say this came from the live database: not checked');
  if (answer.retired) throw new Error(`${podId} is a retired pod: learners are not served it`);
  const rows = [];
  const clips = {};
  for (const line of (answer.scenes || []).flatMap((s) => s.lines)) {
    const a = line.audio;
    if (!a?.loaded || !a.stored) throw new Error(`${line.id}: clips were not read`);
    for (const c of [a.target, a.known, ...a.target_splits, ...a.known_splits, ...a.drill_pieces]) {
      if (c?.found) clips[c.id] = { text: c.text, voice_id: c.voice_id };
    }
    rows.push({
      id: line.id, global_order: line.global_order, speaker: line.speaker_raw, target_text: line.target_text, known_text: line.known_text,
      target_audio_id: a.target?.id ?? null, known_audio_id: a.known?.id ?? null, ...a.stored,
    });
  }
  return { rows, clips };
}

/** Are the words right, compared through `norm` (dense or letters)? Whole line equal; sentence clips joined equal and each its own sentence; drill pieces in order. */
function wordsFit(slot, clipTexts, lineText, norm) {
  const texts = clipTexts.map(norm);
  if (texts.some((t) => !t)) return false;
  const line = norm(lineText);
  if (slot.sparse) {
    let from = 0;
    return texts.every((t) => { const at = line.indexOf(t, from); from = at + t.length; return at >= 0; });
  }
  if (texts.join('') !== line) return false;
  const own = String(lineText || '').split(BOUNDARY).map(norm).filter(Boolean);
  return slot.kind === 'whole' || own.length !== texts.length || own.every((t, i) => t === texts[i]);
}

/** Pure. */
function checkApprovedCast({ rows, clips, approved, left = [], drillFiles = [] }) {
  const faults = [];
  const byApproval = []; // lines whose sentence count a person set
  const toHear = []; // passes, but only an ear or an eye can settle it
  const voiceLines = {}; // approved voice → lines
  const checked = Object.fromEntries(SLOTS.map((s) => [s.field, { lines: 0, clips: 0 }]));
  const seen = new Set();
  for (const side of ['target', 'known']) for (const sex of ['m', 'f']) {
    if (!bare(approved?.voices?.[side]?.[sex])) throw new Error(`approved file names no ${side} voice for ${sex}`);
  }
  for (const row of rows) {
    const key = lineKey(row.id);
    const fault = (kind, field, detail, extra = {}) => faults.push({ line: key, speaker: row.speaker, kind, field, detail, ...extra });
    if (seen.has(key)) fault('cast', null, 'this line is in the pod twice');
    seen.add(key);
    const want = approved.lines?.[key];
    if (!want) { fault('cast', null, 'not in the approved file'); continue; }
    const counted = Math.max(sentenceCount(row.target_text), sentenceCount(row.known_text));
    const several = want.sentences ?? counted;
    if (several !== counted) byApproval.push({ line: key, counted, approved: several });
    for (const side of ['target', 'known']) {
      const name = `${side} ${want[side]} ${approved.voices[side][want[side]] || 'NO VOICE'}`;
      voiceLines[name] = (voiceLines[name] || 0) + 1;
    }
    for (const field of UNREAD) {
      if (row[field] === undefined) throw new Error(`${field} was not read`);
      if (row[field]) fault('unread', field, `holds clip ${row[field]}; this field should be empty`, { clip: row[field] });
    }
    for (const slot of SLOTS) {
      if (row[slot.field] === undefined) throw new Error(`${slot.field} was not read`);
      const voice = approved.voices[slot.side][want[slot.side]];
      if (!voice) { fault('cast', slot.field, `approved file gives no ${slot.side} voice for this line`); continue; }
      const raw = slot.kind === 'whole' ? [row[slot.field]] : list(row[slot.field]);
      const ids = raw.filter(Boolean);
      if (ids.length) checked[slot.field].lines++;
      if (!slot.sparse && ids.length < raw.length) fault('missing', slot.field, slot.kind === 'whole' ? 'no whole-line clip' : `${raw.length - ids.length} gap(s) in the sentence clips`);
      if (slot.kind === 'split' && !slot.sparse) {
        const need = several > 1 ? several : 0;
        if (ids.length !== need) fault('sentences', slot.field, `${ids.length} sentence clip(s), needs ${need}`);
      }
      for (const id of ids) {
        const clip = clips[id];
        if (!clip) { fault('dangling', slot.field, `clip ${id} has no course_audio row`, { clip: id }); continue; }
        checked[slot.field].clips++;
        if (bare(clip.voice_id) !== bare(voice)) fault('voice', slot.field, `speaks in ${clip.voice_id || 'no recorded voice'}, approved is ${voice}`, { clip: id });
      }
      if (!ids.length || ids.some((id) => !clips[id])) continue; // already reported
      const texts = ids.map((id) => clips[id].text);
      const line = row[slot.textField];
      const said = `clip says "${texts.join(' | ')}", line says "${line}"`;
      if (!wordsFit(slot, texts, line, dense)) fault('words', slot.field, said);
      else if (!wordsFit(slot, texts, line, letters)) fault('words', slot.field, `accents differ: ${said}`);
      else if (!slot.sparse) {
        if (marks(texts.join('')) !== marks(line)) toHear.push({ line: key, field: slot.field, why: `punctuation differs: ${said}` });
        if (slot.kind === 'split' && sentenceCount(line) !== ids.length) toHear.push({ line: key, field: slot.field, why: `cut points not proved by the text: ${said}` });
      }
    }
  }
  for (const key of Object.keys(approved.lines || {})) if (!seen.has(key)) faults.push({ line: key, kind: 'cast', field: null, detail: 'approved, but the pod has no such line' });
  const byOrder = new Map(rows.map((r) => [r.global_order, lineKey(r.id)])); // the plan names a line by its running order
  for (const l of left) faults.push({ line: l.id ? lineKey(l.id) : byOrder.get(l.g) ?? `#${l.g}`, kind: 'left', field: null, detail: l.why || 'the plan could not settle this line' });
  for (const f of drillFiles) faults.push({ line: 'whole pod', kind: 'drill', field: null, detail: `the app plays separate drill clips from ${f}, which this check does not read` });
  const tally = {};
  for (const f of faults) tally[f.kind] = (tally[f.kind] || 0) + 1;
  return { ok: rows.length > 0 && !faults.length, lines: rows.length, checked, voiceLines, byApproval, toHear, tally, faults };
}

/** Pure. Every flag known, every flag's file named, and the plan's leftovers answered for one way or the other. */
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-left') out.noLeft = true;
    else if (['--left', '--app', '--out'].includes(a)) {
      const v = argv[++i];
      if (!v || v.startsWith('--')) throw new Error(`${a} needs a path`);
      out[a.slice(2)] = v;
    } else if (a.startsWith('--') || out.approved) throw new Error(`do not know "${a}"`);
    else out.approved = a;
  }
  if (!out.approved) throw new Error('name the approved file');
  if (Boolean(out.left) === Boolean(out.noLeft)) throw new Error('give --left <switch-left.json>, or --no-left if no plan was run');
  if (!out.app) throw new Error('give --app <learning-app checkout>');
  return out;
}

/** Pure. The course whose pod the app serves for this one, read from podSourceCourse.ts. Throws if it reads any other way. */
function podSourceOf(source, course) {
  const pairs = [...source.matchAll(/if \(courseCode === '([a-z0-9_]+)'\) return '([a-z0-9_]+)'/g)];
  if (pairs.length !== (source.match(/\bif\b/g) || []).length || (source.match(/\breturn\b/g) || []).length !== pairs.length + 1 || !/return courseCode\s*;?\s*\}\s*$/.test(source)) {
    throw new Error(`${POD_SOURCE} is not written the way this reads it, so the pod learners get cannot be told`);
  }
  return pairs.find((p) => p[1] === course)?.[2] ?? course;
}

/** The app's drill files for a course on the two branches learners and testers are served from. */
function drillFilesFor(app, course) {
  const git = (...a) => execFileSync('git', ['-C', app, ...a], { encoding: 'utf8' }).trim();
  const top = git('rev-parse', '--show-toplevel'); // ls-tree reads paths from the current folder
  const inTop = (...a) => execFileSync('git', ['-C', top, ...a], { encoding: 'utf8' }).trim();
  const found = [];
  const read = [];
  for (const name of ['main', 'staging']) {
    const branch = `origin/${name}`;
    const now = git('ls-remote', 'origin', `refs/heads/${name}`).split(/\s/)[0];
    if (!now || now !== git('rev-parse', branch)) throw new Error(`${branch} in ${app} is not what GitHub has now: fetch it first`);
    const from = podSourceOf(inTop('show', `${branch}:${POD_SOURCE}`), course);
    if (from !== course) throw new Error(`${branch} serves ${course} from ${from}'s pod: check ${from} instead`);
    read.push(`${branch} ${git('rev-parse', '--short', branch)}`);
    if (!inTop('ls-tree', '--name-only', branch, `${DRILL_DIR}/`)) throw new Error(`${branch} has no ${DRILL_DIR}: the app has moved its drill files, so this cannot tell`);
    if (inTop('ls-tree', '--name-only', branch, `${DRILL_DIR}/${course}.json`)) found.push(`${branch}:${DRILL_DIR}/${course}.json`);
  }
  return { found, read };
}

async function main() {
  const opt = parseArgs(process.argv.slice(2));
  const approved = JSON.parse(fs.readFileSync(opt.approved, 'utf8'));
  const left = opt.left ? JSON.parse(fs.readFileSync(opt.left, 'utf8')) : [];
  if (!Array.isArray(left)) throw new Error(`${opt.left} is not a list of lines`);
  if (opt.left) {
    const planFile = path.join(path.dirname(opt.left), 'switch-plan.json');
    const planned = JSON.parse(fs.readFileSync(planFile, 'utf8')).podId;
    if (planned !== approved.podId) throw new Error(`${planFile} is for ${planned}, not ${approved.podId}: wrong leftovers file`);
  }
  const [course, slug] = String(approved.podId).split(':');
  if (!course || !slug) throw new Error(`the approved file's podId is "${approved.podId}", not <course>:<pod>`);
  const drill = drillFilesFor(opt.app, course);
  const url = `${POPTY}/api/pod-scripts/${encodeURIComponent(course)}?slug=${encodeURIComponent(slug)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const answer = await res.json();
  const report = {
    podId: approved.podId, database: `live (${answer.database_host})`, via: url, readAt: answer.read_at, podUpdatedAt: answer.updated_at,
    app: drill.read, leftFile: opt.left || 'none given (--no-left)',
    ...checkApprovedCast({ ...fromAnswer(answer, approved.podId), approved, left, drillFiles: drill.found }),
  };
  if (opt.out) fs.writeFileSync(opt.out, JSON.stringify(report, null, 1));
  console.log(`${report.podId}, LIVE database ${answer.database_host} at ${report.readAt}, app ${drill.read.join(', ')}, leftovers: ${report.leftFile}`);
  console.log(`${report.lines} lines; ${SLOTS.map((s) => `${s.field} ${report.checked[s.field].clips} clips on ${report.checked[s.field].lines} lines`).join('; ')}`);
  for (const [voice, n] of Object.entries(report.voiceLines)) console.log(`  approved ${voice}: ${n} lines`);
  for (const h of report.toHear) console.log(`  LOOK ${h.line} ${h.field}: ${h.why}`);
  for (const b of report.byApproval) console.log(`  ${b.line}: ${b.counted} sentence(s) by full stops, approved as ${b.approved}${b.approved === 1 ? ' (plays whole)' : ''}`);
  for (const f of report.faults) console.log(`  ${f.line} ${f.kind}${f.field ? ` ${f.field}` : ''}: ${f.detail}`);
  console.log(report.ok
    ? "CLEAN: every clip on every line is in its approved voice, with the line's words on record. Read any LOOK lines above. Not covered: how it sounds, and English the app finds by text."
    : `FAILED: ${JSON.stringify(report.tally)}`);
  if (!report.ok) process.exitCode = 2;
}

module.exports = { checkApprovedCast, fromAnswer, parseArgs, podSourceOf };

if (require.main === module) main().catch((e) => { console.error(`NOT CHECKED: ${e.message}`); process.exit(1); });
