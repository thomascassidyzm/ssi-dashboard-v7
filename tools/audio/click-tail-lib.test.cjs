import { describe, it, expect } from 'vitest'
const { classify, repair, releases, SR } = require('./click-tail-lib.cjs')

// 400 ms of tone, 60 ms of near-silence, a 25 ms burst, 40 ms of near-silence.
const clip = () => {
  const x = new Float32Array(SR * 0.525)
  for (let i = 0; i < x.length; i++) {
    const t = i / SR, s = Math.sin(2 * Math.PI * 200 * t)
    x[i] = t < 0.4 ? 0.3 * s : t >= 0.46 && t < 0.485 ? 0.6 * s : 0.001 * s
  }
  return x
}

describe('click-tail', () => {
  it('finds the burst and silences it without touching the speech', () => {
    const x = clip(), { verdict, burst } = classify(x, 'prêt')
    expect(verdict).toBe('click')
    const y = repair(x, burst.cutSample)
    expect(Array.from(y.slice(0, SR * 0.4))).toEqual(Array.from(x.slice(0, SR * 0.4)))
    expect(classify(y, 'prêt').verdict).toBe('clean')
  })
  it('holds a burst on a word that ends in a released consonant', () => {
    expect(classify(clip(), 'avec').verdict).toBe('held')
    expect(releases('prêt')).toBe(false)
  })
  it('holds French plural and verb endings, and Korean final stops', () => {
    for (const t of ['minutes', 'aides', 'battent']) expect(releases(t, 'fra')).toBe(true)
    for (const t of ['밥', '있', '좋']) expect(releases(t, 'kor')).toBe(true)
    for (const t of ['사람', '사람이', '강']) expect(releases(t, 'kor')).toBe(false)
  })
})

describe('click-tail-fix pending', () => {
  const { pending } = require('./click-tail-fix.cjs')
  const list = [{ audio_id: 'a', role: 'target2' }, { audio_id: 'a', role: 'target2' }, { audio_id: 'b', role: 'target2' }, { audio_id: 'c', role: 'target1' }]
  it('takes each clip once, skips swapped ones, and takes an undone one again', () => {
    expect(pending(list, [{ kind: 'swap', oldId: 'b' }], 'target2').map((r) => r.audio_id)).toEqual(['a'])
    expect(pending(list, [{ kind: 'swap', oldId: 'b' }, { kind: 'undo', oldId: 'b' }], 'target2').map((r) => r.audio_id)).toEqual(['a', 'b'])
  })
})
