'use strict'
// cs #911: ita_for_eng — English "going to" over an Italian FUTURE becomes "will" (Kai YES 2 Dec ~12:40Z:
// "Yes, you'd need to edit the seed as well as the lego and phrases here."). Italian is never touched.
// classify(row) → { kind: 'change'|'stare_per'|'k33'|'motion'|'hold', to?, why }
// Contractions follow the LEGO gloss the row drills (K33 "How to apply"): S0024L01 "I won't be able to",
// S0227L02 "he will tell me", S0289L02 "she'll be", S0340L02 "he will be fine", S0508L01 "you'll pay",
// S0270L02 "I'll arrive"; the LEGOs re-glossed here take "what will happen", "what will you do",
// "he will ask you", "what will come", "I heard that you'll pay".
const STARE_PER = /\b(sto|stai|sta|stiamo|state|stanno|stavo|stavi|stava|stavamo|stavate|stavano)\s+per\b/i
// \b does not see à/ò as word characters, so the end is a lookahead.
const FUTURE = /[a-zàèéìòù]+(rò|rai|rà|remo|rete|ranno)(?![a-zàèéìòù])/i
const CONDITIONAL = /\b(sarebbe|sarebbero|avrebbe|avrebbero)\b/i
// Ordered: the longest English first. Applied only to the going-to run that sits over the future verb.
const SUBS = [
  ["I'm not going to be able to", "I won't be able to"],
  ["what are you going to do", 'what will you do'],
  ["what you're going to do", 'what you will do'],
  ['how are you going to pay', 'how will you pay'],
  ["how you're going to pay", "how you'll pay"],
  ["you're going to pay", "you'll pay"],
  ["what's going to happen", 'what will happen'],
  ["what's going to come", 'what will come'],
  ["what's going to", 'what will'],
  ['is going to happen', 'will happen'],
  ['that man is going to tell me', 'that man will tell me'],
  ["he's going to ask you", 'he will ask you'],
  ["he's going to be okay", 'he will be okay'],
  ["she's going to be there", "she'll be there"],
  ["I'm going to be late", "I'll be late"],
  ["I'm going to be busy", "I'll be busy"],
]
const HOLD = {
  S0082: 'Italian is the present (non ti aspetto), not a future and not stare per: "won\'t wait" or keep is Kai\'s call',
  S0155L04B04: 'Italian is the present (ti vedo), not a future and not stare per',
  S0293: '"ha intenzione di" (intends to) is neither a future nor stare per: a gloss for it is Kai\'s call',
  S0294L01U07: '"ho intenzione di" (intend to) is neither a future nor stare per',
  S0294L01U09: '"was going to" over volevo (imperfect of volere): neither conditional nor stavo per — listed for Kai (K33 note)',
  S0660L01B03: '"going to help you all | per aiutarvi": the English has no verb for per; not a future',
}
function classify(r) {
  const short = r.id.replace(/^[a-z_]+:/, '')
  const t = r.target || ''
  for (const [k, why] of Object.entries(HOLD)) if (short === k || short.startsWith(k + 'L') || (k.length === 5 && short === k)) return { kind: 'hold', why }
  if (/\bwas going to|were going to/i.test(r.known)) {
    if (CONDITIONAL.test(t)) return { kind: 'k33', why: 'K33: was going to over the conditional (future-in-the-past)' }
    if (STARE_PER.test(t)) return { kind: 'stare_per', why: 'stava/stavo per' }
    if (/\bgoing to the\b/i.test(r.known)) return { kind: 'motion', why: 'motion (andare)' }
    return { kind: 'hold', why: 'was going to over neither a conditional nor stavo per' }
  }
  if (/\bgoing to (the|that)\b/i.test(r.known) || /going to the shops/.test(r.known)) return { kind: 'motion', why: 'motion: andare / sto andando, not the going-to future' }
  if (/^he liked going|felt like going/.test(r.known)) return { kind: 'motion', why: 'motion (andare)' }
  const fut = FUTURE.test(t)
  if (STARE_PER.test(t) && !fut) return { kind: 'stare_per', why: 'stare per + infinitive: keeps "going to" (#849)' }
  if (!fut && !(r.kind === 'phrase' && /^C\d/.test(short.slice(-3)) && /che cosa/.test(t))) return { kind: 'hold', why: 'Italian is neither a future nor stare per' }
  let to = r.known
  for (const [a, b] of SUBS) to = to.split(a).join(b)
  if (to === r.known) return { kind: 'hold', why: 'future, but no rule for this English: needs a hand fix' }
  if (/going to/.test(to) && !STARE_PER.test(t)) return { kind: 'hold', why: `still says going to after rewrite: "${to}"` }
  return { kind: 'change', to, why: STARE_PER.test(t) ? 'future part only; sto per part keeps going to' : 'Italian future' }
}
module.exports = { classify, SUBS, HOLD, STARE_PER, FUTURE }
