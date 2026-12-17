// cs #972: build edit-batch bodies (25 ops) from fix.json / zel.json + render-results.json. Usage: node gen-batches.cjs <clitic|zelim> [--no-audio]
const fs = require('fs'), path = require('path'), dir = __dirname
const which = process.argv[2], noAudio = process.argv.includes('--no-audio')
const R = JSON.parse(fs.readFileSync(path.join(dir, 'render-results.json'), 'utf8'))
const clip = (role, text) => { const r = R.find(x => x.role === role && x.text === text && x.ans?.ok && x.ans.audioId); return r ? r.ans.audioId : null }
const ops = [], missing = []
function aud(set, text) {
  if (noAudio) return
  const a = clip('target1', text), b = clip('target2', text)
  if (!a || !b) { missing.push(text); return }
  set.target1_audio_id = a; set.target2_audio_id = b
}
if (which === 'clitic') {
  for (const f of JSON.parse(fs.readFileSync(path.join(dir, 'fix.json'), 'utf8'))) {
    const set = { target_text: f.after, decomposition: f.dec }; aud(set, f.after)
    ops.push({ op: 'phrase.update', phrase_id: f.pid, expect: { target_text: f.before }, set })
  }
} else {
  for (const o of JSON.parse(fs.readFileSync(path.join(dir, 'zel.json'), 'utf8'))) {
    const spoken = String(o.id).endsWith('C01') ? o.after.replace(/"/g, '') : o.after
    if (o.kind === 'phrase') { const set = { target_text: o.after }; if (o.dec) set.decomposition = o.dec; aud(set, spoken); ops.push({ op: 'phrase.update', phrase_id: o.id, expect: { target_text: o.before }, set }) }
    if (o.kind === 'lego') { const set = { target_text: o.after, components: o.components }; aud(set, spoken); ops.push({ op: 'lego.update', lego_id: o.id, expect: { target_text: o.before }, set }) }
    if (o.kind === 'seed') { const set = { target_text: o.after }; aud(set, spoken); ops.push({ op: 'seed.update', seed_number: o.id, expect: { target_text: o.before }, set }) }
  }
}
if (missing.length) { console.error('NO CLIP for', missing.length, missing); process.exit(2) }
const out = []
for (let i = 0; i < ops.length; i += 25) {
  const f = path.join(dir, `batch-${which}-${out.length + 1}.json`)
  fs.writeFileSync(f, JSON.stringify({ ops: ops.slice(i, i + 25), apply: false }, null, 1)); out.push(f)
}
console.log(ops.length, 'ops ->', out.join(' '))
