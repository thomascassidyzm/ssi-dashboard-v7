#!/usr/bin/env node
'use strict'
// cs #931 — build the edit-batch body for POST /api/production/ita_for_jpn/edit-batch from plan.json's rows and the
// clip ids /api/audio/render returned (clips.json: {"<key>": "<audio uuid>"}). No database code: it only writes JSON.
//   build-batch.cjs <clips.json> <out.json>
const fs = require('fs')
const [clipsF, outF] = process.argv.slice(2)
const c = JSON.parse(fs.readFileSync(clipsF, 'utf8'))
const P = (id) => `ita_for_jpn:${id}`
const ph = (id, before, after, extra = {}) => ({ op: 'phrase.update', phrase_id: P(id), expect: before, set: { ...after, ...extra } })
const link = (target, key, slot, audio_id) => ({ op: 'audio.link', target, ...(target === 'lego' ? { lego_id: key } : { phrase_id: P(key) }), slot, audio_id })
const ops = [
  // pair 1 — iniziare a: LEGO gloss 〜し始める, its debut BUILD row, its intro. S0081L01 had no linked intro (the read route fell
  // back to clip 8cfdce86 '開始する …', keyed to the LEGO): link the existing '始める をイタリア語で言うと：' clip so it quotes its LEGO
  { op: 'lego.update', lego_id: 'S0023L01', expect: { known_text: '始める', target_text: 'iniziare a', known_audio_id: '7a777ca2-a4d6-4507-970c-3a8be6e530b3', presentation_audio_id: 'c8072e64-6916-4025-9a2f-bb9f8d8bd783' }, set: { known_text: '〜し始める' } },
  link('lego', 'S0023L01', 'known', c.shihajimeru_known),
  link('lego', 'S0023L01', 'presentation', c.intro_S0023L01),
  ph('S0023L01B01', { known_text: '始める', target_text: 'iniziare a', known_audio_id: '7a777ca2-a4d6-4507-970c-3a8be6e530b3' }, { known_text: '〜し始める' }),
  link('phrase', 'S0023L01B01', 'known', c.shihajimeru_known),
  { op: 'lego.update', lego_id: 'S0081L01', expect: { known_text: '始める', target_text: 'iniziare', presentation_audio_id: null }, set: { presentation_audio_id: 'c8072e64-6916-4025-9a2f-bb9f8d8bd783' } },
  // pair 2 — italiano / l'italiano: context (話す = parlare italiano)
  ph('S0028L02U02', { known_text: 'できるだけ早くイタリア語を学びたいです。', target_text: 'voglio imparare italiano il prima possibile', known_audio_id: 'e204cf70-20d1-4433-83e7-e29815ac49f1', target1_audio_id: '9bd0da70-ad45-4d63-a024-e078037fd269', target2_audio_id: '8fa6b49b-2c43-4886-8ccd-d382382879aa' },
    { known_text: 'できるだけ早くイタリア語を話したいです。', target_text: 'voglio parlare italiano il prima possibile' }),
  link('phrase', 'S0028L02U02', 'known', c.S0028L02U02_known),
  link('phrase', 'S0028L02U02', 'target1', c.S0028L02U02_t1),
  link('phrase', 'S0028L02U02', 'target2', c.S0028L02U02_t2),
  // pair 3 — più tempo / avere più tempo: 〜する必要があります with the LEGO's 持つ
  ph('S0063L02U01', { known_text: 'もっと時間が必要です。', target_text: 'ho bisogno di avere più tempo', known_audio_id: '45d61ad6-fbf6-4f1e-b3da-ef31a47176b4' }, { known_text: 'もっと時間を持つ必要があります。' }),
  link('phrase', 'S0063L02U01', 'known', c.S0063L02U01_known),
  // pair 4 — non mi preoccupo / non sono preoccupato: 心配しません / 心配ではありません
  ph('S0191L01U04', { known_text: '全然心配していません。', target_text: 'non mi preoccupo per niente', known_audio_id: '48ec4162-8fc5-48b5-b32b-f84c6d51fff9' }, { known_text: '全然心配しません。' }),
  link('phrase', 'S0191L01U04', 'known', c.S0191L01U04_known),
  ph('S0270L02U04', { known_text: '全然心配していません。', target_text: 'non sono per niente preoccupato', known_audio_id: '48ec4162-8fc5-48b5-b32b-f84c6d51fff9' }, { known_text: '全然心配ではありません。' }),
  link('phrase', 'S0270L02U04', 'known', c.S0270L02U04_known),
]
const missing = ops.filter((o) => o.op === 'audio.link' && !o.audio_id)
if (missing.length) { console.error('missing clip ids for', missing.map((o) => `${o.lego_id || o.phrase_id}:${o.slot}`).join(', ')); process.exit(1) }
fs.writeFileSync(outF, JSON.stringify({ ops }, null, 1))
console.log(ops.length, 'ops ->', outF)
