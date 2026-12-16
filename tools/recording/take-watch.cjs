#!/usr/bin/env node
/**
 * TAKE WATCH (cs #443). Follows Popty's API log for a window and counts booth take POSTs by human_* voices
 * ([BoothTake] lines, the only timestamped take lines) and any 5xx ([BoothTake] status=5xx, or any line
 * carrying "status=5xx" / " 5xx " HTTP codes). Each 5xx line is printed the moment it appears; at the end a
 * one-line verdict is printed and appended to --out.
 * Usage: node tools/recording/take-watch.cjs --until 2026-12-16T22:30:00Z [--log ~/.local/log/popty-production-api.log] [--out file]
 * Read-only: tails a file, writes only --out.
 */
const fs = require('fs')
const os = require('os')
const path = require('path')

function arg(name, dflt) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt }
const LOG = arg('--log', path.join(os.homedir(), '.local/log/popty-production-api.log'))
const UNTIL = Date.parse(arg('--until', new Date(Date.now() + 90 * 60000).toISOString()))
const OUT = arg('--out')
const FIVE = /\bstatus[=:]\s*5\d\d\b|\bHTTP\/\S+"? 5\d\d\b|\s5\d\d\s-\s/

const start = new Date().toISOString()
let pos = fs.existsSync(LOG) ? fs.statSync(LOG).size : 0
let buf = ''
const c = { takes: 0, takesOk: 0, takes5xx: 0, other5xx: 0, voices: new Set() }

function onLine(l) {
  const m = l.match(/\[BoothTake\]\S*\s+voice=(\S+).*?status=(\d{3})/)
  if (m && m[1].startsWith('human_')) {
    c.takes++; c.voices.add(m[1])
    if (m[2] < '300') c.takesOk++
    if (m[2][0] === '5') { c.takes5xx++; console.log(`5XX ${l}`) }
    return
  }
  if (FIVE.test(l)) { c.other5xx++; console.log(`5XX ${l}`) }
}

function poll() {
  try {
    const size = fs.statSync(LOG).size
    if (size < pos) pos = 0 // rotated/truncated
    if (size > pos) {
      const fd = fs.openSync(LOG, 'r'); const b = Buffer.alloc(size - pos); fs.readSync(fd, b, 0, b.length, pos); fs.closeSync(fd)
      pos = size; buf += b.toString('utf8')
      const lines = buf.split('\n'); buf = lines.pop()
      lines.forEach(onLine)
    }
  } catch (e) { console.log(`WARN log read: ${e.message}`) }
  if (Date.now() >= UNTIL) return finish()
  setTimeout(poll, 5000)
}

function finish() {
  const bad = c.takes5xx + c.other5xx
  const verdict = `${bad ? 'FAIL' : (c.takes ? 'OK' : 'QUIET')} take-watch ${start}..${new Date().toISOString()}: ` +
    `${c.takes} human_* take POSTs (${c.takesOk} 2xx, ${c.takes5xx} 5xx; voices ${[...c.voices].join(',') || '-'}), ${c.other5xx} other 5xx lines`
  console.log(verdict)
  if (OUT) fs.appendFileSync(OUT, verdict + '\n')
  process.exit(bad ? 1 : 0)
}
poll()
