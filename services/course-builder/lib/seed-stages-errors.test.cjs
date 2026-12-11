// Regression (link 5e, eng_v5_for_ita S4): a ZUT hold-out arrives under `warnings`; the retry feedback must name it.
import { describe, it, expect } from 'vitest'
const { errorsOf } = require('./seed-stages.cjs')

describe('errorsOf', () => {
  const body = {
    error: 'Validation failed',
    errors: [{ type: 'build_use', message: 'S0004L01: BUILD: need 3+, got 0' }],
    warnings: [
      { type: 'zut_phrase', collisions: [{ known: 'puoi parlare', existing_target: 'you can speak', existing_seed: 2, new_target: 'can you speak' }] },
      { type: 'build_known_word_unchecked', detail: 'noise' },
    ],
  }
  it('carries phrase-ZUT hold-outs into the retry feedback', () => {
    const out = errorsOf(body)
    expect(out.some((l) => l.includes('BUILD: need 3+'))).toBe(true)
    expect(out.some((l) => l.includes('"puoi parlare" already maps to "you can speak" (S2)') && l.includes('"can you speak"'))).toBe(true)
  })
  it('ignores other warnings', () => {
    expect(errorsOf(body).some((l) => l.includes('noise'))).toBe(false)
  })
})

describe('reuseHints', () => {
  const { reuseHints } = require('./seed-stages.cjs')
  const seed = { seed_number: 4, known_text: 'Puoi ripetere, per favore?', target_text: 'Can you repeat that, please?' }
  it('names an earlier multi-word LEGO the seed contains on both sides', () => {
    const h = reuseHints(seed, [{ known_text: 'puoi ripetere', target_text: 'can you repeat that' }, { known_text: 'aspetta', target_text: 'wait' }])
    expect(h).toHaveLength(1)
    expect(h[0]).toContain('Reuse "puoi ripetere" = "can you repeat that"')
  })
  it('stays silent when only one side matches or the match is a word fragment', () => {
    expect(reuseHints(seed, [{ known_text: 'puoi ripetere', target_text: 'you can repeat' }])).toEqual([])
    expect(reuseHints(seed, [{ known_text: 'uoi ripet', target_text: 'an you repeat' }])).toEqual([])
  })
})
