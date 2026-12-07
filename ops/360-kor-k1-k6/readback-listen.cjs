#!/usr/bin/env node
'use strict'
// cs #377: read back every K1-K6 plan row through Popty (GET /api/production/kor_for_eng/seeds) and build ONE listen page
// of the clips this job linked (UNHEARD). Pattern from ops/318-deu-card7-baskets/listen.cjs. Read-only.
//   node readback-listen.cjs [--publish]  → readback.json (+ listen-spec.json, page url when --publish)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process')
const D = __dirname, C = 'kor_for_eng', AGENT = 'kai-377'
const P = require('../plans-kai-7dec/kor_for_eng-plan.json').rows
const held = JSON.parse(fs.readFileSync(path.join(D, 'held.json'), 'utf8'))
const R = fs.readFileSync(path.join(D, 'renders-real.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
;(async () => {
  const S = await (await fetch(`http://localhost:3470/api/production/${C}/seeds`, { headers: { 'x-agent-id': AGENT } })).json()
  const live = new Map(); for (const s of S.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) live.set(p.id.split(':')[1], p)
  const out = [], clips = []
  for (const r of P) {
    const p = live.get(r.pid), isHeld = !!held[r.pid]
    const want = r.act === 'DELETE' ? 'gone' : r.act === 'KEEP' || isHeld ? 'as-was' : 'new'
    let state, silent = []
    if (!p) state = 'gone'
    else if (p.known_text === r.known && p.target_text === r.target) state = 'as-was'
    else if (p.known_text === r.nk && p.target_text === r.nt) state = 'new'
    else state = `other: ${p.known_text} | ${p.target_text}`
    if (p) for (const s of ['known', 'target1', 'target2']) if (!p[`${s}_audio_id`]) silent.push(s)
    out.push({ pid: r.pid, act: r.act, held: isHeld, want, state, ok: want === state && (state !== 'new' || !silent.length), silent })
    if (state === 'new') for (const s of ['known', 'target1', 'target2']) {
      if (s === 'known' ? r.nk === r.known : r.nt === r.target) continue
      const x = R.find((y) => y.pid === r.pid && y.role === s && y.ok)
      if (!x || p[`${s}_audio_id`] !== x.audioId) { out[out.length - 1].ok = false; out[out.length - 1].linkMismatch = s; continue }
      clips.push({ pid: r.pid, role: s, text: s === 'known' ? r.nk : r.nt, audioId: x.audioId, s3Key: x.s3Key, source: x.source })
    }
  }
  fs.writeFileSync(path.join(D, 'readback.json'), JSON.stringify(out, null, 1))
  const bad = out.filter((o) => !o.ok)
  console.log('rows', out.length, 'ok', out.length - bad.length, 'bad', bad.length, JSON.stringify(bad).slice(0, 1500))
  console.log('clips', clips.length, 'new renders', clips.filter((c) => c.source === 'rendered').length)
  if (!process.argv.includes('--publish')) return
  const dir = path.join(process.env.CS_SCRATCH, 'listen'); fs.mkdirSync(dir, { recursive: true })
  const seen = new Set(), co = []
  for (const c of clips) {
    if (seen.has(c.audioId)) continue; seen.add(c.audioId)
    const f = path.join(dir, `${c.audioId}.mp3`)
    if (!fs.existsSync(f)) { const res = await fetch(`https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/${c.s3Key}`); if (!res.ok) { console.log('fetch', res.status, c.s3Key); continue } fs.writeFileSync(f, Buffer.from(await res.arrayBuffer())) }
    const who = c.role === 'known' ? 'English' : c.role === 'target1' ? 'Korean voice 1' : 'Korean voice 2'
    co.push({ label: `${c.pid} ${who}: ${c.text} [${c.audioId.slice(0, 8)}, ${c.source === 'rendered' ? 'new render' : 'library clip'}]`, file: f })
  }
  const spec = { title: `kor_for_eng K1-K6 stray 교회가 / 선생님을 (cs #360·AQ → #377) — ${co.length} clips, UNHEARD`, intro: 'UNHEARD. Every distinct clip now on a row this job rewrote (plan d/5d8a0a93, Kai YES 7 Dec 11:30Z). New renders are Cartesia in the course voice; library clips were already recorded for that text.', review: false, clips: co }
  fs.writeFileSync(path.join(D, 'listen-spec.json'), JSON.stringify(spec, null, 1))
  console.log(execFileSync('node', [path.join(process.env.HOME, 'command-surface/tools/clip-page.cjs'), path.join(D, 'listen-spec.json')], { encoding: 'utf8' }))
})()
