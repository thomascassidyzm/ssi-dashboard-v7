#!/usr/bin/env node
// One listening page: second-man / second-woman candidates for Pod 1 (cs #87).
// Set "first" is tur, pol, tha, dan; set "more" is zho, spa, nor, fin.
// Reuses clips that already exist; renders nothing and touches nothing in Popty.
// Usage: CS_CONV_TOKEN=… CS_CONV_ID=… node second-voices-page.cjs <dir of the downloaded course mp3s> <first|more>
'use strict'
const fs = require('fs'), path = require('path')
const dir = process.argv[2], conv_id = process.env.CS_CONV_ID, token = process.env.CS_CONV_TOKEN
const set = process.argv[3]
if (!dir || !conv_id || !token || !['first', 'more'].includes(set)) { console.error('usage: CS_CONV_TOKEN CS_CONV_ID node second-voices-page.cjs <mp3 dir> <first|more>'); process.exit(1) }
const post = async (body, p = '/api/publish-doc') => {
  const r = await fetch('http://localhost:4317' + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-cs-conv': token }, body: JSON.stringify({ ...body, conv_id }) })
  const j = await r.json(); if (!r.ok) throw new Error(`${p} ${r.status} ${JSON.stringify(j)}`); return j
}
const LIKED = 'Your marks, 19 November: round 1 "like", round 2 "not this one".'
const NEW = 'You have not marked this one. The course already has recordings in this voice.'
const FRESH = 'You have not marked this one.'
const FIRST = [
  ['Turkish', 'Şimdi seninle Türkçe konuşmak istiyorum.', [
    ['man', 'Taylan', 'Cartesia, Istanbul', '6635f5a6'], ['man', 'Ahmet', 'Azure, Turkey', 'ahmet.mp3', NEW],
    ['woman', 'Leyla', 'Cartesia, Istanbul', '32eecd82'], ['woman', 'Emel', 'Azure, Turkey', 'emel.mp3', NEW]]],
  ['Polish', 'Nie mogę się doczekać, żeby mówić lepiej.', [
    ['man', 'Marcin', 'Cartesia, Poland', '784ffac8'], ['man', 'Marek', 'Azure, Poland', 'marek.mp3', NEW],
    ['woman', 'Ewa', 'Cartesia, Poland', '843dad31'], ['woman', 'Agnieszka', 'Cartesia, Poland', '172e8363', LIKED], ['woman', 'Zofia', 'Azure, Poland', 'zofia.mp3', NEW]]],
  ['Thai', 'ผมอยากสามารถพูดหลังจากคุณพูดจบ', [
    ['man', 'Chakrit', 'Cartesia, central Thai', '1bcfb5b1'], ['man', 'Somchai', 'Cartesia, central Thai', '1e17c81c', LIKED], ['man', 'Niwat', 'Azure, Thailand', 'niwat.mp3', NEW],
    ['woman', 'Narin', 'Cartesia, central Thai', '43e6ba11'], ['woman', 'Supannee', 'Cartesia, central Thai', '12c66985', LIKED], ['woman', 'Suda', 'Cartesia, central Thai', 'd31c4fd4', LIKED]]],
  ['Danish', 'Hun vil gerne finde ud af hvad svaret er.', [
    ['man', 'Søren', 'Cartesia, Denmark', '7cbfe2ec'], ['man', 'Jeppe', 'Azure, Denmark', 'jeppe.mp3', NEW],
    ['woman', 'Mette', 'Cartesia, Denmark', '748c8ddf'], ['woman', 'Christel', 'Azure, Denmark', 'christel.mp3', NEW]]],
]
const MORE = [
  ['Chinese', '我不想猜明天会发生什么', [
    ['man', 'Hao', 'Cartesia, mainland', 'hao.mp3'], ['man', 'Liu', 'Cartesia, mainland', '25c10e53', FRESH], ['man', 'Jian', 'Cartesia, mainland', '5f667b67', FRESH],
    ['woman', 'Shuwen', 'Cartesia, mainland', 'shuwen.mp3'], ['woman', 'Hua', 'Cartesia, mainland', '37fdf10f', FRESH], ['woman', 'Jing', 'Cartesia, mainland', '55277670', FRESH]]],
  ['Spanish', 'voy a practicar hablando con otra persona', [
    ['man', 'Thiago', 'Cartesia, Spain', 'thiago.mp3'], ['man', 'Rafael', 'Cartesia, Spain', 'f301d27b', FRESH + ' Tom chose him as the second man for Spanish on 11 October.'], ['man', 'Darío', 'Cartesia, Spain', '1ca5eac2', FRESH], ['man', 'Miguel', 'Cartesia, Spain', '2f1de6e3', FRESH],
    ['woman', 'Maite', 'Cartesia, Spain', 'maite.mp3'], ['woman', 'Julia', 'Cartesia, Spain', '30a3b891', FRESH], ['woman', 'Marta', 'Cartesia, Spain', '8c40e636', FRESH]]],
  ['Norwegian', 'Hun ville legge brevet hans i vesken sin.', [
    ['man', 'Erlend', 'Cartesia, Oslo', 'c29ef391'], ['man', 'Finn', 'Azure, Norway', 'finn.mp3', NEW],
    ['woman', 'Kari', 'Cartesia, Oslo', '29d28b47'], ['woman', 'Iselin', 'Azure, Norway', 'iselin.mp3', NEW]]],
  ['Finnish', 'Mä aion yrittää selittää mitä mä tarkoitan', [
    ['man', 'Jari', 'Cartesia, Finland', 'jari.mp3'], ['man', 'Matti', 'Cartesia, Finland', '322afccb', 'You heard this voice on 28 October and chose Jari as the main man.'],
    ['woman', 'Milla', 'Cartesia, Finland', 'milla.mp3'], ['woman', 'Helmi', 'Cartesia, Finland', '07877f40', 'You heard this voice on 28 October and chose Milla as the main woman.']]],
]
const L = set === 'first' ? FIRST : MORE
;(async () => {
  const items = []
  for (const [lang, line, voices] of L) for (const [sex, name, from, clip, mark] of voices) {
    let audio = `/d/${clip}/file`
    if (clip.endsWith('.mp3')) {
      const up = await post({ fileBase64: fs.readFileSync(path.join(dir, clip)).toString('base64'), fileName: clip, title: `Second voices, ${lang}: ${name}`, internal: true })
      if (!up.file || up.file.type !== 'audio/mpeg') throw new Error(`${clip} not served as audio/mpeg`)
      audio = `${up.path}/file`
    }
    const chosen = !mark
    items.push({ id: `${lang}.${sex}.${name}`.toLowerCase(), source: `${lang}, ${sex}: ${chosen ? 'the first voice, for comparison' : 'could be the second ' + sex}`,
      proposed: `${name} (${from})`, note: `${mark ? mark + ' ' : ''}Line: ${line}`, options: chosen ? ['heard'] : ['like', 'no'], audio })
  }
  const page = await post({ title: 'Pod 1 second voices: ' + L.map((l) => l[0]).join(', '), items }, '/api/review-page')
  fs.writeFileSync(path.join(__dirname, set === 'first' ? 'second-voices-page.json' : 'second-voices-page-more.json'), JSON.stringify({ page: page.url.replace(/^.*(?=\/d\/)/, ''), items }, null, 1) + '\n')
  console.log(page.url)
  for (const i of items) console.log(i.id, i.audio)
})().catch((e) => { console.error(e.message); process.exit(1) })
