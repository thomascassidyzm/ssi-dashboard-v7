'use strict'
/**
 * ALLOWANCE PACING FOR KAI'S WORKS (cs #794·AR) — how many courses the works manager keeps building at once.
 *
 * The gauge is the surface's one usage file (command-surface ops/account-usage.json), read through Popty's own
 * claude-config helpers — the same reader the account picker uses, so the page and the picker never disagree.
 * The account is kai-gmail (claude-config FIRST_EMAIL), which the picker bills first.
 *
 * Aim: use the week up near its reset. Behind the pro-rata share → as many courses as the box gives lanes for;
 * near the share → two; well ahead → one. NEVER ZERO: pace alone never pauses the works (r-2026-11-19, and the
 * brief). A full week (the picker's own full mark) is not this module's business: the picker moves the build to
 * another account or Popty's auto-resume waits for the reset, and the page says so.
 */
const cfg = require('../shared/claude-config.cjs')

const MAX_WANTED = 4 // the box gate's green lane count (course-builder build-lanes.cjs); Popty queues beyond its own gate

function pace({ usage = cfg.readUsage(), now = Date.now(), email = cfg.FIRST_EMAIL } = {}) {
  const key = Object.keys(usage || {}).find((k) => k.toLowerCase() === email) || email
  const g = (usage || {})[key] || null
  const used = cfg.weeklyPct(g)
  const share = cfg.weeklyShare(g, now)
  const resetAt = g && Date.parse(g.weekly_all_resets_at) ? new Date(Date.parse(g.weekly_all_resets_at)).toISOString() : null
  let wanted = 2, why = 'gauge unreadable: steady at two courses'
  if (used !== null && share !== null) {
    if (used < share - cfg.PACE_SLACK_PCT) { wanted = MAX_WANTED; why = `behind pace (${Math.round(used)}% used, ${Math.round(share)}% of the week gone): build as many as the box allows` }
    else if (used <= share + cfg.PACE_SLACK_PCT) { wanted = 2; why = `on pace (${Math.round(used)}% used vs ${Math.round(share)}% of the week)` }
    else { wanted = 1; why = `ahead of pace (${Math.round(used)}% used vs ${Math.round(share)}% of the week): one at a time, never none` }
  }
  return {
    account: email, used, left: used === null ? null : Math.max(0, 100 - used), share: share === null ? null : Math.round(share),
    resetAt, readAt: g?.weekly_all_read_at || null, wanted, why,
  }
}

module.exports = { pace, MAX_WANTED }
