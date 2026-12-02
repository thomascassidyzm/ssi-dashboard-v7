#!/usr/bin/env node
'use strict'
// cs #947 (brief "kai-942") — ita_for_jpn audit d/db923b9c Q14 (Kai "Y" 2 Dec 13:04Z): the 12 "A-rest" rows #852·AN
// listed in ops/852-ita-for-jpn-scan/plans/ab.plan.json (a practice row uses an Italian word not yet taught → move it
// to the LEGO that teaches the word, or reword it), plus two Japanese/Italian mismatches the scan dismissed.
// Same shape as #852's tools/ab.cjs: every row decided against a FRESH live read; drift = HELD, never forced.
//
// Decided per row from evidence (2 Dec, live read 13:12Z):
//  S0200L01 ×6  vogliono is S0200L02's own LEGO → MOVE each row (text + clips unchanged) to a USE row under S0200L02
//               (P17: every one contains "vogliono"). U03's Japanese said "they say they will come tomorrow"; Kai's fix:
//               "they say they want to come tomorrow" — so U03 moves with a new known clip.
//  S0047L01 ×3  stia (S72), senta, voglia (never) → REWORD in place to forms taught by S0047L01 (tu debba S0025L03,
//               tu parli S0015L02/S0013L01, meglio S29, ieri sera S30/S42, interrompere/la storia S36).
//  S0128L01 ×4  qualcuno is NOT untaught: it is a component tile of S0005L03 "con qualcun altro" (K29: a word shown on
//               its own as a component may be used bare later). The scan's "qualcuno@S128L2" counted LEGO surfaces
//               only. So no move/reword for B02/U01/U02. B01's JAPANESE was wrong though: 知っていた人 is "the person I
//               knew" (= S0128L02B01's prompt over "qualcuno che conoscevo", a ZUT clash) — fixed to 誰かを知っていた.
//  S0032L01U04  Italian follows the seed (volevi mostrarmi … ?); the Japanese said "I want you to show me" → fixed.
//  S0182L03B04  Japanese "are you going somewhere?" is right; the Italian "cosa vai a fare da qualche parte?" is not
//               natural Italian and says something else → "vai da qualche parte?".
//
//   q14.cjs plan <live seeds.json>           → plans/q14.plan.json
//   q14.cjs clips [--real]                   → gender rows (null = spoken as written) then render dry run / real
//   q14.cjs apply [--apply]                  → edit-batch dry run (or apply) → applied/
//   q14.cjs readback <live seeds.json>       → readback/q14.json
const fs = require('fs'), path = require('path')
const DIR = path.resolve(__dirname, '..'), ROOT = path.resolve(DIR, '../..')
const COURSE = 'ita_for_jpn', AGENT = 'kai-942', POPTY = 'http://localhost:3470'
const PURPOSE = 'cs #947 ita_for_jpn Q14 (Kai Y 2 Dec 13:04Z, audit d/db923b9c): untaught-word rows + JA/IT mismatches'
const sid = (id) => String(id).split(':').pop()
const norm = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?;:"«»。、？！「」…]+/g, ' ').replace(/\s+/g, ' ').trim()
const jn = (s) => String(s || '').normalize('NFC').replace(/[\s。、？！?!.,「」…]/g, '')
const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))

// Every row as the plan file / live read had it (expect) and what it becomes.
const MOVES = { // S0200L01 → S0200L02
  S0200L01B02: { from: ['彼らは来たいと言っています。', 'Dicono che vogliono venire'] },
  S0200L01U01: { from: ['彼らは全部終わらせたいと言っています。', 'Dicono che vogliono fare tutto'] },
  S0200L01U03: { from: ['彼らは明日来ると言っています。', 'Dicono che vogliono venire domani'], known: '彼らは明日来たいと言っています。' },
  S0200L01U04: { from: ['彼らは一緒に働きたいと言っています。', 'Dicono che vogliono lavorare insieme'] },
  S0200L01U05: { from: ['彼らはイタリア語を学びたいと言っています。', 'Dicono che vogliono imparare italiano'] },
}
const MOVE_DEST = 'S0200L02'
const REWORDS = {
  S0047L01U03: { from: ['うまく学んでいると思います。', 'penso che stia imparando bene'], to: ['あなたはイタリア語を学ばなければならないと思います。', "penso che tu debba imparare l'italiano"] },
  S0047L01U04: { from: ['昨夜より良く感じていると思います。', 'penso che mi senta meglio di ieri sera'], to: ['あなたは昨夜より上手に話していると思います。', 'penso che tu parli meglio di ieri sera'] },
  S0047L01U05: { from: ['話を中断したくないと思います。', 'non penso che voglia interrompere la storia'], to: ['あなたが話を中断しなければならないとは思いません。', 'non penso che tu debba interrompere la storia'] },
  S0128L01B01: { from: ['知っていた人', 'conoscevo qualcuno'], to: ['誰かを知っていた', 'conoscevo qualcuno'] },
  S0032L01U04: { from: ['イタリア語をもっと上手に話す方法を見せてほしいです。', 'volevi mostrarmi come parlare italiano meglio?'], to: ['イタリア語をもっと上手に話す方法を見せたかったですか？', 'volevi mostrarmi come parlare italiano meglio?'] },
  S0182L03B04: { from: ['どこかに行くつもりですか', 'cosa vai a fare da qualche parte?'], to: ['どこかに行くつもりですか', 'vai da qualche parte?'] },
}
const NO_CHANGE = { // scan false positive (K29), named so the row is not lost
  S0128L01B02: ['あなたのような人を知っていた', 'conoscevo qualcuno come te'],
  S0128L01U01: ['イタリア語を学びたい人を知っていた', "conoscevo qualcuno che voleva imparare l'italiano"],
  S0128L01U02: ['そんな人を知っていたかどうかわからない', 'non so se conoscevo qualcuno così'],
}

function index(api) {
  const L = new Map(), P = new Map(), all = [], first = {}
  const w = (t) => norm(t).replace(/'/g, "' ").split(' ').filter(Boolean)
  for (const s of api.seeds) for (const l of s.legos || []) {
    L.set(l.lego_id, l)
    const add = (t) => { for (const x of w(t)) { const k = [s.seed_number, l.lego_index]; const f = first[x]; if (!f || f[0] > k[0] || (f[0] === k[0] && f[1] > k[1])) first[x] = k } }
    add(l.target_text)
    for (const p of l.basket_phrases || []) { P.set(sid(p.id), { p, l, s }); if (p.phrase_role === 'component') add(p.target_text); else all.push({ p, l, s }) }
  }
  return { L, P, all, first, w }
}
function untaught(ix, text, lego) {
  return ix.w(text).filter((x) => { const f = ix.first[x]; return !f || f[0] > lego.seed_number || (f[0] === lego.seed_number && f[1] > lego.lego_index) })
}
function clash(ix, known, target, except, lego) {
  const out = []
  for (const x of ix.all) {
    if (except.includes(sid(x.p.id))) continue
    const sk = jn(x.p.known_text) === jn(known), st = norm(x.p.target_text) === norm(target)
    if (sk && st && x.l.lego_id === lego.lego_id) out.push(`duplicate in basket: ${sid(x.p.id)}`)
    else if (sk !== st) out.push(`${sk ? 'same Japanese, other Italian' : 'same Italian, other Japanese'}: ${sid(x.p.id)} "${x.p.known_text} | ${x.p.target_text}"`)
  }
  return out
}
function decomp(api, text, lego) {
  try {
    const dz = require(path.join(ROOT, 'services/phrase-decomposer.cjs'))
    const vocab = []; for (const s of api.seeds) if (s.seed_number <= lego.seed_number) for (const l of s.legos || []) vocab.push({ lego_id: l.lego_id, target_text: l.target_text, known_text: l.known_text, seed_number: l.seed_number })
    const d = dz.decomposeAnchored(text, vocab, { lego_id: lego.lego_id, target_text: lego.target_text, known_text: lego.known_text }, COURSE)
    return d && d.kind !== 'error' && d.blocks ? d.blocks : null
  } catch { return null }
}

function plan(liveFile) {
  const api = load(liveFile), ix = index(api)
  const out = { course: COURSE, job: '#947 (kai-942)', at: new Date().toISOString(), live: liveFile, moves: [], rewords: [], unchanged: [], held: [] }
  const dest = ix.L.get(MOVE_DEST)
  let pos = Math.max(0, ...(dest.basket_phrases || []).map((q) => q.position || 0))
  let n = Math.max(0, ...(dest.basket_phrases || []).map((q) => sid(q.id)).filter((x) => x.startsWith(`${MOVE_DEST}U`)).map((x) => Number(x.slice(9))))
  const moving = Object.keys(MOVES)
  for (const [id, m] of Object.entries(MOVES)) {
    const x = ix.P.get(id)
    if (!x) { out.held.push({ id, why: 'not served live' }); continue }
    const p = x.p
    if (p.known_text !== m.from[0] || p.target_text !== m.from[1]) { out.held.push({ id, why: `drifted: live "${p.known_text} | ${p.target_text}"` }); continue }
    const known = m.known || p.known_text
    const u = untaught(ix, p.target_text, dest); if (u.length) { out.held.push({ id, why: `still untaught at ${MOVE_DEST}: ${u}` }); continue }
    if (!norm(p.target_text).includes(norm(dest.target_text))) { out.held.push({ id, why: `P17: does not contain ${dest.target_text}` }); continue }
    const c = clash(ix, known, p.target_text, moving, dest); if (c.length) { out.held.push({ id, why: c.join('; ') }); continue }
    const empty = ['known_audio_id', 'target1_audio_id', 'target2_audio_id'].filter((sl) => !p[sl])
    if (empty.length) { out.held.push({ id, why: `${empty} empty` }); continue }
    n++; pos++
    const newId = `${MOVE_DEST}U${String(n).padStart(2, '0')}`
    const row = { id: `${COURSE}:${newId}`, course_code: COURSE, seed_number: dest.seed_number, lego_index: dest.lego_index, phrase_role: 'use',
      known_text: known, target_text: p.target_text, position: pos, introduce: p.introduce, status: p.status, word_count: p.word_count, lego_count: p.lego_count,
      metadata: { ...(p.metadata || {}), moved_by: 'cs947-q14', moved_from: id, ...(m.known ? { known_fixed_from: p.known_text } : {}) },
      known_audio_id: m.known ? null : p.known_audio_id, target1_audio_id: p.target1_audio_id, target2_audio_id: p.target2_audio_id }
    const dc = decomp(api, p.target_text, dest); if (dc) row.decomposition = dc
    out.moves.push({ id, newId, phrase_id: p.id, from: m.from, known, needKnownClip: !!m.known, row,
      clips: { known: m.known ? null : p.known_audio_id, target1: p.target1_audio_id, target2: p.target2_audio_id } })
  }
  for (const [id, r] of Object.entries(REWORDS)) {
    const x = ix.P.get(id)
    if (!x) { out.held.push({ id, why: 'not served live' }); continue }
    if (x.p.known_text !== r.from[0] || x.p.target_text !== r.from[1]) { out.held.push({ id, why: `drifted: live "${x.p.known_text} | ${x.p.target_text}"` }); continue }
    const u = untaught(ix, r.to[1], x.l); if (u.length) { out.held.push({ id, why: `new text untaught at ${x.l.lego_id}: ${u}` }); continue }
    if (!norm(r.to[1]).includes(norm(x.l.target_text))) { out.held.push({ id, why: `P17: new text lacks ${x.l.target_text}` }); continue }
    const c = clash(ix, r.to[0], r.to[1], [id], x.l); if (c.length) { out.held.push({ id, why: c.join('; ') }); continue }
    const slots = []; if (r.to[0] !== r.from[0]) slots.push('known'); if (r.to[1] !== r.from[1]) slots.push('target1', 'target2')
    out.rewords.push({ id, phrase_id: x.p.id, lego: x.l.lego_id, from: r.from, to: r.to, slots, old: { known: x.p.known_audio_id, target1: x.p.target1_audio_id, target2: x.p.target2_audio_id },
      decomposition: r.to[1] !== r.from[1] ? decomp(api, r.to[1], x.l) : undefined })
  }
  for (const [id, t] of Object.entries(NO_CHANGE)) {
    const x = ix.P.get(id)
    out.unchanged.push({ id, live: x ? `${x.p.known_text} | ${x.p.target_text}` : 'not served', matches: !!x && x.p.known_text === t[0] && x.p.target_text === t[1],
      why: 'qualcuno is a component tile of S0005L03 (con qualcun altro) — K29: available bare from seed 5; the scan counted LEGO surfaces only', qualcuno_first: ix.first.qualcuno })
  }
  fs.mkdirSync(path.join(DIR, 'plans'), { recursive: true })
  fs.writeFileSync(path.join(DIR, 'plans', 'q14.plan.json'), JSON.stringify(out, null, 1))
  console.log(`plan: ${out.moves.length} moves, ${out.rewords.length} rewords, ${out.unchanged.length} unchanged, ${out.held.length} held`)
  for (const h of out.held) console.log('  HELD', h.id, h.why)
  for (const m of out.moves) console.log('  MOVE', m.id, '→', m.newId, m.needKnownClip ? `(known → ${m.known})` : '')
  for (const r of out.rewords) console.log('  REWORD', r.id, r.slots.join('+'), `"${r.to[0]} | ${r.to[1]}"`, r.decomposition === null ? 'NO DECOMP' : '')
}

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body), signal: AbortSignal.timeout(600000) })
  return { status: r.status, body: await r.json().catch(() => ({})) }
}
async function gate() {
  const h = await fetch(`${POPTY}/health`).then((r) => r.json()).catch(() => null)
  const lvl = h && h.dbLoadGate && h.dbLoadGate.level
  console.log(`load gate: ${lvl}`)
  if (!h || lvl === 'red') throw new Error('Popty load gate is red (or Popty not answering): not writing now')
}
function renderList(P) {
  const L = []
  for (const m of P.moves) if (m.needKnownClip) L.push({ id: m.id, key: m.newId, slot: 'known', text: m.known })
  for (const r of P.rewords) for (const slot of r.slots) L.push({ id: r.id, key: r.id, slot, text: slot === 'known' ? r.to[0] : r.to[1] })
  return L
}
async function clips(real) {
  const P = load(path.join(DIR, 'plans', 'q14.plan.json')), f = path.join(DIR, 'applied', 'clips.json')
  const have = fs.existsSync(f) ? load(f) : {}
  fs.mkdirSync(path.dirname(f), { recursive: true })
  const list = renderList(P)
  // gender rows first for every NEW Italian text (no variant → target1 speaks it as written; #460's lesson)
  const gops = []
  for (const t of [...new Set(list.filter((x) => x.slot !== 'known').map((x) => x.text))]) {
    const g = await fetch(`${POPTY}/api/production/${COURSE}/gender-expansions?text=${encodeURIComponent(t)}`, { headers: { 'x-agent-id': AGENT } }).then((x) => x.json())
    const row = (g.rows || [])[0]
    if (!row) gops.push({ op: 'gender.insert', row: { course_code: COURSE, original_text: t, language: 'ita', expanded_f: null, expanded_m: null, text_side: 'target', processed_at: new Date().toISOString() } })
    else if (row.expanded_f || row.expanded_m) gops.push({ op: 'gender.update', id: row.id, set: { expanded_f: null, expanded_m: null } })
  }
  if (gops.length) {
    if (real) await gate()
    const gd = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: gops, apply: !!real })
    console.log(`gender rows: ${gops.length} ops, ${real ? 'APPLIED' : 'dry run'} ${gd.status} ${gd.body.event_id || ''} ${gd.body.error || ''}`)
    fs.writeFileSync(path.join(DIR, 'applied', `gender-${real ? 'applied' : 'dry'}.json`), JSON.stringify({ ops: gops, response: gd.body }, null, 1))
    if (gd.status !== 200) return
  }
  let total = 0; const log = []
  for (const x of list) {
    if (have[x.key] && have[x.key][x.slot]) continue
    const res = await post(`${POPTY}/api/audio/render`, { courseCode: COURSE, role: x.slot, text: x.text, purpose: `${PURPOSE} — ${x.id}`, dryRun: !real })
    const b = res.body, c = Number(real ? b.charsSpent : b.wouldSpendChars) || 0; total += c
    const line = { id: x.id, key: x.key, slot: x.slot, text: x.text, status: res.status, ok: b.ok, source: b.source, code: b.code, chars: c, audioId: b.audioId, renderText: b.renderText, error: b.error }
    log.push(line); console.log(`  ${x.key} ${x.slot} ${res.status} ${b.ok ? b.source : b.code} ${c}c ${b.audioId || ''} ${b.renderText && b.renderText !== x.text ? 'SPOKEN DIFFERS: ' + b.renderText : ''} ${b.error || ''}`)
    if (!b.ok) { console.log('  REFUSED — the refusal is the answer; stopping'); break }
    if (real && b.audioId && !(b.renderText && b.renderText !== x.text)) { have[x.key] = have[x.key] || {}; Object.assign(have[x.key], { [x.slot]: b.audioId, [x.slot + '_s3']: b.s3Key, [x.slot + '_chars']: b.charsSpent || 0, [x.slot + '_source']: b.source }) }
  }
  fs.writeFileSync(path.join(DIR, 'applied', `renders-${real ? 'real' : 'dry'}.json`), JSON.stringify({ total, log }, null, 1))
  if (real) fs.writeFileSync(f, JSON.stringify(have, null, 1))
  console.log(`${real ? 'spent' : 'would spend'} ${total} chars`)
}
function ops() {
  const P = load(path.join(DIR, 'plans', 'q14.plan.json')), C = load(path.join(DIR, 'applied', 'clips.json')), out = []
  for (const m of P.moves) {
    const row = { ...m.row }
    if (m.needKnownClip) { if (!(C[m.newId] || {}).known) { console.log(`  HELD ${m.id}: no known clip`); continue } row.known_audio_id = C[m.newId].known }
    out.push({ op: 'phrase.insert', row })
    out.push({ op: 'phrase.delete', phrase_id: m.phrase_id, expect: { known_text: m.from[0], target_text: m.from[1] } })
  }
  for (const r of P.rewords) {
    const c = C[r.id] || {}
    if (r.slots.some((s) => !c[s])) { console.log(`  HELD ${r.id}: no clip for every changed slot`); continue }
    const set = { known_text: r.to[0], target_text: r.to[1] }; if (r.decomposition) set.decomposition = r.decomposition
    out.push({ op: 'phrase.update', phrase_id: r.phrase_id, set, expect: { known_text: r.from[0], target_text: r.from[1] } })
    for (const slot of r.slots) out.push({ op: 'audio.link', target: 'phrase', phrase_id: r.phrase_id, slot, audio_id: c[slot] })
  }
  return out
}
async function apply(real) {
  const o = ops(); if (!o.length) { console.log('nothing to send'); return }
  await gate()
  fs.mkdirSync(path.join(DIR, 'applied'), { recursive: true })
  const dry = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: o })
  fs.writeFileSync(path.join(DIR, 'applied', 'edit-dry.json'), JSON.stringify({ status: dry.status, ops: o, response: dry.body }, null, 1))
  console.log(`dry run: ${dry.status} ${dry.body.error || ''} ${dry.body.code || ''} (${o.length} ops)`)
  if (dry.status !== 200 || !real) return
  const ap = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: o, apply: true })
  fs.writeFileSync(path.join(DIR, 'applied', `edit-applied-${ap.body.event_id || 'failed'}.json`), JSON.stringify({ status: ap.status, ops: o, response: ap.body }, null, 1))
  console.log(`APPLIED ${ap.status} event ${ap.body.event_id} ${ap.body.error || ''}`)
}
function readback(liveFile) {
  const api = load(liveFile), ix = index(api), P = load(path.join(DIR, 'plans', 'q14.plan.json')), C = load(path.join(DIR, 'applied', 'clips.json'))
  const out = { at: new Date().toISOString(), live: liveFile, rows: [], silent: [], wrong: [] }
  const chk = (id, known, target, want, action, from) => {
    const x = ix.P.get(id); if (!x) { out.wrong.push(`${id} not served`); return }
    const p = x.p, served = { known: p.known_audio_id, target1: p.target1_audio_id, target2: p.target2_audio_id }
    if (p.known_text !== known || p.target_text !== target) out.wrong.push(`${id} text "${p.known_text} | ${p.target_text}"`)
    for (const k of Object.keys(served)) { if (!served[k]) out.silent.push(`${id} ${k}`); else if (want[k] && served[k] !== want[k]) out.wrong.push(`${id} ${k} serves ${served[k]}, planned ${want[k]}`) }
    out.rows.push({ id, action, lego: x.l.lego_id, from, known: p.known_text, target: p.target_text, served })
  }
  for (const m of P.moves) { chk(m.newId, m.known, m.from[1], { ...m.clips, ...(m.needKnownClip ? { known: (C[m.newId] || {}).known } : {}) }, 'moved', `${m.id}: ${m.from.join(' | ')}`); if (ix.P.get(m.id)) out.wrong.push(`old row ${m.id} still served`) }
  for (const r of P.rewords) { const c = C[r.id] || {}; const want = { ...r.old }; for (const s of r.slots) want[s] = c[s]; chk(r.id, r.to[0], r.to[1], want, r.slots.includes('target1') ? 'reworded Italian' : 'fixed Japanese', r.from.join(' | ')) }
  fs.mkdirSync(path.join(DIR, 'readback'), { recursive: true })
  fs.writeFileSync(path.join(DIR, 'readback', 'q14.json'), JSON.stringify(out, null, 1))
  console.log(`readback: ${out.rows.length} rows, ${out.silent.length} silent, ${out.wrong.length} wrong`, out.silent, out.wrong)
}

// listening page: every NEW clip of this job, fetched from the audio bucket, published through clip-page.cjs
async function listen() {
  const os = require('os'), { execFileSync } = require('child_process')
  const P = load(path.join(DIR, 'plans', 'q14.plan.json')), C = load(path.join(DIR, 'applied', 'clips.json'))
  const tmp = path.join(process.env.CS_SCRATCH || os.tmpdir(), 'q14-listen'); fs.mkdirSync(tmp, { recursive: true })
  const clips = []
  for (const x of renderList(P)) {
    const c = C[x.key] || {}, key = c[x.slot + '_s3']; if (!key) continue
    const f = path.join(tmp, `${x.key}-${x.slot}.mp3`)
    if (!fs.existsSync(f)) { const res = await fetch(`https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/${key}`); if (!res.ok) { console.log(`listen: ${key} HTTP ${res.status}`); continue } fs.writeFileSync(f, Buffer.from(await res.arrayBuffer())) }
    clips.push({ label: `${x.key} ${x.slot} — ${x.text} (${c[x.slot]})`, file: f })
  }
  const spec = path.join(tmp, 'spec.json')
  fs.writeFileSync(spec, JSON.stringify({ title: 'ita_for_jpn Q14 (cs #947): new clips — UNHEARD', intro: 'Every clip this job made: the Japanese prompts that changed and the reworded Italian. Each is now served on its row (clip id in brackets). Nobody has listened to them yet.', clips }))
  console.log(execFileSync('node', [path.join(os.homedir(), 'command-surface/tools/clip-page.cjs'), spec], { encoding: 'utf8' }))
}
// results table (markdown) for publishing
function table(liveFile) {
  const P = load(path.join(DIR, 'plans', 'q14.plan.json')), R = load(path.join(DIR, 'readback', 'q14.json')), C = load(path.join(DIR, 'applied', 'clips.json'))
  const ch = (k) => Object.entries(C[k] || {}).filter(([a]) => a.endsWith('_chars')).reduce((t, [, v]) => t + v, 0)
  const L = ['| row | action | before | after | chars |', '|---|---|---|---|---|']
  for (const m of P.moves) L.push(`| ${m.id} → ${m.newId} | moved to S0200L02 (vogliono)${m.needKnownClip ? ' + Japanese fixed' : ''} | ${m.from.join(' / ')} | ${m.known} / ${m.from[1]} | ${ch(m.newId)} |`)
  for (const r of P.rewords) L.push(`| ${r.id} | ${r.slots.includes('target1') ? (r.slots.includes('known') ? 'reworded (both sides)' : 'Italian fixed') : 'Japanese fixed'} | ${r.from.join(' / ')} | ${r.to.join(' / ')} | ${ch(r.id)} |`)
  for (const u of P.unchanged) L.push(`| ${u.id} | no change — qualcuno already taught (component of S0005L03, K29) | ${u.live.replace(' | ', ' / ')} | unchanged | 0 |`)
  process.stdout.write(L.join('\n') + `\n\nRead back live ${R.at}: ${R.rows.length} changed rows served, ${R.silent.length} silent slots, ${R.wrong.length} wrong.\n`)
}

const [cmd, a1] = process.argv.slice(2)
const run = { plan: () => plan(a1), clips: () => clips(a1 === '--real'), apply: () => apply(a1 === '--apply'), readback: () => readback(a1), listen: () => listen(), table: () => table() }[cmd]
if (!run) { console.error('usage: q14.cjs plan <live.json> | clips [--real] | apply [--apply] | readback <live.json>'); process.exit(64) }
Promise.resolve(run()).catch((e) => { console.error(e.stack || e.message); process.exit(1) })
