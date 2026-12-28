/** The draft tool must never reach what learners hear, and its snapshot must be the live value (cs #614). */
import { beforeEach, describe, expect, it } from 'vitest'
import { createFakeSupabase } from '../api/lib/fake-supabase.js'
import { hashConfig } from '../api/lib/config-hash.js'
import { run } from './algorithm-config-draft.mjs'

const LIVE = { stagePlaylist: { 1: ['ps'] }, retireAfterVisits: 42 }
const NEXT = { stagePlaylist: { 1: ['ps2x'] }, retireAfterVisits: 37 }
let db

beforeEach(() => {
  db = createFakeSupabase({
    algorithm_config: [{ key: 'pods', config: LIVE, updated_at: 't0' }],
    algorithm_config_versions: [],
    algorithm_config_pointers: [{ key: 'pods', channel: 'published', config_hash: 'older' }],
  })
})

const untouched = () => {
  expect(db.tables.algorithm_config).toEqual([{ key: 'pods', config: LIVE, updated_at: 't0' }])
  expect(db.tables.algorithm_config_pointers.find((p) => p.channel === 'published').config_hash).toBe('older')
  expect(db.calls.filter((c) => c.table === 'algorithm_config' && c.op !== 'select')).toEqual([])
}

describe('algorithm-config-draft', () => {
  it('records the live value as a version and moves no pointer', async () => {
    const { after, liveMoved } = await run(db, { key: 'pods', action: 'snapshot-live' })
    expect(db.tables.algorithm_config_versions.map((v) => v.config_hash)).toEqual([hashConfig('pods', LIVE)])
    expect(after.draft).toBeNull()
    expect(liveMoved).toBe(false)
    untouched()
  })

  it('sets a draft, then drops it', async () => {
    expect((await run(db, { key: 'pods', action: 'draft', config: NEXT })).after.draft).toBe(hashConfig('pods', NEXT))
    untouched()
    expect((await run(db, { key: 'pods', action: 'drop' })).after.draft).toBeNull()
    untouched()
  })

  it('refuses a draft whose fields are not the live setting’s', async () => {
    await expect(run(db, { key: 'pods', action: 'draft', config: { retireAfterVisit: 37 } })).rejects.toThrow(/fields/)
    untouched()
  })
})
