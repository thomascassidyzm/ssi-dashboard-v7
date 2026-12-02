#!/usr/bin/env node
'use strict'
// cs #399: fold the workers' hand retranslation (plan/*.tsv) onto the course snapshot, check it, and
// write the changeset the night applier pushes through Popty's edit door. NO DB ACCESS: the "current"
// side is the saved Popty API answer (GET /api/production/hye_for_eng/seeds?status=all), and every op
// carries expect = that answer, so a row that drifted since is set aside by the applier, never overwritten.
//
//   node fold.cjs <seeds.json> [--out <dir>]      -> <out>/fold-report.json, <out>/change-rows.jsonl,
//                                                    changesets/hye-399-text.changeset.jsonl
// Checks (each is a reason to fix the plan, not to skip it):
//   seed tiling      every LEGO listed under a seed appears in the seed's new target (case/punct folded)
//   LEGO ZUT         one known LEGO text -> one target across the course
//   phrase tiles     every tile's LEGO (new) target appears in the phrase's new target
//   residual forms   census forms (census-forms.tsv) still present as whole words in a new target
// Op order: phrases, then LEGOs (lego.update refreshes tiles of phrases naming the LEGO, so the phrase
// text must already hold the new LEGO text), then seeds. target_text_roman is re-derived (roman.cjs).
const fs = require('fs')
const path = require('path')
const { roman } = require('./roman.cjs')
const HERE = __dirname
const args = process.argv.slice(2)
const seedsFile = args[0]
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : path.join(HERE, 'fold')
const cs = require(path.join(HERE, '../../services/shared/changeset.cjs'))

const norm = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/[։՞՜՛՝,.!?«»"“”:;()]/g, ' ').replace(/\s+/g, ' ').trim()
// Substring, not whole-word: Armenian suffixes the article and case onto the LEGO (ընկեր inside ընկերոջը, չէ inside չէի),
// which is how the course's own LEGOs already tile; the validator's tiling check is a containment check too.
const contains = (hay, needle) => { const n = norm(needle); return !n || norm(hay).includes(n) }

// --- current state from the API snapshot
const seeds = JSON.parse(fs.readFileSync(seedsFile, 'utf8')).seeds.filter((s) => s.target_text)
const cur = { seed: new Map(), lego: new Map(), phrase: new Map() }
for (const s of seeds) {
  cur.seed.set(s.seed_id, { level: 'seed', id: s.seed_id, seed: s.seed_number, known: s.known_text, target: s.target_text, roman: s.target_text_roman,
    legos: s.legos.map((l) => l.lego_id), row: s })
  for (const l of s.legos) {
    cur.lego.set(l.lego_id, { level: 'lego', id: l.lego_id, seed: s.seed_number, known: l.known_text, target: l.target_text, roman: l.target_text_roman,
      components: l.components, type: l.type, row: l })
    for (const p of l.basket_phrases || []) {
      cur.phrase.set(p.id, { level: 'phrase', id: p.id, seed: s.seed_number, lego: l.lego_id, role: p.phrase_role, known: p.known_text, target: p.target_text,
        roman: p.target_text_roman, tiles: (p.decomposition || []).map((t) => t.legoId).filter(Boolean), row: p })
    }
  }
}
const levelOf = (id) => id.includes(':') ? 'phrase' : /L\d+$/.test(id) ? 'lego' : 'seed'

// --- the plan
const plan = new Map(); const comps = new Map(); const bad = []
const planDir = path.join(HERE, 'plan')
for (const f of fs.existsSync(planDir) ? fs.readdirSync(planDir).filter((f) => f.endsWith('.tsv')).sort() : []) {
  for (const [i, line] of fs.readFileSync(path.join(planDir, f), 'utf8').split('\n').entries()) {
    if (!line.trim() || line.startsWith('#') || /^id\t/.test(line)) continue
    const [id, text, cls, conf, source, note] = line.split('\t').map((x) => (x ?? '').trim())
    const at = `${f}:${i + 1}`
    if (id.endsWith('#comps')) { comps.set(id.slice(0, -6), { text, cls, conf, source, note, at }); continue }
    const level = levelOf(id)
    if (!cur[level].has(id)) { bad.push({ at, id, why: 'unknown id' }); continue }
    if (!text) { bad.push({ at, id, why: 'empty target' }); continue }
    if (plan.has(id)) bad.push({ at, id, why: `duplicate (earlier ${plan.get(id).at}); later line wins` })
    plan.set(id, { text, cls, conf, source, note, at, file: f })
  }
}
// S0024's seed row is #301·AN's to voice tonight (Kai's room amendment, 1 Dec): never touched here.
const DO_NOT_TOUCH = new Set(['S0024'])
for (const id of DO_NOT_TOUCH) if (plan.has(id)) { bad.push({ at: plan.get(id).at, id, why: 'DO_NOT_TOUCH (#301·AN voices it tonight): dropped' }); plan.delete(id) }
const nextTarget = (level, id) => (plan.get(id) || {}).text ?? cur[level].get(id)?.target

// component phrase rows follow their LEGO's #comps line (matched by known text, else by order)
const compRows = new Map()
for (const [legoId, c] of comps) {
  const l = cur.lego.get(legoId)
  if (!l) { bad.push({ at: c.at, id: legoId, why: 'comps for unknown LEGO' }); continue }
  const pairs = c.text.split(';').map((p) => { const k = p.indexOf(':'); return { known: p.slice(0, k).trim(), target: p.slice(k + 1).trim() } })
  const old = l.components || []
  if (pairs.length !== old.length) bad.push({ at: c.at, id: legoId, why: `comps count ${pairs.length} != ${old.length}` })
  const newComps = old.map((o, i) => ({ ...o, target: (pairs.find((p) => p.known === o.known) || pairs[i] || o).target }))
  compRows.set(legoId, { comps: newComps, meta: c })
  const cRows = [...cur.phrase.values()].filter((p) => p.lego === legoId && p.role === 'component')
  cRows.forEach((p, i) => {
    const m = newComps.find((o) => o.known === p.known) || newComps[i]
    if (m && m.target !== p.target && !plan.has(p.id)) plan.set(p.id, { text: m.target, cls: c.cls, conf: c.conf, source: c.source, note: 'component of ' + legoId, at: c.at, derived: true })
  })
}

// --- checks
const report = { plan_rows: plan.size, comps: comps.size, bad, seed_tiling: [], lego_zut: [], phrase_tiles: [], phrase_zut: 0, residual: [] }
for (const s of cur.seed.values()) {
  const t = nextTarget('seed', s.id)
  for (const lid of s.legos) { const lt = nextTarget('lego', lid); if (!contains(t, lt)) report.seed_tiling.push({ seed: s.id, lego: lid, seed_target: t, lego_target: lt }) }
}
const byKnown = new Map()
for (const l of cur.lego.values()) { const k = norm(l.known); if (!byKnown.has(k)) byKnown.set(k, new Map()); const m = byKnown.get(k); const t = norm(nextTarget('lego', l.id)); if (!m.has(t)) m.set(t, []); m.get(t).push(l.id) }
for (const [k, m] of byKnown) if (m.size > 1) report.lego_zut.push({ known: k, targets: Object.fromEntries(m) })
const phrKnown = new Map()
for (const p of cur.phrase.values()) {
  const t = nextTarget('phrase', p.id)
  if (p.role !== 'component') for (const lid of p.tiles) { if (!cur.lego.has(lid)) continue; const lt = nextTarget('lego', lid); if (!contains(t, lt)) report.phrase_tiles.push({ phrase: p.id, lego: lid, phrase_target: t, lego_target: lt }) }
  const k = norm(p.known); if (!phrKnown.has(k)) phrKnown.set(k, new Set()); phrKnown.get(k).add(norm(t))
}
report.phrase_zut_list = [...phrKnown].filter(([, s]) => s.size > 1).map(([k, s]) => ({ known: k, targets: [...s] }))
report.phrase_zut = report.phrase_zut_list.length
const forms = fs.readFileSync(path.join(HERE, 'census-forms.tsv'), 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'))
  .filter(([tier, form]) => form && form.length > 1 && !['ե', 'եր', 'եմ'].includes(form)) // short forms collide with real words
for (const level of ['seed', 'lego', 'phrase']) for (const r of cur[level].values()) {
  const t = ' ' + norm(nextTarget(level, r.id)) + ' '
  const hit = forms.filter(([, f]) => t.includes(' ' + norm(f) + ' ')).map(([tier, f]) => `${tier}:${f}`)
  if (hit.length) report.residual.push({ id: r.id, forms: hit })
}

// --- ops + change rows
const ops = { phrase: [], lego: [], seed: [] }; const rows = []
const opKey = { seed: 'seed_number', lego: 'lego_id', phrase: 'phrase_id' }
for (const level of ['phrase', 'lego', 'seed']) for (const r of cur[level].values()) {
  const p = plan.get(r.id); const c = level === 'lego' ? compRows.get(r.id) : null
  if (!p && !c) continue
  const set = {}; const expect = {}
  if (p && p.text !== r.target) {
    set.target_text = p.text; expect.target_text = r.target
    set.target_text_roman = roman(p.text); expect.target_text_roman = r.roman ?? null
  }
  if (c && JSON.stringify(c.comps) !== JSON.stringify(r.components)) { set.components = c.comps; expect.components = r.components ?? null }
  if (!Object.keys(set).length) continue
  ops[level].push(cs.op(`${level}.update`, { [opKey[level]]: level === 'seed' ? r.seed : r.id, set, expect }))
  const m = p || c.meta
  rows.push({ level, id: r.id, seed: r.seed, known: r.known, old: r.target, new: set.target_text ?? r.target, comps: c ? c.comps.map((x) => `${x.known}:${x.target}`).join('; ') : undefined,
    class: m.cls, conf: m.conf, source: m.source, note: m.note, derived: !!(p && p.derived),
    clips: { t1: r.row.target1_audio_id || null, t2: r.row.target2_audio_id || null, presentation: r.row.presentation_audio_id || null } })
}
fs.mkdirSync(outDir, { recursive: true })
const all = [...ops.phrase, ...ops.lego, ...ops.seed]
cs.write(path.join(HERE, 'changesets/hye-399-text.changeset.jsonl'), { course: 'hye_for_eng', job: '#399·AN', source: `Popty API answer ${path.basename(seedsFile)}`,
  why: 'Kai YES 1 Dec 17:49Z: retranslate tier-U rows and respell to reformed Eastern Armenian; roman re-derived (ops/hye-fix-399)' }, all)
fs.writeFileSync(path.join(outDir, 'change-rows.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
fs.writeFileSync(path.join(outDir, 'fold-report.json'), JSON.stringify(report, null, 1))
console.log(JSON.stringify({ ops: { phrase: ops.phrase.length, lego: ops.lego.length, seed: ops.seed.length }, bad: bad.length, seed_tiling: report.seed_tiling.length,
  lego_zut: report.lego_zut.length, phrase_tiles: report.phrase_tiles.length, phrase_zut: report.phrase_zut, residual: report.residual.length }))
