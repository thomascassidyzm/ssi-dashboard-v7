#!/usr/bin/env node
'use strict'
// cs #306·AO: listening page of every clip this job made (renders.jsonl). Pattern of ops/318-deu-card7-baskets/listen.cjs:
// renders.jsonl carries no s3Key, so each clip is asked of Popty's render route again — a library hit, 0 chars, same
// audioId — and the key it answers is fetched from the audio bucket. STOPS on the first answer that is not the same clip
// or that spent characters (never a second render). Files land in $CS_SCRATCH/listen; the page is made by clip-page.cjs.
//   node listen.cjs [--limit N]   → listen-spec.json + the page url
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process')
const D = __dirname, COURSE = 'deu_for_eng', AGENT = 'kai-306-deu-untaught'
const VOICE = { known: 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9', target1: 'cartesia_b9de4a89-2257-424b-94c2-db18ba68c81a', target2: 'cartesia_afa425cf-5489-4a09-8a3f-d3cb1f82150d' }
const lim = process.argv.includes('--limit') ? Number(process.argv[process.argv.indexOf('--limit') + 1]) : Infinity
const R = fs.readFileSync(path.join(D, 'renders.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
// knownText for target lookups: from every plan this job used
const known = new Map()
const addPlan = (f) => { if (!fs.existsSync(path.join(D, f))) return; const j = JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')); const rows = Array.isArray(j) ? j : j.rows || []
  for (const e of rows) if (e.after) known.set(e.after.target, e.after.known)
  for (const l of j.new_legos || []) { known.set(l.target, l.known); for (const r of l.rows || []) known.set(r.target, r.known) } }
;['plan.json', 'replan2-plan.json', 'fu-audio-plan.json', 's83-audio-plan.json'].forEach(addPlan)
// evidence folder: $CS_SCRATCH is swept between turns (it was, mid-run, 3 Dec)
const dir = path.join(process.env.HOME, 'ssi-evidence/ssi-dashboard-v7/ops/306-deu-untaught-words/listen'); fs.mkdirSync(dir, { recursive: true })
;(async () => {
  const clips = []; let n = 0
  for (const r of R) {
    if (n++ >= lim) break
    const body = { courseCode: COURSE, role: r.role, text: r.text, purpose: `cs #306 listening page lookup ${r.id}`, ...(VOICE[r.role] ? { voiceId: VOICE[r.role] } : {}), ...(r.role.startsWith('target') ? { knownText: known.get(r.text) || '' } : {}), ...(/^S\d{4}L\d\d$/.test(r.id) ? { legoId: r.id } : {}) }
    const res = await fetch('http://localhost:3470/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body) })
    const b = await res.json().catch(() => ({}))
    if (b.audioId !== r.audioId || (b.charsSpent || 0) > 0) { console.log('STOP: lookup is not the same clip', r.id, r.role, res.status, b.audioId, r.audioId, b.code || '', 'chars', b.charsSpent); process.exitCode = 2; break }
    const f = path.join(dir, `${r.id}-${r.role}.mp3`)
    if (!fs.existsSync(f)) { const a = await fetch(`https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/${b.s3Key}`); if (!a.ok) { console.log('fetch', a.status, b.s3Key); continue } fs.writeFileSync(f, Buffer.from(await a.arrayBuffer())) }
    clips.push({ label: `${r.id} ${r.role} — ${r.text} · clip ${r.audioId} · UNHEARD`, file: f })
  }
  console.log('clips', clips.length, 'of', R.length)
  if (process.exitCode || clips.length < Math.min(lim, R.length)) return
  const spec = { title: `deu_for_eng untaught-word fix (cs #306) — ${clips.length} new clips, UNHEARD`, intro: 'Every clip this job recorded: reworded and new practice rows (German voice 1, voice 2, English) and the new LEGO intros. Nobody has listened yet.', review: true, clips }
  fs.writeFileSync(path.join(D, 'listen-spec.json'), JSON.stringify({ ...spec, clips: spec.clips.map((c) => ({ ...c, file: path.basename(c.file) })) }, null, 1))
  const sf = path.join(dir, 'spec.json'); fs.writeFileSync(sf, JSON.stringify(spec))
  if (lim === Infinity) console.log(execFileSync('node', [path.join(process.env.HOME, 'command-surface/tools/clip-page.cjs'), sf], { encoding: 'utf8' }))
})()
