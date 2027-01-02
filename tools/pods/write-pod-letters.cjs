#!/usr/bin/env node
/**
 * write-pod-letters — give one pod the English letters of its lines, from a file
 * { "<line as written>": "<its English letters>" }, as
 * listening_pods.metadata.romanisations. The learner app shows them beneath the
 * original writing (ssi-learning-app composables/podSpellings.ts; Tamil only).
 * No column and no migration: pod lines have no target_text_roman.
 *
 * DRY RUN BY DEFAULT: says what the pod would get and which lines have no
 * letters yet. --apply writes one UPDATE through the agent-db door, touching
 * ONLY the romanisations key of metadata, never a line, clip or other key.
 * The file replaces what the pod had, so keep the file in git.
 * The way back is --remove, which takes the key away (also a dry run first).
 *
 *   node tools/pods/write-pod-letters.cjs --pod=<course>:pod-1 --file=<letters.json> [--apply]
 *   node tools/pods/write-pod-letters.cjs --pod=<course>:pod-1 --remove [--apply]
 */
'use strict'
const fs = require('fs')

/** The app's own key for a line (podSpellings.ts keyOf): the two must agree or the letters never show. */
const keyOf = (text) => String(text).normalize('NFC').trim().replace(/\s+/g, ' ')
const notLatin = (text) => /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(text)

/**
 * Pure: the pod's lines and the file's entries → { letters, missing, refusals }.
 * An entry must be a line of this pod or a piece of one; anything else is a typing
 * slip or another pod's file, and would sit there unseen.
 */
function planLetters({ lines, entries }) {
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
    return { letters: {}, missing: [], refusals: ['the file is not one object of line → letters'] }
  }
  const own = [...new Set(lines.filter((l) => l && String(l).trim()).map(keyOf))]
  const letters = {}, refusals = []
  for (const [line, roman] of Object.entries(entries)) {
    const key = keyOf(line)
    if (typeof roman !== 'string' || !roman.trim()) refusals.push(`no letters given for: ${line}`)
    else if (notLatin(roman)) refusals.push(`the letters are not all English letters: ${roman}`)
    else if (!key || !own.some((l) => l.includes(key))) refusals.push(`not a line of this pod: ${line}`)
    else letters[key] = keyOf(roman)
  }
  return { letters, missing: own.filter((l) => !letters[l]), refusals }
}

async function run({ podId, entries, remove, apply, log = console.log }) {
  const pg = await require('../../services/shared/agent-db.cjs').connect()
  try {
    const { rows: [pod] } = await pg.query(
      `select id, metadata->'romanisations' as letters from listening_pods where id = $1`, [podId])
    if (!pod) throw new Error(`no pod ${podId}`)
    const had = Object.keys(pod.letters || {}).length
    if (remove) {
      log(`${apply ? 'REMOVE' : 'WOULD REMOVE'} ${podId}: ${had} entries`)
      const res = apply && had
        ? await pg.query(`update listening_pods set metadata = metadata - 'romanisations', updated_at = now() where id = $1`, [podId])
        : { rowCount: 0 }
      return { apply: !!apply, had, written: res.rowCount }
    }
    const { rows } = await pg.query('select target_text from listening_pod_sentences where pod_id = $1', [podId])
    const { letters, missing, refusals } = planLetters({ lines: rows.map((r) => r.target_text), entries })
    for (const r of refusals) log(`REFUSED ${r}`)
    if (refusals.length) throw new Error(`${refusals.length} entries refused, nothing written`)
    for (const m of missing) log(`NO LETTERS YET ${m}`)
    const count = Object.keys(letters).length
    if (!count) throw new Error('the file holds no letters; use --remove to take them away')
    log(`${apply ? 'WRITE' : 'WOULD WRITE'} ${podId}: ${count} entries (had ${had}), ${missing.length} lines without`)
    const res = apply
      ? await pg.query(
        `update listening_pods set metadata = jsonb_set(coalesce(metadata, '{}'::jsonb), '{romanisations}', $2::jsonb), updated_at = now() where id = $1`,
        [podId, JSON.stringify(letters)])
      : { rowCount: 0 }
    return { apply: !!apply, had, count, missing: missing.length, written: res.rowCount }
  } finally {
    await pg.end()
  }
}

module.exports = { keyOf, planLetters, run }

if (require.main === module) {
  const arg = (n) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=').slice(1).join('=') : null }
  const podId = arg('pod'), file = arg('file'), remove = process.argv.includes('--remove')
  if (!podId || !!file === remove) {
    console.error('usage: write-pod-letters.cjs --pod=<course>:pod-1 (--file=<letters.json> | --remove) [--apply]')
    process.exit(2)
  }
  Promise.resolve()
    .then(() => run({ podId, remove, apply: process.argv.includes('--apply'), entries: remove ? null : JSON.parse(fs.readFileSync(file, 'utf8')) }))
    .then((s) => console.log(JSON.stringify(s)))
    .catch((e) => { console.error('FAILED:', e.message || e); process.exit(1) })
}
