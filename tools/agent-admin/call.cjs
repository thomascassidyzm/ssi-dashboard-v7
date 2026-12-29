#!/usr/bin/env node
// Call a Popty admin route as a NAMED AGENT (job #410).
//   node tools/agent-admin/call.cjs --agent <your-id> METHOD /api/path [json-body | --body-file path.json]
// e.g. node tools/agent-admin/call.cjs --agent aran-watson GET /api/recording/languages
// Your agent id is recorded in Popty's log and in every response's "by" field —
// use a stable, honest one (job label or Watson name). The request is signed for
// this method + path + body only and is good for 60 s, once. Scopes the key
// carries: voice-slot:write, takes:read, and admin:all = EVERY /api/admin and
// /api/voicelab route, read and write (Kai's agents; e.g. POST /api/admin/unapprove-seeds,
// POST /api/admin/recompute-decompositions — both dry-run unless "apply":true).
// Kai's agents: add  --key kai --agent kai-<id>  to sign with the Kai-only admin:all key (agent ids must start kai-).
// Pod jobs (job #809): add  --key pods --agent pods-<job>-<what>  — the standing pod:write key: held pod lines,
// stage-draft, audio-plan, POST /api/admin/pods/:course/{clone,language-text,switchover,rerecord,switch-clips,splice}; nothing else.
// Popty is http://localhost:3470.
'use strict';
const { execFileSync } = require('child_process');
const path = require('path');

const args = process.argv.slice(2);
const ai = args.indexOf('--agent');
if (ai < 0 || !args[ai + 1]) { console.error('usage: call.cjs --agent <id> METHOD /path [json]'); process.exit(64); }
const agentId = args[ai + 1];
args.splice(ai, 2);
// --body-file <path>: read the JSON body from a file (argv is capped near 128 KB per argument).
// --key <name>: sign with the named extra key (Kai's agents: --key kai --agent kai-<job>).
const ki = args.indexOf('--key');
let keyName;
if (ki >= 0) { keyName = args[ki + 1]; args.splice(ki, 2); }
const bi = args.indexOf('--body-file');
let bodyFromFile;
if (bi >= 0) { bodyFromFile = require('fs').readFileSync(args[bi + 1], 'utf8'); args.splice(bi, 2); }
const [method, urlPath, bodyArg] = args;
const bodyStr = bodyFromFile !== undefined ? bodyFromFile : bodyArg;
if (!method || !urlPath || !urlPath.startsWith('/')) { console.error('usage: call.cjs --agent <id> METHOD /path [json]'); process.exit(64); }
const body = bodyStr ? JSON.parse(bodyStr) : undefined;
const base = process.env.POPTY_URL || 'http://localhost:3470';

const signInput = { agentId, method, path: urlPath, body, key: keyName };
let header;
try {
  header = execFileSync('sudo', ['-n', '-u', 'popty', 'node', path.join(__dirname, 'sign.cjs')], {
    input: JSON.stringify(signInput), encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
  }).trim();
} catch (sudoErr) {
  // No sudo (hetzner-1 workers run no-new-privileges, job #268·AY): sign in-process with the
  // key granted to this user under ~/.config/cs-grant/popty/ — same key, same identity, same audit.
  const { signRequest, GRANT_BASE } = require('./sign-request.cjs');
  try { header = signRequest(signInput, process.env.POPTY_AGENT_ADMIN_GRANT_FILE || GRANT_BASE); } catch (e) {
    console.error(`sign refused: sudo failed (${String(sudoErr.stderr || sudoErr.message).trim()}) and the granted key failed (${e.message})`);
    process.exit(2);
  }
}

(async () => {
  const res = await fetch(base + urlPath, {
    method,
    headers: { 'x-agent-admin': header, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  console.log(text);
  process.exit(res.ok ? 0 : 1);
})();
