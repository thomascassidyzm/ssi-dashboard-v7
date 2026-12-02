#!/usr/bin/env node
// Replays every stored model answer in set.json through the OLD rule (accept the model's female reading as given —
// what ensureExpansionForText and gender-prep-coordinator did before cs #974) and the NEW one
// (services/shared/speaker-agreement-guard.cjs). Pure: reads set.json, writes nothing but stdout.
//   node ops/gender-prep-calibration/run.cjs [--rows]   (--rows prints every misfire)
const path = require('path')
const { guardSpeakerForm } = require(path.resolve(__dirname, '../../services/shared/speaker-agreement-guard.cjs'))
const set = require('./set.json')
const show = process.argv.includes('--rows')
const t = {}
const misses = []
for (const r of set) {
  const g = t[r.group] ||= { n: 0, femBefore: 0, femAfter: 0, exactAfter: 0, flagged: 0 }
  g.n++
  const before = r.female !== r.original
  const res = guardSpeakerForm({ language: r.lang, original: r.original, variant: r.female, knownTexts: r.known })
  const after = !!res.form
  if (before) g.femBefore++
  if (after) g.femAfter++
  if (res.form === r.female) g.exactAfter++
  if (res.flags.length) g.flagged++
  const wrong = (r.expect === 'unchanged' && after) || (r.expect === 'feminise' && res.form !== r.female)
  if (wrong || r.expect === 'unsure') misses.push({ group: r.group, original: r.original, female: r.female, out: res.form, known: r.known.join(' / '), why: [...res.kept.map(k => 'kept ' + k.change), ...res.reverted.map(x => x.change + ': ' + x.why)].join('; ') })
}
console.log('group\trows\tfeminised_before\tfeminised_after\texact_female_after\tflagged_after')
for (const [k, g] of Object.entries(t).sort()) console.log([k, g.n, g.femBefore, g.femAfter, g.exactAfter, g.flagged].join('\t'))
if (show) for (const m of misses) console.log(JSON.stringify(m))
