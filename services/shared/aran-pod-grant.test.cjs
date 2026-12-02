// Aran's re-record grant for his own pods (Tom 2026-12-02, r-2026-12-02-aran-can-authorise-re-records-exists). Not run while
// tests are off estate-wide (r-2026-11-03); it is here so the rule is written in code.
import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'
const req = createRequire(import.meta.url)
const { renderApproverOf, aranOwnsPod, tokenGrant } = req('./aran-pod-grant.cjs')
const { approverOf } = req('./human-take-guard.cjs')
const { originMismatch } = req('./approval-origin.cjs')
const { rerecordGranted } = req('./rerecord-gate.cjs')

const ARAN = 'aran:2026-12-02:health pod English re-voice after the #864 recast'
const KAI = 'kai:2026-12-02:anything Kai authorises'
const noRows = { permissions: async () => [] }

describe("Aran's pod grant", () => {
  it('the render route reads aran: as Aran; link-clip / edit-batch (shape-only) still do not', () => {
    expect(renderApproverOf(ARAN)).toBe('aran')
    expect(renderApproverOf(KAI)).toBe('kai')
    expect(approverOf(ARAN)).toBe(null)
  })
  it('aran: must come from Aran\'s seat', () => {
    expect(originMismatch(ARAN, 'aran')).toBe(null)
    expect(originMismatch(ARAN, 'kai')).toMatch(/says aran/)
  })
  it('grants a line of a Welsh pod, and nothing else', async () => {
    expect(aranOwnsPod({ courseCode: 'cym_n_for_eng', podLine: true })).toBe(true)
    expect(aranOwnsPod({ courseCode: 'cym_n_for_eng', podLine: false })).toBe(false)
    expect(aranOwnsPod({ courseCode: 'ita_for_eng', podLine: true })).toBe(false)
    await expect(rerecordGranted({ courseCode: 'cym_n_for_eng', role: 'known', approval: ARAN, podLine: true }, noRows)).resolves.toMatchObject({ by: 'aran' })
    await expect(rerecordGranted({ courseCode: 'cym_n_for_eng', role: 'known', approval: ARAN }, noRows)).resolves.toBe(null)
    await expect(rerecordGranted({ courseCode: 'spa_for_eng', role: 'known', approval: ARAN, podLine: true }, noRows)).resolves.toBe(null)
  })
  it('Kai stays valid everywhere', () => {
    expect(tokenGrant({ approval: KAI, courseCode: 'spa_for_eng', podLine: false })).toMatchObject({ by: 'kai' })
  })
})
