#!/usr/bin/env node
// cs #852 family C — ita_for_jpn P9 (use_frame_repeat) rewrites, the cs #455 tool (ops/455-ita-for-eng-p9) pointed at ita_for_jpn.
// Kai 2 Dec 11:53Z: "Apply those three fixes to Italian for Japanese, the same way as in Italian for English? Y".
// Differences from #455: the baskets come from a FRESH dump of the live course (tools/live2dump.cjs, after families A/B),
// not the 30 Nov copy; the known side is Japanese (DET.toks reads a Japanese prompt as one token, so the twin test is
// on the Italian); S0260L01 is never touched; DUMP=<file> overrides the dump.
// (#455's header:) Kai 1 Dec 18:43Z: REWRITE EVERY PAIR, NEVER DELETE.
// In each flagged pair one USE row is kept and the other is rewritten into a genuinely different frame, from words
// taught by that point, LEGO kept (canon P9, P1/P2/K29, P17, P16/K2 ZUT, P28, K26, K41).
//
// Reads: the 30 Nov scan dump (planning) and Popty's script-view (live pre-check, readback). Renders: tools/audio/render.cjs
// (the one audio route). Writes: tools/changeset/apply-changeset.cjs (Popty's edit door). No database code here.
//
//   p9.cjs kit <from>-<to>                 baskets of seeds from..to → kit/<from>-<to>.md (authoring sheet) + kit/legos.tsv
//   p9.cjs check <rewrites.json>           offline: apply the rewrites to the dump in memory and run the scan's own detectors
//                                          (untaught both sides, LEGO absent, ZUT, dup, P9 all-pairs) on the touched rows
//   p9.cjs plan <name>                     live pre-check of rewrites/<name>.json → plans/<name>.plan.json (drift = held)
//   p9.cjs render <name> [--dry]           three clips per row (known, target1, target2), library first → renders/<name>.jsonl
//   p9.cjs changeset <name>                one changeset per LEGO: phrase.update (expect = live) + audio.link ×3
//   p9.cjs apply <name>                    apply-changeset.cjs per LEGO file, dry run first, one writer, sequential
//   p9.cjs readback <name>                 live: every touched row's text + its three served clip ids → readback/<name>.json
'use strict'
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync, spawnSync } = require('child_process')
const DIR = path.resolve(__dirname, '..'), ROOT = path.resolve(DIR, '../..')
const DET = require(path.join(ROOT, 'tools/nightly-course-scan/detectors.cjs'))
const cs = require(path.join(ROOT, 'services/shared/changeset.cjs'))
const COURSE = 'ita_for_jpn', POPTY = 'http://localhost:3470', AGENT = 'kai-852'
const DUMP = process.env.DUMP || path.join(os.homedir(), 'ssi-evidence/ssi-dashboard-v7/ops/852-ita-for-jpn-scan/ita_for_jpn.live-after-ab.dump.json')
const EXCLUDED_LEGO = 'S0260L01' // held for a text fix (Kai) — never touched
const PURPOSE = 'cs #852 ita_for_jpn P9 one-word-swap rewrite (Kai YES 2 Dec 11:53Z)'
// Kai's word for this occasion (1 Dec 18:43Z, from his room). Sent only so a text already recorded in another course's
// voice is performed again in THIS course's cast voice (EXISTS_IN_LANGUAGE); the route stays library-first with it.
const APPROVAL = "kai:2026-12-02:cs852 ita_for_jpn P9 rewrites (Kai YES 11:53Z) - perform in the course's own cast voice"
// Rows whose gendered word IS the speaker (first person: "non sono ancora pronto", "non sono sicuro", "avermi aiutato"):
// the female target1 voice saying the feminine form is the course's own convention — the LEGOs these rows sit under
// carry expanded_f readings (S0088L01 "non sono ancora pronta", S0080L01 "sicura", S0026L04 "pronta"), as cs #460's
// SPEAKER_GENDER exception. Their target1 clip is linked though its spoken text differs from the row text.
const SPEAKER_GENDER = new Set([
  'sto cercando di sentirmi quasi pronto ad andare', 'grazie mille per avermi aiutato ieri',
  'non sono sicuro di quando lui vuole incontrarci', 'non sono sicuro di quando devo finire',
  'non sono ancora pronto, ho bisogno di più tempo', 'ma non sono ancora pronto a smettere di imparare'])
const STOP_RE = /402|DAILY_TOTAL_CAP|CAP|QUOTA|STOP|NOT_IN_CHAIN|BUDGET|LIMIT|REPEAT/i
const EVID = path.join(os.homedir(), 'ssi-evidence/ssi-dashboard-v7/ops/852-ita-for-jpn-scan')
const norm = (t) => String(t == null ? '' : t).normalize('NFC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
const readJsonl = (f) => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
const short = (id) => String(id).replace(COURSE + ':', '')
const full = (id) => id.startsWith(COURSE + ':') ? id : `${COURSE}:${id}`
const seedOf = (id) => Number(short(id).slice(1, 5))
const legoOf = (id) => short(id).slice(0, 8)
const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))

function toks(t) { return DET.toks(t) }
const diff = (x, y) => x.length === y.length ? x.filter((w, k) => w !== y[k]).length : 99
// ── baskets: every LEGO with a flagged pair, its USE rows, the edges, and a minimal set to rewrite ──
function baskets() {
  const D = load(DUMP), H = DET.run(load(DUMP)).hits.use_frame_repeat.filter((h) => h.lego !== EXCLUDED_LEGO)
  const bySeed = new Map(D.seeds.map((s) => [s.n, s]))
  const B = new Map()
  for (const h of H) { const b = B.get(h.lego) || B.set(h.lego, { lego: h.lego, edges: [] }).get(h.lego); b.edges.push([h.id, h.twin]) }
  for (const b of B.values()) {
    const s = bySeed.get(seedOf(b.lego)), l = s.legos.find((x) => x.id === b.lego)
    // the scan stops at a row's first twin; resolve the basket on ALL its one-word-twin pairs
    { const us = l.phrases.filter((p) => p.type === 'use'); b.edges = []
      for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
        const ta = toks(us[i].target), tb = toks(us[j].target), ka = toks(us[i].known), kb = toks(us[j].known)
        if (diff(ta, tb) === 1 && diff(ka, kb) <= 2) b.edges.push([short(us[i].id), short(us[j].id)]) } }
    b.seed = { n: s.n, known: s.known, target: s.target, legos: s.legos.map((x) => `${x.id} ${x.known} | ${x.target}${x.is_new ? '' : ' (not new)'}`) }
    b.l = { known: l.known, target: l.target }
    b.use = l.phrases.filter((p) => p.type === 'use').map((p) => ({ id: short(p.id), known: p.known, target: p.target }))
    b.build = l.phrases.filter((p) => p.type === 'build').map((p) => `${p.known} | ${p.target}`)
    // greedy vertex cover: rewrite the row in most flagged pairs; ties → the later row (the earlier, usually the seed-like one, stays)
    // P26: a row that IS the seed sentence stays (the seed must sit in a played basket, with the seed's clips)
    const isSeed = (id) => { const u = b.use.find((x) => x.id === id); return !!u && norm(u.known).toLowerCase() === norm(s.known).toLowerCase() && norm(u.target).toLowerCase() === norm(s.target).toLowerCase() }
    b.seedRows = b.use.filter((u) => isSeed(u.id)).map((u) => u.id)
    const left = b.edges.map((e) => e.slice()), pick = []
    while (left.length) {
      const deg = new Map(); for (const [a, c] of left) for (const x of [a, c]) if (!isSeed(x)) deg.set(x, (deg.get(x) || 0) + 1)
      if (!deg.size) { b.unresolvable = left.slice(); break }
      const best = [...deg].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? 1 : -1))[0][0]
      pick.push(best); for (let i = left.length - 1; i >= 0; i--) if (left[i].includes(best)) left.splice(i, 1)
    }
    b.rewrite = pick.sort()
  }
  return [...B.values()].sort((a, c) => (a.lego < c.lego ? -1 : 1))
}

function kit(range) {
  const [from, to] = range.split('-').map(Number)
  const bs = baskets().filter((b) => b.seed.n >= from && b.seed.n <= to)
  fs.mkdirSync(path.join(DIR, 'c', 'kit'), { recursive: true })
  const L = []
  for (const b of bs) {
    L.push(`## ${b.lego} — seed ${b.seed.n}: ${b.seed.known} | ${b.seed.target}`, `LEGO: **${b.l.known} | ${b.l.target}**`, `seed LEGOs: ${b.seed.legos.join(' · ')}`)
    L.push(`BUILD: ${b.build.join(' · ')}`, 'USE:')
    for (const u of b.use) L.push(`- ${b.rewrite.includes(u.id) ? '**REWRITE** ' : b.seedRows.includes(u.id) ? '(SEED ROW, keep) ' : ''}${u.id}: ${u.known} | ${u.target}`)
    L.push(`flagged pairs: ${b.edges.map((e) => e.join('~')).join(', ')}`, '')
  }
  const f = path.join(DIR, 'c', 'kit', `${from}-${to}.md`)
  fs.writeFileSync(f, `# cs #852 (C) authoring kit, seeds ${from}-${to}: ${bs.length} baskets, ${bs.reduce((n, b) => n + b.rewrite.length, 0)} rows to rewrite\n\n${L.join('\n')}\n`)
  // running-order LEGO index (grep it for a word: is it taught yet?)
  const D = load(DUMP), T = []
  for (const s of D.seeds.slice().sort((a, c) => a.n - c.n)) for (const l of s.legos) T.push([l.id, l.is_new ? 'new' : 'old', l.known, l.target, ...l.phrases.filter((p) => p.type === 'component').map((p) => `[${p.known}=${p.target}]`)].join('\t'))
  fs.writeFileSync(path.join(DIR, 'c', 'kit', 'legos.tsv'), T.join('\n') + '\n')
  console.log(`kit ${f}: ${bs.length} baskets, ${bs.reduce((n, b) => n + b.rewrite.length, 0)} to rewrite; kit/legos.tsv ${T.length} LEGOs`)
}

// ── offline check: the scan's own detectors over the dump with the rewrites applied ──
function check(file) {
  const R = load(file), D = load(DUMP), byId = new Map(R.map((r) => [short(r.id), r]))
  const seen = new Set()
  for (const s of D.seeds) for (const l of s.legos) for (const p of l.phrases) {
    const r = byId.get(short(p.id)); if (!r) continue
    seen.add(short(p.id)); r._old = { known: p.known, target: p.target }; r._lego = { known: l.known, target: l.target }
    p.known = r.known; p.target = r.target
  }
  const D0 = load(DUMP), base = DET.run(D0).hits, now = DET.run(D).hits
  // the #447 detect.cjs families (zut_use, dup_rows) on a temp dump
  const tmp = path.join(process.env.CS_SCRATCH || os.tmpdir(), `p9-check-${process.pid}`); fs.mkdirSync(tmp, { recursive: true })
  fs.writeFileSync(path.join(tmp, 'd.json'), JSON.stringify(D))
  spawnSync(process.execPath, [path.join(ROOT, 'ops/paid-cleanup-scan-447/detect.cjs'), path.join(tmp, 'd.json'), path.join(tmp, 'k.json'), path.join(ROOT, 'ops/paid-cleanup-scan-447/patterns.json')], { stdio: 'ignore' })
  const kit = load(path.join(tmp, 'k.json')).hits; fs.rmSync(tmp, { recursive: true, force: true })
  const probs = new Map(); const P = (id, m) => (probs.get(id) || probs.set(id, []).get(id)).push(m)
  for (const id of byId.keys()) if (!seen.has(id)) P(id, 'NOT IN DUMP')
  const fam = ['untaught_target', 'untaught_known', 'lego_absent_near', 'lego_absent_absent', 'gloss_absent', 'form_drift', 'garble_doubled']
  const onOld = new Set(); for (const f of fam) for (const h of base[f] || []) if (byId.has(h.id)) onOld.add(`${f}|${h.id}`)
  for (const f of fam) for (const h of now[f] || []) if (byId.has(h.id)) P(h.id, `${onOld.has(`${f}|${h.id}`) ? 'WARN (old row had it too) ' : ''}${f}${h.words ? ' ' + h.words.join(',') : ''}${h.taught_known ? ' ' + JSON.stringify(Object.fromEntries(Object.entries(h).filter(([k]) => !['id', 'known', 'target', 'seed', 'lego'].includes(k)))) : ''}`)
  for (const h of kit.zut_use || []) for (const t of h.targets) for (const id of t.rows) if (byId.has(id)) P(id, `ZUT "${h.known}" → ${h.targets.map((x) => x.target).join(' / ')}`)
  for (const h of kit.dup_rows || []) if (byId.has(h.id) || byId.has(h.twin)) P(byId.has(h.id) ? h.id : h.twin, `dup of ${byId.has(h.id) ? h.twin : h.id}`)
  // P9, all pairs (the scan stops at a row's first twin), plus a stricter WARN for near-swaps
  const legosTouched = new Set([...byId.keys()].map(legoOf))
  for (const s of D.seeds) for (const l of s.legos) if (legosTouched.has(l.id)) {
    const us = l.phrases.filter((p) => p.type === 'use')
    for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
      const a = us[i], b = us[j], ia = short(a.id), ib = short(b.id)
      if (!byId.has(ia) && !byId.has(ib)) continue
      const ta = toks(a.target), tb = toks(b.target), ka = toks(a.known), kb = toks(b.known)
      const who = byId.has(ia) ? ia : ib, other = who === ia ? ib : ia
      if (diff(ta, tb) === 1 && diff(ka, kb) <= 2) P(who, `P9 STILL one-word twin of ${other}`)
      else {
        const A = new Set(ta), Bs = new Set(tb), sym = [...A].filter((w) => !Bs.has(w)).length + [...Bs].filter((w) => !A.has(w)).length
        if (sym <= 2) P(who, `WARN near-swap of ${other} (${sym} words differ)`)
      }
    }
  }
  let bad = 0, warn = 0
  for (const [id, r] of byId) {
    const ps = probs.get(id) || []
    const hard = ps.filter((m) => !m.startsWith('WARN') && !m.startsWith('untaught_known') && !m.startsWith('gloss_absent'))
    if (hard.length) bad++; else if (ps.length) warn++
    if (ps.length) console.log(`${hard.length ? 'FAIL' : 'warn'} ${id}: ${r.known} | ${r.target}\n     ${ps.join('\n     ')}`)
  }
  // residual flagged pairs among the original hits, in baskets this file touches
  const res = (now.use_frame_repeat || []).filter((h) => legosTouched.has(h.lego))
  for (const h of res) console.log(`RESIDUAL P9 ${h.id}~${h.twin}: ${h.known}`)
  console.log(`check: ${byId.size} rows, ${bad} fail, ${warn} warn-only (untaught_known/gloss/near-swap: read by hand), ${res.length} residual P9 pairs in touched baskets`)
  return { bad, res: res.length }
}

// ── live ──
async function scriptView(seeds) {
  const out = new Map()
  for (const n of [...new Set(seeds)].sort((a, b) => a - b)) {
    const sid = `S${String(n).padStart(4, '0')}`
    let r
    for (let a = 0; a < 4; a++) {
      try { r = await fetch(`${POPTY}/api/production/${COURSE}/script-view?seedStart=${sid}&seedEnd=${sid}`, { headers: { 'x-agent-id': `${AGENT}-read` }, signal: AbortSignal.timeout(60000) }); if (r.ok) break } catch (e) { r = null }
      await new Promise((ok) => setTimeout(ok, 15000))
    }
    if (!r || !r.ok) throw new Error(`script-view ${sid} → ${r ? r.status : 'no answer'}`)
    for (const s of (await r.json()).seeds || []) out.set(s.seed_number, s)
  }
  return out
}
const F = (name) => ({ rw: path.join(DIR, 'c', 'rewrites', `${name}.json`), plan: path.join(DIR, 'c', 'plans', `${name}.plan.json`), renders: path.join(DIR, 'c', 'renders', `${name}.jsonl`),
  csdir: path.join(DIR, 'c', 'changesets', name), rb: path.join(DIR, 'c', 'readback', `${name}.json`) })

async function plan(name) {
  const f = F(name), R = load(f.rw), D = load(DUMP)
  const dump = new Map(); for (const s of D.seeds) for (const l of s.legos) for (const p of l.phrases) dump.set(short(p.id), { p, l, s })
  const live = await scriptView(R.map((r) => seedOf(r.id)))
  const rows = [], held = []
  for (const r of R) {
    const id = short(r.id), d = dump.get(id), s = live.get(seedOf(id)), l = (s?.legos || []).find((x) => x.lego_id === legoOf(id)), p = (l?.phrases || []).find((x) => x.id === full(id))
    const why = !d ? 'not in the dump' : !s ? 'seed not served live' : norm(s.known_text) !== norm(d.s.known) || norm(s.target_text) !== norm(d.s.target) ? `seed drifted: live "${s.known_text} | ${s.target_text}"`
      : !l ? 'LEGO not served live' : norm(l.known_text) !== norm(d.l.known) || norm(l.target_text) !== norm(d.l.target) ? `LEGO drifted: live "${l.known_text} | ${l.target_text}"` : !l.is_new ? 'LEGO no longer new (basket dark)'
      : !p ? 'row not served live' : p.type !== 'use' ? `row is now ${p.type}` : norm(p.known_text) !== norm(d.p.known) || norm(p.target_text) !== norm(d.p.target) ? `row drifted: live "${p.known_text} | ${p.target_text}"` : null
    if (why) { held.push({ id, why, old: d ? { known: d.p.known, target: d.p.target } : null, new: { known: r.known, target: r.target } }); continue }
    rows.push({ id, from: { known_text: p.known_text, target_text: p.target_text }, to: { known_text: norm(r.known), target_text: norm(r.target) },
      before_audio: { known: p.known_audio_uuid, target1: p.target1_audio_uuid, target2: p.target2_audio_uuid } })
  }
  fs.mkdirSync(path.dirname(f.plan), { recursive: true })
  fs.writeFileSync(f.plan, JSON.stringify({ course: COURSE, job: '#852', at: new Date().toISOString(), source: 'live script-view vs the post-A/B live dump', rows, held }, null, 1))
  console.log(`plan ${name}: ${rows.length} rows to write, ${held.length} held`); for (const h of held) console.log('  held', h.id, h.why)
}

function renderCall(role, text, dry) {
  const args = [path.join(ROOT, 'tools/audio/render.cjs'), '--course', COURSE, '--role', role, '--text', text, '--purpose', PURPOSE, '--approval', APPROVAL]
  if (dry) args.push('--dry-run')
  const r = spawnSync('node', args, { encoding: 'utf8', env: { ...process.env, AGENT_ID: AGENT }, timeout: 1200000 })
  try { return JSON.parse(r.stdout) } catch { return { ok: false, code: r.status === 3 ? 'TRY_LATER' : 'NO_JSON', error: (r.stdout + r.stderr).slice(0, 300) } }
}
const SLOTS = [['known', 'known', 'known_text'], ['target1', 'target1', 'target_text'], ['target2', 'target2', 'target_text']]
function render(name, dry) {
  const f = F(name), { rows } = load(f.plan)
  const got = new Map(readJsonl(f.renders).filter((x) => x.ok && x.audioId).map((x) => [`${x.role}|${x.text}`, x]))
  let total = 0, n = 0
  fs.mkdirSync(path.dirname(f.renders), { recursive: true })
  const want = []; for (const r of rows) for (const [role, , col] of SLOTS) { const k = `${role}|${r.to[col]}`; if (!want.some((w) => w.k === k)) want.push({ k, role, text: r.to[col] }) }
  for (const w of want) {
    if (got.has(w.k)) continue
    let a = renderCall(w.role, w.text, dry); n++
    // POPTY_RESTARTING is not a refusal: nothing was spent and the answer says "send this same call again in about 2 min"
    for (let t = 0; t < 10 && !a.ok && a.code === 'POPTY_RESTARTING'; t++) { console.log('Popty restarting; waiting 120 s'); spawnSync('sleep', ['120']); a = renderCall(w.role, w.text, dry) }
    const c = Number(dry ? a.wouldSpendChars : a.charsSpent) || 0; total += c
    const rec = { at: new Date().toISOString(), dry, role: w.role, text: w.text, ok: !!a.ok, source: a.source || null, audioId: a.audioId || null, s3Key: a.s3Key || null, chars: c, genderPrep: a.genderPrep || null, renderText: a.renderText || null, code: a.code || null, error: a.error ? String(a.error).slice(0, 300) : null }
    if (!dry) fs.appendFileSync(f.renders, JSON.stringify(rec) + '\n')
    if (!a.ok || dry === false) console.log(`${w.role.padEnd(7)} ${a.ok ? 'ok' : 'NO'} ${rec.source || rec.code} ${c}c ${rec.genderPrep || ''} ${a.audioId || ''} ${w.text.slice(0, 60)}${a.ok ? '' : ' :: ' + (rec.error || '').slice(0, 120)}`)
    if (!a.ok && a.code === 'TRY_LATER') { console.log('TRY LATER: Popty gave no answer; stop and re-run later'); break }
    if (!a.ok && STOP_RE.test(`${a.code} ${a.error || ''}`)) { console.log(`STOPPED: ${a.code} — the refusal is the answer`); break }
  }
  console.log(`render ${name}${dry ? ' (dry)' : ''}: ${n} calls, ${total} chars, ${want.length} distinct clips wanted`)
}

function changeset(name) {
  const f = F(name), { rows } = load(f.plan)
  // cs #852: a target clip whose spoken words differ from its text (the route's gender prep read the row as the other
  // gender — cs #460's he-row) is never linked; its row is held and listed.
  const differs = (x) => x.role !== 'known' && x.renderText && norm(x.renderText) !== norm(x.text) && !SPEAKER_GENDER.has(x.text)
  const clip = new Map(readJsonl(f.renders).filter((x) => x.ok && x.audioId && !differs(x)).map((x) => [`${x.role}|${x.text}`, x.audioId]))
  const byLego = new Map(); const held = []
  for (const x of readJsonl(f.renders).filter(differs)) console.log(`  spoken differs, not linked: ${x.role} "${x.text}" spoken "${x.renderText}"`)
  for (const r of rows) {
    const ids = SLOTS.map(([role, , col]) => clip.get(`${role}|${r.to[col]}`))
    if (ids.some((x) => !x)) { held.push({ id: r.id, why: 'no clip for every slot yet' }); continue }
    const ops = [{ op: 'phrase.update', phrase_id: full(r.id), set: r.to, expect: r.from },
      ...SLOTS.map(([role, slot], i) => ({ op: 'audio.link', target: 'phrase', phrase_id: full(r.id), slot, audio_id: ids[i] }))]
    const L = legoOf(r.id); byLego.set(L, [...(byLego.get(L) || []), ...ops])
  }
  fs.mkdirSync(f.csdir, { recursive: true })
  let n = 0
  for (const [L, ops] of byLego) {
    const file = path.join(f.csdir, `${L}.changeset.jsonl`)
    if (fs.existsSync(file)) continue
    cs.write(file, { course: COURSE, id: `ita_for_jpn-852-${name}-${L}`, job: '#852 (Kai YES 2 Dec 11:53Z)', why: `P9: rewrite one-word-swap USE rows of ${L} into a different frame, new clips linked`, source: `plans/${name}.plan.json + renders/${name}.jsonl` }, ops)
    n++
  }
  console.log(`changeset ${name}: ${n} new files (${byLego.size} LEGOs), held ${JSON.stringify(held)}`)
}

function apply(name) {
  const f = F(name), URG = 'Kai commissioned 2 Dec 11:53Z (cs 852): ita_for_jpn P9 rewrites, clips already rendered; Kai moves on through the table today'
  const AP = (file, extra) => spawnSync('timeout', ['900', 'node', path.join(ROOT, 'tools/changeset/apply-changeset.cjs'), file, '--key', 'kai', '--agent', AGENT, '--batch', '100', '--urgent', URG, ...extra], { encoding: 'utf8', cwd: ROOT })
  const held = []
  for (const file of fs.readdirSync(f.csdir).filter((x) => x.endsWith('.changeset.jsonl')).sort().map((x) => path.join(f.csdir, x))) {
    const nOps = cs.read(file).ops.length
    const led = readJsonl(file + '.applied.jsonl')
    if (led.length && led.filter((x) => x.status === 'applied' || x.status === 'already').length >= nOps) continue
    let ok = false
    for (let attempt = 1; attempt <= 6 && !ok; attempt++) {
      const d = AP(file, ['--dry-run']), dout = d.stdout + d.stderr
      if (!new RegExp(`"dry_ok":${nOps}\\b`).test(dout)) { console.log(`${path.basename(file)} dry: ${dout.split('\n').filter(Boolean).slice(-2).join(' ')}`); if (/"drift":[1-9]|"refused":[1-9]/.test(dout)) break; spawnSync('sleep', ['120']); continue }
      const a = AP(file, []), aout = a.stdout + a.stderr
      if (new RegExp(`"applied":${nOps}\\b`).test(aout) || a.status === 0) ok = true
      else { console.log(`${path.basename(file)} apply: ${aout.split('\n').filter(Boolean).slice(-2).join(' ')}`); if (/"drift":[1-9]|"refused":[1-9]/.test(aout)) break; spawnSync('sleep', ['120']) }
    }
    console.log(`${path.basename(file)}: ${ok ? 'applied' : 'HELD'}`)
    if (!ok) held.push(path.basename(file))
  }
  console.log(`apply ${name}: held ${held.length ? held.join(' ') : 'none'}`)
}

async function readback(name) {
  const names = name === 'all' ? fs.readdirSync(path.join(DIR, 'c', 'plans')).filter((x) => x.endsWith('.plan.json')).map((x) => x.replace('.plan.json', '')) : [name]
  const out = { at: new Date().toISOString(), rows: [], silent: [], wrong: [] }
  for (const nm of names) {
    const f = F(nm), { rows } = load(f.plan)
    const clip = new Map(readJsonl(f.renders).filter((x) => x.ok && x.audioId && !(x.role !== 'known' && x.renderText && norm(x.renderText) !== norm(x.text) && !SPEAKER_GENDER.has(x.text))).map((x) => [`${x.role}|${x.text}`, x.audioId]))
    const live = await scriptView(rows.map((r) => seedOf(r.id)))
    for (const r of rows) {
      const l = (live.get(seedOf(r.id))?.legos || []).find((x) => x.lego_id === legoOf(r.id)), p = (l?.phrases || []).find((x) => x.id === full(r.id))
      const served = p ? { known: p.known_audio_uuid, target1: p.target1_audio_uuid, target2: p.target2_audio_uuid } : null
      const text_ok = !!p && norm(p.known_text) === r.to.known_text && norm(p.target_text) === r.to.target_text
      const untouched = !!p && norm(p.known_text) === norm(r.from.known_text) && norm(p.target_text) === norm(r.from.target_text)
      const rec = { set: nm, id: r.id, text_ok, untouched, old: r.from, new: r.to, served }
      if (!p) out.wrong.push(`${r.id} not served`)
      else if (text_ok) {
        for (const [role, slot, col] of SLOTS) { if (!served[slot]) out.silent.push(`${r.id} ${slot}`); else if (served[slot] !== clip.get(`${role}|${r.to[col]}`)) out.wrong.push(`${r.id} ${slot} is not the new clip`) }
      } else if (!untouched) out.wrong.push(`${r.id} text is neither old nor new: "${p.known_text} | ${p.target_text}"`)
      else for (const slot of ['known', 'target1', 'target2']) if (!served[slot]) out.silent.push(`${r.id} ${slot} (untouched row)`)
      out.rows.push(rec)
    }
  }
  const tag = name === 'all' ? 'all' : name
  fs.mkdirSync(path.join(DIR, 'c', 'readback'), { recursive: true })
  fs.writeFileSync(path.join(DIR, 'c', 'readback', `${tag}.json`), JSON.stringify(out, null, 1))
  const nNew = out.rows.filter((r) => r.text_ok).length, nOld = out.rows.filter((r) => r.untouched).length
  console.log(`readback ${tag}: ${out.rows.length} rows (${nNew} new text live, ${nOld} still old), ${out.silent.length} silent, ${out.wrong.length} wrong`, out.silent.slice(0, 10), out.wrong.slice(0, 10))
}

// ── deliverables: the full table (markdown) and a listening page of ~60 sampled new rows ──
function table() {
  const names = fs.readdirSync(path.join(DIR, 'c', 'plans')).filter((x) => x.endsWith('.plan.json')).map((x) => x.replace('.plan.json', '')).sort()
  const rb = fs.existsSync(path.join(DIR, 'c', 'readback', 'all.json')) ? load(path.join(DIR, 'c', 'readback', 'all.json')) : { rows: [] }
  const live = new Map(rb.rows.map((r) => [r.id, r]))
  const L = ['| row | old (Japanese · Italian) | new (Japanese · Italian) | status |', '|---|---|---|---|']
  let nw = 0, nh = 0
  const esc = (t) => String(t).replace(/\|/g, '/')
  for (const nm of names) {
    const P = load(F(nm).plan)
    for (const r of P.rows) { const x = live.get(r.id); const st = x ? (x.text_ok ? 'rewritten, live, 3 clips served' : x.untouched ? 'NOT applied (old text live)' : 'live text differs') : 'not read back'; if (x && x.text_ok) nw++
      L.push(`| ${r.id} | ${esc(r.from.known_text)} · *${esc(r.from.target_text)}* | ${esc(r.to.known_text)} · *${esc(r.to.target_text)}* | ${st} |`) }
    for (const h of P.held) { nh++; L.push(`| ${h.id} | ${esc(h.old?.known || '')} · *${esc(h.old?.target || '')}* | ${esc(h.new.known)} · *${esc(h.new.target)}* | HELD: ${esc(h.why)} |`) }
  }
  const out = path.join(process.env.CS_SCRATCH || os.tmpdir(), 'p9-table.md')
  fs.writeFileSync(out, `# ita_for_jpn P9 one-word-swap rewrites (cs #852 family C, Kai YES 2 Dec 11:53Z)\n\n${nw} rows rewritten and read back live with all three clips served; ${nh} held. Readback ${rb.at || 'not run'}: ${rb.silent?.length ?? '?'} silent slots, ${rb.wrong?.length ?? '?'} wrong. No row deleted. Audio UNHEARD.\n\n${L.join('\n')}\n`)
  console.log(`table: ${out} (${nw} rewritten, ${nh} held)`)
}
async function listen(n = 60) {
  const names = fs.readdirSync(path.join(DIR, 'c', 'plans')).filter((x) => x.endsWith('.plan.json')).map((x) => x.replace('.plan.json', '')).sort()
  const rows = []
  for (const nm of names) { const clip = new Map(readJsonl(F(nm).renders).filter((x) => x.ok && x.s3Key).map((x) => [`${x.role}|${x.text}`, x])); for (const r of load(F(nm).plan).rows) rows.push({ r, k: clip.get(`known|${r.to.known_text}`), t: clip.get(`target1|${r.to.target_text}`), t2: clip.get(`target2|${r.to.target_text}`) }) }
  const step = Math.max(1, rows.length / Math.ceil(n / 2)), pick = []
  for (let i = 0; i < rows.length && pick.length < Math.ceil(n / 2); i += step) pick.push(rows[Math.floor(i)])
  const dir = path.join(process.env.CS_SCRATCH || os.tmpdir(), 'p9-clips'); fs.mkdirSync(dir, { recursive: true })
  const clips = []
  for (const [i, x] of pick.entries()) for (const [c, lab] of [[x.k, 'known'], [x.t, 'target1']]) {
    if (!c) continue
    const f = path.join(dir, `${i}-${lab}.mp3`)
    if (!fs.existsSync(f)) { const res = await fetch(`https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/${c.s3Key}`); if (!res.ok) { console.log(`listen: ${c.s3Key} HTTP ${res.status}`); continue } fs.writeFileSync(f, Buffer.from(await res.arrayBuffer())) }
    clips.push({ label: `${x.r.id} (${lab}) — ${x.r.to.known_text} | ${x.r.to.target_text} · clip ${c.audioId} · UNHEARD`, file: f })
  }
  const spec = path.join(dir, 'listen.json')
  fs.writeFileSync(spec, JSON.stringify({ title: `ita_for_jpn P9 rewrites (#852 C) — ${clips.length} sampled new clips, UNHEARD`, review: true,
    intro: `Kai ruled 2 Dec 11:53Z: fix the one-word-swap USE pairs on ita_for_jpn the same way as ita_for_eng. ${rows.length} rows rewritten; this page samples ${pick.length} of them evenly across the course, the Japanese prompt and the first Italian voice for each. Served clip ids are on each label. Nothing here has been heard.`, clips }, null, 1))
  const out = execFileSync('node', [path.join(os.homedir(), 'command-surface/tools/clip-page.cjs'), spec], { encoding: 'utf8' })
  console.log(`listen: ${out.trim()}`)
}

const [cmd, a1, a2] = process.argv.slice(2)
const run = { kit: () => kit(a1), check: () => check(a1), plan: () => plan(a1), render: () => render(a1, a2 === '--dry'), changeset: () => changeset(a1), apply: () => apply(a1), readback: () => readback(a1), table, listen: () => listen(Number(a1) || 60) }[cmd]
if (!run) { console.error('usage: p9.cjs kit A-B | check <rewrites.json> | plan|render [--dry]|changeset|apply|readback <name>|all'); process.exit(64) }
Promise.resolve(run()).catch((e) => { console.error(e); process.exit(1) })
