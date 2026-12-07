// cs #445·AQ: the GDPR lookup never echoes the address, never writes, and every probe passes the door's lint.
import { describe, it, expect } from 'vitest'
import g from './gdpr-lookup.cjs'
import agentDb from '../../services/shared/agent-db.cjs'
const { parseArgs, probeFor, lookup, UsageError } = g

const E = 'Someone@Example.com'
const col = (o) => ({ table_schema: 'public', table_name: 't', column_name: 'email', udt_name: 'text', est_rows: 10, ...o })

describe('gdpr-lookup', () => {
  it('lower-cases the address and refuses bad input', () => {
    expect(parseArgs(['--email', E]).email).toBe('someone@example.com')
    expect(() => parseArgs([])).toThrow(UsageError)
    expect(() => parseArgs(['--email', E, '--only', 'x'])).toThrow(UsageError)
  })
  it.each([
    [{}], [{ udt_name: '_text' }], [{ udt_name: 'jsonb' }], [{ column_name: 'email_sha256' }],
    [{ est_rows: 5e6 }], [{ udt_name: '_text', est_rows: 5e6 }], [{ column_name: 'email_hash', udt_name: 'bytea' }],
  ])('probe %j is read-only, bounded and lint-clean', (o) => {
    const p = probeFor(col(o), 'someone@example.com')
    expect(p.sql).toMatch(/^SELECT count\(\*\)/)
    expect(p.sql).toMatch(/LIMIT 1000\) x$/)
    expect(agentDb.lintSql(p.sql, { executable: true }).filter((f) => f.rule === 'key-cast')).toEqual([])
  })
  it('reports locations only and never the address', async () => {
    const pg = { query: async (sql) => sql.includes('information_schema') ? { rows: [col({ table_name: 'bug_reports', column_name: 'reporter_email' })] } : { rows: [{ n: 1 }] }, end: async () => {} }
    const get = async () => ({ status: 200, body: { data: [], has_access: false } })
    const out = await lookup(['--email', E], { db: { connect: async () => pg }, paddle: { env: { PADDLE_API_KEY: 'k' }, get }, stripe: { env: null }, legacy: { get } })
    expect(out.hits).toEqual(['public.bug_reports.reporter_email'])
    expect(JSON.stringify(out).toLowerCase()).not.toContain('someone@example.com')
    expect(out.stores.find((s) => s.store.startsWith('Stripe')).result).toMatch(/not readable/)
  })
})
