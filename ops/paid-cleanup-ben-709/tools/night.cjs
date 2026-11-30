#!/usr/bin/env node
// cs #714·AM (Kai #709) eng_for_ben night steps, run in order by night-run.sh. Live READS go through Popty's own read
// route (GET script-view / legos); live WRITES go only through tools/changeset/apply-changeset.cjs (the edit door) and
// tools/audio/render.cjs (the one audio route). No database code here.
//
//   node night.cjs precheck A|B   Kai's live pre-check: every op's seed + LEGO(s) must read as on the copy; a mismatch is
//                                 written to the changeset's ledger as "drift" so the applier skips it (held, never forced).
//   node night.cjs a2             MAKE-BEFORE-BREAK: for each move whose copy is LIVE under the last LEGO with the original's
//                                 own three clips linked, a delete of the original → A2.changeset.jsonl (written once).
//   node night.cjs render         B-candidates groups in priority order (families 5, 4, 2, 3): dry run every slot of a group
//                                 first; a refused slot or a group that would pass the CAP holds the WHOLE group; otherwise
//                                 one real render per slot (library first). Presentation slots are rendered WITHOUT --lego,
//                                 so nothing binds before the LEGO's text changes; B links them. Log renders.jsonl (resumable).
//                                 A spend refusal (402/CAP/QUOTA/STOP/NOT_IN_CHAIN/BUDGET/LIMIT) stops the run.
//   node night.cjs b              B.changeset.jsonl (written once): for each group whose every slot has a clip, its text ops
//                                 then an audio.link per slot. The phrase trigger re-points a changed slot to a same-voice clip
//                                 of the new words if one exists (the clips rendered above), so a slot is never left empty;
//                                 the link makes it explicit either way.
//   node night.cjs readback       every touched row/LEGO read live: texts as planned, deleted rows gone, and the served clip id
//                                 on every slot of every touched row → readback.json; prints the silent-slot count.
//   node night.cjs listen         the NEW clips (source "rendered") → a clip-page listening page, UNHEARD.
'use strict'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')
const ROOT = path.resolve(__dirname, '../../..')
const DIR = path.resolve(__dirname, '..')
const cs = require(ROOT + '/services/shared/changeset.cjs')
const COURSE = 'eng_for_ben'
const AGENT = 'kai-709'
const POPTY = 'http://localhost:3470'
const CAP = 2300          // Cartesia+other chars spent by this job's renders (brief: "at most about 2,000"; sized 2,238, see README)
const PURPOSE = 'cs #709 eng_for_ben ruled fixes (#698 d/7e4d8a25: P27 we will, P17, ZUT/K8, L32), Kai commissioned 30 Nov'
const PRIORITY = { 5: 0, 4: 1, 2: 2, 3: 3 }
const STOP_RE = /402|CAP|QUOTA|STOP|NOT_IN_CHAIN|BUDGET|LIMIT/i
const EVID = path.join(os.homedir(), 'ssi-evidence/ssi-dashboard-v7/ops/paid-cleanup-ben-709')
const F = { A: path.join(DIR, 'A.changeset.jsonl'), A2: path.join(DIR, 'A2.changeset.jsonl'), B: path.join(DIR, 'B.changeset.jsonl'),
  groups: path.join(DIR, 'A.groups.json'), cand: path.join(DIR, 'B-candidates.json'), renders: path.join(DIR, 'renders.jsonl'),
  readback: path.join(DIR, 'readback.json') }
const readJsonl = (f) => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
const norm = (t) => String(t == null ? '' : t).normalize('NFC').trim()
const sameText = (a, b) => norm(a.known_text) === norm(b.known_text) && norm(a.target_text) === norm(b.target_text)
const sid = (id) => `S${String(id).padStart(4, '0')}`
const short = (id) => String(id).split(':').slice(1).join(':')
function ledger(file) {   // op index → last status
  const m = new Map(); for (const r of readJsonl(`${file}.applied.jsonl`)) for (const i of r.ops || []) m.set(i, r.status); return m
}
const landedOk = (st) => st === 'applied' || st === 'already'

async function scriptView(seeds) {
  const out = new Map()
  for (const n of [...new Set(seeds)].sort((a, b) => a - b)) {
    const r = await fetch(`${POPTY}/api/production/${COURSE}/script-view?seedStart=${sid(n)}&seedEnd=${sid(n)}`, { headers: { 'x-agent-id': `${AGENT}-read` }, signal: AbortSignal.timeout(60000) })
    if (!r.ok) throw new Error(`script-view ${sid(n)} → HTTP ${r.status}`)
    for (const s of (await r.json()).seeds || []) out.set(s.seed_number, s)
  }
  return out
}
const phrasesOf = (s) => new Map((s ? s.legos : []).flatMap((l) => (l.phrases || []).map((p) => [p.id, { ...p, lego_id: l.lego_id }])))

async function precheck(which) {
  const file = F[which]
  const done = ledger(file)
  let guards, nOps
  if (which === 'A') { guards = JSON.parse(fs.readFileSync(F.groups, 'utf8')).map((g) => g.guard); nOps = cs.read(file).ops.length }
  else {   // B: one guard list per group; map each B op index to its group's guard by the op's position in the file
    const { ops } = cs.read(file); nOps = ops.length
    const gs = JSON.parse(fs.readFileSync(F.cand, 'utf8')).groups
    const byOp = JSON.parse(fs.readFileSync(file.replace(/\.changeset\.jsonl$/, '.opgroups.json'), 'utf8'))
    guards = byOp.map((g) => { const x = gs.find((y) => y.group === g); return x.guard })
  }
  const pending = [...Array(nOps).keys()].filter((i) => !done.has(i))
  if (!pending.length) { console.log(`precheck ${which}: nothing pending`); return 0 }
  const flat = (g) => Array.isArray(g) ? g : g.legos.map((l) => ({ ...l, seed_number: g.seed_number, seed: g.seed }))
  const live = await scriptView(pending.flatMap((i) => flat(guards[i]).map((x) => x.seed_number)))
  const held = []
  for (const i of pending) {
    let why = null
    for (const x of flat(guards[i])) {
      const s = live.get(x.seed_number)
      if (!s) { why = `seed ${x.seed_number} not served`; break }
      if (!sameText(s, x.seed)) { why = `seed ${x.seed_number} changed since the copy: "${s.known_text} | ${s.target_text}"`; break }
      const l = (s.legos || []).find((y) => y.lego_id === x.lego_id)
      if (!l) { why = `LEGO ${x.lego_id} not served`; break }
      if (!sameText(l, x) && !(x.alt && sameText(l, x.alt))) { why = `LEGO ${x.lego_id} changed since the copy: "${l.known_text} | ${l.target_text}"`; break }
    }
    if (why) held.push({ i, why })
  }
  for (const h of held) fs.appendFileSync(`${file}.applied.jsonl`, JSON.stringify({ at: new Date().toISOString(), ops: [h.i], status: 'drift', detail: `live pre-check: ${h.why}` }) + '\n')
  console.log(`precheck ${which}: ${pending.length} pending, ${held.length} held${held.length ? ': ' + held.slice(0, 10).map((h) => `${h.i} ${h.why}`).join('; ') : ''}`)
  return 0
}

async function a2() {
  if (fs.existsSync(F.A2)) { console.log('a2: A2.changeset.jsonl already written (never rewritten: its ledger is by line)'); return 0 }
  const { ops } = cs.read(F.A); const groups = JSON.parse(fs.readFileSync(F.groups, 'utf8')); const done = ledger(F.A)
  const moves = new Map()
  ops.forEach((o, i) => { const g = groups[i].group; if (!g.startsWith('move:')) return; (moves.get(g) || moves.set(g, []).get(g)).push({ o, i }) })
  const seeds = [...moves.values()].map((m) => m[0].o.row.seed_number)
  const live = await scriptView(seeds)
  const del = [], held = []
  for (const [g, m] of moves) {
    const ins = m[0].o, orig = ins.row.metadata.moved_from, origId = `${COURSE}:${orig}`
    const s = live.get(ins.row.seed_number); const ph = phrasesOf(s)
    const nu = ph.get(ins.row.id), old = ph.get(origId)
    const links = m.slice(1).map((x) => x.o)
    let why = null
    if (!m.every((x) => landedOk(done.get(x.i)))) why = `ops not all landed (${m.map((x) => `${x.i}:${done.get(x.i) || 'pending'}`).join(' ')})`
    else if (!nu) why = 'copy not served live'
    else if (!sameText(nu, ins.row)) why = 'copy text differs live'
    else if (links.some((l) => nu[`${l.slot}_audio_uuid`] !== l.audio_id)) why = 'copy does not serve the original clips'
    else if (!old) why = 'original already gone'
    else if (!sameText(old, ins.row)) why = 'original changed since the copy'
    if (why) { held.push({ g, why }); continue }
    del.push({ op: 'phrase.delete', phrase_id: origId, expect: { known_text: ins.row.known_text, target_text: ins.row.target_text } })
  }
  cs.write(F.A2, { course: COURSE, id: 'eng_for_ben-709-A2', job: '#714·AM (Kai #709)', why: 'delete each moved original once its copy is live with the same clips (make-before-break)', source: 'live script-view after A' }, del)
  fs.writeFileSync(F.A2.replace(/\.changeset\.jsonl$/, '.held.json'), JSON.stringify(held, null, 1))
  console.log(`a2: ${del.length} original(s) to delete, ${held.length} held${held.length ? ': ' + held.map((h) => `${h.g} ${h.why}`).join('; ') : ''}`)
  return 0
}

function renderCall(slot, dry) {
  const args = [path.join(ROOT, 'tools/audio/render.cjs'), '--course', COURSE, '--role', slot.role, '--text', slot.text, '--purpose', PURPOSE, '--job', '#709']
  if (dry) args.push('--dry-run')
  let out; try { out = execFileSync('node', args, { encoding: 'utf8', env: { ...process.env, AGENT_ID: AGENT }, timeout: 180000 }) } catch (e) { out = String(e.stdout || '') }
  try { const r = JSON.parse(out); return r.tryLater ? null : r } catch { return null }
}
const ukHour = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
const night = () => { const h = ukHour(); return h >= 22 || h < 7 }

async function render() {
  const groups = JSON.parse(fs.readFileSync(F.cand, 'utf8')).groups.slice().sort((a, b) => PRIORITY[a.family] - PRIORITY[b.family])
  const log = readJsonl(F.renders)
  const got = new Map(log.filter((r) => r.kind === 'slot' && r.ok && r.audioId).map((r) => [`${r.group}|${r.n}`, r]))
  const decided = new Set(log.filter((r) => r.kind === 'group').map((r) => r.group))
  let spent = log.filter((r) => r.kind === 'slot' && r.ok).reduce((n, r) => n + (Number(r.charsSpent) || 0), 0)
  const put = (r) => { fs.appendFileSync(F.renders, JSON.stringify({ at: new Date().toISOString(), ...r }) + '\n'); log.push(r) }
  for (const g of groups) {
    if (decided.has(g.group)) continue
    if (!night()) { console.log('render: UK night window closed; re-run tonight'); return 75 }
    const slots = g.renders.map((s, n) => ({ ...s, n }))
    const todo = slots.filter((s) => !got.has(`${g.group}|${s.n}`))
    // 1. dry run every slot still to do
    let would = 0, refused = null
    for (const s of todo) {
      const r = renderCall(s, true)
      if (!r) { console.log(`render: ${g.group} slot ${s.n} no answer (Popty down?) — stopping, re-run resumes`); return 1 }
      if (!r.ok) { refused = `${s.role} "${s.text}": ${r.code} ${String(r.error || '').slice(0, 300)}`; if (STOP_RE.test(`${r.code} ${r.error || ''}`)) { put({ kind: 'stop', group: g.group, why: refused }); console.log(`render: STOPPED ${refused}`); return 3 } break }
      would += Number(r.wouldSpendChars) || 0
    }
    if (refused) { put({ kind: 'group', group: g.group, status: 'held', why: `refused in dry run: ${refused}` }); console.log(`render: ${g.group} HELD (${refused.slice(0, 140)})`); continue }
    if (spent + would > CAP) { put({ kind: 'group', group: g.group, status: 'held', why: `cap: ${spent} spent + ${would} > ${CAP}` }); console.log(`render: ${g.group} HELD for the cap (${spent}+${would}>${CAP})`); continue }
    // 2. real renders, one per slot, no retries
    let failed = null
    for (const s of todo) {
      const r = renderCall(s, false)
      if (!r) { console.log(`render: ${g.group} slot ${s.n} no answer — stopping, re-run resumes`); return 1 }
      const rec = { kind: 'slot', group: g.group, n: s.n, role: s.role, text: s.text, phraseId: s.phraseId || null, legoId: s.legoId || null, ok: !!r.ok,
        source: r.source, audioId: r.audioId || null, s3Key: r.s3Key || null, voiceId: r.voiceId || r.voice || null, charsSpent: r.charsSpent || 0, code: r.code || null,
        error: r.error ? String(r.error).slice(0, 300) : null }
      put(rec)
      if (r.ok && r.audioId) { got.set(`${g.group}|${s.n}`, rec); spent += Number(r.charsSpent) || 0 }
      else { failed = `${s.role}: ${r.code} ${String(r.error || '').slice(0, 200)}`; if (STOP_RE.test(`${r.code} ${r.error || ''}`)) { put({ kind: 'stop', group: g.group, why: failed }); console.log(`render: STOPPED ${failed}`); return 3 } break }
    }
    put({ kind: 'group', group: g.group, status: failed ? 'held' : 'ready', why: failed ? `render failed: ${failed}` : null })
    console.log(`render: ${g.group} ${failed ? 'HELD ' + failed : 'ready'} (spent so far ${spent})`)
  }
  console.log(`render: done; ${spent} chars spent of cap ${CAP}`)
  return 0
}

function b() {
  if (fs.existsSync(F.B)) { console.log('b: B.changeset.jsonl already written'); return 0 }
  const groups = JSON.parse(fs.readFileSync(F.cand, 'utf8')).groups.slice().sort((a, b) => PRIORITY[a.family] - PRIORITY[b.family])
  const log = readJsonl(F.renders)
  const ready = new Set(log.filter((r) => r.kind === 'group' && r.status === 'ready').map((r) => r.group))
  const clip = new Map(log.filter((r) => r.kind === 'slot' && r.ok && r.audioId).map((r) => [`${r.group}|${r.n}`, r.audioId]))
  const ops = [], opGroups = []
  for (const g of groups) {
    if (!ready.has(g.group)) continue
    const mine = [...g.ops]
    g.renders.forEach((s, n) => {
      const id = clip.get(`${g.group}|${n}`)
      if (!id) throw new Error(`${g.group} slot ${n} has no clip but the group is ready`)
      mine.push(s.legoId ? { op: 'audio.link', target: 'lego', lego_id: s.legoId, slot: s.role, audio_id: id } : { op: 'audio.link', target: 'phrase', phrase_id: s.phraseId, slot: s.role, audio_id: id })
    })
    ops.push(...mine); opGroups.push(...mine.map(() => g.group))
  }
  cs.write(F.B, { course: COURSE, id: 'eng_for_ben-709-B', job: '#714·AM (Kai #709)', why: 'eng_for_ben ruled text edits (P27 we will, P17, ZUT/K8, L32) with their new clips linked', source: 'B-candidates.json (copy) + renders.jsonl' }, ops)
  fs.writeFileSync(F.B.replace(/\.changeset\.jsonl$/, '.opgroups.json'), JSON.stringify(opGroups))
  console.log(`b: ${ops.length} op(s) in ${ready.size} group(s)`)
  return 0
}

async function readback() {
  const A = cs.read(F.A).ops, gA = JSON.parse(fs.readFileSync(F.groups, 'utf8')), dA = ledger(F.A)
  const A2 = fs.existsSync(F.A2) ? cs.read(F.A2).ops : [], dA2 = ledger(F.A2)
  const B = fs.existsSync(F.B) ? cs.read(F.B).ops : [], dB = ledger(F.B)
  const cand = JSON.parse(fs.readFileSync(F.cand, 'utf8')).groups
  const expectRow = new Map()   // phrase id → { text, gone, why }
  A.forEach((o, i) => {
    if (o.op === 'phrase.insert') expectRow.set(o.row.id, { text: o.row, landed: landedOk(dA.get(i)), why: gA[i].group })
    else if (o.op === 'phrase.delete') expectRow.set(o.phrase_id, { gone: true, landed: landedOk(dA.get(i)), why: gA[i].group })
    else if (o.op === 'phrase.update') expectRow.set(o.phrase_id, { text: { ...o.expect, ...o.set }, landed: landedOk(dA.get(i)), why: gA[i].group })
  })
  A2.forEach((o, i) => expectRow.set(o.phrase_id, { gone: true, landed: landedOk(dA2.get(i)), why: 'a2 delete of moved original' }))
  const legoExpect = new Map()
  B.forEach((o, i) => {
    if (o.op === 'phrase.update') expectRow.set(o.phrase_id, { text: { ...o.expect, ...o.set }, landed: landedOk(dB.get(i)), why: 'B' })
    else if (o.op === 'phrase.delete') expectRow.set(o.phrase_id, { gone: true, landed: landedOk(dB.get(i)), why: 'B' })
    else if (o.op === 'lego.update') legoExpect.set(o.lego_id, { text: { ...o.expect, ...o.set }, landed: landedOk(dB.get(i)) })
  })
  // held B groups: their rows must be untouched and still voiced
  const inB = new Set(B.map((o) => o.phrase_id || o.lego_id))
  for (const g of cand) for (const o of g.ops) { const k = o.phrase_id || o.lego_id; if (!inB.has(k)) (o.phrase_id ? expectRow : legoExpect).set(k, { text: o.expect, landed: true, why: `held ${g.group}` }) }
  const seeds = [...expectRow.keys(), ...legoExpect.keys()].map((k) => Number(short(k.includes(':') ? k : `x:${k}`).slice(1, 5)))
  const live = await scriptView(seeds)
  const rows = [], silent = []
  for (const [id, e] of expectRow) {
    const n = Number(short(id).slice(1, 5)); const p = phrasesOf(live.get(n)).get(id)
    const r = { id: short(id), why: e.why, landed: e.landed }
    if (e.gone) { r.state = p ? (e.landed ? 'STILL_THERE' : 'present (op not landed)') : 'gone'; if (p) r.served = { known: p.known_audio_uuid, target1: p.target1_audio_uuid, target2: p.target2_audio_uuid } }
    else if (!p) r.state = e.landed ? 'MISSING' : 'absent (op not landed)'
    else {
      r.state = sameText(p, e.text) ? 'as planned' : (e.landed ? 'TEXT_DIFFERS' : 'unchanged (op not landed)')
      r.text = { known: p.known_text, target: p.target_text }
      r.served = { known: p.known_audio_uuid, target1: p.target1_audio_uuid, target2: p.target2_audio_uuid }
      for (const [k, v] of Object.entries(r.served)) if (!v) silent.push(`${r.id} ${k}`)
    }
    rows.push(r)
  }
  let legosLive = null
  try { const r = await fetch(`${POPTY}/api/production/${COURSE}/legos`, { headers: { 'x-agent-id': `${AGENT}-read` }, signal: AbortSignal.timeout(120000) }); legosLive = r.ok ? (await r.json()).legos : null } catch { legosLive = null }
  for (const [id, e] of legoExpect) {
    const n = Number(id.slice(1, 5)); const s = live.get(n); const l = s && s.legos.find((x) => x.lego_id === id)
    const debut = l && (l.phrases || []).find((p) => p.type === 'lego_debut')
    const r = { id, lego: true, landed: e.landed, state: l && sameText(l, e.text) ? 'as planned' : 'TEXT_DIFFERS', text: l && { known: l.known_text, target: l.target_text } }
    r.served = debut ? { known: debut.known_audio_uuid, target1: debut.target1_audio_uuid, target2: debut.target2_audio_uuid } : null
    const ll = legosLive && legosLive.find((x) => x.lego_id === id || (x.seed_number === n && `${sid(n)}L${String(x.lego_index).padStart(2, '0')}` === id))
    if (ll && 'presentation_audio_id' in ll) r.served = { ...(r.served || {}), presentation: ll.presentation_audio_id }
    else r.presentation_unverified = 'legos route did not return presentation_audio_id'
    for (const [k, v] of Object.entries(r.served || {})) if (!v) silent.push(`${id} ${k}`)
    rows.push(r)
  }
  const bad = rows.filter((r) => /STILL_THERE|MISSING|TEXT_DIFFERS/.test(r.state))
  const out = { at: new Date().toISOString(), rows_checked: rows.length, silent_slots: silent.length, silent, mismatches: bad, rows }
  fs.writeFileSync(F.readback, JSON.stringify(out, null, 1))
  console.log(`readback: ${rows.length} rows/LEGOs checked; ${bad.length} mismatch(es); SILENT SLOTS: ${silent.length}${silent.length ? ' — ' + silent.join(', ') : ''}`)
  return silent.length || bad.length ? 2 : 0
}

// The legacy lego_introductions row is re-synced from course_legos.presentation_audio_id by Popty's own route — applied
// ONLY when every drifted row in the course is one of this job's two L32 LEGOs (never someone else's drift by the way).
async function intros() {
  const mine = new Set(['S0608L03', 'S0615L02'])
  const call = async (apply) => { const r = await fetch(`${POPTY}/api/production/${COURSE}/sync-intro-links`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify({ apply }), signal: AbortSignal.timeout(120000) }); return { status: r.status, json: await r.json().catch(() => ({})) } }
  const dry = await call(false)
  const rows = dry.json.rows || []
  const ids = rows.map((r) => r.legoId || r.lego_id)
  console.log(`intros: dry run HTTP ${dry.status}, ${rows.length} drifted row(s): ${ids.join(' ')}`)
  if (!rows.length) return 0
  if (!ids.every((id) => mine.has(id))) { console.log('intros: drift includes LEGOs outside this job — NOT applied (listed in the report)'); fs.writeFileSync(path.join(DIR, 'intros-drift.json'), JSON.stringify(dry.json, null, 1)); return 2 }
  const ap = await call(true)
  console.log(`intros: apply HTTP ${ap.status} ${JSON.stringify(ap.json).slice(0, 300)}`)
  return ap.status === 200 ? 0 : 2
}

async function listen() {
  const log = readJsonl(F.renders).filter((r) => r.kind === 'slot' && r.ok && r.source === 'rendered' && r.s3Key)
  if (!log.length) { console.log('listen: no new clips'); return 0 }
  const dir = path.join(EVID, 'clips'); fs.mkdirSync(dir, { recursive: true })
  const clips = []
  for (const [i, r] of log.entries()) {
    const f = path.join(dir, `${i + 1}.mp3`)
    if (!fs.existsSync(f)) { const res = await fetch(`https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/${r.s3Key}`); if (!res.ok) { console.log(`listen: ${r.s3Key} HTTP ${res.status}`); continue } fs.writeFileSync(f, Buffer.from(await res.arrayBuffer())) }
    clips.push({ label: `${i + 1}. ${r.phraseId ? short(r.phraseId) : r.legoId} ${r.role} — ${r.text} — UNHEARD`, file: f })
  }
  const spec = path.join(EVID, 'listen-page.json')
  fs.writeFileSync(spec, JSON.stringify({ title: `eng_for_ben ruled fixes #709 — ${clips.length} new clips, UNHEARD`, review: true,
    intro: 'Every clip newly rendered tonight for the eng_for_ben fixes (we will, P17, question/statement, the two L32 LEGOs and their intros). All UNHEARD. Library re-uses are not here.', clips }, null, 1))
  const out = execFileSync('node', [path.join(os.homedir(), 'command-surface/tools/clip-page.cjs'), spec], { encoding: 'utf8' })
  console.log(`listen: ${out.trim()}`)
  fs.writeFileSync(path.join(DIR, 'listen-page.url'), out.trim() + '\n')
  return 0
}

const [cmd, arg] = process.argv.slice(2)
const run = { precheck: () => precheck(arg), a2, render, b: async () => b(), intros, readback, listen }[cmd]
if (!run) { console.error('usage: night.cjs precheck A|A2|B | a2 | render | b | readback | listen'); process.exit(64) }
run().then((c) => process.exit(c || 0), (e) => { console.error(`night ${cmd}: ${e.stack || e.message}`); process.exit(1) })
