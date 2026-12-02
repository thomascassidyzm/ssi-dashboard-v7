// services/shared/agent-admin-identity.cjs
//
// THE SANCTIONED DOOR FOR AN AGENT AT A POPTY ADMIN ROUTE (job #410, 2026-10-14).
//
// The admin routes want a signed-in admin session, and an agent has none, so
// agents were going round the door (hand-written DB code, owner logins). This is
// the door instead: a same-host caller proves it holds the key in /etc/popty by
// signing the request, names itself, and is held to a short list of scopes.
// Every call is attributed (agent id in the log and in the response) and bound
// to ONE method + path + body, so a captured header cannot be replayed against
// another route or with another payload.
//
// Why a signature and not a bearer token: agents run as the same Unix user as
// Tom and cannot read /etc/popty (0700 popty). The signing helper
// (tools/agent-admin/call.cjs) therefore asks the key's owner to sign:
// `sudo -n -u popty node tools/agent-admin/sign.cjs`. The key never reaches the
// agent's memory, argv or environment.
//
// Header:  x-agent-admin: v1.<agentId>.<unix-seconds>.<hex hmac-sha256>
// Signed:  v1 \n agentId \n ts \n METHOD \n path-with-query \n sha256(body JSON)
//
// Key file (JSON, popty-only):  { "secret": "<hex>", "scopes": ["voice-slot:write", ...] }
// Scopes are held by the KEY, not claimed by the caller; a route names the one
// scope it needs and the key either carries it or the call is refused 403.

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SCOPES = Object.freeze({
  VOICE_SLOT_WRITE: 'voice-slot:write',
  TAKES_READ: 'takes:read',
  // A signed agent ACTING on an artist's booth (cs #809): any non-GET under
  // /api/recording/voice/:voiceId — flag a take, upload, re-record, setup check.
  // No standing key carries it; admin:all satisfies it, as it does every scope.
  TAKES_WRITE: 'takes:write',
  // Kai's agents (Tom 2026-10-14, r-2026-10-14-kai-is-team-his-agents-get): the
  // whole /api/admin and /api/voicelab surface, read and write. A key carrying
  // it satisfies EVERY narrower scope too.
  ADMIN_ALL: 'admin:all',
  // POD WORK, AND NOTHING ELSE (Tom 2026-11-03, job #809: "Y" to one standing
  // pod-only key instead of a job-scoped admin:all; r-2026-11-03-agents-act-on-
  // popty-only-thr — agents act on Popty only through its API, triggering the
  // tools it already has). Covers: edit held pod lines, clone a pod to a held
  // slug and stage it, read its audio plan, move a staged line into the
  // language's pod text, switch over with learner progress migrated. The routes
  // that accept it call requireAdminOrAgent(req, res, SCOPES.POD_WRITE); every
  // other admin route still refuses it 403 (agentFromRequest only admits
  // admin:all). Render and link-clip have their own doors (x-agent-id).
  // THE KEY: /etc/popty/agent-admin-pods.key (popty 0600, scopes ["pod:write"],
  // agentIdPrefix "pods"). Pod jobs sign with `tools/agent-admin/call.cjs --key
  // pods --agent pods-<job>-<what>`, never with an admin:all key.
  POD_WRITE: 'pod:write',
});

const HEADER = 'x-agent-admin';
const DEFAULT_KEY_FILE = '/etc/popty/agent-admin.key';
// Extra keys sit beside the shared one as agent-admin-<name>.key (job: Kai-only admin:all key).
// A key file may carry "agentIdPrefix": it then verifies ONLY agent ids "<prefix>-..." (a bare "<prefix>" is refused),
// so a Kai key cannot be used to sign as anyone else.
const KEY_NAME = /^[a-z0-9]{2,32}$/;
function keyFileFor(name, base = process.env.POPTY_AGENT_ADMIN_KEY_FILE || DEFAULT_KEY_FILE) {
  if (!name) return base;
  if (!KEY_NAME.test(name)) throw new Error(`key name must match ${KEY_NAME}`);
  return path.join(path.dirname(base), `agent-admin-${name}.key`);
}
const MAX_SKEW_S = 60;
const AGENT_ID = /^[a-z0-9][a-z0-9_.:-]{1,63}$/;

function loopbackDirect(req) {
  const addr = req.socket?.remoteAddress || '';
  const loop = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
  return loop && !req.headers['x-forwarded-for'] && !req.headers['x-real-ip'];
}

function bodyDigest(body) {
  const canonical = body && typeof body === 'object' && Object.keys(body).length ? JSON.stringify(body) : '';
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function signingString({ agentId, ts, method, path, body }) {
  return ['v1', agentId, String(ts), String(method).toUpperCase(), path, bodyDigest(body)].join('\n');
}

/** Used by the signing helper, in the popty-owned process that can read the key. */
function signHeader({ secret, agentId, method, path, body, ts = Math.floor(Date.now() / 1000) }) {
  if (!AGENT_ID.test(agentId || '')) throw new Error(`agent id must match ${AGENT_ID} (got ${agentId})`);
  const sig = crypto.createHmac('sha256', secret).update(signingString({ agentId, ts, method, path, body })).digest('hex');
  return `v1.${agentId}.${ts}.${sig}`;
}

function loadKey(file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!raw || typeof raw.secret !== 'string' || raw.secret.length < 32) throw new Error('agent-admin key file has no usable secret');
  return { secret: raw.secret, scopes: Array.isArray(raw.scopes) ? raw.scopes : [], agentIdPrefix: typeof raw.agentIdPrefix === 'string' ? raw.agentIdPrefix : null };
}

/** Every key the door honours: the shared file, then each agent-admin-<name>.key beside it. Unreadable extras are skipped. */
function loadAllKeys(file) {
  const keys = [loadKey(file)];
  const dir = path.dirname(file);
  let names = [];
  try { names = fs.readdirSync(dir); } catch { /* shared key already loaded; extras unlistable */ }
  for (const n of names.sort()) {
    if (!/^agent-admin-[a-z0-9]{2,32}\.key$/.test(n)) continue;
    try { keys.push(loadKey(path.join(dir, n))); } catch { /* a broken extra never takes the door down */ }
  }
  return keys;
}

function prefixAllows(k, agentId) {
  return !k.agentIdPrefix || agentId.startsWith(k.agentIdPrefix + '-');
}

/** The verified agent user for a request the front door admitted with admin:all, else null. */
function agentFromRequest(req) {
  return req.agentAdmin && keyHasScope(req.agentAdmin.scopes, SCOPES.ADMIN_ALL) ? req.agentAdmin.user : null;
}

/**
 * kai_go (Tom 2026-10-15): a call verified by the Kai-ONLY key (agentIdPrefix 'kai',
 * admin:all, id "kai-...") satisfies the beta/released "tom_go" gate. Returns the agent
 * id to record in the audit/undo log, else null. The shared key never counts, even for
 * a kai- id, because only the Kai key is bound to the prefix.
 */
function kaiGoFromRequest(req) {
  const a = req && req.agentAdmin;
  if (!a || a.keyPrefix !== 'kai' || !keyHasScope(a.scopes, SCOPES.ADMIN_ALL)) return null;
  return typeof a.agent === 'string' && a.agent.startsWith('kai-') ? a.agent : null;
}

/**
 * A verified agent whose key lacks admin:all, at a route that admits admin:all
 * only. requireAdmin answers it 403 naming the missing scope, instead of the 401
 * "Authentication required" a sessionless caller gets — the caller DID
 * authenticate; its key just does not reach this route. Never a way in.
 */
function agentWithoutAdminAll(req) {
  return !!(req && req.agentAdmin && !keyHasScope(req.agentAdmin.scopes, SCOPES.ADMIN_ALL));
}

function keyHasScope(scopes, scope) {
  return Array.isArray(scopes) && (scopes.includes(scope) || scopes.includes(SCOPES.ADMIN_ALL));
}

/**
 * Build a verifier. `check(req, scope)` answers:
 *   null                         — no x-agent-admin header: not an agent attempt
 *   { ok:true, agent, user }     — verified; `user` is admin-shaped for the route
 *   { ok:false, status, error }  — an attempt that failed; the route answers it
 *                                  and never falls back to another door
 */
function createAgentAdminVerifier({ keyFile = process.env.POPTY_AGENT_ADMIN_KEY_FILE || DEFAULT_KEY_FILE, key = null, keys: keysIn = null, now = () => Date.now(), logger = console } = {}) {
  const keysOpt = keysIn || (key ? [key] : null);
  const seen = new Map(); // signature -> expiry ms (replay window)

  function check(req, scope) {
    const header = String(req.headers[HEADER] || '').trim();
    if (!header) return null;
    const fail = (status, error) => {
      logger.warn?.(`[AgentAdmin] REFUSED ${req.method} ${req.originalUrl}: ${error}`);
      return { ok: false, status, error };
    };
    if (!loopbackDirect(req)) return fail(403, 'agent identity is accepted from the same host only');
    const m = header.match(/^v1\.([a-z0-9_.:-]+)\.(\d{9,11})\.([0-9a-f]{64})$/);
    if (!m) return fail(401, 'malformed x-agent-admin header');
    const [, agentId, tsRaw, sig] = m;
    if (!AGENT_ID.test(agentId)) return fail(401, 'bad agent id');
    const ts = Number(tsRaw);
    if (Math.abs(now() / 1000 - ts) > MAX_SKEW_S) return fail(401, 'signature expired (clock skew > 60s)');

    let keys = keysOpt;
    if (!keys) {
      try { keys = loadAllKeys(keyFile); } catch (e) { return fail(503, `agent identity is not provisioned (${e.code || e.message})`); }
    }
    const path = req.originalUrl;
    const got = Buffer.from(sig, 'hex');
    const k = keys.find((c) => {
      if (!prefixAllows(c, agentId)) return false;
      const want = crypto.createHmac('sha256', c.secret)
        .update(signingString({ agentId, ts, method: req.method, path, body: req.body })).digest();
      return got.length === want.length && crypto.timingSafeEqual(got, want);
    });
    if (!k) return fail(401, 'signature does not match this method, path and body');
    if (seen.has(sig)) return fail(401, 'signature already used');
    for (const [s, exp] of seen) if (exp <= now()) seen.delete(s);
    seen.set(sig, now() + (MAX_SKEW_S * 2) * 1000);
    // scope null = judge the signature only and hand back what the key carries,
    // so the front-door middleware can verify ONCE (a signature is single-use)
    // and each gate asks keyHasScope() afterwards.
    if (scope && !keyHasScope(k.scopes, scope)) return fail(403, `the agent key does not carry scope ${scope}`);

    logger.info?.(`[AgentAdmin] ${agentId} ${req.method} ${path} scope=${scope || 'verified'}`);
    return {
      ok: true,
      agent: agentId,
      scope,
      scopes: k.scopes,
      keyPrefix: k.agentIdPrefix || null,
      // Admin-shaped so existing handlers that read user.email / role keep working,
      // and the attribution is unmistakable in every log line that prints it.
      user: { kind: 'agent', id: agentId, email: `agent:${agentId}`, name: `agent ${agentId}`, role: 'admin', courses: '*', verified: false, viaAgentKey: true },
    };
  }

  return { check };
}

/**
 * THE FRONT DOOR for whole path prefixes (/api/admin, /api/voicelab): an
 * x-agent-admin request is verified once, here, and — if the key carries
 * admin:all — stamped on req.agentAdmin so every existing gate (requireAdmin,
 * requireDashboardUser, requireAdminOrAgent) admits it as an attributed admin.
 * A request with no header passes through untouched; one that fails verification
 * is answered here and never falls back to another door. The verified agent id
 * becomes x-agent-id so the content-edit gate records it, and every call's
 * outcome is logged with the identity.
 */
function agentFrontDoor(verifier, { prefixes, logger = console }) {
  return function frontDoor(req, res, next) {
    if (!req.headers[HEADER]) return next();
    const p = req.path || '';
    if (!prefixes.some((x) => p === x || p.startsWith(x + '/'))) return next();
    const r = verifier.check(req, null);
    if (!r.ok) return res.status(r.status).json({ error: r.error, code: 'AGENT_IDENTITY_REFUSED' });
    req.agentAdmin = r;
    req.headers['x-agent-id'] = r.agent;
    res.setHeader('x-agent-admin-by', r.agent);
    res.on('finish', () => logger.info?.(`[AgentAdmin] ${r.agent} ${req.method} ${req.originalUrl} -> ${res.statusCode}`));
    next();
  };
}

/**
 * Wrap a route's normal admin gate: an agent attempt is judged here, anything
 * else falls through to `requireAdmin` untouched.
 */
function adminOrAgent(verifier, requireAdmin) {
  return async function gate(req, res, scope) {
    // Already judged by the front-door middleware: use that verdict, never a
    // second check (the signature is single-use).
    if (req.agentAdmin) {
      if (!keyHasScope(req.agentAdmin.scopes, scope)) { res.status(403).json({ error: `the agent key does not carry scope ${scope}`, code: 'AGENT_IDENTITY_REFUSED' }); return null; }
      return req.agentAdmin.user;
    }
    const r = verifier.check(req, scope);
    if (!r) return requireAdmin(req, res);
    if (!r.ok) { res.status(r.status).json({ error: r.error, code: 'AGENT_IDENTITY_REFUSED' }); return null; }
    req.agentAdmin = r;
    return r.user;
  };
}

module.exports = { keyFileFor, loadAllKeys, SCOPES, HEADER, signHeader, createAgentAdminVerifier, adminOrAgent, agentFrontDoor, keyHasScope, agentFromRequest, agentWithoutAdminAll, kaiGoFromRequest, loadKey, bodyDigest };
