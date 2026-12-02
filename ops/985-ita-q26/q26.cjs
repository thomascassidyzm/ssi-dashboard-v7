#!/usr/bin/env node
'use strict'
// cs #986·AN: ita_for_eng Q26 (Kai YES 2 Dec 13:53Z). Plan: ./plan.json. Popty HTTP + tools/audio/render.cjs only; no DB code.
//   q26.cjs gate               exit 0 when Popty gate not red, no restart pending, and <3 OTHER running ita_for_eng APPLY jobs
//   q26.cjs render [--dry]     one render per (role,text), library first, no retries → renders.jsonl
//   q26.cjs batch [--apply]    POST /edit-batch: expect = live text; text + clip links + delete; undo → undo.json
//   q26.cjs readback           every changed slot: text new, all 3 clips set and = rendered ids; delete gone → readback.json
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process')
const COURSE = 'ita_for_eng'; const POPTY = 'http://localhost:3470'; const AGENT = 'kai-985'; const SELF = '3639138b'
const HERE = __dirname; const ROOT = path.join(HERE, '..', '..')
const plan = JSON.parse(fs.readFileSync(path.join(HERE, 'plan.json'), 'utf8'))
const RJ = path.join(HERE, 'renders.jsonl')
const PURPOSE = 'kai: ita_for_eng Q26 anywhere negatives + di acqua rows (cs #986, Kai YES 2 Dec 13:53Z)'
const H = { 'Content-Type': 'application/json', 'x-agent-id': AGENT }
const jl = () => fs.existsSync(RJ) ? fs.readFileSync(RJ, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
const wants = () => { const w = []; for (const c of plan.changes) { const k = c.set.known_text; const t = c.set.target_text
  if (k) w.push({ id: c.id, slot: 'known', role: 'known', text: k })
  if (t) { w.push({ id: c.id, slot: 'target1', role: 'target1', text: t }); w.push({ id: c.id, slot: 'target2', role: 'target2', text: t }) } } return w }

async function gate() {
  const h = await (await fetch(POPTY + '/health')).json(); const level = (h.dbLoadGate || {}).level
  const hold = execFileSync('node', [path.join(ROOT, 'tools/deploy/restart-hold.cjs'), 'status'], { encoding: 'utf8' })
  const r = await (await fetch('http://localhost:4317/api/jobs', { headers: { 'x-cs-conv': process.env.CS_CONV_TOKEN || '' } })).json()
  const others = (r.jobs || r).filter((j) => /running/.test(j.status) && !j.id.startsWith(SELF) && /^APPLY/i.test(j.label || '') && /ita_for_eng/i.test(j.label || '')).length
  const pending = !/no restart requests pending/.test(hold)
  console.log(`gate=${level} otherWriters=${others} restartPending=${pending}`)
  process.exit(level && level !== 'red' && others < 3 && !pending ? 0 : 1)
}

function renderOne(w, dry) {
  const args = [path.join(ROOT, 'tools/audio/render.cjs'), '--course', COURSE, '--role', w.role, '--text', w.text, '--purpose', PURPOSE]
  if (dry) args.push('--dry-run')
  for (let i = 0; ; i++) {
    let a; try { a = JSON.parse(execFileSync('node', args, { env: { ...process.env, AGENT_ID: AGENT }, encoding: 'utf8', timeout: 180000 })) } catch (e) { a = { ok: false, error: String(e.stdout || e.message).slice(0, 800) } }
    if (!/POPTY_RESTARTING|POPTY_UNAVAILABLE/.test(String(a.code || '') + String(a.error || '')) || i >= 5) return a
    execFileSync('sleep', ['130'])
  }
}
function render(dry) {
  const done = new Set(jl().filter((x) => x.ok && x.audioId).map((x) => `${x.role}|${x.text}`))
  let chars = 0
  for (const w of wants()) {
    if (done.has(`${w.role}|${w.text}`)) continue
    const a = renderOne(w, dry)
    const rec = { id: w.id, role: w.role, text: w.text, ok: !!a.ok, source: a.source, audioId: a.audioId, voiceId: a.voiceId || a.voice_id, provider: a.provider, charsSpent: a.charsSpent || 0, code: a.code, error: a.ok ? undefined : (a.error || a.message) }
    console.log(JSON.stringify(dry ? a : rec).slice(0, 400)); chars += rec.charsSpent
    if (!dry) { fs.appendFileSync(RJ, JSON.stringify(rec) + '\n'); done.add(`${w.role}|${w.text}`); if (!a.ok) { console.log('refusal is the answer: stopping'); break } }
  }
  console.log('chars spent', chars); if (!dry && jl().some((x) => !x.ok)) process.exitCode = 1
}

async function batch(apply) {
  const clip = new Map(jl().filter((x) => x.ok && x.audioId).map((x) => [`${x.role}|${x.text}`, x.audioId]))
  const ops = []
  for (const c of plan.changes) {
    const need = wants().filter((w) => w.id === c.id); const miss = need.filter((w) => !clip.get(`${w.role}|${w.text}`))
    if (apply && miss.length) { console.log('HELD (no clip)', c.id); continue }
    // clip ids ride in the same update as the text, so no slot is ever silent or speaking the old words
    const set = { ...c.set }; for (const w of need) { const a = clip.get(`${w.role}|${w.text}`); if (a) set[`${w.slot}_audio_id`] = a }
    ops.push({ op: 'phrase.update', phrase_id: c.id, set, expect: c.expect })
  }
  for (const d of plan.deletes) ops.push({ op: 'phrase.delete', phrase_id: d.id, expect: d.expect })
  const body = { ops, apply: !!apply, reason: PURPOSE }
  const r = await fetch(`${POPTY}/api/production/${COURSE}/edit-batch`, { method: 'POST', headers: H, body: JSON.stringify(body) })
  const out = await r.json().catch(() => null)
  fs.writeFileSync(path.join(HERE, apply ? 'apply-result.json' : 'dryrun-result.json'), JSON.stringify({ status: r.status, request: body, response: out }, null, 1) + '\n')
  if (apply && out && out.undo_ops) fs.writeFileSync(path.join(HERE, 'undo.json'), JSON.stringify({ ops: out.undo_ops, event_id: out.event_id }, null, 1) + '\n')
  if (apply && !(r.ok && out && out.applied)) process.exitCode = 1
  console.log(r.status, JSON.stringify(out).slice(0, 1500))
}

async function readback() {
  const clip = new Map(jl().filter((x) => x.ok && x.audioId).map((x) => [`${x.role}|${x.text}`, x.audioId]))
  const live = await (await fetch(`${POPTY}/api/production/${COURSE}/seeds`, { headers: H })).json()
  const byId = new Map(); for (const s of live.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) byId.set(p.id, p)
  const rows = []
  for (const c of plan.changes) { const p = byId.get(c.id); const k = c.set.known_text || c.expect.known_text; const t = c.set.target_text
    const want = { known: clip.get(`known|${k}`) , target1: clip.get(`target1|${t}`), target2: clip.get(`target2|${t}`) }
    const row = { id: c.id, known_text: p && p.known_text, target_text: p && p.target_text, known_audio_id: p && p.known_audio_id, target1_audio_id: p && p.target1_audio_id, target2_audio_id: p && p.target2_audio_id }
    row.ok = !!p && p.known_text === k && p.target_text === t && !!p.known_audio_id && !!p.target1_audio_id && !!p.target2_audio_id
      && (!want.known || want.known === p.known_audio_id) && want.target1 === p.target1_audio_id && want.target2 === p.target2_audio_id
    rows.push(row) }
  for (const d of plan.deletes) rows.push({ id: d.id, deleted: !byId.has(d.id), ok: !byId.has(d.id) })
  const acqua = []; for (const p of byId.values()) if (/acqua/.test(p.target_text)) acqua.push({ id: p.id, known: p.known_text, target: p.target_text })
  const out = { at: new Date().toISOString(), rows, diAcquaLeft: acqua.filter((a) => /di acqua/.test(a.target)), acquaRows: acqua.length }
  fs.writeFileSync(path.join(HERE, 'readback.json'), JSON.stringify(out, null, 1) + '\n'); console.log(JSON.stringify(out, null, 1))
}

const [cmd, flag] = process.argv.slice(2)
;({ gate, render: () => render(flag === '--dry'), batch: () => batch(flag === '--apply'), readback }[cmd] || (() => console.log('gate|render [--dry]|batch [--apply]|readback')))()
