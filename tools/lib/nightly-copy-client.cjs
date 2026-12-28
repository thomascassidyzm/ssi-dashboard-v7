/**
 * nightly-copy-client.cjs — the nightly database copy, read through the same call shape as Popty's Supabase client.
 *
 * WHY (cs #509, 28 Dec 2026). The booth's rules (recordist-queue.cjs, booth-artists-reader.cjs) take a Supabase
 * client. A weekly report that runs them against LIVE sweeps every recordist's queue, the kind of read that took the
 * live database's free memory down to 861 MB on 27 Dec. The nightly copy is plain Postgres, so this hands those rules
 * a client of the shape they expect, backed by agent-db.cjs connect() on the COPY's url. The rules stay the booth's own.
 *
 * NEVER LIVE. copyLogin() reads only ~/ssi-restore/qa-copy.env (never DATABASE_URL from the environment, never
 * .env.psql) and refuses anything but login ssi_copy, database ssi_copy_<stamp>, on a local socket. No fallback.
 * READ-ONLY twice over: no write method exists here, and the session is set read-only.
 *
 * NEVER SILENT. A call this client does not know throws, and every failed read is kept in `failures`, because some
 * booth code swallows a failed read and carries on: a report must be able to say a figure may be short.
 */
'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')

const COPY_ENV = path.join(os.homedir(), 'ssi-restore', 'qa-copy.env')
/** PostgREST returns at most this many rows per read; the booth's paging is written for it. */
const MAX_ROWS = 1000

/** When the copy's data was taken: the UTC stamp in its name, ssi_copy_20261228t033000z → ms. */
function snapshotAt(db) {
  const m = /^ssi_copy_(\d{4})(\d\d)(\d\d)t(\d\d)(\d\d)(\d\d)z$/i.exec(db || '')
  return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null
}

/** { url, db, at } for the copy, or throws in plain words. Never prints the url. */
function copyLogin({ envFile = COPY_ENV, now = Date.now(), maxAgeHours = 36 } = {}) {
  let text
  try { text = fs.readFileSync(envFile, 'utf8') } catch { throw new Error('the nightly copy is missing on this machine') }
  const val = (k) => { const m = text.match(new RegExp(`^${k}\\s*=\\s*["']?([^"'\\n]+)["']?`, 'm')); return m ? m[1].trim() : '' }
  const url = val('DATABASE_URL')
  // Parsed by hand: the copy's url is a socket url (empty host, ?host=<dir>), which new URL() rejects.
  const m = url.match(/^postgres(?:ql)?:\/\/([^:@/]*)(?::[^@]*)?@([^/:?]*)(?::\d+)?\/([^?]*)(?:\?(.*))?$/)
  const db = m ? decodeURIComponent(m[3]) : ''
  const host = m ? (new URLSearchParams(m[4] || '').get('host') || m[2]) : ''
  const local = host.startsWith('/') || ['localhost', '127.0.0.1'].includes(host)
  const at = snapshotAt(db)
  if (!m || !local || decodeURIComponent(m[1]) !== 'ssi_copy' || at == null || db !== val('QA_COPY_DB')) {
    throw new Error('the nightly copy\'s login file does not name a local nightly copy, so it was not used')
  }
  const hours = (now - at) / 3600e3
  if (hours > maxAgeHours) throw new Error(`the nightly copy is too old: taken ${new Date(at).toISOString().slice(0, 16).replace('T', ' ')} UTC, ${Math.round(hours)} hours ago (limit ${maxAgeHours})`)
  return { url, db, at }
}

const ident = (s) => {
  const c = String(s).trim()
  if (!/^[a-z_][a-z0-9_]*$/i.test(c)) throw new Error(`nightly-copy client: unsupported column or table "${c}"`)
  return `"${c}"`
}

/** One read, built up call by call and sent when awaited, as the Supabase client does. */
class Read {
  constructor(run, table) {
    this.run = run
    this.table = ident(table)
    this.cols = '*'
    this.where = []
    this.sort = []
    this.params = []
    this.lim = MAX_ROWS
    this.off = 0
    this.one = null
  }
  param(v) { this.params.push(v); return `$${this.params.length}` }
  cond(col, op, v) { this.where.push(`${ident(col)} ${op} ${this.param(v)}`); return this }
  select(cols = '*', opts) {
    if (opts) throw new Error('nightly-copy client: select options are not supported')
    this.cols = cols.trim() === '*' ? '*' : cols.split(',').map(ident).join(', ')
    return this
  }
  eq(c, v) { return this.cond(c, '=', v) }
  neq(c, v) { return this.cond(c, '<>', v) }
  gt(c, v) { return this.cond(c, '>', v) }
  gte(c, v) { return this.cond(c, '>=', v) }
  lte(c, v) { return this.cond(c, '<=', v) }
  lt(c, v) { return this.cond(c, '<', v) }
  like(c, v) { return this.cond(c, 'LIKE', v) }
  ilike(c, v) { return this.cond(c, 'ILIKE', v) }
  in(c, list) { this.where.push(`${ident(c)} = ANY(${this.param([...list])})`); return this }
  is(c, v) {
    if (![null, true, false].includes(v)) throw new Error('nightly-copy client: is() takes null, true or false')
    this.where.push(`${ident(c)} IS ${String(v).toUpperCase()}`)
    return this
  }
  not(c, op, v) {
    if (op !== 'is' || v !== null) throw new Error(`nightly-copy client: not(${op}) is not supported`)
    this.where.push(`${ident(c)} IS NOT NULL`)
    return this
  }
  order(c, { ascending = true, ...rest } = {}) {
    if (Object.keys(rest).length) throw new Error('nightly-copy client: only ascending is supported in order()')
    this.sort.push(`${ident(c)} ${ascending ? 'ASC' : 'DESC'}`)
    return this
  }
  limit(k) { this.lim = Math.min(k, MAX_ROWS); return this }
  range(from, to) { this.off = from; this.lim = Math.min(to - from + 1, MAX_ROWS); return this }
  single() { this.one = 'single'; return this }
  maybeSingle() { this.one = 'maybe'; return this }

  sql() {
    const where = this.where.length ? ` WHERE ${this.where.join(' AND ')}` : ''
    const sort = this.sort.length ? ` ORDER BY ${this.sort.join(', ')}` : ''
    const inner = `SELECT ${this.cols} FROM public.${this.table}${where}${sort} LIMIT ${Number(this.lim)} OFFSET ${Number(this.off)}`
    // json_agg gives the rows as PostgREST does: ISO timestamps, plain numbers, nested jsonb.
    return `SELECT coalesce(json_agg(row_to_json(t)), '[]'::json) AS rows FROM (${inner}) t`
  }
  async send() {
    const { rows, error } = await this.run(this.sql(), this.params, this.table)
    if (error) return { data: null, error }
    if (!this.one) return { data: rows, error: null }
    if (rows.length === 1 || (this.one === 'maybe' && !rows.length)) return { data: rows[0] || null, error: null }
    return { data: null, error: { message: `expected one row, found ${rows.length}`, code: 'PGRST116' } }
  }
  then(ok, bad) { return this.send().then(ok, bad) }
}

/** Open the copy: { db (Supabase-shaped), pg (agent-db client), at, name, failures, close() }. Throws if unusable. */
async function openNightlyCopy({ app, ...login } = {}) {
  const c = copyLogin(login)
  const failures = []
  let pg = null
  try {
    pg = await require('../../services/shared/agent-db.cjs').connect({ url: c.url, app })
    pg.on('error', (e) => failures.push(`connection: ${e.message}`))
    await pg.query('SET default_transaction_read_only = on')
    await pg.query("SET timezone = 'UTC'")
  } catch (e) {
    if (pg) await pg.end().catch(() => {})
    throw new Error(`the nightly copy could not be opened (${e.message})`)
  }
  const run = async (sql, params, table) => {
    try { return { rows: (await pg.query(sql, params)).rows[0].rows } } catch (e) {
      failures.push(`${table.replace(/"/g, '')}: ${e.message}`)
      return { error: { message: e.message, code: e.code } }
    }
  }
  const noted = (e) => { failures.push(e.message); return e }
  /** Every call goes through here, so a method this client lacks is recorded even if the caller swallows it. */
  const guard = (read) => new Proxy(read, {
    get(t, k) {
      const v = t[k]
      if (v === undefined && typeof k === 'string') throw noted(new Error(`nightly-copy client: ${k}() is not supported`))
      if (typeof v !== 'function') return v
      return (...a) => {
        let r
        try { r = v.apply(t, a) } catch (e) { throw noted(e) }
        return r === t ? guard(t) : r
      }
    },
  })
  return { db: { from: (table) => guard(new Read(run, table)) }, pg, at: c.at, name: c.db, failures, close: () => pg.end().catch(() => {}) }
}

module.exports = { openNightlyCopy, copyLogin, snapshotAt, Read, MAX_ROWS }
