/** Publishing replaces exactly the live value it was told to expect, and can always be undone (cs #614). */
import { beforeEach, describe, expect, it } from 'vitest'
import { hashConfig } from '../api/lib/config-hash.js'
import { publish } from './algorithm-config-publish.mjs'

const LIVE = { stagePlaylist: { 1: ['ps'] }, retireAfterVisits: 42 }
const NEXT = { stagePlaylist: { 1: ['ps2x'] }, retireAfterVisits: 37 }
const live = hashConfig('pods', LIVE)
const next = hashConfig('pods', NEXT)

/** Just enough of a pg client for this tool's statements; anything else is refused. ROLLBACK restores. */
function fakePg() {
  const db = {
    row: { config: LIVE, updated_at: 't0' },
    pointers: { published: 'older', draft: next },
    versions: { [live]: LIVE, [next]: NEXT },
    may: { live: true, pointers: true },
    sent: [],
    async query(sql, args = []) {
      db.sent.push(sql)
      if (sql === 'BEGIN') { db.saved = structuredClone([db.row, db.pointers]); return { rows: [] } }
      if (sql === 'ROLLBACK') { [db.row, db.pointers] = db.saved; return { rows: [] } }
      if (sql === 'COMMIT') return { rows: [] }
      if (/FOR UPDATE$/.test(sql)) return { rows: [{ key: 'pods' }] }
      if (/^SELECT has_table_privilege/.test(sql)) return { rows: [db.may] }
      if (/^SELECT .* FROM algorithm_config WHERE/.test(sql)) return { rows: [{ ...db.row }] }
      if (/^SELECT .* FROM algorithm_config_pointers/.test(sql)) return { rows: Object.entries(db.pointers).map(([channel, config_hash]) => ({ channel, config_hash })) }
      if (/^SELECT .* FROM algorithm_config_versions/.test(sql)) return { rows: args[1] === 'pods' && db.versions[args[0]] ? [{ config: db.versions[args[0]] }] : [] }
      if (/^INSERT INTO algorithm_config_pointers/.test(sql) && sql.includes("'published'")) { db.pointers.published = args[1]; return { rows: [] } }
      if (/^UPDATE algorithm_config SET/.test(sql)) { db.row = { config: JSON.parse(args[1]), updated_at: 't1' }; return { rows: [] } }
      throw new Error(`unexpected statement: ${sql}`)
    },
  }
  return db
}

let db
beforeEach(() => { db = fakePg() })

const refused = async (args, why) => {
  await expect(publish(db, { key: 'pods', hash: next, expectLive: live, go: true, ...args })).rejects.toThrow(why)
  expect(db.row).toEqual({ config: LIVE, updated_at: 't0' })
  expect(db.pointers.published).toBe('older')
}

describe('algorithm-config-publish', () => {
  it('writes nothing without go', async () => {
    await publish(db, { key: 'pods', hash: next, expectLive: live })
    expect(db.sent.filter((s) => /^(INSERT|UPDATE|DELETE)|FOR UPDATE$/.test(s))).toEqual([])
    expect(db.sent.at(-1)).toBe('ROLLBACK')
  })

  it('publishes, leaves the draft, and the swapped command puts the old value back', async () => {
    const { after } = await publish(db, { key: 'pods', hash: next, expectLive: live, go: true })
    expect(after).toMatchObject({ liveHash: next, published: next, draft: next })
    expect(db.sent[1]).toMatch(/FOR UPDATE$/)
    await publish(db, { key: 'pods', hash: live, expectLive: next, go: true })
    expect(db.row.config).toEqual(LIVE)
  })

  it('refuses when live is not what was expected', () => refused({ expectLive: next }, /you expected/))
  it('refuses a version it does not have', () => refused({ hash: 'f'.repeat(64) }, /no recorded version/))
  it('refuses when the live value was never recorded', async () => { delete db.versions[live]; await refused({}, /no recorded version/) })
  it('refuses a version whose content is not its name', async () => { db.versions[next] = { ...NEXT, retireAfterVisits: 1 }; await refused({}, /does not hold/) })
  it('refuses a login that may not write', async () => { db.may.live = false; await refused({}, /may not write/) })
})
