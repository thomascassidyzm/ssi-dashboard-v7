'use strict'
// cs #399: one deterministic Eastern Armenian -> Latin romanisation for hye_for_eng's target_text_roman.
// The course's existing romanisations were hand/LLM-made and disagree with their own target text
// (վստահ shown as "vstarovyer"); the learner app shows target_text_roman when it is non-empty, so a
// retranslated row needs a roman that spells the NEW text (services/shared/roman-sync.cjs ROMAN_STALE).
// Scheme = the simple one most of the course's seed romans use ("yes hima uzum yem hayeren khosel kez
// het"): lowercase, no aspiration apostrophes, word-initial ե = ye and ո = vo, ու = u, ը = ə, և = ev.
const MAP = {
  ա: 'a', բ: 'b', գ: 'g', դ: 'd', ե: 'e', զ: 'z', է: 'e', ը: 'ə', թ: 't', ժ: 'zh', ի: 'i', լ: 'l', խ: 'kh',
  ծ: 'ts', կ: 'k', հ: 'h', ձ: 'dz', ղ: 'gh', ճ: 'ch', մ: 'm', յ: 'y', ն: 'n', շ: 'sh', ո: 'o', չ: 'ch',
  պ: 'p', ջ: 'j', ռ: 'r', ս: 's', վ: 'v', տ: 't', ր: 'r', ց: 'ts', փ: 'p', ք: 'k', օ: 'o', ֆ: 'f', և: 'ev'
}
const PUNCT = { '։': '.', '՞': '', '՜': '', '՛': '', '՝': ',', '«': '"', '»': '"', '՚': "'", '․': '.' }
const isArm = (c) => /[Ա-և]/.test(c)

function romanWord (w) {
  const s = w.toLowerCase()
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    const initial = i === 0 || !isArm(s[i - 1])
    if (c === 'ո' && s[i + 1] === 'ւ') { out += 'u'; i++; continue }
    if (c === 'ե' && initial) { out += 'ye'; continue }
    if (c === 'ո' && initial) { out += 'vo'; continue }
    if (c === 'և' && initial) { out += 'yev'; continue }
    if (MAP[c] !== undefined) { out += MAP[c]; continue }
    if (PUNCT[c] !== undefined) { out += PUNCT[c]; continue }
    out += c
  }
  return out
}

/** Romanise a whole target text; "?" is kept, the Armenian question mark ՞ inside a word is dropped and a final "?" added. */
function roman (text) {
  if (!text) return text
  const hadQ = /՞/.test(text) && !/\?\s*$/.test(text)
  let r = String(text).normalize('NFC').split(/(\s+)/).map((t) => /\s/.test(t) ? ' ' : romanWord(t)).join('').replace(/\s+/g, ' ').trim()
  if (hadQ) r = r.replace(/[.]?$/, '?')
  return r
}

module.exports = { roman }
if (require.main === module) console.log(roman(process.argv.slice(2).join(' ')))
