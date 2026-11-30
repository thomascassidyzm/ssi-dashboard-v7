/**
 * seed_legos on the phrase v4 door (cs #728) — the rule as living documentation.
 *
 * Field absent  -> nothing moves: no seed LEGOs, the hold key is the old key.
 * Field present -> the seed's EARLIER unsaved LEGOs count as known (canon P2: never a later
 *                  sibling), and nothing outside the seed's own target sentence gets in.
 *
 * Run: npx vitest run services/course-builder/lib/phrase-generation-v4.seed-legos
 */

import { describe, it, expect } from 'vitest'

const { parseSeedLegos, seedLegosProblem } = require('./phrase-generation-v4.cjs')
const { holdKey } = require('./phrase-holds.cjs')

// slk_for_eng seed 53, the case that opened this.
const data = {
  seeds: [{ seed_number: 53, known_text: 'She wanted to put his letter in her bag.', target_text: 'Chcela dať jeho list do svojej tašky.' }],
  legos: [],
}
const L1 = { lego_index: 1, known: 'she wanted', target: 'chcela', type: 'A' }
const L2 = { lego_index: 2, known: 'to put', target: 'dať', type: 'A' }

describe('field absent: unchanged', () => {
  it('no seed_legos means no seed LEGOs', () => {
    expect(parseSeedLegos(undefined, { seed: 53, lego: 4 })).toEqual({ seedLegos: null })
    expect(parseSeedLegos([], { seed: 53, lego: 4 })).toEqual({ seedLegos: null })
  })
  it('the hold key is the old key', () => {
    const p = { known: 'in her bag', target: 'do svojej tašky' }
    expect(holdKey('slk_for_eng', 53, 4, p)).toBe('slk_for_eng:S53L4:in her bag|do svojej tašky')
    expect(holdKey('slk_for_eng', 53, 4, p, null)).toBe(holdKey('slk_for_eng', 53, 4, p))
  })
})

describe('field present: earlier same-seed LEGOs count as known', () => {
  it('accepts earlier LEGOs that lie in the seed', () => {
    const { seedLegos, error } = parseSeedLegos([L2, L1], { seed: 53, lego: 4 })
    expect(error).toBeUndefined()
    expect(seedLegos.map((l) => l.lego_index)).toEqual([1, 2])
    expect(seedLegosProblem(seedLegos, data, 53)).toBeNull()
  })
  it('a request with seed_legos is not blocked by a hold made without them', () => {
    const p = { known: 'in her bag', target: 'do svojej tašky' }
    const { seedLegos } = parseSeedLegos([L1, L2], { seed: 53, lego: 4 })
    expect(holdKey('slk_for_eng', 53, 4, p, seedLegos)).not.toBe(holdKey('slk_for_eng', 53, 4, p))
  })
  it('refuses a later or equal sibling (no forward references)', () => {
    expect(parseSeedLegos([{ ...L1, lego_index: 4 }], { seed: 53, lego: 4 }).code).toBe('BAD_SEED_LEGOS')
    expect(parseSeedLegos([{ ...L1, lego_index: 5 }], { seed: 53, lego: 4 }).code).toBe('BAD_SEED_LEGOS')
  })
  it('refuses another seed, a duplicate, a bad shape', () => {
    expect(parseSeedLegos([{ ...L1, seed_number: 52 }], { seed: 53, lego: 4 }).code).toBe('BAD_SEED_LEGOS')
    expect(parseSeedLegos([L1, L1], { seed: 53, lego: 4 }).code).toBe('BAD_SEED_LEGOS')
    expect(parseSeedLegos({ lego_index: 1 }, { seed: 53, lego: 4 }).code).toBe('BAD_SEED_LEGOS')
    expect(parseSeedLegos([{ lego_index: 1, known: 'x' }], { seed: 53, lego: 4 }).code).toBe('BAD_SEED_LEGOS')
  })
  it('refuses words that are not in the seed, and a clash with a saved LEGO', () => {
    const { seedLegos: foreign } = parseSeedLegos([{ lego_index: 1, known: 'to read', target: 'čítať' }], { seed: 53, lego: 4 })
    expect(seedLegosProblem(foreign, data, 53)).toMatch(/not in seed 53/)
    const saved = { ...data, legos: [{ seed_number: 53, lego_index: 1, known_text: 'she wanted', target_text: 'chcela' }] }
    const { seedLegos: clash } = parseSeedLegos([{ lego_index: 1, known: 'she wanted', target: 'dať' }], { seed: 53, lego: 4 })
    expect(seedLegosProblem(clash, saved, 53)).toMatch(/contradicts the saved/)
  })
})
