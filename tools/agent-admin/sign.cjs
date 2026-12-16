#!/usr/bin/env node
// The half of the agent-admin door that can read the key (job #410). Run ONLY as
// the key's owner:  sudo -n -u popty node tools/agent-admin/sign.cjs
// stdin  {"agentId","method","path","body","key"?}   key = a named extra key (e.g. "kai" -> agent-admin-kai.key)
//    stdout  the x-agent-admin header value.
// It signs; it never prints the key, and it refuses an unnamed agent.
'use strict';
const { signRequest } = require('./sign-request.cjs');

let raw = '';
process.stdin.on('data', (d) => { raw += d; });
process.stdin.on('end', () => {
  try {
    process.stdout.write(signRequest(JSON.parse(raw)));
  } catch (e) {
    process.stderr.write(`sign refused: ${e.message}\n`);
    process.exit(2);
  }
});
