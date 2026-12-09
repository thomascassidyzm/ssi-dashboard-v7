#!/usr/bin/env node
'use strict'
/**
 * run.cjs — one pass of Kai's course-build loop (cs #619·AR). See services/kai-loop/loop.cjs.
 *
 *   node tools/kai-loop/run.cjs            one pass; exits 0 at once while the switch is OFF
 *   node tools/kai-loop/run.cjs --status   the switch, warn-before-bite state, open cards, last pass; changes nothing
 *
 * Started nightly at 22:30 London by ops/systemd/popty-kai-loop.timer (inside apply-changeset's quiet hours). The
 * timer only opens the window: which course is checked is Kai's Y on the week's sequencing card.
 */
const path = require('path')
const R = path.resolve(__dirname, '../..')
const S = require(R + '/services/kai-loop/state.cjs')

if (process.argv.includes('--status')) {
  const st = S.load()
  const open = st.queue.filter((q) => !q.answer)
  console.log(JSON.stringify({ state_file: S.FILE(), switch: st.switch, bite: st.bite, open_cards: open.length,
    by_class: Object.fromEntries(Object.keys(S.CLASSES).map((k) => [k, open.filter((q) => String(q.class) === k).length])),
    last: st.last || null }, null, 1))
  process.exit(0)
}
try {
  const out = require(R + '/services/kai-loop/loop.cjs').runOnce()
  if (out.skipped) console.log(`kai-loop: ${out.skipped}`)
  process.exit(out.courses && out.courses.some((c) => c.error) ? 1 : 0)
} catch (e) { console.error(`kai-loop: ${e.message}`); process.exit(1) }
