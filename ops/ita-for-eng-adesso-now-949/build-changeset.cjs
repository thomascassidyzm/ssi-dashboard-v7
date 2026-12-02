// cs #953: writes the changeset file for the 18 adesso rows from rows.json + renders.jsonl (no DB access; the applier is tools/changeset/apply-changeset.cjs)
const fs = require('fs'), path = require('path'), cs = require('../../services/shared/changeset.cjs')
const D = __dirname
const rows = JSON.parse(fs.readFileSync(path.join(D, 'rows.json'), 'utf8'))
const clip = new Map(fs.readFileSync(path.join(D, 'renders.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.text, r.audioId]))
const ops = []
for (const r of rows) {
  const id = clip.get(r.to_known); if (!id) throw new Error('no clip for ' + r.to_known)
  ops.push({ op: 'phrase.update', phrase_id: r.id, set: { known_text: r.to_known }, expect: { known_text: r.from_known, target_text: r.target } })
  ops.push({ op: 'audio.link', target: 'phrase', phrase_id: r.id, slot: 'known', audio_id: id })
}
cs.write(path.join(D, 'adesso-now.changeset.jsonl'), { course: 'ita_for_eng', id: 'ita_for_eng-953-adesso-now', job: '#953 (Kai YES 2 Dec 13:06Z, audit d/db923b9c Q19)', why: 'adesso rows: English "right now" -> "now" (adesso = now, seed 1; subito = right now, seed 489); new known clips linked', source: 'rows.json + renders.jsonl' }, ops)
console.log(ops.length, 'ops')
