#!/usr/bin/env node
'use strict'
// cs #306·AO: APPLY deu_for_eng card 3 (Kai YES 3 Dec 10:08Z, d/4555de7f) from the reviewed plan (plan.json, built by
// build-plan.cjs from plan.data.cjs). Writes only through Popty: edit-batch (dry run on the plain route, apply through
// the Kai-signed admin door — the course is released); clips only through POST /api/audio/render (library first, ONE
// call per clip, no retries; EXISTS_IN_LANGUAGE → link the existing clip only if it is in this course's own voice, else
// re-record in the course voice under Kai's approval — the cs #894 rule from Kai's room, 2 Dec, as #988 used it).
// ROWS ARE WRITTEN BEFORE ANY CLIP IS MADE. No database code.
//   node apply.cjs precheck   fresh live read; any row whose live text differs from the reviewed plan is HELD (no op)
//   node apply.cjs dry        edit-batch dry run of the (pre-checked) ops → batch-N-dryrun.json
//   node apply.cjs text       signed apply → batch-N-apply-result.json (after precheck + dry)
//   node apply.cjs audio [--dry]   render every new slot (cap CHAR_CAP), then link them → renders.jsonl, link-*.json
//   node apply.cjs readback   live read: texts as planned, deletes gone, no touched slot empty → readback.json
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const ROOT = path.resolve(__dirname, '../..')
const OUT = __dirname
const WORK = path.join(__dirname, '.work'); fs.mkdirSync(WORK, { recursive: true })
const COURSE = 'deu_for_eng'
const AGENT = 'kai-306-deu-untaught'
const POPTY = 'http://localhost:3470'
const PURPOSE = 'cs #306 deu_for_eng card 3 untaught-word rewords (Kai YES 3 Dec 10:08Z, d/4555de7f)'
const APPROVAL = 'kai:2026-12-03:Kai YES 3 Dec 10:08Z card 3 (d/4555de7f) - re-record reworded deu_for_eng rows in the course voice (cs #306)'
const VOICE = { known: 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9', target1: 'cartesia_b9de4a89-2257-424b-94c2-db18ba68c81a', target2: 'cartesia_afa425cf-5489-4a09-8a3f-d3cb1f82150d', presentation: undefined } // Viktoria / Nico; presentation left to Popty's resolveVoice (403 VOICE_POLICY 3 Dec: intro voices are never hand-picked)
const CHAR_CAP = Number(process.env.CHAR_CAP || 16000) // Kai's assistant 3 Dec: 16k was an estimate; stop only past ~25k for the job
// PLAN_FILE=replan2-plan.json (an array of rows) runs the same audio/readback over the 22-row re-plan; PFX keeps its outputs apart
const PFX = process.env.PFX || ''
const PLAN = (() => { const j = JSON.parse(fs.readFileSync(path.join(OUT, process.env.PLAN_FILE || 'plan.json'), 'utf8')); return Array.isArray(j) ? { rows: j } : j })()
const J = (f) => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'))
const W = (f, o) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(o, null, 1))
const norm = (s) => String(s || '').toLowerCase().replace(/[.,!?;:"]+/g, ' ').replace(/\s+/g, ' ').trim()

async function get(p) { const r = await fetch(POPTY + p, { headers: { 'x-agent-id': AGENT } }); return r.json() }
async function post(p, body, extra = {}) {
  const r = await fetch(POPTY + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT, ...extra }, body: JSON.stringify(body) })
  return { status: r.status, body: await r.json().catch(() => ({})) }
}
function signedBatch(body) {
  const f = path.join(WORK, `batch-${Date.now()}.json`); fs.writeFileSync(f, JSON.stringify(body))
  let out; try { out = execFileSync('node', [path.join(ROOT, 'tools/agent-admin/call.cjs'), '--key', 'kai', '--agent', AGENT, 'POST', `/api/admin/course-edit/${COURSE}/edit-batch`, '--body-file', f], { encoding: 'utf8', maxBuffer: 64 << 20 }) } catch (e) { out = String(e.stdout || '{}') }
  fs.unlinkSync(f)
  return JSON.parse(out.slice(out.indexOf('{')))
}
async function liveRows() {
  const S = await get(`/api/production/${COURSE}/seeds`)
  const m = new Map(); for (const s of S.seeds) for (const l of s.legos || []) { m.set('LEGO:' + l.lego_id, l); for (const p of l.basket_phrases || []) m.set(p.id, p) }
  return m
}
const batchFiles = () => fs.readdirSync(OUT).filter((f) => /^batch-\d+-ops\.json$/.test(f)).sort()

async function precheck() {
  const live = await liveRows(); const held = []
  for (const f of batchFiles()) {
    const ops = J(f); const keep = []
    for (const o of ops) {
      if (o.op === 'lego.insert') { const lid = `S${String(o.row.seed_number).padStart(4, '0')}L${String(o.row.lego_index).padStart(2, '0')}`; if (live.get('LEGO:' + lid)) held.push({ id: lid, why: 'lego_index already taken live' }); else keep.push(o); continue }
      if (o.op === 'phrase.insert') { if (live.get(o.row.id)) held.push({ id: o.row.id, why: 'row id exists live' }); else keep.push(o); continue }
      const p = live.get(o.phrase_id)
      if (!p) { held.push({ id: o.phrase_id, why: 'row gone from live' }); continue }
      if (p.known_text !== o.expect.known_text || p.target_text !== o.expect.target_text) { held.push({ id: o.phrase_id, why: 'live text moved', live: [p.known_text, p.target_text], planned_from: [o.expect.known_text, o.expect.target_text] }); continue }
      keep.push(o)
    }
    W(f.replace('-ops', '-ops-checked'), keep)
  }
  W('precheck-held.json', { at: new Date().toISOString(), held })
  console.log(`precheck: ${held.length} held`, held.map((h) => h.id).join(' '))
  return held
}
async function dry() {
  let ok = true
  for (const f of batchFiles()) {
    const ops = J(f.replace('-ops', '-ops-checked'))
    const r = await post(`/api/production/${COURSE}/edit-batch`, { ops, reason: PURPOSE })
    W(f.replace('-ops', '-dryrun'), r)
    console.log(`dry ${f}: ${r.status} ok=${r.body.ok} ${r.body.error || ''} ${r.body.code || ''} (${ops.length} ops)`)
    ok = ok && r.status === 200 && r.body.ok !== false
  }
  return ok
}
async function text() {
  for (const f of batchFiles()) {
    const out = f.replace('-ops', '-apply-result')
    if (fs.existsSync(path.join(OUT, out))) { console.log('already applied', f); continue }
    const ops = J(f.replace('-ops', '-ops-checked'))
    const r = signedBatch({ ops, apply: true, reason: PURPOSE })
    W(out, r)
    console.log(`apply ${f}: ok=${r.ok} event=${r.event_id || r.eventId || ''} ${r.error || ''} (${ops.length} ops)`)
    if (r.ok === false || r.error) return false
  }
  return true
}

async function audio(real) {
  const live = await liveRows()
  const held = new Set((J('precheck-held.json').held || []).map((h) => h.id))
  const clipsF = path.join(OUT, PFX + 'clips.json'); const clips = fs.existsSync(clipsF) ? JSON.parse(fs.readFileSync(clipsF, 'utf8')) : {}
  const needs = []
  for (const e of PLAN.rows) {
    if (!e.after || held.has(e.phrase_id)) continue
    const p = live.get(e.phrase_id)
    if (!p || p.known_text !== e.after.known || p.target_text !== e.after.target) { console.log(`skip ${e.id}: live row is not the planned text`); continue }
    for (const role of e.clips_needed) if (!p[`${role}_audio_id`]) needs.push({ id: e.id, phrase_id: e.phrase_id, role, text: role === 'known' ? e.after.known : e.after.target, known: e.after.known })
  }
  for (const l of PLAN.new_legos || []) {
    const L = live.get('LEGO:' + l.lego_id)
    if (!L || L.known_text !== l.known || L.target_text !== l.target) { console.log(`skip ${l.lego_id}: not live as planned`); continue }
    for (const role of l.clips_needed) if (!L[`${role}_audio_id`]) needs.push({ id: l.lego_id, lego_id: l.lego_id, role, text: role === 'presentation' ? l.intro : role === 'known' ? l.known : l.target, known: l.known })
    for (const r of l.rows) { const p = live.get(r.id); if (!p) { console.log(`skip ${r.id}: not live`); continue }
      for (const role of r.clips_needed) if (!p[`${role}_audio_id`]) needs.push({ id: r.id.split(':')[1], phrase_id: r.id, role, text: role === 'known' ? r.known : r.target, known: r.known }) }
  }
  let chars = 0; const refused = []
  for (const n of needs) {
    const key = `${n.role}|${n.text}`; if (clips[key]) continue
    const body = { courseCode: COURSE, role: n.role, text: n.text, voiceId: VOICE[n.role], purpose: `${PURPOSE} ${n.id}`, dryRun: !real, ...(n.role.startsWith('target') ? { knownText: n.known } : {}), ...(n.lego_id ? { legoId: n.lego_id } : {}) }
    if (real && chars + n.text.length > CHAR_CAP) { refused.push({ key, code: 'JOB_CHAR_CAP' }); console.log(`HOLD ${key}: job cap ${CHAR_CAP}`); continue }
    let res = await post('/api/audio/render', body); let b = res.body || {}
    if (b.code === 'EXISTS_IN_LANGUAGE') {
      const cands = [...String(b.error).matchAll(/([0-9a-f]{8}-[0-9a-f-]{27}) \(voice ([^,]+), (\S+) (\w+)\)/g)].map((m) => ({ id: m[1], voice: m[2], course: m[3], role: m[4] }))
      const pick = cands.find((c) => c.voice === VOICE[n.role])
      if (pick) {
        if (real) { clips[key] = pick.id; fs.writeFileSync(clipsF, JSON.stringify(clips, null, 1)); fs.appendFileSync(path.join(OUT, 'renders.jsonl'), JSON.stringify({ at: new Date().toISOString(), id: n.id, role: n.role, text: n.text, audioId: pick.id, source: `exists-in-language:${pick.course}`, voice: pick.voice, charsSpent: 0 }) + '\n') }
        console.log(`${real ? '' : 'DRY '}${key} → existing course-voice clip ${pick.id}`); continue
      }
      if (!real) { console.log(`DRY ${key} → EXISTS_IN_LANGUAGE (other voices), course-voice re-record with Kai approval (${n.text.length})`); chars += n.text.length; continue }
      res = await post('/api/audio/render', { ...body, approval: APPROVAL, purpose: `${body.purpose} (course voice)` }, { 'x-cs-conv': process.env.CS_CONV_TOKEN || '' }); b = res.body || {}
    }
    if (res.status !== 200 || !b.ok) { refused.push({ key, status: res.status, code: b.code, error: String(b.error || '').slice(0, 300) }); console.log(`REFUSED ${key}: ${res.status} ${b.code} ${String(b.error || '').slice(0, 160)}`); if (real && /DAILY|CAP|402/.test(`${b.code} ${res.status}`)) break; continue }
    const spent = real ? (b.charsSpent || 0) : (b.wouldSpendChars ?? 0); chars += spent
    if (real && b.audioId) {
      if (b.voiceId && b.voiceId !== VOICE[n.role] && b.source !== 'library') console.log(`NOTE ${key} voice ${b.voiceId}`)
      if (n.role !== 'known' && b.renderText && norm(b.renderText) !== norm(n.text)) { refused.push({ key, code: 'SPOKEN_DIFFERS', spoken: b.renderText, audioId: b.audioId }); console.log(`SPOKEN_DIFFERS ${key} → ${b.renderText}`); continue }
      clips[key] = b.audioId; fs.writeFileSync(clipsF, JSON.stringify(clips, null, 1))
      fs.appendFileSync(path.join(OUT, 'renders.jsonl'), JSON.stringify({ at: new Date().toISOString(), id: n.id, role: n.role, text: n.text, audioId: b.audioId, source: b.source, voice: b.voiceId || b.voice || null, charsSpent: b.charsSpent || 0, renderText: b.renderText }) + '\n')
    }
    if (!real) console.log(`DRY ${key} → ${b.source} ${spent}`)
  }
  W(PFX + (real ? 'audio-refused.json' : 'audio-dry.json'), { chars, needs: needs.length, refused })
  console.log(`audio ${real ? 'spent' : 'would spend'} ${chars} chars over ${needs.length} slots; ${refused.length} refused`)
  if (!real) return
  const links = needs.filter((n) => clips[`${n.role}|${n.text}`]).map((n) => n.lego_id
    ? { op: 'audio.link', target: 'lego', lego_id: n.lego_id, slot: n.role, audio_id: clips[`${n.role}|${n.text}`] }
    : { op: 'audio.link', target: 'phrase', phrase_id: n.phrase_id, slot: n.role, audio_id: clips[`${n.role}|${n.text}`] })
  for (let i = 0; i < links.length; i += 90) {
    const ops = links.slice(i, i + 90)
    const d = await post(`/api/production/${COURSE}/edit-batch`, { ops, reason: `${PURPOSE} link clips` })
    W(PFX + `link-${i / 90 + 1}-dryrun.json`, d)
    if (d.status !== 200 || d.body.ok === false) { console.log('link dry refused', d.status, d.body.error, d.body.code); continue }
    const r = signedBatch({ ops, apply: true, reason: `${PURPOSE} link clips` })
    W(PFX + `link-${i / 90 + 1}-apply-result.json`, { ops, response: r })
    console.log(`link batch ${i / 90 + 1}: ok=${r.ok} ${r.error || ''} (${ops.length})`)
  }
}

async function readback() {
  const live = await liveRows(); const bad = []; const ok = []
  const held = new Set((J('precheck-held.json').held || []).map((h) => h.id))
  for (const e of PLAN.rows) {
    if (e.action === 'H' || held.has(e.phrase_id)) continue
    const p = live.get(e.phrase_id)
    if (e.action === 'D') { (p ? bad : ok).push({ id: e.id, check: 'deleted', live: p ? [p.known_text, p.target_text] : null }); continue }
    const silent = ['known_audio_id', 'target1_audio_id', 'target2_audio_id'].filter((k) => !p?.[k])
    const t = p && p.known_text === e.after.known && p.target_text === e.after.target
    const rec = { id: e.id, text_ok: !!t, silent, known: p?.known_audio_id, t1: p?.target1_audio_id, t2: p?.target2_audio_id }
    ;(t && !silent.length ? ok : bad).push(rec)
  }
  for (const l of PLAN.new_legos || []) {
    const L = live.get('LEGO:' + l.lego_id)
    const ls = L ? ['known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id'].filter((k) => !L[k]) : ['missing']
    ;(L && !ls.length && L.is_new ? ok : bad).push({ id: l.lego_id, silent: ls, is_new: L?.is_new })
    for (const r of l.rows) { const p = live.get(r.id); const sl = p ? ['known_audio_id', 'target1_audio_id', 'target2_audio_id'].filter((k) => !p[k]) : ['missing']
      ;(p && !sl.length && p.target_text === r.target ? ok : bad).push({ id: r.id.split(':')[1], silent: sl }) }
  }
  W(PFX + 'readback.json', { at: new Date().toISOString(), ok: ok.length, bad })
  console.log(`readback: ${ok.length} ok, ${bad.length} not ok`, bad.map((b) => b.id).join(' '))
}

;(async () => {
  const [cmd, flag] = process.argv.slice(2)
  if (cmd === 'precheck') await precheck()
  else if (cmd === 'dry') process.exitCode = (await dry()) ? 0 : 2
  else if (cmd === 'text') process.exitCode = (await text()) ? 0 : 2
  else if (cmd === 'audio') await audio(flag !== '--dry')
  else if (cmd === 'readback') await readback()
  else { console.error('usage: apply.cjs precheck|dry|text|audio [--dry]|readback'); process.exitCode = 1 }
})()
