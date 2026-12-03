#!/usr/bin/env node
'use strict'
// cs #316: summarise the read-back (readback/S*.json = Popty script-view after apply). PURE: reads files only.
const fs = require('fs'), path = require('path'), D = __dirname
const ph = {}, legos = {}
for (const f of fs.readdirSync(path.join(D, 'readback')).filter((f) => /\.json$/.test(f)))
  for (const s of JSON.parse(fs.readFileSync(path.join(D, 'readback', f), 'utf8')).seeds) for (const l of s.legos) {
    legos[l.lego_id] = l; for (const p of l.phrases) { const m = String(p.id).match(/:(S\d{4}L\d{2}[A-Z]\d{2})$/); if (m) ph[m[1]] = { ...p, lego: l.lego_id } } }
const WANT = ['S0025L03U06','S0268L02U06','S0277L02U06','S0521L03U06','S0603L02U07','S0228L02U05','S0228L01U06',
 'S0211L01U07','S0410L01U02','S0454L04U04','S0462L02U02','S0470L02U02','S0499L02U05','S0589L01U05','S0595L01U04',
 'S0661L02U03','S0661L02U05','S0662L01B03','S0662L01U02','S0662L01U03','S0662L01U04','S0664L01U05']
const GONE = ['S0025L02U06','S0268L01U06','S0277L01U06','S0521L02U06','S0603L01U07','S0228L01U05']
const lines = [`cs #316 read-back via Popty script-view, ${new Date().toISOString()}. Silent = a B/U row missing known/target1/target2.`, '', '== rows']
for (const id of WANT) { const p = ph[id]; lines.push(p ? `${id} | ${p.known_text} | ${p.target_text} | k ${p.known_audio_uuid} t1 ${p.target1_audio_uuid} t2 ${p.target2_audio_uuid}` : `${id} MISSING`) }
lines.push('', '== old ids (must be gone)'); for (const id of GONE) lines.push(`${id} ${ph[id] ? 'STILL PRESENT: ' + ph[id].known_text : 'gone'}`)
lines.push('', '== touched LEGOs')
for (const lid of ['S0025L02','S0025L03','S0268L01','S0268L02','S0277L01','S0277L02','S0521L02','S0521L03','S0603L01','S0603L02','S0228L01','S0228L02',
 'S0211L01','S0410L01','S0454L04','S0462L02','S0470L02','S0499L02','S0589L01','S0595L01','S0661L02','S0662L01','S0664L01']) {
  const l = legos[lid], bu = l.phrases.filter((p) => /[BU]\d{2}$/.test(p.id)), b = bu.filter((p) => /B\d{2}$/.test(p.id)).length
  const sil = bu.filter((p) => !p.known_audio_uuid || !p.target1_audio_uuid || !p.target2_audio_uuid).map((p) => p.id.split(':')[1])
  lines.push(`${lid} is_new=${l.is_new} B${b} U${bu.length - b} silent ${sil.length ? sil.join(' ') : 0}`)
}
fs.writeFileSync(path.join(D, 'readback.txt'), lines.join('\n') + '\n'); console.log(lines.join('\n'))
