'use strict'
// Operational verification of the published 40 players. No database access.
const fs = require('fs')
const crypto = require('crypto')
const { chromium } = require('playwright')
const hash = b => crypto.createHash('sha256').update(b).digest('hex')
const [url, specFile, output] = process.argv.slice(2)
async function main() {
  const spec = JSON.parse(fs.readFileSync(specFile))
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
  const result = { url, checkedAt: new Date().toISOString(), method: 'Chromium playback and HTTPS attachment byte/hash/range checks; not an auditory judgement', players: [] }
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const response = await page.goto(url, { waitUntil: 'domcontentloaded' })
    if (response.status() !== 200) throw new Error(`page status ${response.status()}`)
    await page.waitForSelector('audio')
    const sources = await page.locator('audio').evaluateAll(nodes => nodes.map(n => n.src || n.querySelector('source')?.src))
    if (sources.length !== 40 || sources.length !== spec.clips.length) throw new Error(`expected 40 players, got ${sources.length}`)
    for (const [i, source] of sources.entries()) {
      const r = await fetch(source)
      const bytes = Buffer.from(await r.arrayBuffer())
      const expected = hash(fs.readFileSync(spec.clips[i].file))
      if (r.status !== 200 || !r.headers.get('content-type').includes('audio/mpeg') || hash(bytes) !== expected)
        throw new Error(`player ${i + 1} attachment differs from verified MP3`)
      const range = await fetch(source, { headers: { Range: 'bytes=0-31' } })
      const rangeBytes = Buffer.from(await range.arrayBuffer())
      if (range.status !== 206 || !rangeBytes.equals(bytes.subarray(0, 32))) throw new Error(`player ${i + 1} range failed`)
      const playback = await page.locator('audio').nth(i).evaluate(async el => {
        el.muted = true
        await Promise.race([el.play(), new Promise((_, reject) => setTimeout(() => reject(new Error('play timeout')), 10000))])
        await new Promise(resolve => setTimeout(resolve, 150))
        const info = { duration: el.duration, currentTime: el.currentTime, readyState: el.readyState, error: el.error?.message || null }
        el.pause()
        return info
      })
      if (!(playback.currentTime > 0) || !Number.isFinite(playback.duration) || playback.error) throw new Error(`player ${i + 1} did not play`)
      result.players.push({ number: i + 1, label: spec.clips[i].label, url: source, sha256: expected, bytes: bytes.length,
        contentType: r.headers.get('content-type'), rangeStatus: range.status, playback })
    }
    result.verified = true
    await page.screenshot({ path: output.replace(/\.json$/, '.png'), fullPage: false })
    fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n')
    console.log(`Verified ${result.players.length} MP3 players: exact bytes, audio/mpeg, byte ranges, browser playback.`)
  } finally { await browser.close() }
}
main().catch(e => { console.error(e.stack || e.message); process.exitCode = 1 })
