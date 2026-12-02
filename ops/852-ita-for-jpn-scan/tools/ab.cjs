#!/usr/bin/env node
'use strict'
// cs #852 — ita_for_jpn scan families A and B (Kai YES 2 Dec 2026 11:53Z, "the same way as in Italian for English").
// Scan table d/9553f6ee: row 2 (= family A) and row 5 (= family B).
//
//  A  seed-sentence row parked under an EARLIER LEGO of its seed (cs717 item 12 put every added seed sentence under
//     L01), so it uses words a later LEGO of the seed teaches (P1/K29). Canon P26: it belongs under the seed's LAST new
//     LEGO. → phrase.insert under that LEGO (same texts, same clips, next free U label) + phrase.delete of the old row.
//     Plus the three "abbia" rows of S0047L01 (abbia is never taught; at L01 no subjunctive is taught yet), reworded
//     into words taught by S0047L01 (ABBIA below) — new clips through POST /api/audio/render, linked in the same
//     transaction as the text change so no slot is ever silent.
//  B  seed sentence in no played basket (P26). → phrase.insert as a USE row under the seed's last new LEGO it contains,
//     then audio.link of the SEED'S OWN three clips (the checked door: refused unless the clip speaks the row's words).
//
// Every row is decided against a FRESH live read (GET :3470/api/production/ita_for_jpn/seeds). Drift = HELD, never forced.
// S0260L01 is never touched (held for a text fix). S0257L01 is listed only. "dove" rows are scan row 1, not this job.
//
//   ab.cjs plan <live seeds.json>            → ops/852-ita-for-jpn-scan/plans/ab.plan.json (ops per family + holds)
//   ab.cjs clips <live seeds.json> [--real]  → abbia clips: gender rows first, then render dry run (or real)
//   ab.cjs apply <A|B|abbia> [--apply]       → edit-batch dry run (or apply); answer + undo name → applied/
//   ab.cjs readback <live seeds.json>        → readback/ab.json: every touched row live, its served clips
const fs = require('fs'), path = require('path')
const DIR = path.resolve(__dirname, '..'), ROOT = path.resolve(DIR, '../..')
const COURSE = 'ita_for_jpn', AGENT = 'kai-852-ita-for-jpn-scan', POPTY = 'http://localhost:3470'
const EXCLUDED_LEGO = 'S0260L01'
const sid = (id) => String(id).split(':').pop()
const norm = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?;:"«»。、？！「」…]+/g, ' ').replace(/\s+/g, ' ').trim()
const jn = (s) => String(s || '').normalize('NFC').replace(/[\s。、？！?!.,「」…]/g, '')
const words = (s) => norm(s).split(' ').filter(Boolean)
const containsWords = (hay, needle) => { const h = {}; for (const w of words(hay)) h[w] = (h[w] || 0) + 1; for (const w of words(needle)) { if (!h[w]) return false; h[w]-- } return true }
const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const SCAN = path.join(require('os').homedir(), 'ssi-evidence/ssi-dashboard-v7/ops/nightly-course-scan/ssi_copy_20261130t033000z_b/ita_for_jpn.hits.json')

// Family B candidates, as the scan table lists them (row 5), each re-verified live below.
const B_SEEDS = [9, 31, 43, 72, 107, 110, 122, 125, 165, 183, 191, 206, 215, 216, 243, 248, 250, 261, 272, 278, 279, 286, 288, 294, 296]
// Seeds whose Japanese is not a usable prompt as it stands (a seed-text fix, not this job's to make).
const B_BAD_KNOWN = { 286: 'the seed\'s Japanese reads "Italianを話すのが好きな人。" — an English word inside the Japanese prompt; seed text fix first' }

// The three abbia rows of S0047L01 "penso che | 〜と思う". At L01 only these clause forms are taught: che tu parli
// (S0015L02), debba (S0025L03 "prima che io debba andare"), succederà (S0012L02 "cosa succederà") — K29: a word taught
// inside a chunk may be used bare in its exact form. Japanese: plain polite (〜と思います), as the basket already is.
const ABBIA = {
  'S0047L01B02': { from: ['〜が必要だと思います', 'penso che abbia bisogno di'], to: ['あなたは上手に話すと思います', 'penso che tu parli bene'] },
  'S0047L01U01': { from: ['上達する必要があると思います。', "penso che abbia bisogno di migliorare l'italiano"], to: ['明日何かが起こると思います。', 'penso che domani succederà qualcosa'] },
  'S0047L01U02': { from: ['すべてを分かる必要はないと思います。', 'non penso che abbia bisogno di sapere tutto'], to: ['あなたがすべてを分からなければならないとは思いません。', 'non penso che tu debba sapere tutto'] },
}

function index(api) {
  const seeds = new Map(api.seeds.map((s) => [s.seed_number, s])), L = new Map(), P = new Map(), all = []
  for (const s of api.seeds) for (const l of s.legos || []) { L.set(l.lego_id, l); for (const p of l.basket_phrases || []) { P.set(sid(p.id), { p, l, s }); if (p.phrase_role !== 'component') all.push({ p, l, s }) } }
  return { seeds, L, P, all }
}
const newLegos = (s) => (s.legos || []).filter((l) => l.is_new).sort((a, b) => a.lego_index - b.lego_index)
function nextLabel(lego, kind, taken) {
  const key = `${lego.lego_id}${kind}`
  const used = (lego.basket_phrases || []).map((q) => sid(q.id)).filter((x) => x.startsWith(key)).map((x) => Number(x.slice(9)))
  let n = Math.max(0, ...used, ...(taken.get(key) || [])) + 1
  taken.set(key, [...(taken.get(key) || []), n])
  return `${key}${String(n).padStart(2, '0')}`
}
function decomp(api, text, lego) {
  try {
    const dz = require(path.join(ROOT, 'services/phrase-decomposer.cjs'))
    const vocab = []; for (const s of api.seeds) if (s.seed_number <= lego.seed_number) for (const l of s.legos || []) vocab.push({ lego_id: l.lego_id, target_text: l.target_text, known_text: l.known_text, seed_number: l.seed_number })
    const d = dz.decomposeAnchored(text, vocab, { lego_id: lego.lego_id, target_text: lego.target_text, known_text: lego.known_text }, COURSE)
    return d && d.kind !== 'error' && d.blocks ? d.blocks : null
  } catch { return null }
}
// a row in the destination basket that would make this one a duplicate or a ZUT clash
function basketClash(lego, known, target, exceptId) {
  for (const q of lego.basket_phrases || []) {
    if (q.phrase_role === 'component' || sid(q.id) === exceptId) continue
    const sk = jn(q.known_text) === jn(known), st = norm(q.target_text) === norm(target)
    if (sk && st) return { kind: 'duplicate', id: sid(q.id) }
    if (sk || st) return { kind: 'ZUT', id: sid(q.id), text: `${q.known_text} | ${q.target_text}` }
  }
  return null
}
// course-wide: the same Japanese over a different Italian, or the same Italian over a different Japanese
function courseClash(all, known, target, exceptId) {
  for (const x of all) {
    if (sid(x.p.id) === exceptId) continue
    const sk = jn(x.p.known_text) === jn(known), st = norm(x.p.target_text) === norm(target)
    if (sk !== st) return { id: sid(x.p.id), text: `${x.p.known_text} | ${x.p.target_text}`, side: sk ? 'same Japanese, other Italian' : 'same Italian, other Japanese' }
  }
  return null
}

function plan(liveFile) {
  const api = load(liveFile), { seeds, L, P, all } = index(api)
  const H = load(SCAN).hits
  const out = { course: COURSE, job: '#852', at: new Date().toISOString(), live: liveFile, A: { ops: [], notes: [] }, B: { ops: [], notes: [] }, abbia: { rows: [] }, held: [], listed: [] }
  const taken = new Map()
  // ── A: the seed-sentence rows the scan flagged as using a later LEGO's words ──
  for (const h of H.untaught_target) {
    const id = h.id, x = P.get(id)
    if (!x) { if (!/dove@/.test(JSON.stringify(h.words))) out.held.push({ fam: 'A', id, why: 'row no longer served live' }); continue }
    const { p, l, s } = x
    const isSeed = norm(p.target_text) === norm(s.target_text) && jn(p.known_text) === jn(s.known_text)
    if (!isSeed) continue // not a parked seed sentence (abbia handled below; dove = scan row 1; the rest listed at the end)
    if (/dove@never/.test(JSON.stringify(h.words))) continue
    if (l.lego_id === EXCLUDED_LEGO) { out.held.push({ fam: 'A', id, why: 'S0260L01 excluded' }); continue }
    const news = newLegos(s), dest = news.filter((d) => containsWords(s.target_text, d.target_text)).pop()
    if (!dest) { out.held.push({ fam: 'A', id, why: 'no new LEGO of the seed is contained in the sentence' }); continue }
    if (dest.lego_index <= l.lego_index) { out.held.push({ fam: 'A', id, why: `already under/after the last containing new LEGO ${dest.lego_id}` }); continue }
    if (norm(p.target_text) !== norm(h.target) || jn(p.known_text) !== jn(h.known)) { out.held.push({ fam: 'A', id, why: `drifted since the scan: live "${p.known_text} | ${p.target_text}"` }); continue }
    const clash = basketClash(dest, p.known_text, p.target_text, id)
    if (clash && clash.kind === 'duplicate') {
      // the sentence is already under the right LEGO: the parked row is a duplicate → delete it (nothing is lost)
      out.A.ops.push({ op: 'phrase.delete', phrase_id: p.id, expect: { known_text: p.known_text, target_text: p.target_text } })
      out.A.notes.push({ id, action: 'deleted duplicate', of: clash.id, known: p.known_text, target: p.target_text }); continue
    }
    // Same Italian, a variant Japanese prompt, already under the destination LEGO (20 of the 30, 2 Dec): moving the seed
    // row in beside it would drill one Italian sentence twice in one basket. The seed row carries the seed's approved
    // Japanese (P26 asks for the exact seed sentence), so it moves in and the variant twin is retired (deleted; its
    // clips stay in the library; the undo puts it back). Same Japanese over a DIFFERENT Italian is a real ZUT → held.
    let retire = null
    if (clash) {
      const q = (dest.basket_phrases || []).find((r) => sid(r.id) === clash.id)
      if (q && norm(q.target_text) === norm(p.target_text) && jn(q.known_text) !== jn(p.known_text)) retire = q
      else { out.held.push({ fam: 'A', id, why: `ZUT clash in ${dest.lego_id}: ${clash.id} "${clash.text}"` }); continue }
      const others = (dest.basket_phrases || []).filter((r) => r !== retire && r.phrase_role !== 'component' && sid(r.id) !== id && (norm(r.target_text) === norm(p.target_text) || jn(r.known_text) === jn(p.known_text)))
      if (others.length) { out.held.push({ fam: 'A', id, why: `more than one twin in ${dest.lego_id}: ${others.map((r) => sid(r.id)).join(', ')}` }); continue }
    }
    const empty = ['known_audio_id', 'target1_audio_id', 'target2_audio_id'].filter((sl) => !p[sl])
    if (empty.length) { out.held.push({ fam: 'A', id, why: `${empty.join(', ')} empty — a move would carry a silent slot` }); continue }
    const newId = nextLabel(dest, 'U', taken)
    const pos = Math.max(0, ...(dest.basket_phrases || []).map((q) => q.position || 0)) + 1 + (taken.get(`pos${dest.lego_id}`) || 0)
    taken.set(`pos${dest.lego_id}`, (taken.get(`pos${dest.lego_id}`) || 0) + 1)
    const row = { id: `${COURSE}:${newId}`, course_code: COURSE, seed_number: dest.seed_number, lego_index: dest.lego_index, phrase_role: 'use',
      known_text: p.known_text, target_text: p.target_text, position: pos, introduce: p.introduce, status: p.status, word_count: p.word_count, lego_count: p.lego_count,
      metadata: { ...(p.metadata || {}), canon: 'P26', moved_by: 'cs852-family-A', moved_from: id },
      known_audio_id: p.known_audio_id, target1_audio_id: p.target1_audio_id, target2_audio_id: p.target2_audio_id }
    const dc = decomp(api, p.target_text, dest); if (dc) row.decomposition = dc
    out.A.ops.push({ op: 'phrase.insert', row })
    out.A.ops.push({ op: 'phrase.delete', phrase_id: p.id, expect: { known_text: p.known_text, target_text: p.target_text, lego_index: p.lego_index } })
    if (retire) out.A.ops.push({ op: 'phrase.delete', phrase_id: retire.id, expect: { known_text: retire.known_text, target_text: retire.target_text } })
    out.A.notes.push({ id, action: 'moved', newId, to: dest.lego_id, known: p.known_text, target: p.target_text, clips: { known: p.known_audio_id, target1: p.target1_audio_id, target2: p.target2_audio_id },
      retired: retire ? { id: sid(retire.id), role: retire.phrase_role, known: retire.known_text, target: retire.target_text } : null })
  }
  // ── abbia: planned here, clips come from `clips` ──
  for (const [id, r] of Object.entries(ABBIA)) {
    const x = P.get(id)
    if (!x) { out.held.push({ fam: 'abbia', id, why: 'row not served live' }); continue }
    if (x.p.known_text !== r.from[0] || x.p.target_text !== r.from[1]) { out.held.push({ fam: 'abbia', id, why: `drifted: live "${x.p.known_text} | ${x.p.target_text}"` }); continue }
    const c = courseClash(all, r.to[0], r.to[1], id) || basketClash(x.l, r.to[0], r.to[1], id)
    if (c) { out.held.push({ fam: 'abbia', id, why: `new text clashes: ${JSON.stringify(c)}` }); continue }
    out.abbia.rows.push({ id, phrase_id: x.p.id, lego: x.l.lego_id, from: r.from, to: r.to, decomposition: decomp(api, r.to[1], x.l) })
  }
  // ── B: seed sentence in no played basket ──
  for (const n of B_SEEDS) {
    const s = seeds.get(n)
    if (!s) { out.held.push({ fam: 'B', seed: n, why: 'seed not served' }); continue }
    const played = all.filter((x) => x.l.is_new && norm(x.p.target_text) === norm(s.target_text) && jn(x.p.known_text) === jn(s.known_text))
    if (played.length) { out.listed.push({ fam: 'B', seed: n, why: `already played: ${sid(played[0].p.id)} (scanner false positive)` }); continue }
    if (B_BAD_KNOWN[n]) { out.held.push({ fam: 'B', seed: n, why: B_BAD_KNOWN[n] }); continue }
    const news = newLegos(s), dest = news.filter((d) => containsWords(s.target_text, d.target_text)).pop()
    if (!news.length) { out.held.push({ fam: 'B', seed: n, why: 'the seed has no new LEGO' }); continue }
    if (!dest) { out.held.push({ fam: 'B', seed: n, why: 'no new LEGO of the seed is contained in its sentence' }); continue }
    if (dest.lego_id === EXCLUDED_LEGO) { out.held.push({ fam: 'B', seed: n, why: 'S0260L01 excluded' }); continue }
    const cc = courseClash(all, s.known_text, s.target_text, null)
    if (cc) { out.held.push({ fam: 'B', seed: n, why: `ZUT: ${cc.side} — ${cc.id} "${cc.text}"; adding the seed would give one prompt two answers (the #458 trap)` }); continue }
    const miss = ['known_audio_id', 'target1_audio_id', 'target2_audio_id'].filter((k) => !s[k])
    if (miss.length) { out.held.push({ fam: 'B', seed: n, why: `the seed has no clip on ${miss.join(', ')}` }); continue }
    const ref = (dest.basket_phrases || []).find((q) => q.phrase_role === 'use') || {}
    const newId = nextLabel(dest, 'U', taken)
    const pos = Math.max(0, ...(dest.basket_phrases || []).map((q) => q.position || 0)) + 1
    const row = { id: `${COURSE}:${newId}`, course_code: COURSE, seed_number: dest.seed_number, lego_index: dest.lego_index, phrase_role: 'use',
      known_text: s.known_text, target_text: s.target_text, position: pos, introduce: ref.introduce ?? true, status: ref.status || 'draft',
      word_count: s.target_text.length, // the course's convention (cs717 seed rows, #460): character length of the target
      metadata: { canon: 'P26', format: 'build_use', pipeline: 'cs852-family-B-seed-sentence', seed_sentence_of: n } }
    const dc = decomp(api, s.target_text, dest); if (dc) row.decomposition = dc
    row.lego_count = dc ? Math.max(1, dc.filter((b) => b.legoId).length) : 1
    out.B.ops.push({ op: 'phrase.insert', row })
    for (const [slot, col] of [['known', 'known_audio_id'], ['target1', 'target1_audio_id'], ['target2', 'target2_audio_id']])
      out.B.ops.push({ op: 'audio.link', target: 'phrase', phrase_id: row.id, slot, audio_id: s[col] })
    out.B.notes.push({ seed: n, newId, to: dest.lego_id, known: s.known_text, target: s.target_text, clips: { known: s.known_audio_id, target1: s.target1_audio_id, target2: s.target2_audio_id } })
  }
  // S0257L01: listed only (the seed's sentence plays only under a not-new LEGO — dark, P25)
  const s257 = seeds.get(257)
  if (s257) out.listed.push({ fam: 'B', seed: 257, why: `S0257L01 "${(L.get('S0257L01') || {}).target_text}" is not new, so its basket (with the seed sentence "${s257.target_text}") is never played (P25). Listed only, per Kai's ruling.` })
  // the rest of scan row 2 that this job does not fix (named so they are not lost)
  for (const h of H.untaught_target) {
    const x = P.get(h.id); if (!x || /dove@never/.test(JSON.stringify(h.words)) || ABBIA[h.id]) continue
    if (out.A.notes.some((a) => a.id === h.id) || out.held.some((a) => a.id === h.id)) continue
    out.listed.push({ fam: 'A-rest', id: h.id, why: `not a parked seed sentence; uses ${h.words.join(', ')} — outside Kai's row-2 fix (move + abbia)`, text: `${x.p.known_text} | ${x.p.target_text}` })
  }
  fs.mkdirSync(path.join(DIR, 'plans'), { recursive: true })
  fs.writeFileSync(path.join(DIR, 'plans', 'ab.plan.json'), JSON.stringify(out, null, 1))
  console.log(`plan: A ${out.A.notes.length} rows (${out.A.ops.length} ops), abbia ${out.abbia.rows.length}, B ${out.B.notes.length} seeds (${out.B.ops.length} ops), held ${out.held.length}, listed ${out.listed.length}`)
  for (const h of out.held) console.log('  HELD', h.fam, h.id || h.seed, h.why)
  for (const h of out.listed) console.log('  LIST', h.fam, h.id || h.seed, h.why)
}

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body), signal: AbortSignal.timeout(600000) })
  return { status: r.status, body: await r.json().catch(() => ({})) }
}
async function gate() {
  const h = await fetch(`${POPTY}/health`).then((r) => r.json()).catch(() => null)
  const lvl = h && h.dbLoadGate && (h.dbLoadGate.level || h.dbLoadGate.status)
  console.log(`load gate: ${JSON.stringify(h && h.dbLoadGate)}`)
  if (!h || lvl === 'red') throw new Error('Popty load gate is red (or Popty not answering): not writing now')
}

// abbia clips: gender rows first (no variant → spoken as written; #460's lesson), then the one audio route
async function clips(real) {
  const P = load(path.join(DIR, 'plans', 'ab.plan.json')), f = path.join(DIR, 'applied', 'abbia-clips.json')
  const have = fs.existsSync(f) ? load(f) : {}
  fs.mkdirSync(path.dirname(f), { recursive: true })
  const gops = []
  for (const r of P.abbia.rows) {
    const g = await fetch(`${POPTY}/api/production/${COURSE}/gender-expansions?text=${encodeURIComponent(r.to[1])}`, { headers: { 'x-agent-id': AGENT } }).then((x) => x.json())
    const row = (g.rows || [])[0]
    if (!row) gops.push({ op: 'gender.insert', row: { course_code: COURSE, original_text: r.to[1], language: 'ita', expanded_f: null, expanded_m: null, text_side: 'target', processed_at: new Date().toISOString() } })
    else if (row.expanded_f || row.expanded_m) gops.push({ op: 'gender.update', id: row.id, set: { expanded_f: null, expanded_m: null } })
  }
  if (gops.length) {
    const gd = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: gops, apply: !!real })
    console.log(`gender rows: ${gops.length} ops, ${real ? 'APPLIED' : 'dry run'} ${gd.status} ${gd.body.event_id || ''} ${gd.body.error || ''}`)
    if (real) fs.writeFileSync(path.join(DIR, 'applied', 'abbia-gender.json'), JSON.stringify({ ops: gops, response: gd.body }, null, 1))
    if (gd.status !== 200) return
  }
  let total = 0
  for (const r of P.abbia.rows) for (const [slot, text] of [['known', r.to[0]], ['target1', r.to[1]], ['target2', r.to[1]]]) {
    if (have[r.id] && have[r.id][slot]) continue
    const res = await post(`${POPTY}/api/audio/render`, { courseCode: COURSE, role: slot, text, purpose: `cs #852 ita_for_jpn row 2: reword abbia row ${r.id} (Kai YES 2 Dec 11:53Z)`, dryRun: !real })
    const b = res.body; total += Number(real ? b.charsSpent : b.wouldSpendChars) || 0
    console.log(`  ${r.id} ${slot} ${res.status} ${b.ok ? b.source : b.code} ${real ? b.charsSpent : b.wouldSpendChars}c ${b.audioId || ''} ${b.renderText && b.renderText !== text ? 'SPOKEN DIFFERS: ' + b.renderText : ''} ${b.error || ''}`)
    if (!b.ok) { console.log('  REFUSED — the refusal is the answer; stopping'); break }
    if (real && b.audioId && !(slot !== 'known' && b.renderText && b.renderText !== text)) { have[r.id] = have[r.id] || {}; have[r.id][slot] = b.audioId; have[r.id][slot + '_s3'] = b.s3Key; have[r.id][slot + '_chars'] = b.charsSpent || 0; have[r.id][slot + '_source'] = b.source }
  }
  if (real) fs.writeFileSync(f, JSON.stringify(have, null, 1))
  console.log(`${real ? 'spent' : 'would spend'} ${total} chars`)
}

function abbiaOps() {
  const P = load(path.join(DIR, 'plans', 'ab.plan.json')), C = load(path.join(DIR, 'applied', 'abbia-clips.json')), ops = []
  for (const r of P.abbia.rows) {
    const c = C[r.id] || {}
    if (!c.known || !c.target1 || !c.target2) { console.log(`  HELD ${r.id}: no clip for every slot`); continue }
    const set = { known_text: r.to[0], target_text: r.to[1] }; if (r.decomposition) set.decomposition = r.decomposition
    ops.push({ op: 'phrase.update', phrase_id: r.phrase_id, set, expect: { known_text: r.from[0], target_text: r.from[1] } })
    for (const slot of ['known', 'target1', 'target2']) ops.push({ op: 'audio.link', target: 'phrase', phrase_id: r.phrase_id, slot, audio_id: c[slot] })
  }
  return ops
}

async function apply(fam, real) {
  const P = load(path.join(DIR, 'plans', 'ab.plan.json'))
  const ops = fam === 'abbia' ? abbiaOps() : P[fam].ops
  if (!ops.length) { console.log('nothing to send'); return }
  await gate()
  const dry = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops })
  console.log(`${fam} dry run: ${dry.status} ${dry.body.error || ''} ${dry.body.code || ''} (${ops.length} ops)`)
  if (dry.status !== 200) { fs.mkdirSync(path.join(DIR, 'applied'), { recursive: true }); fs.writeFileSync(path.join(DIR, 'applied', `${fam}-dryrun-refused.json`), JSON.stringify(dry.body, null, 1)); return }
  if (!real) return
  const ap = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops, apply: true })
  fs.mkdirSync(path.join(DIR, 'applied'), { recursive: true })
  fs.writeFileSync(path.join(DIR, 'applied', `${fam}-applied-${ap.body.event_id || 'failed'}.json`), JSON.stringify({ status: ap.status, ops, response: ap.body }, null, 1))
  console.log(`${fam} APPLIED ${ap.status} event ${ap.body.event_id} undo ${ap.body.undo_file || '-'} ${ap.body.error || ''}`)
}

function readback(liveFile) {
  const api = load(liveFile), { P } = index(api), plan = load(path.join(DIR, 'plans', 'ab.plan.json'))
  const C = fs.existsSync(path.join(DIR, 'applied', 'abbia-clips.json')) ? load(path.join(DIR, 'applied', 'abbia-clips.json')) : {}
  const out = { at: new Date().toISOString(), live: liveFile, rows: [], silent: [], wrong: [] }
  const chk = (id, known, target, want, fam) => {
    const x = P.get(id); if (!x) { out.wrong.push(`${fam} ${id} not served`); return }
    const p = x.p, served = { known: p.known_audio_id, target1: p.target1_audio_id, target2: p.target2_audio_id }
    if (p.known_text !== known || p.target_text !== target) out.wrong.push(`${fam} ${id} text "${p.known_text} | ${p.target_text}"`)
    for (const k of Object.keys(served)) { if (!served[k]) out.silent.push(`${fam} ${id} ${k}`); else if (want && want[k] && served[k] !== want[k]) out.wrong.push(`${fam} ${id} ${k} serves ${served[k]}, planned ${want[k]}`) }
    if (!x.l.is_new) out.wrong.push(`${fam} ${id} under a not-new LEGO`)
    out.rows.push({ fam, id, lego_new: x.l.is_new, known: p.known_text, target: p.target_text, served })
  }
  for (const a of plan.A.notes) { if (a.action === 'moved') { chk(a.newId, a.known, a.target, a.clips, 'A'); if (P.get(a.id)) out.wrong.push(`A old row ${a.id} still served`) } }
  for (const r of plan.abbia.rows) chk(r.id, r.to[0], r.to[1], C[r.id], 'abbia')
  for (const b of plan.B.notes) chk(b.newId, b.known, b.target, b.clips, 'B')
  fs.mkdirSync(path.join(DIR, 'readback'), { recursive: true })
  fs.writeFileSync(path.join(DIR, 'readback', 'ab.json'), JSON.stringify(out, null, 1))
  console.log(`readback: ${out.rows.length} rows, ${out.silent.length} silent, ${out.wrong.length} wrong`, out.silent, out.wrong)
}

const [cmd, a1, a2] = process.argv.slice(2)
const run = { plan: () => plan(a1), clips: () => clips(a1 === '--real' || a2 === '--real'), apply: () => apply(a1, a2 === '--apply'), readback: () => readback(a1) }[cmd]
if (!run) { console.error('usage: ab.cjs plan <live.json> | clips [--real] | apply <A|B|abbia> [--apply] | readback <live.json>'); process.exit(64) }
Promise.resolve(run()).catch((e) => { console.error(e.stack || e.message); process.exit(1) })
