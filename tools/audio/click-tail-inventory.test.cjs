import { describe, it, expect } from 'vitest'
const { queries } = require('./click-tail-inventory.cjs')

describe('click-tail inventory', () => {
  it('only reads', () => {
    for (const q of queries()) expect(q.trim().startsWith('SELECT')).toBe(true)
  })
})
