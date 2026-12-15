// cs #736·AK: read-only recheck of pdc_for_eng on a copy-read.cjs dump (nightly copy). No DB access.
// node check.cjs <copy-dump.json> > findings.json
// Checks: (1) LEGO words appear in order in its seed; (2) build/use phrase holds its LEGO in order;
// (3) Doug's settled word families (the #770/#777 rule set, unchanged) anywhere in seed/LEGO/phrase target text.
const d = require(require('path').resolve(process.argv[2]))
const norm = s => (s || '').toLowerCase().replace(/[^\p{L}\p{N}' -]/gu, ' ').replace(/\s+/g, ' ').trim()
const inOrder = (want, have) => { const w = norm(want).split(' '); let i = 0; for (const x of norm(have).split(' ')) if (i < w.length && x === w[i]) i++; return i === w.length }
const WILL = /\bwill\b|'ll\b|won't/i
const RULES = [
  ['A1 sette>sedde', /\bsette\b/g, () => 'sedde'], ['A2 schtill>ruhich', /\bschtill\b/g, () => 'ruhich'],
  ['A4 dieweil>deweil', /\bdieweil\b/g, () => 'deweil'], ['A4 verleicht>velleicht', /\b([Vv])erleicht\b/g, (m, a) => a + 'elleicht'],
  ['A4 krank>grank', /\b([Kk])rank\b/g, (m, a) => (a === 'K' ? 'G' : 'g') + 'rank'], ['A4 Kupp>Koppche', /\bKupp\b/g, () => 'Koppche'],
  ['A4 gleddere>graddle', /\bgleddere\b/g, () => 'graddle'], ['A4 Excuse>Ausrett', /\bExcuse\b/g, () => 'Ausrett'],
  ["A4 will's>will es", /\bwill's\b/g, () => 'will es'], ['A4 nei Bett>neies Bett', /\bnei Bett\b/g, () => 'neies Bett'],
  ['A4 traue>verdraue', /\btraue\b/g, () => 'verdraue'], ['A4 Vacation', /\bVacation\b/g, null],
  ['A3 zeele>waerre (will only)', /\bzeele\b/g, () => 'waerre'],
]
function words (text, known) {
  const hits = []; let nu = text
  for (const [fam, rx, rep] of RULES) {
    if (!new RegExp(rx.source).test(nu)) continue
    if (fam.startsWith('A3') && !WILL.test(known || '')) continue
    if (!rep) { hits.push({ fam, hold: 'Vacation: article-dependent, hold' }); continue }
    nu = nu.replace(rx, rep); hits.push({ fam })
  }
  return { nu, hits }
}
const out = { copy_db: d.copy_db, copy_built: d.copy_built, seeds: d.seeds.length, lego_not_in_seed: [], phrase_missing_lego: [], settled_words: [] }
for (const s of d.seeds) {
  const w = words(s.target, s.known); if (w.hits.length) out.settled_words.push({ seed: s.n, row: 'seed', id: s.n, before: s.target, after: w.nu, hits: w.hits })
  for (const l of s.legos) {
    if (!inOrder(l.target, s.target)) out.lego_not_in_seed.push({ seed: s.n, lego: l.id, lego_target: l.target, seed_target: s.target })
    const wl = words(l.target, l.known); if (wl.hits.length) out.settled_words.push({ seed: s.n, row: 'lego', id: l.id, before: l.target, after: wl.nu, hits: wl.hits })
    for (const p of l.phrases) {
      if (p.type !== 'component' && !inOrder(l.target, p.target)) out.phrase_missing_lego.push({ seed: s.n, phrase: p.id, lego_target: l.target, phrase_target: p.target })
      const wp = words(p.target, p.known); if (wp.hits.length) out.settled_words.push({ seed: s.n, row: 'phrase', id: p.id, before: p.target, after: wp.nu, hits: wp.hits })
    }
  }
}
console.log(JSON.stringify(out, null, 1))
