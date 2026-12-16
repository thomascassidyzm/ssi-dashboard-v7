'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')

test('EACCES on voices.json falls back to defaults, never throws', () => {
  const opts = require('./human-enhancement-options.cjs')
  const orig = fs.readFileSync
  fs.readFileSync = () => { const e = new Error('EACCES: permission denied'); e.code = 'EACCES'; throw e }
  try {
    assert.deepStrictEqual(opts.options(), { ...opts.DEFAULTS })
    assert.strictEqual(opts.isEnabled('human_dan_cym_s'), true)
  } finally { fs.readFileSync = orig }
})
