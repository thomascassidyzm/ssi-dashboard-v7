/**
 * MAKE A RECORDED VERSION OF A SETTING THE LIVE ONE (cs #614). LEARNERS HEAR THIS within about five minutes.
 *
 * The config pages' publish needs a signed-in person; this is the same write for a change already agreed,
 * with the check that route lacks: you name the live value you expect, and if live is anything else
 * nothing is written.
 *
 *   node tools/algorithm-config-publish.mjs --key pods --publish <hash> --expect-live <hash>        # check only, writes nothing
 *   node tools/algorithm-config-publish.mjs --key pods --publish <hash> --expect-live <hash> --go   # publish
 *
 * It refuses unless the live value is itself a recorded version, so the undo it prints (the same command with
 * the two hashes swapped) always works. Record one with algorithm-config-draft.mjs --snapshot-live.
 * The live row is locked while it checks and writes, and everything is one transaction. The draft is left alone.
 *
 * @db-live-write: with --go, updates one algorithm_config row and one 'published' pointer row; the setting
 *   learners play is in the live database, so the read-only copy cannot stand in for it.
 */

import { createRequire } from 'module'
import { pathToFileURL } from 'url'
import { canonicalJSON, hashConfig } from '../api/lib/config-hash.js'
import { readState } from './algorithm-config-draft.mjs'

const ACTOR = 'tools/algorithm-config-publish'

const LOCK_LIVE = 'SELECT key FROM algorithm_config WHERE key = $1 FOR UPDATE'
const MAY_WRITE = `SELECT has_table_privilege('algorithm_config', 'UPDATE') AS live,
  has_table_privilege('algorithm_config_pointers', 'INSERT') AND has_table_privilege('algorithm_config_pointers', 'UPDATE') AS pointers`
const READ_VERSION = 'SELECT config FROM algorithm_config_versions WHERE config_hash = $1 AND key = $2'
const POINT_PUBLISHED = `INSERT INTO algorithm_config_pointers (key, channel, config_hash, updated_at, updated_by)
  VALUES ($1, 'published', $2, now(), $3)
  ON CONFLICT (key, channel) DO UPDATE
  SET config_hash = excluded.config_hash, updated_at = excluded.updated_at, updated_by = excluded.updated_by`
const WRITE_LIVE = 'UPDATE algorithm_config SET config = $2::jsonb, updated_at = now(), updated_by = $3 WHERE key = $1'

const fields = (config) => Object.keys(config).sort().join(', ')

/** The recorded config behind a hash, proved to be what the hash names. */
async function version(pg, key, hash) {
  const row = (await pg.query(READ_VERSION, [hash, key])).rows[0]
  if (!row) throw new Error(`no recorded version ${hash} of "${key}"`)
  if (hashConfig(key, row.config) !== hash) throw new Error(`version ${hash} does not hold what its name says`)
  return row.config
}

/** Check, and with `go` publish, in one transaction. Any refusal throws and nothing is kept. */
export async function publish(pg, { key, hash, expectLive, go = false }) {
  await pg.query('BEGIN')
  try {
    if (go) await pg.query(LOCK_LIVE, [key])
    const before = await readState(pg, key)
    if (before.liveHash !== expectLive) throw new Error(`live is ${before.liveHash} (saved ${before.liveUpdatedAt}), not the ${expectLive} you expected`)
    if (hash === before.liveHash) throw new Error('that version is already live')
    await version(pg, key, before.liveHash) // the way back must exist first
    const next = await version(pg, key, hash)
    if (fields(next) !== fields(before.live)) throw new Error(`its fields are not the live setting's.\n  live: ${fields(before.live)}\n  new:  ${fields(next)}`)
    const may = (await pg.query(MAY_WRITE)).rows[0]
    if (!may.live || !may.pointers) throw new Error('this login may not write the live setting')
    if (!go) {
      await pg.query('ROLLBACK')
      return { before, after: before }
    }
    await pg.query(POINT_PUBLISHED, [key, hash, ACTOR])
    await pg.query(WRITE_LIVE, [key, JSON.stringify(next), ACTOR])
    const after = await readState(pg, key)
    if (canonicalJSON(after.live) !== canonicalJSON(next) || after.published !== hash || after.draft !== before.draft) {
      throw new Error('the setting does not read back as published')
    }
    await pg.query('COMMIT')
    return { before, after }
  } catch (e) {
    await pg.query('ROLLBACK').catch(() => {})
    throw e
  }
}

async function main(argv) {
  const value = (flag) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : undefined }
  const key = value('--key')
  const hash = value('--publish')
  const expectLive = value('--expect-live')
  const go = argv.includes('--go')
  const isHash = (h) => /^[0-9a-f]{64}$/.test(h ?? '')
  if (!key || !isHash(hash) || !isHash(expectLive)) {
    console.error('usage: --key <setting> --publish <full hash> --expect-live <full hash> [--go]')
    return 2
  }

  const pg = await createRequire(import.meta.url)('../services/shared/agent-db.cjs').connect()
  let result
  try {
    result = await publish(pg, { key, hash, expectLive, go })
  } finally {
    await pg.end()
  }
  const { before, after } = result
  console.log(`live       ${before.liveHash} (saved ${before.liveUpdatedAt})${go ? ` -> ${after.liveHash} (saved ${after.liveUpdatedAt})` : ''}`)
  console.log(`published  ${before.published ?? 'none'}${go ? ` -> ${after.published}` : ''}`)
  console.log(`draft      ${after.draft ?? 'none'}`)
  if (go) console.log(`undo       node tools/algorithm-config-publish.mjs --key ${key} --publish ${expectLive} --expect-live ${hash} --go`)
  else console.log('ready: every check passed. NOTHING WAS WRITTEN; add --go to publish.')
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => {
    console.error(`${e.message}\nThis run did not finish. Read the live setting with algorithm-config-draft.mjs --show before trying again.`)
    process.exit(1)
  })
}
