// Writes pod-picks-undo.json from two saved Popty answers. Files only: calls nothing, writes nothing live.
// node ops/voice-casting/87/build-pod-picks-undo.cjs <pod-voices.json> <languages.json>
const fs = require('fs'), path = require('path')
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const pod = read(process.argv[2]), cast = read(process.argv[3])
const settled = read(path.join(__dirname, '../978/cast-settled.json')).languages
const FIN = { m: 'cartesia_8ccd7fcd-846a-4594-bde2-5feec2cba73a', f: 'cartesia_2835e382-643b-4ac6-8f6c-74df549a7ad0' }
const rows = []
for (const lang of ['nld', 'tur', 'pol', 'swe', 'tha', 'dan', 'heb', 'ron', 'fin']) {
  const view = pod.languages.find((l) => l.language === lang)
  const phrase = cast.languages.find((l) => l.code === lang)
  for (const g of ['m', 'f']) {
    const want = lang === 'fin' ? FIN[g] : settled[lang].target[g].voiceId
    const live = phrase.slots[g][0]
    if (live.voiceId !== want) throw new Error(`${lang} ${g}: live phrase voice ${live.voiceId} is not ${want}`)
    const slot = view.slots.find((s) => s.gender === g)
    const previous = (slot && slot.pick) || null
    if (previous) throw new Error(`${lang} ${g}: a pod pick already exists; its restore must be a PUT, write it by hand`)
    const url = `/api/voicelab/pod-voices/${lang}/pick`
    rows.push({
      key: `pod_voice_picks.${lang}.${g}`,
      when: lang === 'nld' ? 'on the go, with a slot from #528' : '30 December at the earliest, on its own go',
      previous,
      phraseCastNote: live.notes,
      podCastNow: slot ? slot.cast.map((c) => `${c.voice.provider}:${c.voice.voice_id} ${c.voice.name}`) : [],
      apply: { method: 'PUT', path: url, body: { gender: g, voice: { provider: 'cartesia', voice_id: want.replace(/^cartesia_/, ''), name: live.voiceName }, expect: null } },
      restore: { method: 'DELETE', path: `${url}?gender=${g}`, body: null },
    })
  }
}
fs.writeFileSync(path.join(__dirname, 'pod-picks-undo.json'), JSON.stringify({
  status: 'PREPARED, NOTHING WRITTEN LIVE',
  readFrom: { podVoicesBuiltAt: pod.builtAt, languagesBuiltAt: cast.builtAt },
  notes: [
    'No language here has a pod pick today, so every restore is a DELETE: it removes that gender, and the language key once both are gone.',
    'DELETE has no guard: check the live pick is still the one applied here before restoring, or it removes a later choice.',
    'expect:null makes the PUT refuse (409 PICK_MOVED) if anyone has saved a pick since this was read.',
    'Each write rewrites the whole pod_voice_picks setting: one at a time, with nobody else saving a pod pick.',
    'The PUT answers with the pick re-read from the database: that is the read-back.',
    'voice_id is bare (no cartesia_ prefix), like every pick already live: pod-rerecord.cjs adds the prefix itself.',
  ],
  rows,
}, null, 2) + '\n')
console.log(rows.length, 'rows')
