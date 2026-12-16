#!/usr/bin/env node
/**
 * TAKE SMOKE (cs #443). One REAL take through the PUBLIC booth route (the cloudflared path recorders use),
 * on the TEST voice human_tom_zzz and one fixed TEST line of the test course zzz_test2_for_eng — never a
 * real recorder or a real course line (both are hard-coded, refused otherwise). The audio is a 2 s
 * generated tone (ffmpeg). Pass = 2xx with an audioId, then the line's clip reads back 200 audio via GET.
 * A 200 "stored, parked" answer is reported as PARKED (stored, not linked) and exits 2.
 * Usage: node tools/recording/take-smoke.cjs [--base https://popty-api.saysomethingin.app] [--out file.json]
 * Exit 0 pass, 1 fail, 2 parked. One JSON line on stdout.
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')

const VOICE = 'human_tom_zzz'
const LINE = 'zzz_test2_for_eng:tom-english-mic-20261204:p10'
const TEXT = 'That is the last sentence for this little test.'

function arg(name, dflt) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt }

function tone() {
  const f = path.join(fs.mkdtempSync(path.join(process.env.CS_SCRATCH || os.tmpdir(), 'take-smoke-')), 't.webm')
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=220:d=2',
    '-af', "volume='0.5+0.4*sin(2*PI*3*t)':eval=frame,adelay=600:all=1,apad=pad_dur=0.6", '-c:a', 'libopus', f])
  return fs.readFileSync(f)
}

async function main() {
  const base = arg('--base', 'https://popty-api.saysomethingin.app')
  if (!VOICE.startsWith('human_tom_zzz') || !LINE.startsWith('zzz_')) throw new Error('refusing: not the test voice/line')
  const at = new Date().toISOString()
  const vpath = `${base}/api/recording/voice/${encodeURIComponent(VOICE)}`
  const r = await fetch(`${vpath}/take`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ lineId: LINE, text: TEXT, mimeType: 'audio/webm;codecs=opus', device: 'take-smoke cs#443', audioData: tone().toString('base64') }),
    signal: AbortSignal.timeout(90000),
  })
  const body = await r.json().catch(() => ({}))
  const out = { at, base, voice: VOICE, line: LINE, status: r.status, audioId: body.audioId || null, rawKey: body.rawKey || null, parked: !!body.parked, error: body.error || null }
  if (r.ok && body.audioId) {
    const c = await fetch(`${vpath}/line/${encodeURIComponent(LINE)}/clip?variant=raw`, { signal: AbortSignal.timeout(30000) })
    const bytes = c.ok ? (await c.arrayBuffer()).byteLength : 0
    out.readBack = { status: c.status, type: c.headers.get('content-type'), bytes }
  }
  out.verdict = out.audioId && out.readBack && out.readBack.status === 200 && out.readBack.bytes > 0 ? 'PASS' : (out.parked ? 'PARKED' : 'FAIL')
  const line = JSON.stringify(out)
  console.log(line)
  const file = arg('--out')
  if (file) fs.appendFileSync(file, line + '\n')
  process.exit(out.verdict === 'PASS' ? 0 : out.verdict === 'PARKED' ? 2 : 1)
}
main().catch((e) => { console.log(JSON.stringify({ at: new Date().toISOString(), verdict: 'FAIL', error: e.message })); process.exit(1) })
