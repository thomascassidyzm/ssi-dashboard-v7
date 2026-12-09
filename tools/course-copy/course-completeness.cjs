#!/usr/bin/env node
'use strict'
// tools/course-copy/course-completeness.cjs
// The check itself lives in services/shared/course-completeness.cjs (Popty's stage; also GET /api/production/:course/completeness).
// Usage: node tools/course-copy/course-completeness.cjs --a cym_n_for_eng --b cym_nv2_for_eng [--json] [--samples 20]

const { SLOTS, missingSlots, diffRounds, legoKey, run } = require('../../services/shared/course-completeness.cjs')

function parseArgs(argv) {
  const o = { samples: 20 }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    if (k === '--a') o.a = argv[++i]; else if (k === '--b') o.b = argv[++i]
    else if (k === '--json') o.json = true; else if (k === '--samples') o.samples = Number(argv[++i])
    else throw new Error(`unknown argument ${k}`)
  }
  if (!o.a || !o.b) throw new Error('need --a <source course> --b <clone course>')
  return o
}

async function main() {
  const o = parseArgs(process.argv.slice(2))
  const pg = await require('../../services/shared/agent-db.cjs').connect({ app: 'agent:course-completeness' })
  try {
    const r = await run(pg, o.a, o.b)
    if (o.json) { console.log(JSON.stringify(r, null, 2)); return }
    const R = r.rounds
    console.log(`completeness ${o.b} (source ${o.a}): ${R.rounds} rounds, ${R.roundsWithGaps} with a missing piece`)
    console.log(`course level: ${r.courseGaps.length ? r.courseGaps.join('; ') : 'nothing missing'}`)
    for (const s of SLOTS) if (R.bySlot[s]) console.log(`  ${s.padEnd(8)} missing in ${R.bySlot[s]} rounds (${R.newBySlot[s]} not missing in source), first at round ${R.firstMissing[s]}`)
    for (const g of R.gaps.slice(0, o.samples)) console.log(`  r${g.round} ${g.legoId} "${g.knownText}": ${g.missing.join(',')}${g.twin ? '' : ' [new LEGO]'}`)
  } finally { await pg.end() }
}

module.exports = { missingSlots, diffRounds, legoKey, run }
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1) })
