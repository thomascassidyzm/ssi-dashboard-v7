#!/usr/bin/env node
'use strict'
// cs #316: compare the live script-view JSON (live/S*.json, fetched through Popty) with #309's 03:30Z texts. PURE: reads files only.
const fs = require('fs'), path = require('path'), D = __dirname
const flags = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(D, 'flags-309.json'), 'utf8')).map((f) => [f.id, f]))
const ROWS = ['S0025L02U06','S0268L01U06','S0277L01U06','S0521L02U06','S0603L01U07','S0228L01U05',
 'S0211L01U07','S0410L01U02','S0454L04U04','S0462L02U02','S0470L02U02','S0499L02U05','S0589L01U05','S0595L01U04',
 'S0661L02U03','S0661L02U05','S0662L01B03','S0662L01U02','S0662L01U03','S0662L01U04','S0664L01U05']
const live = {}, legos = {}
for (const f of fs.readdirSync(path.join(D, 'live')).filter((f) => /^S\d+\.json$/.test(f))) {
  for (const s of JSON.parse(fs.readFileSync(path.join(D, 'live', f), 'utf8')).seeds) for (const l of s.legos) {
    legos[l.lego_id] = l
    for (const p of l.phrases) { const m = String(p.id).match(/:(S\d{4}L\d{2}[A-Z]\d{2})$/); if (m) live[m[1]] = { ...p, lego_id: l.lego_id } }
  }
}
const out = { rows: {}, legos: {} }
for (const id of ROWS) {
  const f = flags[id], p = live[id]
  const st = !p ? 'MISSING' : !f ? 'NO_PLAN_TEXT' : (p.known_text === f.known && p.target_text === f.target && p.lego_id === f.lego) ? 'MATCH' : 'MISMATCH'
  out.rows[id] = { st, live: p && { k: p.known_text, t: p.target_text, lego: p.lego_id, a: [p.known_audio_uuid, p.target1_audio_uuid, p.target2_audio_uuid] }, plan: f && { k: f.known, t: f.target, lego: f.lego } }
  console.log(st.padEnd(9), id, p ? `| ${p.known_text} | ${p.target_text} | clips ${[p.known_audio_uuid, p.target1_audio_uuid, p.target2_audio_uuid].map((x) => x ? 'y' : '-').join('')}` : '')
  if (st === 'MISMATCH') console.log('   plan:', f.known, '|', f.target, '|', f.lego)
}
for (const [lid, l] of Object.entries(legos)) {
  const bu = l.phrases.filter((p) => /[BU]\d{2}$/.test(p.id)), b = bu.filter((p) => /B\d{2}$/.test(p.id)).length
  const silent = bu.filter((p) => !p.known_audio_uuid || !p.target1_audio_uuid || !p.target2_audio_uuid).map((p) => p.id.split(':')[1])
  out.legos[lid] = { is_new: l.is_new, B: b, U: bu.length - b, silent, k: l.known_text, t: l.target_text }
}
for (const lid of ['S0025L02','S0025L03','S0268L01','S0268L02','S0277L01','S0277L02','S0521L02','S0521L03','S0603L01','S0603L02','S0228L01','S0228L02',
 'S0211L01','S0410L01','S0454L04','S0462L02','S0470L02','S0499L02','S0589L01','S0595L01','S0661L02','S0662L01','S0664L01']) {
  const x = out.legos[lid]; console.log(lid, x ? `new=${x.is_new} B${x.B} U${x.U} silent[${x.silent}] ${x.k} | ${x.t}` : 'NOT FOUND')
}
fs.writeFileSync(path.join(D, process.argv[2] || 'live-compare.json'), JSON.stringify(out, null, 1))
