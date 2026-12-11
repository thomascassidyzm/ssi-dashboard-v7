import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const P = require('./l1-profile.cjs')

describe('spokenPromptRules (link 5e, ita S3/S4 "puoi …" ZUT)', () => {
  it('carries the Italian profile question + pro-drop rules into the decompose prompt', () => {
    const text = P.profileHookText(P.loadProfile('eng_v5_for_ita'))
    expect(text).toMatch(/questions: Keep declarative word order/)
    expect(text).toMatch(/pro_drop: Drop the subject pronoun/)
    expect(text).toMatch(/never also write the statement reading/)
  })
  it('adds nothing where the profile has no such question rule (Chinese keys unchanged)', () => {
    const p = P.loadProfile('eng_v5_for_zho')
    expect(P.spokenPromptRules(p)).toEqual([])
    expect(P.profileHookText(p)).not.toMatch(/Known-side prompt rules/)
  })
})
