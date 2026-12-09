#!/usr/bin/env node
// #447 paid-courses cleanup scan — CLI over the pure families in services/course-builder/lib/rules/families-447.cjs
// (moved there in popty-only chain link 1 so the scan and the write-time gate share one rule list: rule-registry.cjs).
// READ-ONLY, no database, no network: input is the dump file, output is a hits JSON + a one-line coverage summary.
// A HIT IS A CANDIDATE, NEVER A DEFECT (canon R0.9).
// Usage: node detect.cjs <dump.json> <hits.json> [patterns.json]
'use strict'
const fs = require('fs'), path = require('path')
const { run } = require(path.resolve(__dirname, '../../services/course-builder/lib/rules/families-447.cjs'))
const [dumpFile, outFile, patFile] = process.argv.slice(2)
const D = JSON.parse(fs.readFileSync(dumpFile, 'utf8'))
let out
try { out = run(D, { patterns: patFile ? JSON.parse(fs.readFileSync(patFile, 'utf8')) : null }) }
catch (e) { if (e.code === 'CALIBRATION_FAIL') { console.error(e.message); process.exit(3) } throw e }
const counts = Object.fromEntries(Object.entries(out.hits).map(([k, v]) => [k, v.length]))
fs.writeFileSync(outFile, JSON.stringify({ coverage: out.coverage, counts, hits: out.hits }, null, 1))
console.log(D.course, JSON.stringify(counts))
