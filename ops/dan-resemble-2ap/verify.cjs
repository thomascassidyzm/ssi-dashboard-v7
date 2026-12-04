#!/usr/bin/env node
// Check the served comparison, including real MP3 decoding/playback in phone-width browsers.
// Usage: node ops/dan-resemble-2ap/verify.cjs <page-url> <output-json>
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const [url, output] = process.argv.slice(2);
assert.ok(url && output, 'page URL and output JSON are required');
(async () => {
  const report = { url, checkedAt: new Date().toISOString(), browsers: [] };
  for (const [name, engine] of [['webkit', webkit], ['chromium', chromium]]) {
    const browser = await engine.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200, 'comparison page loads');
      const labels = await page.locator('.doc p strong').allTextContents();
      assert.equal(labels.filter(x => x.includes('Resemble Enhance (full)')).length, 5,
        'five full Resemble Enhance labels must be present');
      assert.equal(labels.filter(x => x.includes('raw phone recording')).length, 5,
        'five raw phone recording labels must be present');
      const audio = page.locator('.doc audio');
      assert.equal(await audio.count(), 10, 'exactly five raw/enhanced pairs');
      for (let i = 0; i < 5; i++) {
        assert.match(labels[2 * i], new RegExp(`^Dan take ${i + 1}: .*raw phone recording$`));
        assert.match(labels[2 * i + 1], new RegExp(`^Dan take ${i + 1}: .*Resemble Enhance \\(full\\)$`));
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false,
        'no horizontal overflow at phone width');
      const result = { name, width: 390, title: await page.title(), clips: [] };
      for (let i = 0; i < 10; i++) {
        const player = audio.nth(i);
        await player.scrollIntoViewIfNeeded();
        const box = await player.boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= 391, 'player fits phone viewport');
        await player.evaluate(async el => {
          el.preload = 'auto';
          await el.play();
        });
        await page.waitForFunction(index => {
          const el = document.querySelectorAll('.doc audio')[index];
          return el.error || el.currentTime >= 0.15;
        }, i, { timeout: 15000 });
        const clip = await player.evaluate(el => {
          const state = { src: el.currentSrc, duration: el.duration, currentTime: el.currentTime,
            error: el.error && { code: el.error.code, message: el.error.message }, controls: el.controls,
            readyState: el.readyState };
          el.pause();
          return state;
        });
        assert.equal(clip.error, null, 'audio decodes without an error');
        assert.ok(clip.controls && clip.duration > 0 && clip.currentTime >= 0.15, 'player progresses');
        result.clips.push(clip);
      }
      // Native controls above are tested via play(), which carries the same browser decoding path.
      // Also exercise a real tap on the page's sequential player.
      await page.locator('.pago').click();
      await page.waitForFunction(() => {
        const a = document.querySelector('.doc audio');
        return !a.paused && a.currentTime >= 0.3;
      }, null, { timeout: 15000 });
      await page.locator('.paskip').click();
      await page.waitForFunction(() => {
        const a = document.querySelectorAll('.doc audio')[1];
        return !a.paused && a.currentTime >= 0.3;
      }, null, { timeout: 15000 });
      await page.locator('.papause').click();
      assert.equal(await audio.nth(1).evaluate(el => el.paused), true, 'Pause stops the current clip');
      result.playAllAndSkip = true;
      await page.screenshot({ path: path.join(process.env.CS_SCRATCH, `dan-${name}-390.png`) });
      report.browsers.push(result);
      console.log(`${name}: all ten clips play; Play all, Skip and Pause respond at 390 px`);
    } finally { await browser.close(); }
  }
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
})().catch(err => { console.error(err.message); process.exitCode = 1; });
