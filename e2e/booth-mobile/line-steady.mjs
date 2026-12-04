// DOES THE LINE BEING READ MOVE? (Aran, 2026-12-04, cs #919: "the recording page is jumping about
// quite a bit ... causing the text to move up and down"). Drives one take cycle on a booth batch and
// samples the y of the line being read every animation frame, while the things that come and go
// during a take happen: the mic opens (Getting ready…), a take uploads slowly then lands with the
// server's "much noisier than usual" warning, a take is refused, a second mic is plugged in, the
// run is paused and resumed, the uploading banner flips to "all uploaded".
//
//   node e2e/booth-mobile/line-steady.mjs --dist <built SPA> --out <dir> [--sizes 1600x900,390x844] [--video]
//
// NOTHING WRITES: popty.app's GET answers are read as served; every take upload is answered IN THE
// BROWSER (never sent) and every other non-GET is aborted. Voice: Tom's test voice human_tom_zzz.
// Verdict per size: the most the line's top moved WITHIN one line (the take cycle), in px.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, renameSync } from 'node:fs'
import { join, extname, resolve } from 'node:path'

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d }
const OUT = resolve(arg('out', `${process.env.CS_SCRATCH || '/tmp'}/line-steady`))
const DIST = resolve(arg('dist'))
const TAG = arg('tag', 'run')
const VIDEO = process.argv.includes('--video')
const BASE = 'https://popty.app'
const VOICE = 'human_tom_zzz'
const SIZES = arg('sizes', '1600x900,390x844').split(',').map((s) => s.split('x').map(Number))
const QUALITY = "Much noisier than your usual recordings: check your plug-in mic is connected and chosen, and you're close to it."
const MIME = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.wasm': 'application/wasm' }
mkdirSync(OUT, { recursive: true })

async function run(browser, [w, h]) {
  const desktop = w > 900
  const vdir = join(OUT, `video-${TAG}-${w}x${h}`)
  const ctx = await browser.newContext({
    viewport: { width: w, height: h }, colorScheme: 'light',
    ...(desktop ? { deviceScaleFactor: 1 } : { deviceScaleFactor: 2, hasTouch: true, isMobile: true }),
    ...(VIDEO ? { recordVideo: { dir: vdir, size: { width: w, height: h } } } : {}),
  })
  await ctx.addInitScript(() => {
    try { localStorage.setItem('popty-theme', 'light') } catch {}
    // a voice-like fake mic; a second (plug-in) mic appears 9 s in, with a devicechange event
    const t0 = Date.now()
    navigator.mediaDevices.getUserMedia = async () => {
      const ac = new AudioContext(); try { await ac.resume() } catch {}
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 180
      const g = ac.createGain(); g.gain.value = 0
      const lfo = ac.createOscillator(); lfo.frequency.value = 2.5
      const lg = ac.createGain(); lg.gain.value = 0.25
      lfo.connect(lg).connect(g.gain)
      const d = ac.createMediaStreamDestination(); o.connect(g).connect(d); o.start(); lfo.start()
      for (const t of d.stream.getAudioTracks()) t.applyConstraints = async () => {}
      return d.stream
    }
    navigator.mediaDevices.enumerateDevices = async () => [
      { kind: 'audioinput', deviceId: 'fake', label: 'Built-in Microphone', groupId: 'g' },
      ...(Date.now() - t0 > 9000 ? [{ kind: 'audioinput', deviceId: 'fake2', label: 'Headset Microphone (USB)', groupId: 'g2' }] : []),
    ]
    setTimeout(() => navigator.mediaDevices.dispatchEvent(new Event('devicechange')), 9500)
    // the sampler: the line's top every frame, with which line it was
    window.__ys = []
    const tick = () => {
      const el = document.querySelector('.stage .line-target')
      if (el) {
        const r = el.getBoundingClientRect()
        // does any notice card reach up over the line or its English? (px of overlap, 0 = clear)
        const well = document.querySelector('.stage .line-well')?.getBoundingClientRect()
        const box = document.querySelector('.stage-notices')?.getBoundingClientRect()
        let over = 0
        if (well && box) for (const c of document.querySelectorAll('.stage-notices > *')) {
          const cr = c.getBoundingClientRect(); if (!cr.height) continue
          const top = Math.max(cr.top, box.top) // a card scrolled out of the layer is not drawn
          if (top < box.bottom) over = Math.max(over, well.bottom - top)
        }
        window.__ys.push([Math.round(performance.now()), Math.round(r.top * 10) / 10, (el.textContent || '').trim().slice(0, 40), !!document.querySelector('.arming-well'), Math.max(0, Math.round(over))])
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  const page = await ctx.newPage()
  let takes = 0
  await page.route('**/*', async (route) => {
    const req = route.request(); const url = new URL(req.url()); const m = req.method()
    if (m === 'POST' && url.pathname.endsWith('/take')) {
      const n = ++takes
      if (n === 2) return route.fulfill({ status: 422, json: { error: "We couldn't hear your voice on that one - it sounded like background noise. Please try again somewhere quiet.", noSpeech: false, reason: 'room' } })
      await new Promise((r) => setTimeout(r, 2500)) // uploading… for a while
      return route.fulfill({ status: 200, json: { ok: true, audioId: `00000000-0000-0000-0000-00000000000${n}`, clipUrl: null, ...(n === 1 ? { qualityDrop: { message: QUALITY } } : {}) } }).catch(() => {})
    }
    if (m !== 'GET' && m !== 'HEAD') return route.abort()
    // the test voice has only 2 lines left; serve the whole batch as still to record
    if (url.origin === BASE && url.pathname === `/api/recording/voice/${VOICE}`) {
      url.searchParams.set('includeRecorded', '1')
      const r = await route.fetch({ url: url.toString() }); const j = await r.json()
      for (const l of j.lines || []) { l.recorded = false; l.clipUrl = null }
      j.recorded = 0; j.remaining = j.total = (j.lines || []).length
      return route.fulfill({ response: r, json: j })
    }
    if (url.origin === BASE && !url.pathname.startsWith('/api/')) {
      let p = join(DIST, decodeURIComponent(url.pathname))
      if (!existsSync(p) || url.pathname === '/' || !extname(p)) p = join(DIST, 'index.html')
      return route.fulfill({ status: 200, body: readFileSync(p), headers: { 'content-type': MIME[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' } })
    }
    return route.continue()
  })
  const marks = []
  const mark = async (what) => marks.push([await page.evaluate(() => Math.round(performance.now())), what])
  await page.goto(`${BASE}/r/${VOICE}?track=pod.pod-1&batch=1`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-test="ready"]', { timeout: 60000 })
  // Tap Next after each line, so the run moves only when this script says so.
  const auto = await page.evaluate(() => /Moves on when you stop/.test(document.querySelector('[data-test="setline"]')?.textContent || ''))
  if (auto) { await page.click('[data-test="setline"] .setline-change'); await page.locator('.sheet-settings .toggle-row input[type=checkbox]').first().uncheck(); await page.click('[data-test="close-sheet"]') }
  await page.getByRole('button', { name: 'Start recording' }).click(); await mark('start')
  await page.waitForSelector('[data-test="stop"]')
  await page.waitForTimeout(2200); await page.click('.ctl-next'); await mark('next (take 1: slow upload, then the quality warning)')
  await page.waitForTimeout(4000); await page.click('.ctl-next'); await mark('next (take 2: refused)')
  await page.waitForTimeout(4500); await page.click('[data-test="pause"]'); await mark('pause')
  await page.waitForFunction(() => /Resume/.test(document.querySelector('[data-test="pause"]')?.textContent || ''), null, { timeout: 4000 }).catch(() => {})
  await page.waitForTimeout(800)
  await page.screenshot({ path: join(OUT, `${TAG}-${w}x${h}-paused.png`) })
  for (let i = 0; i < 3 && /Resume/.test(await page.textContent('[data-test="pause"]')); i++) { await page.click('[data-test="pause"]'); await page.waitForTimeout(800) }
  await mark('resume')
  await page.waitForTimeout(2500)
  await page.screenshot({ path: join(OUT, `${TAG}-${w}x${h}-live.png`) })
  try { await page.click('.ctl-next', { timeout: 8000 }); await mark('next (take 3)') } catch { await mark('next stayed disabled after resume'); await page.screenshot({ path: join(OUT, `${TAG}-${w}x${h}-stuck.png`) }) }
  await page.waitForTimeout(3500)
  const ys = await page.evaluate(() => window.__ys)
  await ctx.close()
  if (VIDEO) { const f = readdirSync(vdir).find((x) => x.endsWith('.webm')); if (f) renameSync(join(vdir, f), join(OUT, `${TAG}-${w}x${h}.webm`)) }
  // within each line (same words, not arming): how far did its top travel?
  const perLine = []
  for (const [t, y, text, arming] of ys) {
    let seg = perLine.at(-1)
    if (!seg || seg.text !== text) perLine.push(seg = { text, min: y, max: y, from: t, to: t, moves: [] })
    if (seg.last != null && Math.abs(seg.last - y) > 0.5) seg.moves.push({ t, from: seg.last, to: y, arming })
    seg.last = y; seg.min = Math.min(seg.min, y); seg.max = Math.max(seg.max, y); seg.to = t
  }
  const tops = perLine.map((s) => s.min)
  const r = {
    size: `${w}x${h}`, tag: TAG, samples: ys.length, marks,
    lines: perLine.map((s) => ({ text: s.text, travel: +(s.max - s.min).toFixed(1), moves: s.moves.slice(0, 12) })),
    worstWithinLine: Math.max(...perLine.map((s) => s.max - s.min)),
    acrossLines: +(Math.max(...tops) - Math.min(...tops)).toFixed(1),
    noticeOverLine: Math.max(...ys.map((s) => s[4] || 0)),
    trace: ys.map(([t, y]) => [t, y]),
  }
  console.log(`${TAG} ${w}x${h}: ${ys.length} samples, ${perLine.length} lines, worst travel within a line ${r.worstWithinLine.toFixed(1)}px, line top across lines varies ${r.acrossLines}px, notices over the line ${r.noticeOverLine}px at worst`)
  for (const l of r.lines) if (l.travel) console.log(`   "${l.text}" travelled ${l.travel}px: ${l.moves.map((m) => `${m.from}→${m.to}${m.arming ? '(arming)' : ''}`).join(' ')}`)
  return r
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ['--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
const results = []
for (const s of SIZES) results.push(await run(browser, s))
await browser.close()
writeFileSync(join(OUT, `${TAG}.json`), JSON.stringify(results, null, 1))
