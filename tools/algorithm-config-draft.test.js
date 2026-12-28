/** The draft tool must never reach what learners hear, and its snapshot must be the live value (cs #614). */
import { beforeEach, describe, expect, it } from 'vitest'
import { hashConfig } from '../api/lib/config-hash.js'
import { run } from './algorithm-config-draft.mjs'

const LIVE = { stagePlaylist: { 1: ['ps'] }, retireAfterVisits: 42 }
const NEXT = { stagePlaylist: { 1: ['ps2x'] }, retireAfterVisits: 37 }

/** Just enough of a pg client for this tool's statements; anything else is refused. */
function fakePg() {
  const live = { config: LIVE, updated_at: 't0' }
  const versions = new Map()
  const pointers = new Map([['published', 'older']])
  const sent = []
  return {
    live, versions, pointers, sent,
    async query(sql, args = []) {
      sent.push(sql)
      if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(sql)) return { rows: [] }
      if (/^SELECT .* FROM algorithm_config WHERE/.test(sql)) return { rows: [{ ...live }] }
      if (/^SELECT .* FROM algorithm_config_pointers/.test(sql)) return { rows: [...pointers].map(([channel, config_hash]) => ({ channel, config_hash })) }
      if (/^SELECT .* FROM algorithm_config_versions/.test(sql)) return { rows: versions.has(args[0]) ? [{ config: versions.get(args[0]) }] : [] }
      if (/^INSERT INTO algorithm_config_versions/.test(sql)) { if (!versions.has(args[0])) versions.set(args[0], JSON.parse(args[2])); return { rows: [] } }
      if (/^INSERT INTO algorithm_config_pointers/.test(sql) && sql.includes("'draft'")) { pointers.set('draft', args[1]); return { rows: [] } }
      if (/^DELETE FROM algorithm_config_pointers/.test(sql) && sql.includes("channel = 'draft'")) { pointers.delete('draft'); return { rows: [] } }
      throw new Error(`unexpected statement: ${sql}`)
    },
  }
}

let db
beforeEach(() => { db = fakePg() })

const untouched = () => {
  expect(db.live).toEqual({ config: LIVE, updated_at: 't0' })
  expect(db.pointers.get('published')).toBe('older')
}

describe('algorithm-config-draft', () => {
  it('records the live value as a version and moves no pointer', async () => {
    const { after, liveMoved } = await run(db, { key: 'pods', action: 'snapshot-live' })
    expect([...db.versions.keys()]).toEqual([hashConfig('pods', LIVE)])
    expect(after.draft).toBeNull()
    expect(liveMoved).toBe(false)
    expect(db.sent.at(-1)).toBe('COMMIT')
    untouched()
  })

  it('sets a draft, then drops it', async () => {
    expect((await run(db, { key: 'pods', action: 'draft', config: NEXT })).after.draft).toBe(hashConfig('pods', NEXT))
    untouched()
    expect((await run(db, { key: 'pods', action: 'drop' })).after.draft).toBeNull()
    untouched()
  })

  it('refuses a draft whose fields are not the live setting’s, and saves nothing', async () => {
    await expect(run(db, { key: 'pods', action: 'draft', config: { retireAfterVisit: 37 } })).rejects.toThrow(/fields/)
    expect(db.versions.size).toBe(0)
    expect(db.sent.at(-1)).toBe('ROLLBACK')
    untouched()
  })

  it('saves nothing when the live row changes under it', async () => {
    const real = db.query.bind(db)
    db.query = async (sql, args) => {
      const out = await real(sql, args)
      if (sql.startsWith('INSERT INTO algorithm_config_pointers')) db.live.updated_at = 't1'
      return out
    }
    expect((await run(db, { key: 'pods', action: 'draft', config: NEXT })).liveMoved).toBe(true)
    expect(db.sent.at(-1)).toBe('ROLLBACK')
  })
})
