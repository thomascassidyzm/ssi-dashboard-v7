#!/usr/bin/env node
'use strict'
// cs #852 — the two deliverables from the committed plans, ledgers and readbacks (no database code):
//   deliver.cjs table  <out.md>      results table: counts per family, characters, every held/listed row
//   deliver.cjs listen <dir>         clip-page spec of NEW clips (abbia + every rewritten C row: Japanese + Italian voice 1)
const fs = require('fs'), path = require('path')
const DIR = path.resolve(__dirname, '..')
const load = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'))
const jl = (f) => fs.existsSync(path.join(DIR, f)) ? fs.readFileSync(path.join(DIR, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
const esc = (t) => String(t ?? '').replace(/\|/g, '/')
const C_SETS = ['band-1', 'band-2', 'band-3', 'band-1b', 'twins']

function cRows() {
  const seen = new Map()
  for (const n of C_SETS) {
    if (!fs.existsSync(path.join(DIR, `c/plans/${n}.plan.json`))) continue
    const clips = new Map(jl(`c/renders/${n}.jsonl`).filter((x) => x.ok && x.audioId).map((x) => [`${x.role}|${x.text}`, x]))
    for (const r of load(`c/plans/${n}.plan.json`).rows) seen.set(r.id, { set: n, r, k: clips.get(`known|${r.to.known_text}`), t1: clips.get(`target1|${r.to.target_text}`) })
  }
  return [...seen.values()].sort((a, b) => (a.r.id < b.r.id ? -1 : 1))
}
function chars() {
  let c = 0
  for (const n of C_SETS) for (const x of jl(`c/renders/${n === 'band-1b' ? 'none' : n}.jsonl`)) if (x.ok && !x.dry) c += Number(x.chars) || 0
  const ab = fs.existsSync(path.join(DIR, 'applied/abbia-clips.json')) ? load('applied/abbia-clips.json') : {}
  let a = 0; for (const v of Object.values(ab)) for (const k of ['known', 'target1', 'target2']) a += Number(v[`${k}_chars`]) || 0
  return { c, a }
}

function table(out) {
  const P = load('plans/ab.plan.json'), rb = load('readback/ab.json'), crb = load('c/readback/all.json'), C = cRows(), ch = chars()
  const moved = P.A.notes.filter((n) => n.action === 'moved'), retired = moved.filter((n) => n.retired)
  const L = []
  L.push('# ita_for_jpn: scan families A, B and C applied (cs #852, Kai YES 2 Dec 11:53Z)', '')
  L.push(`Source: the 30 Nov scan table (rows 2, 5 and 4). Everything below is live in ita_for_jpn and was read back from live Popty on ${rb.at.slice(0, 16)}Z: **A+B ${rb.rows.length} rows, ${rb.silent.length} silent, ${rb.wrong.length} wrong; C ${C.length} rows, ${crb.silent.length} silent, ${crb.wrong.length} wrong.** The scan's own P9 detector on the final live course: 109 one-word twin pairs before C, **0 after**. New audio: **${(ch.a + ch.c).toLocaleString('en')} characters** (abbia ${ch.a}, C ${ch.c.toLocaleString('en')}); families A and B reuse existing clips (0). Every new clip is UNHEARD.`, '')
  L.push('| family | what | done | held / listed |', '|---|---|---|---|')
  L.push(`| A (row 2) | seed sentence parked under an earlier LEGO → moved to the seed's last new LEGO (P26), same text and clips | ${moved.length} moved; in ${retired.length} of them the destination already said the same Italian under a variant Japanese prompt, so that variant was retired and the seed's own Japanese kept | 0 held |`)
  L.push(`| A (row 2) | the 3 "abbia" rows of S0047L01 reworded into taught forms | 3 reworded, new clips (${ch.a} chars) | — |`)
  L.push(`| B (row 5) | seed sentence never played → added as a USE row under its last new LEGO, the seed's own clips | ${P.B.notes.length} added | ${P.held.filter((h) => h.fam === 'B').length} held, S0257L01 listed |`)
  L.push(`| C (row 4) | one-word-swap USE pairs → one of each rewritten into a new frame (Italian + Japanese, taught words only) | ${C.length} rewritten, new clips (${ch.c.toLocaleString('en')} chars) | 0 left; 7 seed-sentence rows kept and their twins rewritten instead |`, '')
  L.push('## Decisions taken without asking (taste defaults — undo exists for each)', '')
  L.push(`- **A, ${retired.length} retired variants.** Moving the seed row into a basket that already had the same Italian would drill one sentence twice; the variant prompt was retired, the seed's approved Japanese kept. Undo: event 54c9a7a9.`)
  L.push('- **C, 6 feminine target1 readings linked** (S0026L04U05 pronta, S0074L01U03 aiutata, S0080L01U03/U04 sicura, S0088L01U03/U05 pronta): all first-person, and the LEGOs they sit under already carry the same female reading for the female voice.')
  L.push('- **C, every pair rewritten, none deleted** — nearly every basket sits at its 5-USE floor.')
  L.push('- **C, seed rows kept.** Where the row marked for rewriting was itself the seed sentence (punctuation differed), the twin was rewritten instead (S0179L01U04, S0201L01U01 and 5 in band 3).', '')
  L.push('## Held and listed', '', '| row / seed | reason |', '|---|---|')
  for (const h of P.held) L.push(`| ${h.fam} ${h.id || 'seed ' + h.seed} | ${esc(h.why)} |`)
  for (const h of P.listed) L.push(`| ${h.fam === 'A-rest' ? 'row 2, not in this fix' : h.fam} ${h.id || 'seed ' + h.seed} | ${esc(h.why)}${h.text ? ' — ' + esc(h.text) : ''} |`)
  L.push('', '## A: moves', '', '| old row | new row | sentence | retired variant |', '|---|---|---|---|')
  for (const n of moved) L.push(`| ${n.id} | ${n.newId} | ${esc(n.known)} · *${esc(n.target)}* | ${n.retired ? `${n.retired.id} (${n.retired.role}) ${esc(n.retired.known)}` : '—'} |`)
  L.push('', '## A: abbia rewords', '', '| row | old | new |', '|---|---|---|')
  for (const r of P.abbia.rows) L.push(`| ${r.id} | ${esc(r.from[0])} · *${esc(r.from[1])}* | ${esc(r.to[0])} · *${esc(r.to[1])}* |`)
  L.push('', '## B: seed sentences added', '', '| seed | new row | sentence |', '|---|---|---|')
  for (const n of P.B.notes) L.push(`| ${n.seed} | ${n.newId} | ${esc(n.known)} · *${esc(n.target)}* |`)
  L.push('', '## C: rewrites', '', '| row | old (Japanese · Italian) | new (Japanese · Italian) |', '|---|---|---|')
  for (const x of C) L.push(`| ${x.r.id} | ${esc(x.r.from.known_text)} · *${esc(x.r.from.target_text)}* | ${esc(x.r.to.known_text)} · *${esc(x.r.to.target_text)}* |`)
  L.push('', 'Undo events: A 54c9a7a9, B 4f9563ff, abbia 75609c79; C per LEGO in the changeset ledgers. Tooling and ledgers: ops/852-ita-for-jpn-scan on Popty main.')
  fs.writeFileSync(out, L.join('\n') + '\n'); console.log(`table ${out}: ${C.length} C rows`)
}

async function listen(dir) {
  fs.mkdirSync(dir, { recursive: true })
  const items = []
  const ab = load('applied/abbia-clips.json'), P = load('plans/ab.plan.json')
  for (const r of P.abbia.rows) items.push({ id: r.id, text: `${r.to[0]} | ${r.to[1]}`, k: { audioId: ab[r.id].known, s3Key: ab[r.id].known_s3 }, t1: { audioId: ab[r.id].target1, s3Key: ab[r.id].target1_s3 } })
  for (const x of cRows()) items.push({ id: x.r.id, text: `${x.r.to.known_text} | ${x.r.to.target_text}`, k: x.k, t1: x.t1 })
  const clips = []
  for (const [i, it] of items.entries()) for (const [c, lab] of [[it.k, 'Japanese'], [it.t1, 'Italian voice 1']]) {
    if (!c || !c.s3Key) continue
    const f = path.join(dir, `${i}-${lab[0]}.mp3`)
    if (!fs.existsSync(f)) { const res = await fetch(`https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/${c.s3Key}`); if (!res.ok) { console.log(`skip ${c.s3Key} HTTP ${res.status}`); continue } fs.writeFileSync(f, Buffer.from(await res.arrayBuffer())) }
    clips.push({ label: `${it.id} (${lab}) — ${it.text} · clip ${c.audioId} · UNHEARD`, file: f })
  }
  const spec = path.join(dir, 'listen.json')
  fs.writeFileSync(spec, JSON.stringify({ title: `ita_for_jpn new clips (#852) — ${items.length} rows, UNHEARD`, review: true,
    intro: `Every new clip from cs #852 on ita_for_jpn: the 3 reworded abbia rows and every rewritten one-word-swap row, each as its Japanese prompt and the first Italian voice. Served clip ids are on each label. Nothing here has been heard.`, clips }, null, 1))
  console.log(`listen spec ${spec}: ${clips.length} clips for ${items.length} rows`)
}

const [cmd, a] = process.argv.slice(2)
if (cmd === 'table') table(a); else if (cmd === 'listen') listen(a).catch((e) => { console.error(e); process.exit(1) }); else { console.error('usage: deliver.cjs table <out.md> | listen <dir>'); process.exit(64) }
