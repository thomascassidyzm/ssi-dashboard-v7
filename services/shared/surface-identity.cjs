'use strict'
// The cron fleet's identity for Popty's notices to Watson rooms. Read here, not through
// command-surface/ops/cs-cron-identity.js: user popty cannot enter that checkout (0700 since 20 Dec), and the
// swallowed error turned every notice into a 403 (cs #864). An unreadable session is logged, never silent.
const fs = require('fs')
const FILE = process.env.CS_SESSION_FILE || '/home/tomcassidy/.cs-cron-session'
function identityHeaders(surface) {
  try {
    const session = fs.readFileSync(FILE, 'utf8').trim()
    if (session.startsWith('v2.')) return { Cookie: `cs_user=${session}`, Origin: surface }
    console.error('[surface-identity] the session file is not a v2 session; notices will be refused')
  } catch (e) { console.error(`[surface-identity] session unreadable (${e.code}); notices will be refused`) }
  return {}
}
module.exports = { identityHeaders }
