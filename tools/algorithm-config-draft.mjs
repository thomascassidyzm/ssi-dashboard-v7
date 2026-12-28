/**
 * TRY A SETTING WITHOUT TOUCHING THE LIVE ONE (cs #614).
 *
 * The learning app's staging website plays the draft of the `pods` setting; production
 * and the store apps play the live row (ssi-learning-app: composables/stagingPodsDraft.ts).
 * This writes that draft from a file, so an agent can stage a change without a login.
 *
 * IT CANNOT CHANGE WHAT LEARNERS HEAR. It never writes `algorithm_config`, only ever moves
 * the 'draft' pointer, and re-reads the live row and the published pointer afterwards:
 * if either differs, it says so and exits 1. Publishing stays with the config pages.
 *
 *   node tools/algorithm-config-draft.mjs --key pods --show
 *   node tools/algorithm-config-draft.mjs --key pods --snapshot-live       # keep today's live value as a version, so an undo can name it
 *   node tools/algorithm-config-draft.mjs --key pods --config <file.json>  # make this the draft
 *   node tools/algorithm-config-draft.mjs --key pods --drop                # no draft: staging plays the live row again
 *
 * @db-live-write: writes at most one algorithm_config_versions row and one 'draft' pointer row per run
 *   (or deletes that pointer); staging reads the live database, so a draft on the read-only copy is no draft.
 *
 * To put a snapshot back after a publish: POST /api/algorithm-config-versions { key, config_hash }.
 */

import 'dotenv/config'
import { readFileSync } from 'fs'
import { pathToFileURL } from 'url'
import { getSupabase } from '../api/lib/supabase.js'
import { recordVersionAndPointer } from '../api/algorithm-config.js'
import { canonicalJSON, hashConfig } from '../api/lib/config-hash.js'

const ACTOR = 'tools/algorithm-config-draft'

async function one(query, what) {
  const { data, error } = await query
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

const pointerOf = (supabase, key, channel) => one(
  supabase.from('algorithm_config_pointers').select('config_hash').eq('key', key).eq('channel', channel).maybeSingle(),
  `${channel} pointer`)

export async function readState(supabase, key) {
  const live = await one(supabase.from('algorithm_config').select('key, config, updated_at').eq('key', key).maybeSingle(), 'live row')
  if (!live) throw new Error(`there is no live setting called "${key}"`)
  return {
    live: live.config,
    liveHash: hashConfig(key, live.config),
    liveUpdatedAt: live.updated_at,
    published: (await pointerOf(supabase, key, 'published'))?.config_hash ?? null,
    draft: (await pointerOf(supabase, key, 'draft'))?.config_hash ?? null,
  }
}

/** Do one thing to the draft side, then prove the live side did not move. */
export async function run(supabase, { key, action, config, note }) {
  const before = await readState(supabase, key)

  if (action === 'snapshot-live') {
    await one(supabase.from('algorithm_config_versions').upsert(
      { config_hash: before.liveHash, key, config: before.live, created_by: ACTOR, note: note || 'the live value, recorded so it can be put back' },
      { onConflict: 'config_hash', ignoreDuplicates: true }), 'snapshot')
    const saved = await one(supabase.from('algorithm_config_versions').select('config').eq('config_hash', before.liveHash).maybeSingle(), 'snapshot read-back')
    if (!saved || canonicalJSON(saved.config) !== canonicalJSON(before.live)) throw new Error('the snapshot does not read back as the live value')
  } else if (action === 'draft') {
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('the draft must be a JSON object')
    // A draft replaces the whole setting, so a field missing from it, or misspelt, is a mistake.
    const wanted = Object.keys(before.live).sort().join(', ')
    const got = Object.keys(config).sort().join(', ')
    if (wanted !== got) throw new Error(`the draft's fields are not the live setting's.\n  live:  ${wanted}\n  draft: ${got}`)
    await recordVersionAndPointer(supabase, { key, config, channel: 'draft', note, actor: ACTOR })
  } else if (action === 'drop') {
    await one(supabase.from('algorithm_config_pointers').delete().eq('key', key).eq('channel', 'draft'), 'drop')
  } else if (action !== 'show') {
    throw new Error(`unknown action ${action}`)
  }

  const after = await readState(supabase, key)
  const liveMoved = after.liveHash !== before.liveHash || after.liveUpdatedAt !== before.liveUpdatedAt || after.published !== before.published
  return { before, after, liveMoved }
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
  const supabase = getSupabase()
  if (!supabase) { console.error('Supabase not configured.'); return 1 }

  const config = file ? JSON.parse(readFileSync(file, 'utf8')) : undefined
  const { before, after, liveMoved } = await run(supabase, { key, action: actions[0], config, note: value('--note') })
  console.log(`live       ${after.liveHash} (saved ${after.liveUpdatedAt})`)
  console.log(`published  ${after.published ?? 'none'}`)
  console.log(`draft      ${before.draft ?? 'none'} -> ${after.draft ?? 'none'}`)
  if (actions[0] === 'snapshot-live') console.log(`snapshot   ${before.liveHash}`)
  if (liveMoved) { console.error('THE LIVE SETTING MOVED while this ran. This tool does not write it: someone else did.'); return 1 }
  console.log('live setting unchanged')
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.error(e.message); process.exit(1) })
}
