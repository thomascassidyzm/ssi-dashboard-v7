#!/usr/bin/env node
'use strict'
// cs #316: build links.batch.json from renders.jsonl (PURE). Phrase slots -> audio.link; presentation is bound by the render route itself.
// EXISTS_IN_LANGUAGE refusal on S0228L01U06 known: link the refusal's own male en-GB library clip (Azure Ryan 3124fc17), per brief.
const fs = require('fs'), path = require('path'), D = __dirname
const L = fs.readFileSync(path.join(D, 'renders.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
const FALLBACK = { 'S0228L01U06|known': '3124fc17-0a51-4911-80d2-9a8f8419ecb9' }
const ops = []
for (const x of L) {
  const [id, slot] = x.key.split('|'); if (slot === 'presentation') continue
  const audio = x.res.ok ? x.res.audioId : FALLBACK[x.key]; if (!audio) { console.log('NO CLIP', x.key); continue }
  ops.push({ op: 'audio.link', target: 'phrase', phrase_id: `ara_for_eng:${id}`, slot, audio_id: audio })
}
fs.writeFileSync(path.join(D, 'links.batch.json'), JSON.stringify({ ops, reason: 'cs #316 card 6: link re-said clips (plan cs #309·AO, Kai YES 3 Dec 10:40Z)' }, null, 1))
console.log(ops.length, 'links')
