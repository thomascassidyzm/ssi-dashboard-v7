// cs #484·AQ — the text-mismatch warning is a warning only: pure rule + the per-request reader never throws.
const { describe, it, expect } = require('vitest')
const { textMismatch, textMismatchFor } = require('./render-text-mismatch.cjs')

describe('textMismatch', () => {
  it('flags different words as a mismatch', () => {
    expect(textMismatch({ stored: 'I am practising', requested: 'I am practicing' })).toMatchObject({ kind: 'mismatch', stored: 'I am practising', requested: 'I am practicing' })
  })
  it('labels a deliberate spoken form as spoken_hint, not a mismatch', () => {
    expect(textMismatch({ stored: 'practising', requested: 'practising', spoken: 'practicing', via: 'spokenText' })).toMatchObject({ kind: 'spoken_hint', spoken: 'practicing' })
  })
  it('ignores whitespace-only differences', () => {
    expect(textMismatch({ stored: 'a  b', requested: ' a b ' })).toBe(null)
  })
  it('says no_row when no row holds the words', () => {
    expect(textMismatch({ stored: null, requested: 'x', found: false })).toMatchObject({ kind: 'no_row', stored: null })
  })
})

describe('textMismatchFor', () => {
  it('reads the re-record row text and the caller\'s spokenText', async () => {
    const deps = { loadClip: async () => ({ id: 'A1', course_code: 'c', text: 'stored words' }) }
    const out = await textMismatchFor({ courseCode: 'c', role: 'target1', text: 'other words', replaceAudioId: 'A1' }, { spokenText: 'said' }, deps)
    expect(out).toMatchObject({ kind: 'mismatch', stored: 'stored words', requested: 'other words', spoken: 'said', via: 'spokenText' })
  })
  it('never throws: a failed lookup is reported as unchecked', async () => {
    const out = await textMismatchFor({ courseCode: 'c', role: 'known', text: 'x' }, {}, { slotText: async () => { throw new Error('down') } })
    expect(out).toMatchObject({ kind: 'unchecked' })
  })
})
