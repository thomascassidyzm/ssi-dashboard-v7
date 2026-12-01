'use strict'
// Reads the script-view snapshot of eng_for_sin (taken through Popty's own
// GET /api/production/eng_for_sin/script-view, 50 seeds per call) — no DB access.
// SNAP dir: $EFS_SNAP or ~/ssi-evidence/ssi-dashboard-v7/ops/eng-for-sin-rebuild/snap
const fs = require('fs'), path = require('path'), os = require('os')
const SNAP = process.env.EFS_SNAP || path.join(os.homedir(), 'ssi-evidence/ssi-dashboard-v7/ops/eng-for-sin-rebuild/snap')
function seeds() {
  const out = []
  for (const f of fs.readdirSync(SNAP).filter((f) => /^sv_\d+\.json$/.test(f)).sort()) out.push(...JSON.parse(fs.readFileSync(path.join(SNAP, f), 'utf8')).seeds)
  return out.sort((a, b) => a.seed_number - b.seed_number)
}
// short id for a phrase row: D (debut) | C01 | B01 | U01 ...
const shortId = (p) => (p.type === 'lego_debut' ? 'D' : String(p.id).split(':').pop().slice(8))
module.exports = { SNAP, seeds, shortId }
