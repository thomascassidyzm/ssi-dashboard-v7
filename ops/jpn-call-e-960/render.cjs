#!/usr/bin/env node
// jpn call E (cs #960): voice the new rows through the ONE audio route (tools/audio/render.cjs), course cast, one call per
// clip, no retry. Resumable (skips keys already in render-results.jsonl). EXISTS_IN_LANGUAGE = a voice decision: the row is
// held for Kai. 402 / any CAP / NOT_IN_CHAIN / REPEAT stops all audio.
'use strict'
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process')
const D = __dirname, R = path.join(D, '..', '..')
const OUT = path.join(D, 'render-results.jsonl')
const done = new Set(fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l).key) : [])
const csv = fs.readFileSync(path.join(D, 'checked.csv'), 'utf8')
// minimal CSV parse (quoted fields)
const rows = []; { let f = [], cur = '', q = false, rec = []
  for (let i = 0; i < csv.length; i++) { const c = csv[i]
    if (q) { if (c === '"' && csv[i + 1] === '"') { cur += '"'; i++ } else if (c === '"') q = false; else cur += c }
    else if (c === '"') q = true; else if (c === ',') { rec.push(cur); cur = '' } else if (c === '\n') { rec.push(cur.replace(/\r$/, '')); rows.push(rec); rec = []; cur = '' } else cur += c }
  if (cur || rec.length) { rec.push(cur); rows.push(rec) } }
const H = rows.shift(); const obj = r => Object.fromEntries(H.map((h, i) => [h, r[i]]))
const adds = rows.map(obj).filter(x => x.action === 'add' && x.status === 'OK')
let chars = 0, n = 0
for (const [i, x] of adds.entries()) {
  const rowKey = `${x.lego_id}#${i}`
  for (const role of ['known', 'target1', 'target2']) {
    const key = `${rowKey}:${role}`; if (done.has(key)) continue
    const text = role === 'known' ? x.new_known : x.new_target
    const args = [R + '/tools/audio/render.cjs', '--course', 'jpn_for_eng', '--role', role, '--text', text, '--lego', x.lego_id, '--purpose', 'kai call E #960: refill rows (Kai yes 16 Dec)']
    const r = spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...process.env, AGENT_ID: 'kai-jpn-e' } })
    let b = null; try { b = JSON.parse(r.stdout) } catch {}
    const rec = { key, lego: x.lego_id, role, text, exit: r.status, ok: !!(b && b.ok), source: b && b.source, audio_id: b && (b.audioId || b.audio_id || b.id), chars: (b && b.charsSpent) || 0, code: b && b.code, error: b && !b.ok ? String(b.error).slice(0, 300) : (b ? undefined : (r.stdout + r.stderr).slice(-300)) }
    fs.appendFileSync(OUT, JSON.stringify(rec) + '\n'); chars += rec.chars; n++
    if (!rec.ok && (/402|CAP|NOT_IN_CHAIN|REPEAT/.test(String(rec.code)) || rec.exit > 2 && !rec.code)) { console.log(`REFUSED ${rec.code}: stopping audio, a refusal is the answer`); console.log(`calls ${n}, chars ${chars}`); process.exit(2) }
  }
}
console.log(`calls ${n}, chars ${chars}`)
