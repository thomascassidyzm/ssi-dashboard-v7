#!/usr/bin/env node
// cs #224 (shape of apply-712/post.cjs): send one ≤100-op request to Popty's edit-batch door for jpn_for_eng; log request+response in log/.
//   node post.cjs <ops.json> [--apply] [--tiles]   dry run unless --apply; --tiles previews the tile refresh in a dry run.
// Identity x-agent-id kai-224-jpn-want. Every op carries an `expect` from the live read: any drift aborts the whole request.
'use strict'
const fs = require('fs'), path = require('path')
const [f, ...rest] = process.argv.slice(2); const apply = rest.includes('--apply')
const ops = JSON.parse(fs.readFileSync(f, 'utf8'))
if (!ops.length || ops.length > 100) { console.error(`refusing: ${ops.length} ops`); process.exit(1) }
;(async () => {
  const name = path.basename(f, '.json')
  const body = { ops, apply, previewTiles: rest.includes('--tiles'), changeset: { id: `jpn_for_eng-cs224-${name}`, batch: 1 } }
  const r = await fetch('http://localhost:3470/api/production/jpn_for_eng/edit-batch', { method: 'POST',
    headers: { 'content-type': 'application/json', 'x-agent-id': 'kai-224-jpn-want' }, body: JSON.stringify(body), signal: AbortSignal.timeout(300000) })
  const json = await r.json().catch(() => ({}))
  const tag = `${new Date().toISOString().replace(/[:.]/g, '-')}-${name}-${apply ? 'apply' : 'dryrun'}`
  fs.mkdirSync(path.join(__dirname, 'log'), { recursive: true })
  fs.writeFileSync(path.join(__dirname, 'log', `${tag}.json`), JSON.stringify({ request: body, status: r.status, response: json }, null, 1) + '\n')
  if (apply && json.undo_ops) fs.writeFileSync(path.join(__dirname, `undo-${name}.json`), JSON.stringify(json.undo_ops, null, 1) + '\n')
  console.log(JSON.stringify({ name, ops: ops.length, status: r.status, ok: json.ok, applied: json.applied, event_id: json.event_id, undo_file: json.undo_file, code: json.code, error: json.error, log: `log/${tag}.json` }))
  process.exit(r.ok && json.ok ? 0 : 1)
})()
