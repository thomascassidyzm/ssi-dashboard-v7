#!/usr/bin/env node
'use strict'
// cs #318: APPLY card 7 German (deu_for_eng) — #310·AO plan section 2 (Part A) + Kai's 10:41Z addition (Part B: every kept
// basket carries >= 2 rows with the whole LEGO). Shape copied from #306·AO apply.cjs. Writes ONLY through Popty:
// clips via POST /api/audio/render (library first, one call per clip, no retries, refusal = HOLD), text via the edit door
// (dry run on the plain route, apply through the Kai-signed admin door). CLIPS ARE MADE FIRST, then each row is written with
// its text AND its three audio.link ops in ONE transaction, so no slot is ever silent. No database code.
//   node apply.cjs precheck            fresh live read; a row whose live text moved since the 10:45Z snapshot, or that
//                                      #304·AO / #306·AO own, or an insert id already taken, is HELD
//   node apply.cjs render A|B [--dry]   render the part's clips (job cap CHAR_CAP over both parts) → clips.json
//   node apply.cjs batch A|B [--only ids]  build batch from a FRESH live read (expect = what was just read) → partX.batch.json
//   node apply.cjs dry A|B / apply A|B  edit-batch dry run / signed apply → dry/partX.json, applied/partX.json
//   node apply.cjs readback            live read → readback.txt
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process')
const D = __dirname, ROOT = path.resolve(D, '../..'), COURSE = 'deu_for_eng', AGENT = 'kai-330-deu-card7-held', POPTY = 'http://localhost:3470'
const PURPOSE = 'cs #330 deu_for_eng card 7 held rows (Kai grant 3 Dec 10:41Z; rows from cs #318 plan)'
const VOICE = { known: 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9', target1: 'cartesia_b9de4a89-2257-424b-94c2-db18ba68c81a', target2: 'cartesia_afa425cf-5489-4a09-8a3f-d3cb1f82150d' } // Tom-006 / Viktoria / Nico (voice-config/resolved 3 Dec)
const CHAR_CAP = 10000 // Kai 10:47Z: stop-and-report cap ~10,000 (was ~4,000)
const OWNED = new Set()
const OWNED_LEGO = /^$^/
const J = (f) => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'))
const W = (f, o) => { fs.mkdirSync(path.dirname(path.join(D, f)), { recursive: true }); fs.writeFileSync(path.join(D, f), JSON.stringify(o, null, 1)) }
const PLAN = J('plan-run.json')
const ROLES = ['known', 'target1', 'target2']
async function post(p, body) { const r = await fetch(POPTY + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) } }
async function live() {
  const S = await (await fetch(`${POPTY}/api/production/${COURSE}/seeds`, { headers: { 'x-agent-id': AGENT } })).json()
  const m = new Map(); for (const s of S.seeds) for (const l of s.legos || []) { m.set('LEGO:' + l.lego_id, l); for (const p of l.basket_phrases || []) m.set(p.id.split(':')[1], p) }
  return { m, S }
}
const clipsF = path.join(D, 'clips.json'); const clips = { ...require('../318-deu-card7-baskets/clips.json'), ...(fs.existsSync(clipsF) ? J('clips.json') : {}) }
const key = (role, text) => `${role}|${text}`
const EXIST = fs.existsSync(path.join(D, 'linked-existing.json')) ? J('linked-existing.json') : {}
const opsOf = (part, only) => PLAN.ops.filter((o) => part.split('+').includes(o.part) && (!only || only.includes(o.id)))

async function precheck() {
  const snap = JSON.parse(fs.readFileSync(process.env.SNAP, 'utf8')); const sm = new Map()
  for (const s of snap.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) sm.set(p.id.split(':')[1], p)
  const { m } = await live(); const held = []
  for (const o of PLAN.ops) {
    if (OWNED.has(o.id) || OWNED_LEGO.test(o.id)) { held.push({ id: o.id, why: 'owned by #304·AO/#306·AO' }); continue }
    const p = m.get(o.id), s = sm.get(o.id)
    if (o.action === 'add') { if (p) held.push({ id: o.id, why: 'id taken live' }); continue }
    if (!p) { held.push({ id: o.id, why: 'row gone live' }); continue }
    if (p.known_text !== s.known_text || p.target_text !== s.target_text) held.push({ id: o.id, why: 'moved since snapshot', live: [p.known_text, p.target_text] })
  }
  W('precheck.json', { at: new Date().toISOString(), held }); console.log('precheck held:', held.length, held.map((h) => h.id).join(' '))
}

async function render(part, real) {
  const spentF = path.join(D, 'renders.jsonl')
  let spent = fs.existsSync(spentF) ? fs.readFileSync(spentF, 'utf8').trim().split('\n').filter(Boolean).reduce((a, l) => a + (JSON.parse(l).charsSpent || 0), 0) : 0
  const refused = []; let would = 0
  // a refusal is the answer (never re-asked): every row with a non-cap refusal in any earlier real or dry run is skipped
  const told = new Set(); for (const f of [...fs.readdirSync(D).filter((x) => /^renders-.*-refused\.json$/.test(x)).map((x) => path.join(D, x)), ...fs.readdirSync(path.join(D, 'dry')).filter((x) => /^renders-/.test(x)).map((x) => path.join(D, 'dry', x))]) {
    const j = JSON.parse(fs.readFileSync(f, 'utf8')); for (const r of (Array.isArray(j) ? j : j.refused || [])) if (r.code && !/JOB_CHAR_CAP|BULK_DRY_RUN/.test(r.code)) told.add(r.id) }
  for (const o of opsOf(part)) {
    if (o.action === 'del') continue
    if (told.has(o.id)) { refused.push({ id: o.id, code: 'REFUSED_EARLIER' }); continue }
    // budget per ROW (cs #318): a row whose remaining clips would take the job past CHAR_CAP is held whole, never half-recorded
    const rowCost = ROLES.filter((r) => !clips[key(r, r === 'known' ? o.known : o.target)]).reduce((a, r) => a + (r === 'known' ? o.known : o.target).length, 0)
    if (real && rowCost && spent + rowCost > CHAR_CAP) { refused.push({ id: o.id, code: 'JOB_CHAR_CAP', rowCost }); console.log(`HOLD ${o.id}: job cap (${spent}+${rowCost})`); continue }
    for (const role of ROLES) {
      const text = role === 'known' ? o.known : o.target; const k = key(role, text)
      if (clips[k]) continue
      const body = { courseCode: COURSE, role, text, voiceId: VOICE[role], purpose: `${PURPOSE} ${o.id}`, dryRun: !real, ...(role === 'known' ? {} : { knownText: o.known }) }
      const r = await post('/api/audio/render', body); const b = r.body || {}
      if (r.status !== 200 || !b.ok) { refused.push({ id: o.id, role, status: r.status, code: b.code, error: String(b.error || '').slice(0, 300) }); console.log(`REFUSED ${o.id} ${role}: ${r.status} ${b.code} ${String(b.error || '').slice(0, 200)}`); if (real && /DAILY|402/.test(`${b.code} ${r.status}`)) return W(`renders-${part}-refused.json`, refused); continue }
      if (!real) { would += b.wouldSpendChars ?? 0; console.log(`DRY ${o.id} ${role} ${b.source} ${b.wouldSpendChars ?? 0}`); continue }
      spent += b.charsSpent || 0
      clips[k] = b.audioId; fs.writeFileSync(clipsF, JSON.stringify(clips, null, 1))
      fs.appendFileSync(spentF, JSON.stringify({ at: new Date().toISOString(), id: o.id, role, text, audioId: b.audioId, source: b.source, voice: b.voiceId || null, charsSpent: b.charsSpent || 0, renderText: b.renderText, s3Key: b.s3Key || null }) + '\n')
      console.log(`${o.id} ${role} ${b.source} ${b.charsSpent || 0} ${b.audioId}`)
    }
  }
  W(real ? `renders-${part}-refused.json` : `dry/renders-${part}.json`, { would, spent, refused })
  console.log(real ? `spent so far ${spent}` : `would spend ${would}`, 'refused', refused.length)
}

async function batch(part, only, textOnly) {
  const { m } = await live(); const held = new Set(J('precheck.json').held.map((h) => h.id)); const ops = []; const skip = []; const posNext = {}
  for (const o of opsOf(part, only)) {
    if (held.has(o.id)) { skip.push({ id: o.id, why: 'precheck held' }); continue }
    if (o.action === 'del') { const p = m.get(o.id); if (!p) { skip.push({ id: o.id, why: 'gone' }); continue }
      ops.push({ op: 'phrase.delete', phrase_id: `${COURSE}:${o.id}`, expect: { known_text: p.known_text, target_text: p.target_text } }); continue }
    const ids = ROLES.map((r) => { const k = key(r, r === 'known' ? o.known : o.target); return clips[k] || EXIST[k] })
    if (!textOnly && ids.some((x) => !x)) { skip.push({ id: o.id, why: 'clip missing (render held/refused) — text not written, slot would be silent' }); continue }
    const links = textOnly ? [] : ROLES.map((r, i) => ({ op: 'audio.link', target: 'phrase', phrase_id: `${COURSE}:${o.id}`, slot: r, audio_id: ids[i] }))
    if (o.action === 'edit' && m.get(o.id)) {
      const p = m.get(o.id)
      ops.push({ op: 'phrase.update', phrase_id: `${COURSE}:${o.id}`, set: { known_text: o.known, target_text: o.target }, expect: { known_text: p.known_text, target_text: p.target_text } }, ...links)
    } else {
      if (m.get(o.id)) { skip.push({ id: o.id, why: 'already live' }); continue }
      const mm = o.id.match(/^S(\d{4})L(\d{2})U(\d{2})$/); const lid = o.id.slice(0, 8)
      const sib = [...m.values()].filter((p) => p.id && p.id.startsWith(`${COURSE}:${lid}`) && p.phrase_role === 'use')
      const pos = (posNext[lid] ??= Math.max(0, ...[...m.values()].filter((p) => p.id && p.id.startsWith(`${COURSE}:${lid}`) && p.phrase_role !== 'component' && p.position < 900).map((p) => p.position)) + 1); posNext[lid]++
      const t = sib[0] || {}
      ops.push({ op: 'phrase.insert', row: { id: `${COURSE}:${o.id}`, seed_number: +mm[1], lego_index: +mm[2], position: pos, known_text: o.known, target_text: o.target,
        phrase_role: 'use', status: t.status || 'draft', introduce: true, word_count: o.target.length, lego_count: o.target.split(/\s+/).length,
        lego_position: 'middle', connected_lego_ids: [], metadata: { format: 'build_use', added_by: 'cs #330 card 7 held full-LEGO row (Kai grant 3 Dec 10:41Z)' } } }, ...links)
    }
  }
  const nm = `batch/part${part}${textOnly ? '-textonly' : ''}${only ? '-' + only.join('_').slice(0, 40) : ''}.json`; W(nm, { ops, reason: PURPOSE }); W(`batch/part${part}-skipped.json`, skip)
  console.log(`part ${part}: ${ops.length} ops; skipped ${skip.length}`, skip.map((s) => s.id + ':' + s.why).join(' | '))
  return nm
}
async function dry(f) { const b = J(f); const r = await post(`/api/production/${COURSE}/edit-batch`, b); W(f.replace('batch/', 'dry/'), r); console.log('dry', r.status, r.body.ok, r.body.code || '', r.body.error || '') }
function apply(f) {
  const b = J(f); const tmp = path.join(process.env.CS_SCRATCH || '/tmp', 'b318.json'); fs.writeFileSync(tmp, JSON.stringify({ ...b, apply: true }))
  let out; try { out = execFileSync('node', [path.join(ROOT, 'tools/agent-admin/call.cjs'), '--key', 'kai', '--agent', AGENT, 'POST', `/api/admin/course-edit/${COURSE}/edit-batch`, '--body-file', tmp], { encoding: 'utf8', maxBuffer: 64 << 20 }) } catch (e) { out = String(e.stdout || '{}') }
  fs.mkdirSync(path.join(D, 'applied'), { recursive: true }); fs.writeFileSync(path.join(D, f.replace('batch/', 'applied/') + '.raw'), out)
  const r = JSON.parse(out.slice(out.indexOf('{'))); W(f.replace('batch/', 'applied/'), r); console.log('apply ok=', r.ok, 'event', r.event_id, 'undo', r.undo_file, r.error || '')
}
async function readback() {
  const { m } = await live(); const lines = [`cs #318 read-back via Popty GET /api/production/${COURSE}/seeds, ${new Date().toISOString()}`]
  const legos = [...new Set(PLAN.ops.map((o) => o.id.slice(0, 8)))].concat(PLAN.kept_no_add || [])
  const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, ' ').split(/\s+/).filter(Boolean)
  for (const o of PLAN.ops) {
    const p = m.get(o.id)
    if (o.action === 'del') lines.push(`${o.id} delete: ${p ? 'STILL LIVE' : 'gone'}`)
    else lines.push(`${o.id} ${o.action}: ${!p ? 'NOT LIVE' : (p.known_text === o.known && p.target_text === o.target ? 'text ok' : 'TEXT DIFFERS ' + p.target_text)}${p ? ' silent=' + ROLES.filter((r) => !p[r + '_audio_id']).join(',') : ''}`)
  }
  for (const lid of [...new Set(legos)].sort()) {
    const L = m.get('LEGO:' + lid); const rows = [...m.values()].filter((p) => p.id && p.id.split(':')[1]?.startsWith(lid) && ['build', 'use'].includes(p.phrase_role))
    const b = norm(L.target_text); const full = rows.filter((p) => { const a = norm(p.target_text); return a.some((_, i) => b.every((w, j) => a[i + j] === w)) }).length
    const sil = rows.filter((p) => ROLES.some((r) => !p[r + '_audio_id'])).map((p) => p.id.split(':')[1])
    lines.push(`== ${lid} ${L.known_text} = ${L.target_text}: played ${rows.length}${rows.length < 5 ? ' BELOW FLOOR' : ''}, full-LEGO ${full}, silent ${sil.length ? sil.join(' ') : 0}`)
  }
  fs.writeFileSync(path.join(D, 'readback.txt'), lines.join('\n') + '\n'); console.log(lines.join('\n'))
}
;(async () => {
  const [cmd, part, ...rest] = process.argv.slice(2); const oi = rest.indexOf('--only'); const only = oi >= 0 ? rest[oi + 1].split(',') : null
  if (cmd === 'precheck') await precheck()
  else if (cmd === 'render') await render(part, !rest.includes('--dry'))
  else if (cmd === 'batch') await batch(part, only, rest.includes('--textonly'))
  else if (cmd === 'dry') await dry(part)
  else if (cmd === 'apply') apply(part)
  else if (cmd === 'readback') await readback()
  else console.error('usage: see header')
})()
