#!/usr/bin/env node
// Record a plan's pieces through Popty's one audio route, serially, each filed as a POD ROW (job #628).
//   node tools/pods/pod-drill/pieces/record.cjs --dry course [course ...]    count only, spends nothing, writes nothing
//   node tools/pods/pod-drill/pieces/record.cjs --dry --route course [...]   the same, asking the route itself (dryRun:true) per new clip
//   node tools/pods/pod-drill/pieces/record.cjs course [course ...]          record; resumes from ops/pod-drill/recorded.json
//   node tools/pods/pod-drill/pieces/record.cjs --plan=<file> [--dry [--route]]   chosen turns only, in the course's chosen voices (below)
//   node tools/pods/pod-drill/pieces/record.cjs --plan=<file> --dry --cast   count, and ask the route that each voice is the course's chosen one
//   node tools/pods/pod-drill/pieces/record.cjs '--rerecord=<voice>|<text>' course   record that key again (repeatable)
// Re-recording is SAVE-THEN-REPLACE: never hand-delete a ledger entry to force a fresh take (job #671 did, for
// "I also need to get some sunscreen"). With --rerecord the old entry stays in the ledger, and the new take replaces
// it only once the route has answered with a filed pod row; a refusal, a hang or a non-row answer leaves the old take
// exactly where it was. The replaced entry is kept under `replaced` on the new one, so nothing is lost either way.
// trial:true + podSide (target|known): the route renders a trial and files it at once as a pod-only course_audio row
// (role pod_atom / pod_fine_known, services/shared/pod-audio.cjs), which the audio_autolink trigger never reaches and the
// app plays. The ledger's audioId is that ROW; trialAudioId is the trial object behind it. Never a bare trial id, so
// wire-staging.cjs never has to map a new piece. Older entries name trial_ ids and are mapped by ops/pod-audio-rows/trial-to-row.json.
// A --plan run is LIBRARY FIRST (cs #963, 2026-12-29): it names no speed, so the route answers with the same words in the same voice
// when a lesson has them (nothing spent) and renders only what is missing. The route's own default is 1.0, so no pace is lost.
// Other runs still send speed:1 on Cartesia, which skips the library, to keep old cut pieces out (#628).
// One clip per voice and text across all courses: an English piece identical in two courses is recorded once.
// Italian's scenes 1-5 are already recorded, in ita/clips.json from #63 and #82, so a turn whose plan pieces are exactly
// those pieces is skipped: never recorded twice. A turn replanned to the master (job #577) is recorded like any other.
// REFUSES the whole run, before a clip is rendered or the ledger is written, if any turn's two sides do not have the same pieces
// in the same order, or a piece has no clear partner (planFaults in splits-match.cjs, cs #963).
// Stops at the first refusal, which is the answer, after 10 hangs of the route, and at MAX_CHARS, which keeps the run inside the plan.
const fs = require('fs'), path = require('path');
const { sizeFaults } = require('./size.cjs');
const { planFaults, readOf } = require('./splits-match.cjs');
const { DATA: dir, planDir } = require('./paths.cjs'), STORE = path.join(dir, 'recorded.json'), MAX_CHARS = Number(process.env.MAX_CHARS || 69000), JOB = process.env.JOB || '#577';
// RUN_MAX_CHARS: this run's own ceiling (job #577: about 27,000 approved by Tom). The run stops at that line and says what is left.
const RUN_MAX = Number(process.env.RUN_MAX_CHARS || 27000), PURPOSE = process.env.PURPOSE || 'pod-1 drill pieces to the one cut master, Tom 2026-11-07 (job #577)';
// MAX_CLIPS=1 records one clip and stops, ONLY_SIDE=known makes it an English one: the first clip of a night is checked alone.
const MAX_CLIPS = Number(process.env.MAX_CLIPS || Infinity), ONLY_SIDE = process.env.ONLY_SIDE || null;
const FEMALE_EN = 'cartesia_71a7ad14-091c-4e8e-a314-022ece01c121', MALE_EN = 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9';
const cast = {};
for (const l of fs.readFileSync(path.join(dir, 'cast.tsv'), 'utf8').split('\n')) {
  const [c, r, v] = l.split('\t'); if (v && /^(cartesia|azure|elevenlabs)_/.test(v.trim())) (cast[c] = cast[c] || {})[r] = v.trim().split(/\s/)[0];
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
// in the course's CHOSEN voice of the speaker's gender (cast.tsv, checked against the live cast by checkCast), English in Charlotte or Tom-006. Its sides are kept in the ledger under planUses[<file name>], so a
// course's own plan and uses are untouched. Refused before anything is rendered if a piece is too big (size.cjs) or does not join back.
const PLAN = (process.argv.find((a) => a.startsWith('--plan=')) || '').slice('--plan='.length) || null;
const planned = PLAN ? JSON.parse(fs.readFileSync(PLAN, 'utf8')).turns : null;
const squash = (s) => String(s).replace(/\s+/g, '');
const pods = new Map(); // every pod asked for at once: the route takes seconds each when the box is busy
const podOf = (course) => {
  if (!pods.size) for (const c of new Set(planned.map((t) => t.course))) pods.set(c, fetch(`http://localhost:3470/api/pod-scripts/${c}`).then((r) => r.json()));
  return pods.get(course);
};
// The voice a turn is spoken in is the chosen one of its speaker's gender, never the one an old take happens to be in
// (Kai's Watson 2026-12-29, r-2026-10-29-new-work-a-new-course-a, r-2026-11-22-azure-voices-are-catastrophically-bad-now).
const ARAN_CLONE = '5b7a17f4'; // the player cannot yet tell a small piece is his, so it would play too slowly
const bare = (v) => String(v || '').replace(/^(cartesia|azure|elevenlabs|xai)_/, '');
// Two speakers of one scene, same gender, who were in two voices would share one chosen voice. Whichever old voice holds the most
// turns keeps its pieces; the other speakers' turns are left whole and listed.
function voiceClashes(lines) {
  const groups = new Map(), out = new Map();
  for (const l of lines) {
    const g = `${l.scene_number}|${(l.voice || {}).gender}`, sp = groups.get(g) || groups.set(g, new Map()).get(g);
    (sp.get(l.speaker) || sp.set(l.speaker, []).get(l.speaker)).push(l);
  }
  for (const sp of groups.values()) {
    const by = new Map();
    for (const [name, ls] of sp) {
      const n = {}; for (const l of ls) { const v = bare(l.audio?.target?.voice_id); if (v) n[v] = (n[v] || 0) + 1; }
      const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; if (!top) continue;
      const e = by.get(top) || by.set(top, { names: [], ls: [] }).get(top); e.names.push(name); e.ls.push(...ls);
    }
    const [keep, ...rest] = [...by.values()].sort((a, b) => b.ls.length - a.ls.length);
    for (const e of rest) for (const l of e.ls) out.set(l.id.split(':').pop(), `${l.speaker} would share a voice with ${keep.names.join(', ')}`);
  }
  return out;
}
// The live cast, asked through the audio route itself: a dry request that is NOT a trial is refused unless the named voice is the
// slot's chosen one. The other gender's voice must be refused too, or the answer proves nothing. Renders nothing; stops the run on any doubt.
async function checkCast(course, ws) {
  // A trial (--dry --cast) asks once per chosen voice; CAST_FULL=1 adds the wrong-voice question. A real run asks one wrong voice per course.
  const trial = process.argv.includes('--dry'), full = process.env.CAST_FULL === '1'; let probed = trial && !full;
  const ask = async (role, voiceId, text) => {
    const t0 = Date.now(), r = await fetch('http://localhost:3470/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': `job-${JOB.replace('#', '')}` }, body: JSON.stringify({ courseCode: course, role, text, voiceId, purpose: PURPOSE, dryRun: true }), signal: AbortSignal.timeout(60000) });
    const j = await r.json().catch(() => ({ ok: false, error: `status ${r.status}` })), ms = Date.now() - t0;
    console.log(`cast asked ${course} ${role} ${voiceId}: ${j.ok ? 'accepted' : j.code || j.error} in ${ms} ms`);
    if (ms > 20000) throw new Error(`CAST CHECK, nothing rendered: Popty took ${ms} ms to answer, stopping`); // #528's limit, 2026-12-29
    return j;
  };
  for (const role of (process.env.CAST_ROLES || 'target1,target2').split(',')) { // CAST_ROLES=target2 asks for one voice only
    const w = ws.find((x) => x.side === 'target' && x.role === role); if (!w) continue;
    const yes = await ask(role, w.voice, w.text);
    if (!yes.ok) throw new Error(`CAST CHECK, nothing rendered: ${course} ${role} ${w.voice} not accepted: ${JSON.stringify(yes).slice(0, 300)}`);
    const other = (cast[course] || {})[role === 'target1' ? 'target2' : 'target1'];
    const no = probed ? null : other ? await ask(role, other, w.text) : { ok: true }; probed = true;
    if (no && (no.ok || no.code !== 'VOICE_POLICY')) throw new Error(`CAST CHECK, nothing rendered: ${course} ${role}: the route did not refuse the wrong voice ${other}, so it is not checking: ${JSON.stringify(no).slice(0, 300)}`);
    console.log(`cast ok ${course} ${role} ${w.voice}`);
  }
  // The English voices are not asked here: without a pod line the route answers for the LESSON slot (Tom-006 always), not for a pod's women (Charlotte, r-2026-11-08-the-female-english-pod-voice-is).
}
async function wantsOfPlan(course) {
  const d = await podOf(course);
  const lines = new Map(d.scenes.flatMap((s) => s.lines).map((l) => [l.id.split(':').pop(), l])), out = [], red = [], left = [], clash = voiceClashes([...lines.values()]), read = readOf(course);
  for (const t of planned.filter((x) => x.course === course)) {
    const l = lines.get(t.id);
    if (!l) { red.push(`${course} ${t.id}: no such turn`); continue; }
    red.push(...planFaults(t.id, t.pieces, read).map((f) => `${course} ${f}`));
    for (const [side, i, text] of [['target', 0, l.target_text], ['known', 1, l.known_text]]) if (squash(t.pieces.map((p) => p[i]).join('')) !== squash(text)) red.push(`${course} ${t.id}: ${side} does not join back to "${text}"`);
    red.push(...sizeFaults(course, t.pieces, t.pieces.map((p) => p[2]), l.scene_number).map((f) => `${course} ${t.id}: ${f}`));
    // An English known side in a pod is Charlotte or Tom-006, whatever the turn was first recorded in (r-2026-11-08-the-female-english-pod-voice-is).
    const gender = (l.voice || {}).gender, slot = gender === 'm' ? 'target2' : 'target1';
    if (clash.has(t.id)) { left.push(`${t.id} (${clash.get(t.id)})`); continue; }
    if (gender !== 'm' && gender !== 'f') { left.push(`${t.id} (no gender for ${l.speaker})`); continue; }
    if (!course.endsWith('_for_eng')) { red.push(`${course} ${t.id}: the known side has no chosen voice rule here yet`); continue; }
    const tv = (cast[course] || {})[slot], kv = gender === 'm' ? MALE_EN : FEMALE_EN;
    if (!tv) { red.push(`${course} ${t.id}: no chosen ${slot} voice in cast.tsv`); continue; }
    if (tv.includes(ARAN_CLONE)) { red.push(`${course} ${t.id}: Aran's cloned voice is held`); continue; }
    for (const [tg, kn] of t.pieces) out.push({ course, turn: t.id, side: 'target', role: slot, voice: tv, text: tg }, { course, turn: t.id, side: 'known', role: 'known', voice: kv, text: kn });
  }
  if (left.length) console.log(`${course}: ${left.length} turns left whole: ${left.join('; ')}`);
  if (red.length) throw new Error(`REFUSED, nothing rendered:\n${red.join('\n')}`);
  return out;
}
async function wants(course) {
  if (planned) return wantsOfPlan(course);
  const plan = JSON.parse(fs.readFileSync(path.join(dir, planDir(course), 'plan.json'), 'utf8')), done = already(course, plan);
  const d = await (await fetch(`http://localhost:3470/api/pod-scripts/${course}`)).json();
  if (d.slug !== 'pod-1') throw new Error(`${course}: slug ${d.slug}`);
  const lines = new Map(); for (const s of d.scenes) for (const l of s.lines) lines.set(l.id.split(':').pop(), l);
  const out = [], red = [], read = readOf(course), have = (JSON.parse(fs.readFileSync(STORE, 'utf8')).uses || {})[course] || [];
  // A turn already recorded with these words may be re-recorded; a new cut needs its match passed like any other.
  for (const t of plan.turns) if (t.pieces && !done.has(t.id) && !t.pieces.every((p) => [['target', p[0]], ['known', p[1]]].every(([side, x]) => have.some((u) => u.turn === t.id && u.side === side && u.key.endsWith(`|${x}`))))) red.push(...planFaults(t.id, t.pieces, read));
  if (red.length) throw new Error(`REFUSED, nothing rendered:\n${red.map((f) => `${course} ${f}`).join('\n')}`);
  for (const t of plan.turns) if (t.pieces && !done.has(t.id)) for (const [tg, kn] of t.pieces) {
    const v = voices(course, lines.get(t.id));
    if (!v.target || !v.known) throw new Error(`${course} ${t.id}: no voice`);
    out.push({ course, turn: t.id, side: 'target', role: v.role, voice: v.target, text: tg }, { course, turn: t.id, side: 'known', role: 'known', voice: v.known, text: kn });
  }
  return out;
}
// One render request: trial + podSide files the clip as a pod row. A plan's small pieces also send podPiece, so both sides are filed pod_atom. speed:1 (never on a plan) skips the library.
const bodyOf = (w, dryRun) => ({ courseCode: w.course, role: w.role, text: w.text, voiceId: w.voice, purpose: PURPOSE, trial: true, podSide: w.side, ...(PLAN ? { podPiece: true } : {}), job: JOB, ...(!PLAN && w.voice.startsWith('cartesia_') ? { speed: 1 } : {}), ...(dryRun ? { dryRun: true } : {}) });
const rowMap = JSON.parse(fs.readFileSync(require('./paths.cjs').ROW_MAP, 'utf8'));
(async () => {
  const args = process.argv.slice(2), dry = args.includes('--dry'), route = args.includes('--route'), courses = planned ? [...new Set(planned.map((t) => t.course))] : args.filter((a) => !a.startsWith('--'));
  const rerecord = new Set(args.filter((a) => a.startsWith('--rerecord=')).map((a) => a.slice('--rerecord='.length)));
  const store = fs.existsSync(STORE) ? JSON.parse(fs.readFileSync(STORE, 'utf8')) : { note: 'pod piece clips: audioId is the pod-only course_audio row (older entries: a trial_ id, mapped by ops/pod-audio-rows/trial-to-row.json)', clips: {}, uses: {} };
  let spent = Object.values(store.clips).reduce((n, c) => n + (c.charsSpent || 0), 0), would = 0, made = 0, hangs = 0, runSpent = 0, adopted = 0;
  for (const course of courses) {
    const ws = await wants(course);
    if (planned && (!dry || args.includes('--cast'))) await checkCast(course, ws);
    const uses = planned ? ((store.planUses = store.planUses || {})[path.basename(PLAN)] = store.planUses[path.basename(PLAN)] || {}) : store.uses;
    uses[course] = ws.map((w) => ({ turn: w.turn, side: w.side, key: `${w.voice}|${w.text}` }));
    let fresh = 0, shared = 0, chars = 0, other = 0;
    for (const w of ws) {
      if (ONLY_SIDE && w.side !== ONLY_SIDE) continue;
      if (made + adopted >= MAX_CLIPS) break;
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
