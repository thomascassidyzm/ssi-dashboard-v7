#!/usr/bin/env node
// Record a plan's pieces through Popty's one audio route, serially, each filed as a POD ROW (job #628).
//   node tools/pods/pod-drill/pieces/record.cjs --dry course [course ...]    count only, spends nothing, writes nothing
//   node tools/pods/pod-drill/pieces/record.cjs --dry --route course [...]   the same, asking the route itself (dryRun:true) per new clip
//   node tools/pods/pod-drill/pieces/record.cjs course [course ...]          record; resumes from ops/pod-drill/recorded.json
//   node tools/pods/pod-drill/pieces/record.cjs --plan=<file> [--dry [--route]]   chosen turns only, in their own voices (below)
//   node tools/pods/pod-drill/pieces/record.cjs '--rerecord=<voice>|<text>' course   record that key again (repeatable)
// Re-recording is SAVE-THEN-REPLACE: never hand-delete a ledger entry to force a fresh take (job #671 did, for
// "I also need to get some sunscreen"). With --rerecord the old entry stays in the ledger, and the new take replaces
// it only once the route has answered with a filed pod row; a refusal, a hang or a non-row answer leaves the old take
// exactly where it was. The replaced entry is kept under `replaced` on the new one, so nothing is lost either way.
// trial:true + podSide (target|known): the route renders a trial and files it at once as a pod-only course_audio row
// (role pod_atom / pod_fine_known, services/shared/pod-audio.cjs), which the audio_autolink trigger never reaches and the
// app plays. The ledger's audioId is that ROW; trialAudioId is the trial object behind it. Never a bare trial id, so
// wire-staging.cjs never has to map a new piece. Older entries name trial_ ids and are mapped by ops/pod-audio-rows/trial-to-row.json.
// speed:1 skips the library so old cut pieces are not taken, on Cartesia voices only (the route refuses it otherwise).
// One clip per voice and text across all courses: an English piece identical in two courses is recorded once.
// Italian's scenes 1-5 are already recorded, in ita/clips.json from #63 and #82, so a turn whose plan pieces are exactly
// those pieces is skipped: never recorded twice. A turn replanned to the master (job #577) is recorded like any other.
// Stops at the first refusal, which is the answer, after 10 hangs of the route, and at MAX_CHARS, which keeps the run inside the plan.
const fs = require('fs'), path = require('path');
const { sizeFaults } = require('./size.cjs');
const { DATA: dir, planDir } = require('./paths.cjs'), STORE = path.join(dir, 'recorded.json'), MAX_CHARS = Number(process.env.MAX_CHARS || 69000), JOB = process.env.JOB || '#577';
// RUN_MAX_CHARS: this run's own ceiling (job #577: about 27,000 approved by Tom). The run stops at that line and says what is left.
const RUN_MAX = Number(process.env.RUN_MAX_CHARS || 27000), PURPOSE = process.env.PURPOSE || 'pod-1 drill pieces to the one cut master, Tom 2026-11-07 (job #577)';
const FEMALE_EN = 'cartesia_71a7ad14-091c-4e8e-a314-022ece01c121', MALE_EN = 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9';
const cast = {};
for (const l of fs.readFileSync(path.join(dir, 'cast.tsv'), 'utf8').split('\n')) {
  const [c, r, v] = l.split('\t'); if (v && v.trim().startsWith('cartesia')) (cast[c] = cast[c] || {})[r] = v.trim().split(/\s/)[0];
}
function voices(course, line) {
  const male = (line.voice || {}).gender === 'm', a = line.audio, eng = course.startsWith('eng_for_');
  const own = (s) => { const v = (a[s] || {}).voice_id || ''; return v.startsWith('cartesia_') ? v : null; };
  const target = own('target') || (eng ? (male ? MALE_EN : FEMALE_EN) : (cast[course] || {})[male ? 'target2' : 'target1']);
  const known = own('known') || (eng ? (cast[course] || {}).known || (a.known || {}).voice_id : (male ? MALE_EN : FEMALE_EN));
  return { target, known, role: male ? 'target2' : 'target1' };
}
const sameItaPieces = (ct, pt) => !!(ct && ct.pieces && pt && pt.pieces && ct.pieces.length === pt.pieces.length && ct.pieces.every((p, i) => p.it && p.en && p.it.text === pt.pieces[i][0] && p.en.text === pt.pieces[i][1]));
const already = (course, plan) => {
  if (course !== 'ita_for_eng') return new Set();
  const ct = new Map(JSON.parse(fs.readFileSync(path.join(dir, 'ita/clips.json'), 'utf8')).turns.map((t) => [t.id, t]));
  return new Set(plan.turns.filter((t) => sameItaPieces(ct.get(t.id), t)).map((t) => t.id));
};
// --plan=<file> (cs #963): a plan of chosen turns across courses, {turns:[{course,id,pieces:[[target,known,why?]]}]}, each piece
// in the turn's OWN two voices, whichever provider they are (two exceptions, both in wantsOfPlan). Its sides are kept in the ledger under planUses[<file name>], so a
// course's own plan and uses are untouched. Refused before anything is rendered if a piece is too big (size.cjs) or does not join back.
const PLAN = (process.argv.find((a) => a.startsWith('--plan=')) || '').slice('--plan='.length) || null;
const planned = PLAN ? JSON.parse(fs.readFileSync(PLAN, 'utf8')).turns : null;
const squash = (s) => String(s).replace(/\s+/g, '');
const pods = new Map(); // every pod asked for at once: the route takes seconds each when the box is busy
const podOf = (course) => {
  if (!pods.size) for (const c of new Set(planned.map((t) => t.course))) pods.set(c, fetch(`http://localhost:3470/api/pod-scripts/${c}`).then((r) => r.json()));
  return pods.get(course);
};
async function wantsOfPlan(course) {
  const d = await podOf(course);
  const lines = new Map(d.scenes.flatMap((s) => s.lines).map((l) => [l.id.split(':').pop(), l])), out = [], red = [];
  for (const t of planned.filter((x) => x.course === course)) {
    const l = lines.get(t.id);
    if (!l) { red.push(`${course} ${t.id}: no such turn`); continue; }
    for (const [side, i, text] of [['target', 0, l.target_text], ['known', 1, l.known_text]]) if (squash(t.pieces.map((p) => p[i]).join('')) !== squash(text)) red.push(`${course} ${t.id}: ${side} does not join back to "${text}"`);
    red.push(...sizeFaults(course, t.pieces, t.pieces.map((p) => p[2]), l.scene_number).map((f) => `${course} ${t.id}: ${f}`));
    // An English known side in a pod is Charlotte or Tom-006, whatever the turn was first recorded in (r-2026-11-08-the-female-english-pod-voice-is).
    // xAI is retired: a line last recorded there takes the course's cast voice, and with no cast voice the route's refusal stands.
    const slot = (l.voice || {}).gender === 'm' ? 'target2' : 'target1', was = l.audio?.target?.voice_id;
    const xai = was && (was.startsWith('xai_') || (l.voice || {}).provider === 'xai');
    const tv = xai ? (cast[course] || {})[slot] || `xai_${was.replace(/^xai_/, '')}` : was, own = l.audio?.known?.voice_id;
    const kv = own && course.endsWith('_for_eng') && ![FEMALE_EN, MALE_EN].includes(own) ? ((l.voice || {}).gender === 'm' ? MALE_EN : FEMALE_EN) : own;
    if (!tv || !kv) { red.push(`${course} ${t.id}: the turn has no recording to take a voice from`); continue; }
    for (const [tg, kn] of t.pieces) out.push({ course, turn: t.id, side: 'target', role: slot, voice: tv, text: tg }, { course, turn: t.id, side: 'known', role: 'known', voice: kv, text: kn });
  }
  if (red.length) throw new Error(`REFUSED, nothing rendered:\n${red.join('\n')}`);
  return out;
}
async function wants(course) {
  if (planned) return wantsOfPlan(course);
  const plan = JSON.parse(fs.readFileSync(path.join(dir, planDir(course), 'plan.json'), 'utf8')), done = already(course, plan);
  const d = await (await fetch(`http://localhost:3470/api/pod-scripts/${course}`)).json();
  if (d.slug !== 'pod-1') throw new Error(`${course}: slug ${d.slug}`);
  const lines = new Map(); for (const s of d.scenes) for (const l of s.lines) lines.set(l.id.split(':').pop(), l);
  const out = [];
  for (const t of plan.turns) if (t.pieces && !done.has(t.id)) for (const [tg, kn] of t.pieces) {
    const v = voices(course, lines.get(t.id));
    if (!v.target || !v.known) throw new Error(`${course} ${t.id}: no voice`);
    out.push({ course, turn: t.id, side: 'target', role: v.role, voice: v.target, text: tg }, { course, turn: t.id, side: 'known', role: 'known', voice: v.known, text: kn });
  }
  return out;
}
// One render request: trial + podSide files the clip as a pod row. A plan's small pieces also send podPiece, so both sides are filed pod_atom. speed:1 on Cartesia keeps old cut pieces out of the library.
const bodyOf = (w, dryRun) => ({ courseCode: w.course, role: w.role, text: w.text, voiceId: w.voice, purpose: PURPOSE, trial: true, podSide: w.side, ...(PLAN ? { podPiece: true } : {}), job: JOB, ...(w.voice.startsWith('cartesia_') ? { speed: 1 } : {}), ...(dryRun ? { dryRun: true } : {}) });
const rowMap = JSON.parse(fs.readFileSync(require('./paths.cjs').ROW_MAP, 'utf8'));
(async () => {
  const args = process.argv.slice(2), dry = args.includes('--dry'), route = args.includes('--route'), courses = planned ? [...new Set(planned.map((t) => t.course))] : args.filter((a) => !a.startsWith('--'));
  const rerecord = new Set(args.filter((a) => a.startsWith('--rerecord=')).map((a) => a.slice('--rerecord='.length)));
  const store = fs.existsSync(STORE) ? JSON.parse(fs.readFileSync(STORE, 'utf8')) : { note: 'pod piece clips: audioId is the pod-only course_audio row (older entries: a trial_ id, mapped by ops/pod-audio-rows/trial-to-row.json)', clips: {}, uses: {} };
  let spent = Object.values(store.clips).reduce((n, c) => n + (c.charsSpent || 0), 0), would = 0, made = 0, hangs = 0, runSpent = 0, adopted = 0;
  for (const course of courses) {
    const ws = await wants(course);
    const uses = planned ? ((store.planUses = store.planUses || {})[path.basename(PLAN)] = store.planUses[path.basename(PLAN)] || {}) : store.uses;
    uses[course] = ws.map((w) => ({ turn: w.turn, side: w.side, key: `${w.voice}|${w.text}` }));
    let fresh = 0, shared = 0, chars = 0, other = 0;
    for (const w of ws) {
      const key = `${w.voice}|${w.text}`;
      const prior = store.clips[key] && !store.clips[key].dry ? store.clips[key] : null;
      // An old trial_ clip never filed as a pod row cannot be wired (wire-staging.cjs refuses it), so a small-pieces plan
      // records a fresh, filed take of it; the old entry is kept under `replaced` (cs #963).
      const unfiled = planned && prior && String(prior.audioId).startsWith('trial_') && !(rowMap[prior.audioId] || {}).audioId;
      if (store.clips[key] && !unfiled && !rerecord.has(key)) { shared++; continue; }
      if (rerecord.has(key)) rerecord.delete(key); // once per run: the same key in a second course is then shared
      if (dry && route) { // the route's own dry answer: voice resolution and spend guard, nothing rendered or filed
        const r = await fetch('http://localhost:3470/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': `job-${JOB.replace('#', '')}` }, body: JSON.stringify(bodyOf(w, true)), signal: AbortSignal.timeout(60000) });
        const j = await r.json().catch(() => ({ ok: false, error: `status ${r.status}` }));
        if (!j.ok) { console.log(`REFUSED (dry) ${course} ${w.turn} ${w.side}: ${JSON.stringify(j).slice(0, 400)}`); process.exit(3); }
      }
      if (dry) { if (!prior) store.clips[key] = { dry: true }; would += w.text.length; chars += w.text.length; if (!w.voice.startsWith('cartesia_')) other += w.text.length; fresh++; continue; }
      if (spent + w.text.length > MAX_CHARS) throw new Error(`MAX_CHARS ${MAX_CHARS} reached at ${spent}: stopping`);
      if (runSpent + w.text.length > RUN_MAX) throw new Error(`RUN_MAX_CHARS ${RUN_MAX} reached at ${runSpent} this run: stopping, ${course} ${w.turn} and later not recorded`);
      const body = bodyOf(w, false);
      let j = null;
      while (!j) {
        try {
          const r = await fetch('http://localhost:3470/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': `job-${JOB.replace('#', '')}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
          j = await r.json().catch(() => ({ ok: false, error: `status ${r.status}` }));
        } catch (e) { // A hang is not a refusal: the clip may have billed, so these are counted and bounded.
          hangs++; store.hangs = (store.hangs || []).concat({ at: new Date().toISOString(), course, text: w.text, chars: w.text.length });
          fs.writeFileSync(STORE, JSON.stringify(store, null, 1));
          console.log(`hang ${hangs}: ${course} ${w.turn} ${w.side}: ${e.name}`);
          if (hangs >= 10) throw new Error('10 hangs: stopping');
        }
      }
      // IDENTITY_TAKEN (job #671): the course already has a pod row of these words in this voice and side. That row is the
      // clip: it goes in the ledger (the render that found it is billed and counted) and nothing is rendered again for it.
      // The route names the row in its error text: "... row for "<text>" in <voice> (<row id>, <s3 key>) — ...".
      const taken = !j.ok && j.code === 'IDENTITY_TAKEN' ? (j.existing && j.existing.audioId ? j.existing : (() => { const m = String(j.error).match(/\(([0-9a-f]{8}-[0-9a-f-]{27}), ([^)\s]+)\) — a different take/); return m ? { audioId: m[1], s3Key: m[2] } : null; })()) : null;
      if (taken && prior && prior.audioId === taken.audioId) { console.log(`unchanged ${course} ${w.turn} ${w.side}: ${taken.audioId} is already the ledger's take`); fresh++; continue; }
      if (taken) {
        const billed = /rendered and stored as trial_/i.test(String(j.error)) ? w.text.length : 0;
        store.clips[key] = { audioId: taken.audioId, s3Key: taken.s3Key, charsSpent: billed, source: 'existing-pod-row', voice: w.voice, course, note: 'IDENTITY_TAKEN: adopted the existing pod row (job #671)', ...(prior ? { replaced: prior } : {}) };
        spent += billed; runSpent += billed; adopted++; fresh++;
        fs.writeFileSync(STORE, JSON.stringify(store, null, 1));
        console.log(`adopted ${course} ${w.turn} ${w.side}: ${taken.audioId}`);
        continue;
      }
      if (!j.ok) { fs.writeFileSync(STORE, JSON.stringify(store, null, 1)); console.log(`REFUSED ${course} ${w.turn} ${w.side}: ${JSON.stringify(j).slice(0, 400)}`); process.exit(3); }
      if (!j.trialAudioId || String(j.audioId).startsWith('trial_')) { fs.writeFileSync(STORE, JSON.stringify(store, null, 1)); console.log(`NOT FILED AS A ROW ${course} ${w.turn} ${w.side}: ${JSON.stringify(j).slice(0, 400)}`); process.exit(3); }
      const misfiled = PLAN && j.podRole !== 'pod_atom';
      // The new take is filed: only now does it replace the old entry (save-then-replace), which it keeps as `replaced`.
      store.clips[key] = { audioId: j.audioId, trialAudioId: j.trialAudioId, podRole: j.podRole, s3Key: j.s3Key, playPath: j.playPath, charsSpent: j.charsSpent, source: j.source, voice: w.voice, course, ...(prior ? { replaced: prior } : {}) };
      spent += j.charsSpent || 0; runSpent += j.charsSpent || 0; made++; fresh++;
      fs.writeFileSync(STORE, JSON.stringify(store, null, 1));
      // Kept in the ledger (it is paid for), then stop: a service without podPiece would put every English piece in the app's course list.
      if (misfiled) { console.log(`STOPPED, filed as ${j.podRole}, not pod_atom ${course} ${w.turn} ${w.side}: is podPiece on the running service?`); process.exit(3); }
    }
    if (!dry) fs.writeFileSync(STORE, JSON.stringify(store, null, 1));
    console.log(`${dry ? 'dry ' : ''}${course}: ${ws.length} sides, ${fresh} new, ${shared} shared${dry ? `, ${chars} chars, ${other} not Cartesia` : ''}`);
  }
  if (rerecord.size) console.log(`--rerecord keys not in any course's plan, left untouched: ${[...rerecord].join(' ; ')}`);
  console.log(dry ? `would spend ${would} chars` : `spent ${spent} chars in all, ${runSpent} this run, ${made} clips made, ${adopted} existing rows adopted`);
})().catch((e) => { console.error(String(e)); process.exit(2); });
