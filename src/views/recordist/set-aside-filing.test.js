import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { APPROVED } from './set-aside-approved.js'
import { BUSY_TRIES, GAP_MS, SLOW_MS, fileOne, fileRest, mayFile, readAnswer } from './set-aside-filing.js'

const take = (word) => ({ word, lineId: `voiceover:x:row-${word}`, parkedId: `id-${word}` })
const filed = (t) => ({ status: 200, data: { ok: true, dryRun: false, text: t.word, lineId: t.lineId, audioId: `clip-${t.word}` } })

// A clock that moves only when something waits or a send takes time.
function rig({ answer = filed, sendMs = 1000, back, stopAt = Infinity } = {}) {
  let t = 0
  const sent = []
  return {
    sent,
    send: async (k) => { sent.push({ word: k.word, at: t }); t += sendMs; return answer(k, sent.length) },
    readBack: async (k) => back || { status: 200, data: { audioId: `clip-${k.word}`, url: 'u' } },
    wait: async (ms) => { t += ms },
    now: () => t,
    stopped: () => t >= stopAt,
  }
}

describe('who may file, and what (cs #948)', () => {
  const set = { okBasis: 'chat, 1 Jan', takes: [take('egg')] }
  it('only Aran signed in, and only with a written answer', () => {
    expect(mayFile('Aran@hey.com', set)).toBe(true)
    expect(mayFile('kai@example.com', set)).toBe(false)
    expect(mayFile(undefined, set)).toBe(false)
    expect(mayFile('aran@hey.com', { ...set, okBasis: ' ' })).toBe(false)
    expect(mayFile('aran@hey.com', { ...set, takes: [] })).toBe(false)
  })
  it('every accepted take is a row of the list that was listened to, once', () => {
    const rows = new Set(readFileSync(resolve(process.cwd(), 'ops/booth-refile/fred-words-2026-12-31.tsv'), 'utf8').split('\n'))
    for (const t of APPROVED.takes) expect(rows.has(`${t.word}\t${t.lineId}\t${t.parkedId}`)).toBe(true)
    expect(new Set(APPROVED.takes.map((t) => t.parkedId)).size).toBe(APPROVED.takes.length)
  })
})

describe('what an answer means', () => {
  const egg = take('egg')
  const kind = (status, data) => readAnswer(egg, { status, data }).kind
  it('sorts them', () => {
    expect(readAnswer(egg, filed(egg)).kind).toBe('filed')
    expect(kind(200, { ...filed(egg).data, text: 'leg' })).toBe('stop')
    expect(kind(200, { ...filed(egg).data, dryRun: true })).toBe('stop')
    expect(kind(409, { reason: 'already_filed' })).toBe('already')
    expect(kind(429, { reason: 'booth_busy' })).toBe('busy')
    expect(kind(409, { reason: 'words_changed' })).toBe('refused')
    expect(kind(423, { reason: 'setup_check_required' })).toBe('stop')
    expect(kind(400, { reason: 'ok_required' })).toBe('stop')
    expect(kind(403, { error: 'no' })).toBe('stop')
    expect(kind(500, { reason: 'x' })).toBe('stop')
    expect(kind(0, {})).toBe('stop')
  })
})

describe('the run', () => {
  const three = ['a', 'b', 'c'].map(take)
  it('leaves the gap before every word, the first one too', async () => {
    const r = rig()
    const got = []
    expect(await fileRest(three, r, (t, x) => got.push(x.kind))).toBe(null)
    expect(got).toEqual(['filed', 'filed', 'filed'])
    expect(r.sent.map((s) => s.at)).toEqual([GAP_MS, 2 * GAP_MS + 1000, 3 * GAP_MS + 2000])
  })
  it('carries on past a filed or refused word, and stops at an error', async () => {
    const r = rig({ answer: (t) => (t.word === 'a' ? { status: 409, data: { reason: 'already_filed' } } : t.word === 'b' ? { status: 409, data: { reason: 'words_changed' } } : { status: 500, data: { error: 'down' } }) })
    const got = []
    expect(await fileRest([...three, take('d')], r, (t, x) => got.push(x.kind))).toContain('down')
    expect(got).toEqual(['already', 'refused', 'stop'])
    expect(r.sent).toHaveLength(3)
  })
  it('stops after a slow word, which still counts', async () => {
    const r = rig({ sendMs: SLOW_MS + 1 })
    const got = []
    expect(await fileRest(three, r, (t, x) => got.push(x.kind))).toContain('too slow')
    expect(got).toEqual(['filed'])
  })
  it('waits out a busy booth, but not for ever', async () => {
    const busy = { status: 429, data: { reason: 'booth_busy' } }
    expect((await fileOne(three[0], rig({ answer: (t, n) => (n < 3 ? busy : filed(t)) }))).kind).toBe('filed')
    const r = rig({ answer: () => busy })
    expect((await fileOne(three[0], r)).kind).toBe('stop')
    expect(r.sent).toHaveLength(BUSY_TRIES)
  })
  it('Stop during the gap sends nothing more', async () => {
    const r = rig({ stopAt: GAP_MS + 5000 })
    expect(await fileRest(three, r, () => {})).toBe('you pressed Stop')
    expect(r.sent).toHaveLength(1)
  })
  it('stops when the saved clip does not read back', async () => {
    expect((await fileOne(three[0], rig({ back: { status: 404, data: {} } }))).kind).toBe('stop')
  })
})
