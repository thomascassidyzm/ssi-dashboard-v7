'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { verdict, takeUuid, summarise } = require('./take-enhance-census.cjs');

test('each stored shape gets its own verdict', () => {
  assert.equal(verdict({ enhance: { applied: true, reason: 'level-preserved' } }).verdict, 'enhanced');
  assert.equal(verdict({ enhance: { applied: false, reason: 'quieter-at-safe-peak-cap' } }).verdict, 'tried-kept-plain');
  assert.equal(verdict({ enhance: { applied: false, error: 'resemble-enhance not installed', reason: 'enhancer-unavailable-or-no-read' } }).verdict, 'failed-plain');
  assert.equal(verdict({ raw_s3_key: 'raw/x.webm' }).verdict, 'never-tried');
  assert.equal(verdict(null).verdict, 'no-take-record');
});

test('only a booth master names a take', () => {
  assert.equal(takeUuid('mastered/014DC65E-D52E-45FA-9CD6-8CD53CCF0F02.mp3'), '014DC65E-D52E-45FA-9CD6-8CD53CCF0F02');
  assert.equal(takeUuid('tts/abc.mp3'), null);
});

test('dialogue clips are counted apart', () => {
  const c = { course: 'c', voice: 'v', day: '2026-12-17', verdict: 'enhanced' };
  assert.equal(summarise([c, c, { ...c, dialogue: true }]).length, 2);
});
