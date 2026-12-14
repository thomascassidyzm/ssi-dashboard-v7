#!/usr/bin/env node
// READ-ONLY: print the CHECK constraints on one public table, verbatim from pg_get_constraintdef (cs #512).
// Exists so a DB change in a lane can quote the live shape before and after apply (Tom #942·AU) without
// hand-written DB code. Agent login via services/shared/agent-db.cjs (5 s cap, linted), READ ONLY transaction.
// With a column it also lists the distinct live values of that column and their counts, so a narrowed or
// rewritten CHECK can be checked against every value already stored.
//   node tools/db/read-check-constraint.cjs <table> [column]
//   e.g. node tools/db/read-check-constraint.cjs course_export_states manifest_status
'use strict'
const path = require('path')
const db = require(path.join(__dirname, '..', '..', 'services', 'shared', 'agent-db.cjs'))

const IDENT = /^[a-z_][a-z0-9_]*$/

async function main() {
  const [table, col] = process.argv.slice(2)
  if (!table || !IDENT.test(table) || (col && !IDENT.test(col))) {
    console.error('usage: read-check-constraint.cjs <table> [column]')
    process.exit(64)
  }
  const pg = await db.connect({ app: 'agent:read-check-constraint' })
  try {
    await pg.query('BEGIN READ ONLY')
    const r = await pg.query(
      `SELECT c.conname, pg_get_constraintdef(c.oid) AS def
         FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE c.contype = 'c' AND n.nspname = 'public' AND t.relname = $1
          AND ($2::text IS NULL OR pg_get_constraintdef(c.oid) ILIKE '%' || $2 || '%')
        ORDER BY c.conname`, [table, col || null])
    let liveValues = null
    if (col) {
      // Identifiers validated by IDENT above; quoted as well.
      const v = await pg.query(`SELECT "${col}"::text AS value, count(*)::int AS n FROM public."${table}" GROUP BY 1 ORDER BY 1`)
      liveValues = v.rows
    }
    await pg.query('ROLLBACK')
    console.log(JSON.stringify({ table, column: col || null, constraints: r.rows, liveValues }, null, 2))
  } finally { await pg.end() }
}
main().catch((e) => { console.error(`read-check-constraint: ${e.message}`); process.exit(1) })
