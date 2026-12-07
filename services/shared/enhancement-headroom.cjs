'use strict'
const fs = require('fs')
const os = require('os')
// Leave 6 GiB RAM (model peaks plus Popty), 20 GiB/10% disk and two CPUs free.
// This limits resource use, never the number of takes that may complete in a night.
const GiB = 1024 ** 3
// The upload pipeline serialises enhancer errors as text, so keep one recognisable capacity signal.
const YIELD_PREFIX = 'Background enhancement yielded: '
function offPeak(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  const minutes = Number(parts.find(p => p.type === 'hour').value) * 60 + Number(parts.find(p => p.type === 'minute').value)
  return minutes >= 30 && minutes < 315 // last start 05:15; inference timeout is 15 minutes
}
function snapshot(dir = os.homedir()) {
  const mem = Object.fromEntries([...fs.readFileSync('/proc/meminfo', 'utf8').matchAll(/^(\w+):\s+(\d+)/gm)].map(m => [m[1], Number(m[2]) * 1024]))
  const disk = fs.statfsSync(dir), tmp = fs.statfsSync(os.tmpdir())
  const pressure = file => Number(/full avg10=([\d.]+)/.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? NaN)
  return { available: mem.MemAvailable, swapFree: mem.SwapFree, swapTotal: mem.SwapTotal,
    diskFree: disk.bavail * disk.bsize, diskTotal: disk.blocks * disk.bsize,
    tmpFree: tmp.bavail * tmp.bsize, memoryPressure: pressure('/proc/pressure/memory'),
    ioPressure: pressure('/proc/pressure/io'), load: os.loadavg()[0], cpus: os.cpus().length }
}
function refusal(s) {
  if (!['available', 'diskFree', 'diskTotal', 'tmpFree', 'memoryPressure', 'ioPressure', 'load', 'cpus']
    .every(key => Number.isFinite(s[key]))) return 'headroom-unmeasured'
  if (s.available < 6 * GiB) return 'ram-headroom'
  // cs-swap-clear temporarily removes swap devices. Occupancy alone says nothing about
  // capacity: RAM and PSI below still protect us during a clear, or with swap truly full.
  if (s.diskFree < Math.max(20 * GiB, s.diskTotal * 0.1) || s.tmpFree < GiB) return 'disk-headroom'
  if (s.memoryPressure > 0.5 || s.ioPressure > 5) return 'memory-or-io-pressure'
  if (s.load > Math.max(1, s.cpus - 2) * 0.75) return 'cpu-headroom'
  return null
}
// Model startup briefly faults checkpoint pages in. Abort sustained pressure, not one sample
// from that expected burst; hard RAM/tmp floors still abort on the first sample.
function runningPressure(s, consecutive = 0) {
  if (!['available', 'tmpFree', 'memoryPressure'].every(key => Number.isFinite(s[key])))
    return { strikes: 0, reason: 'headroom measurement unavailable' }
  const hard = s.available < 3 * GiB ? 'ram reserve below 3 GiB' :
    s.tmpFree < 0.25 * GiB ? 'temporary disk reserve below 256 MiB' : null
  const strikes = s.memoryPressure > 5 ? consecutive + 1 : 0
  return { strikes, reason: hard || (strikes >= 3 ? 'memory pressure above 5% for 15 seconds' : null) }
}
module.exports = { GiB, YIELD_PREFIX, offPeak, snapshot, refusal, runningPressure }
