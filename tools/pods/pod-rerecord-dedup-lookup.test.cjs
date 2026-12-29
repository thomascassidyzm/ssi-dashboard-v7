import { test, expect } from 'vitest'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const { findExistingClip, refuseFiledId } = require('./pod-rerecord.cjs')

// Fake PostgREST: ignores filters (the test pre-filters), honours .range paging at 1000 rows like the real server cap.
const fake = (rows) => { const q = { select: () => q, eq: () => q, order: () => q, range: (a, b) => Promise.resolve({ data: rows.slice(a, b + 1), error: null }) }; return { from: () => q } }
// The same, but honours .eq, for the tests about what is searched for.
const strict = (rows) => {
  const from = () => {
    let left = rows
    const q = { select: () => q, order: () => q, eq: (k, v) => { left = left.filter((r) => r[k] === v); return q },
      range: async (a, b) => ({ data: left.slice(a, b + 1), error: null }), maybeSingle: async () => ({ data: left[0] || null, error: null }) }
    return q
  }
  return { from }
}

test('dedup finds a clip past the first 1000 rows (old ilike lookup truncated there)', async () => {
  const rows = Array.from({ length: 2500 }, (_, i) => ({ id: `id${i}`, text_normalized: `phrase ${i}` }))
  rows[2400] = { id: 'target', text_normalized: 'et vous ?' }
  expect(await findExistingClip(fake(rows), 'fra_for_eng', 'fra', 'et vous ?', 'azure_v')).toMatchObject({ id: 'target' })
})

test('dedup finds a row whose text starts with a non-letter, stored as the DB trigger stores it (leading ¿ kept)', async () => {
  const rows = [{ id: 'q', text_normalized: '¿qué tal?' }]
  expect(await findExistingClip(fake(rows), 'spa_for_eng', 'spa', '¿qué tal?', 'azure_v')).toMatchObject({ id: 'q' })
  expect(await findExistingClip(fake([]), 'spa_for_eng', 'spa', '¿qué tal?', 'azure_v')).toBeNull()
})

test('dedup keeps internal punctuation: "1,5 euros" never reuses a "15 euros" clip', async () => {
  const rows = [{ id: 'fifteen', text_normalized: '15 euros' }]
  expect(await findExistingClip(fake(rows), 'fra_for_eng', 'fra', '1,5 euros', 'azure_v')).toBeNull()
  expect(await findExistingClip(fake([{ id: 'x', text_normalized: '1,5 euros' }]), 'fra_for_eng', 'fra', '1,5 euros.', 'azure_v')).toMatchObject({ id: 'x' })
})

test('dedup searches on the language and voice as the database files them, not as the caller spells them', async () => {
  const row = { id: 'yes', course_code: 'fra_for_eng', role: 'target1', language: 'fra', voice_id: 'azure_fr-FR-DeniseNeural', text_normalized: 'oui' }
  expect(await findExistingClip(strict([row]), 'fra_for_eng', 'fr', 'Oui !', 'fr-FR-DeniseNeural')).toMatchObject({ id: 'yes' })
  await expect(findExistingClip(strict([row]), 'fra_for_eng', 'fr', 'Oui', 'da743a82-ddf2-4d9b-8eb8-ff67ca0b138e')).rejects.toThrow(/provider/)
})

test('an id that is already a filed clip is refused before an upload', async () => {
  await expect(refuseFiledId(strict([{ id: 'filed' }]), 'filed')).rejects.toThrow(/already filed/)
  await refuseFiledId(strict([{ id: 'filed' }]), 'new')
})
