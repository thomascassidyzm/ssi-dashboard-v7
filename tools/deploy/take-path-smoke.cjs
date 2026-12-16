#!/usr/bin/env node
/**
 * TAKE PATH SMOKE (cs #436). A dry take's config and file reads, with no network, no DB and no write:
 * the booth take route and its helpers load, and the files a take reads are readable by THIS user.
 * The 15 Dec incident (voices.json EACCES after the move to hetzner-1) 500'd every take for a day;
 * run this as the Popty user before/after a deploy so a permission break fails the deploy, not recorders.
 * Exit 0 = take path readable; 1 = a named failure on stderr. Usage: node tools/deploy/take-path-smoke.cjs
 */
const fs = require('fs')
const path = require('path')

function check() {
  const fails = []
  const ok = []
  const tryIt = (name, fn) => { try { fn(); ok.push(name) } catch (e) { fails.push(`${name}: ${e.code || ''} ${e.message}`.trim()) } }
  const root = path.join(__dirname, '..', '..')
  tryIt('recordist-router loads', () => require(path.join(root, 'services/voice-engine/recordist-router.cjs')))
  tryIt('take-failure-alert loads', () => require(path.join(root, 'services/voice-engine/take-failure-alert.cjs')))
  const enh = require(path.join(root, 'services/shared/human-enhancement-options.cjs'))
  const dir = enh.stateDir()
  // Strict here on purpose: the take route itself falls back on a read error (836ddb34d), so only this sees it.
  tryIt(`enhancement state dir ${dir}`, () => { if (fs.existsSync(dir)) fs.accessSync(dir, fs.constants.R_OK | fs.constants.X_OK) })
  const voices = path.join(dir, 'voices.json')
  tryIt(`read ${voices}`, () => { if (fs.existsSync(voices)) JSON.parse(fs.readFileSync(voices, 'utf8')) })
  tryIt('enhancement options resolve', () => enh.options())
  return { ok, fails }
}

if (require.main === module) {
  const { ok, fails } = check()
  for (const o of ok) console.log(`ok   ${o}`)
  for (const f of fails) console.error(`FAIL ${f}`)
  process.exit(fails.length ? 1 : 0)
}
module.exports = { check }
