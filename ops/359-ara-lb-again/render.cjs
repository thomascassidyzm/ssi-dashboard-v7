#!/usr/bin/env node
// cs #359·AQ: clips for the ara_lb_for_eng again/تاني apply, through Popty's ONE audio route (tools/audio/render.cjs),
// course voice (no voice named), library first. A refusal is recorded and held, never retried.
//   render.cjs dry            every changed slot of the batches + the new LEGO's known/target slots, --dry-run (spends nothing)
//   render.cjs real [file]    only the slots listed in <file> (default needs.json: slots the readback found SILENT after the text apply)
//   render.cjs intro          the new LEGO S0490L04's intro (role presentation, --lego; the route ignores --dry-run here, so it runs once, real)
// Answers -> renders-<mode>.jsonl.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process')
const D = __dirname, ROOT = path.join(D, '..', '..'), C = 'ara_lb_for_eng', mode = process.argv[2]
const DRY = mode === 'dry' || process.argv.includes('--dry-run') // #390·AQ: `real needs.json --dry-run` prices the readback's needs first
const PURPOSE = process.env.PURPOSE || 'cs #359·AQ (Kai YES 7 Dec 11:30Z): ara_lb_for_eng again/تاني plan d/0a5cf499' // cs #435: a later job names itself
let slots = []
if (mode === 'dry') {
  slots.push({ id: 'S0490L04', role: 'known', text: 'again' }, ...['target1', 'target2'].map((role) => ({ id: 'S0490L04', role, text: 'تاني', known: 'again' })))
  for (const f of fs.readdirSync(path.join(D, 'batches')).filter((f) => f.includes('upd')).sort())
    for (const o of require(path.join(D, 'batches', f)).ops) {
      const known = o.set.known_text || o.expect.known_text
      if (o.set.known_text) slots.push({ id: o.phrase_id, role: 'known', text: o.set.known_text })
      if (o.set.target_text) for (const role of ['target1', 'target2']) slots.push({ id: o.phrase_id, role, text: o.set.target_text, known })
    }
} else if (mode === 'real') slots = JSON.parse(fs.readFileSync(process.argv[3] && process.argv[3] !== '--dry-run' ? process.argv[3] : path.join(D, 'needs.json'), 'utf8'))
else if (mode === 'intro') slots = [{ id: 'S0490L04', role: 'presentation', text: "The Arabic for: 'again', is:", lego: 'S0490L04' }]
else { console.error('usage: render.cjs dry|real [needs.json]|intro'); process.exit(1) }
const nf = process.argv[3] && process.argv[3] !== '--dry-run' ? path.basename(process.argv[3], '.json') : 'needs'
const out = path.join(D, `renders-${mode}${nf !== 'needs' && mode === 'real' ? '-' + nf : ''}${DRY && mode !== 'dry' ? '-dry' : ''}.jsonl`); fs.writeFileSync(out, '')
let chars = 0
const CAP = Number(process.env.CAP || 6700) - Number(process.env.CHARS_USED || 0) // #390·AQ: Kai's budget for this pass; a real run stops before a slot whose text could push the total past it
for (const s of slots) {
  if (!DRY && chars + s.text.length > CAP) { fs.appendFileSync(out, JSON.stringify({ ...s, ok: false, code: 'BUDGET_STOP', chars }) + '\n'); console.log(s.id, s.role, 'BUDGET_STOP at', chars); continue }
  const a = [path.join(ROOT, 'tools/audio/render.cjs'), '--course', C, '--role', s.role, '--text', s.text, '--job', '#359', '--purpose', `${PURPOSE} — ${s.id.split(':').pop()} ${s.role}`]
  if (s.known) a.push('--known', s.known)
  if (s.lego) a.push('--lego', s.lego)
  if (DRY) a.push('--dry-run')
  let x
  for (let w = 0; ; w++) { // #390·AQ: POPTY_RESTARTING says nothing was done and to send the same call again; wait it out (<=10), never on any other refusal
    try { x = JSON.parse(execFileSync('node', a, { env: { ...process.env, AGENT_ID: 'kai-359-ara-lb-again' }, encoding: 'utf8', timeout: 180000 })) } catch (e) { x = { ok: false, error: String(e.stdout || e.message).slice(0, 800) } }
    if (w >= 10 || !/"code": "POPTY_RESTARTING"/.test(x.error || '')) break
    // wait WITHOUT calling the route (a refused call counts as recent work and keeps the restart from going quiet)
    console.log('POPTY_RESTARTING, waiting for the drain to end')
    for (let i = 0; i < 60 && /DRAINING|BUSY/.test(execFileSync('node', [path.join(ROOT, 'tools/deploy/restart-hold.cjs'), 'status'], { encoding: 'utf8' })); i++) execFileSync('sleep', ['30'])
    execFileSync('sleep', ['30'])
  }
  const c = x.wouldSpendChars ?? x.charsSpent ?? 0; chars += c || 0
  fs.appendFileSync(out, JSON.stringify({ ...s, ...x }) + '\n')
  console.log(s.id.split(':').pop(), s.role, x.ok ? `${x.source || ''} ${x.audioId || ''} ${c}` : `REFUSED ${x.code || ''} ${(x.error || '').slice(0, 160)}`)
}
console.log(`slots ${slots.length}, chars ${chars}`)
