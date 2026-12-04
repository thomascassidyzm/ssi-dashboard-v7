'use strict'
const fs = require('fs')
const os = require('os')
// Leave 6 GiB RAM (model peaks plus Popty), 2 GiB swap, 20 GiB/10% disk and two CPUs free.
// This limits resource use, never the number of takes that may complete in a night.
const GiB = 1024 ** 3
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
  if (!Object.values(s).every(Number.isFinite)) return 'headroom-unmeasured'
  if (s.available < 6 * GiB) return 'ram-headroom'
  if (s.swapTotal && s.swapFree < 2 * GiB) return 'swap-headroom'
  if (s.diskFree < Math.max(20 * GiB, s.diskTotal * 0.1) || s.tmpFree < GiB) return 'disk-headroom'
  if (s.memoryPressure > 0.5 || s.ioPressure > 5) return 'memory-or-io-pressure'
  if (s.load > Math.max(1, s.cpus - 2) * 0.75) return 'cpu-headroom'
  return null
}
module.exports = { GiB, offPeak, snapshot, refusal }
