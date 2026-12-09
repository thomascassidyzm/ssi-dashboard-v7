// cs #316: P10 floor + held list from the 7 Dec copy dump and the apply ledgers only (no DB).
const fs = require('fs'); const d = require(process.argv[2]); const dir = process.cwd()
const rd = f => fs.readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse)
const A = rd('A.changeset.jsonl').slice(1), B = rd('B.changeset.jsonl').slice(1)
const ap = f => { const s = new Set(); rd(f).filter(x => x.status === 'applied').forEach(x => x.ops.forEach(i => s.add(i))); return s }
const aA = ap('A.changeset.jsonl.applied.jsonl'), aB = ap('B.changeset.jsonl.applied.jsonl')
const del = new Set(A.filter((o, i) => aA.has(i) && o.op === 'phrase.delete').map(o => o.phrase_id))
const held = require(dir + '/held-a.json')
const P = new Map(), Lg = new Map()
for (const s of d.seeds) for (const l of s.legos) { Lg.set(l.id, { ...l, seed: s.n }); for (const p of l.phrases) P.set(p.id, { ...p, lego: l.id }) }
// P10
const rows = []
for (const s of d.seeds) for (const l of s.legos) {
  if (!l.is_new) continue
  const c = t => l.phrases.filter(p => p.type === t).length, a = t => l.phrases.filter(p => p.type === t && !del.has(p.id)).length
  const ins = t => B.filter((o, i) => aB.has(i) && o.row.lego_id === l.id && o.row.phrase_role === t).length
  const copy = { b: c('build'), u: c('use') }, after = { b: a('build') + ins('build'), u: a('use') + ins('use') }
  if (after.b < 1 || after.u < 2) rows.push({ lego: l.id, seed: s.n, known: l.known, target: l.target, copy, after, alreadyUnderInCopy: copy.b < 1 || copy.u < 2, cause: copy.b < 1 || copy.u < 2 ? 'already under in the copy' : 'applied plan deletes (no held op involved)' })
}
fs.writeFileSync('p10-floor.json', JSON.stringify({ floor: 'P10: is_new LEGO, >=1 BUILD and >=2 USE', from: '7 Dec copy minus A applied deletes plus B applied inserts (no DB read)', underBecauseOfHeldOps: [], underFloor: rows }, null, 1) + '\n')
// held list
const esc = s => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ')
const sid = id => id.replace('ara_eg_for_eng:', '')
const copyOf = h => {
  if (h.copy && h.copy.length) return h.copy.map(id => { const p = P.get(id); return p ? `${sid(id)} (${p.type}) ${p.known} → ${p.target}` : `${id}: not in copy` }).join('<br>')
  const m = (String(h.fix) + ' ' + String(h.why)).match(/S\d{4}L\d{2}/); if (m && Lg.get(m[0])) { const l = Lg.get(m[0]); return `LEGO ${m[0]} ${l.known} → ${l.target} (is_new ${l.is_new})` }
  return '(no copy row named)'
}
const groups = {}
held.forEach(h => { const k = h.why.replace(/(?<![A-Z])\d+/g, 'N').replace(/"[^"]*"/g, '…').split(' — ')[0]; (groups[k] = groups[k] || []).push(h) })
let md = `# ara_eg_for_eng fix plan d/39e905a4 — held list (cs #316, link 2/2 of #967·AR)\n\nEvery plan row NOT applied: the ${held.length} held when changeset A was built (held-a.json; held-b.json is empty), plus the 2 ops the door REFUSED at apply. None of these rows got new audio. “Copy” = the 7 Dec 03:40Z copy (ssi_copy_20261207t033000z); live was not read (no DB code), so a row may have moved since.\n\n## The 2 refused at apply (ROMAN_STALE)\n\n| id | plan expected | copy holds | why held |\n|---|---|---|---|\n`
for (const i of [763, 927]) { const o = A[i]; md += `| ${sid(o.phrase_id)} (${o.fam}, plan line ${o.line}) | Arabic → ${esc(o.set.target_text)} | ${esc(o.expect.known_text)} → ${esc(o.expect.target_text)} | door refused ROMAN_STALE: the row carries a romanisation written for the old Arabic. The change needs a new target_text_roman, or target_text_roman: null set deliberately. Row unchanged, old audio stays. |\n` }
md += `\n## Held at build: ${held.length} rows, by reason\n\n`
for (const [k, hs] of Object.entries(groups).sort((a, b) => b[1].length - a[1].length)) {
  md += `### ${esc(hs[0].why.split(" — ")[0])}${hs.length > 1 ? " (and alike)" : ""}: ${hs.length} rows\n\n| plan line | fam | plan row | plan fix | copy holds | why held |\n|---|---|---|---|---|---|\n`
  hs.forEach(h => md += `| ${h.line} | ${h.fam} | ${esc(h.row)} | ${esc(h.fix)} | ${esc(copyOf(h))} | ${esc(h.why)} |\n`); md += '\n'
}
fs.writeFileSync(process.argv[3], md)
console.log('p10 under', rows.length, 'held groups', Object.keys(groups).length)
