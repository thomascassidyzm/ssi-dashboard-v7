// One signing step for the agent-admin door, shared by sign.cjs (run as popty via sudo)
// and call.cjs's no-sudo fallback (job #268·AY: hetzner-1 workers run no-new-privileges,
// so sudo is refused; they sign in-process with the key granted to them under
// ~/.config/cs-grant/popty/). Same signHeader, same key format, same agent-id prefix rule.
'use strict';
const os = require('os');
const path = require('path');
const { signHeader, loadKey, keyFileFor } = require('../../services/shared/agent-admin-identity.cjs');

const GRANT_BASE = path.join(os.homedir(), '.config', 'cs-grant', 'popty', 'agent-admin.key');

function signRequest({ agentId, method, path: urlPath, body, key: keyName }, base) {
  const key = loadKey(keyFileFor(keyName, base));
  if (key.agentIdPrefix && !String(agentId).startsWith(key.agentIdPrefix + '-')) throw new Error(`this key signs only agent ids starting ${key.agentIdPrefix}-`);
  return signHeader({ secret: key.secret, agentId, method, path: urlPath, body });
}

module.exports = { signRequest, GRANT_BASE };
