#!/usr/bin/env node
'use strict'
// cs #911: ita_for_eng English "going to" over an Italian future → "will" (Kai YES 2 Dec). Classification: ../decisions.cjs.
// Reads and writes ONLY through Popty HTTP (:3470); renders only through tools/audio/render.cjs. No database code.
//   g2w.cjs plan               live GET /seeds → plan.json (changes by seed, ZUT probe, holds, renders)
//   g2w.cjs render [--dry]     one render per distinct (role,text), library first, no retries → renders.jsonl
//   g2w.cjs batch [--apply]    POST /edit-batch per seed group (<100 ops): text edits (expect = live text) + audio.link
//   g2w.cjs readback           re-read; every changed row's text and known slot must be the new one
//   g2w.cjs listen             clip list for ~/command-surface/tools/clip-page.cjs → listen.json
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process')
const COURSE = 'ita_for_eng'; const POPTY = process.env.POPTY_URL || 'http://localhost:3470'; const AGENT = 'kai-911'
const HERE = path.join(__dirname, '..'); const ROOT = path.join(HERE, '..', '..')
const EV = path.join(process.env.HOME, 'ssi-evidence/ssi-dashboard-v7/ops/911-going-to-will'); fs.mkdirSync(EV, { recursive: true })
const F = { plan: path.join(HERE, 'plan.json'), renders: path.join(HERE, 'renders.jsonl'), rb: path.join(HERE, 'readback.json'), listen: path.join(HERE, 'listen.json') }
const { classify } = require('../decisions.cjs')
const PURPOSE = 'kai: ita_for_eng going to -> will over Italian future (cs #911, Kai YES 2 Dec)'
const H = { 'Content-Type': 'application/json', 'x-agent-id': AGENT }
const get = async (p) => { const r = await fetch(POPTY + p, { headers: H }); if (!r.ok) throw new Error(`${p} ${r.status}`); return r.json() }
const post = async (p, b) => { const r = await fetch(POPTY + p, { method: 'POST', headers: H, body: JSON.stringify(b) }); return { status: r.status, body: await r.json().catch(() => null) } }
const jl = (f) => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
const RE = /\bgoing to\b/i
const sid = (n) => 'S' + String(n).padStart(4, '0')
const norm = (s) => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/[?!.,;:¿¡"]/g, '').replace(/\s+/g, ' ').trim()
const introPlain = (k) => `The Italian for: '${k}', is:`

// Kai's hard rule (2 Dec): at most 3 jobs write to the SSi DB at once, and every writer checks Popty's load gate before
// each batch and pauses while it is red. Waits (bounded: ~3.3 h) until GET /health dbLoadGate.level is not red AND fewer
// than 3 OTHER running jobs are ita_for_eng apply writers. Needs CS_CONV_TOKEN in the env to read the surface's job list.
async function waitTurn(what) {
  const SELF = '3aceaf32-7063-4f48-b2dc-6dc343707bff'
  for (let i = 0; i < 400; i++) {
    let level = 'unknown'; let others = 99
    try { level = ((await (await fetch(POPTY + '/health', { signal: AbortSignal.timeout(30000) })).json()).dbLoadGate || {}).level || 'unknown' } catch {}
    try {
      const r = await (await fetch('http://localhost:4317/api/jobs', { headers: { 'x-cs-conv': process.env.CS_CONV_TOKEN || '' } })).json()
      others = (r.jobs || r).filter((j) => /running/.test(j.status) && j.id !== SELF && /APPLY/i.test(j.label || '') && /ita_for_eng/i.test(j.label || '')).length
    } catch {}
    if (level !== 'red' && level !== 'unknown' && others < 3) { console.log(`turn (${what}): gate ${level}, ${others} other ita_for_eng writers`); return }
    console.log(`waiting (${what}): gate ${level}, ${others} other ita_for_eng writers`); await new Promise((ok) => setTimeout(ok, 30000))
  }
  throw new Error(`no write turn after ~3.3 h (${what})`)
}

// POPTY_RESTARTING / POPTY_UNAVAILABLE = "nothing was rendered, applied or spent: send this same call again" — the
// refusal's own instruction, so the call is re-sent after the drain (≤6 times). Every other refusal is the answer.
async function renderCall(args) {
  for (let i = 0; ; i++) {
    let a; try { a = JSON.parse(execFileSync('node', args, { env: { ...process.env, AGENT_ID: AGENT }, encoding: 'utf8', timeout: 180000 })) } catch (e) { a = { ok: false, error: String(e.stdout || e.message).slice(0, 800) } }
    const again = /POPTY_RESTARTING|POPTY_UNAVAILABLE/.test(String(a.code || '') + String(a.error || ''))
    if (!again || i >= 5) return a
    console.log('Popty restarting: resending in 130 s'); await new Promise((ok) => setTimeout(ok, 130000))
  }
}

async function plan() {
  const live = await get(`/api/production/${COURSE}/seeds`)
  fs.writeFileSync(path.join(EV, `seeds-live-${Date.now()}.json`), JSON.stringify(live))
  const rows = []; const idx = new Map()
  const addIdx = (k, t, id) => { const n = norm(k); if (!idx.has(n)) idx.set(n, []); idx.get(n).push({ id, t: norm(t) }) }
  for (const s of live.seeds) {
    rows.push({ kind: 'seed', id: sid(s.seed_number), n: s.seed_number, known: s.known_text, target: s.target_text, ka: s.known_audio_id, approved_at: s.approved_at, status: s.status })
    for (const l of s.legos || []) {
      addIdx(l.known_text, l.target_text, l.lego_id)
      rows.push({ kind: 'lego', id: l.lego_id, n: s.seed_number, known: l.known_text, target: l.target_text, ka: l.known_audio_id })
      for (const p of l.basket_phrases || []) { addIdx(p.known_text, p.target_text, p.id); rows.push({ kind: 'phrase', id: p.id, role: p.phrase_role, n: s.seed_number, lego: l.lego_id, known: p.known_text, target: p.target_text, ka: p.known_audio_id }) }
    }
  }
  const cands = rows.filter((r) => RE.test(r.known))
  const changes = []; const kept = { stare_per: [], k33: [], motion: [] }; const held = []
  for (const r of cands) {
    const d = classify(r)
    if (d.kind === 'change') {
      // ZUT: the new English must not already prompt a different Italian anywhere in the course
      const clash = (idx.get(norm(d.to)) || []).filter((h) => h.t !== norm(r.target) && !String(h.id).includes(r.id.replace(/^[a-z_]+:/, '')))
      if (clash.length && r.role !== 'component') { held.push({ ...r, why: `ZUT: "${d.to}" already prompts ${clash.slice(0, 3).map((h) => `${h.id}=${h.t}`).join('; ')}` }); continue }
      changes.push({ ...r, to: d.to, why: d.why, zutNote: clash.length ? clash.map((h) => `${h.id}=${h.t}`).join('; ') : undefined })
    } else if (kept[d.kind]) kept[d.kind].push({ id: r.id, known: r.known, target: r.target })
    else held.push({ ...r, why: d.why })
  }
  const renders = []; const want = (role, text, slot) => { let x = renders.find((y) => y.role === role && y.text === text); if (!x) renders.push(x = { role, text, slots: [] }); x.slots.push(slot) }
  const intros = []
  for (const c of changes) {
    if (c.kind === 'phrase' && c.role === 'component' && !c.ka) continue
    want('known', c.to, c.kind === 'seed' ? { target: 'seed', seed_number: c.n } : c.kind === 'lego' ? { target: 'lego', lego_id: c.id } : { target: 'phrase', phrase_id: c.id })
    if (c.kind === 'lego') {
      const pres = await get(`/api/production/${COURSE}/presentation/${c.id}`)
      const old = String(pres.text || '').replace(/\s*<break[^>]*\/>/g, '').trim()
      let text = introPlain(c.to)
      if (pres.authorship && pres.authorship.as_in) {
        const seedTo = changes.find((x) => x.kind === 'seed' && x.n === c.n)
        const asIn = pres.authorship.as_in.split(c.known).join(c.to).replace(/what's going to come/g, 'what will come').replace(/what's going to happen/g, 'what will happen')
        text = `The Italian for: '${c.to}', as in — '${asIn}', is:`
        if (RE.test(asIn)) { held.push({ ...c, why: 'hand-authored intro still says going to after substitution' }); continue }
        void seedTo
      }
      intros.push({ lego: c.id, old, oldAudio: pres.audio_id, handAuthored: !!(pres.authorship && pres.authorship.hand_authored), text })
      want('presentation', text, { target: 'lego', lego_id: c.id, slot: 'presentation' })
    }
  }
  const out = { course: COURSE, job: '#911', at: new Date().toISOString(), source: 'Popty GET /seeds + /presentation/:id', counts: { candidates: cands.length, change: changes.length, seeds: changes.filter((c) => c.kind === 'seed').length, legos: changes.filter((c) => c.kind === 'lego').length, phrases: changes.filter((c) => c.kind === 'phrase').length, stare_per: kept.stare_per.length, k33: kept.k33.length, motion: kept.motion.length, held: held.length }, changes, intros, held, kept, renders }
  fs.writeFileSync(F.plan, JSON.stringify(out, null, 1) + '\n')
  console.log(out.counts); for (const h of held) console.log('HELD', h.id, h.why.slice(0, 120))
  for (const c of changes.filter((x) => x.zutNote)) console.log('ZUT note', c.id, c.zutNote)
}

async function render(dry) {
  const { renders } = JSON.parse(fs.readFileSync(F.plan, 'utf8'))
  // a line already answered (a clip, or an EXISTS_IN_LANGUAGE refusal for grant()) is never asked again
  const got = new Set(jl(F.renders).filter((x) => (x.ok && x.audioId) || /EXISTS_IN_LANGUAGE/.test(x.error || '')).map((x) => `${x.role}|${x.text}`))
  let total = 0; let lib = 0; let fresh = 0
  for (const r of renders) {
    if (got.has(`${r.role}|${r.text}`)) continue
    if (!dry) await waitTurn(`render "${r.text}"`)
    const args = [path.join(ROOT, 'tools/audio/render.cjs'), '--course', COURSE, '--role', r.role, '--text', r.text, '--purpose', PURPOSE]
    if (dry) args.push('--dry-run')
    const a = dry ? await renderCall(args) : await renderCall(args)
    const rec = { role: r.role, text: r.text, ok: !!a.ok, source: a.source, audioId: a.audioId, s3Key: a.s3Key, charsSpent: a.charsSpent || 0, chars: r.text.length, code: a.code, error: a.ok ? undefined : (a.error || a.message || a.code) }
    if (a.source === 'library') lib++; else fresh++
    total += dry ? (a.source === 'library' ? 0 : r.text.length) : rec.charsSpent
    console.log(`${dry ? 'DRY ' : ''}${r.role} "${r.text}" → ${a.ok ? a.source : 'REFUSED ' + (a.code || '')} ${a.audioId || ''} ${rec.error || ''}`)
    if (!dry) fs.appendFileSync(F.renders, JSON.stringify(rec) + '\n')
    // EXISTS_IN_LANGUAGE names the clip to link instead (one row's answer); any other refusal stops the run.
    if (!a.ok && !dry && a.code !== 'EXISTS_IN_LANGUAGE' && !/EXISTS_IN_LANGUAGE/.test(rec.error || '')) { console.log('refusal is the answer: stopping'); break }
  }
  console.log(`render${dry ? ' (dry, est.)' : ''}: ${total} chars; library ${lib}, new ${fresh}`)
}

async function batch(apply) {
  const p = JSON.parse(fs.readFileSync(F.plan, 'utf8'))
  const clip = new Map(jl(F.renders).filter((x) => x.ok && x.audioId).map((x) => [`${x.role}|${x.text}`, x.audioId]))
  const groups = new Map()
  const g = (n) => { if (!groups.has(n)) groups.set(n, []); return groups.get(n) }
  // A row whose new English has no clip is HELD whole (text and slot), so no slot speaks words its row no longer says.
  const noClip = (c) => apply && !(c.kind === 'phrase' && c.role === 'component' && !c.ka) && !clip.get(`known|${c.to}`)
  const heldAudio = p.changes.filter(noClip); if (heldAudio.length) console.log('held (no clip):', heldAudio.map((c) => c.id))
  fs.writeFileSync(path.join(HERE, 'held-audio.json'), JSON.stringify(heldAudio.map((c) => ({ id: c.id, to: c.to, target: c.target })), null, 1) + '\n')
  const skip = new Set(heldAudio.map((c) => c.to))
  for (const c of p.changes) {
    if (noClip(c)) continue
    if (c.kind === 'seed') g(c.n).push({ op: 'seed.update', seed_number: c.n, set: { known_text: c.to, approved_at: null }, expect: { known_text: c.known } })
    else if (c.kind === 'lego') g(c.n).push({ op: 'lego.update', lego_id: c.id, set: { known_text: c.to }, expect: { known_text: c.known } })
    else g(c.n).push({ op: 'phrase.update', phrase_id: c.id, set: { known_text: c.to }, expect: { known_text: c.known } })
  }
  const missing = []
  for (const r of p.renders) for (const s of r.slots) {
    if (r.role === 'known' && skip.has(r.text)) continue
    const a = clip.get(`${r.role}|${r.text}`); if (!a) { missing.push(`${r.role}|${r.text}`); continue }
    const n = s.seed_number || parseInt((s.lego_id || s.phrase_id.split(':')[1]).slice(1, 5), 10)
    const { slot = 'known', ...key } = s
    g(n).push({ op: 'audio.link', ...key, slot, audio_id: a })
  }
  if (missing.length) console.log('no clip (left on the old clip / intro):', missing)
  // pack seed groups into requests of < 100 ops
  const reqs = []; let cur = []
  for (const [, ops] of [...groups].sort((a, b) => a[0] - b[0])) { if (cur.length + ops.length > 95) { reqs.push(cur); cur = [] } cur.push(...ops) }
  if (cur.length) reqs.push(cur)
  for (const ops0 of reqs) {
    if (apply) await waitTurn(`edit-batch ${ops0.length} ops`)
    const ops = apply ? ops0 : ops0.filter((o) => o.op !== 'audio.link')
    const res = await post(`/api/production/${COURSE}/edit-batch`, { ops, apply: !!apply, reason: PURPOSE })
    const f = path.join(apply ? path.join(HERE, 'applied') : EV, `edit-batch-${apply ? 'apply' : 'dry'}-${new Date().toISOString().replace(/[:.]/g, '')}.json`)
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify({ request: { ops, apply: !!apply }, response: res }, null, 1) + '\n')
    const b = res.body || {}
    console.log(`edit-batch ${apply ? 'APPLY' : 'dry'}: HTTP ${res.status} ok=${b.ok} ops=${ops.length} ${b.error || b.code || ''} event=${b.event_id || b.eventId || '-'} → ${path.relative(ROOT, f)}`)
    if (!b.ok) { console.log(JSON.stringify(b).slice(0, 1500)); if (apply) process.exit(1) }
  }
}

async function readback() {
  const p = JSON.parse(fs.readFileSync(F.plan, 'utf8'))
  const live = await get(`/api/production/${COURSE}/seeds`)
  const R = {}
  for (const s of live.seeds) { R[sid(s.seed_number)] = { known: s.known_text, ka: s.known_audio_id, approved_at: s.approved_at }; for (const l of s.legos || []) { R[l.lego_id] = { known: l.known_text, ka: l.known_audio_id, pa: l.presentation_audio_id }; for (const ph of l.basket_phrases || []) R[ph.id] = { known: ph.known_text, ka: ph.known_audio_id } } }
  const clip = new Map(jl(F.renders).filter((x) => x.ok).map((x) => [`${x.role}|${x.text}`, x.audioId]))
  const out = []; let bad = 0
  for (const c of p.changes) {
    const r = R[c.id] || {}; const want = clip.get(`known|${c.to}`)
    const ok = r.known === c.to && (!want || r.ka === want) && (c.kind !== 'seed' || r.approved_at == null)
    if (!ok) bad++
    out.push({ id: c.id, kind: c.kind, known: r.known, known_audio_id: r.ka, expected_audio: want, approved_at: r.approved_at, ok })
  }
  for (const i of p.intros) { const r = R[i.lego]; const want = clip.get(`presentation|${i.text}`); const ok = r.pa === want; if (!ok) bad++; out.push({ id: i.lego, kind: 'intro', presentation_audio_id: r.pa, expected_audio: want, ok }) }
  fs.writeFileSync(F.rb, JSON.stringify({ at: new Date().toISOString(), bad, rows: out }, null, 1) + '\n')
  console.log(`readback: ${out.length} rows, ${bad} not as planned`); for (const o of out.filter((x) => !x.ok)) console.log(o)
}

function listen() {
  const p = JSON.parse(fs.readFileSync(F.plan, 'utf8')); const R = jl(F.renders).filter((x) => x.ok && x.audioId)
  const clips = []
  for (const c of p.changes) { const x = R.find((y) => y.role === 'known' && y.text === c.to); if (!x) continue; clips.push({ audioId: x.audioId, s3Key: x.s3Key, label: `${c.id.replace(/^[a-z_]+:/, '')} · "${c.to}" | ${c.target} · was "${c.known}" · ${x.source} · UNHEARD`, text: c.to }) }
  for (const i of p.intros) { const x = R.find((y) => y.role === 'presentation' && y.text === i.text); if (x) clips.push({ audioId: x.audioId, s3Key: x.s3Key, label: `${i.lego} intro · ${x.source} · UNHEARD`, text: i.text }) }
  fs.writeFileSync(F.listen, JSON.stringify(clips, null, 1) + '\n'); console.log(`listen: ${clips.length} clips → ${F.listen}`)
}

// EXISTS_IN_LANGUAGE (Kai's room, 2 Dec): never link another voice's clip (Azure, another course's voice). Re-record the
// line ONCE in the course voice under Kai's YES (--approval kai:…); a refusal of that is the answer and the line is held.
const GRANT = 'kai:2026-12-02:ita_for_eng going to -> will, re-record in the course English voice (Kai YES 2 Dec, cs #911)'
async function grant() {
  const all = jl(F.renders); const have = new Set(all.filter((x) => x.ok).map((x) => `${x.role}|${x.text}`)); const tried = new Set(all.filter((x) => x.granted && !/POPTY_RESTARTING|POPTY_UNAVAILABLE/.test(x.error || '')).map((x) => `${x.role}|${x.text}`))
  let spent = 0
  for (const x of all) {
    const k = `${x.role}|${x.text}`
    if (x.ok || have.has(k) || tried.has(k) || !/EXISTS_IN_LANGUAGE/.test(x.error || '')) continue
    tried.add(k)
    await waitTurn(`re-record "${x.text}"`)
    const args = [path.join(ROOT, 'tools/audio/render.cjs'), '--course', COURSE, '--role', x.role, '--text', x.text, '--purpose', PURPOSE, '--approval', GRANT]
    const a = await renderCall(args)
    const rec = { role: x.role, text: x.text, granted: true, ok: !!a.ok, source: a.source, audioId: a.audioId, s3Key: a.s3Key, charsSpent: a.charsSpent || 0, chars: x.text.length, code: a.code, error: a.ok ? undefined : (a.error || a.message || a.code) }
    fs.appendFileSync(F.renders, JSON.stringify(rec) + '\n'); spent += rec.charsSpent
    console.log(`grant ${x.role} "${x.text}" → ${a.ok ? a.source + ' ' + a.audioId : 'REFUSED ' + String(rec.error).slice(0, 300)}`)
    if (!a.ok && /DAILY_TOTAL_CAP|402|NOT_IN_CHAIN|REPEAT/.test(String(rec.error) + (a.code || ''))) { console.log('spend refusal: stopping'); break }
  }
  console.log(`grant: ${spent} chars`)
}

const [cmd, flag] = process.argv.slice(2)
const run = { plan, grant, render: () => render(flag === '--dry'), batch: () => batch(flag === '--apply'), readback, listen }[cmd]
if (!run) { console.error('usage: g2w.cjs plan|render [--dry]|batch [--apply]|readback|listen'); process.exit(64) }
Promise.resolve(run()).catch((e) => { console.error(e); process.exit(1) })
