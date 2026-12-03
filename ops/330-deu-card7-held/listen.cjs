#!/usr/bin/env node
'use strict'
// cs #330: listening page of every clip this job put on a written row (target1 + target2 + known). s3Key comes from the
// render answer (renders.jsonl); clips rendered before s3Key was logged are asked of the render route again (library
// hit, 0 chars). Files land in $CS_SCRATCH/listen; the page is made by ~/command-surface/tools/clip-page.cjs.
//   node listen.cjs   → listen-spec.json + prints the clip-page command's output
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process')
const D = __dirname, COURSE = 'deu_for_eng', AGENT = 'kai-330-deu-card7-held'
const VOICE = { known: 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9', target1: 'cartesia_b9de4a89-2257-424b-94c2-db18ba68c81a', target2: 'cartesia_afa425cf-5489-4a09-8a3f-d3cb1f82150d' }
const PLAN = JSON.parse(fs.readFileSync(path.join(D, 'plan-run.json'), 'utf8'))
const rd = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
const R = [...rd(path.join(D, '../318-deu-card7-baskets/renders.jsonl')), ...rd(path.join(D, 'renders.jsonl'))]
const dir = path.join(process.env.CS_SCRATCH, 'listen'); fs.mkdirSync(dir, { recursive: true })
;(async () => {
  // rows this job wrote = plan edit/add rows live now with the planned text (read through Popty)
  const S = await (await fetch(`http://localhost:3470/api/production/${COURSE}/seeds`, { headers: { 'x-agent-id': AGENT } })).json()
  const live = new Map(); for (const s of S.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) live.set(p.id.split(':')[1], p)
  const written = new Set(PLAN.ops.filter((o) => o.action !== 'del' && live.get(o.id) && live.get(o.id).target_text === o.target).map((o) => o.id))
  const clipsOut = []
  for (const o of PLAN.ops.filter((x) => x.action !== 'del' && written.has(x.id))) for (const role of ['target1', 'target2', 'known']) {
    const text = role === 'known' ? o.known : o.target
    let r = R.find((x) => x.role === role && x.text === text)
    if (!r) continue
    let key = r.s3Key
    if (!key) {
      const res = await fetch('http://localhost:3470/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify({ courseCode: COURSE, role, text, ...(role === 'known' ? {} : { voiceId: VOICE[role] }), purpose: `cs #330 listening page lookup ${o.id}`, ...(role === 'known' ? {} : { knownText: o.known }) }) })
      const b = await res.json(); if (b.audioId !== r.audioId) { console.log('lookup differs', o.id, role, b.audioId, r.audioId, b.code || ''); continue } key = b.s3Key
    }
    const f = path.join(dir, `${o.id}-${role}.mp3`)
    if (!fs.existsSync(f)) { const res = await fetch(`https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/${key}`); if (!res.ok) { console.log('fetch', res.status, key); continue } fs.writeFileSync(f, Buffer.from(await res.arrayBuffer())) }
    clipsOut.push({ label: `${o.id} ${role} — ${text} · clip ${r.audioId} · UNHEARD`, file: f })
  }
  const spec = { title: `deu_for_eng card 7 held rows (cs #330) — ${clipsOut.length} new clips, UNHEARD`, intro: 'Every clip on the 15 held rows this job added. English = new, in the course voice; German = reused from cs #318 or rendered here. Nobody has listened yet.', clips: clipsOut }
  fs.writeFileSync(path.join(D, 'listen-spec.json'), JSON.stringify({ ...spec, clips: spec.clips.map((c) => ({ ...c, file: path.basename(c.file) })) }, null, 1))
  const sf = path.join(dir, 'spec.json'); fs.writeFileSync(sf, JSON.stringify(spec))
  console.log(execFileSync('node', [path.join(process.env.HOME, 'command-surface/tools/clip-page.cjs'), sf], { encoding: 'utf8' }))
})()
