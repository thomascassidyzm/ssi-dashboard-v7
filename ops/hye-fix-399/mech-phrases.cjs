#!/usr/bin/env node
'use strict'
// cs #399: mechanical first pass over a phrase worksheet (input/phrases-<a>-<b>.tsv), for bands no hand worker could
// take (the surface allowed this job three children). Starts from CAND (old LEGO texts swapped for the corrected ones),
// then swaps whole words by a substitution table built from
//   (1) every corrected LEGO and seed: aligned old/new word pairs where the word count is unchanged, and
//   (2) census-forms.tsv tiers A and B (orthography and clear garbles), never tier U,
// and reports each phrase as: ok (contains every NEED, no census form left) or hand (needs a person).
//   node mech-phrases.cjs <band e.g. 031-060> [--write]   --write: plan/phrases-<band>.mech.tsv (ok rows only)
const fs = require('fs'); const path = require('path')
const HERE = __dirname
const band = process.argv[2]
const norm = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/[։՞՜՛՝,.!?«»"“”:;()]/g, ' ').replace(/\s+/g, ' ').trim()
const words = (s) => String(s).split(/\s+/).filter(Boolean)
const bare = (w) => w.replace(/[։՞՜՛՝,.!?«»"“”:;()]/g, '')
const sub = new Map(); const veto = new Set()
const addPair = (o, n, why) => {
  const a = bare(o).toLowerCase(); const b = bare(n).toLowerCase()
  if (!a || a === b) return
  if (sub.has(a) && sub.get(a).to !== b) { veto.add(a); return }
  sub.set(a, { to: b, why })
}
// (2) census A/B
for (const l of fs.readFileSync(path.join(HERE, 'census-forms.tsv'), 'utf8').split('\n')) {
  const [tier, form, std] = l.split('\t')
  if ((tier === 'A' || tier === 'B') && form && std && !/\s/.test(form) && !/\s/.test(std)) addPair(form, std, `census-${tier}`)
}
// (1) plan pairs, aligned word by word
const inputRows = new Map()
for (const f of fs.readdirSync(path.join(HERE, 'input')).filter((f) => /^seeds-legos-/.test(f))) for (const l of fs.readFileSync(path.join(HERE, 'input', f), 'utf8').split('\n')) { const c = l.split('\t'); if (c[1]) inputRows.set(c[1], c[3]) }
for (const f of fs.readdirSync(path.join(HERE, 'plan')).filter((f) => /^(seeds-legos-|zz-)/.test(f)).sort()) {
  for (const l of fs.readFileSync(path.join(HERE, 'plan', f), 'utf8').split('\n')) {
    const [id, text] = l.split('\t'); if (!id || !text || id.endsWith('#comps')) continue
    const old = inputRows.get(id); if (!old) continue
    const ow = words(old); const nw = words(text)
    if (ow.length === nw.length) ow.forEach((w, i) => addPair(w, nw[i], `lego:${id}`))
  }
}
for (const v of veto) sub.delete(v)
// tier U forms flag a phrase for hand work
const uForms = fs.readFileSync(path.join(HERE, 'census-forms.tsv'), 'utf8').split('\n').map((l) => l.split('\t')).filter(([t, f]) => t === 'U' && f).map(([, f]) => norm(f))
const lines = fs.readFileSync(path.join(HERE, 'input', `phrases-${band}.tsv`), 'utf8').split('\n').filter(Boolean)
const ok = []; const hand = []
for (const l of lines) {
  if (l.startsWith('#')) continue
  const c = l.split('\t'); const id = c[0]; const cur = c[2]
  const get = (k) => (c.find((x) => x.startsWith(k + '=')) || '').slice(k.length + 1)
  const need = get('NEED').split('|').filter(Boolean)
  let t = get('CAND') || cur; const used = new Set(get('CAND') ? ['lego-tiles'] : [])
  t = t.split(/(\s+)/).map((w) => { const b = bare(w).toLowerCase(); const s = sub.get(b); if (!s || /\s/.test(w)) return w; used.add(s.why); const out = w.replace(bare(w), s.to); return /^[Ա-Ֆ]/.test(w) ? out[0].toUpperCase() + out.slice(1) : out }).join('')
  const missing = need.filter((n) => !norm(t).includes(norm(n)))
  const resid = uForms.filter((f) => (' ' + norm(t) + ' ').includes(' ' + f + ' '))
  const row = { id, known: c[1], cur, t, missing, resid, used: [...used] }
  if (!missing.length && !resid.length) ok.push(row); else hand.push(row)
}
const changed = ok.filter((r) => r.t !== r.cur)
console.log(JSON.stringify({ band, phrases: ok.length + hand.length, ok: ok.length, ok_changed: changed.length, hand: hand.length, subs: sub.size }))
if (process.argv.includes('--write')) {
  fs.writeFileSync(path.join(HERE, 'plan', `phrases-${band}.mech.tsv`), changed.map((r) => [r.id, r.t, 'R', 'med', r.used.join(',') || 'lego-tiles', 'mechanical: corrected LEGO/census spelling swapped in'].join('\t')).join('\n') + '\n')
  fs.writeFileSync(path.join(HERE, 'input', `hand-${band}.tsv`), hand.map((r) => [r.id, r.known, r.t, 'NEED=' + (r.missing.length ? r.missing.join('|') : '-'), r.resid.length ? 'U=' + r.resid.join('|') : ''].join('\t')).join('\n') + '\n')
}
