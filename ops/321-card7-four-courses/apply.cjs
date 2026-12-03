#!/usr/bin/env node
'use strict'
// cs #321: APPLY card 7 for ara/spa_mx/fra/zho_for_eng — #310·AO plan d/1e29786c + Kai's 50% full-form rule (Kai YES 3 Dec 10:48Z).
// Shape copied from #318 (ops/318-deu-card7-baskets/apply.cjs). Writes ONLY through Popty: clips via POST /api/audio/render
// (cast voice from voice-config/resolved, library first, one call per clip, no retries, refusal = HOLD), text via the edit door
// (dry run on the plain route, apply through the Kai-signed admin door). CLIPS FIRST, then each row's text AND its audio.link ops
// go in ONE transaction, so no slot is ever silent. A row whose clip is missing is not written. No database code.
//   node apply.cjs precheck <course>          fresh live read vs plan expect; moved/owned/taken -> HELD (precheck-<course>.json)
//   node apply.cjs render <course> [--dry]    clips for every changed slot; job cap CHAR_CAP across all courses (renders.jsonl)
//   node apply.cjs batch <course>             build batch from a FRESH live read (expect = what was just read)
//   node apply.cjs dry <course> / apply <course>
//   node apply.cjs readback <course>          live read: plan ops, 0 silent, >=50% full-form per touched basket
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process')
const D = __dirname, ROOT = path.resolve(D, '../..'), AGENT = 'kai-321-card7', POPTY = 'http://localhost:3470'
const PURPOSE = 'cs #321 card 7 baskets + 50% full-form (Kai YES 3 Dec 10:48Z, #310·AO plan d/1e29786c)'
const CHAR_CAP = 25000
// English (known) clips go in the course's own cast voice (Kai standing rule, restated in this job's brief). Where the English
// is already recorded in another voice the route stops with EXISTS_IN_LANGUAGE; Kai may authorise audio work up to the daily
// cap (r-2026-10-30), so known renders carry Kai's token, sent the committed way (approval-origin.cjs: x-cs-conv from env).
const KNOWN_APPROVAL = 'kai:2026-12-03:Kai YES 10:48Z card 7 + 50% full-form; standing rule known clips in course voice (cs #321)'
const { approvalHeaders } = require(path.join(ROOT, 'services/shared/approval-origin.cjs'))
const VOICES = JSON.parse(fs.readFileSync(path.join(D, 'voices.json'), 'utf8'))
const ROLES = ['known', 'target1', 'target2']
const J = (f) => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'))
const W = (f, o) => { fs.mkdirSync(path.dirname(path.join(D, f)), { recursive: true }); fs.writeFileSync(path.join(D, f), JSON.stringify(o, null, 1) + '\n') }
const RJ = path.join(D, 'renders.jsonl')
const rl = () => fs.existsSync(RJ) ? fs.readFileSync(RJ, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
async function post(p, body, extra = {}) { const r = await fetch(POPTY + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT, ...extra }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) } }
async function live(course) {
  const S = await (await fetch(`${POPTY}/api/production/${course}/seeds`, { headers: { 'x-agent-id': AGENT } })).json()
  const m = new Map(); for (const s of S.seeds) for (const l of s.legos || []) { m.set('LEGO:' + l.lego_id, l); for (const p of l.basket_phrases || []) m.set(p.id.split(':')[1], p) }
  return m
}
const plan = (c) => J(`plan/${c}.json`)
// target_text_roman written by hand for every changed Arabic/Chinese target (the edit door refuses ROMAN_STALE otherwise)
const ROMAN = {}; for (const f of ['roman-ara.tsv', 'roman-zho.tsv']) if (fs.existsSync(path.join(D, f))) for (const l of fs.readFileSync(path.join(D, f), 'utf8').split('\n').filter(Boolean)) { const [t, r] = l.split('\t'); ROMAN[t] = r }
const romanFor = (c, t) => (/^(ara|zho)_/.test(c) ? (ROMAN[t] ?? (() => { throw new Error('no roman for ' + t) })()) : undefined)
const ownF = (c) => { const S = path.join(D, 'own'); const o = new Set(); if (fs.existsSync(S)) for (const f of fs.readdirSync(S)) if (f.startsWith('own') && f.endsWith(`.${c}.txt`)) for (const x of fs.readFileSync(path.join(S, f), 'utf8').split(/\s+/).filter(Boolean)) o.add(x); return o }
// which slots need a new clip for an op, and the text each says
function slots(o) {
  const w = []
  if (o.action === 'add' || o.action === 'edit') { if (o.action === 'add' || o.known !== o.expect.known) w.push(['known', o.known]); if (o.action === 'add' || o.target !== o.expect.target) { w.push(['target1', o.target]); w.push(['target2', o.target]) } }
  if (o.action === 'known') w.push(['known', o.known])
  if (o.action === 'lego') { w.push(['target1', o.target]); w.push(['target2', o.target]); if (o.known !== o.expect.known) w.push(['known', o.known]) }
  return w
}
const key = (c, role, text, known) => `${c}|${role}|${text}|${role === 'known' ? '' : known}`
const clipMap = () => new Map(rl().filter((x) => x.audioId).map((x) => [key(x.course, x.role, x.text, x.knownText), x.audioId]))

async function precheck(c) {
  const m = await live(c); const own = ownF(c); const held = []
  for (const o of plan(c).ops) {
    if (own.has(o.id)) { held.push({ id: o.id, why: 'owned by a running job' }); continue }
    const p = m.get(o.action === 'lego' ? 'LEGO:' + o.id : o.id)
    if (o.action === 'add') { if (p) held.push({ id: o.id, why: 'id taken live' }); if (!m.get('LEGO:' + o.lego)) held.push({ id: o.id, why: 'LEGO gone' }); continue }
    if (!p) { held.push({ id: o.id, why: 'row gone live' }); continue }
    if (p.known_text !== o.expect.known || p.target_text !== o.expect.target) held.push({ id: o.id, why: 'moved since plan', live: [p.known_text, p.target_text] })
  }
  W(`precheck-${c}.json`, { at: new Date().toISOString(), held }); console.log(c, 'precheck held:', held.length, JSON.stringify(held))
}

async function render(c, real) {
  const held = new Set(J(`precheck-${c}.json`).held.map((h) => h.id)); const have = clipMap()
  let spent = rl().reduce((a, x) => a + (x.charsSpent || 0), 0); let would = 0; const refused = []
  for (const o of plan(c).ops) {
    if (held.has(o.id)) continue
    for (const [role, text] of slots(o)) {
      const k = key(c, role, text, o.known); if (have.has(k)) continue
      if (real && spent + text.length > CHAR_CAP) { refused.push({ id: o.id, role, code: 'JOB_CHAR_CAP' }); console.log(`HOLD ${o.id} ${role}: job cap`); continue }
      const body = { courseCode: c, role, text, voiceId: VOICES[c][role].voiceId, purpose: `${PURPOSE} ${o.id}`, dryRun: !real, ...(role === 'known' ? {} : { knownText: o.known }) }
      if (role === 'known' && real) body.approval = KNOWN_APPROVAL
      const r = await post('/api/audio/render', body, body.approval ? approvalHeaders(body) : {}); const b = r.body || {}
      if (r.status !== 200 || !b.ok) { refused.push({ id: o.id, role, status: r.status, code: b.code, error: String(b.error || '').slice(0, 300) }); console.log(`REFUSED ${o.id} ${role}: ${r.status} ${b.code} ${String(b.error || '').slice(0, 200)}`); if (real && /DAILY|402/.test(`${b.code} ${r.status}`)) break; continue }
      if (!real) { would += b.wouldSpendChars ?? 0; console.log(`DRY ${o.id} ${role} ${b.source} ${b.wouldSpendChars ?? 0}`); have.set(k, 'dry'); continue }
      spent += b.charsSpent || 0; have.set(k, b.audioId)
      fs.appendFileSync(RJ, JSON.stringify({ at: new Date().toISOString(), course: c, id: o.id, role, text, knownText: o.known, audioId: b.audioId, source: b.source, voice: VOICES[c][role].voiceId, charsSpent: b.charsSpent || 0, renderText: b.renderText }) + '\n')
      console.log(`${o.id} ${role} ${b.source} ${b.charsSpent || 0} ${b.audioId}`)
    }
  }
  W(real ? `renders-${c}-refused.json` : `dry/renders-${c}.json`, { would, spent, refused })
  console.log(c, real ? `job chars spent so far ${spent}` : `would spend ${would} (job spent so far ${spent})`, 'refused', refused.length)
}

async function batch(c) {
  const m = await live(c); const held = new Set(J(`precheck-${c}.json`).held.map((h) => h.id)); const have = clipMap(); const ops = []; const skip = []; const posNext = {}
  for (const o of plan(c).ops) {
    if (held.has(o.id)) { skip.push({ id: o.id, why: 'precheck held' }); continue }
    const pid = `${c}:${o.id}`
    if (o.action === 'del') { const p = m.get(o.id); if (!p) { skip.push({ id: o.id, why: 'gone' }); continue }
      ops.push({ op: 'phrase.delete', phrase_id: pid, expect: { known_text: p.known_text, target_text: p.target_text } }); continue }
    const sl = slots(o); const ids = sl.map(([role, text]) => have.get(key(c, role, text, o.known)))
    if (ids.some((x) => !x)) { skip.push({ id: o.id, why: 'clip missing (render held/refused) — text not written, slot would be silent' }); continue }
    const links = sl.map(([role], i) => o.action === 'lego' ? { op: 'audio.link', target: 'lego', lego_id: o.id, slot: role, audio_id: ids[i] } : { op: 'audio.link', target: 'phrase', phrase_id: pid, slot: role, audio_id: ids[i] })
    if (o.action === 'edit' || o.action === 'known') {
      const p = m.get(o.id); const set = o.action === 'known' || o.target === p.target_text ? { known_text: o.known } : { known_text: o.known, target_text: o.target, ...(romanFor(c, o.target) !== undefined ? { target_text_roman: romanFor(c, o.target) } : {}) }
      ops.push({ op: 'phrase.update', phrase_id: pid, set, expect: { known_text: p.known_text, target_text: p.target_text } }, ...links)
    } else if (o.action === 'lego') {
      const l = m.get('LEGO:' + o.id)
      ops.push({ op: 'lego.update', lego_id: o.id, set: { known_text: o.known, target_text: o.target, ...(o.set_components ? { components: o.set_components } : {}) }, expect: { known_text: l.known_text, target_text: l.target_text } }, ...links)
    } else {
      const mm = o.id.match(/^S(\d{4})L(\d{2})U(\d{2})$/); const lid = o.lego
      const sib = [...m.values()].filter((p) => p.id && p.id.startsWith(`${c}:${lid}`) && p.phrase_role === 'use')
      const pos = (posNext[lid] ??= Math.max(0, ...[...m.values()].filter((p) => p.id && p.id.startsWith(`${c}:${lid}`) && p.phrase_role !== 'component' && p.position < 900).map((p) => p.position)) + 1); posNext[lid]++
      const t = sib[0] || {}
      ops.push({ op: 'phrase.insert', row: { id: pid, seed_number: +mm[1], lego_index: +mm[2], position: pos, known_text: o.known, target_text: o.target,
        phrase_role: 'use', status: t.status || 'draft', ...(romanFor(c, o.target) !== undefined ? { target_text_roman: romanFor(c, o.target) } : {}), introduce: true, word_count: o.target.length, lego_count: o.target.split(/\s+/).length,
        lego_position: 'middle', connected_lego_ids: [], metadata: { format: 'build_use', added_by: 'cs #321 card 7 full-LEGO row (Kai 50% rule, 3 Dec 10:48Z)' } } }, ...links)
    }
  }
  // the edit door takes <= 100 ops per request: chunk by LEGO basket, a row and its links always in the same chunk
  const groups = []; for (const o of ops) { const id = (o.phrase_id || (o.row && o.row.id) || o.lego_id || '').split(':').pop(); const lid = id.slice(0, 8)
    if (o.op === 'audio.link') groups[groups.length - 1].ops.push(o); else if (groups.length && groups[groups.length - 1].lid === lid) groups[groups.length - 1].ops.push(o); else groups.push({ lid, ops: [o] }) }
  const chunks = [[]]; for (const g of groups) { if (chunks[chunks.length - 1].length + g.ops.length > 90) chunks.push([]); chunks[chunks.length - 1].push(...g.ops) }
  chunks.forEach((ch, i) => W(`batch/${c}-${i + 1}.json`, { ops: ch, reason: PURPOSE })); W(`batch/${c}.chunks.json`, chunks.length); W(`batch/${c}-skipped.json`, skip)
  console.log(`${c}: ${ops.length} ops; skipped ${skip.length}`, skip.map((s) => s.id + ':' + s.why).join(' | '))
}
async function dry(c) { for (let i = 1; i <= J(`batch/${c}.chunks.json`); i++) { const b = J(`batch/${c}-${i}.json`); const r = await post(`/api/production/${c}/edit-batch`, b); W(`dry/${c}-${i}.json`, r); if (!(r.status === 200 && r.body.ok)) process.exitCode = 1; console.log('dry', i, b.ops.length, r.status, r.body.ok, r.body.code || '', r.body.error || '', JSON.stringify(r.body.errors || r.body.problems || '').slice(0, 1500)) } }
function apply(c) { const n = J(`batch/${c}.chunks.json`); const only = process.argv[4] ? [+process.argv[4]] : [...Array(n).keys()].map((i) => i + 1); for (const i of only) applyOne(c, i) }
function applyOne(c, i) {
  const b = J(`batch/${c}-${i}.json`); const tmp = path.join(fs.mkdirSync(path.join(D, '.tmp'), { recursive: true }) || path.join(D, '.tmp'), `b321-${c}-${i}.json`); fs.writeFileSync(tmp, JSON.stringify({ ...b, apply: true }))
  let out; try { out = execFileSync('node', [path.join(ROOT, 'tools/agent-admin/call.cjs'), '--key', 'kai', '--agent', AGENT, 'POST', `/api/admin/course-edit/${c}/edit-batch`, '--body-file', tmp], { encoding: 'utf8', maxBuffer: 64 << 20 }) } catch (e) { out = String(e.stdout || '{}') }
  const r = JSON.parse(out.slice(out.indexOf('{'))); W(`applied/${c}-${i}.json`, r); if (!r.ok) process.exitCode = 1; console.log('apply', i, 'ok=', r.ok, 'event', r.event_id, 'undo', r.undo_file, r.error || '')
}
async function readback(c) {
  const { execFileSync: ex } = require('child_process')
  const m = await live(c); const P = plan(c); const lines = [`cs #321 read-back ${c} via Popty GET /api/production/${c}/seeds, ${new Date().toISOString()}`]
  const held = fs.existsSync(path.join(D, `precheck-${c}.json`)) ? new Set(J(`precheck-${c}.json`).held.map((h) => h.id)) : new Set()
  for (const o of P.ops) {
    const p = m.get(o.action === 'lego' ? 'LEGO:' + o.id : o.id); const h = held.has(o.id) ? ' (HELD)' : ''
    if (o.action === 'del') lines.push(`${o.id} delete: ${p ? 'STILL LIVE' : 'gone'}${h}`)
    else lines.push(`${o.id} ${o.action}: ${!p ? 'NOT LIVE' : (p.known_text === o.known && p.target_text === o.target ? 'text ok' : 'TEXT DIFFERS ' + p.known_text + ' / ' + p.target_text)}${p ? ' silent=' + (ROLES.filter((r) => !p[r + '_audio_id']).join(',') || '0') : ''}${h}`)
  }
  // basket view (full-form, floor, silent) through the same matcher as the plan checker
  const tmp = path.join(fs.mkdirSync(path.join(D, '.tmp'), { recursive: true }) || path.join(D, '.tmp'), `rb-${c}.json`)
  const S = { seeds: [] }; const bySeed = new Map()
  for (const [k, v] of m) if (k.startsWith('LEGO:')) { const sn = v.seed_number; if (!bySeed.has(sn)) bySeed.set(sn, { seed_number: sn, known_text: '', target_text: '', legos: [] }); bySeed.get(sn).legos.push(v) }
  S.seeds = [...bySeed.values()]; fs.writeFileSync(tmp, JSON.stringify(S))
  const lids = [...new Set(P.ops.map((o) => o.lego || o.id.slice(0, 8)).concat(P.kept || []))].sort()
  lines.push(ex('python3', [path.join(D, 'basket.py'), c, tmp, ...lids], { encoding: 'utf8' }).trim())
  fs.writeFileSync(path.join(D, `readback-${c}.txt`), lines.join('\n') + '\n'); console.log(lines.join('\n'))
}
;(async () => {
  const [cmd, c, ...rest] = process.argv.slice(2)
  if (cmd === 'precheck') await precheck(c)
  else if (cmd === 'render') await render(c, !rest.includes('--dry'))
  else if (cmd === 'batch') await batch(c)
  else if (cmd === 'dry') await dry(c)
  else if (cmd === 'apply') apply(c)
  else if (cmd === 'readback') await readback(c)
  else console.error('usage: see header')
})()
