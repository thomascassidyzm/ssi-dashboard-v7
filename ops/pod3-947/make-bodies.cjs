#!/usr/bin/env node
// Pod 3 English stand-in render bodies (cs #947·AO), one JSONL per pod per sex, from the approved files docs/pods/pod3/
// and the declared cast (pod-declared-cast.cjs). Men: Aran PRO clone; women: Catrin's clone (aran-clone-standin.cjs
// POD_STANDIN_VOICE). No I/O beyond reading those and writing the four .jsonl files beside this script.
'use strict'
const fs = require('fs'), path = require('path')
const root = path.join(__dirname, '..', '..')
const { DECLARED_POD_CASTS } = require(path.join(root, 'services/voice-engine/pod-declared-cast.cjs'))
const VOICE = { m: 'cartesia_5b7a17f4-3850-4dee-ab54-2967a9c042ef', f: 'cartesia_130629d3-320c-441b-85a7-cecbd8ad8987' }
for (const d of ['n', 's']) {
  const pod = require(path.join(root, `docs/pods/pod3/pod3-cym_${d}.cjs`))
  const cast = DECLARED_POD_CASTS[`${pod.course}:pod-3`]
  for (const sex of ['m', 'f']) {
    const rows = pod.lines.filter((l) => cast[l.speaker] === sex).map((l) => JSON.stringify({
      courseCode: pod.course, role: 'known', text: l.english, purpose: `Pod 3 ${d === 'n' ? 'North' : 'South'} English stand-in`,
      podSentenceId: `${pod.course}:pod-3:${l.id}`, voiceId: VOICE[sex],
    }))
    fs.writeFileSync(path.join(__dirname, `${d}-${sex === 'm' ? 'men' : 'women'}-bodies.jsonl`), rows.join('\n') + '\n')
    console.log(d, sex, rows.length, rows.reduce((a, r) => a + JSON.parse(r).text.length, 0), 'chars')
  }
}
