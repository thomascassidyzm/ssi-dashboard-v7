import { describe, it, expect } from 'vitest'
import { nextUnsavedState, unsavedBanner, storageMayNotKeep, GREEN_MS } from './unsaved-banner.js'

describe('red unsaved banner (cs #436)', () => {
  it('stays hidden while uploads just work', () => {
    const s = nextUnsavedState(null, { pendingCount: 3, now: 0 })
    expect(unsavedBanner(s, { pendingCount: 3, now: 0 })).toBe(null)
  })
  it('goes red on the first failure with a live count, then green once all are stored, then clears', () => {
    let s = nextUnsavedState(null, { failed: true, pendingCount: 4, now: 0 })
    expect(unsavedBanner(s, { pendingCount: 4, now: 0 })).toMatchObject({ kind: 'red', head: '4 recordings NOT saved to the server yet.' })
    s = nextUnsavedState(s, { pendingCount: 1, now: 10 })
    expect(unsavedBanner(s, { pendingCount: 1, now: 10 }).head).toBe('1 recording NOT saved to the server yet.')
    s = nextUnsavedState(s, { pendingCount: 0, now: 20 })
    expect(unsavedBanner(s, { pendingCount: 0, now: 21 })).toMatchObject({ kind: 'green' })
    expect(unsavedBanner(s, { pendingCount: 0, now: 20 + GREEN_MS + 1 })).toBe(null)
  })
  it('goes red on opening with takes carried over from an earlier session', () => {
    const s = nextUnsavedState(null, { carriedOver: 2, pendingCount: 2, now: 0 })
    expect(unsavedBanner(s, { pendingCount: 2, now: 0 }).kind).toBe('red')
  })
})

describe('persisted-storage warning', () => {
  it('warns when persisted() is false, private, or the shelf is not persistent', async () => {
    expect(await storageMayNotKeep({ nav: { storage: { persisted: async () => false } } })).toBe(true)
    expect(await storageMayNotKeep({ nav: { storage: { persisted: async () => true } } })).toBe(false)
    expect(await storageMayNotKeep({ nav: { storage: { persisted: async () => true } }, ephemeral: true })).toBe(true)
    expect(await storageMayNotKeep({ nav: { storage: { persisted: async () => true } }, persistent: false })).toBe(true)
    expect(await storageMayNotKeep({ nav: {} })).toBe(false)
  })
})
