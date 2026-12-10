const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const { validate, stitchArgs, completed, VOICE, CARRIERS } = require('./welsh-approved-media.cjs')
const row = { courseCode: 'cym_nv2_for_eng', legoId: 'S0001L01', text: 'a challenge', englishFile: 'english.mp3', englishAudioId: '7d28e2a8-e201-44eb-b969-cd1d01f95aad', voiceId: VOICE }

test('manifest rejects other voices, courses and duplicate slots before processing', () => {
  assert.equal(validate([row]).length, 1)
  for (const change of [{ voiceId: 'human_aran_eng' }, { courseCode: 'cym_n_for_eng' }, { legoId: '../x' }, { text: '' }]) {
    assert.throws(() => validate([{ ...row, ...change }]))
  }
  assert.throws(() => validate([row, row]), /duplicate/)
})

test('the only three speech inputs are pinned carriers and English; gaps match #282', () => {
  const args = stitchArgs('english.mp3', 'out.wav')
  const inputs = args.flatMap((v, i) => v === '-i' ? [args[i + 1]] : [])
  assert.deepEqual(inputs.map(x => path.basename(x)), ['cymraeg-for.mp3', 'anullsrc=r=44100:cl=mono', 'english.mp3', 'anullsrc=r=44100:cl=mono', 'is.mp3'])
  assert.deepEqual(args.flatMap((v, i) => v === '-t' ? [args[i + 1]] : []), ['0.15', '0.08'])
  for (const [file, info] of Object.entries(CARRIERS)) {
    const bytes = fs.readFileSync(path.join(__dirname, 'welsh-approved-assets', file))
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), info.sha256)
  }
})

test('resume requires a completion marker, matching inputs and intact output', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'welsh-media-test-'))
  try {
    fs.writeFileSync(path.join(dir, 'intro.mp3'), 'bytes')
    assert.equal(completed(dir, 'key'), null)
    const record = { key: 'key', outputSha256: crypto.createHash('sha256').update('bytes').digest('hex') }
    fs.writeFileSync(path.join(dir, 'complete.json'), JSON.stringify(record))
    assert.deepEqual(completed(dir, 'key'), record)
    assert.equal(completed(dir, 'changed-input'), null)
    fs.writeFileSync(path.join(dir, 'intro.mp3'), 'damaged')
    assert.equal(completed(dir, 'key'), null)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
