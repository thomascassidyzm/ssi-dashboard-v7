#!/usr/bin/env node
'use strict'
// cs #312·AO: card 9 of cs #301·AO (d/4555de7f), Kai YES 3 Dec 10:22Z. Plan: ./plan.json. Popty HTTP + tools/audio/render.cjs only; no DB code.
// Shape copied from ops/985-ita-q26/q26.cjs, reordered TEXT FIRST (brief: never render before the row text is written, cs #56):
//   card9.cjs gate              exit 0 when Popty gate not red, no restart pending, and <3 OTHER agents with a render/apply in flight
//   card9.cjs text [--apply]    POST /edit-batch per course: expect = live text; new text (the DB trigger drops stale clips) + lego components
//   card9.cjs render [--dry]    one render per changed (row,slot), library first, --known passed, no retries -> renders.jsonl
//   card9.cjs link [--apply]    POST /edit-batch: audio.link each rendered clip to its slot (expect = new text)
//   card9.cjs readback          every changed row: new text, all 3 clips set, = rendered ids -> readback.json
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process')
const POPTY = 'http://localhost:3470'; const AGENT = 'kai-312'
const HERE = __dirname; const ROOT = path.join(HERE, '..', '..')
const plan = JSON.parse(fs.readFileSync(path.join(HERE, 'plan.json'), 'utf8'))
const RJ = path.join(HERE, 'renders.jsonl')
const PURPOSE = 'kai: card 9 fra avant qu S0251 + spa_mx nos dijeron S0211 + correos->emails (cs #312·AO, Kai YES 3 Dec 10:22Z)'
const H = { 'Content-Type': 'application/json', 'x-agent-id': AGENT }
const jl = () => fs.existsSync(RJ) ? fs.readFileSync(RJ, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
const courseOf = (id) => id.split(':')[0]
const allChanges = () => Object.values(plan.courses).flat()
const finalText = (c) => ({ known: c.set.known_text || c.expect.known_text, target: c.set.target_text || c.expect.target_text })
// a slot needs a new clip when its side's text changed
const wants = () => { const w = []; for (const c of allChanges()) { const f = finalText(c)
  if (c.set.known_text) w.push({ id: c.id, slot: 'known', role: 'known', text: f.known, knownText: f.known })
  if (c.set.target_text) for (const s of ['target1', 'target2']) w.push({ id: c.id, slot: s, role: s, text: f.target, knownText: f.known }) } return w }
const key = (w) => `${courseOf(w.id)}|${w.role}|${w.text}|${w.role === 'known' ? '' : w.knownText}`

async function gate() {
  const h = await (await fetch(POPTY + '/health')).json(); const level = (h.dbLoadGate || {}).level
  const hold = execFileSync('node', [path.join(ROOT, 'tools/deploy/restart-hold.cjs'), 'status'], { encoding: 'utf8' })
  const agents = new Set([...hold.matchAll(/ by ([\w-]+)/g)].map((m) => m[1]).filter((a) => a !== AGENT))
  const pending = !/no restart requests pending/.test(hold)
  console.log(`gate=${level} otherWritersInFlight=${agents.size} [${[...agents]}] restartPending=${pending}`)
  process.exit(level && level !== 'red' && agents.size < 3 && !pending ? 0 : 1)
}

async function post(course, ops, apply, tag) {
  const body = { ops, apply: !!apply, reason: PURPOSE }
  const r = await fetch(`${POPTY}/api/production/${course}/edit-batch`, { method: 'POST', headers: H, body: JSON.stringify(body) })
  const out = await r.json().catch(() => null)
  fs.writeFileSync(path.join(HERE, `${tag}-${course}-${apply ? 'apply' : 'dryrun'}.json`), JSON.stringify({ status: r.status, request: body, response: out }, null, 1) + '\n')
  if (apply && out && out.undo_ops) fs.writeFileSync(path.join(HERE, `undo-${tag}-${course}.json`), JSON.stringify({ ops: out.undo_ops, event_id: out.event_id }, null, 1) + '\n')
  console.log(course, tag, r.status, out && out.event_id, JSON.stringify(out).slice(0, 1200))
  if (!(r.ok && out && (apply ? out.applied : true))) process.exitCode = 1
  return out
}

async function text(apply) {
  for (const [course, changes] of Object.entries(plan.courses)) {
    const ops = changes.map((c) => ({ op: 'phrase.update', phrase_id: c.id, set: c.set, expect: c.expect }))
    for (const l of plan.lego_updates.filter((x) => x.course === course)) ops.push({ op: 'lego.update', lego_id: l.lego_id, set: l.set, expect: { components: l.expect_components } })
    await post(course, ops, apply, 'text')
  }
}

function renderOne(w, dry) {
  const args = [path.join(ROOT, 'tools/audio/render.cjs'), '--course', courseOf(w.id), '--role', w.role, '--text', w.text, '--purpose', PURPOSE, '--job', '#312·AO']
  if (w.role !== 'known') args.push('--known', w.knownText)
  if (dry) args.push('--dry-run')
  let a; try { a = JSON.parse(execFileSync('node', args, { env: { ...process.env, AGENT_ID: AGENT }, encoding: 'utf8', timeout: 180000 })) } catch (e) { a = { ok: false, error: String(e.stdout || e.message).slice(0, 800) } }
  return a
}
function render(dry) {
  const done = new Set(jl().filter((x) => x.ok && x.audioId).map(key))
  let chars = 0; const seen = new Set()
  for (const w of wants()) {
    if (done.has(key(w)) || seen.has(key(w))) continue; seen.add(key(w))
    const a = renderOne(w, dry)
    const rec = { id: w.id, role: w.role, text: w.text, knownText: w.knownText, ok: !!a.ok, source: a.source, audioId: a.audioId, voiceId: a.voiceId || a.voice_id, provider: a.provider, charsSpent: a.charsSpent || 0, estChars: a.estimatedChars || a.chars, code: a.code, error: a.ok ? undefined : (a.error || a.message) }
    console.log(JSON.stringify(dry ? { id: w.id, role: w.role, text: w.text, ...a } : rec).slice(0, 500)); chars += rec.charsSpent
    if (!dry) { fs.appendFileSync(RJ, JSON.stringify(rec) + '\n'); if (!a.ok) console.log('refusal is the answer: slot held, no retry') }
  }
  console.log('chars spent', chars)
}

async function link(apply) {
  const clip = new Map(jl().filter((x) => x.ok && x.audioId).map((x) => [key(x), x.audioId]))
  for (const [course, changes] of Object.entries(plan.courses)) {
    const ops = []
    for (const w of wants().filter((x) => courseOf(x.id) === course)) {
      const a = clip.get(key(w)); if (!a) { console.log('HELD (no clip)', w.id, w.slot); continue }
      const c = changes.find((x) => x.id === w.id); const f = finalText(c)
      ops.push({ op: 'audio.link', target: 'phrase', phrase_id: w.id, slot: w.slot, audio_id: a })
    }
    if (ops.length) await post(course, ops, apply, 'link')
  }
}

async function readback() {
  const clip = new Map(jl().filter((x) => x.ok && x.audioId).map((x) => [key(x), x.audioId]))
  const out = { at: new Date().toISOString(), rows: [], legos: [] }
  for (const course of Object.keys(plan.courses)) {
    const live = await (await fetch(`${POPTY}/api/production/${course}/seeds`, { headers: H })).json()
    const byId = new Map(); const legos = new Map()
    for (const s of live.seeds) for (const l of s.legos || []) { legos.set(l.lego_id, l); for (const p of l.basket_phrases || []) byId.set(p.id, p) }
    for (const c of plan.courses[course]) { const p = byId.get(c.id); const f = finalText(c)
      const row = { id: c.id, known_text: p && p.known_text, target_text: p && p.target_text, known_audio_id: p && p.known_audio_id, target1_audio_id: p && p.target1_audio_id, target2_audio_id: p && p.target2_audio_id }
      row.ok = !!p && p.known_text === f.known && p.target_text === f.target && !!p.known_audio_id && !!p.target1_audio_id && !!p.target2_audio_id
      for (const w of wants().filter((x) => x.id === c.id)) { const want = clip.get(key(w)); if (!want || want !== p[`${w.slot}_audio_id`]) row.ok = false }
      out.rows.push(row) }
    for (const l of plan.lego_updates.filter((x) => x.course === course)) { const g = legos.get(l.lego_id)
      out.legos.push({ lego_id: l.lego_id, components: g && g.components, ok: !!g && JSON.stringify(g.components) === JSON.stringify(l.set.components) }) }
  }
  fs.writeFileSync(path.join(HERE, 'readback.json'), JSON.stringify(out, null, 1) + '\n'); console.log(JSON.stringify(out, null, 1))
  if (out.rows.some((r) => !r.ok) || out.legos.some((l) => !l.ok)) process.exitCode = 1
}

const [cmd, flag] = process.argv.slice(2)
;({ gate, text: () => text(flag === '--apply'), render: () => render(flag === '--dry'), link: () => link(flag === '--apply'), readback }[cmd] || (() => console.log('gate|text [--apply]|render [--dry]|link [--apply]|readback')))()
