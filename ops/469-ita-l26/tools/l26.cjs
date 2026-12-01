#!/usr/bin/env node
'use strict'
// cs #474 (brief dir "469-ita-l26"): apply ita_for_eng scan family 9 (L26 re-cut of LEGO English to the seed's words)
// for the rows decisions.cjs marks "apply". Reads and writes ONLY through Popty's HTTP routes (:3470); renders only
// through tools/audio/render.cjs (the one audio route). No database code.
//
//   l26.cjs plan                  live read (GET /seeds + /lego/:id/basket) → plan.json (edits, renders, held drift)
//   l26.cjs render [--dry]        one render per distinct (role,text), library first, no retries → renders.jsonl
//   l26.cjs batch [--apply]       POST /edit-batch: text edits + audio.link of every new clip, one transaction
//   l26.cjs readback              re-read every touched row; every slot must hold a clip whose text matches
//   l26.cjs listen                clip list for ~/command-surface/tools/clip-page.cjs → listen.json
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process')
const COURSE = 'ita_for_eng'; const POPTY = process.env.POPTY_URL || 'http://localhost:3470'; const AGENT = 'kai-474'
const HERE = path.join(__dirname, '..'); const ROOT = path.join(HERE, '..', '..')
const EV = path.join(process.env.HOME, 'ssi-evidence/ssi-dashboard-v7/ops/469-ita-l26')
const F = { plan: path.join(HERE, 'plan.json'), renders: path.join(HERE, 'renders.jsonl'), rb: path.join(HERE, 'readback.json'), listen: path.join(EV, 'listen.json') }
const D = require('../decisions.cjs')
const PURPOSE = 'kai: ita_for_eng family 9 L26 re-cut (cs #474, Kai Y 1 Dec 19:03Z)'
const intro = (k) => `The Italian for: '${k}', is:`
const H = { 'Content-Type': 'application/json', 'x-agent-id': AGENT }
const get = async (p) => { const r = await fetch(POPTY + p, { headers: H }); if (!r.ok) throw new Error(`${p} ${r.status}`); return r.json() }
const post = async (p, b) => { const r = await fetch(POPTY + p, { method: 'POST', headers: H, body: JSON.stringify(b) }); return { status: r.status, body: await r.json().catch(() => null) } }
const jl = (f) => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []

async function plan() {
  const live = await get(`/api/production/${COURSE}/seeds`)
  const L = {}; for (const s of live.seeds) for (const l of s.legos) L[l.lego_id] = l
  const groups = []; const held = []; const renders = []
  const want = (role, text, slot) => { let r = renders.find((x) => x.role === role && x.text === text); if (!r) renders.push(r = { role, text, slots: [] }); r.slots.push(slot) }
  const scan = require(path.join(EV, 'scan-rows.json')); const S = Object.fromEntries(scan.map((r) => [r.id, r]))
  for (const [id, d] of Object.entries(D)) {
    if (d.kind !== 'apply') continue
    const l = L[id]; const s = S[id]
    if (l.known_text !== s.lk || l.target_text !== s.lt) { held.push({ id, why: `live drift: now "${l.known_text} | ${l.target_text}"` }); continue }
    const basket = await get(`/api/production/${COURSE}/lego/${id}/basket`)
    const pres = await get(`/api/production/${COURSE}/presentation/${id}`)
    if (pres.authorship && pres.authorship.hand_authored) { held.push({ id, why: 'hand-authored intro' }); continue }
    const edits = [{ op: 'lego.update', lego_id: id, set: { known_text: d.to }, expect: { known_text: l.known_text } }]
    want('known', d.to, { lego: id, slot: 'known' }); want('presentation', intro(d.to), { lego: id, slot: 'presentation' })
    const del = new Set(d.deletePhrases || [])
    for (const p of basket.phrases) {
      if (p.phrase_role === 'component') continue
      if (del.has(p.id)) { edits.push({ op: 'phrase.delete', phrase_id: p.id, was: `${p.known_text} | ${p.target_text}` }); continue }
      let k = p.known_text; for (const [a, b] of d.phrases) k = k.split(a).join(b)
      if (k === p.known_text) continue
      edits.push({ op: 'phrase.update', phrase_id: p.id, set: { known_text: k }, expect: { known_text: p.known_text } })
      want('known', k, { phrase: p.id, slot: 'known' })
    }
    groups.push({ lego: id, old: l.known_text, to: d.to, target: l.target_text, oldIntro: pres.text, oldIntroAudio: pres.audio_id, edits })
  }
  const out = { course: COURSE, job: '#474', at: new Date().toISOString(), source: 'Popty GET /seeds + /lego/:id/basket + /presentation/:id', groups, held, renders }
  fs.writeFileSync(F.plan, JSON.stringify(out, null, 1) + '\n')
  console.log(`plan: ${groups.length} LEGOs, ${groups.reduce((n, g) => n + g.edits.length, 0)} edits, ${renders.length} renders, ${held.length} held`, held)
}

function render(dry) {
  const { renders } = JSON.parse(fs.readFileSync(F.plan, 'utf8'))
  const got = new Set(jl(F.renders).filter((x) => x.ok && x.audioId).map((x) => `${x.role}|${x.text}`))
  let total = 0
  for (const r of renders) {
    if (got.has(`${r.role}|${r.text}`)) continue
    const args = [path.join(ROOT, 'tools/audio/render.cjs'), '--course', COURSE, '--role', r.role, '--text', r.text, '--purpose', PURPOSE]
    if (dry) args.push('--dry-run')
    let a; try { a = JSON.parse(execFileSync('node', args, { env: { ...process.env, AGENT_ID: AGENT }, encoding: 'utf8' })) } catch (e) { a = { ok: false, error: String(e.stdout || e.message).slice(0, 600) } }
    const rec = { role: r.role, text: r.text, ok: !!a.ok, source: a.source, audioId: a.audioId, s3Key: a.s3Key, charsSpent: a.charsSpent || 0, chars: r.text.length, code: a.code, error: a.ok ? undefined : (a.error || a.message || a.code) }
    total += dry ? (a.source === 'library' ? 0 : r.text.length) : rec.charsSpent
    console.log(`${dry ? 'DRY ' : ''}${r.role} "${r.text}" → ${a.ok ? a.source : 'REFUSED ' + (a.code || '')} ${a.audioId || ''} ${rec.error || ''}`)
    if (!dry) fs.appendFileSync(F.renders, JSON.stringify(rec) + '\n')
    if (!a.ok && !dry) { console.log('refusal is the answer: stopping'); break }
  }
  console.log(`render${dry ? ' (dry, est.)' : ''}: ${total} chars`)
}

async function batch(apply) {
  const p = JSON.parse(fs.readFileSync(F.plan, 'utf8'))
  const clip = new Map(jl(F.renders).filter((x) => x.ok && x.audioId).map((x) => [`${x.role}|${x.text}`, x.audioId]))
  const ops = []
  for (const g of p.groups) for (const e of g.edits) { const { was, ...op } = e; ops.push(op) }
  const missing = []
  for (const r of p.renders) for (const s of r.slots) {
    const a = clip.get(`${r.role}|${r.text}`); if (!a) { missing.push(`${r.role}|${r.text}`); continue }
    ops.push(s.lego ? { op: 'audio.link', target: 'lego', lego_id: s.lego, slot: s.slot, audio_id: a } : { op: 'audio.link', target: 'phrase', phrase_id: s.phrase, slot: s.slot, audio_id: a })
  }
  if (apply && missing.length) { console.log('not applying: no clip yet for', missing); process.exit(1) }
  const res = await post(`/api/production/${COURSE}/edit-batch`, { ops: apply ? ops : ops.filter((o) => o.op !== 'audio.link'), apply: !!apply, reason: PURPOSE })
  const f = path.join(apply ? HERE : EV, `edit-batch-${apply ? 'apply' : 'dry'}-${new Date().toISOString().replace(/[:.]/g, '')}.json`)
  fs.writeFileSync(f, JSON.stringify({ request: { ops, apply: !!apply }, response: res }, null, 1) + '\n')
  const b = res.body || {}
  console.log(`edit-batch ${apply ? 'APPLY' : 'dry'}: HTTP ${res.status} ok=${b.ok} ops=${ops.length} ${b.error || b.code || ''} undo=${b.undo_file || b.undoFile || (b.undo ? 'inline' : '-')} event=${b.event_id || b.eventId || '-'} → ${path.relative(ROOT, f)}`)
  if (!b.ok) console.log(JSON.stringify(b).slice(0, 2000))
}

async function readback() {
  const p = JSON.parse(fs.readFileSync(F.plan, 'utf8'))
  const live = await get(`/api/production/${COURSE}/seeds`); const L = {}; for (const s of live.seeds) for (const l of s.legos) L[l.lego_id] = l
  const rows = []; let silent = 0
  for (const g of p.groups) {
    const l = L[g.lego]; const b = await get(`/api/production/${COURSE}/lego/${g.lego}/basket`); const pres = await get(`/api/production/${COURSE}/presentation/${g.lego}`)
    const lrow = { id: g.lego, known: l.known_text, target: l.target_text, known_audio_id: l.known_audio_id, target1_audio_id: l.target1_audio_id, target2_audio_id: l.target2_audio_id, presentation_audio_id: l.presentation_audio_id, intro: pres.text }
    for (const k of ['known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id']) if (!lrow[k]) silent++
    rows.push(lrow)
    for (const ph of b.phrases) {
      const r = { id: ph.id, role: ph.phrase_role, known: ph.known_text, target: ph.target_text, known_audio_id: ph.known_audio_id, target1_audio_id: ph.target1_audio_id, target2_audio_id: ph.target2_audio_id }
      for (const k of ['known_audio_id', 'target1_audio_id', 'target2_audio_id']) if (!r[k]) silent++
      rows.push(r)
    }
  }
  fs.writeFileSync(F.rb, JSON.stringify({ at: new Date().toISOString(), silent, rows }, null, 1) + '\n')
  console.log(`readback: ${rows.length} rows, ${silent} silent slots`)
}

function listen() {
  const p = JSON.parse(fs.readFileSync(F.plan, 'utf8')); const R = jl(F.renders).filter((x) => x.ok && x.audioId)
  const clips = []
  for (const r of p.renders) {
    const x = R.find((y) => y.role === r.role && y.text === r.text); if (!x) continue
    const g = p.groups.find((gg) => r.slots.some((s) => s.lego === gg.lego || (s.phrase && s.phrase.includes(gg.lego))))
    clips.push({ audioId: x.audioId, s3Key: x.s3Key, label: `${g.lego} · ${r.role === 'presentation' ? 'intro' : r.slots.map((s) => s.lego || s.phrase.split(':')[1]).join(', ')} · "${g.old}" → "${g.to}" · ${x.source} · UNHEARD`, text: r.text })
  }
  fs.writeFileSync(F.listen, JSON.stringify(clips, null, 1) + '\n'); console.log(`listen: ${clips.length} clips → ${F.listen}`)
}

const [cmd, flag] = process.argv.slice(2)
const run = { plan, render: () => render(flag === '--dry'), batch: () => batch(flag === '--apply'), readback, listen }[cmd]
if (!run) { console.error('usage: l26.cjs plan|render [--dry]|batch [--apply]|readback|listen'); process.exit(64) }
Promise.resolve(run()).catch((e) => { console.error(e); process.exit(1) })
