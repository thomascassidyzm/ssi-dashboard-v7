/** English letters for pod lines (Aran, 2027-01-01): what the writer accepts, and what it refuses. */
import { describe, it, expect } from 'vitest'

const { planLetters } = require('./write-pod-letters.cjs')
const lines = ['இப்போ போறேன்.', 'நன்றி. இப்போ  போறேன்.', null, '']

describe('write-pod-letters', () => {
  it('keeps letters for a line or a piece of one, keyed as the app looks them up', () => {
    const plan = planLetters({ lines, entries: { ' இப்போ  போறேன்.': 'ippō  pōrēn.', 'நன்றி.': 'nandri.' } })
    expect(plan).toEqual({
      letters: { 'இப்போ போறேன்.': 'ippō pōrēn.', 'நன்றி.': 'nandri.' },
      missing: ['நன்றி. இப்போ போறேன்.'],
      refusals: [],
    })
  })

  it('refuses a line the pod does not have, Tamil in the letters, and an empty spelling', () => {
    const { letters, refusals } = planLetters({ lines, entries: { 'வேற.': 'vēra.', 'நன்றி.': 'நன்றி.', 'இப்போ': ' ' } })
    expect(letters).toEqual({})
    expect(refusals).toHaveLength(3)
  })

  it('refuses a file that is not one object', () => {
    expect(planLetters({ lines, entries: [] }).refusals).toHaveLength(1)
  })
})
