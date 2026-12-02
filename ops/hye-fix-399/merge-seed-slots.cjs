#!/usr/bin/env node
'use strict'
// cs #399: put slot-plan's seeds.tsv rows FIRST in live/slots.json as type:'seed' slots (fill.cjs links them by seedNumber).
// Files only. node merge-seed-slots.cjs <plan dir>
const fs = require('fs'); const path = require('path')
const dir = process.argv[2]
const seeds = fs.readFileSync(path.join(dir, 'seeds.tsv'), 'utf8').split('\n').filter(Boolean).map((l) => {
  const [n, role, text] = l.split('\t'); const id = 'S' + String(n).padStart(4, '0')
  return { course: 'hye_for_eng', phraseId: id, row: id, lego: null, seed: Number(n), type: 'seed', role, text, held_text_fix: [], lego_fix_pending: [] }
})
const f = path.join(dir, 'live/slots.json'); const rest = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : []
fs.mkdirSync(path.dirname(f), { recursive: true })
fs.writeFileSync(f, JSON.stringify([...seeds, ...rest.filter((s) => s.type !== 'seed')]))
console.log(JSON.stringify({ seeds: seeds.length, rest: rest.length, chars: [...seeds, ...rest].reduce((n, s) => n + String(s.text).length, 0) }))
