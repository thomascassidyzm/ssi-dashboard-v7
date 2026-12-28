// cs #509: the nightly-copy client. No database here: the login rules and the SQL each call builds.
import { describe, it, expect } from 'vitest'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { copyLogin, snapshotAt, Read } = require('./nightly-copy-client.cjs')

const AT = Date.UTC(2026, 11, 28, 3, 30, 0)
const DB = 'ssi_copy_20261228t033000z'
const envFile = (url, db = DB) => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'copy-client-')), 'qa-copy.env')
  fs.writeFileSync(f, `DATABASE_URL=${url}\nQA_COPY_DB=${db}\n`)
  return f
}
const GOOD = `postgresql://ssi_copy:pw@/${DB}?host=/tmp/sock&port=5499`

describe('which database may be read', () => {
  it('takes the copy, dated by its own name', () => {
    expect(snapshotAt(DB)).toBe(AT)
    expect(copyLogin({ envFile: envFile(GOOD), now: AT + 4 * 3600e3 })).toMatchObject({ db: DB, at: AT })
  })
  it('refuses a missing copy, one over 36 hours old, and anything that is not the copy', () => {
    expect(() => copyLogin({ envFile: '/nonexistent/qa-copy.env' })).toThrow('missing on this machine')
    expect(() => copyLogin({ envFile: envFile(GOOD), now: AT + 37 * 3600e3 })).toThrow('too old: taken 2026-12-28 03:30 UTC, 37 hours ago')
    expect(() => copyLogin({ envFile: envFile('postgresql://ssi_copy:pw@db.example.org:5432/postgres'), now: AT })).toThrow('does not name a local nightly copy')
    expect(() => copyLogin({ envFile: envFile(GOOD.replace('ssi_copy:', 'agent_script:')), now: AT })).toThrow('does not name a local nightly copy')
  })
})

describe('the reads it builds', () => {
  const run = async () => ({ rows: [] })
  it('caps a read at 1,000 rows and binds every value', () => {
    const r = new Read(run, 'course_legos').select('id, seed_number').in('course_code', ['a_for_b']).not('rerecord_wanted', 'is', null).lte('seed_number', 30).order('id').range(1000, 4999)
    expect(r.sql()).toContain('SELECT "id", "seed_number" FROM public."course_legos" WHERE "course_code" = ANY($1) AND "rerecord_wanted" IS NOT NULL AND "seed_number" <= $2 ORDER BY "id" ASC LIMIT 1000 OFFSET 1000')
    expect(r.params).toEqual([['a_for_b'], 30])
  })
  it('refuses a column that is not a plain name', () => {
    expect(() => new Read(run, 'courses').select('id, x->>y')).toThrow('unsupported column')
  })
})
