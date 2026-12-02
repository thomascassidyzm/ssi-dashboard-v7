#!/usr/bin/env node
// Replays every stored model answer in set.json through the OLD rule (accept the model's female reading as given —
// what ensureExpansionForText and gender-prep-coordinator did before cs #974) and the NEW one
// (services/shared/speaker-agreement-guard.cjs). Pure: reads set.json, writes nothing but stdout.
//   node ops/gender-prep-calibration/run.cjs [--rows] [--set holdout.json] [--guard <path to an older guard file>]
//   (--rows prints every misfire; --guard replays an older guard, e.g. one written out with `git show <sha>:<path>`)
// holdout.json rows carry expect = feminise | unchanged | unsure, the same as set.json.
const path = require('path')
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null }
const { guardSpeakerForm } = require(path.resolve(arg('--guard') || path.join(__dirname, '../../services/shared/speaker-agreement-guard.cjs')))
const set = require(path.resolve(arg('--set') || path.join(__dirname, 'set.json')))
const show = process.argv.includes('--rows')
const t = {}
const score = { wrong: 0, right: 0, scoredP: 0, scoredN: 0 }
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
  if (r.expect === 'unchanged') { score.scoredN++; if (after) score.wrong++ }
  if (r.expect === 'feminise') { score.scoredP++; if (res.form === r.female) score.right++ }
  if (wrong || r.expect === 'unsure') misses.push({ group: r.group, original: r.original, female: r.female, out: res.form, known: r.known.join(' / '), why: [...res.kept.map(k => 'kept ' + k.change), ...res.reverted.map(x => x.change + ': ' + x.why)].join('; ') })
}
console.log('group\trows\tfeminised_before\tfeminised_after\texact_female_after\tflagged_after')
for (const [k, g] of Object.entries(t).sort()) console.log([k, g.n, g.femBefore, g.femAfter, g.exactAfter, g.flagged].join('\t'))
console.log(`wrong (not-the-speaker rows feminised): ${score.wrong}/${score.scoredN}   right (speaker rows kept exactly): ${score.right}/${score.scoredP}`)
if (show) for (const m of misses) console.log(JSON.stringify(m))
