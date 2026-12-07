#!/usr/bin/env node
'use strict';
// READ-ONLY GDPR SUBJECT LOOKUP BY EMAIL (cs #445·AQ, 2026-12-07).
//
// Why it exists: a subject-access / erasure request (b3l***, Aran, #431·AQ → #438·AQ) could only be
// answered for the stores some tool already read; family and class invites, bug reports, Paddle,
// Popty recordists and the old app had NO read route, so the answer stayed "we can't say".
// This is that route: one committed tool, run unchanged, that says hit / no hit per store.
//
// It returns LOCATIONS ONLY: store, table.column or API, hit or not, how many rows. Never the
// email, a name, an id or any row content. It writes nothing anywhere and deletes nothing.
//
//   node tools/lookup/gdpr-lookup.cjs --email <address> [--only db|paddle|stripe|legacy]
//
// Stores:
//   db      The shared SSi database through the agent-db door (agent_script login, 5 s per statement).
//           DISCOVERED, not listed: every column in public/auth whose name contains "email" — so a
//           store added next month is covered without editing this file. Text, citext, varchar and
//           text[] columns are matched case-insensitively; jsonb columns by a lower-cased text search
//           for the quoted address; *_sha256 / *_hash columns by sha256(lower(address)) hex.
//           Tables over BIG_TABLE rows are matched exactly on the lower-cased value only (so an index
//           can serve it); the result says so. A column the login cannot read, or that runs past the
//           cap, is reported as such — never as "no hit".
//   paddle  GET /customers?email= on the live Paddle account (~/.secrets/paddle.env).
//   stripe  GET /v1/customers?email= on SSi's Stripe account, IF a key is held (~/.secrets/ssi-stripe.env,
//           STRIPE_SECRET_KEY). None is held today; the result says so. Hexagon's key is another business
//           and is never used here.
//   legacy  The old app's own public answer, GET api.saysomethingin.com/4/membership/users/check-access
//           — the same call the learner app makes at sign-in. It answers has_access only: false means
//           "no account OR no access", so a false is "no access found", not "no record".
//
// Output: JSON on stdout. Exit 64 on a usage error. A store that fails is reported, never fatal.

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}$/;
const BIG_TABLE = 1_000_000;
const SECRETS = path.join(os.homedir(), '.secrets');

// Plain-English labels for the stores people ask about. Anything discovered but not named here is
// still checked and reported under its table.column.
const LABELS = {
  learners: 'Learner accounts',
  learner_emails: 'Learner secondary emails',
  family_members: 'Family memberships and invites',
  class_invites: 'Class invites',
  school_staff_invites: 'School staff invites',
  bug_reports: 'Bug reports',
  marketing_contacts: 'Marketing contacts (incl. HubSpot imports)',
  marketing_imports: 'Marketing import staging',
  marketing_suppressions: 'Marketing suppressions',
  email_access_grants: 'Pre-granted email access',
  legacy_ssi_checks: 'Old-app access checks',
  legacy_access_cache: 'Old-app access cache',
  recordist_emails: 'Popty recordists (booth voices)',
  word_game_reviewers: 'Word-game reviewers',
  support_claim_outreach: 'Support claim outreach',
  users: 'Sign-in accounts (auth.users)',
};

class UsageError extends Error {}
const usage = (m) => { throw new UsageError(m); };

function parseArgs(argv) {
  const out = { only: null, email: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--email') out.email = argv[++i];
    else if (a === '--only') out.only = argv[++i];
    else if (!a.startsWith('--') && !out.email) out.email = a;
    else usage(`unknown argument ${a}`);
  }
  const email = String(out.email || '').trim().toLowerCase();
  if (!EMAIL.test(email)) usage('needs --email <address>');
  if (out.only && !['db', 'paddle', 'stripe', 'legacy'].includes(out.only)) usage('--only must be db, paddle, stripe or legacy');
  return { email, only: out.only };
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const qi = (s) => '"' + String(s).replace(/"/g, '""') + '"';

// The discovery query: every email-named column, its type and the table's estimated size.
const DISCOVER = `SELECT c.table_schema, c.table_name, c.column_name, c.data_type, c.udt_name,
  coalesce(cl.reltuples, 0)::bigint AS est_rows
  FROM information_schema.columns c
  JOIN pg_namespace n ON n.nspname = c.table_schema
  LEFT JOIN pg_class cl ON cl.relnamespace = n.oid AND cl.relname = c.table_name
  WHERE c.table_schema IN ('public', 'auth') AND c.column_name ILIKE '%email%'
    AND c.table_name NOT LIKE 'pg\\_%'
  ORDER BY c.table_schema, c.table_name, c.column_name LIMIT 300`;

/** One discovered column → { sql, values, how } or { skip }. Pure: no I/O. */
function probeFor(col, email) {
  const t = `${qi(col.table_schema)}.${qi(col.table_name)}`;
  const c = qi(col.column_name);
  const big = Number(col.est_rows) > BIG_TABLE;
  const name = col.column_name.toLowerCase();
  const udt = String(col.udt_name || '').toLowerCase();
  const count = (where, values, how) => ({ sql: `SELECT count(*)::int AS n FROM (SELECT 1 FROM ${t} WHERE ${where} LIMIT 1000) x`, values, how });
  if (/sha|hash|digest/.test(name)) {
    const h = sha256(email);
    if (udt === 'bytea') return count(`${c} = decode($1, 'hex')`, [h], 'sha256 of the address');
    return count(`lower(${c}::text) = $1`, [h], 'sha256 of the address');
  }
  if (udt === '_text' || udt === '_varchar' || udt === '_citext') {
    return big
      ? count(`${c} @> ARRAY[$1]::${udt.slice(1)}[]`, [email], 'exact lower-case (big table)')
      : count(`EXISTS (SELECT 1 FROM unnest(${c}) e WHERE lower(e::text) = $1)`, [email], 'case-insensitive');
  }
  if (udt === 'text' || udt === 'varchar' || udt === 'citext' || udt === 'bpchar') {
    return big
      ? count(`${c} = $1`, [email], 'exact lower-case (big table)')
      : count(`lower(${c}) = $1`, [email], 'case-insensitive');
  }
  if (udt === 'jsonb' || udt === 'json') {
    if (big) return { skip: 'json column on a big table: not searched' };
    return count(`position($1 in lower(${c}::text)) > 0`, [JSON.stringify(email)], 'text search inside json');
  }
  return { skip: `column type ${udt} not searched` };
}

function labelFor(col) {
  return LABELS[col.table_name] || null;
}

async function readDb(email, { connect = () => require('../../services/shared/agent-db.cjs').connect() } = {}) {
  const pg = await connect();
  const out = [];
  try {
    const cols = (await pg.query(DISCOVER)).rows;
    for (const col of cols) {
      const where = `${col.table_schema}.${col.table_name}.${col.column_name}`;
      const row = { store: labelFor(col) || col.table_name, where };
      const p = probeFor(col, email);
      if (p.skip) { out.push({ ...row, result: 'not searched', note: p.skip }); continue; }
      try {
        const r = await pg.query(p.sql, p.values);
        const n = r.rows[0].n;
        out.push({ ...row, result: n ? 'HIT' : 'no hit', rows: n, how: p.how });
      } catch (e) {
        const msg = String(e.message || e);
        const result = /permission denied/i.test(msg) ? 'not readable (no permission for this login)'
          : /statement timeout|canceling statement/i.test(msg) ? 'not readable (ran past the 5 s cap)'
          : 'error';
        out.push({ ...row, result, note: result === 'error' ? msg.slice(0, 160) : undefined });
      }
    }
  } finally { await pg.end(); }
  return out;
}

function envFile(name) {
  const f = path.join(SECRETS, name);
  if (!fs.existsSync(f)) return null;
  const env = {};
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

async function getJson(url, headers = {}, ms = 10000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { headers, signal: ctl.signal });
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  } finally { clearTimeout(timer); }
}

async function readPaddle(email, { env = envFile('paddle.env'), get = getJson } = {}) {
  const store = 'Paddle customers';
  if (!env || !env.PADDLE_API_KEY) return { store, where: 'Paddle API', result: 'not readable (no Paddle key held)' };
  const host = env.PADDLE_ENV === 'sandbox' ? 'sandbox-api.paddle.com' : 'api.paddle.com';
  const r = await get(`https://${host}/customers?email=${encodeURIComponent(email)}&per_page=50`, { Authorization: `Bearer ${env.PADDLE_API_KEY}` });
  if (r.status !== 200 || !Array.isArray(r.body?.data)) return { store, where: `${host} /customers`, result: `error (HTTP ${r.status})` };
  const n = r.body.data.length;
  return { store, where: `${host} /customers?email=`, result: n ? 'HIT' : 'no hit', rows: n, how: 'Paddle email filter (exact)' };
}

async function readStripe(email, { env = envFile('ssi-stripe.env'), get = getJson } = {}) {
  const store = 'Stripe customers (SSi)';
  if (!env || !env.STRIPE_SECRET_KEY) return { store, where: 'Stripe API', result: 'not readable (no SSi Stripe key held on this box)' };
  const r = await get(`https://api.stripe.com/v1/customers?limit=100&email=${encodeURIComponent(email)}`, { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` });
  if (r.status !== 200 || !Array.isArray(r.body?.data)) return { store, where: 'api.stripe.com /v1/customers', result: `error (HTTP ${r.status})` };
  const n = r.body.data.length;
  return { store, where: 'api.stripe.com /v1/customers?email=', result: n ? 'HIT' : 'no hit', rows: n, how: 'Stripe email filter (exact, case-sensitive)' };
}

const LEGACY_URL = 'https://api.saysomethingin.com/4/membership/users/check-access';
async function readLegacy(email, { get = getJson } = {}) {
  const store = 'Old app (legacy membership)';
  const where = 'api.saysomethingin.com /4/membership/users/check-access';
  let r;
  try { r = await get(`${LEGACY_URL}?email=${encodeURIComponent(email)}`, {}, 5000); } catch (e) { return { store, where, result: 'not readable (old app did not answer)' }; }
  if (r.status !== 200 || typeof r.body?.has_access !== 'boolean') return { store, where, result: `error (HTTP ${r.status})` };
  return r.body.has_access
    ? { store, where, result: 'HIT', how: 'has_access true: an old-app account with access exists' }
    : { store, where, result: 'no access found', how: 'has_access false covers both "no account" and "account without access"; the old app gives no finer answer' };
}

async function lookup(argv, deps = {}) {
  const { email, only } = parseArgs(argv);
  const want = (k) => !only || only === k;
  const stores = [];
  const guard = async (name, fn) => {
    try { const r = await fn(); stores.push(...(Array.isArray(r) ? r : [r])); }
    catch (e) { stores.push({ store: name, result: 'not readable', note: String(e.message || e).slice(0, 160) }); }
  };
  if (want('db')) await guard('Shared SSi database', () => readDb(email, deps.db));
  if (want('paddle')) await guard('Paddle customers', () => readPaddle(email, deps.paddle));
  if (want('stripe')) await guard('Stripe customers (SSi)', () => readStripe(email, deps.stripe));
  if (want('legacy')) await guard('Old app (legacy membership)', () => readLegacy(email, deps.legacy));
  const hits = stores.filter((s) => s.result === 'HIT');
  const gaps = stores.filter((s) => /^not readable|^error/.test(s.result));
  return {
    kind: 'gdpr-lookup',
    at: new Date().toISOString(),
    query: 'one address (not echoed)',
    summary: `${hits.length} store(s) hit, ${gaps.length} not readable, ${stores.length} checked`,
    hits: hits.map((s) => s.where),
    stores,
  };
}

async function main(argv = process.argv.slice(2), deps = {}, print = (s) => console.log(s)) {
  print(JSON.stringify(await lookup(argv, deps), null, 2));
}

if (require.main === module) {
  main().catch((e) => {
    console.error(`gdpr-lookup: ${e.message}`);
    process.exit(e instanceof UsageError ? 64 : 1);
  });
}

module.exports = { parseArgs, probeFor, DISCOVER, readPaddle, readStripe, readLegacy, lookup, main, UsageError };
