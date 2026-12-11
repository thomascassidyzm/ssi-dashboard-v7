// writeLegoWithPractice against an in-memory store that enforces the debut_keeps_practice rule the way Supabase
// sees it: every call is its own transaction, so the guard judges each LEGO write on its own (link 5e, ita S0004L01).
import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const { writeLegoWithPractice } = require('./debut-write-order.cjs')

function store({ prior, phrases = 0, failPhrases = false, failFinalise = false }) {
  const db = { lego: prior ? { ...prior } : null, phrases, calls: [] }
  const guard = (before, after) => {
    if (after.is_new && !(before && before.is_new) && db.phrases === 0) return { message: 'DEBUT_WITHOUT_PRACTICE: is_new switched on with no practice' }
    return null
  }
  const client = {
    from: () => ({
      upsert: async (row) => {
        db.calls.push(['upsert', row.is_new])
        const err = db.lego ? guard(db.lego, row) : null // an INSERT is a birth: the guard lets it pass
        if (!err) db.lego = { ...db.lego, ...row }
        return { error: err }
      },
      update: (patch) => {
        const q = { eq: () => q, then: (res) => {
          db.calls.push(['finalise', patch.is_new])
          if (failFinalise) return res({ error: { message: 'network' } })
          const err = guard(db.lego, { ...db.lego, ...patch })
          if (!err) Object.assign(db.lego, patch)
          return res({ error: err })
        } }
        return q
      },
    }),
  }
  const writePhrases = async () => { db.calls.push(['phrases']); if (failPhrases) throw new Error('Phrase insert failed: boom'); db.phrases = 5 }
  return { db, client, writePhrases }
}
const legoRow = { course_code: 'eng_v5_for_ita', seed_number: 4, lego_index: 1, known_text: 'puoi ripeterlo', target_text: 'Can you repeat that' }
const args = (s, extra) => ({ legoRow, isDuplicate: false, writePhrases: s.writePhrases, eventId: 'e', legoId: 'S0004L01', ...extra })

describe('writeLegoWithPractice', () => {
  it('the old order is what the guard refuses: non-debut, no practice, switched on first', async () => {
    const s = store({ prior: { is_new: false } })
    const { error } = await s.client.from().upsert({ ...legoRow, is_new: true })
    expect(error.message).toMatch(/DEBUT_WITHOUT_PRACTICE/)
  })
  it('replaces a non-debut empty row with a practised debut: LEGO, phrases, then is_new', async () => {
    const s = store({ prior: { is_new: false } })
    const r = await writeLegoWithPractice(s.client, args(s, { priorIsNew: false }))
    expect(r.staged).toBe(true)
    expect(s.db.calls).toEqual([['upsert', false], ['phrases'], ['finalise', true]])
    expect(s.db.lego.is_new).toBe(true)
  })
  it('the guard still refuses a debut that ends with no practice', async () => {
    const s = store({ prior: { is_new: false } })
    s.writePhrases = async () => { s.db.calls.push(['phrases']) } // writes nothing
    await expect(writeLegoWithPractice(s.client, args(s, { priorIsNew: false }))).rejects.toThrow(/DEBUT_WITHOUT_PRACTICE.*still is_new false/)
    expect(s.db.lego.is_new).toBe(false)
  })
  it('phrase-write failure leaves the prior non-debut flag and names the state', async () => {
    const s = store({ prior: { is_new: false }, failPhrases: true })
    await expect(writeLegoWithPractice(s.client, args(s, { priorIsNew: false }))).rejects.toThrow(/Phrase insert failed.*left a non-debut.*resubmit/)
    expect(s.db.lego.is_new).toBe(false)
    expect(s.db.calls.map((c) => c[0])).toEqual(['upsert', 'phrases'])
  })
  it('finalise failure leaves phrases written, is_new false, and names the LEGO', async () => {
    const s = store({ prior: { is_new: false }, failFinalise: true })
    await expect(writeLegoWithPractice(s.client, args(s, { priorIsNew: false }))).rejects.toThrow(/debut finalise failed.*S0004L01.*resubmit/)
    expect(s.db.phrases).toBe(5)
    expect(s.db.lego.is_new).toBe(false)
  })
  it('every other case keeps the old single upsert (new row, existing debut, duplicate)', async () => {
    for (const [prior, priorIsNew, isDuplicate, flag] of [[null, undefined, false, true], [{ is_new: true }, true, false, true], [{ is_new: true }, true, true, false]]) {
      const s = store({ prior, phrases: prior ? 3 : 0 })
      const r = await writeLegoWithPractice(s.client, args(s, { priorIsNew, isDuplicate }))
      expect(r.staged).toBe(false)
      expect(s.db.calls[0]).toEqual(['upsert', flag])
      expect(s.db.calls.some((c) => c[0] === 'finalise')).toBe(false)
    }
  })
})
