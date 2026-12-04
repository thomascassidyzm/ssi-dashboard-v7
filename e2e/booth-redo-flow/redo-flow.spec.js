import { test, expect } from '@playwright/test'
import { mkdirSync } from 'fs'

/**
 * AFTER A RED LINE IS RE-TAKEN, THE BOOTH GOES TO THE NEXT RED LINE, NOT THE NEXT GREEN ONE
 * (Aran, 2026-12-04 12:29 UK, cs #934). Six fresh lines, a fake mic that reads, light mode. The take
 * POST is stubbed: lines 2 and 4 are refused (red) until he goes back for them, every other take saves (green).
 * He reads 1-6 by auto-advance, taps "Go to first" (line 2), re-reads it: the booth must go to line 4
 * (red), not line 3 (green); after line 4 it goes to line 6 (still not recorded), not line 5.
 * Every request the booth makes that is not a GET is answered here or aborted — nothing reaches a queue.
 * Run: E2E_BASE_URL=https://popty.app SHOT_DIR=<outside the repo> npx playwright test --config=e2e/booth-redo-flow/playwright.config.js
 */
const SHOTS = process.env.SHOT_DIR || `${process.cwd()}/e2e/booth-redo-flow/shots`
mkdirSync(SHOTS, { recursive: true })
const VOICE = 'human_tom_zzz'
const N = 6
const LINES = Array.from({ length: N }, (_, i) => ({ id: `E2E-D${i + 1}`, text: `Llinell rhif ${i + 1} i'w darllen yn uchel.`, knownText: `Line number ${i + 1} to read aloud.`, recorded: false, clipUrl: null }))
const REFUSE_ONCE = new Set(['E2E-D2', 'E2E-D4'])

test('light 390x844: a re-taken red line moves on to the next red line, then the next unrecorded one', async ({ page }) => {
  const visits = []
  const state = { rereading: false }
  const posts = []
  page.on('console', (msg) => { if (/BoothTake|advance|refus/i.test(msg.text())) console.log('[page]', msg.text().slice(0, 200)) })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/*', (route) => (['GET', 'HEAD'].includes(route.request().method()) ? route.fallback() : route.abort()))
  await page.route('**/api/recording/voice/*/summary*', (route) => route.fulfill({ json: {
    home: true, displayName: 'Tom', languageName: 'Test',
    tracks: [{ key: 'seed.zzz_test2_for_eng', kind: 'seed', courseCode: 'zzz_test2_for_eng', newCourse: true, title: 'New sentences', total: N, recorded: 0,
      batches: [{ n: 1, total: N, recorded: 0 }] }],
  } }))
  await page.route(/\/api\/recording\/voice\/[^/?]+\?/, (route) => route.fulfill({ json: {
    displayName: 'Tom', languageName: 'Test', total: N, recorded: 0, remaining: N, lines: LINES,
  } }))
  // The five-take sample check is its own subject; this voice has passed it.
  await page.route('**/api/recording/voice/*/sample-gate*', (route) => route.fulfill({ json: { needsSample: false } }))
  await page.route('**/api/recording/voice/*/take*', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const body = route.request().postDataBuffer()?.toString('latin1') || ''
    const m = body.match(/name="lineId"\r\n\r\n([^\r]+)/)
    const id = m ? m[1] : '?'
    posts.push(id)
    // Refused (with the queue's own retry) until he goes back for the red lines; his new takes save.
    if (REFUSE_ONCE.has(id) && !state.rereading) {
      return route.fulfill({ status: 422, json: { error: "This take didn't match the words of the line. Record it again." } })
    }
    return route.fulfill({ json: { audioId: `e2e-${id}`, clipUrl: null } })
  })

  await page.goto('/')
  await page.evaluate(() => {
    localStorage.setItem('popty-theme', 'light')
    for (const k of Object.keys(localStorage)) if (k.startsWith('recordist.cursor.')) localStorage.removeItem(k)
  })
  await page.goto(`/r/${VOICE}?track=seed.zzz_test2_for_eng&batch=1`)
  await page.locator('.btn-begin').first().click()
  const onLine = (n) => expect(page.locator('.line-target')).toContainText(`Llinell rhif ${n} `, { timeout: 60_000 })
  const note = async (n) => { await onLine(n); visits.push(n) }

  // First pass: the fake mic reads, the booth moves itself 1 → 6.
  for (let n = 1; n <= N; n++) await note(n)
  await page.waitForTimeout(8000)
  console.log('TAKES POSTED:', posts.join(' '))
  await page.screenshot({ path: `${SHOTS}/redo-light-a0-at-6.png` })
  console.log('RAIL/BAR:', await page.locator('[data-test="refused-summary"]').allInnerTexts())
  await expect(page.locator('[data-test="refused-summary"]')).toContainText('2 lines need re-recording', { timeout: 60_000 })
  await page.screenshot({ path: `${SHOTS}/redo-light-a-two-red.png` })

  // Back to the first red line, and re-read it.
  state.rereading = true
  await page.locator('[data-test="refused-go-first"]').click()
  await note(2)
  await page.screenshot({ path: `${SHOTS}/redo-light-b-on-red-2.png` })
  // The booth moves itself on: to line 4 (red), never line 3 (green).
  await expect(page.locator('.line-target')).not.toContainText('Llinell rhif 2 ', { timeout: 60_000 })
  await note(4)
  await page.screenshot({ path: `${SHOTS}/redo-light-c-on-red-4.png` })
  // After line 4 no red line is left: on to line 6 (never recorded), not line 5 (green).
  await expect(page.locator('.line-target')).not.toContainText('Llinell rhif 4 ', { timeout: 60_000 })
  await note(6)
  await page.screenshot({ path: `${SHOTS}/redo-light-d-on-unrecorded-6.png` })
  console.log('LINES VISITED:', visits.join(' → '))
})
