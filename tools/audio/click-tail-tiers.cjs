#!/usr/bin/env node
'use strict'
// Read-only: each course's pricing tier and status, one JSON line each (cs #673, paid courses are repaired first).
//   node tools/audio/click-tail-tiers.cjs > tiers.jsonl
const db = require('../../services/shared/agent-db.cjs')

async function main () {
  const pg = await db.connect()
  try {
    const { rows } = await pg.query('SELECT course_code, pricing_tier, new_app_status, target_lang FROM courses ORDER BY course_code')
    for (const r of rows) console.log(JSON.stringify(r))
  } finally { await pg.end() }
}
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1) })
