/** tools/audio/slot-text-census.cjs — the pure classifier. Written case: cs #290, the fra "le français" pair. */
import { describe, it, expect } from 'vitest'
import census from './slot-text-census.cjs'
const { classify, judgeRow } = census

describe('slot text census classify', () => {
  it('catches the reported fra pair as a missing word', () => {
    expect(classify("j'apprends français en ce moment", "j'apprends le français en ce moment")).toMatchObject({ cls: 'word', words: ['le'] })
  })
  it('folds case and apostrophe shape, and treats a "?" difference as punctuation', () => {
    expect(classify('J’apprends', "j'apprends").cls).toBe('same')
    expect(classify('tu viens ?', 'tu viens').cls).toBe('punct')
  })
  it('calls agreement endings gender, not a defect', () => {
    expect(classify('je suis sûre', 'je suis sûr').cls).toBe('gender')
    expect(classify('estoy cansada', 'estoy cansado').cls).toBe('gender')
  })
  it('ranks a row by its worst comparison', () => {
    expect(judgeRow({ target_text: 'a b c', t1_text: 'a b c', t2_text: 'a c' }).cls).toBe('word')
  })
})
