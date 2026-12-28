/**
 * TRY A SETTING WITHOUT TOUCHING THE LIVE ONE (cs #614).
 *
 * The learning app's staging website plays the draft of the `pods` setting; production
 * and the store apps play the live row (ssi-learning-app: composables/stagingPodsDraft.ts).
 * This writes that draft from a file, so an agent can stage a change without a login.
 *
 * IT CANNOT CHANGE WHAT LEARNERS HEAR. It never writes `algorithm_config`, only ever moves
 * the 'draft' pointer, and re-reads the live row and the published pointer afterwards:
 * if either differs, it saves nothing, says so and exits 1. Publishing is algorithm-config-publish.mjs, or the config pages.
 *
 *   node tools/algorithm-config-draft.mjs --key pods --show
 *   node tools/algorithm-config-draft.mjs --key pods --snapshot-live       # keep today's live value as a version, so an undo can name it
 *   node tools/algorithm-config-draft.mjs --key pods --config <file.json>  # make this the draft
 *   node tools/algorithm-config-draft.mjs --key pods --drop                # no draft: staging plays the live row again
 *
 * @db-live-write: writes at most one algorithm_config_versions row and one 'draft' pointer row per run
 *   (or deletes that pointer); staging reads the live database, so a draft on the read-only copy is no draft.
 *
 * It goes through pg (services/shared/agent-db.cjs), not supabase-js, so the load governor sees every
 * statement. Its writes are recordVersionAndPointer's (api/algorithm-config.js), for the draft only.
 *
 * To make a recorded version live, or put one back: tools/algorithm-config-publish.mjs.
 */

import { readFileSync } from 'fs'
import { createRequire } from 'module'
import { pathToFileURL } from 'url'
import { canonicalJSON, hashConfig } from '../api/lib/config-hash.js'

const ACTOR = 'tools/algorithm-config-draft'

const READ_LIVE = 'SELECT config, updated_at::text AS updated_at FROM algorithm_config WHERE key = $1'
const READ_POINTERS = 'SELECT channel, config_hash FROM algorithm_config_pointers WHERE key = $1'
const READ_VERSION = 'SELECT config FROM algorithm_config_versions WHERE config_hash = $1'
// A version is named by its own content, so saving the same one twice is a no-op.
const ADD_VERSION = `INSERT INTO algorithm_config_versions (config_hash, key, config, created_by, note)
  VALUES ($1, $2, $3::jsonb, $4, $5) ON CONFLICT (config_hash) DO NOTHING`
const POINT_DRAFT = `INSERT INTO algorithm_config_pointers (key, channel, config_hash, updated_at, updated_by)
  VALUES ($1, 'draft', $2, now(), $3)
  ON CONFLICT (key, channel) DO UPDATE
  SET config_hash = excluded.config_hash, updated_at = excluded.updated_at, updated_by = excluded.updated_by`
const DROP_DRAFT = "DELETE FROM algorithm_config_pointers WHERE key = $1 AND channel = 'draft'"

export async function readState(pg, key) {
  const live = (await pg.query(READ_LIVE, [key])).rows[0]
  if (!live) throw new Error(`there is no live setting called "${key}"`)
  const pointers = (await pg.query(READ_POINTERS, [key])).rows
  const at = (channel) => pointers.find((p) => p.channel === channel)?.config_hash ?? null
  return {
    live: live.config,
    liveHash: hashConfig(key, live.config),
    liveUpdatedAt: live.updated_at,
    published: at('published'),
    draft: at('draft'),
  }
}

/** Record a config as a version and prove it reads back as itself. */
async function addVersion(pg, key, config, note) {
  const hash = hashConfig(key, config)
  await pg.query(ADD_VERSION, [hash, key, JSON.stringify(config), ACTOR, note || null])
  const saved = (await pg.query(READ_VERSION, [hash])).rows[0]
  if (!saved || canonicalJSON(saved.config) !== canonicalJSON(config)) throw new Error('the saved version does not read back as what was sent')
  return hash
}

async function act(pg, before, { key, action, config, note }) {
  if (action === 'snapshot-live') {
    await addVersion(pg, key, before.live, note || 'the live value, recorded so it can be put back')
  } else if (action === 'draft') {
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('the draft must be a JSON object')
    // A draft replaces the whole setting, so a field missing from it, or misspelt, is a mistake.
    const wanted = Object.keys(before.live).sort().join(', ')
    const got = Object.keys(config).sort().join(', ')
    if (wanted !== got) throw new Error(`the draft's fields are not the live setting's.\n  live:  ${wanted}\n  draft: ${got}`)
    await pg.query(POINT_DRAFT, [key, await addVersion(pg, key, config, note), ACTOR])
  } else if (action === 'drop') {
    await pg.query(DROP_DRAFT, [key])
  } else if (action !== 'show') {
    throw new Error(`unknown action ${action}`)
  }
}

/** Do one thing to the draft side in one transaction, kept only if the live side did not move. */
export async function run(pg, args) {
  await pg.query('BEGIN')
  try {
    const before = await readState(pg, args.key)
    await act(pg, before, args)
    const after = await readState(pg, args.key)
    const liveMoved = after.liveHash !== before.liveHash || after.liveUpdatedAt !== before.liveUpdatedAt || after.published !== before.published
    await pg.query(liveMoved ? 'ROLLBACK' : 'COMMIT')
    return { before, after, liveMoved }
  } catch (e) {
    await pg.query('ROLLBACK').catch(() => {})
    throw e
  }
}

async function main(argv) {
  const value = (flag) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : undefined }
  const key = value('--key')
  const file = value('--config')
  const actions = [
    argv.includes('--show') && 'show',
    argv.includes('--snapshot-live') && 'snapshot-live',
    argv.includes('--drop') && 'drop',
    argv.includes('--config') && 'draft',
  ].filter(Boolean)
  if (!key || actions.length !== 1 || (actions[0] === 'draft' && !file)) {
    console.error('usage: --key <setting> (--show | --snapshot-live | --config <file.json> | --drop) [--note "why"]')
    return 2
  }

  const config = file ? JSON.parse(readFileSync(file, 'utf8')) : undefined
  const pg = await createRequire(import.meta.url)('../services/shared/agent-db.cjs').connect()
  let result
  try {
    result = await run(pg, { key, action: actions[0], config, note: value('--note') })
  } finally {
    await pg.end()
  }
  const { before, after, liveMoved } = result
  if (liveMoved) { console.error('THE LIVE SETTING MOVED while this ran. This tool does not write it: someone else did. Nothing was saved; run it again.'); return 1 }
  console.log(`live       ${after.liveHash} (saved ${after.liveUpdatedAt})`)
  console.log(`published  ${after.published ?? 'none'}`)
  console.log(`draft      ${before.draft ?? 'none'} -> ${after.draft ?? 'none'}`)
  if (actions[0] === 'snapshot-live') console.log(`snapshot   ${before.liveHash}`)
  console.log('live setting unchanged')
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.error(e.message); process.exit(1) })
}
